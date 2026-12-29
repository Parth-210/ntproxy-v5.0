const { q, one } = require('../lib/db');
const { h, fail, id } = require('../lib/http');
const { load, need, seal, setCookie } = require('../lib/auth');
const { read } = require('../lib/qr');
const { saveMarks, scanId, mine, classesOf, spare } = require('../lib/sessions');
const { minAttendance } = require('../lib/config');
const device = require('../lib/device');
const r = require('express').Router();

const lecture = id => one(`SELECT s.id, s.classroom_id, s.name, s.started_at, s.ended_at, s.qr_closes_at, c.name AS class_name, p.name AS professor FROM sessions s
  JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id WHERE s.id = $1`, [id]);
// at is when the scan reached the server. A lecture that ended after that still counts it.
const stillOpen = (s, at) => s && at <= +s.qr_closes_at && (!s.ended_at || at <= +s.ended_at);

async function recordScan(session, student, at) {
  const s = await lecture(session);
  if (!stillOpen(s, at)) return { result: 'closed' };
  const show = { class: s.class_name, professor: s.professor, session: s.id, room: s.classroom_id };
  const before = await one('SELECT present, source, marked_at FROM attendance WHERE session_id = $1 AND roll = $2', [s.id, student.roll]);
  if (!before) return { result: 'not-listed', ...show };
  const [m] = await saveMarks(s.id, [{ id: scanId(s.id, student.roll), roll: student.roll, present: true }], { source: 'scan', id: student.id });
  const now = await one('SELECT name, present, source, marked_at FROM attendance WHERE session_id = $1 AND roll = $2', [s.id, student.roll]);
  return { result: !m.present ? 'absent' : before.present ? 'already' : 'present', ...show, name: now.name, roll: student.roll, at: now.marked_at, by: now.source };
}

r.post('/scan', h(async (req, res) => {
  if (!device.isMobileDevice(req)) fail(403, 'Students use NTProxy on their phone. Scan the code with it.', 'phone');
  const at = req.arrivedAt, session = read(req.body.code, at);
  if (!session) fail(410, 'This QR code has changed. Scan the one on the screen now.', 'old');
  const u = await load(req, res);
  if (u?.kind === 'full' && u.role === 'student') return recordScan(session, u, at);
  const s = await lecture(session);
  if (!stillOpen(s, at)) return { result: 'closed' };
  // Not signed in here. The scan is held for 10 minutes, long enough to set up a new phone, and signing in then counts it. It stays
  // in a cookie the page can't read, so it can't be passed on, and it is still there if the phone closes the page meanwhile.
  setCookie(res, 'nt_scan', seal('scan', { session, at, name: s.class_name.slice(0, 80), until: Date.now() + 600e3 }), 900e3);
  res.status(401).json({ code: 'verify', class: s.class_name });
}));

/* A student's own record */
r.get('/my/classes', need('student'), h(async req => (await classesOf(req.user.roll, false, mine)).map(({ archived, ...c }) => ({ ...c, spare: spare(c.present, c.held), min: minAttendance }))));
// Which of this student's own classes are taking attendance right now, so the scanner can say so.
r.get('/my/now', need('student'), h(req => q(`SELECT c.name, a.present, (s.qr_closes_at > $2) AS open FROM sessions s JOIN attendance a ON a.session_id = s.id AND a.roll = $1 JOIN classrooms c ON c.id = s.classroom_id
  WHERE s.ended_at IS NULL ORDER BY a.present, open DESC, s.started_at DESC`, [req.user.roll, new Date(req.arrivedAt)])));
r.get('/my/classes/:id', need('student'), h(req => q(`SELECT s.id, s.name, s.started_at, a.present, a.source, a.marked_at FROM attendance a JOIN sessions s ON s.id = a.session_id
  WHERE a.roll = $1 AND s.classroom_id = $2 AND ${mine} ORDER BY s.started_at DESC`, [req.user.roll, id(req.params.id)])));
module.exports = r;
module.exports.recordScan = recordScan;
