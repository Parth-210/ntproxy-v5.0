// Behind the projector's password, while the class waits: a wall of QR squares, a snake that plays by itself, and the time.
// Only the squares that changed are drawn again, so it stays light on an old classroom computer.
(() => {
  const { api, el, $ } = NT, host = $('#p-code'); if (location.pathname === '/practice' || /^#[0-9a-f-]{36}$/i.test(location.hash)) return;
  const cv = el('canvas', { id: 'wall', 'aria-hidden': 'true' }), say = el('canvas', { id: 'wall-say', role: 'img', hidden: true }), c = cv.getContext('2d'), T = $('#code'), still = matchMedia('(prefers-reduced-motion:reduce)'); host.prepend(cv, say);
  const DIGIT = ['111101101101111', '010110010010111', '111001111100111', '111001011001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'], LETTER = { M: '1000111011101011000110001', K: '101101110101101', O: '010101101101010', S: '011100010001110', T: '111010010010010', U: '101101101101111', D: '110101101101110', E: '111100110100111', N: '10011101101110011001', P: '110101110100100', R: '110101110101101', A: '010101111101101', Y: '101101010010010', ' ': '0000000000', ':': '01010' }, SKY = 2, INK = 1, STEPS = 40, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let W, H, s, X = 0, Y, ox, oy, strip, shut, base, speed, lit, goal, seen, art, theme, slow = false, on = false, tick = 0, hot, today = 0;
  const pick = n => Math.random() * n | 0, at = (x, y) => y * X + x, square = col => { const k = document.createElement('canvas'), g = k.getContext('2d'), a = Math.max(2, Math.round(s * .84)); k.width = k.height = a; g.fillStyle = col; g.beginPath(); g.roundRect ? g.roundRect(0, 0, a, a, a * .24) : g.rect(0, 0, a, a); g.fill(); return k; };

  /* Where things may go: never behind the login or the buttons. */
  function fit() {
    if (host.hidden) return; const w = innerWidth, h = innerHeight, moved = w !== W || h !== H;
    if (moved) {
      W = w; H = h; cv.width = w; cv.height = h; s = Math.max(12, Math.round(h / 42)); X = Math.ceil(w / s) + 1; X -= 1 - X % 2; Y = Math.ceil(h / s); ox = Math.round((w - X * s) / 2); oy = Math.round((h - Y * s) / 2);
      base = Float32Array.from({ length: X * Y }, () => Math.random() < .42 ? 1 : 0); speed = Float32Array.from({ length: X * Y }, () => .05 + Math.random() * .16); lit = new Float32Array(X * Y); art = null;
      snake = Array.from({ length: 7 }, (_, i) => [8 - i, 6]); dir = [1, 0]; grow = shed = 0; rings = [];
    }
    shut = new Uint8Array(X * Y); const block = (e, p) => { const r = e.getBoundingClientRect(); if (r.width) for (let y = Math.max(0, Math.floor((r.top - p - oy) / s)); y < Math.min(Y, (r.bottom + p - oy) / s); y++) for (let x = Math.max(0, Math.floor((r.left - p - ox) / s)); x < Math.min(X, (r.right + p - ox) / s); x++) shut[at(x, y)] = 1; };
    block(host.querySelector('main'), s * .8); block(host.querySelector('.corner'), 4); block($('#pin'), 4);
    // The time goes under the login and the number of students above it, each when there is room.
    const l = host.querySelector('.corner').getBoundingClientRect().bottom, u = Math.max(4, Math.round(s * .31));
    const m = host.querySelector('main').getBoundingClientRect(), open = row => { for (let y = row; y < row + 5; y++) for (let x = (X >> 1) - 9; x < (X >> 1) + 10; x++) shut[at(x, y)] = 0; };
    strip = Y - 8; if (m.bottom > oy + strip * s - 4 || !$('#pin').hidden) strip = 0; else open(strip);
    say.hidden = !today || m.top - l < u * 5 + s * 1.6; if (!say.hidden) { line(u); say.style.top = Math.round((l + m.top - u * 5) / 2) + 'px'; block(say, s * .8); }
    seen = new Int16Array(X * Y).fill(-1); hot = new Set(); c.clearRect(0, 0, W, H); word = null; if (!food || moved || shut[at(...food)]) place();
  }
  const free = (x, y) => x > 0 && y > 0 && x < X - 1 && y < Y - 1 && !shut[at(x, y)] && !(Math.abs(x - X / 2) < 13 && strip && y >= strip - 1);

  /* The snake */
  let snake = [], dir, food, grow, shed, rings = [];
  const place = () => { for (let i = 0; i < 400; i++) { food = [pick(X), pick(Y)]; if (free(...food) && !snake.some(p => p[0] === food[0] && p[1] === food[1])) return; } };
  // The shortest way to the blue square, going straight where it can.
  function way() {
    const busy = new Uint8Array(X * Y), from = new Int32Array(X * Y).fill(-1), end = at(...food), q = [snake[0]]; for (const p of snake.slice(0, -1)) busy[at(...p)] = 1; from[at(...snake[0])] = -2;
    for (let h = 0; h < q.length; h++) {
      const [x, y] = q[h]; if (at(x, y) === end) { let k = end, p = k; while (from[k] !== -2) { p = k; k = from[k]; } return [p % X - snake[0][0], Math.floor(p / X) - snake[0][1]]; }
      for (const d of [dir, ...DIRS]) { const a = x + d[0], b = y + d[1]; if (free(a, b) && !busy[at(a, b)] && from[at(a, b)] === -1) { from[at(a, b)] = at(x, y); q.push([a, b]); } }
    }
    return DIRS.find(d => { const a = snake[0][0] + d[0], b = snake[0][1] + d[1]; return free(a, b) && !busy[at(a, b)]; });
  }
  function step(t) {
    const d = way(); if (!d) { snake = snake.slice(0, 4); if (!free(...snake[0])) { fit.lost = (fit.lost || 0) + 1; do snake = [[1 + pick(X - 2), 1 + pick(Y - 2)]]; while (!free(...snake[0]) && fit.lost++ < 400); grow = 6; } return place(); }
    dir = d; snake.unshift([snake[0][0] + d[0], snake[0][1] + d[1]]);
    if (snake[0][0] === food[0] && snake[0][1] === food[1]) { rings.push([...food, t, 12, .3, 1.4]); grow += 2; if (snake.length > 36) { shed = 1; grow = 0; } place(); }
    if (grow) grow--; else snake.pop(); if (shed) { if (snake.length > 8) snake.pop(); else shed = 0; }
  }

  /* Words in squares: how wide they are, and each square of them. */
  const glyph = k => LETTER[k] || DIGIT[k], wide = text => [...text].reduce((a, k) => a + glyph(k).length / 5 + 1, -1);
  const each = (text, x, f) => { for (const k of text) { const g = glyph(k), w = g.length / 5; [...g].forEach((v, i) => { if (v === '1') f(x + i % w, i / w | 0, k); }); x += w + 1; } };
  // How many students were marked present today, once that is more than 100, on one line above the login.
  function line(u) {
    const text = today + ' STUDENTS MARKED TODAY', d = Math.min(3, devicePixelRatio || 1), g = say.getContext('2d'), p = Math.max(1, u * .16); say.width = wide(text) * u * d; say.height = 5 * u * d; say.style.width = wide(text) * u + 'px'; say.setAttribute('aria-label', today + ' students marked today');
    g.scale(d, d); g.fillStyle = document.documentElement.dataset.theme === 'dark' ? '#fff' : '#023047'; each(text, 0, (x, y, k) => { g.globalAlpha = k > '9' ? .55 : .9; g.beginPath(); g.roundRect ? g.roundRect(x * u, y * u, u - p, u - p, u * .2) : g.rect(x * u, y * u, u - p, u - p); g.fill(); });
  }
  let word; const clock = () => { const d = new Date(); return (d.getHours() + 11) % 12 + 1 + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function write() { const now = clock(); if (word === now) return; word = now; goal = new Uint8Array(X * Y); if (strip) each(now, (X - wide(now)) / 2, (x, y) => { goal[at(x, strip + y)] = 1; }); }
  const count = () => { if (!host.hidden && !document.hidden) api('/today').then(r => { const n = r.present || 0; if (n !== today) { today = n; fit(); } }, () => {}); };

  const put = (x, y, a, col) => { const i = at(x, y), v = Math.round(Math.min(1, a) * STEPS) * 3 + col; if (seen[i] === v) return; seen[i] = v; const X0 = ox + x * s, Y0 = oy + y * s, g = (s - art[1].width) >> 1; c.clearRect(X0, Y0, s, s); if (v > 2) { c.globalAlpha = Math.round(a * STEPS) / STEPS; c.drawImage(art[col], X0 + g, Y0 + g); } };
  let last = 0, beat = 0, calm = 1, cost = 0, frames = 0;
  function draw(ms) {
    if (!on) return; const quiet = still.matches || slow; if (quiet) setTimeout(() => requestAnimationFrame(draw), 1000); else requestAnimationFrame(draw); if (!quiet && ms - last < 38) return;
    const began = performance.now(), gap = ms - last; last = ms; const t = ms / 1000, look = document.documentElement.dataset.theme === 'dark'; if (!art || theme !== look) { if (!say.hidden) line(Math.max(4, Math.round(s * .31))); theme = look; const sky = square('#2a9fe0'); art = [sky, square(look ? '#fff' : '#023047'), sky]; seen.fill(-1); }
    write(); calm += ((T.value ? 0 : 1) - calm) * .12; if (!quiet && !T.value && t - beat > .085) { beat = t; step(t); } rings = rings.filter(r => t - r[2] < r[5]);
    const over = new Map(); if (!quiet) { over.set(at(...food), [(.25 + .75 * calm) * (.8 + .2 * Math.sin(t * 5)), SKY]); snake.forEach((p, i) => over.set(at(...p), [(.25 + .75 * calm) * (i ? .72 - .5 * i / snake.length : .95), INK])); }
    // The slow drift is spread over eight pictures. Only what really moves is worked out every time.
    tick = (tick + 1) % 8; const all = quiet || rings.length || seen[0] === -1, left = hot; hot = over;
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
      const i = at(x, y); if (!all && (i + y) % 8 !== tick && !over.has(i) && !left.has(i) && seen[i] !== -1 && (goal[i] ? lit[i] > .99 : lit[i] < .02)) continue; const o = over.get(i); if (o) { put(x, y, o[0], o[1]); continue; } if (shut[i]) { put(x, y, 0, 0); continue; }
      let a = base[i] && (look ? .07 : .05) * (1 + .9 * Math.sin(x * .16 + y * .11 - (quiet ? 0 : t * .7)) * Math.sin(y * .19 - (quiet ? 0 : t * .4))), col = INK;
      for (const r of rings) { const d = Math.abs(Math.hypot(x - r[0], y - r[1]) - (t - r[2]) * r[3]); if (d < (r[3] > 20 ? 2.2 : 1.1)) { a += r[4] * (1 - (t - r[2]) / r[5]); col = SKY; } }
      if (goal[i] || lit[i] > .02) { lit[i] = quiet || Math.abs(goal[i] - lit[i]) < .01 ? goal[i] : lit[i] + (goal[i] - lit[i]) * speed[i]; const b = lit[i] * (look ? .82 : .68); if (b > a) { a = b; col = INK; } }
      put(x, y, a, col);
    }
    c.globalAlpha = 1;
    // A computer that can't keep up gets the same picture without movement.
    if (!quiet && gap < 1000 && !document.hidden) { cost += Math.max(performance.now() - began, gap > 90 ? 40 : 0); if (++frames === 100) { if (cost / frames > 14) { slow = true; seen.fill(-1); } cost = frames = 0; } }
  }
  T.addEventListener('input', () => { if (!on || slow || still.matches) return; const r = T.getBoundingClientRect(); rings.push([(r.left + r.width / 2 - ox) / s, (r.top + r.height / 2 - oy) / s, performance.now() / 1000, 34, .13, 1.6]); });
  // It runs only while the password is on screen, so it never costs anything during a class.
  function turn() { const now = !host.hidden; if (now) fit(); if (now === on) return; on = now; if (on) { last = performance.now(); count(); requestAnimationFrame(draw); } }
  new MutationObserver(turn).observe(host, { attributes: true, attributeFilter: ['hidden', 'class'] }); new MutationObserver(turn).observe($('#pin'), { attributes: true, attributeFilter: ['hidden'] }); new ResizeObserver(turn).observe(host.querySelector('main')); addEventListener('resize', turn);
  addEventListener('visibilitychange', count); setInterval(count, 120e3); turn();
})();
