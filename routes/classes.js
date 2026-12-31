const { q, one, tx } = require('../lib/db');
const { h, fail, text, uuid, id, limiter } = require('../lib/http');
const { randomUUID } = require('crypto');
const { need, projectorKey, lock, unlock, stay } = require('../lib/auth');
const { readClassList, write, ROLL, clean } = require('../lib/csv');
const { ahead } = require('../lib/qr');
const { addMinutes, addWhenLeft, minAttendance: min } = require('../lib/config');
const { reset } = require('../lib/passkeys'), note = require('../lib/note');
const { blend } = require('../lib/batch');
const S = require('../lib/sessions'), { counted } = S, asks = require('../lib/asks'), R = require('../lib/roster'), { join, late, MAX } = R;
const { dayTime, date } = require('../lib/time');
const r = require('express').Router();
const prof = need('professor', 'admin'), screen = need('professor', 'admin', 'projector');

// Anyone can register as a professor. Until an admin confirms them, they only see students who came to them by scanning or asking.
const isNew = async u => u.role === 'professor' && (await one('SELECT self_added FROM professors WHERE id = $1', [u.id])).self_added;
const known = async u => { if (await isNew(u)) fail(403, 'Your account is new. You can do this once the college has confirmed it.', 'new'); };

/* Class lists */
// Only students on the college list can join a classroom, because only they can sign in and scan.
const BATCH = `concat_ws(', ', NULLIF(concat_ws(' ', program, branch, specialization), ''), admission_year::text) AS batch`;
async function match(students) {
  const known = new Map((await q(`SELECT roll, name, ${BATCH} FROM students WHERE active AND roll = ANY($1)`, [students.map(s => s.roll)])).map(s => [s.roll, s]));
  return { students: students.filter(s => known.has(s.roll)).map(s => known.get(s.roll)), unknown: students.filter(s => !known.has(s.roll)) };
}
function rolls(v) {
  if (!Array.isArray(v) || v.length > MAX) fail(400, `A classroom can hold up to ${MAX} students.`);
  return [...new Set(v.map(x => { const roll = clean(typeof x === 'string' ? x : x?.roll); if (!ROLL.test(roll)) fail(400, `${roll.slice(0, 30) || 'A blank row'} is not a full roll number.`); return roll; }))].map(roll => ({ roll }));
}
r.post('/class-list/check', prof, h(async req => {
  await known(req.user);
  const got = readClassList(req.body.csv);
  if (got.error) fail(400, got.error, 'file');
  if (got.students.length > MAX) fail(400, `This file has ${got.students.length} students. A classroom can hold up to ${MAX}.`, 'file');
  return { ...(await match(got.students)), problems: got.problems };
}));
r.get('/college-list', prof, h(async req => (await known(req.user), q(`SELECT roll, name, ${BATCH} FROM students WHERE active ORDER BY roll`))));

r.get('/classrooms', screen, h(req => q(`SELECT c.id, c.name, c.by_scan, (SELECT count(*)::int FROM roster WHERE classroom_id = c.id) AS students,
  (SELECT id FROM sessions WHERE classroom_id = c.id AND ended_at IS NULL) AS live, (SELECT max(started_at) FROM sessions WHERE classroom_id = c.id AND counts IS NOT FALSE) AS last
  FROM classrooms c WHERE c.professor_id = $1 AND c.archived_at IS NULL ORDER BY c.name`, [req.user.role === 'admin' ? 0 : req.user.id])));
