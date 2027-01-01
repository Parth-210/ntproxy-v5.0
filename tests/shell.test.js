// The files kept on phones only change when sw.js gets a new number, so a change without one would never reach them.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), crypto = require('crypto');
test('sw.js has a new number whenever a saved file changed', () => {
  const dir = path.join(__dirname, '../public'), sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'), name = /NAME = '([^']+)'/.exec(sw)[1], list = [...sw.match(/SHELL = \[([^\]]+)/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]), h = crypto.createHash('sha256').update(name);
  for (const f of list) { const p = path.join(dir, path.extname(f) ? f : f + '.html'), b = fs.readFileSync(p); h.update(f).update(/\.(woff2|webp|png)$/.test(p) ? b : b.toString('utf8').replace(/\r\n/g, '\n')); }
  const now = h.digest('hex').slice(0, 12); assert.equal(/SUM = '(\w+)'/.exec(sw)[1], now, `a saved file changed: raise NAME in sw.js, then run this again and write SUM = '${now}'`);
});
// Parth's rule: students and professors never read "admin", and nothing is put in its place. The code may still use the word.
test('students and professors never read the word admin', () => {
  const dir = path.join(__dirname, '../public'), files = [...fs.readdirSync(dir), ...fs.readdirSync(path.join(dir, 'js')).map(f => 'js/' + f)].filter(f => /\.(html|js|json)$/.test(f) && !/(^|\/)admin\./.test(f));
  assert.ok(files.length > 15);
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /(?<![/'"\w.])admins?\b(?!['":(])|['"`]Admin/, f);
  for (const f of ['routes/auth.js', 'routes/classes.js', 'routes/scan.js', 'lib/code-email.js', 'lib/welcome-email.js', 'lib/csv.js']) for (const [, a, b] of fs.readFileSync(path.join(__dirname, '..', f), 'utf8').matchAll(/fail\(\d+, (?:"([^"]+)"|'([^']+)')/g)) assert.doesNotMatch(a || b, /admin/i, f);
});
// The big invitation to install comes after the scan is counted, so nothing of it may load before.
test('the install screen never slows a scan down', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8'), scan = read('js/scan.js');
  assert.doesNotMatch(read('s.html'), /install|getapp|manifest/); assert.doesNotMatch(read('student.html') + read('index.html'), /getapp/);
  assert.ok(scan.indexOf('/js/install.js') > scan.indexOf("r.result !== 'present'") && scan.includes("r.result !== 'present'")); assert.match(read('js/student.js'), /r\.result === 'present' && !locked\(\) \? Install\.big\(on\) : on\(\)/);
});
// The classroom computer's app must open on the projector password, and stay apart from the student app, also by its icon.
test('the projector app opens on the password page', () => {
  const dir = path.join(__dirname, '../public'), m = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), pc = m('projector.json'), phone = m('manifest.json');
  assert.deepEqual([pc.id, pc.start_url, pc.scope, pc.display], ['/projector', '/projector', '/projector', 'standalone']); assert.equal(phone.start_url, '/student'); assert.notEqual(pc.name, phone.name);
  for (const x of [...pc.icons, ...phone.icons]) assert.ok(fs.existsSync(path.join(dir, x.src)), x.src); for (const x of pc.icons) assert.match(x.src, /projector/);
  assert.match(fs.readFileSync(path.join(dir, 'projector.html'), 'utf8'), /<link rel="icon" href="\/img\/projector\.svg">/);
});
// On the home screen it must not be mistaken for the student app.
test('the admin page has its own name and icon', () => {
  const dir = path.join(__dirname, '../public'), m = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), a = m('admin.json'), phone = m('manifest.json');
  assert.deepEqual([a.id, a.start_url, a.scope], ['/admin', '/admin', '/admin']); assert.notEqual(a.name, phone.name); assert.match(fs.readFileSync(path.join(dir, 'admin.html'), 'utf8'), /href="\/admin\.json"/);
  for (const x of a.icons) { assert.ok(fs.existsSync(path.join(dir, x.src)), x.src); assert.ok(!phone.icons.some(y => y.src === x.src), x.src); }
});
