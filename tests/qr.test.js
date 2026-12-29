// The QR on the projector: small enough to read from the last bench, and impossible to change or reuse.
Object.assign(process.env, { NODE_ENV: 'test', SESSION_SECRET: 'x'.repeat(40), RP_ORIGIN: 'https://ntproxy.in' });
const test = require('node:test'), assert = require('node:assert/strict'), { randomUUID } = require('crypto'), jsQR = require('../public/vendor/jsqr-1.4.0.js'), qr = require('../lib/qr');
const text = ({ size, bits }) => { const b = Buffer.from(bits, 'base64'), px = 5, w = (size + 4) * px, out = new Uint8ClampedArray(w * w * 4).fill(255); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = Math.floor(x / px) - 2, j = Math.floor(y / px) - 2, n = j * size + i; if (i >= 0 && j >= 0 && i < size && j < size && b[n >> 3] & (128 >> (n & 7))) out.fill(0, 4 * (y * w + x), 4 * (y * w + x) + 3); } return jsQR(out, w, w)?.data; };
test('the QR has 29 squares a side, and reads as the link a phone opens', () => {
  const id = randomUUID(), now = 1.8e12, [c] = qr.ahead(id, now); assert.equal(c.size, 29);
  const t = text(c), u = new URL(t); assert.match(t, /^https:\/\/ntproxy\.in\/s#[0-9A-Z]{35}$/); assert.equal(u.origin + u.pathname, 'https://ntproxy.in/s');
  assert.equal(qr.read(u.hash.slice(1), now), id);
});
test('any lecture id comes back exactly, and a code dies after about seven seconds', () => {
  for (const id of ['00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffffffff', ...Array.from({ length: 300 }, () => randomUUID())]) { const c = qr.code(id, 1000); assert.equal(c.length, 35); assert.equal(qr.read(c, 1000 * qr.STEP), id); assert.equal(qr.read(c, 1005 * qr.STEP - 1), id); assert.equal(qr.read(c, 1005 * qr.STEP), null); assert.equal(qr.read(c, 1000 * qr.STEP - 1), null); }
});
test('a changed, short, small-letter or oversized code is refused', () => {
  const c = qr.code(randomUUID(), 1000), t = 1000 * qr.STEP; for (let i = 0; i < 35; i++) assert.equal(qr.read(c.slice(0, i) + (c[i] === 'A' ? 'B' : 'A') + c.slice(i + 1), t), null);
  for (const bad of [c.slice(1), c + '0', c.toLowerCase(), 'Z'.repeat(35), '', null, undefined, 7, {}, [c], [c, c]]) assert.equal(qr.read(bad, t), null);
});
