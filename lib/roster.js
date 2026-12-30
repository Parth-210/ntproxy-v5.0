// Who is in a class, and how they come and go. A class list changes only here, so nobody's record is left half right.
// run: the one from tx, so that a list and what follows from it are saved together. students: { roll, name }.
const { q } = require('./db');
const two = l => [l.map(s => s.roll), l.map(s => s.name)];

// On the list from now on, and in a session that is running. session: the one they joined in, by scanning or by a request.
async function join(run, room, students, session = null) {
  await run('INSERT INTO roster (classroom_id, roll, name, joined_in) SELECT $1, x.*, $4::uuid FROM unnest($2::text[], $3::text[]) x ON CONFLICT (classroom_id, roll) DO UPDATE SET name = excluded.name, joined_in = excluded.joined_in', [room, ...two(students), session]);
  await run('INSERT INTO attendance (session_id, roll, name) SELECT s.id, x.* FROM sessions s, unnest($2::text[], $3::text[]) x WHERE s.classroom_id = $1 AND s.ended_at IS NULL ON CONFLICT DO NOTHING', [room, ...two(students)]);
}
// Whoever joins late missed what was held before, so those sessions have them as absent. An archived one never does.
const late = (run, room, students) => run(`WITH a AS (INSERT INTO attendance (session_id, roll, name) SELECT s.id, x.* FROM sessions s, unnest($2::text[], $3::text[]) x
      WHERE s.classroom_id = $1 AND s.ended_at IS NOT NULL AND s.counts IS NOT FALSE ON CONFLICT DO NOTHING RETURNING session_id, roll), l AS (SELECT roll, array_agg(session_id) AS ids FROM a GROUP BY roll)
  UPDATE roster r SET missed = l.ids FROM l WHERE r.classroom_id = $1 AND r.roll = l.roll`, [room, ...two(students)]);
// Off the list. Everything marked for them stays, but the sessions from before they joined let go of them again.
const leave = async (run, room, rolls) => (await run(`WITH g AS (DELETE FROM roster WHERE classroom_id = $1 AND roll = ANY($2) RETURNING roll, missed), d AS (DELETE FROM attendance a USING g WHERE a.roll = g.roll AND a.session_id = ANY(g.missed) AND a.source IS NULL
      AND NOT EXISTS (SELECT 1 FROM attendance_log l WHERE l.session_id = a.session_id AND l.roll = a.roll))
  SELECT roll FROM g ORDER BY roll`, [room, rolls])).map(s => s.roll);

// Someone took them off the list. That answers what they still wait for in this class too, so it leaves their phone.
const remove = async (run, room, rolls) => {
  const l = await leave(run, room, rolls); if (!l.length) return l;
  await run(`UPDATE mark_requests k SET refused_at = now() FROM students t, sessions s WHERE t.id = k.student_id AND s.id = k.session_id AND s.classroom_id = $1 AND t.roll = ANY($2) AND k.refused_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = s.id AND a.roll = t.roll AND a.source IS NOT NULL)`, [room, l]); return l;
};

// A class without a list: whoever scans its first session joins. One statement, and it waits for a session that is being taken
// back at that moment, so nobody can join it afterwards.
const scanIn = async (session, student) => (await q(`WITH s AS (SELECT id, classroom_id FROM sessions WHERE id = $1 AND joins AND counts IS NOT FALSE FOR SHARE),
    r AS (INSERT INTO roster (classroom_id, roll, name, joined_in) SELECT s.classroom_id, t.roll, t.name, s.id FROM s, students t WHERE t.id = $2 ON CONFLICT DO NOTHING),
    a AS (INSERT INTO attendance (session_id, roll, name) SELECT s.id, t.roll, t.name FROM s, students t WHERE t.id = $2 ON CONFLICT DO NOTHING) SELECT 1 FROM s`, [session, student])).length > 0;
// Later sessions of such a class: whoever has a batchmate in it joins by scanning too, on any day. The professor's word goes
// first, so someone they removed, or whose request they rejected, has to ask. An archived session says nothing about anyone.
const SAME = `t.admission_year = m.admission_year AND t.program IS NOT NULL AND (t.program, t.branch, t.specialization) IS NOT DISTINCT FROM (m.program, m.branch, m.specialization)`;
const ASIDE = (room, session) => `(EXISTS (SELECT 1 FROM attendance x JOIN sessions o ON o.id = x.session_id WHERE x.roll = t.roll AND o.classroom_id = ${room} AND o.id <> ${session} AND o.counts IS NOT FALSE)
    OR EXISTS (SELECT 1 FROM mark_requests x JOIN sessions o ON o.id = x.session_id WHERE x.student_id = t.id AND o.classroom_id = ${room} AND x.refused_at IS NOT NULL AND o.counts IS NOT FALSE))`;
