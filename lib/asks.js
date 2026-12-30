// A student who sits in class but can't scan asks to be marked present. Nobody is marked by asking: a professor or an admin
// decides. What became of a request follows from the attendance itself, so marking the student anywhere answers it too.
const { q, one } = require('./db');
const FROM = `FROM mark_requests k JOIN students t ON t.id = k.student_id JOIN sessions s ON s.id = k.session_id JOIN classrooms c ON c.id = s.classroom_id
  JOIN professors p ON p.id = c.professor_id LEFT JOIN attendance a ON a.session_id = s.id AND a.roll = t.roll`;
const WAITING = `k.refused_at IS NULL AND a.source IS NULL`, OPEN = `${WAITING} AND s.counts IS NOT FALSE AND k.created_at > now() - interval '30 days'`;
// batch: only where approving one lets in the others of their batch who scanned.
const SEE = `SELECT k.id, k.why, k.scanned, CASE WHEN c.by_scan AND a.roll IS NULL AND k.why = 'list' AND t.program IS NOT NULL AND t.admission_year IS NOT NULL THEN concat_ws(', ', concat_ws(' ', t.program, t.branch, t.specialization), t.admission_year) END AS batch, k.created_at AS asked_at, t.roll, t.name, s.id AS session, s.name AS lecture, s.started_at, s.ended_at, c.id AS room, c.name AS class, p.name AS professor, (a.roll IS NULL) AS unlisted, a.marked_at AS at,
  CASE WHEN s.counts IS FALSE THEN 'gone' WHEN a.present THEN 'present' WHEN ${WAITING} THEN 'waiting' ELSE 'refused' END AS state ${FROM}`;

// Those still waiting, oldest first. The condition picks whose.
const waiting = (where = 'true', v = []) => q(`${SEE} WHERE ${OPEN} AND ${where} ORDER BY k.created_at, k.id LIMIT 300`, v);
// Only how many wait in each session, the latest first.
const tally = (where, v) => q(`SELECT s.id AS session, c.name AS class, s.started_at, count(*)::int AS n ${FROM} WHERE ${OPEN} AND ${where} GROUP BY s.id, c.name ORDER BY s.started_at DESC`, v);
const latest = student => one(`${SEE} WHERE k.student_id = $1 AND k.created_at > now() - interval '30 days' ORDER BY k.created_at DESC, k.id DESC LIMIT 1`, [student]);
// Who scanned a session without being on its list. When they are many, the projector asks whether it is the wrong class. That is
// only a hint, so it is not in the database.
const odd = new Map(), strange = (session, student) => { if (!odd.has(session)) { if (odd.size > 300) odd.delete(odd.keys().next().value); odd.set(session, new Set()); } odd.get(session).add(student); }, strangers = session => odd.get(session)?.size || 0, who = session => [...odd.get(session) || []], known = (session, ids) => ids.forEach(i => odd.get(session)?.delete(i));
module.exports = { waiting, tally, latest, strange, strangers, who, known, OPEN, SEE };