// Put away by its professor. It can always be brought back.
r.get('/classrooms/archived', need('professor'), h(req => q(`SELECT c.id, c.name, (SELECT count(*)::int FROM sessions WHERE classroom_id = c.id) AS sessions FROM classrooms c WHERE c.professor_id = $1 AND c.archived_at IS NOT NULL ORDER BY c.archived_at DESC`, [req.user.id])));
// The groups of students in each classroom, for its one-line description.
const groups = (where, v) => q(`SELECT DISTINCT r.classroom_id AS classroom, t.program, t.branch, t.specialization, t.admission_year AS year FROM roster r JOIN classrooms c ON c.id = r.classroom_id JOIN students t ON t.roll = r.roll WHERE ${where}`, v);
// Who came how often, for everyone now on the list. The condition picks the classrooms c.
// Two plain queries put together here: as one, the database could take seconds once there were many sessions.
async function records(where, v) {
  const [list, came] = await Promise.all([
    q(`SELECT r.classroom_id AS classroom, r.roll, r.name FROM roster r JOIN classrooms c ON c.id = r.classroom_id WHERE ${where} ORDER BY r.roll`, v),
    q(`SELECT s.classroom_id AS classroom, a.roll, count(*)::int AS held, count(*) FILTER (WHERE a.present)::int AS present FROM attendance a JOIN sessions s ON s.id = a.session_id JOIN classrooms c ON c.id = s.classroom_id
      WHERE ${where} AND ${counted} GROUP BY s.classroom_id, a.roll`, v)]);
  const at = new Map(came.map(x => [x.classroom + ' ' + x.roll, x]));
  return list.map(p => { const x = at.get(p.classroom + ' ' + p.roll); return { ...p, held: x?.held || 0, present: x?.present || 0 }; });
}
// The home page: every classroom in numbers, the latest sessions, and who comes least.
r.get('/overview', need('professor'), h(async req => {
  const mine = 'c.professor_id = $1 AND c.archived_at IS NULL', me = [req.user.id];
  const [leaving, rooms, people, mix, sessions, recent, { archived }] = await Promise.all([
    q(`SELECT c.id AS room, c.name AS class, count(*)::int AS n FROM roster r JOIN classrooms c ON c.id = r.classroom_id WHERE ${mine} AND r.leave_asked IS NOT NULL GROUP BY c.id ORDER BY c.name`, me),
    // ended: also those that count for nobody, because nobody was marked present.
    q(`SELECT c.id, c.name, c.by_scan, (SELECT count(*)::int FROM sessions s WHERE s.classroom_id = c.id AND ${counted}) AS sessions, (SELECT count(*)::int FROM sessions s WHERE s.classroom_id = c.id AND s.ended_at IS NOT NULL AND s.counts IS NOT FALSE) AS ended FROM classrooms c WHERE ${mine} ORDER BY c.name`, me),
    records(mine, me), groups(mine, me),
    q(`SELECT l.id, l.name, l.started_at, l.ended_at, l.classroom, l.class, l.nth, n.total, n.present FROM (SELECT * FROM (SELECT s.id, s.name, s.started_at, s.ended_at, s.counts, c.id AS classroom, c.name AS class, row_number() OVER (PARTITION BY c.id ORDER BY s.started_at, s.id)::int AS nth
      FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE ${mine}) s WHERE s.counts IS NOT FALSE ORDER BY s.ended_at IS NULL DESC, s.started_at DESC LIMIT 4) l,
      LATERAL (SELECT count(*)::int AS total, count(*) FILTER (WHERE a.present)::int AS present FROM attendance a WHERE a.session_id = l.id) n ORDER BY l.ended_at IS NULL DESC, l.started_at DESC`, me),
    // The last sessions of each class, for its small chart.
    q(`SELECT l.classroom, l.id, l.started_at, n.total, n.present FROM (SELECT c.id AS classroom, s.id, s.started_at FROM classrooms c, LATERAL (SELECT s.id, s.started_at FROM sessions s WHERE s.classroom_id = c.id AND ${counted} ORDER BY s.started_at DESC LIMIT 10) s WHERE ${mine}) l,
      LATERAL (SELECT count(*)::int AS total, count(*) FILTER (WHERE a.present)::int AS present FROM attendance a WHERE a.session_id = l.id) n ORDER BY l.started_at`, me),
    one('SELECT count(*)::int AS archived FROM classrooms WHERE professor_id = $1 AND archived_at IS NOT NULL', me)
  ]);
  const low = people.filter(p => 100 * p.present < min * p.held), add = (l, k) => l.reduce((n, p) => n + p[k], 0);
  return { min, archived, asks: await asks.tally(mine, me), leaving, students: new Set(people.map(p => p.roll)).size, low: new Set(low.map(p => p.roll)).size, sessions,
    classes: rooms.map(c => { const l = people.filter(p => p.classroom === c.id); return { ...c, batch: blend(mix.filter(g => g.classroom === c.id)), students: l.length, held: add(l, 'held'), present: add(l, 'present'), low: low.filter(p => p.classroom === c.id).length, recent: recent.filter(s => s.classroom === c.id).map(({ classroom, ...s }) => s) }; }),
    lowest: low.sort((a, b) => a.present / a.held - b.present / b.held || b.held - a.held).slice(0, 4) };
}));
// On a classroom PC a professor without a class makes one by its name alone, and students join by scanning.
r.post('/classrooms', need('professor', 'projector'), h(async req => {
  if (req.user.kind === 'projector') return one('INSERT INTO classrooms (professor_id, name, by_scan) VALUES ($1,$2,TRUE) RETURNING id, name, by_scan', [req.user.id, text(req.body.name, 80, 'The class name')]);
  if (req.body.students?.length) await known(req.user); const name = text(req.body.name, 80, 'The classroom name'), { students } = await match(rolls(req.body.students || []));
  return tx(async run => {
    const [c] = await run('INSERT INTO classrooms (professor_id, name) VALUES ($1,$2) RETURNING id, name', [req.user.id, name]);
    await join(run, c.id, students);
    return c;
  });
}));
r.get('/classrooms/:id', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  const [leaving, students, keys, mix, sessions, asked] = await Promise.all([
    q('SELECT roll FROM roster WHERE classroom_id = $1 AND leave_asked IS NOT NULL ORDER BY leave_asked, roll', [c.id]),
    records('c.id = $1', [c.id]),
    q('SELECT r.roll, k.created_at, k.last_used_at FROM roster r JOIN students s ON s.roll = r.roll JOIN passkeys k ON k.student_id = s.id WHERE r.classroom_id = $1', [c.id]),
    groups('c.id = $1', [c.id]),
    q(`SELECT s.id, s.name, s.started_at, s.ended_at, ${S.state}, count(a.roll)::int AS total, count(a.roll) FILTER (WHERE a.present)::int AS present,
        count(a.roll) FILTER (WHERE a.present AND a.source <> 'scan')::int AS by_hand
      FROM sessions s LEFT JOIN attendance a ON a.session_id = s.id WHERE s.classroom_id = $1 GROUP BY s.id ORDER BY s.started_at DESC`, [c.id]),
    asks.tally('c.id = $1', [c.id])
  ]);
  const key = new Map(keys.map(k => [k.roll, k])), wait = new Map(asked.map(k => [k.session, k.n]));
  return { id: c.id, name: c.name, by_scan: c.by_scan, professor: c.professor, archived: !!c.archived_at, batch: blend(mix), min, leaving: leaving.map(s => s.roll), sessions: sessions.map(s => ({ ...s, asks: wait.get(s.id) || 0 })),
    students: students.map(({ classroom, ...s }) => ({ ...s, joined: key.has(s.roll), passkey_at: key.get(s.roll)?.created_at, passkey_used: key.get(s.roll)?.last_used_at })) };
}));
// One student's record in this classroom.
r.get('/classrooms/:id/students/:roll', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id)), roll = clean(req.params.roll);
  const s = await one(`SELECT r.roll, r.name, st.email, (k.id IS NOT NULL) AS joined FROM roster r LEFT JOIN students st ON st.roll = r.roll LEFT JOIN passkeys k ON k.student_id = st.id WHERE r.classroom_id = $1 AND r.roll = $2`, [c.id, roll]);
  if (!s) fail(404, 'This student is not in this classroom.');
  return { ...s, sessions: await S.sessionsOf(roll, c.id) };
}));
// Kept in the admins' history when an admin did it. few: roll numbers, shortened when there are many.
const told = (run, req, c, what, detail, gone) => note(run, req.user, 'classes', what, `${c.name}, ${c.professor}`, detail, gone ? null : 'classrooms=' + c.id);
const few = l => l.slice(0, 20).join(', ') + (l.length > 20 ? ` and ${l.length - 20} more` : '');
r.patch('/classrooms/:id', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  // Whether students may join by scanning while the class has none.
  if (typeof req.body.by_scan === 'boolean') { await tx(async run => { await run('UPDATE classrooms SET by_scan = $2 WHERE id = $1', [c.id, req.body.by_scan]); await told(run, req, c, req.body.by_scan ? 'Students join by scanning' : 'Students no longer join by scanning'); }); return { ok: true }; }
  const name = text(req.body.name, 80, 'The classroom name');
  if (name !== c.name) await tx(async run => { await run('UPDATE classrooms SET name = $2 WHERE id = $1', [c.id, name]); await told(run, req, c, 'Renamed class', 'Now ' + name); });
  return { ok: true };
}));
// Whoever comes late was absent in the sessions held before, unless the professor says no: missed: false.
// A new upload replaces the list. Lectures already held keep the list they had, and nobody joins a running one by scanning any more.
r.put('/classrooms/:id/students', prof, h(async req => {
  await known(req.user);
  const c = await S.classroom(req.user, id(req.params.id)), { students } = await match(rolls(req.body.students));
  if (!students.length) fail(400, 'The new list has no students from the college list.');
  return tx(async run => {
    const was = new Set((await run('SELECT roll FROM roster WHERE classroom_id = $1', [c.id])).map(s => s.roll));
    const keep = new Set(students.map(s => s.roll)), removed = await R.remove(run, c.id, [...was].filter(x => !keep.has(x))), fresh = students.filter(s => !was.has(s.roll));
    await join(run, c.id, students); if (req.body.missed !== false) await late(run, c.id, fresh); await R.listed(run, c.id);
    if (fresh.length) await told(run, req, c, 'Added to class', few(fresh.map(s => s.roll))); if (removed.length) await told(run, req, c, 'Removed from class', few(removed));
    return { added: fresh.length, removed: removed.length };
  });
}));
r.post('/classrooms/:id/students', prof, h(async req => {
  await known(req.user);
  const c = await S.classroom(req.user, id(req.params.id)), { students, unknown } = await match(rolls(req.body.rolls));
  if (!students.length) fail(400, 'None of these students are on the college list.');
  return tx(async run => {
    const was = new Set((await run('SELECT roll FROM roster WHERE classroom_id = $1', [c.id])).map(s => s.roll)), fresh = students.filter(s => !was.has(s.roll));
    if (was.size + fresh.length > MAX) fail(400, `A classroom can hold up to ${MAX} students.`);
    // An uploaded file is their list, and so are the first ones picked. Adding someone while the first session fills changes nothing.
    if (c.by_scan && (req.body.file === true || (!was.size && !(await run('SELECT 1 FROM sessions WHERE classroom_id = $1 AND ended_at IS NULL AND joins', [c.id])).length))) await R.listed(run, c.id);
    await join(run, c.id, fresh); if (req.body.missed !== false) await late(run, c.id, fresh); if (fresh.length) await told(run, req, c, 'Added to class', few(fresh.map(s => s.roll)));
    return { added: fresh.length, unknown: unknown.map(s => s.roll) };
  });
}));
// Students who asked to leave: they go, or they are kept.
r.post('/classrooms/:id/leaving', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id)), l = rolls(req.body.rolls).map(s => s.roll);
  return tx(async run => {
    const asked = (await run('SELECT roll FROM roster WHERE classroom_id = $1 AND roll = ANY($2) AND leave_asked IS NOT NULL FOR UPDATE', [c.id, l])).map(s => s.roll); if (!asked.length) fail(409, 'This request was already answered or taken back.', 'answered');
    if (req.body.leave === true) await R.remove(run, c.id, asked); else await run('UPDATE roster SET leave_asked = NULL, leave_kept = now() WHERE classroom_id = $1 AND roll = ANY($2)', [c.id, asked]);
    await told(run, req, c, req.body.leave === true ? 'Removed from class' : 'Kept in class', few(asked)); return { done: asked.length };
  });
}));
r.post('/classrooms/:id/students/remove', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  return tx(async run => { const l = await R.remove(run, c.id, rolls(req.body.rolls).map(s => s.roll)); if (l.length) await told(run, req, c, 'Removed from class', few(l)); return { removed: l.length }; });
}));
r.delete('/classrooms/:id/students/:roll', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  await tx(async run => { const l = await R.remove(run, c.id, [clean(req.params.roll)]); if (l.length) await told(run, req, c, 'Removed from class', l[0]); });
  return { ok: true };
}));
// Only for students on this professor's own list. Every reset is kept where admins see it.
r.post('/classrooms/:id/students/:roll/reset-passkey', need('professor'), h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  await known(req.user);
  return tx(async run => {
    const [s] = await run(`SELECT s.id FROM students s JOIN roster r ON r.roll = s.roll AND r.classroom_id = $1 JOIN passkeys k ON k.student_id = s.id WHERE s.roll = $2 FOR UPDATE OF s`, [c.id, clean(req.params.roll)]);
    if (!s) fail(404, 'This student has no passkey to reset.');
    await reset(run, s.id, { professor: req.user.id });
    return { ok: true };
  });
}));
// Never destroys attendance: a classroom that has lectures is put away instead.
r.delete('/classrooms/:id', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  if (await one('SELECT id FROM sessions WHERE classroom_id = $1 AND ended_at IS NULL', [c.id])) fail(409, 'End the session that is running first.');
  // An admin only ever archives. An empty classroom is deleted when its own professor removes it.
  return tx(async run => {
    const [gone] = req.user.role === 'admin' ? [] : await run('DELETE FROM classrooms WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM sessions WHERE classroom_id = $1) RETURNING id', [c.id]);
    if (!gone) { await run('UPDATE classrooms SET archived_at = now() WHERE id = $1', [c.id]); await told(run, req, c, 'Archived class'); }
    return { deleted: !!gone };
  });
}));
r.post('/classrooms/:id/restore', prof, h(async req => { const c = await S.classroom(req.user, id(req.params.id)); await tx(async run => { await run('UPDATE classrooms SET archived_at = NULL WHERE id = $1', [c.id]); await told(run, req, c, 'Restored class'); }); return { ok: true }; }));

