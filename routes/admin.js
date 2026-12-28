const { q, one, tx } = require('../lib/db');
const { h, fail, text, id } = require('../lib/http');
const { need } = require('../lib/auth');
const { ROLL, clean } = require('../lib/csv');
const { counted, state, classesOf } = require('../lib/sessions');
const { clear, reset } = require('../lib/passkeys');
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
const short = where => `SELECT l.*, n.total, n.present FROM (SELECT s.id, s.name, s.started_at, c.name AS class, p.name AS professor FROM sessions s JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id WHERE ${where} ORDER BY s.started_at DESC LIMIT 40) l,
  LATERAL (SELECT count(*)::int AS total, count(*) FILTER (WHERE a.present)::int AS present FROM attendance a WHERE a.session_id = l.id) n ORDER BY l.started_at DESC`;
r.get('/overview', h(async () => ({
  ...(await one(`SELECT (SELECT count(*)::int FROM students WHERE active) AS students, (SELECT count(*)::int FROM passkeys k JOIN students s ON s.id = k.student_id WHERE s.active) AS students_ready,
    (SELECT count(*)::int FROM professors WHERE active) AS professors, (SELECT count(*)::int FROM classrooms WHERE archived_at IS NULL) AS classrooms,
    (SELECT count(*)::int FROM sessions) AS lectures, (SELECT count(*)::int FROM reset_requests WHERE status = 'pending') AS resets`)),
  live: await q(short('s.ended_at IS NULL')), latest: (await q(short(counted))).slice(0, 6),
  reports: (await one('SELECT count(*)::int AS n FROM reports WHERE typed AND done_at IS NULL').catch(() => null))?.n || 0
})));
r.get('/classrooms', h(() => q(`WITH ${OK}, t AS (SELECT ok.classroom_id, count(*) AS held, count(*) FILTER (WHERE a.present) AS present FROM ok JOIN attendance a ON a.session_id = ok.id GROUP BY 1)
  SELECT c.id, c.name, c.archived_at, c.professor_id, p.name AS professor, (SELECT count(*)::int FROM roster WHERE classroom_id = c.id) AS students,
    (SELECT count(*)::int FROM ok WHERE classroom_id = c.id) AS lectures, (SELECT max(started_at) FROM sessions WHERE classroom_id = c.id) AS last, round(100.0 * t.present / NULLIF(t.held, 0), 1)::float AS percent
  FROM classrooms c JOIN professors p ON p.id = c.professor_id LEFT JOIN t ON t.classroom_id = c.id ORDER BY p.name, c.name`)));
r.get('/lectures', h(() => q(`WITH t AS (SELECT session_id, count(*)::int AS total, count(*) FILTER (WHERE present)::int AS present, count(*) FILTER (WHERE present AND source <> 'scan')::int AS by_hand FROM attendance GROUP BY 1)
  SELECT s.id, s.name, s.started_at, s.ended_at, ${state}, c.id AS classroom, c.name AS class, p.id AS professor_id, p.name AS professor, coalesce(t.total, 0) AS total, coalesce(t.present, 0) AS present, coalesce(t.by_hand, 0) AS by_hand
  FROM sessions s JOIN classrooms c ON c.id = s.classroom_id JOIN professors p ON p.id = c.professor_id LEFT JOIN t ON t.session_id = s.id ORDER BY s.started_at DESC`)));
// One student's mark, or with no roll number, a whole session archived or put back.
r.get('/changes', h(() => q(`SELECT l.*, d.name AS by, c.name AS class, s.started_at FROM (
    SELECT at, session_id, actor_id, reason, roll, present, null::boolean AS counts FROM attendance_log WHERE source = 'admin'
    UNION ALL SELECT at, session_id, actor_id, reason, null, null, counts FROM session_log WHERE source = 'admin') l
  JOIN admins d ON d.id = l.actor_id JOIN sessions s ON s.id = l.session_id JOIN classrooms c ON c.id = s.classroom_id ORDER BY l.at DESC LIMIT 300`)));

r.get('/resets', h(() => q(`SELECT r.id, r.created_at, r.status, r.decided_at, COALESCE(p.name, d.name) AS decided_by, (r.professor_id IS NOT NULL) AS by_professor, (r.decided_at = r.created_at) AS direct, s.id AS student, s.name, s.roll, (SELECT count(*)::int FROM reset_requests x WHERE x.student_id = s.id) AS asked
  FROM reset_requests r JOIN students s ON s.id = r.student_id LEFT JOIN admins d ON d.id = r.decided_by LEFT JOIN professors p ON p.id = r.professor_id ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 200`)));
r.post('/resets/:id', h(req => tx(async run => {
  const yes = req.body.approve === true;
  const [x] = await run(`UPDATE reset_requests SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING student_id`, [id(req.params.id), yes ? 'approved' : 'rejected', req.user.id]);
  if (!x) fail(409, 'This request was already decided.');
  if (yes) await clear(run, x.student_id);
  return { ok: true };
})));

