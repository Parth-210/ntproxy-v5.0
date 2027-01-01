const { q, one } = require('../lib/db');
const { h, fail, id } = require('../lib/http');
const { load, need, stayToLook, seal, unseal, cookies, setCookie } = require('../lib/auth');
const { read } = require('../lib/qr');
const { saveMarks, scanId, mine, classesOf, sessionsOf, spare } = require('../lib/sessions');
const { minAttendance } = require('../lib/config');
const device = require('../lib/device'), asks = require('../lib/asks'), { scanIn, letIn } = require('../lib/roster');
const r = require('express').Router();

const lecture = id => one(`SELECT s.id, s.classroom_id, s.name, s.started_at, s.ended_at, s.qr_closes_at, s.joins, s.counts, c.by_scan, c.name AS class_name, p.name AS professor FROM sessions s
  JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id WHERE s.id = $1`, [id]);
// at is when the scan reached the server. A lecture that ended after that still counts it, but not one that was taken back.
const stillOpen = (s, at) => s && s.counts !== false && at <= +s.qr_closes_at && (!s.ended_at || at <= +s.ended_at);

async function recordScan(session, student, at) {
  const s = await lecture(session);
  if (!stillOpen(s, at)) return { result: 'closed' };
  const show = { class: s.class_name, professor: s.professor, session: s.id, room: s.classroom_id };
  const before = await one('SELECT present, source, marked_at FROM attendance WHERE session_id = $1 AND roll = $2', [s.id, student.roll]);
  if (!before && s.joins && !await scanIn(s.id, student.id)) return { result: 'closed' };
  const joined = !before && (s.joins || s.by_scan && await letIn(s.id, student.id));
  // Two scans at the same moment: the other one let them in.
  const here = before || joined || s.by_scan && await one('SELECT 1 FROM attendance WHERE session_id = $1 AND roll = $2', [s.id, student.roll]);
  if (!here) { asks.strange(s.id, student.id); return { result: 'not-listed', ...show, ask: seal('ask', { session: s.id, student: student.id, until: Date.now() + 3 * 3600e3 }) }; }
  const [m] = await saveMarks(s.id, [{ id: scanId(s.id, student.roll), roll: student.roll, present: true }], { source: 'scan', id: student.id });
  if (!m) return { result: 'closed' }; // taken back at this very moment
  const now = await one('SELECT name, present, source, marked_at FROM attendance WHERE session_id = $1 AND roll = $2', [s.id, student.roll]);
  return { result: !m.present ? 'absent' : before?.present ? 'already' : 'present', ...show, joined: joined || undefined, name: now.name, roll: student.roll, at: now.marked_at, by: now.source };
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
// Without a passkey they see all of it too. Only scanning needs the passkey.
r.get('/my/classes', need('student', 'setup'), h(async req => (await classesOf(req.user.roll, false, mine)).map(({ archived, ...c }) => ({ ...c, spare: spare(c.present, c.held), min: minAttendance }))));
// Which of this student's own classes are taking attendance right now, so the scanner can say so.
r.get('/my/now', need('student', 'setup'), h(req => q(`SELECT c.name, a.present, (s.qr_closes_at > $2) AS open, EXISTS (SELECT 1 FROM mark_requests k WHERE k.session_id = s.id AND k.student_id = $3 AND k.refused_at IS NULL) AS asked
  FROM sessions s JOIN attendance a ON a.session_id = s.id AND a.roll = $1 JOIN classrooms c ON c.id = s.classroom_id WHERE s.ended_at IS NULL ORDER BY a.present, open DESC, s.started_at DESC`, [req.user.roll, new Date(req.arrivedAt), req.user.id])));
/* Sitting in class, but the camera, the passkey or the class list is in the way */
// The session is never taken from what the page says: it is the one whose QR they scanned, or one of their own classes running now.
// A held scan that has done its work, so it is not taken for the next class: they are present there, or were refused and it is over.
const settled = (session, u) => one(`SELECT 1 FROM sessions s WHERE s.id = $1 AND (EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = s.id AND a.roll = $2 AND a.present)
  OR s.ended_at IS NOT NULL AND EXISTS (SELECT 1 FROM mark_requests k WHERE k.session_id = s.id AND k.student_id = $3 AND k.refused_at IS NOT NULL))`, [session, u.roll, u.id]);
r.post('/my/request', need('student', 'setup'), h(async (req, res) => {
  const u = req.user; let why = ['camera', 'scan', 'passkey', 'list'].includes(req.body.why) ? req.body.why : 'scan';
  const t = unseal('ask', req.body.ask); if (t?.student !== u.id && why === 'list') why = 'scan'; // only a scan by their own login shows that
  const held = unseal('scan', cookies(req).nt_scan); let session = t?.student === u.id ? t.session : null;
  if (!session && held) { const s = await lecture(held.session); if (s && (!s.ended_at || held.at <= +s.ended_at) && !await settled(s.id, u)) session = s.id; }
  const scanned = !!session;
  if (!session) session = (await one(`SELECT s.id FROM sessions s JOIN attendance a ON a.session_id = s.id AND a.roll = $1 WHERE s.ended_at IS NULL ORDER BY a.present, s.started_at DESC LIMIT 1`, [u.roll]))?.id;
  if (scanned && !await lecture(session)) return { state: 'gone' }; // the wrong class was on the screen, and nothing of it is kept
  // Meanwhile someone of their batch was let in. Then their scan is enough.
  if (t?.student === u.id && await letIn(session, u.id)) { asks.known(session, [u.id]); await saveMarks(session, [{ id: scanId(session, u.roll), roll: u.roll, present: true }], { source: 'scan', id: u.id }); }
  if (!session) fail(409, 'None of your classes is taking attendance right now.', 'none');
  await q('INSERT INTO mark_requests (student_id, session_id, why, scanned) VALUES ($1,$2,$3,$4) ON CONFLICT (session_id, student_id) DO UPDATE SET scanned = mark_requests.scanned OR excluded.scanned', [u.id, session, why, scanned]);
  if (u.kind === 'setup') await stayToLook(req, res);
  return one(`${asks.SEE} WHERE k.student_id = $1 AND k.session_id = $2`, [u.id, session]);
}));
r.get('/my/request', need('student', 'setup'), h(async req => ({ request: await asks.latest(req.user.id) || null })));
// They ask to leave a class, and its professor decides. Someone who was kept has to speak to the professor.
r.post('/my/classes/:id/leave', need('student', 'setup'), h(async req => {
  const c = [id(req.params.id), req.user.roll]; if (req.body.cancel) { await q('UPDATE roster SET leave_asked = NULL WHERE classroom_id = $1 AND roll = $2', c); return { ok: true }; }
  if (!(await q('UPDATE roster SET leave_asked = coalesce(leave_asked, now()) WHERE classroom_id = $1 AND roll = $2 AND leave_kept IS NULL RETURNING 1', c)).length) fail(409, 'Speak to your professor about this class.');
  return { ok: true };
}));
r.get('/my/classes/:id', need('student', 'setup'), h(req => sessionsOf(req.user.roll, id(req.params.id), mine)));
module.exports = r;
module.exports.recordScan = recordScan;