/* Lectures */
r.post('/classrooms/:id/start', need('professor', 'projector'), h(async req => {
  const c = await S.classroom(req.user, id(req.params.id));
  if (c.archived_at) fail(409, 'Restore this classroom first.');
  if (req.user.session_id) {
    const cur = await one('SELECT classroom_id FROM sessions WHERE id = $1 AND ended_at IS NULL', [req.user.session_id]);
    if (cur && cur.classroom_id !== c.id) fail(409, 'End the session on this screen first.');
  }
  // An empty class fills by scanning once they say so on the projector, so nobody is stuck in front of a class.
  if (req.body.scan === true) await q('UPDATE classrooms SET by_scan = TRUE WHERE id = $1 AND NOT by_scan AND NOT EXISTS (SELECT 1 FROM roster WHERE classroom_id = $1)', [c.id]);
  const session = await S.start(c.id, req.arrivedAt);
  if (req.user.kind !== 'projector') return { session };
  // From here this projector can open only this lecture, for up to 5 hours.
  await q(`UPDATE logins SET session_id = $2, expires_at = now() + interval '5 hours' WHERE token_hash = $1`, [req.user.token_hash, session]);
  return { session };
}));
// A lecture that was marked on paper, saved under the day and time it was held (India time). It comes in already ended, and
// everyone not named is absent. The page chooses the id, so sending it twice still saves it once.
r.post('/classrooms/:id/past', prof, h(async req => {
  const c = await S.classroom(req.user, id(req.params.id)), session = uuid(req.body.id), reason = because(req), here = rolls(req.body.present).map(s => s.roll);
  const day = String(req.body.date || ''), time = String(req.body.time || ''), at = new Date(`${day}T${time}:00+05:30`);
  if (c.archived_at) fail(409, 'Restore this classroom first.');
  // A day like 31 February would otherwise quietly become 3 March.
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^\d\d:\d\d$/.test(time) || isNaN(at) || dayTime(at) !== `${day} ${time}`) fail(400, 'Choose the date and time of the lecture.');
  if (at > req.arrivedAt) fail(400, 'This time has not come yet.');
  if (at < req.arrivedAt - 366 * 864e5) fail(400, 'This is more than a year ago. Check the date.');
  if (!here.length) fail(400, 'Mark at least one student present.');
  return tx(async run => {
    await run('SELECT 1 FROM classrooms WHERE id = $1 FOR UPDATE', [c.id]); // one at a time for this class
    const list = await run('SELECT roll FROM roster WHERE classroom_id = $1', [c.id]), known = new Set(list.map(s => s.roll)), strange = here.filter(x => !known.has(x));
    if (strange.length) fail(400, `Not in this class: ${strange.slice(0, 10).join(', ')}${strange.length > 10 ? ` and ${strange.length - 10} more` : ''}.`);
    const [same] = await run('SELECT id, classroom_id FROM sessions WHERE id = $1', [session]); if (same) return same.classroom_id === c.id ? { session } : fail(404, 'Not found.');
    const [twin] = await run(`SELECT 1 FROM sessions WHERE classroom_id = $1 AND date_trunc('minute', started_at) = $2`, [c.id, at]);
    if (twin) fail(409, 'This class already has a session at this date and time.');
    await run('INSERT INTO sessions (id, classroom_id, started_at, qr_closes_at, ended_at) VALUES ($1, $2, $3, $3, $3)', [session, c.id, at]);
    await run('INSERT INTO attendance (session_id, roll, name) SELECT $1, roll, name FROM roster WHERE classroom_id = $2', [session, c.id]);
    await S.saveMarks(session, here.map(roll => ({ id: randomUUID(), roll, present: true })), { source: req.user.role, id: req.user.id, reason }, run);
    return { session };
  });
}));
const marksOf = async s => (await q('SELECT roll, present, source FROM attendance WHERE session_id = $1 AND source IS NOT NULL ORDER BY marked_at DESC, roll', [s])).map(a => [a.roll, a.present ? 1 : 0, a.source[0]]);
// Who made an entry in one of the two histories.
const BYWHOM = `LEFT JOIN professors p ON l.source = 'professor' AND p.id = l.actor_id LEFT JOIN admins d ON l.source = 'admin' AND d.id = l.actor_id`;
const turns = async (s, user) => plain(await q(`SELECT l.counts, l.source, l.reason, l.at, COALESCE(p.name, d.name) AS by FROM session_log l ${BYWHOM} WHERE l.session_id = $1 ORDER BY l.id DESC`, [s]), user);
r.get('/sessions/:id', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id));
  return { id: s.id, name: s.name, nth: (await one('SELECT count(*)::int AS n FROM sessions WHERE classroom_id = $1 AND (started_at, id) <= (SELECT started_at, id FROM sessions WHERE id = $2)', [s.classroom_id, s.id])).n, class: s.class_name, classroom: s.classroom_id, professor: s.professor, started_at: s.started_at, ended_at: s.ended_at, now: Date.now(),
    // joined: who would leave together with it. alone: no other session of this class counts, so most likely it was never this class.
    // fresh: who joined in it. by_scan: batchmates still join by scanning.
    joins: s.joins, by_scan: s.by_scan, fresh: s.by_scan ? (await q('SELECT roll FROM roster WHERE classroom_id = $1 AND joined_in = $2', [s.classroom_id, s.id])).map(x => x.roll) : [], joined: (await R.joinedIn(q, s)).length, alone: !(await one(`SELECT 1 FROM sessions s WHERE s.classroom_id = $1 AND s.id <> $2 AND ${counted} LIMIT 1`, [s.classroom_id, s.id])), took_out: (s.took_out || []).length, counts: s.counts, decided: s.counts === null ? null : (await turns(s.id, req.user))[0], students: await q('SELECT roll, name FROM attendance WHERE session_id = $1 ORDER BY roll', [s.id]), marks: await marksOf(s.id) };
}));
// The database keeps a reason with every change by an admin. The page asks for none, so it says that.
const PLAIN = 'No reason given', because = req => (req.user.role === 'admin' ? text(req.body.reason || PLAIN, 200, 'The reason') : null);
// A professor sees what was changed and when, but not which admin did it.
const plain = (l, user) => l.map(x => ({ ...x, reason: x.reason === PLAIN ? null : x.reason, by: x.source === 'admin' && user.role !== 'admin' ? null : x.by }));
// Archived by mistake or on purpose, it takes along whoever joined in it when out is true. Put back, it brings them back.
r.post('/sessions/:id/counts', prof, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id)), on = req.body.counts, reason = because(req);
  if (typeof on !== 'boolean') fail(400, 'Choose whether this session counts.');
  if (!s.ended_at) fail(409, 'End this session first.');
  return tx(async run => {
    const here = 'EXISTS (SELECT 1 FROM attendance WHERE session_id = $1 AND present)';
    // Put back, it follows the normal rule again. With nobody present it counts only because someone said so.
    const [changed] = await run(`UPDATE sessions SET counts = CASE WHEN NOT $2::boolean THEN false WHEN ${here} THEN null ELSE true END WHERE id = $1 AND coalesce(counts, ${here}) <> $2 RETURNING id`, [s.id, on]);
    if (changed) await run('INSERT INTO session_log (session_id, counts, source, actor_id, reason) VALUES ($1,$2,$3,$4,$5)', [s.id, on, req.user.role, req.user.id, reason]);
    const n = on ? await R.putBack(run, s) : req.body.out === true ? await R.takeOut(run, s) : 0;
    if (n) await told(run, req, { id: s.classroom_id, name: s.class_name, professor: s.professor }, on ? 'Added to class' : 'Removed from class', `${n} who joined on ${dayTime(s.started_at)}`);
    return { ok: true, [on ? 'back' : 'out']: n };
  });
}));
// Asked for about once a second while the lecture runs. It always sends the
// whole picture, so a missed reply can never leave the count wrong.
r.get('/sessions/:id/live', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id)), now = Date.now(), open = !s.ended_at && now < +s.qr_closes_at;
  return { now, ended: !!s.ended_at, name: s.name, class: s.class_name, marks: await marksOf(s.id), size: (await one('SELECT count(*)::int AS n FROM attendance WHERE session_id = $1', [s.id])).n, asks: (await asks.waiting('s.id = $1', [s.id])).map(k => ({ id: k.id, roll: k.roll, name: k.name, why: k.why, unlisted: k.unlisted, batch: k.batch || undefined })), strangers: asks.strangers(s.id),
    closes_in: open ? s.qr_closes_at - now : 0, codes: open ? ahead(s.id, now, Number(req.query.from) || 0) : [] };
}));
r.post('/sessions/:id/marks', screen, h(async req => {
  const marks = req.body.marks;
  if (!Array.isArray(marks) || !marks.length || marks.length > 500) fail(400, 'Send 1 to 500 marks.');
  const s = await S.open(req.user, uuid(req.params.id));
  for (const m of marks) { uuid(m?.id); if (m.undoes) uuid(m.undoes); if (typeof m.roll !== 'string' || typeof m.present !== 'boolean') fail(400, 'A mark is incomplete.'); }
  const saved = await S.saveMarks(s.id, marks, { source: req.user.role, id: req.user.id, projector: req.user.kind === 'projector', reason: because(req) });
  const found = new Set(saved.map(m => m.roll));
  return { marks: await marksOf(s.id), missing: marks.filter(m => !found.has(m.roll)).map(m => m.roll) };
}));
/* A student without a phone, enrolled from the classroom screen by typing their roll number */
// Whoever has this number at the college but is not in this session. When some are of a batch already in the class, only those.
// Letters narrow it, as in cs45, and the full roll number always finds its student.
r.get('/sessions/:id/find', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id)), k = /^([A-Z0-9]*?)0*(\d+)$/.exec(String(req.query.n || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)); if (!k || await isNew(req.user)) return [];
  const l = await q(`SELECT t.roll, t.name, EXISTS (SELECT 1 FROM roster r JOIN students m ON m.roll = r.roll WHERE r.classroom_id = $4 AND ${R.SAME}) AS near FROM students t WHERE t.active AND ltrim(substring(t.roll FROM '[0-9]+$'), '0') = $2 AND right(regexp_replace(t.roll, '[0-9]+$', ''), length($3::text)) = $3 AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = $1 AND a.roll = t.roll)
    ORDER BY near DESC, t.roll LIMIT 30`, [s.id, k[2], k[1], s.classroom_id]);
  return l.filter(x => x.near || !l[0].near).map(({ roll, name }) => ({ roll, name }));
}));
// They join the class and are present. How the class fills otherwise stays as it is.
r.post('/sessions/:id/enroll', screen, h(async req => (await known(req.user), tx(async run => {
  const s = await S.open(req.user, uuid(req.params.id)), mark = uuid(req.body.id), reason = because(req); await run('SELECT 1 FROM classrooms WHERE id = $1 FOR NO KEY UPDATE', [s.classroom_id]);
  const [now] = await run('SELECT ended_at FROM sessions WHERE id = $1 FOR SHARE', [s.id]); if (!now || now.ended_at) fail(409, 'This session has ended.');
  const [t] = await run('SELECT id, roll, name FROM students WHERE active AND roll = $1', [clean(req.body.roll)]); if (!t) fail(404, 'This student is not on the college list.');
  const [{ n, on }] = await run('SELECT count(*)::int AS n, coalesce(bool_or(roll = $2), FALSE) AS on FROM roster WHERE classroom_id = $1', [s.classroom_id, t.roll]);
  if (!on) { if (n >= MAX) fail(400, `A classroom can hold up to ${MAX} students.`); await join(run, s.classroom_id, [t], s.id); await late(run, s.classroom_id, [t]); await told(run, req, { id: s.classroom_id, name: s.class_name, professor: s.professor }, 'Added to class', t.roll); }
  await run('INSERT INTO attendance (session_id, roll, name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [s.id, t.roll, t.name]);
  await S.saveMarks(s.id, [{ id: mark, roll: t.roll, present: true }], { source: req.user.role, id: req.user.id, projector: req.user.kind === 'projector', reason }, run);
  asks.known(s.id, [t.id]); return { ok: true };
}))));
/* Requests from students who could not scan */
r.get('/requests', prof, h(async req => { const s = req.query.session && await S.open(req.user, uuid(req.query.session)); return s ? asks.waiting('s.id = $1', [s.id]) : req.user.role === 'admin' ? asks.waiting() : asks.waiting('c.professor_id = $1', [req.user.id]); }));
// Approved, it is an ordinary mark by whoever approved it. Someone missing from the class list joins it first, and in a class that
// fills by scanning, the rest of their batch who scanned get in with them. more: how many.
r.post('/requests/:id', screen, h(req => tx(async run => {
  const yes = req.body.approve === true, none = () => fail(404, 'Not found.'), reason = because(req);
  const [k] = await run('SELECT k.session_id, k.refused_at, k.why, t.id AS student, t.roll, t.name FROM mark_requests k JOIN students t ON t.id = k.student_id WHERE k.id = $1 FOR UPDATE OF k', [id(req.params.id)]); if (!k) none();
  const s = await S.open(req.user, k.session_id); await run('SELECT 1 FROM classrooms WHERE id = $1 FOR NO KEY UPDATE', [s.classroom_id]); // one answer at a time, as one can bring in many
  const [a] = await run('SELECT source FROM attendance WHERE session_id = $1 AND roll = $2', [s.id, k.roll]);
  if (k.refused_at || a?.source) fail(409, 'This request was already answered.', 'answered');
  if ((await run('SELECT counts FROM sessions WHERE id = $1 FOR SHARE', [s.id]))[0]?.counts === false) fail(409, 'This session is archived.', 'answered');
  if (yes && !a) {
    const [{ n, on }] = await run('SELECT count(*)::int AS n, coalesce(bool_or(roll = $2), FALSE) AS on FROM roster WHERE classroom_id = $1', [s.classroom_id, k.roll]);
    if (!on) { if (n >= MAX) fail(400, `A classroom can hold up to ${MAX} students.`); await join(run, s.classroom_id, [k], s.id); await late(run, s.classroom_id, [k]); }
    await run('INSERT INTO attendance (session_id, roll, name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [s.id, k.roll, k.name]);
    if (!on) await told(run, req, { id: s.classroom_id, name: s.class_name, professor: s.professor }, 'Added to class', k.roll);
  }
  if (!yes) await run('UPDATE mark_requests SET refused_at = now() WHERE id = $1', [id(req.params.id)]);
  if (yes || a) await S.saveMarks(s.id, [{ id: randomUUID(), roll: k.roll, present: yes }], { source: req.user.role, id: req.user.id, projector: req.user.kind === 'projector', reason }, run);
  let more = []; if (yes && s.by_scan && (!a || k.why === 'list')) {
    const [{ n }] = await run('SELECT count(*)::int AS n FROM roster WHERE classroom_id = $1', [s.classroom_id]); let room = MAX - n;
    more = (await R.batchmates(run, s, k.roll, asks.who(s.id))).filter(x => x.listed || room-- > 0); const fresh = more.filter(x => !x.listed);
    if (fresh.length) { await join(run, s.classroom_id, fresh, s.id); await late(run, s.classroom_id, fresh); await told(run, req, { id: s.classroom_id, name: s.class_name, professor: s.professor }, 'Added to class', few(fresh.map(x => x.roll))); }
    await run('INSERT INTO attendance (session_id, roll, name) SELECT $1, * FROM unnest($2::text[], $3::text[]) ON CONFLICT DO NOTHING', [s.id, more.map(x => x.roll), more.map(x => x.name)]);
    // They are marked by their own scan.
    for (const x of more) await S.saveMarks(s.id, [{ id: S.scanId(s.id, x.roll), roll: x.roll, present: true }], { source: 'scan', id: x.id }, run);
  }
  if (yes) asks.known(s.id, [k.student, ...more.map(x => x.id)]);
  return { ok: true, more: more.length };
})));
// Everyone nobody has marked yet, in one go. It asks for the projector password again, because the computer is open to the
// whole class. Whoever is already present or absent stays as they are.
const guesses = limiter(8, 10 * 60e3);
r.post('/sessions/:id/everyone', need('professor', 'projector'), h(async req => {
  const s = await S.open(req.user, uuid(req.params.id)); if (s.ended_at) fail(409, 'This session has ended.');
  if (guesses.blocked(s.id)) fail(429, 'Too many wrong passwords. Mark the students one by one.');
  const { projector_key: key } = await one('SELECT projector_key FROM professors WHERE id = $1', [req.user.id]);
  if (!key) fail(409, 'Set a projector password on your NTProxy page first.');
  if (projectorKey(req.body.password) !== key) { guesses.hit(s.id); fail(400, "That password isn't right.", 'wrong'); }
  guesses.clear(s.id);
  const all = (await q('SELECT roll FROM attendance WHERE session_id = $1 AND source IS NULL ORDER BY roll', [s.id])).map(a => ({ id: randomUUID(), roll: a.roll }));
  if (all.length) await S.saveMarks(s.id, all.map(a => ({ ...a, present: true })), { source: 'professor', id: req.user.id, projector: req.user.kind === 'projector' });
  return { all, marks: await marksOf(s.id) };
}));
const AFTER = '2 minutes'; // a classroom PC logs out when a session ends. If it can't, its sign-in still stops this soon
r.post('/sessions/:id/extend', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id));
  if (s.ended_at) fail(409, 'This session has ended.');
  // One statement, so pressing it many times at once still adds the time only once.
  const [added] = await q(`UPDATE sessions SET qr_closes_at = greatest(qr_closes_at, now()) + $2 * interval '1 minute' WHERE id = $1 AND ended_at IS NULL AND qr_closes_at <= now() + $3 * interval '1 minute' RETURNING qr_closes_at`, [s.id, addMinutes, addWhenLeft]);
  if (!added) fail(409, `You can add ${addMinutes} minutes when ${addWhenLeft} or less are left.`);
  return { closes_in: added.qr_closes_at - Date.now() };
}));
r.post('/sessions/:id/end', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id));
  await q('UPDATE sessions SET ended_at = $2 WHERE id = $1 AND ended_at IS NULL', [s.id, new Date(req.arrivedAt)]);
  const t = await one('SELECT count(*)::int AS total, count(*) FILTER (WHERE present)::int AS present FROM attendance WHERE session_id = $1', [s.id]);
  // Projectors lose this lecture now. The screen signs itself out, and this makes sure of it.
  await q(`UPDATE logins SET session_id = NULL, expires_at = now() + interval '${AFTER}' WHERE kind = 'projector' AND session_id = $1`, [s.id]);
  return t;
}));
// The wrong class was started. Its session stops counting, whoever joined in it leaves again, and the same screen can start another
// class at once. If nobody was marked and nobody asked, there is nothing to keep.
r.post('/sessions/:id/switch', need('professor', 'projector'), h(async req => {
  const s = await S.open(req.user, uuid(req.params.id)); if (s.ended_at) fail(409, 'This session has ended.');
  const out = await tx(async run => {
    const [was] = await run('UPDATE sessions SET ended_at = $2, counts = FALSE WHERE id = $1 AND ended_at IS NULL RETURNING id', [s.id, new Date(req.arrivedAt)]); if (!was) fail(409, 'This session has ended.');
    const n = await R.takeOut(run, s);
    await run(`UPDATE logins SET session_id = NULL, expires_at = now() + interval '${AFTER}' WHERE kind = 'projector' AND session_id = $1`, [s.id]);
    const [gone] = await run('DELETE FROM sessions WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM attendance_log WHERE session_id = $1) AND NOT EXISTS (SELECT 1 FROM mark_requests WHERE session_id = $1) RETURNING id', [s.id]);
    if (!gone) await run('INSERT INTO session_log (session_id, counts, source, actor_id) VALUES ($1, FALSE, $2, $3)', [s.id, req.user.role, req.user.id]);
    return n;
  });
  await stay(req.user); return { out };
}));
r.patch('/sessions/:id', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id));
  await q('UPDATE sessions SET name = $2 WHERE id = $1', [s.id, String(req.body.name || '').trim() ? text(req.body.name, 80, 'The session name') : null]);
  await note(q, req.user, 'sessions', 'Renamed session', `${s.class_name}, ${dayTime(s.started_at)}`, String(req.body.name || '').trim() ? 'Now ' + req.body.name.trim() : 'Name removed', 'lectures=' + s.id);
  return { ok: true };
}));
// Only a lecture nobody was marked in, such as the wrong classroom opened.
r.delete('/sessions/:id', screen, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id));
  const gone = await one('DELETE FROM sessions WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM attendance_log WHERE session_id = $1) RETURNING id', [s.id]);
  if (!gone) fail(409, "This session has attendance, so it can't be discarded.", 'has-marks');
  if (req.user.kind === 'projector') await q(`UPDATE logins SET expires_at = now() + interval '${AFTER}' WHERE token_hash = $1`, [req.user.token_hash]);
  return { ok: true };
}));
r.get('/sessions/:id/history', prof, h(async req => {
  const s = await S.open(req.user, uuid(req.params.id));
  const marks = await q(`SELECT l.roll, a.name, l.present, l.source, l.on_projector, l.reason, l.at, (l.undoes IS NOT NULL) AS undo, COALESCE(p.name, d.name) AS by FROM attendance_log l
    JOIN attendance a ON a.session_id = l.session_id AND a.roll = l.roll ${BYWHOM} WHERE l.session_id = $1 ORDER BY l.seq DESC`, [s.id]);
  // An entry without a roll number is about the whole session.
  return [...await turns(s.id, req.user), ...plain(marks, req.user)].sort((a, b) => b.at - a.at);
}));

