(() => {
  const { api, el, icon, $, when } = NT, main = $('#main'), tabs = $('#tabs'); let me, cam = null, bits = null, page, turn = 0, waiting, known, knownAt = 0;
  const stop = () => { if (cam) { cam.off = true; cam.stream?.getTracks().forEach(t => t.stop()); } cam = null; };
  const clear = () => { bits?.end(); bits = null; };
  // Signed in without a passkey: everything can be seen, but a scan can't mark them, and every page says so.
  const locked = () => me?.kind === 'setup', WHY = () => (me.asked ? ['Passkey reset requested', "Scanning can't mark you present until it is approved. Your professor still can."] : [me.next === 'passkey' ? 'Use your passkey' : 'Set up your passkey', "Scanning can't mark you present until then. Your professor still can."]), toKey = kind => el('button.' + kind, { onclick: () => location.assign('/#setup') }, me.next === 'passkey' ? 'Use passkey' : 'Set up passkey');
  const nokey = () => (locked() ? el('div.nokey', { role: 'status' }, el('i', { svg: 'finger' }), el('div', el('b', WHY()[0]), el('p', WHY()[1])), me.asked ? '' : toKey('btn')) : '');
  const pages = { scan: ['Scan', scan, 'scan'], classes: ['Attendance', classes, 'chart'] };
  const enter = () => { main.classList.remove('fresh'); void main.offsetWidth; main.classList.add('fresh'); };

  /* How screens move. Only position and fading change, which a phone draws cheaply, and nothing ever waits for a movement to end. */
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), EASE = 'cubic-bezier(.32,.72,0,1)', MS = 340, WEEK = 7 * 86400e3, root = document.documentElement;
  const dim = el('div', { id: 'dim' }), detail = el('section', { id: 'detail', 'aria-label': 'Class' }), shade = el('div', { id: 'shade' }), sheet = el('div.sheet', { id: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Scan result', tabindex: -1 }), glide = el('i', { id: 'glide' });
  main.after(dim, detail); document.body.append(shade, sheet); detail.inert = sheet.inert = true;
  // A phone that struggles to keep up gets the light look: less moving at once and less confetti. Checked again after a week.
  let lite = Number(NT.saved('nt-lite')) > Date.now() - WEEK || navigator.deviceMemory <= 2, slow = 0; const look = () => root.classList.toggle('lite', lite); look();
  function watch() { if (lite || calm.matches) return; const a = []; let p = performance.now(); const end = p + MS, g = n => { a.push(n - p); p = n; if (n < end) return requestAnimationFrame(g); a.sort((x, y) => x - y); if (document.hidden) return; slow = a[a.length >> 1] > 24 || a.length < 9 ? slow + 1 : 0; if (slow > 1) { lite = true; NT.saved('nt-lite', String(Date.now())); look(); } }; requestAnimationFrame(g); }
  const go = (n, to, ms) => { n.style.transition = ms && !calm.matches ? `transform ${ms}ms ${EASE},opacity ${ms}ms ${EASE}` : 'none'; Object.assign(n.style, to); };
  // The phone's own Back closes whatever is open on top.
  let layer = null, leaving = false; history.scrollRestoration = 'manual'; if (history.state?.nt) history.replaceState(null, '');
  const over = close => { layer = close; if (!leaving) history.pushState({ nt: 1 }, ''); };
  const leave = ms => { if (!layer) return; const c = layer; layer = null; if (!leaving && history.state?.nt) { leaving = true; history.back(); } c(ms); };
  addEventListener('popstate', e => { if (leaving) { leaving = false; if (layer) history.pushState({ nt: 1 }, ''); } else if (layer) { const c = layer; layer = null; c(e.hasUAVisualTransition ? 0 : MS); } });
  // A class comes in from the right. x: 1 is off the screen, 0 is open.
  let off; const slide = (x, ms) => { go(detail, { transform: `translate3d(${100 * x}%,0,0)` }, ms); go(main, { transform: lite || x === 1 && !ms ? '' : `translate3d(${-24 * (1 - x)}%,0,0)` }, ms); go(dim, { opacity: 1 - x }, ms); };
  function push(close) { clearTimeout(off); slide(1, 0); detail.style.visibility = 'visible'; detail.scrollTop = 0; detail.classList.remove('down'); detail.inert = false; main.inert = true; void detail.offsetWidth; slide(0, MS); watch(); over(ms => { detail.inert = true; main.inert = false; slide(1, ms); if (ms) watch(); clearTimeout(off); off = setTimeout(() => { detail.style.visibility = 'hidden'; main.style.transform = ''; }, calm.matches ? 0 : ms); close?.(); }); }
  detail.addEventListener('scroll', () => detail.classList.toggle('down', detail.scrollTop > 46), { passive: true });
  // A scan's result comes up from the bottom, or takes the whole screen when the student is present. y: 1 is below the screen, 0 is open.
  let gone, whole = false; const lift = (y, ms) => { go(sheet, whole ? { transform: 'none', opacity: 1 - y } : { transform: `translate3d(0,${105 * y}%,0)`, opacity: 1 }, ms); go(shade, { opacity: 1 - y }, ms); };
  function rise(close, all = false) { clearTimeout(gone); whole = all; for (const n of [sheet, shade]) n.classList.toggle('whole', all); for (const n of [main, tabs, detail]) n.inert = true; sheet.inert = false; lift(1, 0); sheet.style.visibility = shade.style.visibility = 'visible'; void sheet.offsetWidth; lift(0, MS); sheet.focus({ preventScroll: true }); over(ms => { main.inert = tabs.inert = false; sheet.inert = true; lift(1, ms); clearTimeout(gone); gone = setTimeout(() => { sheet.style.visibility = shade.style.visibility = 'hidden'; }, calm.matches ? 0 : ms); close(); }); }
  shade.onclick = () => leave(MS); addEventListener('keydown', e => { if (e.key === 'Escape' && layer) leave(MS); });
  // They follow the finger, and finish at the speed it left with.
  let drag = null, dragged = 0; const roomy = n => n.scrollHeight > n.clientHeight + 1;
  document.addEventListener('pointerdown', e => {
    drag = null; if (e.button || !e.isPrimary || !e.target.closest) return; const q = e.target.closest('dialog[open]:not(.bye)'), b = { x: e.clientX, y: e.clientY, p: [] };
    if (q) { if (e.target !== q && !roomy(q) && !e.target.closest('input,textarea')) drag = { ...b, n: q, size: q.offsetHeight, up: true, move: y => { q.style.animation = 'none'; q.style.transition = 'none'; q.style.transform = `translate3d(0,${100 * y}%,0)`; }, end: shut => { q.style.transition = shut ? '' : `transform .3s ${EASE}`; q.style.transform = ''; if (shut) q.shut(); } }; }
    else if (sheet.contains(e.target)) { if (!whole && !roomy(sheet)) drag = { ...b, n: sheet, size: sheet.offsetHeight, up: true, move: y => lift(y / 1.05, 0), end: (shut, ms) => shut ? leave(ms) : lift(0, MS) }; }
    else if (layer && detail.contains(e.target)) drag = { ...b, n: detail, size: innerWidth, move: x => slide(Math.min(1, x), 0), end: (shut, ms) => shut ? leave(ms) : slide(0, MS) };
  });
  document.addEventListener('pointermove', e => {
    const d = drag; if (!d || !e.isPrimary) return; const x = e.clientX - d.x, y = e.clientY - d.y, along = d.up ? y : x, across = d.up ? x : y;
    if (d.from === undefined) { if (Math.abs(across) > 12 && Math.abs(across) > Math.abs(along)) { drag = null; return; } if (Math.abs(along) < 9 || !d.up && along < 0) return; d.from = along; try { d.n.setPointerCapture(e.pointerId); } catch {} }
    d.p.push([e.timeStamp, along]); if (d.p.length > 6) d.p.shift(); const by = along - d.from; d.move((by < 0 ? d.up ? by * .12 : 0 : by) / d.size);
  });
  const drop = e => { const d = drag; drag = null; if (!d || d.from === undefined) return; dragged = performance.now(); const [t0, a] = d.p[0], [t1, b] = d.p[d.p.length - 1], v = t1 > t0 ? (b - a) / (t1 - t0) : 0, at = (b - d.from) / d.size; d.end(e.type === 'pointerup' && (v > .45 || at > .4 && v > -.2), Math.round(Math.max(140, Math.min(MS, (1 - at) * d.size / Math.max(v, 1.1))))); };
  document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
  document.addEventListener('click', e => { if (performance.now() - dragged < 80) { e.stopPropagation(); e.preventDefault(); } }, true);
  // The highlight glides to the tab that was pressed.
  const pill = move => { const b = tabs.querySelector('[aria-current]'); if (!b) return; glide.classList.toggle('go', !!move); glide.style.width = b.offsetWidth + 'px'; glide.style.transform = `translateX(${b.offsetLeft}px)`; };
  // Large text or a narrow phone: the icons go, so all three names still fit.
  const fit = () => { tabs.classList.remove('tight'); tabs.classList.toggle('tight', tabs.offsetWidth > innerWidth - 8); };
  new ResizeObserver(() => { if (!held) { fit(); pill(); } }).observe(tabs); addEventListener('resize', () => { if (!held) { fit(); pill(); } });
  const choose = k => k === 'classes' && page === k && layer ? leave(MS) : open(k);
  // Hold the highlight and it follows the finger. The page changes only on letting go, so passing over Scan never starts the camera.
  let held = null; const list = () => [...tabs.querySelectorAll('button')].map(b => ({ b, k: b.dataset.p, w: b.offsetWidth, c: b.offsetLeft + b.offsetWidth / 2 }));
  function grab() {
    const h = held; if (!h || h.on) return; clearTimeout(h.timer); h.on = true; h.tabs = list(); h.left = tabs.getBoundingClientRect().left; try { tabs.setPointerCapture(h.id); } catch {}
    const now = h.tabs.find(t => t.k === page); h.at = now.c; glide.classList.remove('go'); tabs.classList.add('held'); let last = performance.now();
    requestAnimationFrame(function follow(t) {
      if (held !== h) return; const l = h.tabs, want = Math.max(l[0].c, Math.min(l[l.length - 1].c, h.x - h.left)); h.at += (want - h.at) * (calm.matches ? 1 : 1 - Math.exp(-Math.max(0, t - last) / 45)); last = t;
      const i = Math.max(1, l.findIndex(x => x.c >= h.at - .01)), a = l[i - 1], b = l[i], f = Math.max(0, Math.min(1, (h.at - a.c) / (b.c - a.c))), w = a.w + (b.w - a.w) * f; glide.style.width = w + 'px'; glide.style.transform = `translateX(${h.at - w / 2}px) scale(1.05,1.1)`;
      const near = l.reduce((m, x) => Math.abs(x.c - want) < Math.abs(m.c - want) ? x : m); if (near !== h.near) { if (h.near) navigator.vibrate?.(8); h.near = near; for (const x of l) x.b.classList.toggle('near', x === near); }
      requestAnimationFrame(follow);
    });
  }
  const letGo = e => { const h = held; held = null; if (!h) return; clearTimeout(h.timer); if (!h.on) return; dragged = performance.now(); tabs.classList.remove('held'); for (const x of h.tabs) x.b.classList.remove('near'); const x = h.x - h.left, to = h.tabs.reduce((m, t) => Math.abs(t.c - x) < Math.abs(m.c - x) ? t : m).k; if (e.type === 'pointerup' && (to !== page || layer)) choose(to); pill(true); };
  tabs.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary || !page) return; held = { id: e.pointerId, x: e.clientX, from: e.clientX, timer: setTimeout(grab, 170) }; });
  tabs.addEventListener('pointermove', e => { if (!held || e.pointerId !== held.id) return; held.x = e.clientX; if (!held.on && Math.abs(held.x - held.from) > 5) grab(); });
  tabs.addEventListener('pointerup', letGo); tabs.addEventListener('pointercancel', letGo); tabs.addEventListener('contextmenu', e => e.preventDefault());

  function open(p) {
    leave(0); stop(); clear(); waiting?.(); waiting = null; turn++; const first = !page; page = p; root.dataset.page = p; if (first) tabs.replaceChildren(glide, ...Object.entries(pages).map(([k, [n, , svg]]) => el('button', { 'data-p': k, onclick: () => choose(k) }, { svg }, el('span', n))));
    for (const b of tabs.querySelectorAll('button')) b.dataset.p === p ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    pill(!first);
    scrollTo(0, 0); pages[p][1](); enter();
  }

  /* Reading the QR, and where it is in the picture: the phone's own reader where it has one, else the bundled library. Harsh: light grey on white is pulled apart first. */
  async function reader(plain) {
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    // The picture, or only its middle when it is enlarged without a real camera zoom.
    const part = (v, by, most, filter = 'none') => { const w = v.videoWidth / by, h = v.videoHeight / by, k = Math.min(1, most / Math.min(w, h)); c.width = w * k; c.height = h * k; g.filter = filter; g.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, c.width, c.height); back = p => [p.x / k + (v.videoWidth - w) / 2, p.y / k + (v.videoHeight - h) / 2]; return c; };
    let back; const plainly = p => [p.x, p.y];
    if (!plain && 'BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats().catch(() => [])).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async (v, by, harsh) => { const own = !harsh && by <= 1, [q] = await d.detect(own ? v : part(v, by, 1080, harsh ? 'brightness(.64) contrast(3)' : 'none')); return q && { text: q.rawValue, at: q.cornerPoints?.map(own ? plainly : back) }; }; }
    // Every other try is on a smaller picture, which takes half the time and is enough unless the code is far away.
    if (!window.jsQR) return null; let quick = false;
    return async (v, by, harsh) => { part(v, by, (quick = !quick) ? 480 : 720); const px = g.getImageData(0, 0, c.width, c.height).data; if (harsh) for (let i = 0; i < px.length; i++) px[i] = (px[i] - 150) * 2.4; const q = jsQR(px, c.width, c.height, { inversionAttempts: 'dontInvert' }), l = q?.location; return q && { text: q.data, at: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map(back) }; };
  }
  /* Zoom: the camera's own where it has one, otherwise the picture is enlarged. Two fingers or the buttons set it, and it is kept
     while the app is open. By itself it only goes closer, to a QR code that is too far away to read, and comes back when that is gone. */
  let zoom = 1, eye = null;
  function zoomer(v, track, view) {
    const cap = track.getCapabilities?.().zoom, unit = cap?.min > 5 ? cap.min : 1, real = cap && cap.max / unit >= 2, max = real ? Math.min(8, cap.max / unit) : 5; // some phones count 100 as no zoom
    let want = false, busy = false, last = 1, now = 1, aim = zoom, seen = 0, quiet = 0, look = performance.now() + 500, run = 0; const z = { by: 1 }, fingers = new Map(); let pinch = null;
    const ask = async () => { want = true; if (busy) return; busy = true; while (want) { want = false; await track.applyConstraints({ advanced: [{ ...(real && { zoom: now * unit }), ...(ev !== null && { exposureCompensation: ev }) }] }).catch(() => {}); } busy = false; };
    // A projector can be so bright that the black squares burn out to white. Then the camera is made darker, a step at a time, until the
    // code can be read, and put back if that did not help. Android can do this; an iPhone sets its own light.
    const lamp = track.getCapabilities?.().exposureCompensation, dark = lamp ? Math.max(-3, lamp.min) : 0; let ev = null, tried = performance.now() + 500, rest = 3000;
    const shade = (hot, lit, t, f) => { z.harsh = hot > .04; if (dark > -.9 || t - tried < (f ? 1500 : 450)) return; if (lit > .04 && (ev || 0) > dark) ev = Math.max(dark, (ev || 0) - 1); else if (ev && !f && t - tried > 1200) { ev = 0; t += rest; rest = Math.min(30000, 2 * rest); } else return; tried = t; ask(); };
    const step = (d, svg, name) => el('button.icon', { type: 'button', svg, 'aria-label': name, onclick: () => { hands(); glide(zoom = Math.min(max, Math.max(1, Math.round(2 * aim) / 2 + d))); } });
    const less = step(-.5, 'minus', 'Zoom out'), more = step(.5, 'plus', 'Zoom in'), much = el('span'), hint = NT.saved('nt-pinch') ? '' : el('p.hint', 'Pinch to zoom'); // said until the student has done it once
    z.box = el('div.zoom', hint, less, much, more);
    const set = n => { now = Math.round(20 * Math.min(max, Math.max(1, n))) / 20; const t = String(Math.round(10 * now) / 10) + '×'; if (much.textContent !== t) { much.textContent = t; less.disabled = now <= 1; more.disabled = now >= max; } if (real) { if (now !== last) { last = now; ask(); } } else { z.by = now; v.style.transform = now > 1 ? `scale(${now})` : ''; } };
    const glide = to => { const from = now, t0 = performance.now(), me = ++run; aim = to; look = t0 + 600; requestAnimationFrame(function f(t) { if (me !== run) return; const k = Math.min(1, Math.max(0, (t - t0) / 280)); set(from * (to / from) ** (k * (2 - k))); if (k < 1) requestAnimationFrame(f); }); };
    const hands = () => { run++; look = 0; quiet = performance.now() + 2500; }, apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    view.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { view.setPointerCapture(e.pointerId); } catch {} pinch = fingers.size === 2 ? { d: Math.max(20, apart()), z: now } : null; });
    view.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (!pinch) return; hands(); set(pinch.z * apart() / pinch.d); zoom = aim = now; if (hint && Math.abs(now - pinch.z) > .3) { hint.remove(); NT.saved('nt-pinch', '1'); } });
    for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, e => { fingers.delete(e.pointerId); pinch = null; });
    view.addEventListener('gesturestart', e => e.preventDefault()); // Safari would enlarge the whole page
    // Called after a picture that could not be read. Looks at the middle, because that is where zooming goes, and closes in once it has seen the code twice.
    let hit = null, inside = 'OffscreenCanvas' in window && 'createImageBitmap' in window;
    z.seek = live => find(live).catch(() => { inside = false; look = performance.now() + 1000; }); // a phone that can't do it the quick way does it the plain way
    const find = async live => {
      const t = performance.now(); if (t < look || t < quiet || pinch || v.videoWidth < 200) return; look = Infinity;
      const k = Math.max(view.clientWidth / v.videoWidth, view.clientHeight / v.videoHeight) * z.by, W = view.clientWidth / k, H = view.clientHeight / k, w = W * .74, h = H * .64, q = Math.min(1, Math.sqrt(8e5 / (w * h))), cw = Math.floor(w * q), ch = Math.floor(h * q), at = [(v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h], me = run;
      eye ||= new Worker('/js/finder.js'); const said = new Promise((yes, no) => { eye.onmessage = e => yes(e.data); eye.onerror = no; });
      if (inside) { const pic = await createImageBitmap(v, ...at.map(Math.floor)); eye.postMessage({ pic, w: cw, h: ch }, [pic]); }
      else { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = cw; c.height = ch; g.drawImage(v, ...at, 0, 0, cw, ch); const px = g.getImageData(0, 0, cw, ch).data; eye.postMessage({ px, w: cw, h: ch }, [px.buffer]); }
      const { f, hot, lit } = await said, end = performance.now(); if (live) shade(hot, lit, end, f); else z.harsh = false; if (me !== run) return; look = end + Math.max(300, 3 * (end - t));
      if (!f) { hit = null; if (now > zoom && end - seen > 2200) glide(zoom); return; }
      const was = hit; seen = end; hit = f; if (!was || Math.hypot(was.x - f.x, was.y - f.y) > f.size || Math.abs(was.size / f.size - 1) > .25) { look = end + 60; return; }
      const half = f.size / q / 2, x = Math.abs(f.x - cw / 2) / q, y = Math.abs(f.y - ch / 2) / q, by = Math.min(.31 * W / half, .46 * W / (x + half), .42 * H / (y + half)); // as large as it can be and still stay in view
      hit = null; if (by > 1.2 && now < max) glide(Math.min(max, now * by));
    };
    set(zoom); return z;
  }
  async function scan() {
    const box = el('div.cam'), tip = el('p.mut.tip'), say = (h, p, b, svg = 'scan') => box.replaceChildren(el('div.say', el('span.badge', { svg }), el('b', h), el('p', p), b || ''));
    main.replaceChildren(el('h1.off', 'Scan attendance'), box, tip);
    const mine = cam = { old: new Set() }, again = el('button.btn', { onclick: () => open('scan') }, 'Try again');
    // Fills the screen, so nobody misses that the scanner can't work like this.
    const loud = (svg, h, p, more, b, kind = '') => box.replaceChildren(el('div.loud' + kind, el('span.badge', { svg }), el('b', { role: 'alert' }, h), el('p', p), more || '', b || ''));
    const allowed = async () => { try { return await navigator.permissions.query({ name: 'camera' }); } catch { return null; } };
    async function blocked(x) {
      const p = mine.perm = await allowed(), system = /system/i.test(x.message), can = !system && p?.state === 'prompt'; if (mine.off) return;
      NT.note(system ? 'Camera turned off for the browser in the phone settings' : 'Camera not allowed'); if (p) p.onchange = () => { if (!mine.off && p.state !== 'denied') open('scan'); }; // allowed in the settings: carry on by itself
      loud('camera', 'Allow the camera', "NTProxy can't scan without it.", can && !Help.ios ? '' : Help.camera(system), el('button.btn', { onclick: () => (Help.ios ? location.reload() : open('scan')) }, can || Help.ios ? 'Allow camera' : "I've allowed it")); navigator.vibrate?.([120, 80, 120]);
    }
    let read = await reader(); if (mine.off) return; const unable = (f, ...x) => { f(...x); offer(mine, box); };
    if (!navigator.mediaDevices?.getUserMedia) return unable(loud, 'scan', Help.app || !Help.chrome ? 'Open NTProxy in ' + (Help.ios ? 'Safari' : 'Chrome') : 'Update Chrome', "This browser can't use the camera." + (Help.ios ? ' Copy the link and paste it in Safari.' : ''), '', el('div', Help.browser().filter(n => n.classList.contains('btn'))));
    if (!read) return unable(say, "Use your phone's camera app", "It opens NTProxy when you point it at the QR code. This browser can't scan by itself.");
    say('Starting the camera', '');
    // Still waiting for an answer: say which one to tap.
    const waiting = setTimeout(async () => { const p = await allowed(); if (mine.off || mine.stream || mine.done || (p && p.state !== 'prompt')) return; loud('camera', 'Tap Allow', 'Your phone is asking about the camera. NTProxy needs it to scan the QR code.', '', '', '.ask'); }, 700);
    // Coming straight back, the phone may not have let go of the camera yet, or may not list it for a moment, so it is asked again.
    const ask = async n => { try { return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (x) { if (!n || mine.off || !['NotReadableError', 'AbortError', 'NotFoundError'].includes(x.name)) throw x; await new Promise(r => setTimeout(r, 250)); return ask(n - 1); } };
    try { mine.stream = await ask(6); clearTimeout(waiting); }
    catch (x) { mine.done = true; clearTimeout(waiting); if (mine.off) return; if (x.name !== 'NotAllowedError') NT.note('The camera did not start: ' + x.name); return x.name === 'NotAllowedError' ? blocked(x).then(() => offer(mine, box)) : unable(say, 'The camera did not start', "Close other apps using it, or use your phone's camera app.", again); }
    if (mine.off) return mine.stream.getTracks().forEach(t => t.stop());
    mine.stream.getVideoTracks()[0].onended = () => { if (!mine.off) open('scan'); }; // a call or another app took the camera, or it was blocked meanwhile
    const v = el('video', { playsinline: true, muted: true, autoplay: true }); v.muted = true; v.srcObject = mine.stream; const z = zoomer(v, mine.stream.getVideoTracks()[0], box), note = el('p.note', { role: 'status', hidden: true });
    // Where the code is on the screen, a little larger, for the squares to frame it.
    const frame = at => { const W = box.clientWidth, H = box.clientHeight; if (at?.length !== 4) { const h = W * .3; return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => [W / 2 + x, H * .44 + y]); } const k = Math.max(W / v.videoWidth, H / v.videoHeight) * z.by, p = at.map(([x, y]) => [W / 2 + (x - v.videoWidth / 2) * k, H / 2 + (y - v.videoHeight / 2) * k]), x = p.reduce((s, q) => s + q[0], 0) / 4, y = p.reduce((s, q) => s + q[1], 0) / 4; return p.map(q => [x + (q[0] - x) * 1.16, y + (q[1] - y) * 1.16]); };
    const squares = () => { if (!bits && !calm.matches && window.Bits) { bits = Bits(box, lite); if (bits) { bits.mode(mine.mood || (locked() ? 'sad' : 'search')); dark.after(bits.c); } } };
    let tries = 0, wrong = 0, moved = performance.now() + 4000; const tick = () => { moved = performance.now(); if (!mine.off) v.requestVideoFrameCallback(tick); }; v.requestVideoFrameCallback?.(tick); const dark = el('div.dark'); box.replaceChildren(v, dark, note, z.box); tip.replaceChildren(...(locked() ? sorry() : [el('b', AIM)])); if (locked()) box.append(mine.key = el('div.key', me.asked ? '' : toKey('cant'))); await v.play().catch(() => {}); running(mine, tip);
    // A class is waiting and nothing was read for a while: offer help, without stopping the scan.
    const since = Date.now(), stuck = setInterval(() => { if (mine.off) return clearInterval(stuck); if (mine.need && !locked() && Date.now() - since > 12e3) { clearInterval(stuck); box.append(el('button.cant', { onclick: () => { v.pause(); stop(); trouble(mine); } }, "Can't scan?")); } }, 1000);
    let hide; const warn = t => { if (note.textContent !== t) note.textContent = t; note.hidden = false; clearTimeout(hide); hide = setTimeout(() => { note.hidden = true; }, 3000); }; mine.warn = warn;
    while (!mine.off) {
      // Some phones have a reader that fails or never answers. Then the bundled one takes over.
      const hit = v.readyState >= 2 && await Promise.race([read(v, z.by, z.harsh && ++tries % 2).then(x => { wrong = 0; return x; }, () => { wrong++; }), new Promise(r => setTimeout(r, 2500, HUNG))]), t = hit === HUNG ? hit : hit?.text; if (mine.off) return;
      if (t === HUNG) wrong += 3; if (wrong > 5) { wrong = 0; read = await reader(true) || read; } if (t === HUNG) continue;
      // A picture that stands still is a camera that stopped. It is started again, but not for ever.
      if (v.requestVideoFrameCallback && performance.now() - moved > 4000 && !document.hidden && thaws < 3) { thaws++; return open('scan'); }
      const m = t && t.toLowerCase().startsWith(location.origin + '/s#') && /#([0-9A-Z]{35})$/.exec(t);
      // Any other QR code stops the scan and shows what is in it. One that was just closed is left alone until it is out of the picture.
      if (t && !m) { if (t !== closed.text || performance.now() - closed.at > 1200) { v.pause(); stop(); return other(t); } closed.at = performance.now(); }
      // The code on the screen changes all the time, so one that comes back is a photo of it.
      else if (m && mine.old.has(m[1])) warn('This QR code is old. Scan the one on the screen now.');
      else if (m) { const sent = send(m[1], mine); squares(); bits?.lock(frame(hit.at)); if (await sent) return; bits?.lock(null); } // sent first, decorated after
      squares(); // after the first try, so making them never delays a scan
      if (!t && !mine.off) z.seek(mine.open !== false); // not waited for: finding a far code never holds up the scanning
      await new Promise(r => setTimeout(r, lite ? 60 : 25));
    }
  }
  const AIM = 'Point at the QR code', sorry = () => [el('b', WHY()[0]), el('span', WHY()[1])], HUNG = {}; let thaws = 0;
  // Says which of the student's own classes is running. The camera stays on either way.
  async function running(mine, tip) {
    while (!mine.off) {
      const now = await api('/my/now').catch(() => null); if (mine.off) return; const [c] = now || []; if (now) { mine.open = !!c?.open; mine.need = mine.open && !c.present; mine.asked = !!c?.asked; bits?.mode(mine.mood = !c ? locked() ? 'sad' : 'wait' : mine.need ? 'search' : 'rest'); }
      if (now && mine.key && mine.said !== (mine.said = mine.need ? mine.asked ? 'sent' : 'ask' : 'key')) mine.key.replaceChildren(mine.said === 'ask' ? el('button.cant', { onclick: async e => { const free = NT.spin(e.currentTarget); try { await request('passkey'); } catch (x) { NT.toast(x.message); free(); } } }, 'Send request') : mine.said === 'sent' || me.asked ? '' : toKey('cant'));
      if (now) tip.replaceChildren(...(!c && locked() ? sorry() : !c ? [el('b', 'No session active'), bits && el('span', 'Play with me while you wait')].filter(Boolean) : c.present ? [el('b.on', "You're marked present"), el('span', c.name)] : c.open ? [el('b.on', c.name), el('span', c.asked ? 'Request sent, waiting for approval' : locked() ? 'No passkey yet, so send a request' : 'Taking attendance')] : [el('b', 'Scanning has closed'), el('span', 'Your professor can still mark you')]));
      await new Promise(r => setTimeout(r, (c ? 15000 : 5000) + Math.random() * 2000));
    }
  }
  async function send(code, mine) {
    try {
      const r = await api('/scan', { body: { code }, timeout: 20000 }); if (mine.off) return true;
      box(mine)?.pause(); stop(); result(r); return true;
    } catch (x) {
      // The camera is still running, so an old code or a dropped request just reads the next one.
      if (x.code === 'verify') { location.replace('/'); return true; }
      if (x.code === 'old') mine.old.add(code); else { mine.warn(x.message); await new Promise(r => setTimeout(r, 800)); }
      return false;
    }
  }
  /* In class, but can't scan */
  // Under a camera that can't work, as soon as one of their classes is running.
  async function offer(mine, box) {
    while (!mine.off && !mine.stream) {
      const c = await Request.running(), n = box.querySelector('.loud,.say'); if (mine.off || mine.stream) return;
      if (c && n && !n.querySelector('.calm')) { n.classList.add('easy'); n.append(Request.card(() => request('camera'), '', c.asked)); return; }
      await new Promise(r => setTimeout(r, 7000));
    }
  }
  const request = async (why, proof) => { const r = await Request.ask(why, proof); stop(); if (r.state === 'waiting') return asked(r); if (layer) leave(0); clear(); result(Request.answer(r)); };
  function asked(r) {
    wish = r; fetchClasses(true).catch(() => {}); if (layer) leave(0); stop(); clear(); const d = el('div'); let shut = () => open('classes'); if (!calm.matches && window.Bits) bits = Bits(sheet, lite);
    sheet.replaceChildren(d); sheet.classList.toggle('drawn', !!bits); Request.wait(d, r, el('button.btn.wide', { onclick: () => leave(MS) }, 'Done'), a => { wish = null; knownAt = 0; shut = result(a, d); }); rise(() => { clear(); shut(); }, true);
    if (bits) { bits.mode('rest'); sheet.before(bits.c); bits.work(d.querySelector('.badge')); }
  }
  // Asked earlier: the answer may have come since. An approval is shown once, like a scan. The class's own card says that it
  // waits. Whoever isn't in that class yet has no such card, so then it shows above the others.
  // reading: the class page is open, and this draws it again.
  const pending = el('div'); let looked = 0, wish = null, reading = null; const above = () => pending.replaceChildren(...(wish && known && !known.some(c => c.id === wish.room && c.waiting) ? [el('button.panel.card.asked', { onclick: () => asked(wish) }, el('span.two', el('b', wish.class), el('i', { svg: 'clock' }), el('span.mut', 'Request sent, waiting for approval')))] : []));
  async function follow() {
    if (!Request.pending() || (layer && !reading) || Date.now() - looked < 5000) return; looked = Date.now(); const r = await Request.latest().catch(() => undefined); if (r === undefined || (layer && !reading)) return; if (!r) return Request.forget();
    if (r.state === 'waiting') { wish = r; above(); if (page === 'classes' && known && Date.now() - knownAt > 9e3) renew(true); return; }
    wish = null; above(); knownAt = 0; if (layer) leave(0); if (cam) stop(); result(Request.answer(r));
  }
  setInterval(() => { if (!document.hidden && Request.pending()) follow(); }, 10000);
  const box = mine => mine === cam && main.querySelector('.cam video'); // its last picture stays behind the result
  function trouble(mine) { sheet.replaceChildren(el('div.found.fresh.help', el('h1', "Can't scan?"), Help.scan(), Request.card(() => request('scan'), '', mine.asked), el('div.after', el('button.link', { onclick: () => leave(MS) }, 'Scan again'), NT.tell()))); rise(() => open('scan')); NT.note('Pressed "Can\'t scan?"'); }
  // An ordinary QR code: a link opens only when tapped, with the site's real name in bold. It never touches attendance.
  let closed = { text: '', at: 0 };
  function other(text) {
    let url = null; try { const u = new URL(text.trim()); if (/^https?:$/.test(u.protocol)) url = u; } catch {}
    const pay = /^upi:/i.test(text), d = el('div.found.fresh'), copy = el('button.btn.wide' + (url ? '.soft' : ''), { onclick: () => navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copied'; navigator.vibrate?.(15); }, () => { copy.textContent = 'Hold the text to copy it'; }) }, url ? 'Copy link' : 'Copy');
    d.append(el('span.badge', { svg: url ? 'link' : 'scan' }), el('h1', url ? 'Link found' : pay ? 'Payment QR code' : 'Text found'), el('p.sub', pay ? 'Pay with your UPI app. ' : '', 'This is not an attendance QR code.'), el('div.panel.what', url && el('b', url.host), el('p', text)), url ? el('a.btn.wide', { href: url.href, target: '_blank', rel: 'noopener noreferrer' }, 'Open link') : '', copy, el('button.link', { onclick: () => leave(MS) }, 'Scan again'));
    navigator.vibrate?.(40); sheet.replaceChildren(d); rise(() => { closed = { text, at: performance.now() + 1500 }; open('scan'); });
  }
  function result(r, into) { const good = ['present', 'already'].includes(r.result), d = into || el('div'); const mine = good && fetchClasses(true); if (r.result === 'present') mine.then(() => { just = r.room; }, () => {}); const shut = () => { const on = () => open(good || r.result === 'refused' ? 'classes' : 'scan'); r.result === 'present' && !locked() ? Install.big(on) : on(); }, key = locked() && !me.asked && r.result === 'present'; if (!into) { sheet.replaceChildren(d); if (good && !bits && !calm.matches && window.Bits) { bits = Bits(sheet, lite); bits?.mode('rest'); } rise(() => { clear(); shut(); }, good); } if (r.result === 'present') Install.ready(); sheet.classList.toggle('drawn', good && !!bits); Result(d, r, r.ask ? [el('button.btn.wide', { onclick: async e => { const free = NT.spin(e.currentTarget); try { await request('list', r.ask); } catch (x) { NT.toast(x.message); free(); } } }, 'Send request'), el('button.link', { onclick: () => leave(MS) }, 'Scan again')] : key ? [el('p.sub', 'One thing left: your passkey, so next time you can scan.'), el('button.btn.wide', { onclick: () => location.assign('/#passkey') }, 'Get your passkey fixed'), el('button.link', { onclick: () => leave(MS) }, 'My attendance')] : el('button.btn.wide', { onclick: () => leave(MS) }, good || r.result === 'refused' ? 'Done' : 'Scan again'), mine); if (good && bits) { sheet.before(bits.c); const stay = bits.tick(d.querySelector('.badge')); if (stay !== null) { d.classList.add('landing'); d.style.setProperty('--after', stay + 140 + 'ms'); } } else bits?.rest(); if (r.result !== 'present' || key) return shut; const top = layer;
    Result.onward(d.querySelector('.btn.wide'), sheet, mine, () => { if (layer !== top) return; leave(MS); main.inert = tabs.inert = true; setTimeout(() => { if (!layer) main.inert = tabs.inert = false; }, 600); }); return shut; // a late tap on Done must not press what is behind it
  }

  const load = async (title, get, draw) => { const mine = turn, ready = waiting = NT.loading(main, 4); try { const d = await get(); if (mine !== turn) return; ready(); main.replaceChildren(self(), nokey(), el('h1', title), ...draw(d), NT.talk()); if (just) reward(d); } catch (x) { if (mine !== turn) return; ready(); if (x.status === 401) return location.replace('/'); main.replaceChildren(self(), nokey(), el('h1', title), NT.nothing('x', 'This did not load', x.message, el('button.btn.soft', { onclick: () => load(title, get, draw) }, 'Try again')), NT.tell()); } };
  // What the college's minimum means in sessions, in a few words. The colour hints at it: enough, a little short, or under half.
  const brief = c => !c.held ? '' : c.spare > 0 ? `Can miss ${c.spare} more` : c.spare < 0 ? `Attend the next ${c.spare === -1 ? 'one' : -c.spare} to reach ${c.min}%` : c.present < c.held ? `One more miss drops you below ${c.min}%` : '', hint = c => 100 * c.present >= c.min * c.held ? 'hi' : c.present * 2 >= c.held ? 'mid' : 'low';
  // Every session so far gets a star and the app's own blue.
  const { perfect } = Result, tone = c => perfect(c) ? 'full' : hint(c), tell = c => perfect(c) ? [el('b', 'Perfect'), c.spare > 0 && ` · can miss ${c.spare} more`].filter(Boolean) : [brief(c)];
  // The reward after a scan. A spark charges the class's bar, then pushes it on to its new place, and the percentage pops. A perfect
  // class also gets a light running around its border. Only position, size and fading change, and everything extra is removed after.
  let just = null;
  // The class scanned last is first in the list, after any that waits for an answer. This phone remembers the order.
  const tops = () => { try { return JSON.parse(NT.saved('nt-top')) || []; } catch { return []; } }, sorted = l => { const t = tops(), at = c => (c.waiting ? 0 : t.indexOf(c.id) + 1 || 99); return [...l].sort((a, b) => at(a) - at(b)); };
  // It glides up from its old place while the others make room.
  function raise(c, card) {
    const all = [...main.querySelectorAll('.cls')], was = all.map(n => n.getBoundingClientRect().top), moved = all[0] !== card; NT.saved('nt-top', JSON.stringify([c.id, ...tops().filter(x => x !== c.id)].slice(0, 30)));
    if (moved) all[0].before(card); const r = card.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight - 100) card.scrollIntoView({ block: 'center' });
    if (!moved || calm.matches) return false; card.style.zIndex = 1;
    all.forEach((n, i) => { const to = n.getBoundingClientRect().top, y = Math.min(was[i], innerHeight) - to; if (y && Math.min(was[i], to) < innerHeight) n.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { delay: 240, duration: 480, easing: EASE, fill: 'backwards' }); });
    return true;
  }
  function reward(list) {
    const c = list.find(c => c.id === just), card = c && main.querySelector(`[data-c="${c.id}"]`); just = null; if (!card) return; const moved = raise(c, card); if (!c.present || calm.matches) return;
    const [, pct, , count] = card.querySelector('.two').children, meter = card.querySelector('.meter'), bar = meter.firstChild, was = c.held > 1 ? (c.present - 1) / (c.held - 1) : 0, now = c.present / c.held;
    // The number keeps the room it needs at the end, so the class name never breaks differently on the way and nothing moves under the light.
    pct.style.minWidth = Math.ceil(pct.getBoundingClientRect().width) + 'px'; const first = c.held === 1;
    const WAIT = moved ? 780 : 380, CHARGE = 620, PUSH = was < now ? 620 : 0, all = CHARGE + PUSH, wide = meter.offsetWidth * now, from = was < now ? was / now : 1, cut = CHARGE / all, slowIn = 'cubic-bezier(.5,0,.8,.6)', slowOut = 'cubic-bezier(.15,.8,.3,1)', full = perfect(c);
    const glow = el('i.glow'), spark = el('i.spark'), fx = el('span.fx.' + tone(c), { style: `left:${meter.offsetLeft}px;top:${meter.offsetTop}px;width:${wide}px;height:${meter.offsetHeight}px` }, glow, spark), extra = [fx]; if (full) extra.push(el('span.orbit', el('i')), el('span.cover'), el('span.halo'));
    const go = (n, steps, more) => n.animate(steps, { delay: WAIT, fill: 'both', ...more }), two = f => PUSH ? [{ transform: f(0), easing: slowIn }, { transform: f(from), offset: cut, easing: slowOut }, { transform: f(1) }] : [{ transform: f(0), easing: slowIn }, { transform: f(1) }];
    card.classList.add('win'); card.append(...extra);
    go(glow, two(k => `scaleX(${k})`), { duration: all }); go(glow, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .62 }, { opacity: 0 }], { duration: all + 900 });
    go(spark, two(k => `translateX(${wide * k}px)`), { duration: all }); go(spark, [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: all + 260 });
    if (PUSH) go(bar, [{ transform: `translateX(${100 * (from - 1)}%)`, easing: slowOut }, { transform: 'none' }], { delay: WAIT + CHARGE, duration: PUSH });
    const say = k => { const t = Math.round(100 * (was + (now - was) * k)) + '%'; if (pct.lastChild.data !== t) pct.lastChild.data = t; }; say(0);
    // In a first session there is nothing to count up from, so the words come with the bar.
    if (first) { go(pct, [{ opacity: 0 }, { opacity: 1 }], { delay: WAIT + CHARGE, duration: PUSH / 2 }); for (const n of [count, card.querySelector('.say')]) if (n) go(n, [{ opacity: 0 }, { opacity: 1 }], { delay: WAIT + all, duration: 300 }); } else count.textContent = `${c.present - 1} of ${c.held - 1}`;
    const t0 = performance.now() + WAIT + CHARGE; requestAnimationFrame(function f(t) { if (!card.isConnected) return; if (t < t0) return requestAnimationFrame(f); const k = PUSH ? Math.min(1, (t - t0) / PUSH) : 1; say(1 - (1 - k) ** 3); if (k < 1) return requestAnimationFrame(f); count.textContent = `${c.present} of ${c.held}`; card.classList.add('won'); navigator.vibrate?.(full ? [20, 60, 30] : 20); });
    setTimeout(() => { for (const n of extra) n.remove(); card.classList.remove('win', 'won'); card.style.zIndex = ''; }, WAIT + all + 3200);
  }
  // The list is shown at once from the last look, and checked behind the scenes.
  // Right after a scan it is asked anew, because an answer still on its way can be from before the scan.
  let asking; const fetchClasses = anew => { if (asking && !anew) return asking; const mine = asking = api('/my/classes').then(l => { if (asking === mine) { known = l; knownAt = Date.now(); } return l; }).finally(() => { if (asking === mine) asking = null; }); return mine; };
  // A short film of the app, loaded only when asked for.
  function demo() {
    const say = el('p.mut', { role: 'status' }, 'Point your phone at the QR'), v = el('video', { src: '/img/demo-joined.mp4', autoplay: true, loop: true, playsinline: true, 'aria-label': 'Scanning the QR in class' }); v.muted = true;
    v.ontimeupdate = () => { const t = v.currentTime < 2.2 ? 'Point your phone at the QR' : v.currentTime < 4.6 ? "You're in the class, and present" : 'Your new class is on your list'; if (say.textContent !== t) say.textContent = t; };
    v.onerror = () => { say.textContent = "The video can't load. Check the internet and try again."; }; v.onclick = () => (v.paused ? v.play() : v.pause());
    NT.ask('How it works', el('div.film', say, v), [{ text: 'Got it' }], 'demo');
  }
  const draw = list => { above(); return [pending, ...(list.length ? [Install.due() && !locked() ? invite(classes, el('button.link', { onclick: () => { Install.later(); classes(); } }, 'Not now')) : '', ...total(list), ...sorted(list).map(c => el('button.panel.card.cls' + (perfect(c) ? '.pf' : ''), { 'data-c': c.id, onclick: () => one(c) }, el('span.two', el('b', c.name), el('b' + (perfect(c) ? '.star' : ''), perfect(c) && { svg: 'star' }, c.held ? Math.round(100 * c.present / c.held) + '%' : ''), el('span.mut', c.professor), el('span.mut', c.held ? `${c.present} of ${c.held}` : c.waiting ? '' : 'No sessions yet')), c.held ? el('span.meter', el('i.' + tone(c), { style: `width:${100 * c.present / c.held}%` })) : '', perfect(c) || brief(c) ? el('span.mut.say', tell(c)) : '', c.waiting ? el('span.say.pend', { svg: 'clock' }, c.waiting > 1 ? `${c.waiting} requests sent, waiting for approval` : 'Request sent, waiting for approval') : c.leave === 'asked' ? el('span.say.pend', { svg: 'clock' }, 'You asked to leave') : ''))] : [NT.nothing('people', 'No classes yet', 'Scan the QR in class, and you join it.', el('button.btn.soft', { onclick: demo }, 'Show demo'))])]; };
  const fillList = l => { if (page === 'classes') fill(l); };
  const fill = list => main.replaceChildren(self(), nokey(), el('h1', 'Attendance'), ...draw(list), NT.talk());
  // Asks again behind the scenes, and draws only what changed. quiet: nobody is waiting for this, so a bad connection stays silent.
  const renew = quiet => { const mine = turn, was = JSON.stringify(known); fetchClasses().then(l => { if (mine !== turn || JSON.stringify(l) === was) return; fill(l); reading?.(l); }, x => { if (mine !== turn) return; if (x.status === 401) location.replace('/'); else if (!quiet) NT.toast(x.message); }); };
  function classes() {
    follow(); if (!known || asking) return load('Attendance', fetchClasses, draw);
    fill(known); if (just) reward(known); if (Date.now() - knownAt >= 5000) renew();
  }
  const total = l => { const held = l.reduce((n, c) => n + c.held, 0), n = l.reduce((a, c) => a + c.present, 0); const all = n === held && l.some(perfect); return held && l.length > 1 ? [el('div.sum', el('b.num.' + (all ? 'full' : hint({ present: n, held, min: l[0].min })), Math.round(100 * n / held) + '%'), el('span.mut', `${n} of ${held} sessions`)), all ? el('p.all.star', { svg: 'star' }, 'Perfect in every class') : ''] : []; };
  // What is already known shows at once. The sessions fill in below when they arrive.
  const DAY = { weekday: 'short', day: 'numeric', month: 'short' }, TIME = { hour: 'numeric', minute: '2-digit' }, BY = { scan: 'Scanned ', professor: 'By professor, ', admin: 'Changed, ' };
  function one(c) {
    const box = el('div.panel.facts', { style: 'margin-top:0' }), mine = turn; let shut = false;
    const fill = async quiet => { if (quiet !== true) box.replaceChildren(); const ready = quiet === true ? () => {} : NT.loading(box, 5); try { const list = await api('/my/classes/' + c.id); if (shut || mine !== turn) return; ready(); box.replaceChildren(...(list.length ? list.map(s => el('div.line', el('span', when(s.started_at, DAY), el('small', s.asked_at ? 'Request sent ' + when(s.asked_at, TIME) : (BY[s.source] || '') + when(s.marked_at || s.started_at, TIME))), el('span.st' + (s.asked_at ? '.pend' : s.present ? '' : '.no'), el('i'), s.asked_at ? 'Waiting' : s.present ? 'Present' : 'Absent'))) : [el('p.mut', { style: 'padding:.8rem 0' }, 'No sessions yet.')])); } catch (x) { if (shut || mine !== turn || quiet === true) return; if (x.status === 401) return location.replace('/'); box.replaceChildren(el('p.mut', { style: 'padding:.8rem 0' }, x.message), el('button.btn.soft', { style: 'margin-bottom:.8rem', onclick: fill }, 'Try again')); } finally { ready(); } };
    // Someone in the wrong class asks to leave it, and the professor decides.
    const leaving = async (b, cancel) => { const free = NT.spin(b); try { await api(`/my/classes/${c.id}/leave`, { body: { cancel } }); const l = await fetchClasses(true); if (mine !== turn) return; fillList(l); reading?.(l); NT.toast(cancel ? 'Request taken back' : 'Request sent'); } catch (x) { NT.toast(x.message); free(); } };
    const out = c => { if (!c.listed) return ''; if (c.leave === 'kept') return el('p.mut.leave', 'You asked to leave. Your professor kept you in this class.');
      if (c.leave === 'asked') return el('div.leave', el('span.say.pend', { svg: 'clock' }, 'You asked to leave this class'), el('button.btn.soft', { onclick: e => leaving(e.currentTarget, true) }, 'Take it back'));
      return el('div.leave', el('button.btn.soft', { onclick: async e => { const b = e.currentTarget; if (await NT.ask(`Ask to leave ${c.name}?`, 'For when you are in the wrong class. Your professor decides, and you stay in it until then.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Ask to leave', value: true }])) leaving(b); } }, 'Ask to leave this class')); };
    const head = c => detail.replaceChildren(el('div.top', el('button.link.back', { onclick: () => leave(MS) }, { svg: 'left' }, 'Attendance'), el('b', { 'aria-hidden': 'true' }, c.name)), el('h1', c.name), el('p.mut.prof', c.professor), ...[c.held && el('div.sum', el('b.num.' + tone(c), Math.round(100 * c.present / c.held) + '%'), el('span.mut', `${c.present} of ${c.held} sessions${c.waiting ? `, ${c.waiting} waiting` : ''}`)), (perfect(c) || brief(c)) && el('p.mut.goal', tell(c))].filter(Boolean), box, out(c));
    head(c); push(() => { shut = true; reading = null; }); reading = l => { const now = l.find(x => x.id === c.id); if (now) { head(now); fill(true); } }; fill();
  }
  // The invitation to install. It can be put off for a week.
  const invite = (again, more) => el('div.panel.card', { style: 'margin-top:1rem' }, el('b', Install.title), el('p.mut', { style: 'margin:.3rem 0 .8rem' }, Install.why), el('div.acts', { style: 'margin:0;justify-content:flex-start;gap:1.2rem' }, el('button.btn', { onclick: async () => { if (await Install.now()) again(); } }, 'Install'), more));
  // Who is signed in, above the list. No sign out: it would let two friends share one phone in class.
  const self = () => el('div.self', el('p', el('b', { style: `--n:${me.name.length}` }, me.name), el('span.mut', me.roll)), el('button.icon', { 'data-theme-switch': true, svg: document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 'aria-label': 'Switch theme' }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (cam) { stop(); tabs.dataset.back = 1; } } else if (tabs.dataset.back) { delete tabs.dataset.back; open('scan'); } else if (page === 'classes' && !layer && known && Date.now() - knownAt > 10e3) classes(); }); // back in the app after a while: the numbers may have changed
  // Open the camera at once from what this phone remembers, and check the sign-in alongside.
  const keep = u => { me = u; NT.saved('nt-me', JSON.stringify(u)); };
  try { me = JSON.parse(NT.saved('nt-me')); } catch {}
  const start = location.hash === '#attendance' ? 'classes' : 'scan'; if (start !== 'scan') { history.replaceState(null, '', location.pathname); try { just = JSON.parse(sessionStorage.getItem('nt-just')); } catch {} } try { sessionStorage.removeItem('nt-just'); } catch {}
  if (me?.role === 'student') { open(start); if (start === 'scan') follow(); }
  api('/me').then(({ user }) => { if (user?.role !== 'student' || user.kind !== 'full' && !user.look) { stop(); NT.saved('nt-me', null); return location.replace('/'); } const was = me; keep(user); if (!was) open(start); else if (was.kind !== user.kind || was.next !== user.next || was.asked !== user.asked) open(page); }, x => { if (!me) main.replaceChildren(el('h1', "Can't connect"), el('p.mut', x.message), el('button.btn', { style: 'margin-top:1rem', onclick: () => location.reload() }, 'Try again')); });
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
})();
