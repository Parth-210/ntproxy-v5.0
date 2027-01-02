const { q, one, tx } = require('../lib/db');
const { h, fail, text, id } = require('../lib/http');
const { need } = require('../lib/auth');
const { ROLL, clean, readClassList } = require('../lib/csv');
const { counted, state, classesOf, sessionsOf } = require('../lib/sessions'), { dayTime } = require('../lib/time');
const { clear, reset } = require('../lib/passkeys'), note = require('../lib/note'), asks = require('../lib/asks'), stats = require('../lib/stats');
const r = require('express').Router();
r.use(need('admin'));

const KIND = {
  students: { role: 'student', extra: ['admission_year', 'program', 'branch', 'specialization'] },
  professors: { role: 'professor', extra: [] },
  admins: { role: 'admin', extra: [] }
};
const kind = req => KIND[req.params.kind] || fail(404, 'Not found.');
function person(k, b) {
  const v = { name: text(b.name, 150, 'The name'), email: text(b.email, 200, 'The email').toLowerCase() };
  if (!/^[^\s@]+@[^\s@]+$/.test(v.email)) fail(400, "This email doesn't look right.");
  if (k.role === 'student') {
    v.roll = clean(b.roll); if (!ROLL.test(v.roll)) fail(400, 'Enter the full roll number.');
    for (const x of k.extra) v[x] = b[x] == null || b[x] === '' ? null : x === 'admission_year' ? (Number.isInteger(+b[x]) ? +b[x] : fail(400, 'Check the admission year.')) : text(String(b[x]), 60, 'This detail');
  }
  return v;
}
const taken = e => { if (e.code === '23505') fail(409, 'Someone already has this ' + (/roll/.test(e.constraint) ? 'roll number' : 'email') + '.'); throw e; };

// Which sessions count is worked out once per session, never once per mark: a semester has hundreds of thousands of marks.
const OK = `ok AS MATERIALIZED (SELECT s.id, s.classroom_id FROM sessions s WHERE ${counted})`, SUM = `count(*)::int AS held, count(*) FILTER (WHERE a.present)::int AS present`;
const short = where => `SELECT l.*, n.total, n.present FROM (SELECT s.id, s.name, s.started_at, s.ended_at, ${state}, c.id AS classroom, c.name AS class, p.name AS professor FROM sessions s JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id WHERE ${where} ORDER BY s.started_at DESC LIMIT 40) l,
  LATERAL (SELECT count(*)::int AS total, count(*) FILTER (WHERE a.present)::int AS present FROM attendance a WHERE a.session_id = l.id) n ORDER BY l.started_at DESC`;