/* Spreadsheets */
const BY = { scan: 'Scan', professor: 'Professor', admin: 'Changed' };
const file = (res, name, table) => {
  const safe = name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'attendance';
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${safe.replace(/[^\x20-\x7e]/g, '_')}.csv"; filename*=UTF-8''${encodeURIComponent(safe)}.csv` }).send(write(table));
};
r.get('/sessions/:id/csv', prof, h(async (req, res) => {
  const s = await S.open(req.user, uuid(req.params.id));
  const rows = await q('SELECT * FROM attendance WHERE session_id = $1 ORDER BY roll', [s.id]);
  file(res, `${s.class_name} ${date(s.started_at)}`, [['Roll number', 'Name', 'Status', 'Marked by', 'Time'], ...rows.map(a => [a.roll, a.name, a.present ? 'Present' : 'Absent', BY[a.source] || '', a.marked_at ? dayTime(a.marked_at) : ''])]);
}));
r.get('/classrooms/:id/csv', prof, h(async (req, res) => {
  const c = await S.classroom(req.user, id(req.params.id));
  const held = await q(`SELECT s.id, s.started_at FROM sessions s WHERE s.classroom_id = $1 AND ${counted} ORDER BY s.started_at`, [c.id]);
  const marks = await q('SELECT a.session_id, a.roll, a.name, a.present FROM attendance a WHERE a.session_id = ANY($1)', [held.map(s => s.id)]);
  const people = new Map((await q('SELECT roll, name FROM roster WHERE classroom_id = $1', [c.id])).map(p => [p.roll, { name: p.name, on: new Map() }]));
  for (const m of marks) { if (!people.has(m.roll)) people.set(m.roll, { name: m.name, on: new Map() }); people.get(m.roll).on.set(m.session_id, m.present); }
  file(res, c.name, [['Roll number', 'Name', ...held.map(s => dayTime(s.started_at)), 'Present', 'Sessions', 'Percent'],
    ...[...people].sort(([a], [b]) => (a < b ? -1 : 1)).map(([roll, p]) => {
      const n = [...p.on.values()].filter(Boolean).length;
      // Blank means the student wasn't on the list that day.
      return [roll, p.name, ...held.map(s => (p.on.has(s.id) ? (p.on.get(s.id) ? 'P' : 'A') : '')), n, p.on.size, p.on.size ? Math.round(1000 * n / p.on.size) / 10 : ''];
    })]);
}));

