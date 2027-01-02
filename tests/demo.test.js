// The example pages: the real pages with a pretend server in front, so they need neither the API nor the database. None is connected here.
Object.assign(process.env, { NODE_ENV: 'test', SESSION_SECRET: 't'.repeat(40), RP_ORIGIN: 'http://localhost:3999' });
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { build } = require('../server'), { lead } = require('../lib/demo'), js = f => fs.readFileSync(path.join(__dirname, '../public/js', f + '.js'), 'utf8');
test('the examples open without a login and never ask the server', async () => {
  const server = await new Promise(r => { const s = build({ packed: true }).listen(0, '127.0.0.1', () => r(s)); }), get = (p, ua = 'Windows NT') => fetch(`http://127.0.0.1:${server.address().port}${p}`, { headers: { 'user-agent': ua }, redirect: 'manual' });
  for (const who of ['student?in', 'professor', 'projector', 'admin']) {
    const r = await get('/demo/' + who), html = await r.text(), src = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]); assert.equal(r.status, 200); assert.equal(r.headers.get('x-robots-tag'), 'noindex');
    assert.ok(src.indexOf('/js/demo.js') >= 0 && src.indexOf('/js/demo.js') < src.indexOf('/js/common.js'), who + ': the pretend server comes first'); assert.doesNotMatch(html, /preload|manifest/, who);
    assert.equal(r.headers.get('x-frame-options'), who === 'student?in' ? 'SAMEORIGIN' : 'DENY'); for (const f of src) assert.equal((await get(f)).status, 200, f);
  }
  assert.match(await (await get('/demo/student')).text(), /<iframe src="\/demo\/student\?in"/); assert.match(await (await get('/demo/student', 'Android Mobile')).text(), /student\.js/);
  const list = await get('/demo/no-list', 'Android Mobile'); assert.equal(list.status, 200); assert.equal(list.headers.get('x-robots-tag'), 'noindex'); assert.match(await list.text(), /nolist\.js/);
  assert.equal((await get('/demo/nothing')).headers.get('location'), '/'); server.closeAllConnections(); server.close();
});
test('the example answers everything the pages ask, and its pages lead to each other', () => {
  const known = [...js('demo').matchAll(/\['(?:GET|POST|PUT|PATCH|DELETE)', '([^']+)'/g)].map(m => new RegExp('^' + m[1].replace(/:\w+/g, '[^/]+') + '$')); assert.ok(known.length > 45);
  for (const f of ['student', 'professor', 'projector', 'admin', 'enroll']) for (const [, , p, open] of js(f).matchAll(/\bapi\((['`])([^'`]+)\1( \+)?/g)) { const ask = (p + (open ? 'x' : '')).replace(/\?.*$/, '').replace(/\$\{p \? '$/, 'x').replace(/\$\{[^}]+\}/g, 'x'); assert.ok(known.some(k => k.test(ask) || k.test(ask.replace(/x$/, '/x'))), `${f}: ${p} has no answer in demo.js`); }
  assert.match(lead(js('professor')), /'\/demo\/projector#'/); assert.match(lead(js('projector')), /'\/demo\/professor#lecture='/); assert.match(lead(js('projector')), /api\('\/projector'/); assert.doesNotMatch(lead(js('projector')), /[^o]\/professor'/);
  assert.match(js('signin'), /student: 'student', prof: 'professor'/);
});