r.get('/overview', h(async () => ({
  ...(await one(`SELECT (SELECT count(*)::int FROM students WHERE active) AS students, (SELECT count(*)::int FROM passkeys k JOIN students s ON s.id = k.student_id WHERE s.active) AS students_ready,
    (SELECT count(*)::int FROM professors WHERE active) AS professors, (SELECT count(*)::int FROM professors WHERE active AND self_added) AS professors_new, (SELECT count(*)::int FROM professors p WHERE p.active AND (p.seen_at IS NOT NULL OR EXISTS (SELECT 1 FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE c.professor_id = p.id))) AS professors_in,
    (SELECT count(*)::int FROM classrooms WHERE archived_at IS NULL) AS classrooms,
    (SELECT count(*)::int FROM sessions) AS lectures, (SELECT count(*)::int FROM reset_requests WHERE status = 'pending') AS resets,
    (SELECT count(*)::int FROM reset_requests r JOIN students s ON s.id = r.student_id WHERE r.status = 'approved' AND NOT s.tester) AS resets_done`)),
  waiting: await q(`SELECT r.id, r.created_at, s.id AS student, s.name, s.roll, (SELECT count(*)::int FROM reset_requests x WHERE x.student_id = s.id) AS asked FROM reset_requests r JOIN students s ON s.id = r.student_id WHERE r.status = 'pending' ORDER BY r.created_at LIMIT 200`),
  asks: await asks.waiting(),
  newcomers: await q(`SELECT p.id, p.name, p.email, p.created_at, (p.email LIKE '%@iiitsurat.ac.in') AS college, coalesce((SELECT array_agg(c.name ORDER BY c.id) FROM classrooms c WHERE c.professor_id = p.id AND c.archived_at IS NULL), '{}') AS classes,
      (SELECT count(DISTINCT r.roll)::int FROM roster r JOIN classrooms c ON c.id = r.classroom_id WHERE c.professor_id = p.id) AS students, EXISTS (SELECT 1 FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE c.professor_id = p.id AND s.ended_at IS NULL) AS live
    FROM professors p WHERE p.active AND p.self_added ORDER BY p.created_at DESC, p.id DESC LIMIT 200`),
  live: await q(short('s.ended_at IS NULL')), latest: (await q(short(counted))).slice(0, 6),
  reports: (await one(`SELECT count(*)::int AS n FROM reports WHERE typed AND details->>'feedback' IS NULL AND done_at IS NULL`).catch(() => null))?.n || 0
})));
const rooms = (where = 'true', v) => q(`WITH ${OK}, t AS (SELECT ok.classroom_id, count(*) AS held, count(*) FILTER (WHERE a.present) AS present FROM ok JOIN attendance a ON a.session_id = ok.id GROUP BY 1)
  SELECT c.id, c.name, c.archived_at, c.professor_id, p.name AS professor, (SELECT count(*)::int FROM roster WHERE classroom_id = c.id) AS students,
    (SELECT count(*)::int FROM ok WHERE classroom_id = c.id) AS lectures, (SELECT max(started_at) FROM sessions WHERE classroom_id = c.id) AS last, round(100.0 * t.present / NULLIF(t.held, 0), 1)::float AS percent
  FROM classrooms c JOIN professors p ON p.id = c.professor_id LEFT JOIN t ON t.classroom_id = c.id WHERE ${where} ORDER BY p.name, c.name`, v);
r.get('/classrooms', h(() => rooms()));
r.get('/stats', h(() => stats()));
r.get('/lectures', h(async () => { const [l, wait] = await Promise.all([q(`WITH t AS (SELECT session_id, count(*)::int AS total, count(*) FILTER (WHERE present)::int AS present, count(*) FILTER (WHERE present AND source <> 'scan')::int AS by_hand FROM attendance GROUP BY 1)
  SELECT s.id, s.name, s.started_at, s.ended_at, ${state}, c.id AS classroom, c.name AS class, p.id AS professor_id, p.name AS professor, coalesce(t.total, 0) AS total, coalesce(t.present, 0) AS present, coalesce(t.by_hand, 0) AS by_hand
  FROM sessions s JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id LEFT JOIN t ON t.session_id = s.id ORDER BY s.started_at DESC`), asks.tally('true')]), n = new Map(wait.map(k => [k.session, k.n])); return l.map(s => ({ ...s, asks: n.get(s.id) || 0 })); }));
