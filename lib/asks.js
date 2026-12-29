// A student who sits in class but can't scan asks to be marked present. Nobody is marked by asking: a professor or an admin
// decides. What became of a request follows from the attendance itself, so marking the student anywhere answers it too.
const { q, one } = require('./db');
const FROM = `FROM mark_requests k JOIN students t ON t.id = k.student_id JOIN sessions s ON s.id = k.session_id JOIN classrooms c ON c.id = s.classroom_id
  JOIN professors p ON p.id = c.professor_id LEFT JOIN attendance a ON a.session_id = s.id AND a.roll = t.roll`;
const WAITING = `k.refused_at IS NULL AND a.source IS NULL`;
const SEE = `SELECT k.id, k.why, k.scanned, k.created_at AS asked_at, t.roll, t.name, s.id AS session, s.name AS lecture, s.started_at, s.ended_at, c.id AS room, c.name AS class, p.name AS professor, (a.roll IS NULL) AS unlisted, a.marked_at AS at,
  CASE WHEN a.present THEN 'present' WHEN ${WAITING} THEN 'waiting' ELSE 'refused' END AS state ${FROM}`;
// Those still waiting, oldest first. The condition picks whose.
const waiting = (where = 'true', v = []) => q(`${SEE} WHERE ${WAITING} AND s.counts IS NOT FALSE AND k.created_at > now() - interval '30 days' AND ${where} ORDER BY k.created_at, k.id LIMIT 300`, v);
const latest = student => one(`${SEE} WHERE k.student_id = $1 AND k.created_at > now() - interval '30 days' ORDER BY k.created_at DESC, k.id DESC LIMIT 1`, [student]);
module.exports = { waiting, latest, SEE };
