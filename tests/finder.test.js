// The camera zooms in by itself only when there really is a QR code in view.
const { test } = require('node:test'), assert = require('node:assert'), QR = require('qrcode'), Finder = require('../public/js/finder');
const W = 640, H = 1000, link = [{ data: 'HTTPS://NTPROXY.IN/S', mode: 'alphanumeric' }, { data: '#', mode: 'byte' }, { data: 'AZ3Q9'.repeat(7), mode: 'alphanumeric' }];
// A room with a bright screen, drawn four times finer and averaged, so edges are as soft as a camera's.
function room({ px = 0, x = W / 2, y = H / 2, turn = 0, noise = 10, text = link } = {}) {
  const out = new Uint8ClampedArray(W * H * 4), q = QR.create(text, { errorCorrectionLevel: 'M' }).modules, n = q.size, c = Math.cos(turn), s = Math.sin(turn); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const back = 60 + 40 * j / H; let v = back;
    if (px && Math.hypot(i - x, j - y) < n * px) { v = 0; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const u = i + (a - 1) / 3 - x, w = j + (b - 1) / 3 - y, mx = (u * c + w * s) / px + n / 2, my = (w * c - u * s) / px + n / 2, on = mx >= -4 && my >= -4 && mx < n + 4 && my < n + 4; v += (!on ? back : mx >= 0 && my >= 0 && mx < n && my < n && q.data[Math.floor(my) * n + Math.floor(mx)] ? 35 : 235) / 9; } }
    const p = 4 * (j * W + i); out[p] = out[p + 1] = out[p + 2] = v + noise * rnd(); out[p + 3] = 255;
  }
  return { out, size: n * px };
}
const near = (got, want, by) => assert.ok(Math.abs(got - want) <= by, `${got} is not near ${want}`);
test('a far QR code is found, with its place and size', () => { for (const px of [1.7, 2.2, 3, 5]) { const { out, size } = room({ px, x: 380, y: 420 }), f = Finder(out, W, H); assert.ok(f, `nothing found at ${px} pixels a square`); near(f.x, 380, 3 * px); near(f.y, 420, 3 * px); near(f.size, size, size * .12); } });
test('a tilted phone still finds it', () => { for (const turn of [.12, -.2]) assert.ok(Finder(room({ px: 3, turn }).out, W, H), 'turned by ' + turn); });
test('an empty room or plain noise is not a QR code', () => { assert.equal(Finder(room().out, W, H), null); assert.equal(Finder(room({ noise: 160 }).out, W, H), null); });
