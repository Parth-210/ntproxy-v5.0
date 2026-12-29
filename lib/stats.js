// The numbers behind the admins' Stats page, in one compact answer that the page filters by itself. It reads every mark there
// is, so it runs one query after another and is kept for two minutes: students scanning never wait for it.
const { q } = require('./db'), { counted } = require('./sessions'), { minAttendance: min } = require('./config');
const OK = `ok AS MATERIALIZED (SELECT s.id, s.classroom_id, s.started_at FROM sessions s WHERE ${counted})`, HAND = `count(*) FILTER (WHERE a.present AND a.source <> 'scan')::int`;
const since = days => ['', 'AND a.present', `AND a.present AND a.source <> 'scan'`].map(x => `count(*) FILTER (WHERE ok.started_at > now() - interval '${days} days' ${x})::int`).join(', ');

async function work() {
  const lectures = await q(`WITH ${OK} SELECT ok.id, ok.classroom_id AS class, ok.started_at, (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM a.marked_at - ok.started_at)) FROM attendance a WHERE a.session_id = ok.id AND a.present AND a.source = 'scan') AS half FROM ok ORDER BY ok.started_at`);
  const groups = await q(`WITH ${OK} SELECT ok.id, t.admission_year AS batch, concat_ws(' ', t.program, t.branch, t.specialization) AS branch, count(*)::int AS total, count(*) FILTER (WHERE a.present)::int AS present, ${HAND} AS hand
    FROM ok JOIN attendance a ON a.session_id = ok.id LEFT JOIN students t ON t.roll = a.roll GROUP BY 1, 2, 3`);
  const people = await q({ text: `WITH ${OK}, n AS (SELECT a.roll, count(*)::int, count(*) FILTER (WHERE a.present)::int, ${HAND}, ${since(30)}, ${since(7)}, ${since(14)} FROM ok JOIN attendance a ON a.session_id = ok.id GROUP BY 1)
    SELECT t.id, t.roll, t.name, t.admission_year, concat_ws(' ', t.program, t.branch, t.specialization), CASE WHEN t.tester THEN 0 ELSE (SELECT count(*)::int FROM reset_requests r WHERE r.student_id = t.id AND r.status = 'approved') END, n.* FROM n JOIN students t ON t.roll = n.roll WHERE t.active ORDER BY t.roll`, rowMode: 'array' });
  const classes = await q('SELECT c.id, c.name, p.id AS professor, p.name AS by FROM classrooms c JOIN professors p ON p.id = c.professor_id');
  // Batch and branch are sent once and pointed at by number.
  const sections = [], find = (batch, branch) => { const i = sections.findIndex(s => s.batch === batch && s.branch === branch); return i >= 0 ? i : sections.push({ batch, branch }) - 1; }, parts = new Map();
  for (const g of groups) { if (!parts.has(g.id)) parts.set(g.id, []); parts.get(g.id).push([find(g.batch, g.branch), g.total, g.present, g.hand]); }
  return { min, at: Date.now(), sections, classes: classes.map(c => [c.id, c.name, c.professor, c.by]),
    // [class, when, seconds until half of those who scanned had scanned, [[section, students, present, marked by hand], ...]]
    sessions: lectures.map(s => [s.class, +s.started_at, s.half == null ? null : Math.max(0, Math.round(s.half)), parts.get(s.id) || []]),
    // [id, roll, name, section, passkey resets, all so far, last 30 days, last 7 days, last 14 days], each period as [sessions, present, marked by hand]
    students: people.map(([id, roll, name, batch, branch, resets, , ...n]) => [id, roll, name, find(batch, branch), resets, n.slice(0, 3), n.slice(3, 6), n.slice(6, 9), n.slice(9, 12)]) };
}
let kept = null; const KEEP = process.env.NODE_ENV === 'test' ? 0 : 120e3;
module.exports = () => { if (!kept || kept.until < Date.now()) { const x = kept = { until: Date.now() + KEEP, answer: work() }; x.answer.catch(() => { if (kept === x) kept = null; }); } return kept.answer; };