// Everything admins did, and every passkey reset, newest first. Marks changed in one go are one line.
r.get('/history', h(async () => {
  const [marks, turns, resets, notes] = await Promise.all([
    q(`SELECT l.*, d.name AS by, c.name AS class, s.started_at FROM (SELECT at, actor_id, session_id, reason, present, count(*)::int AS n, min(roll) AS roll FROM attendance_log WHERE source = 'admin' GROUP BY at, actor_id, session_id, reason, present) l
      JOIN admins d ON d.id = l.actor_id JOIN sessions s ON s.id = l.session_id JOIN classrooms c ON c.id = s.classroom_id ORDER BY l.at DESC LIMIT 2000`),
    q(`SELECT l.at, l.session_id, l.reason, l.counts, d.name AS by, c.name AS class, s.started_at FROM session_log l JOIN admins d ON d.id = l.actor_id JOIN sessions s ON s.id = l.session_id JOIN classrooms c ON c.id = s.classroom_id WHERE l.source = 'admin' ORDER BY l.at DESC LIMIT 2000`),
    q(`SELECT r.decided_at AS at, r.status, (r.decided_at = r.created_at) AS direct, (r.professor_id IS NOT NULL) AS professor, COALESCE(p.name, d.name) AS by, s.id, s.name, s.roll FROM reset_requests r JOIN students s ON s.id = r.student_id
      LEFT JOIN admins d ON d.id = r.decided_by LEFT JOIN professors p ON p.id = r.professor_id WHERE r.status <> 'pending' ORDER BY r.decided_at DESC LIMIT 2000`),
    q('SELECT l.at, l.type, l.what, l.about, l.detail, l.link, d.name AS by FROM admin_log l JOIN admins d ON d.id = l.admin_id ORDER BY l.id DESC LIMIT 2000')]);
  const lecture = l => `${l.class}, ${dayTime(l.started_at)}`;
  return [...marks.map(l => ({ at: l.at, by: l.by, type: 'attendance', what: l.present ? 'Marked present' : 'Marked absent', about: `${l.n > 1 ? l.n + ' students' : l.roll}, ${lecture(l)}`, detail: l.reason === 'No reason given' ? null : l.reason, link: 'lectures=' + l.session_id })),
    ...turns.map(l => ({ at: l.at, by: l.by, type: 'sessions', what: l.counts ? 'Restored session' : 'Archived session', about: lecture(l), detail: l.reason === 'No reason given' ? null : l.reason, link: 'lectures=' + l.session_id })),
    ...resets.map(l => ({ at: l.at, by: l.by, professor: l.professor, type: 'passkeys', what: l.direct || l.professor ? 'Reset passkey' : l.status === 'approved' ? 'Approved reset' : 'Rejected reset', about: `${l.name}, ${l.roll}`, detail: null, link: 'students=' + l.id })), ...notes].sort((a, b) => b.at - a.at).slice(0, 5000);
}));
r.post('/resets/:id', h(req => tx(async run => {
  const yes = req.body.approve === true;
  const [x] = await run(`UPDATE reset_requests SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING student_id`, [id(req.params.id), yes ? 'approved' : 'rejected', req.user.id]);
  if (!x) fail(409, 'This request was already decided.');
  if (yes) await clear(run, x.student_id);
  return { ok: true };
})));

// What people reported, and what the pages noted by themselves.
// Who has logged in, each person once, the latest first. Someone who logged out again is known by their passkey or their last visit.
// A student without a passkey counts once they stay to look around, not while they are still setting up.
r.get('/logins', h(async req => {
  const l = await q(`WITH l AS (SELECT role, user_id, max(created_at) AS at FROM logins WHERE kind = 'full' OR (kind = 'setup' AND expires_at > created_at + interval '1 day') GROUP BY role, user_id),
    a AS (SELECT 'student' AS role, s.id, s.name, s.roll, (k.id IS NOT NULL) AS ready, COALESCE(l.at, k.last_used_at, k.created_at) AS at FROM students s LEFT JOIN passkeys k ON k.student_id = s.id LEFT JOIN l ON l.role = 'student' AND l.user_id = s.id WHERE s.active
      UNION ALL SELECT 'professor', p.id, p.name, NULL, TRUE, COALESCE(l.at, p.seen_at) FROM professors p LEFT JOIN l ON l.role = 'professor' AND l.user_id = p.id WHERE p.active)
    SELECT a.*, count(*) OVER ()::int AS total, (count(*) FILTER (WHERE at >= date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata') OVER ())::int AS today FROM a WHERE at IS NOT NULL ORDER BY at DESC, role, id LIMIT $1`, [Math.min(5000, Math.max(1, parseInt(req.query.n, 10) || 100))]);
  return { total: l[0]?.total || 0, today: l[0]?.today || 0, people: l.map(({ total, today, ...p }) => p) };
}));
r.get('/reports', h(async req => { const get = (typed, n, face = false) => q(`SELECT r.*, COALESCE(s.name, p.name, a.name) AS name, COALESCE(s.email, p.email, a.email) AS email, s.roll, EXISTS (SELECT 1 FROM passkeys k WHERE r.role = 'student' AND k.student_id = r.user_id AND k.created_at > r.at) AS keyed, ARRAY(SELECT n FROM report_images WHERE report_id = r.id ORDER BY n) AS photos FROM reports r
    LEFT JOIN students s ON r.role = 'student' AND s.id = r.user_id LEFT JOIN professors p ON r.role = 'professor' AND p.id = r.user_id LEFT JOIN admins a ON r.role = 'admin' AND a.id = r.user_id
  WHERE r.typed = $1 AND (r.done_at IS NOT NULL) = $2 AND (r.details->>'feedback' IS NOT NULL) = $4 ORDER BY r.at DESC LIMIT $3`, [typed, req.query.done === '1', n, face]);
  const [typed, noted, feedback, faces] = await Promise.all([get(true, 300), get(false, 1000), get(true, 500, true), q(`SELECT details->>'feedback' AS face, count(*)::int AS n FROM reports WHERE details->>'feedback' IS NOT NULL GROUP BY 1`)]);
  return { typed, noted, feedback, faces: Object.fromEntries(faces.map(f => [f.face, f.n])) }; }));
