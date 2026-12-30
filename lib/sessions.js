const { createHash } = require('crypto');
const { q, one } = require('./db');
const { fail } = require('./http');
const { qrMinutes, minAttendance } = require('./config');
const { OPEN } = require('./asks');

// The one rule for what counts: the session has ended and someone was present, unless its
// professor or an admin decided otherwise. Used with sessions named s.
const counted = `(s.ended_at IS NOT NULL AND coalesce(s.counts, EXISTS (SELECT 1 FROM attendance z WHERE z.session_id = s.id AND z.present)))`;
// On a student's own pages, a session still running counts as soon as they are marked present, and one they sent a request
// for counts only once it is answered. Used with their waiting requests named k.
const mine = `((${counted} AND k.id IS NULL) OR (s.ended_at IS NULL AND a.present))`;
const state = `${counted} AS counted, (s.counts IS FALSE) AS archived`;

// The lecture, if this person may open it. A projector may open only its own, and only until it ends.
async function open(user, id) {
  const s = await one(`SELECT s.*, c.name AS class_name, c.by_scan, c.professor_id, p.name AS professor FROM sessions s
    JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id WHERE s.id = $1`, [id]);
  const ok = s && (user.role === 'admin' || (user.role === 'professor' && s.professor_id === user.id &&
    (user.kind === 'full' || (user.session_id === s.id && !s.ended_at))));
  return ok ? s : fail(404, 'This session is not open here.', 'gone');
}
async function classroom(user, id) {
  const c = await one('SELECT c.*, p.name AS professor FROM classrooms c JOIN professors p ON p.id = c.professor_id WHERE c.id = $1', [id]);
  return c && (user.role === 'admin' || c.professor_id === user.id) ? c : fail(404, 'Classroom not found.');
}
async function start(classroomId, at) {
  const c = await one('SELECT by_scan, EXISTS (SELECT 1 FROM roster WHERE classroom_id = c.id) AS listed FROM classrooms c WHERE id = $1', [classroomId]);
  if (!c.listed && !c.by_scan) fail(400, 'Add students to this classroom first.');
  // One that was never ended, such as after a power cut, is closed first once its time is long over, so this starts a new session.
  await q(`UPDATE sessions SET ended_at = qr_closes_at WHERE classroom_id = $1 AND ended_at IS NULL AND qr_closes_at < now() - interval '30 minutes'`, [classroomId]);
  // One statement, so a lecture can't exist without its class list. If it is already running, open that one. Students join by
  // scanning only while the class has none.
  const made = await one(`WITH s AS (
      INSERT INTO sessions (classroom_id, started_at, qr_closes_at, joins) SELECT c.id, $2::timestamptz, $2::timestamptz + $3 * interval '1 minute', c.by_scan AND NOT EXISTS (SELECT 1 FROM roster WHERE classroom_id = c.id) FROM classrooms c WHERE c.id = $1
      ON CONFLICT (classroom_id) WHERE ended_at IS NULL DO NOTHING RETURNING id),
    a AS (INSERT INTO attendance (session_id, roll, name) SELECT s.id, r.roll, r.name FROM s, roster r WHERE r.classroom_id = $1)
    SELECT id FROM s`, [classroomId, new Date(at), qrMinutes]);
  return (made || await one('SELECT id FROM sessions WHERE classroom_id = $1 AND ended_at IS NULL', [classroomId]) || fail(409, 'Please try again.')).id;
}
const saveMarks = (session, marks, by, run = q) => run(`SELECT m.roll, m.present, m.source FROM unnest($1::uuid[], $2::text[], $3::boolean[], $4::uuid[]) WITH ORDINALITY AS x(id, roll, present, undoes, n),
  LATERAL mark(x.id, $5, x.roll, x.present, $6, $7, $8, $9, x.undoes) m`,
  [marks.map(m => m.id), marks.map(m => m.roll), marks.map(m => m.present), marks.map(m => m.undoes || null), session, by.source, by.id, !!by.projector, by.reason || null]);
// One fixed id per student per lecture, so scanning twice or retrying can't mark twice.
function scanId(session, roll) {
  const h = createHash('sha256').update(`scan:${session}:${roll}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
// One student's attendance a in the sessions s, with their request k where one is still waiting.
const ASKED = `k AS (SELECT k.* FROM mark_requests k JOIN students t ON t.id = k.student_id WHERE t.roll = $1)`, THEIRS = `FROM attendance a JOIN sessions s ON s.id = a.session_id LEFT JOIN k ON k.session_id = s.id AND ${OPEN}`;
// Every classroom a student is in, with what counts for them, and how many of their requests are still waiting. all: for admins,
// also those that are archived or that the student has left. leave: whether they asked to leave.
const classesOf = (roll, all = false, rule = counted) => q(`WITH ${ASKED}, t AS (SELECT classroom_id, count(*) FILTER (WHERE counted)::int AS held, count(*) FILTER (WHERE counted AND present)::int AS present, count(asked)::int AS waiting
    FROM (SELECT s.classroom_id, a.present, ${rule} AS counted, k.id AS asked ${THEIRS} WHERE a.roll = $1) x GROUP BY 1)
  SELECT c.id, c.name, p.name AS professor, (c.archived_at IS NOT NULL) AS archived, coalesce(t.held, 0) AS held, coalesce(t.present, 0) AS present, coalesce(t.waiting, 0) AS waiting, (r.roll IS NOT NULL) AS listed, CASE WHEN r.leave_asked IS NOT NULL THEN 'asked' WHEN r.leave_kept IS NOT NULL THEN 'kept' END AS leave
  FROM classrooms c JOIN professors p ON p.id = c.professor_id LEFT JOIN t ON t.classroom_id = c.id LEFT JOIN roster r ON r.classroom_id = c.id AND r.roll = $1
  WHERE (r.roll IS NOT NULL OR t.waiting > 0 OR $2 AND t.held > 0) AND ($2 OR c.archived_at IS NULL) ORDER BY 4, c.name, c.id`, [roll, all]);
// One student's sessions, the latest first: those that count, and those they sent a request for that nobody has answered.
const sessionsOf = (roll, room = null, rule = counted) => q(`WITH ${ASKED} SELECT * FROM (SELECT s.id, s.name, s.started_at, c.name AS class, a.present, a.source, a.marked_at, ${rule} AS counted, k.created_at AS asked_at
    ${THEIRS} JOIN classrooms c ON c.id = s.classroom_id WHERE a.roll = $1 AND ($2::bigint IS NULL OR c.id = $2)) x WHERE counted OR asked_at IS NOT NULL ORDER BY started_at DESC`, [roll, room]);
// How many sessions in a row a student can still miss and keep the minimum. When they are
// already below it, a negative number: how many they must attend in a row to reach it.
function spare(present, held, min = minAttendance) {
  const over = 100 * present - min * held;
  return over >= 0 ? Math.floor(over / min) : -Math.ceil(-over / (100 - min));
}
module.exports = { open, classroom, start, saveMarks, scanId, counted, mine, state, classesOf, sessionsOf, spare };
