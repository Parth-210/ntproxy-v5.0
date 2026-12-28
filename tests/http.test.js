const test = require('node:test'), assert = require('node:assert/strict'), http = require('http'), zlib = require('zlib'), express = require('express');
const { h } = require('../lib/http');

test('long answers travel packed, short ones and old clients get them as they are', async t => {
  const long = { list: Array.from({ length: 400 }, (_, i) => ({ roll: 'UI24CS' + i, name: 'Zoë Ünal' })) }, app = express(); app.get('/long', h(() => long)); app.get('/short', h(() => ({ ok: true }))); app.get('/none', h((req, res) => { res.sendStatus(204); }));
  const server = app.listen(0); await new Promise(r => server.once('listening', r)); t.after(() => server.close());
  const get = (path, enc) => new Promise((r, j) => http.get({ port: server.address().port, path, agent: false, headers: enc ? { 'accept-encoding': enc } : {} }, x => { const b = []; x.on('data', d => b.push(d)); x.on('end', () => r({ status: x.statusCode, headers: x.headers, body: Buffer.concat(b) })); }).on('error', j));
  const a = await get('/long', 'gzip, deflate, br'); assert.equal(a.headers['content-encoding'], 'gzip'); assert.match(a.headers['content-type'], /json/); assert.match(a.headers.vary, /Accept-Encoding/i); assert.deepEqual(JSON.parse(zlib.gunzipSync(a.body)), long); assert.ok(a.body.length < JSON.stringify(long).length / 4);
  const b = await get('/long'); assert.equal(b.headers['content-encoding'], undefined); assert.deepEqual(JSON.parse(b.body), long); assert.match(b.headers.vary, /Accept-Encoding/i);
  const c = await get('/short', 'gzip'); assert.equal(c.headers['content-encoding'], undefined); assert.deepEqual(JSON.parse(c.body), { ok: true }); assert.equal((await get('/none', 'gzip')).status, 204);
});