r.get('/reports/:id/photo/:n', h(async (req, res) => { const x = await one('SELECT data FROM report_images WHERE report_id = $1 AND n = $2', [id(req.params.id), id(req.params.n)]) || fail(404, 'Not found.'); res.set('Cache-Control', 'private, max-age=86400').type('jpeg').send(x.data); }));
r.post('/reports', h(async req => { const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).slice(0, 1000).map(id); await q(`UPDATE reports SET done_at = CASE WHEN $2 THEN now() END WHERE id = ANY($1::bigint[])`, [ids, req.body.done === true]); return { ok: true }; }));

const LIST = {
  students: `WITH ${OK}, t AS (SELECT a.roll, ${SUM} FROM ok JOIN attendance a ON a.session_id = ok.id GROUP BY 1), c AS (SELECT r.roll, count(*)::int AS n FROM roster r JOIN classrooms c ON c.id = r.classroom_id WHERE c.archived_at IS NULL GROUP BY 1)
    SELECT p.id, p.name, p.email, p.active, p.roll, p.admission_year, p.program, p.branch, p.specialization, (k.id IS NOT NULL) AS ready, k.created_at AS passkey_at, k.last_used_at AS passkey_used,
      p.tester, coalesce(z.n, 0) AS resets, coalesce(c.n, 0) AS classes, coalesce(t.held, 0) AS held, coalesce(t.present, 0) AS present
    FROM students p LEFT JOIN passkeys k ON k.student_id = p.id LEFT JOIN t ON t.roll = p.roll LEFT JOIN c ON c.roll = p.roll LEFT JOIN (SELECT student_id, count(*)::int AS n FROM reset_requests WHERE status = 'approved' GROUP BY 1) z ON z.student_id = p.id ORDER BY p.roll`,
  professors: `WITH s AS (SELECT c.professor_id AS id, count(*)::int AS n, max(s.started_at) AS last FROM sessions s JOIN classrooms c ON c.id = s.classroom_id GROUP BY 1), c AS (SELECT professor_id AS id, count(*)::int AS n FROM classrooms WHERE archived_at IS NULL GROUP BY 1)
    SELECT p.id, p.name, p.email, p.active, p.self_added, (p.projector_key IS NOT NULL) AS password, greatest(p.seen_at, s.last) AS seen_at, coalesce(c.n, 0) AS classes, coalesce(s.n, 0) AS sessions
    FROM professors p LEFT JOIN s ON s.id = p.id LEFT JOIN c ON c.id = p.id ORDER BY p.name`,
  admins: 'SELECT id, name, email, active FROM admins ORDER BY name'
};
r.get('/people/:kind', h(req => { kind(req); return q(LIST[req.params.kind]); }));
// Everything about one student: their details, each class and each session. The roll number works in place of the id.
r.get('/people/students/:id', h(async req => {
  const p = clean(req.params.id), s = await one(`SELECT s.*, (k.id IS NOT NULL) AS ready, k.created_at AS passkey_at, k.last_used_at AS passkey_used, (SELECT count(*)::int FROM reset_requests r WHERE r.student_id = s.id AND r.status = 'approved') AS resets FROM students s LEFT JOIN passkeys k ON k.student_id = s.id WHERE ${ROLL.test(p) ? 's.roll' : 's.id'} = $1`, [ROLL.test(p) ? p : id(p)]) || fail(404, 'This student is not on the list.');
  return { ...s, classes: await classesOf(s.roll, true), sessions: await sessionsOf(s.roll) };
}));
// Everything about one professor. Their projector password is never shown, only whether it is set.
r.get('/people/professors/:id', h(async req => {
  const pid = id(req.params.id), p = await one(`SELECT p.id, p.name, p.email, p.active, p.self_added, (p.email LIKE '%@iiitsurat.ac.in') AS college, (p.projector_key IS NOT NULL) AS password, greatest(p.seen_at, (SELECT max(s.started_at) FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE c.professor_id = p.id)) AS seen_at FROM professors p WHERE p.id = $1`, [pid]) || fail(404, 'This professor is not on the list.');
  const [classes, sessions, held] = await Promise.all([rooms('c.professor_id = $1', [pid]), q(short('c.professor_id = $1'), [pid]), one('SELECT count(*)::int AS n FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE c.professor_id = $1', [pid])]);
  return { ...p, classes, sessions: sessions.slice(0, 8), held: held.n };
}));

