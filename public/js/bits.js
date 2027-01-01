// The squares on the scanner. They drift around the edges, make a face while there is nothing to scan, follow a finger, frame a QR
// code that was read, and turn into the tick. They only decorate: reading and sending a code never wait for them.
// Drawn beside the page on their own thread where the phone can do that, so they and the reading don't slow each other down.
const Squares = (g, W, H, k, lite) => {
  const N = lite ? 44 : 110, GAP = lite ? 30 : 12, any = (a, b) => a + Math.random() * (b - a), sky = ['#6cc5ef', '#6cc5ef', '#2a9fe0', '#ffffff', '#b5e0f8'], next = self.requestAnimationFrame ? f => requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);
  const P = Array.from({ length: N }, (_, i) => { const a = any(0, 6.28); return { i, a, r: any(.86, 1.3), w: any(.05, .16) * (i % 2 ? 1 : -1), p: any(0, 6.28), s: any(5, 10), c: sky[i % 5], x: W / 2 + Math.cos(a) * W * .7, y: H * .44 + Math.sin(a) * H * .6, vx: 0, vy: 0 }; });
  const FACE = []; ['..11....11..', '..11....11..', '..11....11..', '............', '.1........1.', '.11......11.', '..11111111..', '....1111....'].forEach((l, y) => [...l].forEach((c, x) => c === '1' && FACE.push([x - 5.5, y - 3.5])));
  const SAD = FACE.map(([x, y]) => [x, y > 0 ? 4 - y : y]); // the mouth turned over: scanning can't mark this student
  const TICK = [], thick = lite ? [0] : [-1, 0, 1]; for (let i = 0; i < 10; i++) for (const t of thick) TICK.push([i * .5 - 6, i * .5 - .5 + t]); for (let i = 0; i < 19; i++) for (const t of thick) TICK.push([i * .5 - 1.5, 4 - i * .5 + t]);
  let mode = 'search', lock = null, tick = null, work = null, R = lite ? 30 : 72, touch = null, last = 0, off = false, line = null, turned = false;
  const fit = () => { g.setTransform(k, 0, 0, k, 0, 0); line = g.createLinearGradient(0, 0, W, 0); for (const [at, a] of [[.08, 0], [.5, .95], [.92, 0]]) line.addColorStop(at, `rgba(160,220,248,${a})`); }; fit();
  const side = (i, n) => { const f = i / n * 4, s = Math.floor(f) % 4, a = lock[s], b = lock[(s + 1) % 4], t = f - Math.floor(f); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  function draw(now) {
    if (off) return; next(draw); if (now - last < GAP) return; const steps = Math.min(4, Math.max(1, Math.round((now - last) / 16.7))), T = now / 1000; last = now; g.clearRect(0, 0, W, H);
    const how = tick ? 'tick' : lock ? 'lock' : work ? 'work' : mode, beam = H * .44 + Math.sin(T * 2.856) * H * .25; if (how === 'search') { g.globalAlpha = 1; g.fillStyle = line; g.fillRect(0, beam - 1.25, W, 2.5); }
    for (const p of P) {
      let x, y, pull = .012, keep = .88, a = .5, s = p.s, c = p.c;
      if (how === 'lock') { [x, y] = side(p.i, N); pull = .34; keep = .56; a = 1; s = p.i % 2 ? 11 : 8; c = p.i % 4 ? '#2a9fe0' : '#0a6da9'; }
      else if (how === 'tick' && (turned ? N - 1 - p.i : p.i) < TICK.length) { const t = TICK[turned ? N - 1 - p.i : p.i], u = tick.s; x = tick.x + t[0] * u; y = tick.y + t[1] * u; pull = .13; keep = .7; a = 1; s = u * (lite ? 1.6 : .95); c = '#ffffff'; }
      // Still being decided: two rings of squares around the clock, and a light that keeps going round.
      else if (how === 'work' && p.i < R) { const n = p.i % 2, w = p.i / R * 6.283, at = ((p.i / R - T * (n ? .3 : .42)) % 1 + 1) % 1, o = work.r * (n ? 1 : .8) + Math.sin(T * 2 + w * 2) * 2.5; x = work.x + Math.cos(w) * o; y = work.y + Math.sin(w) * o; pull = .1; keep = .74; a = .22 + .78 * at * at; s = (lite ? 7 : 5) + at * at * 4; c = at > .8 ? '#ffffff' : '#6cc5ef'; }
      else if ((how === 'wait' || how === 'sad') && p.i < 2 * FACE.length) { const t = (how === 'sad' ? SAD : FACE)[p.i % FACE.length], u = Math.min(W, 430) * .038, wink = t[1] < 0 && T % 3.4 < .16; x = W / 2 + t[0] * u + Math.sin(T * 1.1) * 7; y = H * .42 + (wink ? -2.5 : t[1]) * u + Math.sin(T * 1.6) * 6; pull = .045; keep = .8; a = .95; s = u * .9; }
      else { const w = p.a + T * p.w; x = W / 2 + Math.cos(w) * W * .47 * p.r; y = H * .44 + Math.sin(w) * H * .36 * p.r + Math.sin(T + p.p) * 10; if (how === 'search') { const near = Math.max(0, 1 - Math.abs(p.y - beam) / 70); a = .42 + near * .58; s *= 1 + near * .4; } else if (how === 'tick' || how === 'work') a = .3; }
      if (touch && (how === 'wait' || how === 'sad' || how === 'rest' || how === 'search') && Math.hypot(touch.x - p.x, touch.y - p.y) < 190) { const w = p.p * 8 + T * 3, o = 22 + p.i % 5 * 11; x = touch.x + Math.cos(w) * o; y = touch.y + Math.sin(w) * o; pull = .07; a = 1; }
      for (let i = 0; i < steps; i++) { p.vx = (p.vx + (x - p.x) * pull) * keep; p.vy = (p.vy + (y - p.y) * pull) * keep; p.x += p.vx; p.y += p.vy; }
      g.globalAlpha = a; g.fillStyle = c; g.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
  }
  next(draw);
  // From the frame, its left side becomes the short stroke of the tick and its right side the long one, so nothing crosses.
  return m => { if (m.mode) mode = m.mode; if ('lock' in m) lock = m.lock; if ('tick' in m) { if (!tick) turned = !!lock && !work; tick = m.tick; } if ('work' in m) work = m.work; if ('touch' in m) touch = m.touch; if (m.size) { [W, H] = m.size; g.canvas.width = W * k; g.canvas.height = H * k; fit(); } if (m.end) off = true; };
};
if (typeof document === 'undefined') { let tell; onmessage = ({ data: m }) => { if (m.canvas) tell = Squares(m.canvas.getContext('2d'), ...m.at); else tell?.(m); }; }
else window.Bits = (box, lite) => {
  const c = NT.el('canvas.bits', { 'aria-hidden': 'true' }), W = innerWidth, H = innerHeight, k = lite ? 1 : Math.min(1.5, devicePixelRatio || 1); c.width = W * k; c.height = H * k;
  let w = null, tell, spot = null, held = 0, busy = false;
  try { const o = c.transferControlToOffscreen(); w = new Worker('/js/bits.js'); w.postMessage({ canvas: o, at: [W, H, k, lite] }, [o]); tell = m => w.postMessage(m); w.onerror = () => c.remove(); }
  catch { if (w || !c.getContext) return null; const g = c.getContext('2d'); if (!g) return null; tell = Squares(g, W, H, k, lite); }
  const place = () => { if (!spot?.isConnected) return; const r = spot.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; tell(busy ? { work: { x, y, r: r.width * .62 } } : { tick: { x, y, s: r.width / 13 } }); }, size = () => { tell({ size: [innerWidth, innerHeight] }); place(); }; addEventListener('resize', size);
  const at = e => tell({ touch: e && { x: e.clientX, y: e.clientY } }); for (const n of ['pointerdown', 'pointermove']) box.addEventListener(n, e => { if (e.isPrimary && e.buttons) at(e); }); for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => at(null));
  return { c, mode: mode => tell({ mode }), lock(lock) { held = lock ? performance.now() : 0; tell({ lock }); },
    // The frame around the code stays just long enough to be seen. tick says how long that still takes, so the words can wait for it.
    rest() { spot = null; busy = false; tell({ lock: null, tick: null, work: null, mode: 'rest' }); },
    work(el) { busy = true; spot = el; place(); },
    tick(el) { const stay = held && !busy ? Math.max(0, 260 - (performance.now() - held)) : 0; setTimeout(() => { busy = false; spot = el; place(); setTimeout(place, 420); }, stay); return held && !busy ? stay : null; },
    end() { removeEventListener('resize', size); c.classList.add('bye'); setTimeout(() => { tell({ end: 1 }); w?.terminate(); c.remove(); }, 260); } };
};