/* Projector password: chosen by the professor, never set for them */
const COMMON = /^(password|passcode|projector|professor|attendance|ntproxy|iiit|surat|iiitsurat|welcome|admin|qwerty|abcd?|teacher|college)+[\d@!#]*$/;
function weak(p, who) {
  if (p.length < 8) return 'Use at least 8 characters.';
  if (p.length > 64) return 'Use 64 characters or fewer.';
  // Their own name or a common word is fine once 4 numbers that are hard to guess come with it.
  const word = p.replace(/[^\p{L}]/gu, ''), own = (who.name + ' ' + who.email.split('@')[0]).toLowerCase().split(/[^\p{L}]+/u).filter(x => x.length > 2);
  const plain = n => /^(.)\1*$/.test(n) || '01234567890123456789 98765432109876543210'.includes(n), digits = p.replace(/\D/g, ''), hard = digits.length > 3 && !plain(digits) && !/^(19|20)\d\d$/.test(digits);
  if (!hard && word.length > 2 && own.join('').includes(word)) return 'With your name, add 4 numbers that are hard to guess, not 1234 or a year.';
  if (plain(p) || (!hard && COMMON.test(p))) return 'That is too easy to guess. Choose another.';
}
// Only the professor's own sign-in can read it. A projector sign-in never can.
r.get('/projector-password', need('professor'), h(async req => {
  const me = await one('SELECT projector_key, projector_sealed FROM professors WHERE id = $1', [req.user.id]);
  return { set: !!me.projector_key, password: unlock(me.projector_sealed, req.user.id),
    screens: await q(`SELECT l.created_at, c.name AS class FROM logins l LEFT JOIN sessions s ON s.id = l.session_id LEFT JOIN classrooms c ON c.id = s.classroom_id
      WHERE l.kind = 'projector' AND l.role = 'professor' AND l.user_id = $1 AND l.expires_at > now() ORDER BY l.created_at DESC`, [req.user.id]) };
}));
const signOutScreens = who => q(`DELETE FROM logins WHERE kind = 'projector' AND role = 'professor' AND user_id = $1 AND expires_at > now() RETURNING token_hash`, [who]);
r.post('/projector-password', need('professor'), h(async req => {
  const typed = String(req.body.password || '').trim(), p = typed.toLowerCase(), bad = weak(p, req.user), key = projectorKey(p);
  if (bad) fail(400, bad, 'weak');
  const was = (await one('SELECT projector_key FROM professors WHERE id = $1', [req.user.id])).projector_key;
  try { await q('UPDATE professors SET projector_key = $2, projector_sealed = $3 WHERE id = $1', [req.user.id, key, lock(typed, req.user.id)]); }
  // Another professor uses it. Saying so would give their password away.
  catch (e) { if (e.code === '23505') fail(400, 'That is too easy to guess. Choose another.', 'weak'); throw e; }
  // Someone who learned the old password must not stay signed in with it.
  return { signed_out: was && was !== key ? (await signOutScreens(req.user.id)).length : 0 };
}));
r.post('/projector-signout', need('professor'), h(async req => ({ signed_out: (await signOutScreens(req.user.id)).length })));
module.exports = r;