// What people reported, and what the pages noted by themselves.
r.get('/reports', h(async req => { const get = (typed, n) => q(`SELECT r.*, COALESCE(s.name, p.name, a.name) AS name, COALESCE(s.email, p.email, a.email) AS email, s.roll, ARRAY(SELECT n FROM report_images WHERE report_id = r.id ORDER BY n) AS photos FROM reports r
    LEFT JOIN students s ON r.role = 'student' AND s.id = r.user_id LEFT JOIN professors p ON r.role = 'professor' AND p.id = r.user_id LEFT JOIN admins a ON r.role = 'admin' AND a.id = r.user_id
  WHERE r.typed = $1 AND (r.done_at IS NOT NULL) = $2 ORDER BY r.at DESC LIMIT $3`, [typed, req.query.done === '1', n]); const [typed, noted] = await Promise.all([get(true, 300), get(false, 1000)]); return { typed, noted }; }));
r.get('/reports/:id/photo/:n', h(async (req, res) => { const x = await one('SELECT data FROM report_images WHERE report_id = $1 AND n = $2', [id(req.params.id), id(req.params.n)]) || fail(404, 'Not found.'); res.set('Cache-Control', 'private, max-age=86400').type('jpeg').send(x.data); }));
r.post('/reports', h(async req => { const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).slice(0, 1000).map(id); await q(`UPDATE reports SET done_at = CASE WHEN $2 THEN now() END WHERE id = ANY($1::bigint[])`, [ids, req.body.done === true]); return { ok: true }; }));

const LIST = {
  students: `WITH ${OK}, t AS (SELECT a.roll, ${SUM} FROM ok JOIN attendance a ON a.session_id = ok.id GROUP BY 1), c AS (SELECT r.roll, count(*)::int AS n FROM roster r JOIN classrooms c ON c.id = r.classroom_id WHERE c.archived_at IS NULL GROUP BY 1)
    SELECT p.id, p.name, p.email, p.active, p.roll, p.admission_year, p.program, p.branch, p.specialization, (k.id IS NOT NULL) AS ready, k.created_at AS passkey_at, k.last_used_at AS passkey_used,
      coalesce(c.n, 0) AS classes, coalesce(t.held, 0) AS held, coalesce(t.present, 0) AS present
    FROM students p LEFT JOIN passkeys k ON k.student_id = p.id LEFT JOIN t ON t.roll = p.roll LEFT JOIN c ON c.roll = p.roll ORDER BY p.roll`,
  professors: `WITH s AS (SELECT c.professor_id AS id, count(*)::int AS n, max(s.started_at) AS last FROM sessions s JOIN classrooms c ON c.id = s.classroom_id GROUP BY 1), c AS (SELECT professor_id AS id, count(*)::int AS n FROM classrooms WHERE archived_at IS NULL GROUP BY 1)
    SELECT p.id, p.name, p.email, p.active, (p.projector_key IS NOT NULL) AS password, greatest(p.seen_at, s.last) AS seen_at, coalesce(c.n, 0) AS classes, coalesce(s.n, 0) AS sessions
    FROM professors p LEFT JOIN s ON s.id = p.id LEFT JOIN c ON c.id = p.id ORDER BY p.name`,
  admins: 'SELECT id, name, email, active FROM admins ORDER BY name'
};
r.get('/people/:kind', h(req => { kind(req); return q(LIST[req.params.kind]); }));
// Everything about one student: their details, each class and each session.
r.get('/people/students/:id', h(async req => {
  const s = await one('SELECT s.*, EXISTS (SELECT 1 FROM passkeys WHERE student_id = s.id) AS ready FROM students s WHERE s.id = $1', [id(req.params.id)]) || fail(404, 'This student is not on the list.');
  const sessions = await q(`SELECT s.id, s.name, s.started_at, c.name AS class, a.present, a.source, a.marked_at FROM attendance a JOIN sessions s ON s.id = a.session_id JOIN classrooms c ON c.id = s.classroom_id
    WHERE a.roll = $1 AND ${counted} ORDER BY s.started_at DESC`, [s.roll]);
  return { ...s, classes: await classesOf(s.roll, true), sessions };
}));
r.post('/people/students/:id/reset-passkey', h(req => tx(async run => {
  const [s] = await run('SELECT s.id FROM students s JOIN passkeys k ON k.student_id = s.id WHERE s.id = $1 FOR UPDATE OF s', [id(req.params.id)]);
  if (!s) fail(404, 'This student has no passkey to reset.');
  await reset(run, s.id, { admin: req.user.id });
  return { ok: true };
})));
r.post('/people/:kind', h(async req => {
  const v = person(kind(req), req.body), c = Object.keys(v);
  return one(`INSERT INTO ${req.params.kind} (${c}) VALUES (${c.map((_, i) => '$' + (i + 1))}) RETURNING id`, Object.values(v)).catch(taken);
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
    // A changed email means a different person may own the account.
    if (v.email !== old.email) { await run('DELETE FROM logins WHERE role = $1 AND user_id = $2', [k.role, pid]); await run('DELETE FROM email_codes WHERE email = $1', [old.email]); }
    return { ok: true };
  }).catch(taken);
}));
// Turning someone off signs them out everywhere and keeps every record.
r.post('/people/:kind/:id/active', h(async req => {
  const k = kind(req), pid = id(req.params.id), on = req.body.active === true;
  if (k.role === 'admin' && !on && pid === req.user.id) fail(400, "You can't turn off your own account.");
  if (!await one(`UPDATE ${req.params.kind} SET active = $2 WHERE id = $1 RETURNING id`, [pid, on])) fail(404, 'Not found.');
  if (!on) await q('DELETE FROM logins WHERE role = $1 AND user_id = $2', [k.role, pid]);
  return { ok: true };
}));
module.exports = r;