/* Many students at once */
// The rest of a new student's details follow from their roll number: whoever starts with the same letters and year is in the
// same batch and branch. For a new batch, the year before says the branch.
const parts = r => /^([A-Z]+)(\d\d)([A-Z]+)/.exec(r).slice(1);
async function fillIn(list) {
  const secs = await q(`SELECT regexp_replace(roll, '\\d+$', '') AS pre, admission_year, program, branch, specialization, split_part(email, '@', 2) AS domain FROM students GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY count(*) DESC, 2 DESC`);
  return list.map(({ roll, name }) => {
    const [a, y, b] = parts(roll), same = secs.find(s => s.pre === a + y + b), like = same || secs.filter(s => s.pre.startsWith(a) && s.pre.slice(a.length + 2) === b).sort((x, z) => z.admission_year - x.admission_year)[0];
    return { roll, name, email: `${roll.toLowerCase()}@${like?.domain || 'iiitsurat.ac.in'}`, admission_year: same?.admission_year || 2000 + +y, program: like?.program || null, branch: like?.branch || null, specialization: like?.specialization || null, sure: !!like };
  });
}
// Says what would happen, and changes nothing.
r.post('/students/check', h(async req => {
  const single = req.body.roll != null, roll = clean(req.body.roll), got = single ? { students: ROLL.test(roll) ? [{ roll, name: '' }] : [], problems: [] } : readClassList(req.body.csv);
  if (got.error) fail(400, got.error, 'file'); if (got.students.length > 1000) fail(400, `This file has ${got.students.length} students. Add up to 1000 at a time.`, 'file');
  const here = await q('SELECT id, roll, name, active FROM students WHERE roll = ANY($1) ORDER BY roll', [got.students.map(s => s.roll)]), known = new Set(here.map(s => s.roll)), rest = await fillIn(got.students.filter(s => !known.has(s.roll)));
  const used = new Set((await q('SELECT email FROM students WHERE email = ANY($1)', [rest.map(s => s.email)])).map(s => s.email)), why = s => (used.has(s.email) ? 'Another student has this email' : !single && !s.name ? 'No name' : null);
  return { fresh: rest.filter(s => !why(s)), here, problems: [...got.problems, ...rest.filter(why).map(s => ({ value: s.roll, why: why(s) }))] };
}));
r.post('/students/add', h(async req => {
  const l = Array.isArray(req.body.students) ? req.body.students : [], seen = new Set(); if (!l.length || l.length > 1000) fail(400, 'Add 1 to 1000 students at a time.');
  const list = l.map(s => ({ roll: clean(s?.roll), name: text(s?.name, 150, 'Every name') })).filter(s => { if (!ROLL.test(s.roll)) fail(400, 'Every student needs a full roll number.'); return !seen.has(s.roll) && seen.add(s.roll); }), all = await fillIn(list), col = k => all.map(s => s[k]);
  return tx(async run => {
    const added = (await run(`INSERT INTO students (roll, name, email, admission_year, program, branch, specialization) SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::int[], $5::text[], $6::text[], $7::text[]) ON CONFLICT DO NOTHING RETURNING roll`,
      ['roll', 'name', 'email', 'admission_year', 'program', 'branch', 'specialization'].map(col))).map(s => s.roll).sort();
    if (added.length) await note(run, req.user, 'people', added.length === 1 ? 'Added student' : 'Added students', added.length === 1 ? added[0] : `${added.length} students`, added.length > 1 ? `${added[0]} to ${added.at(-1)}` : null, added.length === 1 ? 'students=' + added[0] : null);
    return { added: added.length, skipped: list.length - added.length };
  });
}));
// One thing done to many students. It changes only those it applies to.
r.post('/students/bulk', h(async req => {
  const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(x => id(String(x))))], act = req.body.act; if (!ids.length || ids.length > 200) fail(400, 'Choose 1 to 200 students.'); if (!['reset', 'off', 'on', 'tester', 'untester'].includes(act)) fail(400, 'Choose what to do.');
  return tx(async run => {
    if (act === 'reset') { const l = await run('SELECT s.id FROM students s JOIN passkeys k ON k.student_id = s.id WHERE s.id = ANY($1) ORDER BY s.id FOR UPDATE OF s', [ids]); for (const s of l) await reset(run, s.id, { admin: req.user.id }); return { done: l.length }; }
    if (/tester/.test(act)) {
      const l = (await run('UPDATE students SET tester = $2 WHERE id = ANY($1) AND tester <> $2 RETURNING roll', [ids, act === 'tester'])).map(s => s.roll).sort();
      if (l.length) await note(run, req.user, 'people', act === 'tester' ? 'Marked as tester' : 'No longer a tester', l.length === 1 ? l[0] : `${l.length} students`, l.length > 1 ? l.slice(0, 20).join(', ') + (l.length > 20 ? ` and ${l.length - 20} more` : '') : null, l.length === 1 ? 'students=' + l[0] : null);
      return { done: l.length };
    }
    const l = (await run('UPDATE students SET active = $2 WHERE id = ANY($1) AND active <> $2 RETURNING roll', [ids, act === 'on'])).map(s => s.roll).sort();
    if (act === 'off') await run(`DELETE FROM logins WHERE role = 'student' AND user_id = ANY($1)`, [ids]);
    if (l.length) await note(run, req.user, 'people', act === 'on' ? 'Turned on' : 'Turned off', l.length === 1 ? l[0] : `${l.length} students`, l.length > 1 ? l.slice(0, 20).join(', ') + (l.length > 20 ? ` and ${l.length - 20} more` : '') : null);
    return { done: l.length };
  });
}));
r.post('/people/students/:id/reset-passkey', h(req => tx(async run => {
  const [s] = await run('SELECT s.id FROM students s JOIN passkeys k ON k.student_id = s.id WHERE s.id = $1 FOR UPDATE OF s', [id(req.params.id)]);
  if (!s) fail(404, 'This student has no passkey to reset.');
  await reset(run, s.id, { admin: req.user.id });
  return { ok: true };
})));
const told = (run, req, k, what, p, detail) => note(run, req.user, 'people', what, p.roll ? `${p.name}, ${p.roll}` : p.name, detail, k.role === 'admin' ? 'admins' : `${req.params.kind}=${p.id}`);
const LABEL = { name: 'Name', email: 'Email', roll: 'Roll number', admission_year: 'Admission year', program: 'Degree', branch: 'Branch', specialization: 'Specialization' };
r.post('/people/:kind', h(async req => {
  const k = kind(req), v = person(k, req.body), c = Object.keys(v);
  return tx(async run => {
    const [made] = await run(`INSERT INTO ${req.params.kind} (${c}) VALUES (${c.map((_, i) => '$' + (i + 1))}) RETURNING id`, Object.values(v));
    await told(run, req, k, `Added ${k.role}`, { ...v, id: made.id }); return made;
  }).catch(taken);
}));
r.put('/people/:kind/:id', h(async req => {
  const k = kind(req), v = person(k, req.body), pid = id(req.params.id);
  return tx(async run => {
    const [old] = await run(`SELECT * FROM ${req.params.kind} WHERE id = $1 FOR UPDATE`, [pid]);
    if (!old) fail(404, 'Not found.');
    // Attendance is kept by roll number, so a used one can't be swapped for another.
    if (v.roll && v.roll !== old.roll && (await run('SELECT 1 FROM attendance WHERE roll = $1 LIMIT 1', [old.roll])).length) fail(409, "This roll number already has attendance, so it can't be changed.");
    const c = Object.keys(v);
    await run(`UPDATE ${req.params.kind} SET ${c.map((x, i) => `${x} = $${i + 2}`)} WHERE id = $1`, [pid, ...Object.values(v)]);
    const diff = c.filter(x => v[x] !== old[x]).map(x => `${LABEL[x]}: ${old[x] ?? 'empty'} to ${v[x] ?? 'empty'}`); if (diff.length) await told(run, req, k, `Edited ${k.role}`, { ...v, id: pid }, diff.join('. '));
    // A changed email means a different person may own the account.
    if (v.email !== old.email) { await run('DELETE FROM logins WHERE role = $1 AND user_id = $2', [k.role, pid]); await run('DELETE FROM email_codes WHERE email = $1', [old.email]); }
    return { ok: true };
  }).catch(taken);
}));
// Someone who registered by themself and is no professor here. They are signed out, a running session ends, and what they made is
// archived, so it leaves every student's phone and counts nowhere. Nothing is deleted: turned on again, all of it comes back.
async function reject(run, req, pid) {
  const [p] = await run('UPDATE professors SET active = FALSE WHERE id = $1 AND active AND self_added RETURNING id, name, email', [pid]); if (!p) return null;
  await run(`DELETE FROM logins WHERE role = 'professor' AND user_id = $1`, [pid]); await run('DELETE FROM email_codes WHERE email = $1', [p.email]);
  const sessions = (await run('UPDATE sessions s SET counts = FALSE, ended_at = coalesce(s.ended_at, now()) FROM classrooms c WHERE c.id = s.classroom_id AND c.professor_id = $1 AND s.counts IS DISTINCT FROM FALSE RETURNING s.id', [pid])).map(s => s.id);
  const classes = (await run('UPDATE classrooms SET archived_at = now() WHERE professor_id = $1 AND archived_at IS NULL RETURNING id', [pid])).map(c => c.id);
  await run('UPDATE professors SET put_aside = $2 WHERE id = $1', [pid, JSON.stringify({ sessions, classes })]); await turned(run, req, sessions, false);
  await note(run, req.user, 'people', 'Rejected professor', p.name, p.email, 'professors=' + p.id); return p;
}
const turned = (run, req, ids, counts) => run(`INSERT INTO session_log (session_id, counts, source, actor_id, reason) SELECT x, $2, 'admin', $3, $4 FROM unnest($1::uuid[]) x`, [ids, counts, req.user.id, counts ? 'Professor let back in' : 'Professor rejected']);
async function letBack(run, req, p) {
  if (!p.put_aside) return; const { sessions, classes } = p.put_aside;
  const back = (await run('UPDATE sessions SET counts = NULL WHERE id = ANY($1::uuid[]) AND counts = FALSE RETURNING id', [sessions])).map(s => s.id); await turned(run, req, back, true);
  await run('UPDATE classrooms SET archived_at = NULL WHERE id = ANY($1::bigint[])', [classes]); await run('UPDATE professors SET put_aside = NULL WHERE id = $1', [p.id]);
}
r.post('/professors/reject', h(req => {
  const ids = req.body.ids; if (!Array.isArray(ids) || !ids.length || ids.length > 200) fail(400, 'Choose at least one professor.');
  return tx(async run => { let done = 0; for (const x of ids) if (await reject(run, req, id(x))) done++; return { done }; });
}));
// Who may register as a professor by themself. Those on the list always log in.
const WHO = { any: 'Any email', college: 'Only college emails', none: 'Nobody' };
r.get('/registering', h(async () => ({ who: (await one(`SELECT value FROM settings WHERE key = 'registering'`))?.value || 'any' })));
r.put('/registering', h(req => tx(async run => {
  const who = req.body.who; if (!Object.hasOwn(WHO, who)) fail(400, 'Choose who can register.');
  await run(`INSERT INTO settings (key, value) VALUES ('registering', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [who]);
  await note(run, req.user, 'people', 'Changed who can register', 'Professors', WHO[who], 'professors'); return { who };
})));
// A professor who registered by themself is one the college knows.
r.post('/people/professors/:id/confirm', h(req => tx(async run => {
  const [p] = await run('UPDATE professors SET self_added = FALSE WHERE id = $1 AND self_added RETURNING id, name', [id(req.params.id)]);
  if (p) await note(run, req.user, 'people', 'Confirmed professor', p.name, null, 'professors=' + p.id); return { ok: true };
})));
// Deleted for good, as if they had never been here: their login, their classes with every session and mark, and each line in the
// history about them. Only for emails from outside the college. The same email can then register again.
r.delete('/people/professors/:id', h(req => tx(async run => {
  const pid = id(req.params.id), [p] = await run('SELECT id, name, email FROM professors WHERE id = $1 FOR UPDATE', [pid]); if (!p) fail(404, 'This professor is not on the list.');
  if (p.email.endsWith('@iiitsurat.ac.in')) fail(400, 'Only professors with an email from outside the college can be deleted. Turn this one off instead.');
  await run(`DELETE FROM logins WHERE role = 'professor' AND user_id = $1`, [pid]); await run('DELETE FROM email_codes WHERE email = $1', [p.email]);
  const rooms = (await run('SELECT id FROM classrooms WHERE professor_id = $1 FOR UPDATE', [pid])).map(c => c.id), gone = (await run('DELETE FROM sessions WHERE classroom_id = ANY($1::bigint[]) RETURNING id', [rooms])).map(s => s.id);
  await run('DELETE FROM admin_log WHERE link = ANY($1)', [['professors=' + pid, ...rooms.map(c => 'classrooms=' + c), ...gone.map(s => 'lectures=' + s)]]);
  // A class that was deleted before has no link in the history, only its professor's name.
  await run(`DELETE FROM admin_log WHERE type = 'classes' AND link IS NULL AND right(about, char_length($1) + 2) = ', ' || $1 AND NOT EXISTS (SELECT 1 FROM professors WHERE name = $1 AND id <> $2)`, [p.name, pid]);
  await run('DELETE FROM classrooms WHERE id = ANY($1::bigint[])', [rooms]); await run('DELETE FROM reset_requests WHERE professor_id = $1', [pid]);
  await run(`DELETE FROM reports WHERE role = 'professor' AND user_id = $1 OR lower(btrim(contact)) = $2`, [pid, p.email]);
  await run('DELETE FROM professors WHERE id = $1', [pid]); return { ok: true };
})));
// Turning someone off signs them out everywhere and keeps every record.
r.post('/people/:kind/:id/active', h(async req => {
  const k = kind(req), pid = id(req.params.id), on = req.body.active === true;
  if (k.role === 'admin' && !on && pid === req.user.id) fail(400, "You can't turn off your own account.");
  return tx(async run => {
    if (k.role === 'professor' && !on && await reject(run, req, pid)) return { ok: true };
    const [p] = await run(`UPDATE ${req.params.kind} p SET active = $2 FROM (SELECT id, active FROM ${req.params.kind} WHERE id = $1 FOR UPDATE) o WHERE p.id = o.id RETURNING p.*, o.active AS was`, [pid, on]); if (!p) fail(404, 'Not found.');
    if (!on) await run('DELETE FROM logins WHERE role = $1 AND user_id = $2', [k.role, pid]);
    if (on && k.role === 'professor') await letBack(run, req, p);
    if (p.was !== on) await told(run, req, k, on ? 'Turned on' : 'Turned off', p); return { ok: true };
  });
}));
module.exports = r;