// The class is locked for sharing, so many can join at once, but not while an approval brings in their batch.
const letIn = async (session, student) => (await q(`WITH s AS (SELECT s.id, s.classroom_id FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE s.id = $1 AND c.by_scan AND s.counts IS NOT FALSE FOR SHARE),
    ok AS (SELECT s.id, s.classroom_id, t.roll, t.name FROM s, students t WHERE t.id = $2 AND NOT ${ASIDE('s.classroom_id', 's.id')}
      AND NOT EXISTS (SELECT 1 FROM attendance x WHERE x.session_id = s.id AND x.roll = t.roll)
      AND EXISTS (SELECT 1 FROM roster r JOIN students m ON m.roll = r.roll WHERE r.classroom_id = s.classroom_id AND ${SAME})),
    past AS (INSERT INTO attendance (session_id, roll, name) SELECT o.id, ok.roll, ok.name FROM ok JOIN sessions o ON o.classroom_id = ok.classroom_id AND o.id <> ok.id AND o.ended_at IS NOT NULL AND o.counts IS NOT FALSE ON CONFLICT DO NOTHING RETURNING session_id),
    r AS (INSERT INTO roster (classroom_id, roll, name, joined_in, missed) SELECT classroom_id, roll, name, id, (SELECT array_agg(session_id) FROM past) FROM ok ON CONFLICT DO NOTHING),
    a AS (INSERT INTO attendance (session_id, roll, name) SELECT id, roll, name FROM ok ON CONFLICT DO NOTHING) SELECT 1 FROM ok`, [session, student])).length > 0;
// The rest of a batch, once one of it was approved: those who scanned this session while logged in and are not marked yet.
// scanned: the ids of those who scanned without asking.
const batchmates = (run, s, roll, scanned) => run(`SELECT t.id, t.roll, t.name, EXISTS (SELECT 1 FROM roster r WHERE r.classroom_id = $2 AND r.roll = t.roll) AS listed FROM students t JOIN students m ON m.roll = $3 AND ${SAME}
  WHERE t.active AND t.roll <> m.roll AND (t.id = ANY($4::bigint[]) OR EXISTS (SELECT 1 FROM mark_requests k WHERE k.session_id = $1 AND k.student_id = t.id AND k.why = 'list' AND k.scanned))
    AND NOT EXISTS (SELECT 1 FROM mark_requests k WHERE k.session_id = $1 AND k.student_id = t.id AND k.refused_at IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = $1 AND a.roll = t.roll AND a.source IS NOT NULL)
    AND (EXISTS (SELECT 1 FROM roster r WHERE r.classroom_id = $2 AND r.roll = t.roll) OR NOT ${ASIDE('$2', '$1')}) ORDER BY t.roll`, [s.id, s.classroom_id, roll, scanned]);
// The professor brought a list of their own. From now on it decides who is in the class.
async function listed(run, room) {
  await run('UPDATE classrooms SET by_scan = FALSE WHERE id = $1 AND by_scan', [room]); await run('UPDATE sessions SET joins = FALSE WHERE classroom_id = $1 AND ended_at IS NULL AND joins', [room]);
}
// The session was a mistake: whoever joined in it leaves with it, but not someone who was also present on another day. It
// remembers them, so restoring it brings them back.
const joinedIn = (run, s) => run(`SELECT r.roll FROM roster r WHERE r.classroom_id = $1 AND r.joined_in = $2
  AND NOT EXISTS (SELECT 1 FROM attendance a JOIN sessions o ON o.id = a.session_id WHERE a.roll = r.roll AND a.present AND o.classroom_id = $1 AND o.id <> $2 AND o.counts IS NOT FALSE)`, [s.classroom_id, s.id]);
async function takeOut(run, s) {
  const l = await leave(run, s.classroom_id, (await joinedIn(run, s)).map(x => x.roll));
  if (l.length) await run('UPDATE sessions SET took_out = $2 WHERE id = $1', [s.id, l]); return l.length;
}
async function putBack(run, s) {
  const l = await run('SELECT a.roll, a.name FROM attendance a WHERE a.session_id = $1 AND a.roll = ANY($3) AND NOT EXISTS (SELECT 1 FROM roster r WHERE r.classroom_id = $2 AND r.roll = a.roll)', [s.id, s.classroom_id, s.took_out || []]);
  if (l.length) { await join(run, s.classroom_id, l, s.id); await late(run, s.classroom_id, l); }
  if (s.took_out) await run('UPDATE sessions SET took_out = NULL WHERE id = $1', [s.id]); return l.length;
}
module.exports = { join, late, leave, remove, scanIn, letIn, batchmates, listed, SAME, joinedIn, takeOut, putBack, MAX: 1000 };
