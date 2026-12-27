const { createHmac, timingSafeEqual } = require('crypto');
const QR = require('qrcode');
const { secret, origin } = require('./config');
const STEP = 1500, GRACE = 4; // the current code plus four before it
const step = t => Math.floor(t / STEP);
// 72 bits is far beyond guessing within a few seconds, and keeps the QR coarse
// enough to read from the last bench.
const sign = (session, n) => createHmac('sha256', secret).update(`qr:${session}:${n}`).digest('base64url').slice(0, 12);
const pack = id => Buffer.from(id.replace(/-/g, ''), 'hex').toString('base64url');
const unpack = s => Buffer.from(s, 'base64url').toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

// Each code is drawn once and reused by every screen showing this lecture.
const drawn = new Map();
function draw(session, n) {
  const key = session + n;
  if (!drawn.has(key)) {
    if (drawn.size > 4000) for (const k of [...drawn.keys()].slice(0, 2000)) drawn.delete(k);
    // After the # so the code never lands in a server log.
    const { size, data } = QR.create(`${origin}/s#${pack(session)}.${sign(session, n)}`, { errorCorrectionLevel: 'M' }).modules;
    const bits = Buffer.alloc(Math.ceil(data.length / 8));
    data.forEach((on, i) => { if (on) bits[i >> 3] |= 128 >> (i & 7); });
    drawn.set(key, { size, bits: bits.toString('base64') });
  }
  return drawn.get(key);
}
// The next 30 seconds of codes, so the QR keeps moving if the network drops.
// from is the first one the screen doesn't have yet.
function ahead(session, now, from = 0) {
  const first = step(now), out = [];
  for (let n = Math.max(first, Math.min(from, first + 21)); n <= first + 20; n++) out.push({ n, in: n * STEP - now, ...draw(session, n) });
  return out;
}
// arrivedAt is when the request reached the server, not when it was processed.
function read(code, arrivedAt) {
  const m = /^([\w-]{22})\.([\w-]{12})$/.exec(String(code || ''));
  if (!m) return null;
  const session = unpack(m[1]), got = Buffer.from(m[2]);
  for (let i = 0; i <= GRACE; i++) if (timingSafeEqual(got, Buffer.from(sign(session, step(arrivedAt) - i)))) return session;
  return null;
}
module.exports = { ahead, read, sign, pack, step, STEP };
