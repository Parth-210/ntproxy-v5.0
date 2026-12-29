// Pages go out small, and arrive exactly as they were written.
Object.assign(process.env, { NODE_ENV: 'test', SESSION_SECRET: 't'.repeat(40), RP_ORIGIN: 'http://localhost:3999' });
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const { build } = require('../server'), pub = path.join(__dirname, '../public');
test('files are packed, checked by content, and kept as long as they may be', async () => {
  const app = build({ packed: true }), server = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const get = (p, headers = {}, method = 'GET') => new Promise((done, fail) => http.request({ host: '127.0.0.1', port: server.address().port, path: p, method, headers }, r => { const b = []; r.on('data', x => b.push(x)); r.on('end', () => done({ status: r.statusCode, h: r.headers, body: Buffer.concat(b) })); }).on('error', fail).end());
  const early = await get('/js/common.js', { 'accept-encoding': 'br' }), raw = f => fs.readFileSync(path.join(pub, f)); // also right while the server is still packing
  assert.deepEqual(early.h['content-encoding'] ? zlib.brotliDecompressSync(early.body) : early.body, raw('js/common.js')); await app.ready;
  for (const f of ['js/student.js', 'css/app.css', 'vendor/jsqr-1.4.0.js', 'student.html', 'manifest.json', 'img/logo.svg']) {
    const ua = { 'user-agent': 'Android Mobile' }, p = '/' + f, [br, gz, plain] = [await get(p, { ...ua, 'accept-encoding': 'gzip, deflate, br' }), await get(p, { ...ua, 'accept-encoding': 'gzip' }), await get(p, ua)];
    assert.deepEqual([br.h['content-encoding'], gz.h['content-encoding'], plain.h['content-encoding']], ['br', 'gzip', undefined], f); assert.deepEqual(zlib.brotliDecompressSync(br.body), raw(f)); assert.deepEqual(zlib.gunzipSync(gz.body), raw(f)); assert.deepEqual(plain.body, raw(f));
    assert.equal(Number(br.h['content-length']), br.body.length); assert.equal(br.h.vary.includes('Accept-Encoding'), true); assert.equal(br.h['cache-control'], /^vendor/.test(f) ? 'public, max-age=31536000, immutable' : /^img/.test(f) ? 'public, max-age=86400' : 'no-cache', f);
    const again = await get(p, { ...ua, 'accept-encoding': 'gzip, deflate, br', 'if-none-match': br.h.etag }); assert.deepEqual([again.status, again.body.length], [304, 0]); assert.notEqual(br.h.etag, gz.h.etag);
  }
  for (const page of ['/professor', '/projector', '/admin', '/practice']) {
    const html = (await get(page)).body.toString(), list = [...html.matchAll(/(?:src|href)="(\/(?:js|css)\/[^"]+)"/g)].map(m => m[1]).filter(f => !/example|practice/.test(f) || page !== '/practice'); assert.ok(list.length > 2);
    for (const f of list) { assert.match(f, /\?v=[0-9a-f]{12}$/, page + ' ' + f); const r = await get(f, { 'accept-encoding': 'br' }); assert.equal(r.status, 200); assert.match(r.h['cache-control'], /immutable/); }
    assert.equal((await get(page)).h['cache-control'], 'no-cache');
  }
  assert.equal((await get('/js/common.js?v=000000000000')).h['cache-control'], 'no-cache', 'an address from an older version is never kept');
  assert.match((await get('/')).body.toString(), /<title>/); assert.equal((await get('/index.html')).h['content-type'], 'text/html; charset=utf-8'); assert.equal((await get('/nothing-here')).status, 404); assert.equal((await get('/../package.json')).status, 404);
  assert.match((await get('/fonts/inter.woff2')).h['cache-control'], /immutable/); assert.match((await get('/img/iiit-surat.webp')).h['cache-control'], /86400/); assert.equal((await get('/sw.js')).h['cache-control'], 'no-cache');
  assert.equal((await get('/student', { 'user-agent': 'Windows NT 10.0' })).h['cache-control'], 'no-store', 'a computer still gets the phone page');
  // Search engines find the login page and the projector's, and nothing behind them.
  assert.equal((await get('/')).h['x-robots-tag'], undefined); for (const p of ['/admin', '/admin.html', '/professor', '/student', '/s', '/practice', '/demo/student', '/demo/projector']) assert.match((await get(p)).h['x-robots-tag'], /noindex/, p);
  assert.match((await get('/robots.txt')).body.toString(), /Sitemap: https:\/\/ntproxy\.in\/sitemap\.xml/); const map = (await get('/sitemap.xml')).body.toString(); for (const p of ['/', '/projector']) assert.ok(map.includes(`<loc>https://ntproxy.in${p}</loc>`), p);
  const door = await get('/projector'), html = door.body.toString(); assert.equal(door.h['x-robots-tag'], undefined); assert.match(html, /<title>NTProxy Projector<\/title><meta name="description" content="Projector login /); assert.match(html, /<link rel="canonical" href="https:\/\/ntproxy\.in\/projector">/);
  for (const p of ['/practice', '/demo/projector']) assert.doesNotMatch((await get(p)).body.toString(), /canonical/, p); // the same page as an example must never stand in for the real one
  // Google shows no SVG icon in its results, so the login page names a PNG, and /favicon.ico is there for whoever asks for that.
  assert.match((await get('/')).body.toString(), /<link rel="icon" type="image\/png" sizes="96x96" href="\/img\/icon-96\.png">/); for (const f of ['/img/icon-96.png', '/favicon.ico']) assert.equal((await get(f)).status, 200, f);
  const head = await get('/js/common.js', { 'accept-encoding': 'br' }, 'HEAD'); assert.equal(head.body.length, 0); assert.ok(Number(head.h['content-length']) > 1000);
  server.closeAllConnections(); server.close();
});
