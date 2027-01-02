// Runs the real server against a throwaway database on this computer.
// It erases that database, so it refuses any address that isn't local.
const url = process.env.TEST_DATABASE_URL;
Object.assign(process.env, { NODE_ENV: 'test', SESSION_SECRET: 't'.repeat(40), RP_ORIGIN: 'http://localhost:3999', DB_POOL_MAX: '10', PROXIES: '0' });
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { randomUUID } = require('crypto');
const local = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname) && /test/.test(new URL(url).pathname);

test('sessions that can still be missed, checked by counting', () => {
  const { spare } = require('../lib/sessions'), ok = (p, h, min) => 100 * p >= min * h;
  for (const min of [60, 75, 80]) for (let h = 1; h <= 60; h++) for (let p = 0; p <= h; p++) {
    let n = 0; if (ok(p, h, min)) { while (ok(p, h + n + 1, min)) n++; } else while (!ok(p - n, h - n, min)) n--;
    assert.equal(spare(p, h, min), n, `${p} of ${h} at ${min}%`);
  }
  assert.equal(spare(9, 12), 0); assert.equal(spare(10, 12), 1); assert.equal(spare(1, 4), -8);
});

test('server', { skip: local ? false : 'set TEST_DATABASE_URL to a local database whose name contains "test"' }, async t => {
  const asks = require('../lib/asks'), db = require('../lib/db'), { build } = require('../server'), qr = require('../lib/qr'), Phone = require('./phone'), codes = require('../lib/mail').capture();
  db.connect(url);
  await db.q('DROP SCHEMA public CASCADE'); await db.q('CREATE SCHEMA public'); await db.q(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
  await db.q('DROP TABLE settings, report_images, reports, admin_log, mark_requests'); await db.q('ALTER TABLE professors DROP COLUMN seen_at, DROP COLUMN self_added, DROP COLUMN welcomed, DROP COLUMN put_aside'); await db.q('ALTER TABLE students DROP COLUMN tester'); await db.q('ALTER TABLE classrooms DROP COLUMN by_scan; ALTER TABLE roster DROP COLUMN joined_in, DROP COLUMN missed; ALTER TABLE sessions DROP COLUMN joins, DROP COLUMN took_out'); for (let i = 0; i < 2; i++) await require('../lib/upgrade')(); // the live database got this table later, and every start asks again
  const N = 200, rolls = Array.from({ length: N }, (_, i) => 'UI24CS' + String(i + 1).padStart(3, '0')), mail = r => r.toLowerCase() + '@iiitsurat.ac.in';
  await db.q('INSERT INTO students (roll, name, email) SELECT x, $2 || x, lower(x) || $3 FROM unnest($1::text[]) x', [rolls, 'Student ', '@iiitsurat.ac.in']);
  await db.q(`INSERT INTO students (roll, name, email) VALUES ('UI24EC001','New Person','ui24ec001@iiitsurat.ac.in')`);
  await db.q(`INSERT INTO professors (name, email) VALUES ('Prof One','one@iiitsurat.ac.in'), ('Prof Two','two@iiitsurat.ac.in')`);
  await db.q(`INSERT INTO admins (name, email) VALUES ('Admin','admin@iiitsurat.ac.in')`);
  const server = await new Promise(r => { const s = build().listen(0, '127.0.0.1', () => r(s)); }), base = `http://127.0.0.1:${server.address().port}/api`;
  const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile';
  function browser(ua = UA, at = base) {
    const jar = {};
    const call = async (p, body, method, extra = {}) => {
      const r = await fetch(at + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'user-agent': ua, origin: 'http://localhost:3999', cookie: Object.entries(jar).map(x => x.join('=')).join('; '), ...(body || method ? { 'content-type': 'application/json' } : {}), ...extra }, body: body ? JSON.stringify(body) : method && method !== 'GET' ? '{}' : undefined });
      for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) jar[k] = v; else delete jar[k]; }
      const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
      return { status: r.status, data };
    };
    return Object.assign(call, { jar });
  }
  const ok = async p => { const r = await p; assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
  const signIn = async (b, email, lost) => { const { request } = await ok(b('/code', { email, lost })); return ok(b('/code/verify', { request, code: codes.get(email) })); };
  const setUp = async roll => { const b = browser(), ph = Phone('http://localhost:3999', 'localhost'); assert.equal((await signIn(b, mail(roll))).next, 'register'); const o = await ok(b('/passkey/register/options', {})); await ok(b('/passkey/register', { id: o.id, response: ph.create(o.options) })); return { b, ph, roll }; };
  const scan = s => ({ code: qr.code(s, qr.step(Date.now())) });
  const prof = browser('Windows NT'), other = browser('Windows NT'), admin = browser('Windows NT');
  let room, people, live; const start = () => require('../lib/sessions').start(room.id, Date.now());

  await t.test('email codes stop after five wrong tries, and professors get in', async () => {
    const b = browser('Windows NT'), { request } = await ok(b('/code', { email: 'two@iiitsurat.ac.in' })), right = codes.get('two@iiitsurat.ac.in'), wrong = right === '0000' ? '1111' : '0000'; assert.match(right, /^\d{4}$/);
    const all = await Promise.all(Array.from({ length: 12 }, () => b('/code/verify', { request, code: wrong })));
    assert.ok(all.every(r => r.status === 400)); assert.equal((await b('/code/verify', { request, code: right })).status, 400);
    await db.q('DELETE FROM email_codes');
    await signIn(prof, 'one@iiitsurat.ac.in'); await signIn(other, 'two@iiitsurat.ac.in'); await signIn(admin, 'admin@iiitsurat.ac.in');
    for (const code of ['5767', '0000']) { const { request: r } = await ok(b('/code', { email: 'two@iiitsurat.ac.in' })); if (codes.get('two@iiitsurat.ac.in') !== code) assert.equal((await b('/code/verify', { request: r, code })).status, 400); await db.q('DELETE FROM email_codes'); }
    assert.equal((await browser('Windows NT')('/code', { email: mail(rolls[0]) })).data.code, 'phone');
  });
  await t.test('guesses at unknown emails are limited, and never block people on the list', async () => {
    const b = browser('Windows NT'), got = []; for (let i = 0; i < 9; i++) got.push(...await Promise.all(Array.from({ length: 50 }, (_, k) => b('/code', { email: `x${i}-${k}@example.test` }))));
    assert.equal(got.filter(r => r.status === 404).length, 400); assert.equal((await b('/code', { email: 'nobody@example.test' })).status, 429);
    await db.q('DELETE FROM email_codes'); await ok(browser()('/code', { email: mail(rolls[0]) })); await ok(b('/code', { email: 'one@iiitsurat.ac.in' })); await db.q('DELETE FROM email_codes');
  });
  await t.test('200 students set up passkeys at once, then 200 sign in at once', async () => {
    let t0 = Date.now(); people = await Promise.all(rolls.map(setUp)); t.diagnostic(`200 setups: ${Date.now() - t0} ms`);
    t0 = Date.now();
    const out = await Promise.all(people.map(async p => { const b = browser(), o = await ok(b('/passkey/options', {})); const r = await b('/passkey/login', { id: o.id, response: p.ph.get(o.options) }); return r.status === 200 && (await ok(b('/me'))).user.roll === p.roll; }));
    t.diagnostic(`200 passkey sign-ins: ${Date.now() - t0} ms`);
    assert.equal(out.filter(Boolean).length, N);
    assert.equal((await ok(people[0].b('/me'))).user.roll, rolls[0], 'signing in elsewhere signs nobody out');
  });
  await t.test('a classroom is made from a CSV and stays private', async () => {
    const c = await ok(prof('/class-list/check', { csv: 'Roll No,Name\n' + rolls.map(r => r.toLowerCase() + ',x').join('\n') + '\nUI24CS1,\nbad,\n' + rolls[0] + ',\nUI24EC001,New Person\n' }));
    assert.equal(c.students.length, N + 1); assert.deepEqual(c.unknown.map(s => s.roll), ['UI24CS1']); assert.equal(c.problems.length, 2); assert.equal(c.students[0].name, 'Student UI24CS001');
    room = await ok(prof('/classrooms', { name: 'DSA', students: c.students }));
    assert.equal((await other('/classrooms/' + room.id)).status, 404); assert.equal((await ok(other('/classrooms'))).length, 0);
    assert.equal((await ok(admin('/classrooms/' + room.id))).students.length, N + 1);
    assert.equal((await people[0].b('/classrooms/' + room.id)).status, 403);
    // By hand: pick from the college list. Unknown students are named, never added.
    const list = await ok(prof('/college-list')); assert.equal(list.length, N + 1); assert.equal((await people[0].b('/college-list')).status, 403);
    const R = `/classrooms/${room.id}/students`; assert.deepEqual(await ok(prof(R + '/remove', { rolls: rolls.slice(0, 3) })), { removed: 3 });
    assert.deepEqual(await ok(prof(R, { rolls: [...rolls.slice(0, 4), 'UI24CS999'] })), { added: 3, unknown: ['UI24CS999'] });
    assert.equal((await prof(R, { rolls: ['UI24CS999'] })).status, 400); assert.equal((await other(R, { rolls })).status, 404); assert.equal((await other(R + '/remove', { rolls })).status, 404);
    assert.deepEqual(await ok(prof(R, { students: rolls.slice(1).map(roll => ({ roll })) }, 'PUT')), { added: 0, removed: 2 }); assert.deepEqual(await ok(prof(R, { students: [...rolls, 'UI24EC001'].map(roll => ({ roll })) }, 'PUT')), { added: 2, removed: 0 });
    assert.equal((await prof('/classrooms', { name: 'x' }, 'POST', { origin: 'https://evil.example' })).status, 403);
  });
  await t.test('200 scans at once, twice each, mark everyone exactly once', async () => {
    assert.equal((await admin(`/classrooms/${room.id}/start`, {})).status, 403);
    live = (await ok(prof(`/classrooms/${room.id}/start`, {}))).session; assert.equal(await start(), live, 'a running lecture is reused');
    assert.equal((await ok(prof(`/sessions/${live}/live?from=9e15`))).codes.length, 0, 'the dashboard never receives the QR');
    const t0 = Date.now(), r = await Promise.all(people.flatMap(p => [p.b('/scan', scan(live)), p.b('/scan', scan(live))])); t.diagnostic(`400 scans: ${Date.now() - t0} ms`);
    assert.ok(r.every(x => x.status === 200 && ['present', 'already'].includes(x.data.result)), JSON.stringify(r.find(x => x.status !== 200)?.data));
    assert.equal((await db.one(`SELECT count(*)::int n FROM attendance_log WHERE session_id = $1`, [live])).n, N);
    // The student sees it count at once. Nobody else's numbers move until the lecture ends.
    const [mine] = await ok(people[0].b('/my/classes')); assert.deepEqual([mine.present, mine.held], [1, 1]); assert.equal((await ok(people[0].b('/my/classes/' + room.id))).length, 1);
    assert.ok((await ok(prof('/classrooms/' + room.id))).students.every(s => !s.held && !s.present), 'the professor counts it only once it has ended');
    // A computer cannot be a student, even with a phone's sign-in.
    const lap = browser('Windows NT'); Object.assign(lap.jar, people[0].b.jar); assert.equal((await lap('/scan', scan(live))).data.code, 'phone'); assert.equal((await ok(lap('/me'))).user, null); assert.equal((await lap('/my/classes')).status, 401);
    assert.match(await fetch(base.replace('/api', '/S'), { headers: { 'user-agent': 'Android Mobile' } }).then(r => r.text()), /scan\.js/, 'the capital link in the QR opens the scan page');
    // The practice screen answers every request itself, before anything else on the page runs. Only our own pages may show it, and no other page may be shown inside one.
    const drill = await fetch(base.replace('/api', '/practice')), html = await drill.text(); assert.match(html, /<script src="\/js\/example\.js"><\/script><script src="\/js\/practice\.js"><\/script><script src="\/js\/common\.js">/); assert.match(drill.headers.get('content-security-policy'), /frame-ancestors 'self'/); assert.equal(drill.headers.get('x-frame-options'), 'SAMEORIGIN');
    for (const p of ['/projector', '/professor', '/']) { const r = await fetch(base.replace('/api', p)); assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/); assert.equal(r.headers.get('x-frame-options'), 'DENY'); }
    const page = ua => fetch(base.replace('/api', '/student'), { headers: { 'user-agent': ua } }).then(r => r.text()); assert.match(await page('Windows NT'), /Open this on your phone/); assert.doesNotMatch(await page(UA), /Open this on your phone/);
    const old = { code: qr.code(live, qr.step(Date.now()) - 6) }; assert.equal((await people[0].b('/scan', old)).status, 410);
  });
  const mark = (b, roll, present, x = {}) => b(`/sessions/${live}/marks`, { marks: [{ id: x.id || randomUUID(), roll, present, ...(x.undoes ? { undoes: x.undoes } : {}) }], reason: x.reason });
  const now = async roll => { const m = (await ok(prof('/sessions/' + live))).marks.find(m => m[0] === roll); return m ? m.slice(1).join('') : ''; };
  await t.test('the professor overrides a scan, undo brings it back, retries change nothing', async () => {
    const id = randomUUID(), r = rolls[4];
    await ok(mark(prof, r, false, { id })); assert.equal(await now(r), '0p'); assert.equal((await ok(people[4].b('/scan', scan(live)))).result, 'absent');
    await ok(mark(prof, r, false, { undoes: id })); assert.equal(await now(r), '1s'); await ok(mark(prof, r, false, { id })); assert.equal(await now(r), '1s');
    assert.equal((await mark(other, r, false)).status, 404); assert.equal((await mark(people[4].b, r, true)).status, 403);
  });
  await t.test('a scan before signing in is held while the phone verifies, even past End', async () => {
    const p = people[9]; await db.q('DELETE FROM attendance_log WHERE session_id=$1 AND roll=$2', [live, p.roll]); await db.q('UPDATE attendance SET present=false, source=NULL WHERE session_id=$1 AND roll=$2', [live, p.roll]);
    const b = browser(), s = await b('/scan', scan(live)); assert.equal(s.status, 401); assert.ok(b.jar.nt_scan); assert.ok((await ok(b('/me'))).scan); assert.equal((await ok(browser()('/me'))).scan, undefined); const held = b.jar.nt_scan;
    const o = await ok(b('/passkey/options', {}));
    await new Promise(r => setTimeout(r, 5)); await ok(prof(`/sessions/${live}/end`, {}));
    assert.equal((await ok(b('/passkey/login', { id: o.id, response: p.ph.get(o.options) }))).scan.result, 'present'); assert.equal(b.jar.nt_scan, undefined, 'counted once'); assert.equal((await ok(b('/me'))).scan, undefined);
    assert.equal((await ok(p.b('/scan', scan(live)))).result, 'closed');
    const x = await ok(b('/passkey/options', {})); b.jar.nt_scan = held.slice(0, -5) + (held.at(-5) === 'A' ? 'B' : 'A') + held.slice(-4); assert.equal((await b('/passkey/login', { id: x.id, response: p.ph.get(x.options) })).data.scan.result, 'late');
  });
  await t.test('an admin marks a student with one tap, and the professor sees who did it', async () => {
    await ok(mark(admin, rolls[7], true)); assert.equal(await now(rolls[7]), '1a'); const [f] = await ok(prof(`/sessions/${live}/history`)); assert.deepEqual([f.source, f.by, f.reason], ['admin', null, null]); const [g] = await ok(admin('/admin/history')); assert.deepEqual([g.by, g.detail], ['Admin', null], 'admins see who');
    await ok(mark(admin, rolls[7], false, { reason: 'Left early' })); assert.equal(await now(rolls[7]), '0a');
    const h = (await ok(prof(`/sessions/${live}/history`)))[0]; assert.deepEqual([h.source, h.by, h.reason, h.roll], ['admin', null, 'Left early', rolls[7]]);
  });
  await t.test('a projector can change only the lecture it started, and only until it ends', async () => {
    const X = { 'x-nt-screen': 'projector' }, pc = browser('Windows NT'), password = 'Blue mango 42';
    assert.equal((await ok(prof('/projector-password'))).set, false);
    for (const bad of ['short1', 'password123', '12345678', 'Prof 12345', 'aaaaaaaaa', 'profone123', 'ProfOne2026', 'profone1111', 'password1234', '99999999']) assert.equal((await prof('/projector-password', { password: bad })).status, 400, bad);
    for (const fine of ['ProfOne7215', 'one@7215', 'college 5082']) await ok(prof('/projector-password', { password: fine }));
    await ok(prof('/projector-password', { password })); assert.match((await other('/projector-password', { password })).data.error, /easy to guess/);
    // The professor can read it back exactly as typed. The database alone shows nothing, and it opens for nobody else.
    assert.equal((await ok(prof('/projector-password'))).password, password); assert.equal((await ok(other('/projector-password'))).password, null);
    const [me, you] = await db.q('SELECT * FROM professors ORDER BY id'); assert.doesNotMatch(JSON.stringify(me), /mango/i); assert.doesNotMatch(Buffer.from(me.projector_sealed, 'base64url').toString('latin1'), /mango/i);
    await db.q('UPDATE professors SET projector_sealed = $2 WHERE id = $1', [you.id, me.projector_sealed]); assert.equal((await ok(other('/projector-password'))).password, null); await db.q('UPDATE professors SET projector_sealed = NULL WHERE id = $1', [you.id]);
    for (const b of [admin, people[0].b]) assert.equal((await b('/projector-password')).status, 403);
    for (const bad of ['', 'Prof', 'blue mango']) assert.equal((await pc('/projector', { password: bad })).status, 400);
    await ok(pc('/projector', { password: password.toLowerCase() }));
    assert.equal((await pc('/classrooms/' + room.id, undefined, 'GET', X)).status, 403); assert.equal((await pc(`/sessions/${live}`, undefined, 'GET', X)).status, 404);
    assert.equal((await pc('/classrooms')).status, 401, 'the projector sign-in is not a normal sign-in');
    const s2 = (await ok(pc(`/classrooms/${room.id}/start`, {}, 'POST', X))).session, m = { marks: [{ id: randomUUID(), roll: rolls[0], present: true }] };
    await ok(pc(`/sessions/${s2}/marks`, m, 'POST', X)); assert.equal((await pc(`/sessions/${live}/marks`, m, 'POST', X)).status, 404);
    // It can name that session, and the dashboard shows the same name.
    const call = (sid, name) => pc('/sessions/' + sid, { name }, 'PATCH', X), named = async () => (await ok(prof('/sessions/' + s2))).name;
    await ok(call(s2, '  Trees and heaps ')); assert.equal(await named(), 'Trees and heaps'); assert.equal((await call(s2, 'x'.repeat(81))).status, 400); assert.equal((await call(live, 'Not mine')).status, 404); assert.equal((await people[0].b('/sessions/' + s2, { name: 'Hi' }, 'PATCH')).status, 403);
    await ok(call(s2, '')); assert.equal(await named(), null); await ok(call(s2, 'Trees'));
    await ok(pc(`/sessions/${s2}/end`, {}, 'POST', X)); assert.equal((await pc(`/sessions/${s2}/marks`, m, 'POST', X)).status, 404); assert.equal((await call(s2, 'Too late')).status, 404); assert.equal(await named(), 'Trees');
  });
  await t.test('no address lets a projector sign-in see or change a past lecture', async () => {
    const X = { 'x-nt-screen': 'projector' }, pc = browser('Windows NT'), past = live; await ok(pc('/projector', { password: 'blue mango 42' }));
    const all = async () => JSON.stringify(await Promise.all(['SELECT * FROM attendance WHERE session_id <> ALL($1) ORDER BY session_id, roll', 'SELECT * FROM attendance_log WHERE session_id <> ALL($1) ORDER BY seq', 'SELECT * FROM sessions WHERE id <> ALL($1) ORDER BY id'].map(s => db.q(s, [mine]))
      .concat(['SELECT * FROM roster ORDER BY classroom_id, roll', 'SELECT * FROM classrooms ORDER BY id', 'SELECT * FROM professors ORDER BY id', 'SELECT * FROM students ORDER BY id', 'SELECT * FROM passkeys ORDER BY id'].map(s => db.q(s)))));
    const mine = [], old = await db.one("SELECT id, roll FROM attendance_log WHERE session_id = $1 AND source = 'professor' AND undoes IS NULL LIMIT 1", [past]), before = await all(); assert.ok(old);
    const body = () => ({ marks: [{ id: randomUUID(), roll: old.roll, present: true }, { id: randomUUID(), roll: old.roll, present: false, undoes: old.id }], rolls: [rolls[0]], students: [{ roll: rolls[0] }], name: 'Changed', reason: 'x', approve: true, password: 'Another one 77', email: 'x@iiitsurat.ac.in', roll: 'UI24CS900' });
    const routes = [['', '../routes/classes'], ['', '../routes/scan'], ['/admin', '../routes/admin']].flatMap(([at, f]) => require(f).stack.filter(l => l.route).flatMap(l => Object.keys(l.route.methods).map(m => [m.toUpperCase(), at + l.route.path])));
    assert.ok(routes.length > 30, routes.length + ' addresses');
    // Allowed by design: its own list of classrooms, starting one, and making a new empty one, which has a test of its own.
    const free = new Set(['GET /classrooms', 'POST /classrooms', 'POST /classrooms/:id/start']);
    const sweep = async () => { for (const [m, p] of routes) {
      if (free.has(m + ' ' + p)) continue;
      const u = p.replace(':roll', rolls[0]).replace(/:\w+/, /classrooms/.test(p) ? room.id : past).replace(/:\w+/g, 'students'), r = await pc(u, m === 'GET' ? undefined : body(), m, X);
      assert.ok([400, 401, 403, 404].includes(r.status), `${m} ${p} answered ${r.status}`); assert.ok(r.status !== 400 || !/sessions/.test(p), `${m} ${p} was refused only for its content`);
    } };
    await sweep(); // signed in, nothing running
    const now2 = (await ok(pc(`/classrooms/${room.id}/start`, {}, 'POST', X))).session; mine.push(now2); await sweep(); // while its own lecture runs
    await ok(pc(`/sessions/${now2}/marks`, { marks: [{ id: randomUUID(), roll: old.roll, present: false, undoes: old.id }] }, 'POST', X)); // undoing a mark of the past lecture from here does nothing
    assert.equal((await db.one('SELECT count(*)::int n FROM attendance_log WHERE session_id = $1', [now2])).n, 0);
    await ok(pc(`/sessions/${now2}`, undefined, 'DELETE', X)); assert.equal(await all(), before, 'nothing outside its own lecture changed');
    // A new password signs out whoever used the old one. Saving the same one again does not.
    assert.equal((await ok(prof('/projector-password', { password: 'BLUE mango 42' }))).signed_out, 0); assert.ok((await ok(pc('/me', undefined, 'GET', X))).user);
    assert.ok((await ok(prof('/projector-password', { password: 'Green mango 43' }))).signed_out >= 1); assert.equal((await ok(pc('/me', undefined, 'GET', X))).user, null); assert.equal((await pc('/projector', { password: 'blue mango 42' })).status, 400);
  });
  await t.test('100 entries match the export exactly', async () => {
    const Marking = require('../public/js/marking'), id = await start(), s = await ok(prof('/sessions/' + id));
    const m = new Marking({ students: s.students, marks: s.marks, newId: randomUUID }), want = new Set();
    for (let i = 1; i <= 100; i++) { const n = (i * 37) % 200 + 1, absent = i % 9 === 0; const r = 'UI24CS' + String(n).padStart(3, '0'); if (absent) m.mark(r, false); else { m.type('cs' + n); m.enter(); } absent ? want.delete(r) : want.add(r); if (i % 13 === 0) { const b = m.batch(); m.saved(b, (await ok(prof(`/sessions/${id}/marks`, { marks: b }))).marks); } }
    const b = m.batch(); m.saved(b, (await ok(prof(`/sessions/${id}/marks`, { marks: b }))).marks); await ok(prof(`/sessions/${id}/end`, {}));
    const csv = (await ok(prof(`/sessions/${id}/csv`))).trim().split('\r\n').slice(1).map(l => l.split(','));
    assert.equal(csv.length, N + 1); assert.deepEqual(new Set(csv.filter(l => l[2] === 'Present').map(l => l[0])), want); assert.equal(m.count, want.size);
    const all = (await ok(prof(`/classrooms/${room.id}/csv`))).trim().split('\r\n'); assert.equal(all.length, N + 2); assert.equal(all[0].split(',').length, 2 + 3 + 3);
  });
  await t.test('a session can be archived and put back, and everyone sees the same count', async () => {
    const three = [60, 61, 62].map(i => rolls[i]), c = await ok(prof('/classrooms', { name: 'Maths', students: three.map(roll => ({ roll })) }));
    const hold = async here => { const { session } = await ok(prof(`/classrooms/${c.id}/start`, {})); if (here.length) await ok(prof(`/sessions/${session}/marks`, { marks: here.map(roll => ({ id: randomUUID(), roll, present: true })) })); assert.equal((await prof(`/sessions/${session}/counts`, { counts: false })).status, 409, 'not while it runs'); await ok(prof(`/sessions/${session}/end`, {})); return session; };
    const good = await hold(three), bad = await hold(three.slice(0, 1)), set = (b, counts, reason) => b(`/sessions/${bad}/counts`, { counts, reason });
    // How many sessions each page believes were held.
    const seen = async () => {
      const [mine, days, page, home, all, csv, one, rooms] = await Promise.all([people[61].b('/my/classes'), people[61].b('/my/classes/' + c.id), prof('/classrooms/' + c.id), prof('/overview'), admin('/admin/lectures'), prof(`/classrooms/${c.id}/csv`), prof(`/classrooms/${c.id}/students/${three[1]}`), admin('/admin/classrooms')].map(ok)), me = mine.find(x => x.id === c.id);
      const n = new Set([me.held, days.length, page.students.find(s => s.roll === three[1]).held, page.sessions.filter(s => s.counted).length, home.classes.find(x => x.id === c.id).sessions, all.filter(s => s.class === 'Maths' && s.counted).length, csv.split('\r\n')[0].split(',').length - 5, one.sessions.length, rooms.find(r => r.id === c.id).lectures]);
      assert.equal(n.size, 1, 'pages disagree: ' + [...n]); return [me.held, me.present, me.spare, page.sessions.find(s => s.id === bad).archived];
    };
    assert.deepEqual(await seen(), [2, 1, -2, false]);
    assert.equal((await set(other, false)).status, 404); assert.equal((await set(people[61].b, false)).status, 403); assert.equal((await set(prof, 'no')).status, 400);
    await ok(set(prof, false)); await ok(set(prof, false)); assert.deepEqual(await seen(), [1, 1, 0, true]);
    assert.equal((await ok(prof('/sessions/' + bad))).decided.by, 'Prof One'); assert.equal((await ok(prof(`/sessions/${bad}/history`))).filter(x => !x.roll).length, 1, 'pressing twice is kept once');
    await ok(set(admin, true)); assert.deepEqual(await seen(), [2, 1, -2, false]);
    const top = (await ok(prof(`/sessions/${bad}/history`)))[0]; assert.deepEqual([top.counts, top.by, top.reason, top.source], [true, null, null, 'admin']);
    const log = (await ok(admin('/admin/history')))[0]; assert.deepEqual([log.what, log.by, log.detail, log.link], ['Restored session', 'Admin', null, 'lectures=' + bad]); assert.match(log.about, /^Maths, /);
    // Its only scan is corrected to absent: it stops counting on every page, not just one.
    await ok(prof(`/sessions/${bad}/marks`, { marks: [{ id: randomUUID(), roll: three[0], present: false }] })); assert.deepEqual(await seen(), [1, 1, 0, false]);
    // Nobody came, and the professor says it counts.
    await ok(set(prof, true)); assert.deepEqual(await seen(), [2, 1, -2, false]); await ok(set(prof, false)); assert.deepEqual(await seen(), [1, 1, 0, true]);
    assert.equal((await ok(prof('/sessions/' + good))).decided, null); await assert.rejects(db.q("INSERT INTO session_log (session_id, counts, source, actor_id) VALUES ($1, true, 'admin', 1)", [good]), /check/);
  });
  await t.test('the admin sees who logged in, each person once and the latest first', async () => {
    const all = await ok(admin('/admin/logins?n=5000')), { people: l } = all, keys = l.map(p => p.role + p.id); assert.equal(new Set(keys).size, l.length); assert.equal(all.total, l.length); assert.equal(all.today, l.length);
    assert.deepEqual(l.map(p => +new Date(p.at)), l.map(p => +new Date(p.at)).sort((a, b) => b - a)); assert.ok(l.some(p => p.role === 'professor' && p.name === 'Prof One')); assert.ok(l.filter(p => p.role === 'student').length >= 200); assert.ok(!l.some(p => p.role === 'admin'));
    const last = l.at(-1); await db.q('INSERT INTO logins (token_hash, role, user_id, expires_at) VALUES ($1, $2, $3, now() + interval \'1 day\')', ['again', last.role, last.id]);
    const top = await ok(admin('/admin/logins?n=3')); assert.equal(top.people.length, 3); assert.equal(top.total, l.length); assert.equal(top.people[0].role + top.people[0].id, last.role + last.id); assert.equal(top.people[0].total, undefined); await db.q("DELETE FROM logins WHERE token_hash = 'again'");
    // Someone half way through setting up is not in yet, and a login on a classroom PC is not one of its own.
    const [x] = await db.q("SELECT id FROM students WHERE active AND id NOT IN (SELECT student_id FROM passkeys) AND id NOT IN (SELECT user_id FROM logins WHERE role = 'student') LIMIT 1"); assert.ok(x);
    const has = async () => (await ok(admin('/admin/logins?n=5000'))).people.find(p => p.role === 'student' && p.id === x.id); await db.q("INSERT INTO logins (token_hash, role, user_id, kind, expires_at) VALUES ('half', 'student', $1, 'setup', now() + interval '20 minutes')", [x.id]); assert.equal(await has(), undefined);
    await db.q("UPDATE logins SET expires_at = now() + interval '30 days' WHERE token_hash = 'half'"); assert.equal((await has()).ready, false); await db.q("DELETE FROM logins WHERE token_hash = 'half'");
    for (const b of [people[5].b, prof, browser()]) assert.ok([401, 403].includes((await b('/admin/logins')).status));
  });
  await t.test('anyone can report a problem, and only an admin reads them', async () => {
    const student = people[5].b, nobody = browser(), list = async d => ok(admin('/admin/reports' + (d ? '?done=1' : ''))), before = (await ok(admin('/admin/overview'))).reports;
    await ok(student('/report', { typed: true, text: '  It says \0the code has changed\ud83d ', page: '/student', size: '360x740', app: true, last: ['10:00 POST /scan: old', 7, null, 'x'.repeat(900)], role: 'admin', user_id: 1 }));
    await ok(prof('/report', { typed: true, text: 'Download is slow', page: '/professor#class=1' })); await ok(nobody('/report', { typed: true, text: 'No code came', page: '/', contact: 'me@example.test' }));
    await ok(student('/report', { text: 'Camera not allowed', page: '/student', ago: 3600e3 })); await ok(nobody('/report', { text: 'Camera not allowed', page: '/s', ago: 'x' }));
    for (const x of [{ typed: true, text: '   ' }, { typed: true }, { text: {} }]) assert.equal((await student('/report', x)).status, 400);
    const { typed, noted } = await list(); assert.deepEqual(typed.map(r => [r.name, r.role, r.contact]), [[null, null, 'me@example.test'], ['Prof One', 'professor', null], ['Student ' + rolls[5], 'student', null]]);
    assert.equal(typed[2].text.slice(0, 28), 'It says the code has changed'); assert.equal(typed[2].roll, rolls[5]); assert.equal(typed[2].details.last[2].length, 200); assert.match(typed[2].details.ua, /Android/);
    assert.equal(noted.length, 2); assert.ok(Date.now() - new Date(noted[1].at) > 3500e3); assert.equal((await ok(admin('/admin/overview'))).reports, before + 3);
    for (const b of [student, prof, nobody]) { assert.ok([401, 403].includes((await b('/admin/reports')).status)); assert.ok([401, 403].includes((await b('/admin/reports', { ids: [typed[0].id], done: true })).status)); }
    await ok(admin('/admin/reports', { ids: [typed[0].id, noted[0].id], done: true })); assert.equal((await list()).typed.length, 2); assert.equal((await list(true)).typed[0].id, typed[0].id); assert.equal((await list(true)).noted.length, 1);
    await ok(admin('/admin/reports', { ids: [typed[0].id], done: false })); assert.equal((await list()).typed.length, 3);
    const flood = await Promise.all(Array.from({ length: 25 }, () => people[6].b('/report', { typed: true, text: 'again', page: '/' }))); assert.equal(flood.filter(r => r.status === 200).length, 5); assert.equal(flood.filter(r => r.status === 429).length, 20);
    // Feedback is a face, with or without words. It is kept apart from problems, and needs a login.
    const count = (await ok(admin('/admin/overview'))).reports; await ok(student('/report', { typed: true, feedback: 'good', text: ' Quick! ', page: '/student', photos: ['x'] })); await ok(prof('/report', { typed: true, feedback: 'bad', page: '/professor' }));
    assert.equal((await nobody('/report', { typed: true, feedback: 'good', page: '/' })).status, 401); assert.equal((await student('/report', { typed: true, feedback: 'great', page: '/' })).status, 400);
    const fed = await ok(admin('/admin/reports')); assert.deepEqual(fed.feedback.map(r => [r.name, r.details.feedback, r.text]), [['Prof One', 'bad', ''], ['Student ' + rolls[5], 'good', 'Quick!']]); assert.deepEqual(fed.faces, { good: 1, bad: 1 }); assert.ok(!fed.typed.some(r => r.details.feedback)); assert.equal((await ok(admin('/admin/overview'))).reports, count);
    await ok(admin('/admin/reports', { ids: [fed.feedback[0].id], done: true })); assert.equal((await ok(admin('/admin/reports'))).feedback.length, 1); assert.deepEqual((await ok(admin('/admin/reports'))).faces, { good: 1, bad: 1 });
    // Photos: only real JPEGs, at most three, and only an admin can open them.
    const pic = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 7)]).toString('base64'), svg = Buffer.from('<svg onload=alert(1)>'.padEnd(300)).toString('base64');
    await ok(people[7].b('/report', { typed: true, text: '', page: '/', photos: [svg, pic, 7] })); await ok(nobody('/report', { typed: true, text: 'four', page: '/', photos: [pic, pic, pic, pic] })); assert.equal((await nobody('/report', { typed: true, text: '', page: '/', photos: [svg] })).status, 400);
    const [four, only] = (await list()).typed; assert.equal(only.text, 'Photo only'); assert.deepEqual([only.photos, four.photos], [[0], [0, 1, 2]]);
    const at = `/admin/reports/${only.id}/photo/0`, raw = await fetch(base + at, { headers: { 'user-agent': 'Windows NT', cookie: Object.entries(admin.jar).map(x => x.join('=')).join('; ') } }); assert.equal(raw.headers.get('content-type'), 'image/jpeg'); assert.equal((await raw.arrayBuffer()).byteLength, 504);
    for (const b of [people[7].b, prof, nobody]) assert.ok([401, 403].includes((await b(at)).status)); assert.equal((await admin(`/admin/reports/${only.id}/photo/5`)).status, 404);
    // The page for a passkey that will not work: what the phone told is kept as plain text, and a later passkey shows.
    await ok(people[8].b('/report', { typed: true, text: 'No create options', page: '/', passkey: { what: 'It shows an error message', model: 'Redmi', lock: 'Not found', evil: 'x', os: { a: 1 }, tries: ['one', 7, {}, 'x'.repeat(900)] } })); const pk = (await list()).typed[0];
    assert.equal(pk.roll, rolls[8]); assert.equal(pk.keyed, false); assert.deepEqual([pk.details.passkey.what, pk.details.passkey.model, pk.details.passkey.os, pk.details.passkey.evil, pk.details.passkey.tries.map(x => x.length)], ['It shows an error message', 'Redmi', '', undefined, [3, 1, 200]]);
    await db.q('UPDATE reports SET at = $1 WHERE id = $2', ['2020-01-01', pk.id]); assert.equal((await list()).typed.find(r => r.id === pk.id).keyed, !!(await db.one('SELECT 1 FROM passkeys WHERE student_id = (SELECT id FROM students WHERE roll = $1)', [rolls[8]]))); assert.equal(only.details.passkey, undefined);
    // A missing table never stops the rest of the page.
    await db.q('ALTER TABLE reports RENAME TO x'); assert.equal((await ok(admin('/admin/overview'))).reports, 0); await db.q('ALTER TABLE x RENAME TO reports');
  });
  await t.test('a lecture marked on paper is saved under its own day', async () => {
    const four = [70, 71, 72, 73].map(i => rolls[i]), c = await ok(prof('/classrooms', { name: 'Paper', students: four.map(roll => ({ roll })) })), url = `/classrooms/${c.id}/past`;
    const day = n => new Date(Date.now() + 5.5 * 36e5 - n * 864e5).toISOString().slice(0, 10), good = { id: randomUUID(), date: day(3), time: '09:30', present: [four[0], four[1].toLowerCase(), four[0]] };
    assert.equal((await other(url, good)).status, 404); assert.equal((await people[70].b(url, good)).status, 403); assert.equal((await browser('Windows NT')(url, good)).status, 401);
    for (const [bad, say] of [[{ date: day(-1) }, /not come/], [{ date: day(400) }, /year/], [{ date: '2026-02-31' }, /date/], [{ date: '' }, /date/], [{ time: '25:00' }, /date/], [{ time: null }, /date/], [{ present: [] }, /present/], [{ present: null }, /./], [{ present: [four[0], rolls[90]] }, new RegExp(rolls[90])]]) { const r = await admin(url, { ...good, ...bad }); assert.equal(r.status, 400, JSON.stringify(bad)); assert.match(r.data.error, say); }
    assert.equal((await ok(prof('/classrooms/' + c.id))).sessions.length, 0, 'a refused one leaves nothing behind');
    // Sent many times at once, as on a bad connection, it is still one session.
    const all = await Promise.all(Array.from({ length: 6 }, () => ok(admin(url, good)))); assert.ok(all.every(r => r.session === good.id));
    const twins = await Promise.all([1, 2, 3].map(() => admin(url, { ...good, id: randomUUID(), time: '14:00' }))); assert.deepEqual(twins.map(r => r.status).sort(), [200, 409, 409]);
    assert.equal((await admin(url, { ...good, id: randomUUID() })).status, 409);
    const page = await ok(prof('/classrooms/' + c.id)), s = page.sessions.find(x => x.id === good.id); assert.equal(page.sessions.length, 2);
    assert.equal(s.started_at, new Date(`${day(3)}T09:30:00+05:30`).toISOString()); assert.deepEqual([s.present, s.total, s.counted, !!s.ended_at], [2, 4, true, true]);
    assert.deepEqual((await ok(people[70].b('/my/classes'))).filter(x => x.id === c.id).map(x => [x.held, x.present]), [[2, 2]]); assert.deepEqual((await ok(people[73].b('/my/classes'))).filter(x => x.id === c.id).map(x => [x.held, x.present]), [[2, 0]]);
    const log = await ok(prof(`/sessions/${good.id}/history`)); assert.deepEqual([log.length, log[0].by, log[0].reason], [2, null, null]);
    assert.match(await ok(prof(`/classrooms/${c.id}/csv`)), new RegExp(day(3) + ' 09:30'));
    // It is an ordinary session: the professor can correct it, and can still start a new one.
    await ok(prof(`/sessions/${good.id}/marks`, { marks: [{ id: randomUUID(), roll: four[2], present: true }] })); assert.equal((await ok(prof('/classrooms/' + c.id))).sessions.find(x => x.id === good.id).present, 3);
    const { session } = await ok(prof(`/classrooms/${c.id}/start`, {})); assert.notEqual(session, good.id); await ok(prof(`/sessions/${session}/end`, {}));
    // The professor adds one without a reason, and it is theirs.
    const own = { id: randomUUID(), date: day(1), time: '11:15', present: [four[3]] }; assert.equal((await ok(prof(url, own))).session, own.id); const [mark] = await ok(prof(`/sessions/${own.id}/history`)); assert.deepEqual([mark.source, mark.by, mark.roll, mark.reason], ['professor', 'Prof One', four[3], null]);
    const room2 = await ok(prof('/classrooms', { name: 'Paper 2', students: four.map(roll => ({ roll })) })); assert.equal((await admin(`/classrooms/${room2.id}/past`, good)).status, 404);
  });
  await t.test('the scanner hears only about its own running classes', async () => {
    const c = (await ok(prof('/classrooms'))).find(x => x.name === 'Maths'), now = i => ok(people[i].b('/my/now')); assert.deepEqual(await now(60), []);
    const { session } = await ok(prof(`/classrooms/${c.id}/start`, {})); assert.deepEqual(await now(60), [{ name: 'Maths', present: false, open: true, asked: false }]); assert.deepEqual(await now(0), []);
    await ok(people[60].b('/scan', scan(session))); assert.deepEqual(await now(60), [{ name: 'Maths', present: true, open: true, asked: false }]);
    await db.q("UPDATE sessions SET qr_closes_at = now() - interval '1 second' WHERE id = $1", [session]); assert.deepEqual(await now(61), [{ name: 'Maths', present: false, open: false, asked: false }]);
    await ok(prof(`/sessions/${session}/end`, {})); assert.deepEqual(await now(60), []); assert.equal((await prof('/my/now')).status, 403);
  });
  // No camera, no passkey, no phone, not on the list: whoever sits in the class can still be marked present.
  await t.test('a student who cannot scan is still marked, in every worst case', async () => {
    const c = (await ok(prof('/classrooms'))).find(x => x.name === 'Maths'), R = `/classrooms/${c.id}/students`, list = (await ok(prof('/classrooms/' + c.id))).students.map(s => s.roll), out = people.find(p => !list.includes(p.roll)), [a, b] = list;
    const { session } = await ok(prof(`/classrooms/${c.id}/start`, {})), hand = roll => prof(`/sessions/${session}/marks`, { marks: [{ id: randomUUID(), roll, present: true }] }), here = async roll => (await db.one('SELECT present FROM attendance WHERE session_id = $1 AND roll = $2', [session, roll]))?.present;
    // Not on the class list: told so, added while the session runs, then marked by hand or by scanning again.
    assert.equal((await ok(out.b('/scan', scan(session)))).result, 'not-listed'); assert.deepEqual((await ok(hand(out.roll))).missing, [out.roll]);
    assert.equal((await ok(prof(R, { rolls: [out.roll] }))).added, 1); assert.equal(await here(out.roll), false); assert.equal((await ok(out.b('/scan', scan(session)))).result, 'present'); assert.equal(await here(out.roll), true);
    // No working phone at all: by hand, also after the QR has closed, and also after the session has ended.
    await db.q("UPDATE sessions SET qr_closes_at = now() - interval '1 second' WHERE id = $1", [session]); await ok(hand(a)); assert.equal(await here(a), true);
    await ok(prof(`/sessions/${session}/end`, {})); assert.equal(await here(b), false); await ok(hand(b)); assert.equal(await here(b), true);
    await ok(prof(R + '/remove', { rolls: [out.roll] })); await db.q('DELETE FROM sessions WHERE id = $1', [session]);
  });
  await t.test('a request marks nobody until it is approved, by the professor or an admin', async () => {
    const c = (await ok(prof('/classrooms'))).find(x => x.name === 'Maths'), R = `/classrooms/${c.id}/students`, list = (await ok(prof('/classrooms/' + c.id))).students.map(s => s.roll), [a, b, d] = list.map(r => people.find(p => p.roll === r)).filter(Boolean), out = people.find(p => !list.includes(p.roll));
    assert.equal((await a.b('/my/request', { why: 'camera' })).data.code, 'none', 'only while a class is running');
    const { session } = await ok(prof(`/classrooms/${c.id}/start`, {})), here = async roll => (await db.one('SELECT present, source FROM attendance WHERE session_id = $1 AND roll = $2', [session, roll])), state = async p => (await ok(p.b('/my/request'))).request.state, open = () => ok(prof('/requests?session=' + session));
    // Pressed many times at once, it is one request, and it marks nobody.
    const all = await Promise.all(Array.from({ length: 6 }, () => a.b('/my/request', { why: 'camera' }))); assert.ok(all.every(r => r.status === 200 && r.data.state === 'waiting' && !r.data.scanned)); assert.equal((await open()).length, 1); assert.equal((await here(a.roll)).present, false);
    const id = all[0].data.id; assert.equal((await a.b('/requests/' + id, { approve: true })).status, 403); assert.equal((await other('/requests/' + id, { approve: true })).status, 404); assert.equal((await ok(other('/requests'))).length, 0);
    assert.equal((await ok(prof(`/sessions/${session}/live?from=9e15`))).asks.length, 1); assert.equal((await ok(prof('/overview'))).asks.length, 1); assert.equal((await ok(admin('/admin/overview'))).asks.length, 1);
    await ok(prof('/requests/' + id, { approve: true })); assert.deepEqual(await here(a.roll), { present: true, source: 'professor' }); assert.equal(await state(a), 'present'); assert.equal((await prof('/requests/' + id, { approve: false })).data.code, 'answered', 'a late no can never undo it');
    // Marked by hand on the projector: that answers the request too. Marked absent: refused.
    await ok(b.b('/my/request', { why: 'scan' })); await ok(prof(`/sessions/${session}/marks`, { marks: [{ id: randomUUID(), roll: b.roll, present: true }] })); assert.equal(await state(b), 'present'); assert.equal((await open()).length, 0);
    // Not on the list. The scan proves which class. Someone else's proof is worth nothing, and approving adds them.
    const no = await ok(out.b('/scan', scan(session))); assert.equal(no.result, 'not-listed'); await ok(d.b('/my/request', { why: 'camera', ask: no.ask })); assert.equal((await ok(d.b('/my/request'))).request.scanned, false);
    assert.equal((await out.b('/my/request', { why: 'list' })).data.code, 'none'); const o = await ok(out.b('/my/request', { why: 'list', ask: no.ask })); assert.ok(o.scanned && o.unlisted);
    // The session ends, and an admin decides later.
    await ok(prof(`/sessions/${session}/end`, {})); assert.equal((await open()).length, 2); await ok(admin('/requests/' + o.id, { approve: true })); assert.deepEqual(await here(out.roll), { present: true, source: 'admin' }); assert.ok((await ok(prof('/classrooms/' + c.id))).students.some(s => s.roll === out.roll));
    const last = (await open())[0]; await ok(prof('/requests/' + last.id, { approve: false })); assert.equal(await state(d), 'refused'); assert.equal((await here(d.roll)).present, false);
    // No passkey on this phone: the scan is held, the email code says who it is, and the request goes to that class.
    const again = (await ok(prof(`/classrooms/${c.id}/start`, {}))).session, lone = browser(); assert.equal((await lone('/scan', scan(again))).status, 401); await signIn(lone, mail(d.roll), true); const w = await ok(lone('/my/request', { why: 'passkey' })); assert.ok(w.scanned && w.session === again && w.state === 'waiting'); assert.equal((await ok(lone('/my/now')))[0].asked, true);
    // The projector lists who waits, first come first, also someone who is not on the class list. It answers only for the session it is running.
    const X = { 'x-nt-screen': 'projector' }, pc = browser('Windows NT'), go = (p, body) => pc(p, body, body ? 'POST' : 'GET', X), far = people.filter(p => !list.includes(p.roll) && p !== out)[0], mark = async roll => (await db.one('SELECT present, source FROM attendance WHERE session_id = $1 AND roll = $2', [again, roll])); await ok(go('/projector', { password: 'green mango 43' })); assert.equal((await go('/requests/' + w.id, { approve: true })).status, 404, 'not before it shows the session'); assert.equal((await ok(go(`/classrooms/${c.id}/start`, {}))).session, again);
    const f = await ok(far.b('/my/request', { why: 'list', ask: (await ok(far.b('/scan', scan(again)))).ask })), asks = async () => (await ok(go(`/sessions/${again}/live?from=9e15`))).asks; assert.deepEqual(await asks(), [{ id: w.id, roll: d.roll, name: w.name, why: 'passkey', unlisted: false }, { id: f.id, roll: far.roll, name: f.name, why: 'list', unlisted: true }]);
    await ok(go('/requests/' + f.id, { approve: true })); assert.deepEqual(await mark(far.roll), { present: true, source: 'professor' }); assert.deepEqual((await asks()).map(k => k.id), [w.id]); assert.ok((await ok(prof('/classrooms/' + c.id))).students.some(s => s.roll === far.roll));
    await ok(prof(`/sessions/${again}/end`, {})); assert.notEqual((await go('/requests/' + w.id, { approve: true })).status, 200, 'not once it has ended'); assert.equal((await mark(d.roll)).present, false); await ok(prof('/requests/' + w.id, { approve: true })); assert.equal((await mark(d.roll)).present, true);
    await ok(prof(R + '/remove', { rolls: [out.roll, far.roll] })); await db.q('DELETE FROM sessions WHERE id = ANY($1)', [[session, again]]); await db.q('DELETE FROM admin_log');
  });
  /* The cases of a class that has no list yet, a class that gets students late, and the wrong class on the screen */
  const X = { 'x-nt-screen': 'projector' }, klass = async (name, list = []) => (await ok(prof('/classrooms', { name, students: list.map(p => p.roll) }))).id, info = async c => ok(prof('/classrooms/' + c)), begin = async c => (await ok(prof(`/classrooms/${c}/start`, {}))).session, stop = s => ok(prof(`/sessions/${s}/end`, {})),
    came = async (c, p) => { const s = (await info(c)).students.find(x => x.roll === p.roll); return s ? `${s.present} of ${s.held}` : 'not in the class'; }, all = (l, s) => Promise.all(l.map(p => ok(p.b('/scan', scan(s))))), wipe = async (...l) => { for (const c of l) { await db.q('DELETE FROM sessions WHERE classroom_id = $1', [c]); await db.q('DELETE FROM classrooms WHERE id = $1', [c]); } await db.q('DELETE FROM admin_log'); };
  // Asks for one student who isn't on the list, and has it approved by whoever is given.
  const asking = async (p, s) => { const r = await ok(p.b('/scan', scan(s))); assert.equal(r.result, 'not-listed'); return ok(p.b('/my/request', { why: 'list', ask: r.ask })); };
  await t.test('an empty class fills by scanning its first session, and only if its professor chose that', async () => {
    const [os, plain] = [await klass('Operating Systems'), await klass('Compilers')], first = people.slice(0, 96), fresh = people.slice(96, 100);
    assert.equal((await prof(`/classrooms/${plain}/start`, {})).status, 400, 'any other empty class stays shut'); assert.equal((await prof(`/classrooms/${os}/start`, {})).status, 400);
    assert.equal((await other('/classrooms/' + os, { by_scan: true }, 'PATCH')).status, 404); await ok(prof('/classrooms/' + os, { by_scan: true }, 'PATCH')); assert.equal((await ok(prof('/classrooms'))).find(c => c.id === os).by_scan, true);
    // Day 1. 96 scan at once, twice each: everyone joins once, and is present.
    const one = await begin(os), got = await all([...first, ...first], one), look = await ok(prof('/sessions/' + one)); assert.ok(got.every(r => /present|already/.test(r.result))); assert.ok(first.every(p => got.some(r => r.roll === p.roll && r.joined && r.class === 'Operating Systems' && r.professor === 'Prof One')));
    assert.deepEqual([look.joins, look.joined, look.students.length, look.marks.length], [true, 96, 96, 96]); assert.equal((await info(os)).students.length, 96); assert.ok((await ok(first[0].b('/my/classes'))).some(c => c.name === 'Operating Systems' && c.present === 1));
    await stop(one); assert.equal((await fresh[0].b('/scan', scan(one))).data.result, 'closed'); assert.equal(await came(os, first[5]), '1 of 1');
    // Day 2. Only 4 scan: the other 92 are absent. Someone new is not let in by scanning any more, and an approved request counts day 1 as absent.
    const two = await begin(os); assert.equal((await ok(prof('/sessions/' + two))).joins, false); assert.ok((await all(first.slice(0, 4), two)).every(r => r.result === 'present' && !r.joined));
    for (const p of fresh) await ok(prof('/requests/' + (await asking(p, two)).id, { approve: true })); await stop(two);
    assert.deepEqual([await came(os, first[0]), await came(os, first[4]), await came(os, fresh[0])], ['2 of 2', '1 of 2', '1 of 2']); const day = (await info(os)).sessions[0]; assert.deepEqual([day.present, day.total], [8, 100]);
    await wipe(os, plain);
  });
  await t.test('later on, whoever has a batchmate in a class that fills by scanning joins by scanning, and others ask', async () => {
    const cse = people.slice(0, 80), ece = people.slice(80, 100), ai = people.slice(100, 104), c = await klass('By batch'), batch = (l, b, sp = null) => db.q("UPDATE students SET program = 'B.Tech', branch = $2, specialization = $3, admission_year = 2024 WHERE roll = ANY($1)", [l.map(p => p.roll), b, sp]);
    await batch(cse, 'CSE'); await batch(ece, 'ECE'); await batch(ai, 'CSE', 'AI-ML'); await ok(prof('/classrooms/' + c, { by_scan: true }, 'PATCH')); const list = async () => (await info(c)).students.map(s => s.roll), look = async s => ok(prof('/sessions/' + s)), state = async p => (await ok(p.b('/my/request'))).request?.state;
    // Day 1: 20 come. One without a phone is added by hand meanwhile, and that does not stop anyone else from joining.
    const one = await begin(c); await ok(prof(`/classrooms/${c}/students`, { rolls: [cse[79].roll] })); assert.equal((await info(c)).by_scan, true); assert.ok((await all(cse.slice(0, 20), one)).every(r => r.joined)); await ok(prof(`/sessions/${one}/marks`, { marks: [{ id: randomUUID(), roll: cse[79].roll, present: true }] })); await stop(one);
    // Day 2: 50 new ones of the same batch at once, twice each. No requests, and day 1 counts as absent.
    const two = await begin(c), fifty = cse.slice(20, 70), t0 = Date.now(), got = await all([...fifty, ...fifty], two); t.diagnostic(`50 join by their batch, twice each: ${Date.now() - t0} ms`); assert.ok(got.every(r => /present|already/.test(r.result))); await all(cse.slice(0, 15), two);
    let l = await look(two); assert.deepEqual([l.joins, l.by_scan, l.fresh.length, l.joined, l.students.length, l.marks.length], [false, true, 50, 50, 71, 65]); assert.deepEqual([await came(c, cse[79])], ['1 of 1']); assert.equal((await ok(prof('/requests?session=' + two))).length, 0);
    // Another batch, and a specialization of its own, has to ask. Three ask, two only scan, and one asks because of the camera.
    const asked = []; for (const p of ece.slice(0, 3)) asked.push(await asking(p, two)); for (const p of ece.slice(3, 5)) assert.equal((await ok(p.b('/scan', scan(two)))).result, 'not-listed'); const other1 = await asking(ai[0], two), no = await asking(ece[5], two); await ok(prof('/requests/' + no.id, { approve: false }));
    const live = await ok(prof(`/sessions/${two}/live?from=9e15`)); assert.equal(live.strangers, 7); assert.deepEqual([...new Set(live.asks.map(k => k.batch))].sort(), ['B.Tech CSE AI-ML, 2024', 'B.Tech ECE, 2024']);
    // One approved lets in the rest of that batch who scanned, but nobody whose request was rejected and no other batch.
    assert.equal((await ok(prof('/requests/' + asked[0].id, { approve: true }))).more, 4); assert.deepEqual([await state(ece[0]), await state(ece[1]), await state(ece[5]), await state(ai[0])], ['present', 'present', 'refused', 'waiting']); l = await look(two); assert.equal(l.marks.filter(m => ece.slice(1, 5).some(p => p.roll === m[0]) && m[1] === 1 && m[2] === 's').length, 4); assert.ok(!(await list()).includes(ece[5].roll)); assert.equal((await prof('/requests/' + asked[1].id, { approve: false })).status, 409, 'already in');
    // From now on their batch joins by scanning. The rejected one still has to ask.
    assert.ok((await all([ece[6]], two))[0].joined); assert.equal((await ok(ece[5].b('/scan', scan(two)))).result, 'not-listed'); await stop(two); assert.deepEqual([await came(c, cse[25]), await came(c, ece[1]), await came(c, cse[16])], ['1 of 2', '1 of 2', '1 of 2']);
    // Someone who first comes much later joins too. Someone the professor removed does not, and asks.
    await ok(prof(`/classrooms/${c}/students/remove`, { rolls: [cse[0].roll] })); const three = await begin(c); assert.ok((await all([cse[75]], three))[0].joined); assert.equal(await came(c, cse[75]), '0 of 2'); const back = await asking(cse[0], three); assert.equal(back.state, 'waiting'); assert.equal((await ok(prof('/requests/' + back.id, { approve: true }))).more, 0);
    // Scanned before their batch was in, and asking only after: the scan is enough. Two approvals at the same moment do not block each other.
    const early = await ok(ai[1].b('/scan', scan(three))), x = await asking(ai[2], three), y = await asking(ai[3], three); asks.known(three, (await db.q('SELECT id FROM students WHERE roll = $1', [ai[1].roll])).map(s => s.id)); assert.deepEqual((await Promise.all([x, y].map(k => prof('/requests/' + k.id, { approve: true })))).map(r => r.status).sort(), [200, 409]);
    const late = await ok(ai[1].b('/my/request', { why: 'list', ask: early.ask })); assert.equal(late.state, 'present'); await stop(three); assert.equal(await came(c, ai[1]), '1 of 3');
    // The wrong class: a section of the same batch joins, and switching takes out only them.
    const n = (await list()).length, four = await begin(c); await all(cse.slice(70, 75), four); assert.equal((await list()).length, n + 5); assert.deepEqual(await ok(prof(`/sessions/${four}/switch`, {})), { out: 5 }); assert.equal((await list()).length, n);
    // Taken out like that is not removed by the professor: next time they join by scanning.
    const five = await begin(c); assert.ok((await all([cse[70]], five))[0].joined);
    // An uploaded list decides from then on, also while a session runs.
    await ok(prof(`/classrooms/${c}/students`, { rolls: [cse[71].roll], file: true })); assert.equal((await info(c)).by_scan, false); const shut = await asking(cse[72], five); assert.equal((await ok(prof(`/sessions/${five}/live?from=9e15`))).asks[0].batch, undefined); const also = await asking(cse[73], five); assert.equal((await ok(prof('/requests/' + shut.id, { approve: true }))).more, 0); assert.equal(await state(cse[73]), 'waiting'); assert.equal(also.state, 'waiting'); await stop(five); await wipe(c);
    // A list chosen for an empty class instead of scanning decides as well.
    const d = await klass('List instead'); await ok(prof('/classrooms/' + d, { by_scan: true }, 'PATCH')); await ok(prof(`/classrooms/${d}/students`, { rolls: [cse[0].roll] })); assert.equal((await info(d)).by_scan, false); await wipe(d); await db.q('UPDATE students SET program = NULL, branch = NULL, specialization = NULL, admission_year = NULL');
  });
  await t.test('a student without a phone is enrolled from the classroom screen, on any day, in any class', async () => {
    const list = people.slice(0, 6), [a, b, far] = people.slice(160, 163), c = await klass('No phone', []), e = await klass('With a list', list), pc = browser('Windows NT'), go = (p, body) => pc(p, body, body ? 'POST' : 'GET', X), run = async c => (await ok(go(`/classrooms/${c}/start`, {}))).session, add = (s, roll) => go(`/sessions/${s}/enroll`, { id: randomUUID(), roll });
    await ok(prof('/classrooms/' + c, { by_scan: true }, 'PATCH')); await db.q("DELETE FROM logins WHERE kind = 'projector'"); await ok(go('/projector', { password: 'green mango 43' }));
    // Day 1 of an empty class. The others still join by scanning afterwards.
    const one = await run(c); assert.deepEqual((await ok(go(`/sessions/${one}/find?n=161`))).map(s => s.roll), [a.roll]); assert.deepEqual((await ok(go(`/sessions/${one}/find?n=1`))).map(s => s.roll), ['UI24CS001', 'UI24EC001']); assert.deepEqual((await ok(go(`/sessions/${one}/find?n=ec1`))).map(s => s.roll), ['UI24EC001']); assert.deepEqual(await ok(go(`/sessions/${one}/find?n=%25`)), []);
    await ok(add(one, a.roll)); assert.ok((await all(list, one)).every(r => r.joined)); assert.equal((await info(c)).by_scan, true); assert.equal((await ok(go(`/sessions/${one}/find?n=161`))).length, 0); assert.deepEqual((await ok(go('/sessions/' + one))).marks.find(m => m[0] === a.roll), [a.roll, 1, 'p']);
    // Not by a student, another professor or a made-up number, and not in a session of another class.
    assert.equal((await list[0].b(`/sessions/${one}/enroll`, { id: randomUUID(), roll: b.roll })).status, 403); assert.equal((await list[0].b(`/sessions/${one}/find?n=162`)).status, 403); assert.equal((await other(`/sessions/${one}/enroll`, { id: randomUUID(), roll: b.roll })).status, 404); assert.equal((await add(one, 'UI24CS999')).status, 404); await ok(go(`/sessions/${one}/end`, {})); assert.notEqual((await add(one, b.roll)).status, 200); assert.equal(await came(c, a), '1 of 1');
    // A later day, and a class with a list: the days before count as absent. The same press twice adds once.
    await ok(go('/projector', { password: 'green mango 43' })); const s0 = await ok(prof(`/classrooms/${e}/start`, {})); await all(list, s0.session); await stop(s0.session); const two = await run(e); assert.ok((await Promise.all([add(two, far.roll), add(two, far.roll)])).every(r => r.status === 200)); assert.equal((await info(e)).students.length, 7); await ok(go(`/sessions/${two}/end`, {})); assert.equal(await came(e, far), '1 of 2');
    await wipe(c, e); await db.q("DELETE FROM logins WHERE kind = 'projector'");
  });
  await t.test('removing a student settles what they still wait for, and the class leaves their phone', async () => {
    const [a, b] = people.slice(168, 170), c = await klass('Removed', [a, b]), s = await begin(c), on = async p => (await ok(p.b('/my/classes'))).find(x => x.id === c), mine = async p => (await ok(p.b('/my/request'))).request;
    for (const p of [a, b]) await ok(p.b('/my/request', { why: 'camera' })); await stop(s); assert.equal((await on(a)).waiting, 1);
    await ok(prof(`/classrooms/${c}/students/remove`, { rolls: [a.roll] })); assert.equal(await on(a), undefined); assert.equal((await mine(a)).state, 'refused'); assert.equal((await mine(b)).state, 'waiting');
    assert.deepEqual((await ok(prof('/requests?session=' + s))).map(k => k.roll), [b.roll]); assert.equal((await on(b)).waiting, 1); await wipe(c);
  });
  await t.test('a student asks to leave a class, and its professor decides', async () => {
    const [a, b, d, out] = people.slice(164, 168), c = await klass('Wrong room', [a, b, d]), s = await begin(c), my = async p => { const x = (await ok(p.b('/my/classes'))).find(x => x.id === c); return x && [x.held, x.listed, x.leave]; }, ask = (p, body = {}) => p.b(`/my/classes/${c}/leave`, body), answer = (w, l, leave) => w(`/classrooms/${c}/leaving`, { rolls: l.map(p => p.roll), leave });
    await all([a, b, d], s); await stop(s); assert.deepEqual(await my(a), [1, true, null]);
    // Only those in the class can ask, asking twice is one request, and it can be taken back.
    assert.equal((await ask(out)).status, 409); assert.equal((await prof(`/my/classes/${c}/leave`, {})).status, 403); await ok(ask(a)); await ok(ask(a)); await ok(ask(b)); await ok(ask(d)); await ok(ask(d, { cancel: true })); assert.deepEqual(await my(a), [1, true, 'asked']); assert.deepEqual(await my(d), [1, true, null]);
    assert.deepEqual((await info(c)).leaving, [a.roll, b.roll]); assert.deepEqual((await ok(prof('/overview'))).leaving.filter(x => x.room === c), [{ room: c, class: 'Wrong room', n: 2 }]);
    // Nobody else answers, and only those who asked can go this way.
    assert.equal((await answer(other, [a], true)).status, 404); assert.equal((await answer(a.b, [a], true)).status, 403); assert.equal((await answer(prof, [d], true)).status, 409);
    assert.equal((await ok(answer(prof, [a, d], true))).done, 1); await ok(answer(prof, [b], false)); assert.deepEqual((await info(c)).students.map(x => x.roll), [b.roll, d.roll]); assert.equal((await answer(prof, [a], true)).status, 409);
    // Gone from the student's own list, and what was taken stays with the professor. Someone who was kept can't ask again.
    assert.equal(await my(a), undefined); assert.match(await ok(prof(`/classrooms/${c}/csv`)), new RegExp(a.roll)); assert.deepEqual(await my(b), [1, true, 'kept']); assert.equal((await ask(b)).status, 409); assert.deepEqual((await info(c)).leaving, []);
    await ok(prof(`/classrooms/${c}/students`, { rolls: [a.roll] })); assert.deepEqual(await my(a), [1, true, null]); await wipe(c);
  });
  await t.test('someone who joins late has the sessions held before as absent, unless the professor says no', async () => {
    const list = people.slice(0, 9), [extra, late, moved, twice, sheet] = people.slice(10, 15), c = await klass('Networks', list), R = `/classrooms/${c}/students`, days = [];
    // A list of 90 with 5 more in the room: approved on day 1, there is nothing they missed.
    days.push(await begin(c)); await all(list, days[0]); await ok(prof('/requests/' + (await asking(extra, days[0])).id, { approve: true })); await stop(days[0]); assert.equal(await came(c, extra), '1 of 1');
    for (let i = 1; i < 5; i++) { days.push(await begin(c)); await all(list.slice(0, 3), days[i]); await stop(days[i]); } await ok(prof(`/sessions/${days[4]}/counts`, { counts: false })); // an archived one was missed by nobody
    assert.equal((await ok(prof(R, { rolls: [late.roll] }))).added, 1); assert.equal(await came(c, late), '0 of 4'); assert.equal((await ok(prof(R, { rolls: [moved.roll], missed: false }))).added, 1); assert.equal(await came(c, moved), '0 of 0');
    // The professor can still say they were there. Leaving the class takes back only what joining had added.
    await ok(prof(`/sessions/${days[1]}/marks`, { marks: [{ id: randomUUID(), roll: late.roll, present: true }] })); assert.equal(await came(c, late), '1 of 4'); const rows = async p => (await db.one('SELECT count(*)::int AS n FROM attendance a JOIN sessions s ON s.id = a.session_id WHERE s.classroom_id = $1 AND a.roll = $2', [c, p.roll])).n;
    await ok(prof(R + '/' + late.roll, undefined, 'DELETE')); assert.equal(await rows(late), 1); assert.equal(await rows(list[0]), 5); await ok(prof(R, { rolls: [late.roll] })); assert.equal(await came(c, late), '1 of 4', 'and coming back finds it again');
    await ok(prof(R, { rolls: [twice.roll] })); await ok(prof(R + '/remove', { rolls: [twice.roll] })); assert.equal(await rows(twice), 0);
    // A new upload works the same way, for those it adds and those it leaves out.
    const next = [...list.slice(1), extra, late, sheet].map(p => p.roll); assert.deepEqual(await ok(prof(R, { students: next }, 'PUT')), { added: 1, removed: 2 }); assert.equal(await came(c, sheet), '0 of 4'); assert.equal(await rows(list[0]), 5); assert.equal(await came(c, list[1]), '4 of 4');
    // One that is waiting in an older session joins there, and missed the others.
    const w = await begin(c), k = await asking(moved, w); await stop(w); await ok(admin('/requests/' + k.id, { approve: true })); assert.equal(await came(c, moved), '1 of 5'); assert.equal(await came(c, sheet), '0 of 5'); await wipe(c);
  });
  await t.test('a session that waits for an answer is not shown as if it never happened', async () => {
    const [a, b] = people.slice(150, 152), c = await klass('Waiting', [a]), mine = async p => { const x = (await ok(p.b('/my/classes'))).find(x => x.id === c); return [x.held, x.present, x.waiting]; }, days = async p => (await ok(p.b('/my/classes/' + c))).map(s => [!!s.asked_at, s.present]),
      home = async () => { const x = (await ok(prof('/overview'))).classes.find(x => x.id === c); return [x.sessions, x.ended]; }, ask = async p => (await ok(p.b('/my/request', { why: 'scan' }))).id, answer = (k, approve) => ok(prof('/requests/' + k, { approve }));
    assert.deepEqual([await mine(a), await home()], [[0, 0, 0], [0, 0]]);
    // The only student asks in two sessions. The first is still running when they look.
    const s1 = await begin(c), one = await ask(a); assert.deepEqual([await mine(a), await days(a), await home()], [[0, 0, 1], [[true, false]], [0, 0]]); await stop(s1); const s2 = await begin(c), two = await ask(a); await stop(s2);
    assert.deepEqual([await mine(a), await days(a), await home()], [[0, 0, 2], [[true, false], [true, false]], [0, 2]]); assert.deepEqual((await info(c)).sessions.map(s => [s.counted, s.asks]), [[false, 1], [false, 1]]);
    assert.deepEqual((await ok(prof(`/classrooms/${c}/students/${a.roll}`))).sessions.map(s => [s.id, s.counted, !!s.asked_at]), [[s2, false, true], [s1, false, true]]);
    const seen = await ok(admin('/admin/people/students/' + a.roll)); assert.deepEqual([seen.sessions.filter(s => s.asked_at).length, seen.classes.find(x => x.id === c).waiting], [2, 2]); assert.deepEqual((await ok(admin('/admin/lectures'))).filter(s => s.classroom === c).map(s => s.asks), [1, 1]);
    // One approved, one rejected. Nobody was present in the rejected one, so it counts for nobody.
    await answer(one, true); assert.deepEqual([await mine(a), await home()], [[1, 1, 1], [1, 2]]); await answer(two, false); assert.deepEqual([await mine(a), await days(a)], [[1, 1, 0], [[false, true]]]);
    // Others were present, so the session counts, but on their own page not for whoever still waits. The professor's list says absent until it is answered.
    await ok(prof(`/classrooms/${c}/students`, { rolls: [b.roll] })); const s3 = await begin(c); await all([a], s3); const three = await ask(b); await stop(s3);
    assert.deepEqual([await mine(b), await days(b), await came(c, b)], [[1, 0, 1], [[true, false], [false, false]], '0 of 2']); await answer(three, false); assert.deepEqual([await mine(b), await came(c, b)], [[2, 0, 0], '0 of 2']);
    // Archived, nobody waits for it any more.
    const s4 = await begin(c); await all([a], s4); await ask(b); await stop(s4); assert.deepEqual(await mine(b), [2, 0, 1]); await ok(prof(`/sessions/${s4}/counts`, { counts: false })); assert.deepEqual([await mine(b), await home()], [[2, 0, 0], [2, 3]]);
    await wipe(c);
  });
  await t.test('the wrong class on the screen is switched without a new login, and nobody stays in it', async () => {
    const list = people.slice(0, 5), room = people.slice(20, 30), right = await klass('Right class', room), wrong = await klass('Wrong class', list), empty = await klass('Empty class'), pc = browser('Windows NT'), go = (p, body) => pc(p, body, body ? 'POST' : 'GET', X), run = async c => (await ok(go(`/classrooms/${c}/start`, {}))).session; await ok(prof('/classrooms/' + empty, { by_scan: true }, 'PATCH'));
    await db.q("DELETE FROM logins WHERE kind = 'projector'"); await ok(go('/projector', { password: 'green mango 43' }));
    // Ten who aren't on the list scan, and six of them ask. The screen hears of it at once.
    const one = await run(wrong), asks = await Promise.all(room.slice(0, 6).map(p => asking(p, one))); await all(room, one); const live = await ok(go(`/sessions/${one}/live?from=9e15`)); assert.deepEqual([live.strangers, live.asks.length, live.marks.length], [10, 6, 0]);
    assert.equal((await other(`/sessions/${one}/switch`, {})).status, 404); assert.equal((await room[0].b(`/sessions/${one}/switch`, {})).status, 403); assert.deepEqual(await ok(go(`/sessions/${one}/switch`, {})), { out: 0 });
    // The same screen goes on. The students are told to scan again, and nobody can be added to the wrong class any more.
    const two = await run(right); assert.ok((await all(room, two)).every(r => r.result === 'present')); assert.equal((await room[0].b('/scan', scan(one))).data.result, 'closed'); assert.equal((await ok(room[0].b('/my/request'))).request.state, 'gone'); assert.equal((await go(`/sessions/${one}`)).status, 404);
    assert.equal((await prof('/requests/' + asks[0].id, { approve: true })).status, 409); assert.equal((await ok(prof('/overview'))).asks.length, 0); const gone = await info(wrong); assert.deepEqual([gone.students.length, gone.sessions.length, gone.sessions[0].archived, gone.sessions[0].counted], [5, 1, true, false]);
    assert.ok(!(await ok(prof('/overview'))).sessions.some(x => x.id === one), 'Home leaves it out'); assert.equal((await ok(prof('/classrooms'))).find(x => x.id === wrong).last, null, 'and so does the class list on the screen'); await ok(go(`/sessions/${two}/end`, {})); assert.equal((await go(`/sessions/${two}/switch`, {})).status, 404);
    // The empty class: all ten joined it. Switching takes all of them out again, also one whose scan arrives at that very moment.
    await ok(go('/projector', { password: 'green mango 43' })); const three = await run(empty); assert.ok((await all(room.slice(0, 9), three)).every(r => r.joined)); const [last, sw] = await Promise.all([room[9].b('/scan', scan(three)), go(`/sessions/${three}/switch`, {})]); assert.equal(sw.status, 200); assert.ok([200, 401].includes(last.status) && /present|closed/.test(last.data.result)); assert.ok([9, 10].includes(sw.data.out));
    const after = await info(empty); assert.deepEqual([after.students.length, after.by_scan, after.sessions[0].archived], [0, true, true]); assert.ok(!(await ok(room[0].b('/my/classes'))).some(c => c.name === 'Empty class')); assert.equal((await ok(room[0].b('/scan', scan(three)))).result, 'closed');
    // It is still a class that fills by scanning. Opened with nobody there, it leaves nothing behind.
    const four = await run(empty); assert.equal((await ok(go('/sessions/' + four))).joins, true); await ok(go(`/sessions/${four}/switch`, {})); assert.equal((await info(empty)).sessions.length, 1);
    // Asking only after the class was switched is answered the same way as having asked before.
    const five = await run(wrong), late = await ok(room[0].b('/scan', scan(five))); assert.equal(late.result, 'not-listed'); await ok(go(`/sessions/${five}/switch`, {})); assert.equal((await ok(room[0].b('/my/request', { why: 'list', ask: late.ask }))).state, 'gone'); await wipe(right, wrong, empty); await db.q("DELETE FROM logins WHERE kind = 'projector'");
  });
  await t.test('archiving a session can take along whoever joined in it, and restoring brings them back', async () => {
    const [early, group] = [people[40], people.slice(41, 53)], c = await klass('Found out later'), s0 = { counts: false, out: true }; await ok(prof('/classrooms/' + c, { by_scan: true }, 'PATCH')); const s = await begin(c); await all(group, s); assert.equal((await prof(`/sessions/${s}/counts`, s0)).status, 409, 'not while it runs'); await stop(s); assert.equal((await ok(prof('/sessions/' + s))).alone, true);
    assert.deepEqual(await ok(prof(`/sessions/${s}/counts`, { counts: false })), { ok: true, out: 0 }); assert.equal((await info(c)).students.length, 12, 'without asking for it, they stay'); await ok(prof(`/sessions/${s}/counts`, { counts: true }));
    assert.equal((await ok(prof(`/sessions/${s}/counts`, s0))).out, 12); const x = await ok(prof('/sessions/' + s)); assert.deepEqual([x.counts, x.took_out, x.joined, x.marks.length], [false, 12, 0, 12]); assert.equal((await info(c)).students.length, 0);
    // Meanwhile the real class met, with one of them in it.
    const t2 = await begin(c); await all([early, group[0]], t2); await stop(t2); assert.deepEqual((await ok(prof('/overview'))).sessions.filter(x => x.classroom === c).map(x => [x.id, x.nth]), [[t2, 2]], 'only the one that counts, still as Session 2'); assert.equal((await ok(prof('/sessions/' + s))).alone, false); assert.equal((await ok(prof(`/sessions/${s}/counts`, { counts: true }))).back, 11); assert.deepEqual([(await info(c)).students.length, await came(c, group[1]), await came(c, group[0]), await came(c, early)], [13, '1 of 2', '2 of 2', '1 of 1']);
    assert.deepEqual([...new Set((await ok(prof(`/sessions/${s}/history`))).filter(h => !h.roll).map(h => h.counts))], [true, false]); assert.equal((await ok(admin(`/sessions/${s}/counts`, { ...s0, reason: 'Wrong class' }))).out, 11, 'whoever joined again on another day stays'); assert.equal((await info(c)).students.length, 2); assert.match((await db.one("SELECT detail FROM admin_log WHERE what = 'Removed from class' ORDER BY id DESC LIMIT 1")).detail, /^11 who joined on /); await wipe(c);
  });
  await t.test('scanning is open for 10 minutes, and adding 5 many times at once adds it once', async () => {
    const c = (await ok(prof('/classrooms'))).find(x => x.name === 'Maths'), { session } = await ok(prof(`/classrooms/${c.id}/start`, {}));
    const left = async () => (await db.one('SELECT extract(epoch FROM qr_closes_at - now())::float AS s FROM sessions WHERE id = $1', [session])).s, set = s => db.q("UPDATE sessions SET qr_closes_at = now() + $2 * interval '1 second' WHERE id = $1", [session, s]);
    const near = async s => { const x = await left(); assert.ok(x <= s + 1 && x > s - 10, `${x} is not about ${s}`); }, press = async n => (await Promise.all(Array.from({ length: n }, () => prof(`/sessions/${session}/extend`, {})))).map(r => r.status).sort();
    await near(600); assert.deepEqual(await press(5), Array(5).fill(409)); await near(600);
    await set(200); assert.deepEqual(await press(1), [409]);
    for (const [from, to] of [[170, 470], [-60, 300]]) { await set(from); assert.deepEqual(await press(20), [200, ...Array(19).fill(409)]); await near(to); }
    await ok(prof(`/sessions/${session}/end`, {})); await set(-60); assert.deepEqual(await press(3), [409, 409, 409]);
  });
  await t.test('marking everyone needs the projector password, and leaves those already marked as they are', async () => {
    const X = { 'x-nt-screen': 'projector' }, pc = browser('Windows NT'), go = (p, body) => pc(p, body, 'POST', X); await ok(go('/projector', { password: 'green mango 43' }));
    const c = (await ok(prof('/classrooms'))).find(x => x.name === 'Maths'), { session } = await ok(go(`/classrooms/${c.id}/start`, {})), all = p => go(`/sessions/${session}/everyone`, p), rows = async () => (await ok(prof('/sessions/' + session))).marks;
    const [gone, here] = (await ok(prof('/sessions/' + session))).students.map(s => s.roll); await ok(go(`/sessions/${session}/marks`, { marks: [{ id: crypto.randomUUID(), roll: gone, present: false }, { id: crypto.randomUUID(), roll: here, present: true }] }));
    for (const p of [{}, { password: '' }, { password: 'green mango' }, { password: { a: 1 } }]) assert.equal((await all(p)).status, 400); assert.equal((await rows()).length, 2);
    assert.equal((await other(`/sessions/${session}/everyone`, { password: 'green mango 43' })).status, 404); assert.equal((await people[60].b(`/sessions/${session}/everyone`, { password: 'green mango 43' })).status, 403);
    const r = await ok(all({ password: 'Green mango 43' })), n = r.marks.length; assert.equal(r.all.length, n - 2); assert.deepEqual(r.marks.filter(m => !m[1]).map(m => m[0]), [gone]); assert.equal((await ok(all({ password: 'green mango 43' }))).all.length, 0);
    await ok(go(`/sessions/${session}/marks`, { marks: r.all.map(a => ({ id: crypto.randomUUID(), roll: a.roll, present: false, undoes: a.id })) })); assert.equal((await rows()).length, 2);
    for (let i = 0; i < 8; i++) await all({ password: 'guess ' + i }); assert.equal((await all({ password: 'green mango 43' })).status, 429);
    await ok(go(`/sessions/${session}/end`, {})); assert.ok([404, 409].includes((await all({ password: 'green mango 43' })).status));
  });
  await t.test('a professor can use an email code on a classroom PC, and it opens nothing else', async () => {
    const X = { 'x-nt-screen': 'projector' }, pc = browser('Windows NT'), go = (p, body) => pc(p, body, 'POST', X), left = async () => (await ok(pc('/me', undefined, 'GET', X))).user.left / 60e3;
    for (const email of ['admin@iiitsurat.ac.in', mail(rolls[0])]) assert.equal((await go('/code', { email })).status, 403);
    // Someone else on campus has used up the wrong passwords for new PCs. The email way still works.
    const prank = browser('Windows NT'); for (let i = 0; i < 40; i++) await prank('/projector', { password: 'wrong guess ' + i }); assert.equal((await go('/projector', { password: 'green mango 43' })).status, 429);
    const { request } = await ok(go('/code', { email: 'one@iiitsurat.ac.in' })); assert.equal((await ok(go('/code/verify', { request, code: codes.get('one@iiitsurat.ac.in') }))).next, 'projector');
    assert.equal((await pc('/classrooms')).status, 401); assert.equal((await pc('/classrooms/' + room.id, undefined, 'GET', X)).status, 403); assert.ok(await left() <= 6);
    // Using the screen keeps it open. Six unused minutes end it, even if the page was closed.
    const age = m => db.q("UPDATE logins SET expires_at = expires_at - $1 * interval '1 minute' WHERE kind = 'projector' AND session_id IS NULL", [m]);
    await age(4); assert.ok(await left() <= 2); await ok(go('/stay', {})); assert.ok(await left() > 5); assert.equal((await prof('/stay', {})).status, 403);
    await age(7); assert.equal((await pc('/me', undefined, 'GET', X)).data.user, null); assert.equal((await go('/stay', {})).status, 401); await ok(go('/projector', { password: 'green mango 43' }));
    const begin = async () => (await ok(go(`/classrooms/${room.id}/start`, {}))).session, one = await begin(); assert.ok(await left() > 240);
    await ok(pc('/sessions/' + one, undefined, 'DELETE', X)); assert.ok(await left() <= 2, 'after discarding'); const two = await begin(); await ok(go(`/sessions/${two}/end`, {})); assert.ok(await left() <= 2, 'after ending');
    await ok(go('/projector', { password: 'green mango 43' })); // this PC is known now, so strangers' guesses no longer matter
    // Nobody ended it: the PC is signed out together with the lecture.
    const three = await begin(); const old = m => db.q("UPDATE sessions SET started_at = now() - $2 * interval '1 minute', qr_closes_at = now() - ($2 - 10) * interval '1 minute' WHERE id = $1", [three, m]); await old(60); await require('../server').tidy(); assert.ok((await ok(pc('/me', undefined, 'GET', X))).user, 'marking by hand can go on for an hour'); await old(75); await require('../server').tidy(); assert.equal((await ok(pc('/me', undefined, 'GET', X))).user, null);
  });
  await t.test('a professor who is not on the list registers by logging in, and starts a first class on the classroom PC', async () => {
    // An address of its own, because the test of guessed emails used up the shared one.
    process.env.PROXIES = '1'; const far = await new Promise(r => { const s = build().listen(0, '127.0.0.1', () => r(s)); }); process.env.PROXIES = '0';
    const X = { 'x-nt-screen': 'projector', 'x-forwarded-for': '5.5.5.5' }, pc = browser('Windows NT', `http://127.0.0.1:${far.address().port}/api`), go = (p, body) => pc(p, body, 'POST', X), email = 'new.teacher@gmail.com', count = async () => (await db.one('SELECT count(*)::int AS n FROM professors')).n, before = await count();
    // Any address, except a student's, whose college email is a roll number. Nobody who is turned off comes back this way.
    for (const e of ['ui23cs01@iiitsurat.ac.in', 'ui23.cs.01@iiitsurat.ac.in', 'bad"mark@gmail.com', 'nobody@gmail']) assert.equal((await go('/code', { email: e, name: 'Dr. Some One' })).data.code, 'unknown', e);
    // Never on a phone, whatever name is sent: that is a student who typed their own email.
    const cell = browser(UA, `http://127.0.0.1:${far.address().port}/api`);
    for (const e of ['someone@gmail.com', 'teacher69@iiitsurat.ac.in']) { assert.equal((await go('/code', { email: e })).data.code, 'new', e); assert.equal((await cell('/code', { email: e, name: 'Dr. Some One' }, 'POST', { 'x-forwarded-for': '5.5.5.6' })).data.code, 'unknown', e); }
    await db.q(`INSERT INTO professors (name, email, active) VALUES ('Gone','gone@iiitsurat.ac.in',FALSE)`); assert.equal((await go('/code', { email: 'gone@iiitsurat.ac.in', name: 'Dr. Gone Away' })).data.code, 'unknown'); await db.q(`DELETE FROM professors WHERE email = 'gone@iiitsurat.ac.in'`);
    // The name comes first, and nobody is registered before the code from that mailbox.
    codes.delete(email); assert.equal((await go('/code', { email })).data.code, 'new'); assert.equal((await go('/code', { email, name: '12' })).status, 400); assert.equal(codes.has(email), false);
    const { request } = await ok(go('/code', { email, name: 'Dr. New Teacher' })); assert.equal(await count(), before); assert.equal((await go('/code/verify', { request, code: codes.get(email) === '0000' ? '1111' : '0000', name: 'Dr. New Teacher' })).status, 400); assert.equal(await count(), before);
    for (let i = 0; i < 2; i++) assert.equal((await ok(go('/code/verify', { request, code: codes.get(email), name: 'Dr.  New Teacher' }))).next, 'projector'); assert.equal(await count(), before + 1);
    // One welcome email, however often they log in. A professor on the list gets it at their first login too.
    const got = to => codes.welcomes.filter(m => m.to === to); assert.deepEqual(got(email).map(m => m.subject), ['Welcome to NTProxy']); assert.match(got(email)[0].html, /Dr\. New Teacher/); assert.equal(got('one@iiitsurat.ac.in').length, 1); assert.equal(got('admin@iiitsurat.ac.in').length, 0);
    // The class is made by its name alone, whatever else is sent, and whoever scans is in.
    assert.equal((await go('/classrooms', { name: ' ' })).status, 400); const c = await ok(go('/classrooms', { name: 'Physics', students: [{ roll: rolls[3] }] })); assert.deepEqual((await ok(pc('/classrooms', undefined, 'GET', X))).map(x => [x.name, x.students, x.by_scan]), [['Physics', 0, true]]);
    const { session } = await ok(go(`/classrooms/${c.id}/start`, {})), s = people[170]; assert.equal((await ok(s.b('/scan', scan(session)))).result, 'present'); await ok(go(`/sessions/${session}/end`, {}));
    // A class that lost its students, with scanning off, still opens on the projector once they agree that whoever scans joins.
    await db.q('DELETE FROM roster WHERE classroom_id = $1', [c.id]); await db.q('UPDATE classrooms SET by_scan = FALSE WHERE id = $1', [c.id]); assert.equal((await go(`/classrooms/${c.id}/start`, {})).status, 400);
    const again = (await ok(go(`/classrooms/${c.id}/start`, { scan: true }))).session; assert.equal((await ok(s.b('/scan', scan(again)))).result, 'present'); await ok(go(`/sessions/${again}/end`, {}));
    // On their own page everything is there, but another person's passkey waits until an admin has confirmed them.
    const own = browser('Windows NT'); await signIn(own, email); assert.equal((await ok(own('/me'))).user.name, 'Dr. New Teacher'); const lose = () => own(`/classrooms/${c.id}/students/${s.roll}/reset-passkey`, {}); assert.equal((await lose()).data.code, 'new');
    // Nor do they see or add any student who did not come to them. The projector finds nobody by number.
    const hidden = () => Promise.all([own('/college-list'), own('/class-list/check', { csv: 'Roll\n' + rolls[5] }), own(`/classrooms/${c.id}/students`, { rolls: [rolls[5]] }), own(`/classrooms/${c.id}/students`, { students: [{ roll: rolls[5] }] }, 'PUT'), own('/classrooms', { name: 'Peek', students: [{ roll: rolls[5] }] })]);
    for (const r of await hidden()) assert.deepEqual([r.status, r.data.code], [403, 'new']); assert.equal((await ok(own('/classrooms/' + c.id))).students.length, 1);
    let two = (await ok(own(`/classrooms/${c.id}/start`, {}))).session; const seek = () => own(`/sessions/${two}/find?n=6`), bring = () => own(`/sessions/${two}/enroll`, { id: randomUUID(), roll: rolls[5] });
    assert.deepEqual(await ok(seek()), []); assert.equal((await bring()).data.code, 'new');
    const me = (await ok(admin('/admin/people/professors'))).find(p => p.email === email); assert.equal(me.self_added, true); assert.equal((await ok(admin('/admin/overview'))).professors_new, 1); assert.equal((await own(`/admin/people/professors/${me.id}/confirm`, {})).status, 403);
    // Rejected while a session runs: they are out, students no longer see the class, and it counts nowhere. Let back in, all of it returns.
    const seen = async () => (await ok(s.b('/my/classes'))).filter(x => x.name === 'Physics').map(x => [x.held, x.present]), running = (await ok(go(`/classrooms/${c.id}/start`, {}))).session, before2 = await seen(), said = (await ok(admin('/admin/overview'))).newcomers; assert.equal(before2.length, 1); assert.deepEqual(said.map(p => [p.email, p.college, p.live]), [[email, false, true]]);
    assert.equal((await own('/admin/professors/reject', { ids: [me.id] })).status, 403); assert.deepEqual(await ok(admin('/admin/professors/reject', { ids: [me.id] })), { done: 1 }); assert.deepEqual(await ok(admin('/admin/professors/reject', { ids: [me.id] })), { done: 0 });
    assert.deepEqual(await seen(), []); assert.ok((await db.one('SELECT ended_at FROM sessions WHERE id = $1', [running])).ended_at); assert.equal((await own('/classrooms')).status, 401); assert.equal((await pc('/classrooms', undefined, 'GET', X)).status, 401); assert.equal((await go('/code', { email, name: 'Dr. New Teacher' })).data.code, 'unknown');
    assert.deepEqual((await ok(admin('/admin/people/students/' + s.roll).catch(() => null) || {})).classes?.filter(x => x.name === 'Physics' && x.held) || [], []);
    await ok(admin(`/admin/people/professors/${me.id}/active`, { active: true })); assert.deepEqual(await seen(), before2); await signIn(own, email); assert.equal((await ok(own('/classrooms'))).length, 1); two = (await ok(own(`/classrooms/${c.id}/start`, {}))).session; assert.equal((await lose()).data.code, 'new');
    // An admin decides who can still register. Those on the list log in as before.
    assert.equal((await own('/admin/registering', { who: 'none' }, 'PUT')).status, 403); assert.equal((await admin('/admin/registering', { who: 'all' }, 'PUT')).status, 400); assert.equal((await ok(admin('/admin/registering'))).who, 'any');
    for (const [who, gmail, own2] of [['college', 'unknown', 'new'], ['none', 'unknown', 'unknown'], ['any', 'new', 'new']]) { await ok(admin('/admin/registering', { who }, 'PUT')); assert.deepEqual([(await go('/code', { email: 'someone@gmail.com' })).data.code, (await go('/code', { email: 'teacher69@iiitsurat.ac.in' })).data.code], [gmail, own2], who); }
    // Someone with a college email needs no confirmation, and cannot be deleted.
    const staff = 'real.teacher@iiitsurat.ac.in', { request: r2 } = await ok(go('/code', { email: staff, name: 'Dr. Real Teacher' })); await ok(go('/code/verify', { request: r2, code: codes.get(staff), name: 'Dr. Real Teacher' }));
    const they = (await ok(admin('/admin/people/professors'))).find(p => p.email === staff), theirs = browser('Windows NT'); assert.equal(they.self_added, false); assert.deepEqual((await ok(admin('/admin/overview'))).newcomers.map(p => p.email), [email]); await signIn(theirs, staff); assert.ok((await ok(theirs('/college-list'))).length > 100);
    const erase = (who, i) => who('/admin/people/professors/' + i, undefined, 'DELETE'); assert.equal((await erase(admin, they.id)).status, 400); assert.equal((await erase(own, me.id)).status, 403);
    await ok(admin(`/admin/people/professors/${me.id}/confirm`, {})); assert.deepEqual(await ok(admin('/admin/professors/reject', { ids: [me.id] })), { done: 0 }, 'a confirmed professor is never rejected'); assert.equal((await ok(admin('/admin/overview'))).professors_new, 0); assert.notEqual((await lose()).data.code, 'new'); assert.ok((await ok(seek())).length); await ok(bring()); assert.equal((await ok(own('/college-list'))).length > 100, true); await ok(own(`/sessions/${two}/end`, {}));
    // Deleted for good, confirmed or not: nothing they made and no word of them is left, and everyone else's records are as before. Their email can register again.
    await ok(admin(`/sessions/${two}/marks`, { marks: [{ id: randomUUID(), roll: rolls[5], present: true }], reason: 'They were there' })); await ok(own(`/classrooms/${c.id}/start`, {})); await ok(own('/report', { typed: true, text: 'Physics is slow', page: '/professor' }));
    const has = async () => JSON.stringify(await Promise.all(['/admin/history', '/admin/lectures', '/admin/classrooms', '/admin/people/professors', '/admin/overview', '/admin/reports', '/admin/stats'].map(p => admin(p).then(x => x.data)))), word = /Physics|Dr\. New Teacher|new\.teacher/; assert.match(await has(), word);
    const others = () => db.one(`SELECT (SELECT count(*)::int FROM classrooms WHERE professor_id <> $1) AS a, (SELECT count(*)::int FROM sessions s JOIN classrooms c ON c.id = s.classroom_id WHERE c.professor_id <> $1) AS b, (SELECT count(*)::int FROM attendance_log l JOIN sessions s ON s.id = l.session_id JOIN classrooms c ON c.id = s.classroom_id WHERE c.professor_id <> $1) AS c, (SELECT count(*)::int FROM students) AS d, (SELECT count(*)::int FROM professors WHERE id <> $1) AS e`, [me.id]), kept = await others();
    await ok(erase(admin, me.id)); assert.doesNotMatch(await has(), word); assert.deepEqual(await others(), kept); assert.doesNotMatch(JSON.stringify(await ok(admin('/admin/people/students/' + (await db.one('SELECT id FROM students WHERE roll = $1', [s.roll])).id))), word); assert.equal((await own('/classrooms')).status, 401); assert.equal((await erase(admin, me.id)).status, 404); assert.equal((await go('/code', { email })).data.code, 'new');
    assert.deepEqual(await db.one(`SELECT (SELECT count(*)::int FROM reset_requests WHERE professor_id = $1) AS a, (SELECT count(*)::int FROM logins WHERE role = 'professor' AND user_id = $1) AS b, (SELECT count(*)::int FROM reports WHERE role = 'professor' AND user_id = $1) AS c`, [me.id]), { a: 0, b: 0, c: 0 }); far.closeAllConnections(); far.close();
  });
  await t.test('someone with a passkey gets no email, unless that phone is gone', async () => {
    const b = browser(), email = mail(rolls[30]); codes.delete(email);
    assert.deepEqual(await ok(b('/code', { email })), { next: 'passkey', email }); assert.equal(codes.has(email), false);
    assert.equal((await signIn(b, email, true)).next, 'passkey'); assert.equal((await ok(b('/me'))).user.next, 'passkey');
    const first = browser(); assert.equal((await signIn(first, 'ui24ec001@iiitsurat.ac.in')).next, 'register'); assert.equal((await ok(first('/me'))).user.next, 'register');
  });
  await t.test("an admin sees one student's whole record and can reset their passkey", async () => {
    const { id } = await db.one('SELECT id FROM students WHERE roll = $1', [rolls[61]]), at = '/admin/people/students/' + id, s = await ok(admin(at)), dsa = s.classes.find(c => c.name === 'DSA');
    assert.deepEqual([s.roll, s.ready, s.active, s.classes.length], [rolls[61], true, true, 2]); assert.equal(s.sessions.length, s.classes.reduce((n, c) => n + c.held, 0)); assert.equal(s.sessions.filter(x => x.class === 'DSA' && x.present).length, dsa.present);
    for (const b of [prof, people[61].b]) { assert.equal((await b(at)).status, 403); assert.equal((await b(at + '/reset-passkey', {})).status, 403); } assert.equal((await admin('/admin/people/students/999999')).status, 404);
    await ok(admin(at + '/reset-passkey', {})); assert.equal((await ok(people[61].b('/me'))).user, null); assert.equal((await admin(at + '/reset-passkey', {})).status, 404); assert.equal((await ok(admin(at))).ready, false);
    const log = (await ok(admin('/admin/history'))).find(r => r.type === 'passkeys' && r.link === 'students=' + id); assert.deepEqual([log.what, log.professor, log.by], ['Reset passkey', false, 'Admin']); assert.equal((await ok(admin('/admin/people/students/' + rolls[61].toLowerCase()))).id, id, 'the roll number works too'); assert.equal((await signIn(browser(), mail(rolls[61]))).next, 'register');
  });
  await t.test('without a passkey a student sees everything, but a scan never marks them', async () => {
    const roll = rolls[61], b = browser(), other = browser(), now = async () => db.one('SELECT present, source FROM attendance WHERE session_id = $1 AND roll = $2', [session, roll]); await signIn(b, mail(roll)); await signIn(other, mail(roll));
    assert.equal((await ok(b('/me'))).user.look, undefined); await ok(b('/passkey/later', {})); const { user } = await ok(b('/me')); assert.deepEqual([user.kind, user.look, user.next], ['setup', true, 'register']);
    const l = await ok(b('/my/classes')); assert.equal(l.length, 2); assert.ok(Array.isArray(await ok(b('/my/classes/' + l[0].id))));
    // Their own class is running. The scan is refused, and only the professor's yes marks them.
    const { session } = await ok(prof(`/classrooms/${l[0].id}/start`, {})), s = await b('/scan', scan(session)); assert.deepEqual([s.status, s.data.code], [401, 'verify']); assert.equal((await now()).present, false);
    await db.q("UPDATE logins SET expires_at = now() + interval '5 minutes' WHERE kind = 'setup'"); const w = await ok(b('/my/request', { why: 'passkey' })); assert.equal(w.state, 'waiting'); assert.equal((await ok(b('/me'))).user.look, true, 'asking lets them in to look'); assert.equal((await now()).present, false);
    await ok(prof('/requests/' + w.id, { approve: true })); assert.deepEqual(await now(), { present: true, source: 'professor' }); assert.equal((await ok(b('/my/classes'))).find(c => c.id === l[0].id).present, l[0].present + 1);
    // That scan is still held on the phone, but the next class is the one they ask for.
    await ok(prof(`/sessions/${session}/end`, {})); const next = (await ok(prof(`/classrooms/${l[1].id}/start`, {}))).session, w2 = await ok(b('/my/request', { why: 'passkey' })); assert.deepEqual([w2.session, w2.state], [next, 'waiting']); await ok(prof(`/sessions/${next}/end`, {}));
    assert.equal((await people[0].b('/passkey/later', {})).status, 403); assert.equal((await browser()('/passkey/later', {})).status, 401); assert.equal((await prof('/my/classes')).status, 403);
    // Setting up the passkey makes it a full login, and ends the others that only look.
    const ph = Phone('http://localhost:3999', 'localhost'), o = await ok(b('/passkey/register/options', {})); await ok(b('/passkey/register', { id: o.id, response: ph.create(o.options) })); assert.equal((await ok(b('/me'))).user.kind, 'full'); assert.equal((await ok(other('/me'))).user, null);
    for (const x of ['mark_requests', 'attendance_log', 'attendance', 'session_log']) await db.q(`DELETE FROM ${x} WHERE session_id = ANY($1)`, [[session, next]]); await db.q('DELETE FROM sessions WHERE id = ANY($1)', [[session, next]]);
  });
  await t.test('a student sees their own classes, and an approved reset removes the passkey', async () => {
    const [c] = await ok(people[0].b('/my/classes')); assert.equal(c.name, 'DSA'); assert.equal(c.held, 3); assert.equal((await ok(people[0].b('/my/classes/' + room.id))).length, 3);
    const b = browser(); assert.equal((await signIn(b, mail(rolls[1]), true)).next, 'passkey'); await ok(b('/passkey/reset', {})); await ok(b('/passkey/reset', {})); assert.equal((await ok(b('/me'))).user.asked, true); assert.equal((await ok(browser()('/code', { email: mail(rolls[1]) }))).asked, true);
    const [q] = (await ok(admin('/admin/overview'))).waiting; assert.deepEqual([q.roll, q.asked], [rolls[1], 1]); assert.equal((await prof('/admin/overview')).status, 403); await ok(admin('/admin/resets/' + q.id, { approve: true }));
    // Every approved reset is counted, by whoever it was made, but not those of testers.
    const of = async i => { const s = (await ok(admin('/admin/people/students'))).find(s => s.roll === rolls[i]); return [s.resets, s.tester, s.id]; }, tally = async () => (await ok(admin('/admin/overview'))).resets_done, before = await tally(), [n1, t1, id1] = await of(1); assert.deepEqual([n1, t1], [1, false]); assert.ok(before >= 2);
    assert.equal((await prof('/admin/students/bulk', { ids: [id1], act: 'tester' })).status, 403); assert.deepEqual(await ok(admin('/admin/students/bulk', { ids: [id1], act: 'tester' })), { done: 1 }); assert.deepEqual((await of(1)).slice(0, 2), [1, true]); assert.equal(await tally(), before - 1); assert.equal((await ok(admin('/admin/history')))[0].what, 'Marked as tester');
    await ok(admin('/admin/students/bulk', { ids: [id1], act: 'untester' })); assert.equal(await tally(), before); assert.equal((await ok(admin('/admin/people/students/' + id1))).resets, 1);
    // On the live database, whoever had a phone or a reset before the column was there becomes a tester, once.
    await db.q('ALTER TABLE students DROP COLUMN tester'); await require('../lib/upgrade')(); assert.deepEqual((await of(1)).slice(0, 2), [1, true]); assert.equal((await db.one(`SELECT tester FROM students WHERE roll = 'UI24EC001'`)).tester, false);
    await db.q('UPDATE students SET tester = FALSE'); await require('../lib/upgrade')(); assert.equal((await of(1))[1], false);
    assert.equal((await ok(people[1].b('/me'))).user, null); const o = await ok(browser()('/passkey/options', {})); assert.equal((await browser()('/passkey/login', { id: o.id, response: people[1].ph.get(o.options) })).data.code, 'no-passkey');
    // The lists: whole, with what the filters need, and counted by the same rule as everywhere else.
    const [L, S, P, C] = await Promise.all(['/lectures', '/people/students', '/people/professors', '/classrooms'].map(x => ok(admin('/admin' + x)))), n = async s => (await db.one(s)).n, top = await ok(admin('/admin/overview'));
    assert.equal(L.length, await n('SELECT count(*)::int AS n FROM sessions')); assert.equal(S.length, await n('SELECT count(*)::int AS n FROM students')); assert.equal(S.filter(s => s.ready && s.active).length, top.students_ready); assert.equal(P.filter(p => p.seen_at && p.active).length, top.professors_in); assert.ok(top.professors_in > 0); assert.ok(S.filter(s => s.ready).every(s => s.passkey_at)); assert.ok(L.every(l => P.some(p => p.id === l.professor_id) && C.some(c => c.id === l.classroom)));
    const sum = (l, k) => l.reduce((a, b) => a + b[k], 0), on = L.filter(l => l.counted); assert.equal(sum(S, 'held'), sum(on, 'total')); assert.equal(sum(S, 'present'), sum(on, 'present')); assert.equal(sum(C, 'lectures'), on.length); assert.equal(sum(P, 'sessions'), L.length); assert.ok(P.find(p => p.name === 'Prof One').seen_at); assert.ok(P.every(p => p.projector_key === undefined && p.projector_sealed === undefined));
    // Stats are the same marks, counted once more in another way.
    const X = await ok(admin('/admin/stats')), all = k => X.sessions.reduce((n, s) => n + s[3].reduce((m, p) => m + p[k], 0), 0); assert.equal(X.sessions.length, on.length); assert.deepEqual([all(1), all(2), all(3)], [sum(on, 'total'), sum(on, 'present'), sum(on, 'by_hand')]); assert.equal((await prof('/admin/stats')).status, 403);
    for (const [id, roll, , sec, , [held, here], month] of X.students) { const s = S.find(s => s.id === id); assert.deepEqual([s.roll, s.held, s.present, s.admission_year], [roll, held, here, X.sections[sec].batch]); assert.ok(month[0] <= held && month[1] <= here); }
    const never = await db.one("INSERT INTO professors (name, email) VALUES ('Never Here', 'never@iiitsurat.ac.in') RETURNING id"), him = (await ok(admin('/admin/people/professors'))).find(p => p.id === never.id); assert.deepEqual([him.seen_at, him.password, him.classes, him.sessions], [null, false, 0, 0]);
    for (const p of ['/admin/overview', '/admin/classrooms', '/admin/lectures', '/admin/history', '/admin/stats', '/admin/people/students', '/admin/people/admins']) await ok(admin(p));
  });
  await t.test('an admin adds many students, changes classes, and every step is in the history', async () => {
    const history = async n => (await ok(admin('/admin/history'))).filter(x => ['people', 'classes'].includes(x.type)).slice(0, n), last = async () => { const [x] = await history(1); return [x.what, x.about, x.detail]; };
    await db.q(`INSERT INTO students (roll, name, email, admission_year, program, branch) VALUES ('ZZ30QA01','Old One','zz30qa01@college.test',2030,'B.Tech','Quality')`);
    // The rest of a new student follows from the roll number: same batch, same branch in another year, or nobody alike.
    const one = async roll => (await ok(admin('/admin/students/check', { roll }))), like = x => [x.email, x.admission_year, x.program, x.branch, x.sure]; assert.deepEqual(like((await one('zz30qa02')).fresh[0]), ['zz30qa02@college.test', 2030, 'B.Tech', 'Quality', true]); assert.deepEqual(like((await one('ZZ31QA01')).fresh[0]), ['zz31qa01@college.test', 2031, 'B.Tech', 'Quality', true]); assert.deepEqual(like((await one('YY31XX01')).fresh[0]), ['yy31xx01@iiitsurat.ac.in', 2031, null, null, false]);
    assert.equal((await one('ZZ30QA01')).here[0].name, 'Old One'); assert.deepEqual(await one('ZZ30'), { fresh: [], here: [], problems: [] });
    const c = await ok(admin('/admin/students/check', { csv: 'Roll No,Name\nZZ30QA01,Old One\nZZ30QA02,New Two\nZZ30QA03,"New, Three"\nZZ30QA04,\nhello,Someone\n' })); assert.deepEqual([c.fresh.map(s => s.name), c.here.length, c.problems.length], [['New Two', 'New, Three'], 1, 2]);
    assert.equal((await db.one(`SELECT count(*)::int AS n FROM students WHERE roll LIKE 'ZZ30%'`)).n, 1, 'checking changes nothing');
    assert.deepEqual(await ok(admin('/admin/students/add', { students: [...c.fresh, { roll: 'ZZ30QA01', name: 'Someone Else' }] })), { added: 2, skipped: 1 }); assert.deepEqual(await last(), ['Added students', '2 students', 'ZZ30QA02 to ZZ30QA03']); assert.equal((await db.one(`SELECT name FROM students WHERE roll = 'ZZ30QA01'`)).name, 'Old One');
    for (const x of [{}, { students: [] }, { students: [{ roll: 'ZZ30QA09' }] }, { students: [{ roll: 'ZZ30', name: 'x' }] }, { students: [null] }]) assert.equal((await admin('/admin/students/add', x)).status, 400);
    // Many at once.
    const ids = (await db.q(`SELECT id FROM students WHERE roll LIKE 'ZZ30%' ORDER BY roll`)).map(s => s.id); assert.equal((await ok(admin('/admin/students/bulk', { ids: ids.slice(0, 2), act: 'off' }))).done, 2); assert.equal((await ok(admin('/admin/students/bulk', { ids, act: 'off' }))).done, 1, 'only those it changes'); assert.deepEqual(await last(), ['Turned off', 'ZZ30QA03', null]);
    assert.equal((await ok(admin('/admin/students/bulk', { ids, act: 'on' }))).done, 3); assert.equal((await ok(admin('/admin/students/bulk', { ids, act: 'reset' }))).done, 0); for (const x of [{ ids: [], act: 'on' }, { ids, act: 'delete' }, { act: 'on' }, { ids: Array.from({ length: 201 }, (_, i) => i + 1), act: 'on' }]) assert.equal((await admin('/admin/students/bulk', x)).status, 400);
    // Editing says what changed; saving without a change says nothing.
    const at = '/admin/people/students/' + ids[0], s = await ok(admin(at)), put = b => admin(at, { ...s, ...b }, 'PUT'); await ok(put({ name: 'New Name' })); assert.deepEqual(await last(), ['Edited student', 'New Name, ZZ30QA01', 'Name: Old One to New Name']); const size = (await history()).length; await ok(put({ name: 'New Name' })); await ok(admin(at + '/active', { active: true })); assert.equal((await history()).length, size);
    // Classes: a professor's own changes stay out of it.
    const room = await ok(prof('/classrooms', { name: 'Draft', students: [] })), here = '/classrooms/' + room.id; await ok(prof(here, { name: 'Draft 2' }, 'PATCH')); assert.equal((await history()).length, size); await ok(admin(here, { name: 'Physics' }, 'PATCH')); assert.deepEqual(await last(), ['Renamed class', 'Draft 2, Prof One', 'Now Physics']); await ok(admin(here, { name: 'Physics' }, 'PATCH')); assert.equal((await history()).length, size + 1);
    await ok(admin(here + '/students', { rolls: ['ZZ30QA01', 'ZZ30QA02'] })); assert.deepEqual(await last(), ['Added to class', 'Physics, Prof One', 'ZZ30QA01, ZZ30QA02']); await ok(admin(here + '/students/ZZ30QA02', undefined, 'DELETE')); assert.deepEqual(await last(), ['Removed from class', 'Physics, Prof One', 'ZZ30QA02']);
    assert.equal((await ok(admin(here, undefined, 'DELETE'))).deleted, false, 'an admin only archives'); assert.equal((await last())[0], 'Archived class'); await ok(admin(here + '/restore', {})); assert.equal((await last())[0], 'Restored class');
    // One professor: the same numbers as in the lists, and never the password.
    const him = (await ok(admin('/admin/people/professors'))).find(p => p.name === 'Prof One'), p = await ok(admin('/admin/people/professors/' + him.id)); assert.deepEqual([p.held, p.classes.filter(c => !c.archived_at).length, p.password, p.seen_at], [him.sessions, him.classes, him.password, him.seen_at]); assert.ok(p.sessions.length <= 8); assert.doesNotMatch(JSON.stringify(p), /projector_|sealed/); assert.equal((await admin('/admin/people/professors/999999')).status, 404);
    for (const b of [prof, people[20].b]) for (const [x, y] of [['/admin/history'], ['/admin/people/professors/1'], ['/admin/students/check', { roll: 'ZZ30QA02' }], ['/admin/students/add', { students: [] }], ['/admin/students/bulk', { ids: [1], act: 'off' }]]) assert.equal((await b(x, y)).status, 403);
    await db.q('DELETE FROM classrooms WHERE id = $1', [room.id]); await db.q(`DELETE FROM students WHERE roll LIKE 'ZZ30%'`);
  });
  await t.test('the professor home page agrees with the class pages', async () => {
    await db.q(`UPDATE students SET program = 'B.Tech', branch = CASE WHEN roll = $1 THEN 'ECE' ELSE 'CSE' END WHERE roll IN (SELECT roll FROM roster WHERE classroom_id = $2)`, [rolls[20], room.id]); assert.match((await ok(prof('/classrooms/' + room.id))).batch, /^B\.Tech CSE \+ ECE/);
    const o = await ok(prof('/overview')), sum = (l, k) => l.reduce((n, s) => n + s[k], 0); assert.ok(o.classes.length > 1); const everyone = new Set(), short = new Set();
    for (const c of o.classes) {
      const p = await ok(prof('/classrooms/' + c.id)), low = p.students.filter(s => 100 * s.present < o.min * s.held); p.students.forEach(s => everyone.add(s.roll)); low.forEach(s => short.add(s.roll));
      assert.deepEqual([c.students, c.held, c.present, c.low, c.sessions, c.batch], [p.students.length, sum(p.students, 'held'), sum(p.students, 'present'), low.length, p.sessions.filter(s => s.counted).length, p.batch]);
      assert.deepEqual(c.recent.map(s => [s.id, s.present, s.total]), p.sessions.filter(s => s.counted).slice(0, 10).reverse().map(s => [s.id, s.present, s.total]), 'the small chart shows the last counted sessions, oldest first');
      for (const s of p.students) assert.equal(s.joined, !!s.passkey_at);
      for (const s of p.sessions) assert.equal((await ok(prof('/sessions/' + s.id))).nth, p.sessions.length - p.sessions.indexOf(s), 'a session has the same number everywhere');
      for (const s of o.sessions.filter(s => s.classroom === c.id)) { const x = p.sessions.find(x => x.id === s.id); assert.deepEqual([s.nth, s.total, s.present], [p.sessions.length - p.sessions.indexOf(x), x.total, x.present]); }
    }
    assert.deepEqual([o.students, o.low], [everyone.size, short.size]); assert.ok(o.sessions.length <= 4 && o.lowest.length <= 4); assert.ok(o.lowest.every(s => 100 * s.present < o.min * s.held));
    assert.ok((await ok(other('/overview'))).classes.every(c => !o.classes.some(x => x.id === c.id)), 'only their own classes');
    for (const b of [admin, people[20].b]) assert.equal((await b('/overview')).status, 403);
  });
  await t.test('a professor can reset passkeys only for their own students, and admins see it', async () => {
    const p = people[20], at = `/classrooms/${room.id}/students/${p.roll}/reset-passkey`;
    assert.equal((await other(at, {})).status, 404); assert.equal((await p.b(at, {})).status, 403);
    const mine = await ok(other('/classrooms', { name: 'Empty', students: [{ roll: rolls[21] }] }));
    assert.equal((await other(`/classrooms/${mine.id}/students/${p.roll}/reset-passkey`, {})).status, 404); assert.ok((await ok(p.b('/me'))).user);
    const seen = await ok(prof(`/classrooms/${room.id}/students/${p.roll}`)); assert.deepEqual([seen.roll, seen.joined, Array.isArray(seen.sessions)], [p.roll, true, true]);
    assert.equal((await other(`/classrooms/${room.id}/students/${p.roll}`)).status, 404); assert.equal((await p.b(`/classrooms/${room.id}/students/${p.roll}`)).status, 403);
    await ok(prof(at, {})); assert.equal((await ok(p.b('/me'))).user, null); assert.equal((await prof(at, {})).status, 404);
    const log = (await ok(admin('/admin/history'))).find(r => r.type === 'passkeys' && r.about.endsWith(p.roll)); assert.deepEqual([log.what, log.professor, log.by], ['Reset passkey', true, 'Prof One']);
    assert.equal((await signIn(browser(), mail(p.roll))).next, 'register');
  });
  await t.test('www leads to the one address that works, and nothing else does', async () => {
    const ask = (host, p) => new Promise((done, fail) => require('http').get({ host: '127.0.0.1', port: server.address().port, path: p, headers: { host } }, r => { r.resume(); done([r.statusCode, r.headers.location]); }).on('error', fail));
    assert.deepEqual(await ask('www.localhost:3999', '/s?c=1'), [301, 'http://localhost:3999/s?c=1']);
    for (const h of ['localhost:3999', 'other.example', '10.0.0.1:3000']) assert.deepEqual(await ask(h, '/health'), [200, undefined]);
  });
  await t.test('asking again sends the same code, and a lost answer can be asked for again', async () => {
    await db.q('DELETE FROM email_codes'); const b = browser('Windows NT'), email = 'two@iiitsurat.ac.in', a1 = await ok(b('/code', { email })), first = codes.get(email); assert.equal(a1.digits, 4);
    const a2 = await ok(b('/code', { email, again: a1.request })); assert.equal(a2.request, a1.request); assert.equal(codes.get(email), first, 'whichever email arrives first works');
    // Someone else asking for the same email gets a different request, and the first code still works only in the first page.
    const thief = await ok(browser('Windows NT')('/code', { email })); assert.notEqual(thief.request, a1.request); assert.equal((await b('/code/verify', { request: a1.request, code: first })).status, 200);
    if (codes.get(email) !== first) assert.equal((await browser('Windows NT')('/code/verify', { request: thief.request, code: first })).data.code, 'wrong');
    assert.equal((await browser('Windows NT')('/code/verify', { request: a1.request, code: first })).status, 200, 'the same page may ask once more');
    await db.q(`UPDATE email_codes SET expires_at = expires_at - interval '61 seconds' WHERE id = $1`, [a1.request]); assert.equal((await b('/code/verify', { request: a1.request, code: first })).data.code, 'expired');
    const c = await ok(b('/code', { email, again: a1.request })); assert.notEqual(c.request, a1.request, 'a used code is never sent again');
    assert.notEqual((await ok(b('/code', { email: 'one@iiitsurat.ac.in', again: c.request }))).request, c.request, 'nor to another email'); await db.q('DELETE FROM email_codes');
  });
  await t.test('someone guessing staff codes only makes them longer, and staff can still sign in', async () => {
    const b = browser('Windows NT'), email = 'one@iiitsurat.ac.in', ask = async who => { const c = await ok(b('/code', { email: who })); return { ...c, code: codes.get(who) }; }, wrong = c => String((Number(c) + 1) % 10 ** c.length).padStart(c.length, '0');
    const waiting = await ask(email); assert.equal(waiting.code.length, 4); // asked for just before the guessing
    for (let i = 0; i < 12; i++) await db.q(`INSERT INTO email_codes (id, email, code_hash, tries, expires_at) VALUES ($1, 'two@iiitsurat.ac.in', 'x', 5, now())`, ['4guess' + i]);
    assert.equal((await b('/code/verify', { request: waiting.request, code: waiting.code })).data.code, 'expired', 'no 4-digit code of staff opens anything now');
    const c = await ask(email); assert.equal(c.digits, 8); assert.match(c.code, /^\d{8}$/); assert.equal((await b('/code/verify', { request: c.request, code: wrong(c.code) })).data.code, 'wrong'); assert.equal((await ok(b('/code/verify', { request: c.request, code: c.code }))).role, 'professor');
    assert.equal((await ok(browser()('/code', { email: 'ui24ec001@iiitsurat.ac.in' }))).digits, 4, 'students keep 4 digits');
    await db.q(`UPDATE email_codes SET sent_at = now() - interval '8 days'`); await require('../server').tidy(); assert.equal((await ask(email)).digits, 4, 'and a week later it is over'); await db.q('DELETE FROM email_codes');
  });
  await t.test('others cannot use up the codes of one email, and a class PC is asked to wait only after many wrong passwords', async () => {
    process.env.PROXIES = '1'; const far = await new Promise(r => { const s = build().listen(0, '127.0.0.1', () => r(s)); }); process.env.PROXIES = '0';
    const from = (ip, p, body) => fetch(`http://127.0.0.1:${far.address().port}/api${p}`, { method: 'POST', headers: { 'user-agent': 'Windows NT', origin: 'http://localhost:3999', 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4, ' + ip }, body: JSON.stringify(body) }).then(r => r.status), email = 'one@iiitsurat.ac.in';
    const got = []; for (let i = 0; i < 14; i++) got.push(await from('9.9.9.9', '/code', { email })); assert.deepEqual([got.filter(x => x === 200).length, got.at(-1)], [10, 429]); assert.equal(await from('8.8.8.8', '/code', { email }), 200);
    const pw = []; for (let i = 0; i < 32; i++) pw.push(await from('7.7.7.7', '/projector', { password: 'not this one ' + i })); assert.deepEqual([pw[0], pw.at(-1)], [400, 429]); assert.equal(await from('6.6.6.6', '/projector', { password: 'nor this' }), 400);
    far.closeAllConnections(); far.close(); await db.q('DELETE FROM email_codes');
  });
  await t.test('a session nobody ended is closed when the next one starts', async () => {
    const old = await start(); await db.q(`UPDATE sessions SET started_at = now() - interval '70 minutes', qr_closes_at = now() - interval '60 minutes' WHERE id = $1`, [old]);
    const next = await start(); assert.notEqual(next, old); const x = await db.one('SELECT ended_at = qr_closes_at AS done FROM sessions WHERE id = $1', [old]); assert.ok(x.done);
    await db.q(`UPDATE sessions SET qr_closes_at = now() - interval '5 minutes' WHERE id = $1`, [next]); assert.equal(await start(), next, 'one that only just closed is opened again'); await db.q('DELETE FROM sessions WHERE id = ANY($1)', [[old, next]]).catch(() => db.q('UPDATE sessions SET ended_at = now(), archived_at = now() WHERE id = ANY($1)', [[old, next]]));
  });
  await t.test('the login page of the projector shows only how many different students were present today', async () => {
    const see = () => { for (const f of ['../routes/auth']) delete require.cache[require.resolve(f)]; return new Promise(r => { const s = require('express')().use(require('../routes/auth')).listen(0, '127.0.0.1', async () => { const x = await fetch(`http://127.0.0.1:${s.address().port}/today`).then(q => q.json()); s.closeAllConnections(); s.close(); r(x); }); }); };
    const a = await start(), room = (await db.one('SELECT classroom_id AS c FROM sessions WHERE id = $1', [a])).c; await db.q('UPDATE sessions SET started_at = started_at - interval \'3 days\' WHERE id <> $1', [a]);
    const fill = n => db.q('INSERT INTO attendance (session_id, roll, name, present) SELECT $1, x, x, TRUE FROM unnest($2::text[]) x ON CONFLICT (session_id, roll) DO UPDATE SET present = TRUE', [a, rolls.slice(0, n)]);
    await db.q('UPDATE attendance SET present = FALSE WHERE session_id = $1', [a]); await fill(100); assert.deepEqual(await see(), { present: 0 }); await fill(101); assert.deepEqual(await see(), { present: 101 });
    const [b] = await db.q('INSERT INTO sessions (id, classroom_id, started_at, qr_closes_at, ended_at) SELECT gen_random_uuid(), $1, now(), now(), now() RETURNING id', [room]); await db.q('INSERT INTO attendance (session_id, roll, name, present) SELECT $1, x, x, TRUE FROM unnest($2::text[]) x', [b.id, rolls.slice(50, 120)]);
    assert.deepEqual(await see(), { present: 120 }, 'two classes on one day count a student once'); await db.q(`UPDATE sessions SET started_at = now() - interval '25 hours' WHERE id = $1`, [b.id]); assert.deepEqual(await see(), { present: 101 }, 'yesterday does not count');
    await db.q('DELETE FROM sessions WHERE id = $1', [b.id]);
  });
  await t.test('losing a database connection in the middle of a change stops only that change', async () => {
    const e = await db.tx(async q => { const [{ pid }] = await q('SELECT pg_backend_pid() AS pid'); await db.q('SELECT pg_terminate_backend($1)', [pid]); await new Promise(r => setTimeout(r, 150)); return q('SELECT 1'); }).then(() => null, x => x); assert.ok(e instanceof Error);
    for (let i = 0; i < 12; i++) await ok(prof('/me'));
  });
  await t.test('an unreadable request is refused without looking like a server problem', async () => {
    const raw = (p, o = {}) => fetch(base.replace('/api', '') + p, o).then(r => r.status); assert.equal(await raw('/%c0'), 404); assert.equal(await raw('/api/classrooms/%c0'), 400);
    assert.equal(await raw('/api/scan', { method: 'POST', headers: { origin: 'http://localhost:3999', 'content-type': 'application/json' }, body: '{' }), 400);
    for (const [a, b] of [['/Projector', '/projector'], ['/projector/', '/projector'], ['/PROFESSOR', '/professor']]) { const r = await fetch(base.replace('/api', '') + a, { redirect: 'manual' }); assert.deepEqual([r.status, r.headers.get('location')], [302, b]); }
  });
  await t.test('a database failure is an error message, not a crash', async () => {
    await db.q('ALTER TABLE logins RENAME TO x'); const r = await Promise.all(people.slice(0, 20).map(p => p.b('/scan', scan(live)))); await db.q('ALTER TABLE x RENAME TO logins');
    assert.ok(r.every(x => x.status === 503)); await ok(prof('/me'));
    // Amazon restarts the server when /health fails, so a busy or missing database must not make it fail.
    const root = base.replace('/api', ''); await db.q('ALTER TABLE logins RENAME TO x'); assert.equal((await fetch(root + '/health')).status, 200); await db.q('ALTER TABLE x RENAME TO logins'); assert.equal((await fetch(root + '/health/database')).status, 200);
  });
  server.closeAllConnections(); server.close(); await db.close();
});
