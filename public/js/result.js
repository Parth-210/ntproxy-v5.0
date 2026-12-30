// What a scan led to. Everything shown comes from the saved record.
const Result = (() => {
  const { el } = NT;
  const T = {
    present: ['ok', 'check', "You're marked present"], already: ['ok', 'check', "You're already marked present"],
    absent: ['no', 'x', 'Marked absent by your professor', 'Your scan was kept in the history. Speak to your professor if this is wrong.'],
    'not-listed': ['no', 'x', "You're not on this class list", 'Ask your professor to add your roll number.'],
    refused: ['no', 'x', 'Your request was not approved', 'Were you in class? Speak to your professor.'],
    closed: ['no', 'x', 'This session is closed', 'Your professor can still mark you by hand.'],
    late: ['no', 'x', 'That took too long', 'Scan the QR code on the screen again.'],
    gone: ['again', 'scan', 'That session was cancelled', 'Still in class? Scan the QR code on the screen.'],
    old: ['no', 'x', 'That code has changed', 'Scan the QR code that is on the screen now.']
  };
  // Confetti bursts out of the tick, only for a scan that has just been counted. It draws on its own layer and removes itself.
  function confetti(tick) {
    if (!tick.isConnected || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const c = el('canvas.confetti', { 'aria-hidden': 'true' }), g = c.getContext('2d'), W = innerWidth, H = innerHeight, k = Math.min(2, devicePixelRatio || 1), at = tick.getBoundingClientRect(), any = (a, b) => a + Math.random() * (b - a), root = document.documentElement;
    const colours = ['#2a9fe0', '#2a9fe0', '#6cc5ef', root.dataset.theme === 'dark' ? '#ffffff' : '#023047', '#23b67a', '#ffb703', '#ff6b6b']; c.width = W * k; c.height = H * k; g.scale(k, k); (tick.closest('dialog') || document.body).append(c);
    let bits = Array.from({ length: root.classList.contains('lite') ? 45 : 110 }, (_, i) => { const a = any(-2.72, -.42), v = any(330, 920); return { x: at.x + at.width / 2, y: at.y + at.height / 2, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v, w: any(6, 10), h: any(8, 15), dot: i % 4 === 0, c: colours[i % 7], r: any(0, 6), vr: any(-7, 7), f: any(0, 6), vf: any(6, 13), sway: any(12, 42), t: 0 }; }), last = performance.now();
    const began = last; requestAnimationFrame(function draw(now) {
      const d = Math.max(0, Math.min(.034, (now - last) / 1000)), slow = Math.exp(-1.9 * d); last = now; g.clearRect(0, 0, W, H);
      for (const b of bits) { b.t += d; b.vx *= slow; b.vy = b.vy * slow + 640 * d; b.x += (b.vx + Math.sin(b.t * 4 + b.f) * b.sway) * d; b.y += b.vy * d; b.r += b.vr * d; b.f += b.vf * d; g.save(); g.globalAlpha = Math.max(0, Math.min(1, (3 - b.t) / .6)); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.f)); g.fillStyle = b.c; g.beginPath(); if (b.dot) g.arc(0, 0, b.w / 2, 0, 7); else g.rect(-b.w / 2, -b.h / 2, b.w, b.h); g.fill(); g.restore(); }
      bits = bits.filter(b => b.t < 3 && b.y < H + 20); if (bits.length && now - began < 5000) requestAnimationFrame(draw); else c.remove();
    });
  }
  // Perfect attendance: every session so far, from the first one. The student's list may arrive a moment after the result.
  const perfect = c => c.held > 0 && c.present === c.held;
  const show = (into, r, more, classes) => {
    const [kind, ic, title, own] = T[r.result] || T.closed, sub = r.ask ? 'Stay seated. Ask to be added, and you can be marked present for this session too.' : r.joined && r.result === 'present' ? `You joined ${r.class}` : own; if (['not-listed', 'closed', 'late', 'gone'].includes(r.result)) NT.note(`${title}${r.class ? ': ' + r.class : ''}`); navigator.vibrate?.(r.result === 'present' ? [40, 70, 90] : kind === 'no' ? 260 : 40); // two taps, one tap, or one long buzz
    into.classList.remove('fresh'); void into.offsetWidth; into.classList.add('fresh', 'landed'); into.replaceChildren(el(`span.badge.${kind}`, { svg: ic }), el('h1', title), ...[sub && el('p.sub', sub), r.class && el('div.panel.facts', [['Class', r.class], ['Professor', r.professor], r.name && ['Student', `${r.name}, ${r.roll}`], r.at && ['Time', NT.when(r.at)]].filter(Boolean).map(([k, v]) => el('div', el('span.mut', k), el('b', v)))), more].flat().filter(Boolean)); if (r.result === 'present') setTimeout(confetti, into.closest('.drawn') ? 700 : 280, into.querySelector('.badge'));
    const h = into.querySelector('h1'); if (classes) classes.then(l => { const c = l.find(c => c.id === r.room); if (c && perfect(c) && h.isConnected) h.after(el('p.run.star', { svg: 'star' }, `Perfect so far, ${c.present} of ${c.held}`)); }, () => {});
  };
  // Marked just now: a ring runs around Done, and when it is full Attendance opens by itself. A touch stops it, and so does a list that did not load.
  const WAIT = 2500;
  function onward(btn, area, ready, go) {
    const g = 5, w = btn.offsetWidth + 2 * g, h = btn.offsetHeight + 2 * g, r = h / 2 - 1.5, make = (n, a) => { const x = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) x.setAttribute(k, a[k]); return x; };
    const d = `M${w / 2} 1.5H${w - 1.5 - r}a${r} ${r} 0 0 1 0 ${2 * r}H${1.5 + r}a${r} ${r} 0 0 1 0 ${-2 * r}Z`, ring = make('svg', { class: 'ring', width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
    ring.append(make('path', { d }), make('path', { d, pathLength: 1 })); btn.style.position = 'relative'; btn.append(ring);
    let held = false; const stop = () => { held = true; ring.remove(); }; area.onpointerdown = stop;
    Promise.all([ready, new Promise(r => setTimeout(r, WAIT))]).then(() => { if (held || !btn.isConnected || document.hidden) return stop(); go(); }, stop);
  }
  return Object.assign(show, { perfect, onward, confetti });
})();
