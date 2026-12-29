const { createHmac, timingSafeEqual } = require('crypto');
const QR = require('qrcode');
const { secret, origin } = require('./config');
const STEP = 1500, GRACE = 4; // the current code plus four before it
const step = t => Math.floor(t / STEP);
// The lecture (128 bits) and a signature (52 bits) as one number, written in 35 digits and capital letters. A QR stores
// those in the least space, so its squares are as big as they can be. 52 bits can't be guessed in the seconds a code works.
const sign = (session, n) => createHmac('sha256', secret).update(`qr:${session}:${n}`).digest().readBigUInt64BE() >> 12n;
const code = (session, n) => ((BigInt('0x' + session.replace(/-/g, '')) << 52n) | sign(session, n)).toString(36).toUpperCase().padStart(35, '0');
const lecture = c => { let v = 0n; for (const x of c) v = v * 36n + BigInt(parseInt(x, 36)); return (v >> 52n).toString(16).padStart(32, '0').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); };
// Small letters: on some Android phones nothing opens a link that starts with HTTPS in capitals.
const link = `${origin}/s#`;

// Each code is drawn once and reused by every screen showing this lecture.
const drawn = new Map();
function draw(session, n) {
  const key = session + n;
  if (!drawn.has(key)) {
    if (drawn.size > 4000) for (const k of [...drawn.keys()].slice(0, 2000)) drawn.delete(k);
    // After the # so the code never lands in a server log. Level L keeps the squares big; M would need more and smaller ones, and reads worse from far.
    const { size, data } = QR.create([{ data: link, mode: 'byte' }, { data: code(session, n), mode: 'alphanumeric' }], { errorCorrectionLevel: 'L' }).modules;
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
function read(text, arrivedAt) {
  if (typeof text !== 'string' || !/^[0-9A-Z]{35}$/.test(text)) return null;
  const session = lecture(text), got = Buffer.from(text); if (session.length !== 36) return null;
  for (let i = 0; i <= GRACE; i++) if (timingSafeEqual(got, Buffer.from(code(session, step(arrivedAt) - i)))) return session;
  return null;
}
module.exports = { ahead, read, code, step, STEP };
