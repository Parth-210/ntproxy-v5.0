// Finds a QR code that is still too small to read, by the three square rings in its corners, so the camera can zoom in on it.
// Takes RGBA pixels. Returns the middle and the width of the code in pixels, or null.
// It runs beside the page, on its own thread, so the camera, the reading and the movement never wait for it.
const Finder = (() => {
  const like = (r, m) => { for (let i = 0; i < 5; i++) { const want = i === 2 ? 3 * m : m; if (Math.abs(r[i] - want) > (i === 2 ? 1.1 : .75) * m + .6) return false; } return true; };
  return (px, w, h) => {
    const row = new Uint8Array(w), span = Math.max(24, w >> 3), side = span >> 1, at = i => (px[i] * 77 + px[i + 1] * 151 + px[i + 2] * 28) >> 8;
    // The same ring, read downwards or across through a point. Gives its middle.
    const through = (x, y, m, cut, tall) => {
      const from = tall ? y : x, end = tall ? h : w, base = tall ? x : y * w, by = tall ? w : 1; if (x < 0 || y < 0 || x >= w || y >= h) return null;
      const dark = v => at(4 * (base + v * by)) < cut; if (!dark(from)) return null; const r = [0, 0, 0, 0, 0], most = 5 * m + 3; let a = from, b = from + 1;
      while (a >= 0 && r[2] < most && dark(a)) { r[2]++; a--; } while (a >= 0 && r[1] < most && !dark(a)) { r[1]++; a--; } while (a >= 0 && r[0] < most && dark(a)) { r[0]++; a--; }
      const top = a + r[0] + r[1] + 1; let mid = b - top; while (b < end && mid < most && dark(b)) { b++; mid++; } r[2] = mid; while (b < end && r[3] < most && !dark(b)) { r[3]++; b++; } while (b < end && r[4] < most && dark(b)) { r[4]++; b++; }
      const one = (r[0] + r[1] + r[2] + r[3] + r[4]) / 7; return Math.abs(one - m) < .3 * m + .35 && like(r, one) ? top + mid / 2 : null;
    };
    // Grain can look like a ring along one line, but not along six.
    const sure = (x, y, m, cut) => [-.8, 0, .8].every(d => through(Math.floor(x), Math.floor(y + d * m), m, cut, false) !== null && through(Math.floor(x + d * m), Math.floor(y), m, cut, true) !== null);
    const rings = [];
    // Every third row is enough, because the middle of a ring is three squares tall.
    for (let y = 1; y < h; y += 3) {
      for (let x = 0, p = 4 * y * w; x < w; x++, p += 4) row[x] = at(p);
      // Dark or light is judged against the pixels around it, because a projector is bright and the room is not. Camera grain is not enough to count as dark.
      let sum = 0, n = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0, r4 = 0, now = 0, len = 0, cut = 0; for (; n < side && n < w; n++) sum += row[n];
      for (let x = 0; x <= w; x++) {
        let d = 1 - now; if (x < w) { if (x + side < w) { sum += row[x + side]; n++; } if (x - side - 1 >= 0) { sum -= row[x - side - 1]; n--; } const mean = sum / n; cut = mean * .86 < mean - 22 ? mean * .86 : mean - 22; d = row[x] < cut ? 1 : 0; } if (d === now) { len++; continue; }
        r0 = r1; r1 = r2; r2 = r3; r3 = r4; r4 = len; len = 1; now = d; if (d || !r0) continue; // a ring ends where dark turns light
        const m = (r0 + r1 + r2 + r3 + r4) / 7; if (m < 1.2 || m > w / 24 || r2 < 1.7 * m || r2 > 4.7 * m || !like([r0, r1, r2, r3, r4], m)) continue;
        const cx = x - r4 - r3 - r2 / 2, cy = through(Math.floor(cx), y, m, cut, true); if (cy === null || !sure(cx, cy, m, cut)) continue;
        const same = rings.find(q => Math.abs(q.x - cx) < 2.5 * m && Math.abs(q.y - cy) < 2.5 * m); if (same) { same.n++; same.x += (cx - same.x) / same.n; same.y += (cy - same.y) / same.n; same.m += (m - same.m) / same.n; } else if (rings.length < 40) rings.push({ x: cx, y: cy, m, n: 1 });
      }
    }
    // Three rings of one size, at the corners of a square.
    let best = null;
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) for (let k = j + 1; k < rings.length; k++) {
      const t = [rings[i], rings[j], rings[k]], ms = t.map(q => q.m), m = (ms[0] + ms[1] + ms[2]) / 3; if (Math.max(...ms) > 1.3 * Math.min(...ms) + .4 || t[0].n + t[1].n + t[2].n < 2 * m) continue;
      const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), s = [[d(t[0], t[1]), 0, 1], [d(t[1], t[2]), 1, 2], [d(t[0], t[2]), 0, 2]].sort((a, b) => a[0] - b[0]), [a, b, c] = s.map(q => q[0]);
      if (a < 11 * m || b > 75 * m || b > 1.35 * a || Math.abs(c / Math.hypot(a, b) - 1) > .14) continue;
      const off = Math.abs(b / a - 1) + Math.abs(c / Math.hypot(a, b) - 1) - .02 * Math.min(10, t[0].n + t[1].n + t[2].n); if (!best || off < best.off) best = { off, x: (t[s[2][1]].x + t[s[2][2]].x) / 2, y: (t[s[2][1]].y + t[s[2][2]].y) / 2, size: (a + b) / 2 + 7 * m };
    }
    return best && { x: best.x, y: best.y, size: best.size };
  };
})();
if (typeof module !== 'undefined') module.exports = Finder;
else { let c, g; onmessage = ({ data: d }) => {
  let px = d.px; if (d.pic) { if (!c) { c = new OffscreenCanvas(1, 1); g = c.getContext('2d', { willReadFrequently: true }); } c.width = d.w; c.height = d.h; g.drawImage(d.pic, 0, 0, d.w, d.h); d.pic.close(); px = g.getImageData(0, 0, d.w, d.h).data; }
  let hot = 0, lit = 0, all = 0; for (let i = 1; i < px.length; i += 64) { all++; if (px[i] > 235) { lit++; if (px[i] > 251) hot++; } }
  postMessage({ f: Finder(px, d.w, d.h), hot: hot / all, lit: lit / all }); // how much of the picture is burnt out to white, and how much is so bright that it may be
}; }
