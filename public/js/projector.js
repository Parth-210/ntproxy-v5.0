(() => {
  const { api, el, icon, $, toast, saved } = NT, calm = matchMedia('(prefers-reduced-motion:reduce)');
  // /projector uses the classroom PC's password sign-in. /projector#<lecture> is the
  // same screen opened from the professor's own sign-in.
  const own = /^#[0-9a-f-]{36}$/i.test(location.hash) ? location.hash.slice(1) : null;
  NT.useScreen(!own);
  // On the professor's own phone there is no keyboard: only the QR, the count and the time. Marking by hand is on their page.
  const pocket = own && matchMedia('(max-width:700px),(max-height:500px)').matches; if (pocket) {
    document.documentElement.classList.add('pocket'); $('#end').after(el('a.btn', { id: 'by-hand', href: '/professor#lecture=' + own }, 'Mark by hand'));
    $('.tiles').after(el('p', { id: 'near' }, 'Turn up the brightness, and let students scan it from close by.'));
  }
  let L = null, timer; // the lecture on screen, and the time until this PC signs itself out
  const show = id => { clearTimeout(timer); document.body.dataset.on = id; document.querySelectorAll('body>section').forEach(s => { s.hidden = s.id !== id; if (s.id === id) $('#boot')?.remove(); }); };

  /* Password */
  // The letters are hidden by styling, not by a password box, so this shared computer never offers to save a professor's password.
  const hide = (i, on) => { if (CSS.supports('-webkit-text-security', 'disc')) i.classList.toggle('dots', on); else i.type = on ? 'password' : 'text'; };
  const peek = on => { hide($('#code'), !on); $('#peek').setAttribute('aria-label', on ? 'Hide password' : 'Show password'); $('#peek').classList.toggle('on', on); };
  function code(msg) { stop(); full(false); document.title = 'NTProxy Projector'; show('p-code'); desk(); $('#rooms').replaceChildren(); // nothing of the last person stays
    $('#code').value = ''; peek(false); $('#code-err').textContent = msg || ''; aim(); }
  $('#code-form').onsubmit = async e => {
    e.preventDefault(); const free = NT.spin($('#code-form .wide'));
    try { await leaving; await api('/projector', { body: { password: $('#code').value } }); await choose(); }
    catch (x) { if (x.code === 'wait') return mail('', x.message); $('#code-err').textContent = x.message; $('#code').select(); } finally { free(); }
  };
  /* Or a code by email. It opens only this screen, the same as the password. */
  const mailbox = (...x) => { $('#p-mail main').replaceChildren(el('img.logo', { src: '/img/projector.svg', alt: '' }), ...x.flat()); show('p-mail'); $('#p-mail input').focus(); };
  function mail(value = '', msg = '') {
    const err = el('p.err', { role: 'alert', style: 'margin-top:.8rem' }, msg), box = el('input.field', { type: 'email', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'name@iiitsurat.ac.in', 'aria-label': 'College email', style: 'margin-top:1.75rem' }), b = el('button.btn.wide', 'Send code'); box.value = value;
    const send = async (email, again, name) => ({ ...await api('/code', { body: { email, again, name }, timeout: 30000 }), name, at: Date.now() });
    const next = c => mailbox(CodeStep(c, { done: choose, send: c => send(c.email, c.request, c.name), back: () => mail(c.email) }));
    mailbox(el('h1', 'Projector login'), el('p.sub', 'Enter your college email to get a code'), el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); const free = NT.spin(b); err.textContent = '';
      let v = box.value.trim().toLowerCase(); if (v && !v.includes('@')) v += '@iiitsurat.ac.in';
      try { next(await send(v)); } catch (x) { if (x.code === 'new') return mailbox(CodeStep.hello(v, { send: async name => next(await send(v, null, name)), back: () => mail(v) })); err.textContent = x.message; } finally { free(); }
    } }, box, err, b), el('button.link', { type: 'button', onclick: () => code() }, 'Use the password instead'));
  }
  $('#by-mail').onclick = () => mail();
  /* On a classroom computer this page can be an app of its own, with an icon on the desktop and the taskbar. It opens here, on
     the password. On a new computer that is step 1, beside the password, until it is installed or put off. */
  const HERE = 'nt-projector-app', LATER = 'nt-projector-later', PINNED = 'nt-projector-pinned', app = matchMedia('(display-mode: standalone)'), edge = /Edg\//.test(navigator.userAgent);
  const pc = !own && location.pathname === '/projector' && !/android|iphone|ipad|ipod/i.test(navigator.userAgent); let offer = null;
  // Opened once, this computer is a projector: NTProxy opens here from now on, until someone logs in on the normal page. Never who used it.
  if (pc) saved('nt-projector', '1');
  const aim = () => $('#code').focus(); // the cursor waits in the password box, also beside step 1
  function desk() {
    if (!pc) return; if (app.matches) saved(HERE, '1'); document.body.classList.toggle('in-app', app.matches);
    const can = !app.matches && saved(HERE) !== '1' && ('install' in navigator || 'onbeforeinstallprompt' in window), first = can && saved(LATER) !== '1';
    $('#p-code').classList.toggle('first', first); $('#get').hidden = !first; $('#install').hidden = !can || first; $('#pin').hidden = !app.matches || saved(PINNED) === '1';
  }
  async function install() {
    const menu = edge ? ['Press the three dots at the top right of Edge.', 'Choose More tools, then Apps.', 'Press Install NTProxy Projector, then Install.'] : ['Press the three dots at the top right of the browser.', 'Choose Cast, save and share.', 'Press Install page as app, then Install.'];
    const show = () => NT.ask('Install the app', el('ol.steps', menu.map(t => el('li', el('span', t)))), [{ text: 'Got it' }]), o = offer, at = performance.now(), b = $('#get .btn'); offer = null; b.textContent = 'Now press Install at the top';
    if (o) try { await o.prompt(); await o.userChoice; } catch {}
    // Newer browsers ask at once. A no that comes faster than a hand is the browser's own, so then its menu is explained, as in older ones.
    else if (navigator.install) try { await navigator.install(); saved(HERE, '1'); } catch (x) { if (x.name !== 'AbortError' || performance.now() - at < 300) await show(); }
    else await show();
    b.textContent = 'Install'; desk(); if (!$('#p-code').hidden) aim();
  }
  if (pc) {
    document.head.append(el('link', { rel: 'manifest', href: '/projector.json' }));
    $('#install').append(el('i', { svg: 'down' }), 'Install app'); $('#install').onclick = install;
    $('#enter').before(el('div', { id: 'get', hidden: true }, el('h2', el('i', '1'), 'Install it on this computer'), el('p', 'Next time, just click its icon.'), el('div.dock', { 'aria-hidden': 'true' }, el('i'), el('i'), el('img', { src: '/img/projector.svg', alt: '' }), el('i'), el('i')),
      el('button.btn.wide', { type: 'button', onclick: install }, 'Install'), el('button.link', { type: 'button', onclick: () => { saved(LATER, '1'); desk(); aim(); } }, 'Not now')));
    $('#pin').append(el('i', { svg: 'screen' }), el('p', el('b', 'Keep it one click away'), 'Right-click the NTProxy Projector icon on the taskbar, then choose Pin to taskbar.'), el('button.btn.soft', { type: 'button', onclick: () => { saved(PINNED, '1'); desk(); $('#code').focus(); } }, 'Done'));
    // It is offered again only after the app was removed, so then the button comes back too.
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; saved(HERE, null); desk(); });
    addEventListener('appinstalled', () => { offer = null; saved(HERE, '1'); desk(); }); app.addEventListener('change', desk);
    // A password typed straight away lands in its box, wherever the last click was.
    document.addEventListener('keydown', e => { if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !$('#p-code').hidden && !document.querySelector('dialog[open]')) $('#code').focus(); });
  }
  $('#peek').innerHTML = icon('eye').replace('</svg>', '<path class="slash" d="M4.5 4.5l15 15"/></svg>'); // crossed out while the letters are hidden
  $('#peek').onclick = () => { peek(!$('#peek').classList.contains('on')); $('#code').focus(); };
  $('#code').oninput = () => { $('#code-err').textContent = ''; };

  /* Choose */
  async function choose() {
    stop();
    const [{ user }, rooms] = await Promise.all([api('/me'), api('/classrooms')]);
    if (!user) return code();
    inside('1'); $('#who').textContent = user.name; starting = false; used = told = Date.now(); show('p-choose'); offered(rooms); shownAt = performance.now();
  }
  let listed, naming = false; function offered(rooms) {
    listed = JSON.stringify(rooms); if (!rooms.length) return name(); naming = false; $('#ask-room').textContent = 'Choose a classroom'; $('#new-room').hidden = false; const was = $('#rooms .on')?.dataset.id;
    $('#rooms').replaceChildren(...rooms.map((c, i) => el('button.room', { type: 'button', 'data-id': c.id, disabled: !c.students && !c.by_scan, onclick: e => begin(c, e.currentTarget), onfocus: e => pick(e.currentTarget), 'data-live': c.live ? '' : null },
      i < 9 ? el('kbd', String(i + 1)) : el('i'), el('span.what', el('b', c.name), el('span', c.last ? 'Last session ' + NT.when(c.last, { weekday: 'short', day: 'numeric', month: 'short' }) : 'No sessions yet')),
      c.live ? el('span.live', el('i.dot.on'), 'Running now') : el('span', c.students ? `${c.students} ${c.students === 1 ? 'student' : 'students'}` : c.by_scan ? 'Students join by scanning' : 'No students yet'), el('span.go', { svg: 'right' }))));
    $('#room-keys').replaceChildren(); const first = was && ready().find(b => b.dataset.id === was) || $('#rooms [data-live]') || ready()[0]; first?.focus(); first?.scrollIntoView({ block: 'nearest' });
  }
  /* A professor without a class types what they teach, and the QR opens. Nothing else has to be set up first. */
  function name(rooms) {
    naming = !!rooms; const box = el('input.field', { autocomplete: 'off', spellcheck: 'false', maxlength: 80, placeholder: 'Data Structures', 'aria-label': 'Class name' }), err = el('p.err', { role: 'alert' }), b = el('button.btn.wide', 'Show the QR'); shownAt = performance.now();
    $('#ask-room').textContent = 'What are you teaching?'; $('#new-room').hidden = true; $('#room-keys').replaceChildren(el('p', 'Everyone who scans joins this class'), rooms ? el('button.link', { type: 'button', onclick: () => offered(rooms) }, 'Go back') : '');
    $('#rooms').replaceChildren(el('form.newroom', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (starting || performance.now() - shownAt < 500) return; const v = box.value.trim(); if (!v) { err.textContent = 'Type the name of your subject.'; return box.focus(); }
      starting = true; err.textContent = ''; full(true); const free = NT.spin(b);
      try { const c = await api('/classrooms', { body: { name: v } }); try { await open((await api(`/classrooms/${c.id}/start`, { method: 'POST' })).session); } catch (x) { if (x.status !== 401) offered(await api('/classrooms')); throw x; } }
      catch (x) { if (x.status === 401) return leave('Please log in again.'); err.textContent = x.message; if (!err.isConnected) toast(x.message); } finally { starting = false; free(); }
    } }, box, err, b)); box.focus();
  }
  $('#new-room').onclick = () => name(JSON.parse(listed));
  // It follows what happens elsewhere, such as a class made or renamed on the dashboard, or a session ended there.
  setInterval(async () => {
    const idle = () => $('#p-choose').hidden || starting || document.hidden || naming || $('#rooms .field')?.value; if (idle()) return;
    try { const rooms = await api('/classrooms'); if (!idle() && JSON.stringify(rooms) !== listed) offered(rooms); } catch (x) { if (x.status === 401 && !$('#p-choose').hidden) leave('Please log in again.'); }
  }, 8000);
  // One class is always chosen. The arrows move it, Enter starts it, and its number starts it straight away.
  let starting = false, shownAt = 0; const ready = () => [...document.querySelectorAll('#rooms .room:not(:disabled)')];
  function pick(b) {
    $('#rooms .on')?.classList.remove('on'); b.classList.add('on');
    $('#room-keys').replaceChildren(el('p', 'Press ', el('kbd', 'Enter'), 'live' in b.dataset ? ' to continue attendance for ' : ' to start attendance for ', el('b', b.querySelector('b').textContent)), ready().length > 1 ? el('p', 'Another class? Move with ', el('kbd', '↑'), el('kbd', '↓')) : '');
  }
  document.addEventListener('keydown', e => {
    if ($('#p-choose').hidden || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('.newroom,#new-room,#room-keys')) return; const all = ready(), on = $('#rooms .on'), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && all.length) { e.preventDefault(); const b = all[(all.indexOf(on) + step + all.length) % all.length]; b.focus(); b.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && !e.target.closest?.('.bar button')) { e.preventDefault(); if (!e.repeat) on?.click(); }
    else if (/^[1-9]$/.test(e.key) && !e.repeat) { const b = $('#rooms').children[e.key - 1]; if (b?.matches('.room:not(:disabled)')) { b.focus(); b.click(); } }
  });
  // The Enter that sent the password must never also start a class, and two presses must never start two.
  async function begin(c, b) {
    if (starting || performance.now() - shownAt < 500) return; starting = true; const at = performance.now();
    // Its first session makes the class list, so that is said before anyone can scan.
    if (!c.students && !c.live) {
      const sure = NT.ask(`${c.name} is empty`, 'Everyone who scans will join it.', [{ text: 'Go back', kind: 'soft' }, { text: 'Start', run: () => performance.now() - at > 500 }]); document.querySelector('dialog[open] [type=submit]').focus();
      if (!await sure) { starting = false; return b.focus(); }
    }
    full(true); const free = NT.spin(b);
    try { await open((await api(`/classrooms/${c.id}/start`, { method: 'POST' })).session); }
    catch (x) { if (x.status === 401) return leave('Please log in again.'); toast(x.message); free(); b.focus(); } finally { starting = false; }
  }
  // The login is back at once, also without internet. The server hears of it meanwhile, and the next login waits for that.
  const inside = v => { try { return v === undefined ? sessionStorage.getItem('nt-in') : v ? sessionStorage.setItem('nt-in', v) : sessionStorage.removeItem('nt-in'); } catch { return null; } };
  let leaving = null; const out = () => { inside(null); const p = leaving = api('/logout', { method: 'POST', timeout: 5000 }).catch(() => {}).then(() => { if (leaving === p) leaving = null; }); };
  const leave = msg => { document.querySelector('dialog[open]')?.shut?.(); stop(); out(); code(msg); };
  $('#leave').onclick = () => leave();

  // Outside a class, 5 minutes without a key, a press or the mouse logs this computer out, and clears anything left typed.
  const IDLE = 5 * 60e3; let used = Date.now(), told = 0;
  for (const k of ['keydown', 'pointerdown', 'pointermove']) document.addEventListener(k, () => {
    idle(); used = Date.now(); if (own || L || $('#p-choose').hidden || used - told < 60e3) return;
    told = used; api('/stay', { method: 'POST' }).catch(x => { if (x.status === 401) leave('Please log in again.'); });
  }, true);
  function idle() {
    if (own || L) return used = Date.now(); if (Date.now() - used < IDLE) return; used = Date.now();
    if (!$('#p-choose').hidden) leave('Logged out after 5 minutes without use.'); else if (!$('#p-mail').hidden || !$('#p-code').hidden && $('#code').value) code();
  }
  setInterval(idle, 2000); document.addEventListener('visibilitychange', idle);

  /* Lecture */
  const store = id => 'nt-unsaved-' + id;
  async function open(id) {
    const s = await api('/sessions/' + id);
    if (s.ended_at) return own ? location.replace('/professor#lecture=' + id) : leave('This session has ended.');
    let waiting = []; try { const x = JSON.parse(saved(store(id))); if (Array.isArray(x)) waiting = x.filter(m => m?.id && m.roll && m.show); } catch {}
    L = { ...s, codes: [], next: 0, clock: [], off: null, closesAt: null, acked: 0, added: 0, offline: false, hold: 0, asked: new Map(), askers: [] };
    L.m = new Marking({ students: s.students, marks: s.marks, waiting, changed: draw });
    $('#l-class').textContent = s.class; titled(L); filling(L); $('#end').textContent = own ? 'End session' : 'End session & log out'; grow = true; awake(true);
    document.title = `${s.class} attendance`; show('p-live'); $('#type').value = ''; $('#type').focus(); draw();
    const me = L;
    poll(me); frame(me);
  }
  function stop() { if (L) L.dead = true; L = null; calling = place = over = null; shut?.(); awake(false); }
  // The whole screen from the start, so the QR is as big as it can be. Esc then skips a number, and holding it leaves full screen.
  const full = async on => { try { if (!on) return document.fullscreenElement && await document.exitFullscreen(); if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await navigator.keyboard?.lock?.(['Escape']); } catch {} };
  // A browser allows that only after a press, so a lecture opened by a link or a reload takes the screen at the first one.
  let grow = false; for (const k of ['pointerup', 'keydown']) document.addEventListener(k, e => { if (!grow || !L || e.key === 'Escape') return; grow = false; if (!e.target.closest?.('#tools')) full(true); });
  // The computer must not sleep while a class is scanning.
  let lamp; const awake = async on => { try { if (!on) { const x = lamp; lamp = null; return await x?.release(); } const x = await navigator.wakeLock?.request('screen'); if (L) lamp = x; else x?.release(); } catch {} };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && L) awake(true); });
  const extend = async e => {
    const l = L, free = NT.spin(e.currentTarget), was = l.closesAt; l.hold++;
    try { const r = await api(`/sessions/${l.id}/extend`, { method: 'POST' }); l.added++; l.closesAt = performance.now() + r.closes_in; l.roll = { from: Math.max(0, was - performance.now()), at: performance.now() }; }
    catch (x) { toast(x.message); } finally { l.hold--; free(); T.focus(); }
  };
  $('#more').onclick = $('#qr-msg button').onclick = extend;
  const later = (l, fn, ms) => setTimeout(() => { if (!l.dead) fn(l); }, ms);

  async function poll(l) {
    if (l.dead) return;
    const began = l.acked, added = l.added; let wait = 1000;
    try {
      const r = await api(`/sessions/${l.id}/live?from=${l.next}`, { timeout: l.offline ? 12000 : 6000 });
      if (l.dead) return;
      const now = performance.now();
      l.offline = false;
      // The server's clock, seen from here. A slow answer makes it look late, and then every QR code would show late and be too
      // old when it is scanned, so the quickest of the last few answers decides. It is also right again at once after a sleep.
      const c0 = r.codes[0], at = r.now ?? (c0 && c0.n * STEP - c0.in); if (at) { l.clock.push(at - now); if (l.clock.length > 8) l.clock.shift(); l.off = Math.max(...l.clock); }
      l.codes.push(...r.codes);
      if (l.codes.length) l.next = l.codes[l.codes.length - 1].n + 1;
      // The QR may stop early if someone closed it elsewhere, so this always replaces.
      if (added === l.added) l.closesAt = now + r.closes_in;
      heard(l, r.asks); if (r.ended && !l.m.queue.length) return finish(l);
      if (r.size !== l.students.length) r.marks = await renew(l); // the newer of the two answers
      // A reply that set off before a save finished is already out of date.
      if (began === l.acked) { l.m.setServer(r.marks); if (r.name !== undefined && !l.naming) rename(l, r.name, r.class); }
      draw(); doubt(l, r.strangers);
    } catch (x) { if (l.dead) return; if (closed(x) && !l.ending) return gone(l, x); if (!closed(x)) { l.offline = true; wait = 2000; draw(); } }
    later(l, poll, wait);
  }
  // Someone joined the class, so the list is read again. What is being typed stays.
  async function renew(l) {
    const s = await api('/sessions/' + l.id); l.students = s.students; l.joins = s.joins; l.by_scan = s.by_scan; l.fresh = s.fresh; filling(l);
    l.m = Object.assign(new Marking({ students: s.students, marks: s.marks, waiting: l.m.queue, changed: draw }), { text: l.m.text, popup: l.m.popup, line: l.m.line, recent: l.m.recent, undoable: l.m.undoable }); return s.marks;
  }
  async function save(l) {
    if (l.saving || l.waiting || l.dead || !l.m.queue.length) return;
    l.saving = true; const batch = l.m.batch(); let again = 0;
    try {
      const r = await api(`/sessions/${l.id}/marks`, { body: { marks: batch }, timeout: 8000 });
      l.acked++; l.offline = false; l.m.saved(batch, r.marks);
    } catch (x) { if (closed(x)) { if (!l.ending) gone(l, x); return; } l.offline = true; again = 1500; draw(); }
    finally { l.saving = false; }
    if (again) { l.waiting = true; later(l, () => { l.waiting = false; save(l); }, again); } else if (l.m.queue.length) save(l);
  }
  // The session is over for this screen. While it is being ended from here, that is expected, so only the end itself speaks.
  const closed = x => x.status === 404 || x.status === 401;
  function gone(l, x) {
    if (l.dead) return; if (l.sent) return finish(l); // ended from here, but the reply was lost
    const n = l.m.queue.length; stop(); if (own) return location.replace('/professor');
    // Logged out from the dashboard, or by a new password. The session goes on, and marks not saved yet wait here for the next login.
    if (x.status === 401) return leave('This computer was logged out. Log in to continue the session.');
    saved(store(l.id), null); leave('This session was ended on another device.' + (n ? ` ${n} ${n === 1 ? 'mark was' : 'marks were'} not saved.` : ''));
  }

  /* QR: drawn here from codes sent ahead, so it keeps turning without a network */
  const STEP = 1500; let shown; const put = (n, k, v) => { if (n[k] !== v) n[k] = v; };
  function frame(l) {
    if (l.dead) return;
    const now = performance.now(), open = l.closesAt !== null && now < l.closesAt;
    const there = now + l.off; while (l.codes.length > 1 && l.codes[1].n * STEP <= there) l.codes.shift();
    const c = l.codes[0], live = open && c && there < c.n * STEP + STEP + 4500;
    if (live && shown !== c) paint(shown = c);
    put($('#qr-msg'), 'hidden', live || l.closesAt === null);
    if (!live && l.closesAt !== null) { put($('#qr-msg p'), 'textContent', open ? 'Reconnecting' : 'Scanning is closed'); put($('#qr-msg button'), 'hidden', open); put($('#qr-msg small'), 'hidden', open); }
    closing(l, now, open);
    // Time left to scan, so it never closes by surprise. Adding time shows, and works, only in the last 3 minutes.
    let ms = open ? l.closesAt - now : 0; const s = Math.ceil(ms / 1000);
    if (l.roll) { const p = (now - l.roll.at) / 450; if (p < 1 && !calm.matches) ms = l.roll.from + (ms - l.roll.from) * (1 - (1 - p) ** 3); else l.roll = null; }
    const see = Math.ceil(ms / 1000), t = l.closesAt === null ? '' : `${Math.floor(see / 60)}:${String(see % 60).padStart(2, '0')}`;
    if ($('#left').textContent !== t) {
      $('#left').textContent = t; $('#left-say').hidden = !($('#more').hidden = s > 180);
      // The end is told little by little: from 3 minutes the clock warms up, from 1 it is red, and in the last 10 seconds it beats.
      const c = $('#clock').classList; c.toggle('warm', s <= 180); c.toggle('soon', s <= 60); $('.heat').style.opacity = Math.max(0, 1 - s / 180); $('#run').style.transform = `scaleX(${Math.min(1, ms / 600e3)})`;
      if (open && s <= 10 && !calm.matches) $('#left').animate([{ transform: 'scale(1.09)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
    later(l, frame, 50);
  }
  // It closes by itself 5 seconds after nobody is left to mark, or 10 seconds after the time is up. Any key or press starts
  // the seconds again, so nobody is cut off while marking, and it waits for marks that are not saved yet.
  function closing(l, now, open) {
    const done = !l.joins && l.left === 0 && !l.offer && !l.askers.length && l.students.length > 0 && !l.naming; if (!done) l.stay = false;
    const why = l.closesAt === null || l.ending || l.hold || l.offline || l.m.queue.length ? null : done && !l.stay ? 'done' : open ? null : 'time';
    if (why !== l.why || !l.due) { l.why = why; l.wait = why === 'done' ? 5000 : 10000; l.due = why && now + l.wait; }
    const s = why ? Math.max(1, Math.ceil((l.due - now) / 1000)) : 0, bye = $('#bye'); put(bye, 'hidden', why !== 'done'); if ($('#out').classList.contains('byes') !== (why === 'done')) $('#out').classList.toggle('byes');
    const say = (own ? 'Ending in ' : 'Logging out in ') + s; put($('#qr-msg small'), 'textContent', why ? say : '');
    if (why === 'done') { if (!bye.firstChild) bye.replaceChildren(el('b.num'), el('span'), el('div.meter', el('i')), el('button.btn.soft', { type: 'button', onclick: stay }, 'Keep open', el('kbd', 'Esc'))); if (bye.firstChild.textContent !== String(s)) { bye.firstChild.textContent = s; bye.children[1].textContent = own ? 'Ending the session' : 'Saving and logging out'; if (!calm.matches) bye.firstChild.animate([{ opacity: .3, transform: 'translateY(.5rem)' }, {}], { duration: 220, easing: 'ease-out' }); } bye.querySelector('i').style.transform = `scaleX(${(l.due - now) / l.wait})`; }
    if (why && now >= l.due) conclude(l);
  }
  const stay = () => { if (L) { L.stay = true; T.focus(); } };
  for (const k of ['keydown', 'pointerdown']) document.addEventListener(k, () => { if (L) L.due = 0; }, true);
  function paint({ size, bits }) {
    const b = Uint8Array.from(atob(bits), x => x.charCodeAt(0)), edge = 2, all = size + 2 * edge, px = Math.max(8, Math.ceil(1000 / all)), cv = $('#qr'), g = cv.getContext('2d');
    cv.width = cv.height = all * px; g.fillStyle = '#e6e8ea'; g.fillRect(0, 0, cv.width, cv.width); g.fillStyle = '#000';
    for (let i = 0; i < size * size; i++) if (b[i >> 3] & (128 >> (i & 7))) g.fillRect((i % size + edge) * px, (Math.floor(i / size) + edge) * px, px, px);
  }

  /* Requests: students in the class who could not scan, above everyone else, the longest waiting first. */
  const WHY = { camera: 'Camera not working', scan: 'The QR did not scan', passkey: 'Passkey not working', list: 'Not on the class list' }, SLIDE = 'cubic-bezier(.22,1,.36,1)';
  const queue = $('#queue'), asks = new Map(); let fedAsks; queue.append(el('h2', el('i'), el('b'), el('span', 'Are they here?')), el('div'));
  // Kept in the order they came, so the arrows know who is next. Whoever is marked leaves, whether by hand, by a scan or on another device.
  const heard = (l, now = []) => { for (const k of l.asked.values()) k.open = false; for (const k of now) l.asked.set(k.roll, { ...l.asked.get(k.roll), ...k, open: true }); };
  // More than six are shown by the end of their numbers, batch by batch, until every one is answered.
  const turns = l => { const r = [...l.asked.keys()]; return l.lots ? r.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : r; };
  const waiting = l => { const left = () => turns(l).map(r => l.asked.get(r)).filter(k => (l.m.byRoll.has(k.roll) ? !l.m.of(k.roll).by : k.open && !k.done)), q = left(); if (l.lots ? !q.length : q.length > 6) { l.lots = !l.lots; return left(); } return q; };
  // An ordinary mark, which also works without internet. Only someone missing from the class list has to be added by the server first.
  async function decide(l, roll, present) {
    if (l.m.byRoll.has(roll)) return l.m.mark(roll, present); const k = l.asked.get(roll); if (!k || k.done) return; k.done = present ? 'in' : 'in no'; draw();
    try { const { more } = await api('/requests/' + k.id, { body: { approve: present } }); if (!l.dead) toast(more ? `${k.name} and ${more} more from the same batch: Added and marked present` : `${k.name}: ${present ? 'Added to the class and marked present' : 'Request rejected'}`); }
    catch (x) { if (l.dead || x.code === 'answered') return; k.done = null; toast(x.message); draw(); }
  }
  // A click only chooses, so a stray one marks nobody. That one student is then answered, and nobody is chosen after.
  let byClick = false; const pickOut = roll => { if (!L.m.popup || L.m.popup.one) { if (L.m.text || L.m.popup) L.m.escape(); over = null; calling = place = roll; byClick = true; draw(); } T.focus(); };
  // Chosen like anyone in the list below, and answered with the same two keys. The name shows only while there is room.
  const request = k => {
    const [a, n] = end(k.roll), why = WHY[k.unlisted ? 'list' : k.why];
    return el('button.ask', { type: 'button', title: why, 'aria-label': `${k.name}, ${k.roll}, ${why}`, onclick: () => pickOut(k.roll) }, el('b.num', el('i', a), el('strong', n)), el('span', k.name));
  };
  // Whatever has to make room, or closes up again, slides there.
  const glide = (list, change) => { const was = list.map(e => [e.offsetLeft, e.offsetTop]); change(); if (!calm.matches) list.forEach((e, i) => { const x = was[i][0] - e.offsetLeft, y = was[i][1] - e.offsetTop; if ((x || y) && e.offsetParent) e.animate([{ transform: `translate(${x}px,${y}px)` }, {}], { duration: 300, easing: SLIDE }); }); };
  function requests(l) {
    const q = l.askers, into = queue.lastChild; if (fedAsks !== l) { fedAsks = l; asks.clear(); into.replaceChildren(); queue.hidden = true; }
    const fresh = q.filter(k => !asks.has(k.roll)), gone = [...asks].filter(([r]) => !q.some(k => k.roll === r)), size = () => { if (!l.lots) into.querySelectorAll('h3').forEach(h => h.remove()); const n = into.children.length; queue.className = l.lots ? 'lots' + (l.askers.some(k => end(k.roll)[1].length > 2) ? ' wide' : '') : n < 3 ? 'names' : ''; queue.hidden = !n; };
    const stack = () => { const at = into.scrollTop; let was; into.replaceChildren(...l.askers.flatMap(k => { const a = end(k.roll)[0], e = asks.get(k.roll), h = a !== was && el('h3', was = a); return h ? [h, e] : [e]; })); into.scrollTop = at; size(); };
    if (q.length) put(queue.querySelector('span'), 'textContent', !q.some((k, i) => k.batch && q.some((x, j) => j > i && x.batch === k.batch)) ? 'Are they here?' : q.every(k => k.batch === q[0].batch) ? 'Add one, all join' : 'Add one per batch');
    if (q.length) put(queue.querySelector('b'), 'textContent', `${q.length} ${q.every(k => k.unlisted) ? 'not on the class list' : "couldn't scan"}`);
    if (fresh.length) {
      const from = fresh.map(k => cells.get(k.roll)?.getBoundingClientRect());
      glide([...asks.values(), grid], () => { for (const k of fresh) { const e = request(k), next = q.slice(q.indexOf(k) + 1).map(x => asks.get(x.roll)).find(Boolean); asks.set(k.roll, e); if (next) next.before(e); else into.append(e); } if (l.lots) stack(); else size(); });
      // It rises out of its place in the list below.
      if (!calm.matches) { queue.animate([{ background: 'var(--met)' }, {}], { duration: 1100, easing: 'ease-out' }); fresh.forEach((k, i) => { const e = asks.get(k.roll), a = from[i], b = e.getBoundingClientRect(); e.style.transformOrigin = '0 0'; e.animate([a ? { transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${Math.min(1, a.width / b.width || 1)})`, opacity: .3 } : { transform: 'translateY(2rem) scale(.94)', opacity: 0 }, {}], { duration: 520, easing: SLIDE }); }); }
    }
    if (!gone.length) return;
    for (const [r, e] of gone) { asks.delete(r); e.inert = true; e.className = 'ask ' + (l.asked.get(r).done || (!l.m.byRoll.has(r) ? 'out' : l.m.of(r).present ? 'in' : 'in no')); }
    setTimeout(() => { if (fedAsks === l) glide([...asks.values(), grid], () => { gone.forEach(([, e]) => e.remove()); if (l.lots) stack(); else size(); }); }, calm.matches ? 0 : 300);
  }

  /* Screen */
  const row = (s, ...x) => [el('b', s.name), el('span.num', s.roll), ...x];
  // Everyone still unmarked, in roll number order, so the class knows who answers next. It reads down, then across. When all of
  // them fit, their names show too. If not, only the end of each number shows, under the letters they share.
  const grid = $('#miss'); let cells = new Map(), wide = 1, fed, calling = null, place = null, over = null;
  const end = roll => /^(.*?)(\d+)$/.exec(roll)?.slice(1) || ['', roll], live = g => [...g.lastChild.children].filter(b => !b.disabled);
  // The biggest size that fits is worked out, not tried on screen, because laying the list out again for every try made each key
  // slow on an old computer. The heights of a row and of a heading are read once for each size of screen.
  const SIZES = ['names', 'names two', '', 'mid', 'small']; let room, rowOf, head, done;
  function fit() {
    const r = parseFloat(getComputedStyle(document.documentElement).fontSize), W = grid.clientWidth, H = grid.clientHeight, w = W / r; if (!W) return;
    const all = [...grid.querySelectorAll('section')], was = grid.className;
    if (room !== `${W} ${H} ${r}`) { room = `${W} ${H} ${r}`; done = null; rowOf = SIZES.map(size => { grid.className = size; return parseFloat(getComputedStyle(grid).getPropertyValue('--h')) * r; }); grid.className = was; head = grid.querySelector('h3')?.offsetHeight || 0; }
    const many = all.map(g => live(g).length), now = many.join() + wide; if (done?.now !== now || done.grid !== all[0]) {
      let size, n, high, k = 0;
      for (; k < SIZES.length; k++) {
        if (k === 1 && w <= 30) continue;
        size = SIZES[k]; n = k < 2 ? k + 1 : Math.max(1, Math.floor((w / [5.8, 5, 3.9][k - 2] + .1) / wide));
        high = .7 * r + many.reduce((sum, x, i) => { const rows = Math.ceil(x / n) || 1; return sum + (all[i].firstChild.nodeName === 'H3' ? head : 0) + rows * rowOf[k] + (rows - 1) * .4 * r; }, 0);
        if (high <= H + 1) break;
      }
      all.forEach((g, i) => { const rows = g.rows = Math.ceil(many[i] / n) || 1, t = `repeat(${rows},var(--h))/repeat(${n},minmax(0,1fr))`; if (g.lay !== t) g.lastChild.style.gridTemplate = g.lay = t; });
      // Two requests give up their names and share one line before the list is cut off.
      if (high > H + 1 && asks.size > 1 && queue.classList.contains('names')) requestAnimationFrame(() => { if (asks.size > 1) queue.classList.remove('names'); });
      const next = size + (high > H + 1 ? ' long' : ''); if (was !== next) grid.className = next; done = { now, grid: all[0] };
      // Names coming in, or leaving again, fade so the change is easy to follow.
      if (was.includes('names') !== next.includes('names') && !calm.matches) grid.animate([{ opacity: .25 }, {}], { duration: 220, easing: 'ease-out' });
    }
    point();
  }
  // One marker slides to whoever is chosen, so the eye can follow it.
  const dot = el('i.dot-now');
  function point() {
    for (const [r, e] of asks) e.classList.toggle('now', r === calling); (asks.get(calling) || cells.get(calling))?.scrollIntoView({ block: 'nearest' });
    const b = cells.get(calling); grid.querySelector('.now')?.classList.remove('now'); dot.classList.toggle('on', !!b); if (!b) { dot.fresh = true; return; }
    if (dot.fresh) { dot.style.transition = 'none'; } b.classList.add('now'); const at = [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight]; dot.style.transform = `translate(${at[0]}px,${at[1]}px)`; dot.style.width = at[2] + 'px'; dot.style.height = at[3] + 'px';
    if (dot.fresh) { dot.offsetWidth; dot.style.transition = ''; dot.fresh = false; }
  }
  function list(l) {
    const up = new Set(l.askers.map(k => k.roll)), all = l.m.unmarked.filter(s => !up.has(s.roll)), here = new Set(all.map(s => s.roll));
    if (fed !== l || all.some(s => !cells.has(s.roll))) {
      fed = l; cells = new Map(); const groups = new Map();
      for (const s of all) {
        const [a, n] = end(s.roll), b = el('button', { type: 'button', 'aria-label': `${s.name}, ${s.roll}`, onclick: () => pickOut(s.roll) }, el('b.num', n), el('span', s.name));
        cells.set(s.roll, b); groups.has(a) ? groups.get(a).push(b) : groups.set(a, [b]);
      }
      wide = all.some(s => end(s.roll)[1].length > 2) ? 1.35 : 1; grid.replaceChildren(dot, ...[...groups].map(([a, b]) => el('section', a && el('h3', a), el('div', b)))); return fit();
    }
    const gone = [...cells].filter(([r]) => !here.has(r)); if (!gone.length) return;
    for (const [r, b] of gone) { cells.delete(r); b.disabled = true; b.className = up.has(r) ? 'up' : l.m.of(r).present ? 'in' : 'in no'; if (over === r) over = null; }
    // They turn green or red for a moment, then the rest close up together.
    setTimeout(() => { for (const [, b] of gone) { const g = b.closest('section'); b.remove(); if (g && !g.querySelector('button')) g.remove(); } fit(); }, calm.matches ? 0 : 300);
  }
  // Also when the list comes back after being hidden, as after undoing "Mark all present".
  new ResizeObserver(() => fit()).observe(grid);
  // The name under the mouse. It changes only on reaching another student, and goes a moment after the mouse leaves the list,
  // so neither the gaps nor the edges make it flicker. Nothing else changes or moves.
  let away; const hover = roll => { clearTimeout(away); if (over !== roll) { over = roll; draw(); } };
  grid.addEventListener('pointermove', e => { const b = e.pointerType === 'mouse' && e.target.closest('button:not(:disabled)'), at = b && [...cells].find(([, x]) => x === b); if (at) hover(at[0]); });
  grid.addEventListener('pointerleave', () => { clearTimeout(away); away = setTimeout(hover, 400, null); });
  // The arrows go through the list. It moves only when a key is pressed: if the student on screen scans by themselves, they stay
  // there as present, so the next Enter can never land on someone else.
  function call(by) {
    byClick = false;
    // Whoever asked comes first, wherever the list was left.
    const q = L.askers.map(k => k.roll); if (!calling && by > 0 && q.length) { calling = place = q[0]; return draw(); }
    const all = [...turns(L), ...L.m.students.map(s => s.roll).filter(r => !L.asked.has(r))], on = new Set([...q, ...L.m.unmarked.map(s => s.roll)]), at = all.indexOf(calling || place); let i = at;
    if (calling || !on.has(all[at])) { if (at < 0 && by < 0) i = all.length; do i += by; while (all[i] && !on.has(all[i])); }
    if (all[i]) calling = place = all[i]; else if (by > 0 || !calling) calling = place = null; draw();
  }
  function across(by) {
    byClick = false;
    const g = cells.get(calling)?.closest('section'); if (!g) return call(by); const b = live(g), i = b.indexOf(cells.get(calling)), near = by > 0 ? g.nextSibling : g.previousSibling, next = near?.matches('section') && near;
    const to = b[i + by * g.rows] || (by > 0 && Math.floor(i / g.rows) < Math.floor((b.length - 1) / g.rows) ? b.at(-1) : next && live(next).at(by > 0 ? 0 : -1)); if (!to) return;
    calling = place = [...cells].find(([, x]) => x === to)[0]; draw();
  }
  // Two presses that quick are one slip, which would mark the next student too.
  let last = 0; const answer = present => { if (performance.now() - last < 250) return; last = performance.now(); const r = calling, i = L.askers.findIndex(k => k.roll === r), done = L.m.of(r).by;
    // After a request comes the next one. After the last it stops, so one Enter too many never marks someone who did not ask.
    if (byClick) { byClick = false; calling = null; } else if (i < 0) call(1); else calling = place = L.askers[i + 1]?.roll || null;
    if (!done) decide(L, r, present);
  };
  // A number nobody in this class has: a student without a phone who is not on the list yet. The first Enter looks them up at the
  // college and shows who it is, the next one adds them. So a mistyped number never adds anyone.
  async function look(l, text) {
    let found; const m = l.m; try { found = await api(`/sessions/${l.id}/find?n=${encodeURIComponent(text)}`); } catch { return; }
    if (l.dead || !found.length || l.m.text || l.m.popup || calling || shut || l.m === m && m.recent[0]?.text !== text) return;
    l.offer = { text, options: found, at: found.length > 1 ? -1 : 0, since: performance.now() }; draw();
  }
  async function enroll(l) {
    const o = l.offer, s = o?.options[o.at]; if (!s || o.busy || performance.now() - o.since < 400) return; o.busy = true; const id = crypto.randomUUID();
    try {
      await api(`/sessions/${l.id}/enroll`, { body: { id, roll: s.roll } }); l.acked++; if (l.dead) return; const marks = await renew(l); l.acked++; if (l.dead) return; l.m.setServer(marks); if (l.offer === o) l.offer = null;
      l.m.undoable.push({ id, roll: s.roll, present: true, before: { present: false, by: null } }); if (!l.m.text && !l.m.popup) l.m.popup = { text: o.text, options: [l.m.byRoll.get(s.roll)], at: 0, one: true, fresh: true };
      draw();
    } catch (x) { o.busy = false; if (!l.dead) toast(x.message); }
  }
  const pass = () => { L.offer = null; draw(); }, step = by => { const o = L.offer, n = o.options.length; o.at = o.at < 0 ? (by > 0 ? 0 : n - 1) : (o.at + by + n) % n; draw(); };
  // Undo says what the student is now, not only that something was undone.
  const undo = () => {
    const m = L.m; if (m.popup?.one) m.escape(); const u = m.undo(); if (!u) return toast('Nothing to undo', null, 1300);
    if (!u.all && calling && !m.of(u.roll).by) { calling = place = u.roll; draw(); }
    const free = u.all?.filter(x => !m.of(x.roll).by).length, now = u.all || m.of(u.roll);
    toast(u.all ? `${free} ${free === 1 ? 'student' : 'students'}: Unmarked` : `${m.byRoll.get(u.roll)?.name || u.roll}: ${!now.by ? 'Unmarked' : now.present ? 'Present' : 'Absent'}`, null, 1300);
  };
  // What each key does now. Pressing the words does the same.
  const keys = (...list) => el('div.keys', list.filter(Boolean).map(x => x.nodeType ? x : (([k, t, fn]) => el(fn ? 'button' + (/present$/i.test(t) ? '.yes' : /^(Absent|Reject)$/.test(t) ? '.no' : '') : 'span', fn && { type: 'button', onclick: () => { fn(); T.focus(); } }, el('kbd', k), t))(x)));
  const mark = p => el('em' + (p ? '' : '.no'), p ? 'Present' : 'Absent');
  let picked, clear; const SHOWN = 1000, HELD = 8000;
  function draw() {
    if (!L?.m) return; const l = L, m = l.m, t = T, p = m.popup, now = performance.now();
    const total = m.students.length, on = m.count; NT.count($('#n'), on); put($('#here'), 'textContent', l.joins && on === total ? 'joined' : `of ${total} present`); $('#fill').style.transform = `scaleX(${total ? on / total : 0})`; refresh?.();
    if (t.value !== m.text) t.value = m.text;
    const w = m.queue.length; saved(store(l.id), w ? JSON.stringify(m.queue) : null); if (w) save(l);
    // Marks are kept on this computer until the internet is back, so only that needs saying.
    const c = $('#l-class'); c.classList.toggle('wait', l.offline); put(c, 'textContent', l.offline ? 'Reconnecting' : l.class);

    // One line under the box says what is happening, always the same height, so the numbers below never jump.
    const typed = m.text.trim(), f = p ? p.options : typed ? m.found : [], many = f.length > 1;
    if (typed || p) calling = null; if (typed || p || calling) l.offer = null; const o = l.offer;
    // A wrong number shows until the next one, and a pasted list shows all of its wrong ones.
    m.recent.forEach(r => { r.at ??= now; }); const lost = [...new Set(m.recent.filter(r => r.status === 'Not found' && now - r.at < 5000 && m.recent[0].at - r.at < 100).map(r => r.text))].reverse().join(', '), none = n => el('div.r.big.none', `No student with ${n}`);
    const said = m.recent.find(r => r.roll && now - r.at < SHOWN), is = r => m.of(r).present, left = l.left = m.unmarked.length;
    // A name goes by itself a second after the key that brought it, or eight while Backspace can still change it. The next number
    // takes its place at once. After that Backspace does nothing, as nobody is shown.
    const since = p?.one ? p.since ??= now : said?.at; clearTimeout(clear);
    if (since != null) clear = setTimeout(() => { if (L !== l) return; if (p?.one && m.popup === p) m.escape(); else draw(); }, (p?.one ? HELD : SHOWN) + 5 - (now - since));
    l.askers = waiting(l); if (calling && !m.byRoll.has(calling) && !l.askers.some(k => k.roll === calling)) calling = null; requests(l); list(l);
    if (pocket) put($('#by-hand'), 'textContent', l.askers.length ? `${l.askers.length} couldn't scan` : l.joins ? 'Wrong class?' : 'Mark by hand'); $('.side').classList.toggle('some', left > 0);
    // Always in the same place, with the name it takes back. Its space is kept even while empty, so nothing above it moves.
    const u = m.undoable.at(-1), b = $('#back'), text = u ? u.all ? `all ${u.all.length}` : m.byRoll.get(u.roll)?.name || u.roll : ''; b.classList.toggle('on', !!u); put(b, 'disabled', !u); if (b.said !== text + u?.id) { b.said = text + u?.id; b.replaceChildren(el('kbd', 'Ctrl'), '+', el('kbd', 'Z'), el('b', 'Undo'), el('span', text)); if (u && !calm.matches) b.animate([{ opacity: 0, transform: 'translateY(.8rem)' }, {}], { duration: 200, easing: 'ease-out' }); }
    const wait = p ? [...m.line, typed].filter(Boolean).join(', ') : '', what = JSON.stringify([l.id, f.map(s => [s.roll, is(s.roll)]), p?.at, p?.text, typed, wait, calling, calling && m.of(calling), over, lost, left, l.askers.length, on === total, o && [o.text, o.at], said && [said.roll, said.at, is(said.roll)]]);
    if (what === picked) return; picked = what;
    $('#out').classList.toggle('many', many || o?.options.length > 1);
    if (o?.options.length > 1) {
      $('#pick').replaceChildren(el('h2', `${o.text} is not in this class`, el('small', 'Who is it?')), el('div.opts', { role: 'listbox', 'aria-label': 'Students at the college with this number' }, o.options.map((s, i) => el('button.r.opt', { type: 'button', role: 'option', 'aria-selected': String(i === o.at), onclick: () => { o.at = i; draw(); T.focus(); } }, row(s)))), keys(['↑ ↓', 'Choose'], o.at >= 0 ? ['Enter', 'Add, present', () => enroll(l)] : ['Esc', 'Skip', pass]));
      $('#pick [aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); return;
    }
    if (many) {
      const n = p ? p.text : typed, choose = i => { if (!m.popup) m.enter(); m.choose(i); t.focus(); };
      $('#pick').replaceChildren(el('h2', `${f.length} students share ${n}`, wait && el('small', 'Next: ' + (wait.length > 18 ? wait.slice(0, 18) + '…' : wait))),
        el('div.opts', { role: 'listbox', 'aria-label': 'Students sharing this number' }, f.map((s, i) => el('button.r.opt', { type: 'button', role: 'option', 'aria-selected': String(i === p?.at), onclick: () => choose(i) }, row(s, is(s.roll) && mark(true))))), keys(['↑ ↓', 'Choose'], ['Enter', 'Present'], p?.at >= 0 && ['Backspace', 'Absent'], ['Esc', 'Skip']));
      const at = $('#pick [aria-selected=true]'); at?.scrollIntoView({ block: 'nearest' }); if (at && !calm.matches) at.animate([{ transform: `translateY(${at === at.parentNode.firstChild ? '' : '-'}.9rem)`, opacity: .6 }, {}], { duration: 140, easing: 'ease-out' }); return;
    }
    const who = m.byRoll.get(calling) || l.asked.get(calling), add = calling && !m.byRoll.has(calling), by = calling && m.of(calling).by, pop = said && now - said.at < 50 ? '.pop' : '';
    const choose = left ? [['↑ ↓', 'Choose', () => call(1)], !l.joins && el('button.quiet', { type: 'button', onclick: everyone }, 'Mark all present')] : [], under = !calling && over && !m.of(over).by && m.byRoll.get(over);
    const [top, ...hints] = p ? [el('div.r.big.ok' + (p.fresh && now - p.since < 50 ? '.pop' : ''), row(f[0], mark(true))), ['Backspace', 'Absent', () => m.choose(0, false)], ['Esc', 'Leave', () => m.escape()]]
      : f.length ? [el('div.r.big.hit', row(f[0], m.of(f[0].roll).by && mark(is(f[0].roll)))), ['Enter', 'Present', () => m.enter()]]
      : /\d/.test(typed) ? [none(typed), ['Enter', 'Find at college', () => { m.enter(); look(l, typed); }]]
      : o ? [el('div.r.big.hit', row(o.options[0])), ['Enter', 'Add, present', () => enroll(l)], ['Esc', 'Skip', pass], el('span.newcomer', 'Not in class')]
      : by ? [el('div.r.big' + (is(calling) ? '.ok' : '.bad'), row(who, mark(is(calling)))), ['↓', 'Next', () => call(1)]]
      : calling ? [el('div.r.big.hit', row(who)), ['Enter', add ? 'Add, present' : 'Present', () => answer(true)], ['Backspace', add ? 'Reject' : 'Absent', () => answer(false)]]
      : lost ? [none(lost)]
      : under ? [el('div.r.big.over', row(under)), ...choose]
      : said ? [el('div.r.big' + (is(said.roll) ? '.ok' : '.bad') + pop, row(said, mark(is(said.roll))))]
      : [el('div.r.big.idle', el('b', l.joins && !left ? '' : l.askers.length && left === l.askers.filter(k => m.byRoll.has(k.roll)).length ? 'Everyone else is marked' : left ? `${left} unmarked` : on === total ? 'Everyone is present' : 'Everyone is marked')), ...choose];
    $('#pick').replaceChildren(top, keys(...hints)); point();
  }

  /* Questions open beside the QR, never on it. */
  const panel = $('#ask'); let shut, refresh;
  const beside = (label, ...x) => new Promise(done => {
    shut?.(); panel.setAttribute('aria-label', label); panel.replaceChildren(...x.flat().filter(Boolean)); panel.hidden = false; $('.low').classList.add('asking'); $('.side').classList.add('asks');
    shut = v => { shut = refresh = null; panel.hidden = true; panel.replaceChildren(); $('.low').classList.remove('asking'); $('.side').classList.remove('asks'); T.focus(); done(v); };
  });
  const T = $('#type');
  T.oninput = () => L?.m.type(T.value);
  T.onpaste = e => { e.preventDefault(); L?.m.type(T.value + e.clipboardData.getData('text').replace(/[\s;]+/g, ',')); };
  document.addEventListener('keydown', e => {
    if (!L || $('#p-live').hidden) return;
    if ($('.side').inert) return e.preventDefault();
    if (shut) {
      if (e.key === 'Escape') { e.preventDefault(); shut(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const b = [...panel.querySelectorAll('button')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); }
      return;
    }
    if (e.target.closest?.('button') && (e.key === 'Enter' || e.key === ' ') && (!e.target.closest('#pick') || e.target.closest('.quiet'))) return;
    if (L.offer && /^(Enter|Escape|Backspace|ArrowUp|ArrowDown)$/.test(e.key)) { e.preventDefault(); if (e.repeat && e.key === 'Enter') return; return e.key === 'Enter' ? enroll(L) : /^Arrow/.test(e.key) ? L.offer.options.length > 1 && step(e.key === 'ArrowDown' ? 1 : -1) : pass(); }
    const m = L.m; if (m.popup?.one && !m.text && /^Arrow/.test(e.key)) m.escape();
    const idle = !m.popup && !m.text;
    if (e.key === 'Enter') { e.preventDefault(); if (e.repeat) return; if (calling && idle) return answer(true); const text = m.text.trim(), odd = /\d/.test(text) && (!m.popup || m.popup.one) && !m.found.length; m.enter(); if (odd) look(L, text); }
    // Only when nothing is typed, so it still fixes a wrong number, and holding it down never marks anyone.
    else if (e.key === 'Backspace' && !m.text && (calling || m.popup?.at >= 0)) { e.preventDefault(); if (e.repeat) return; if (calling) answer(false); else m.choose(m.popup.at, false); }
    // An arrow also opens the choice while the shared number is still being typed.
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (m.popup && !m.popup.one || m.found.length > 1)) { e.preventDefault(); if (!m.popup) m.enter(); m.move(e.key === 'ArrowDown' ? 1 : -1); }
    else if (idle && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); call(e.key === 'ArrowDown' ? 1 : -1); }
    else if (idle && calling && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); across(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'Escape' && idle && !calling && !$('#bye').hidden) { e.preventDefault(); stay(); }
    else if (e.key === 'Escape' && calling) { e.preventDefault(); calling = null; draw(); }
    else if (e.key === 'Escape') { if (!document.fullscreenElement || m.popup || m.text) e.preventDefault(); m.escape(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    // Typing works even if the field lost focus. Focusing now lets this key land in it.
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== T) T.focus();
  });
  $('#back').onclick = () => { if (L) { undo(); T.focus(); } };
  // The key drawn on the screen goes down with the real one.
  const NAMES = { Enter: 'Enter', Backspace: 'Backspace', Escape: 'Esc', ArrowUp: '↑ ↓', ArrowDown: '↑ ↓', z: 'Z', Control: 'Ctrl' };
  document.addEventListener('keydown', e => { if (!L || e.repeat || calm.matches) return; const n = NAMES[e.key]; if (n) for (const k of document.querySelectorAll('.side kbd')) if (k.textContent === n) k.animate([{ transform: 'translateY(.25rem) scale(.92)', background: 'var(--met)', color: '#fff' }, {}], { duration: 260, easing: 'ease-out' }); });
  $('#s-ic').innerHTML = icon('search'); $('#tick').innerHTML = icon('check'); $('#full').innerHTML = icon('full');
  $('#full').onclick = () => { full(!document.fullscreenElement); T.focus(); };
  // Those two buttons are for whoever holds the mouse, so they show only while it moves.
  let rest; document.addEventListener('pointermove', () => { $('.side').classList.add('moved'); clearTimeout(rest); rest = setTimeout(() => $('.side').classList.remove('moved'), 2500); });

  /* Everyone at once, only with the projector password */
  async function everyone() {
    const l = L, n = el('h1'), box = el('input.field', { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 64, 'aria-label': 'Projector password', placeholder: 'Projector password' }), err = el('p.err', { role: 'alert' }), go = el('button.btn', 'Mark all present');
    const form = el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (go.disabled) return; const free = NT.spin(go); err.textContent = ''; l.hold++;
      try {
        // Marks just made go first, so someone marked absent a moment ago can't come back as present.
        for (let i = 0; (l.m.queue.length || l.saving) && i < 32; i++) { save(l); await new Promise(r => setTimeout(r, 125)); } if (l.dead) return; if (l.m.queue.length) throw new Error("Some marks aren't saved yet. Check the internet, then try again.");
        const r = await api(`/sessions/${l.id}/everyone`, { body: { password: box.value } }); l.acked++; if (l.dead) return; l.m.everyone(r.all); shut?.(); l.m.setServer(r.marks); draw(); }
      catch (x) { err.textContent = x.message; box.select(); if (!calm.matches) box.animate([0, -1, 1, -.6, .4, 0].map(d => ({ transform: `translateX(${d * .7}rem)` })), { duration: 320 }); } finally { l.hold--; free(); }
    } }, box, err, el('div.acts', go, el('button.btn.soft', { type: 'button', onclick: () => shut() }, 'Cancel', el('kbd', 'Esc'))));
    hide(box, true); const asked = beside('Mark all present', n, form); refresh = () => { if (!l.left) return shut(); n.textContent = l.left === 1 ? 'Mark 1 present' : `Mark all ${l.left} present`; }; refresh(); box.focus(); await asked;
  }

  /* The wrong class on the screen. The same computer goes on with the right one, and nobody stays in the wrong one. */
  const filling = l => { $('.side').classList.toggle('joins', !!l.joins); $('#join').hidden = !l.joins; };
  // Many who scan but aren't on this list, and almost nobody who is: then it asks by itself, once.
  const doubt = (l, n = 0) => {
    if (l.joins || l.sure || shut || calling || l.offer || l.m.busy || l.ending) return; const odd = Math.max(n, [...l.asked.values()].filter(k => k.open && k.unlisted).length);
    if (l.by_scan ? !elsewhere(l, odd) : odd < 5 || l.m.count * 3 > odd) return; l.sure = true; wrong(l, true);
  };
  // In a class that fills by scanning, many new students are normal. What tells is that almost nobody from before has come, once
  // there was time to scan.
  const before = l => l.m.students.filter(s => !l.fresh.includes(s.roll)), back = l => before(l).filter(s => l.m.of(s.roll).present).length;
  function elsewhere(l, odd) {
    const old = before(l).length, came = back(l), n = odd + l.fresh.length, secs = l.off === null ? 0 : (performance.now() + l.off - new Date(l.started_at)) / 1000;
    return old >= 5 && came * 10 <= old && (n >= 20 ? secs > (came ? 120 : 60) : n >= 8 && !came && secs > 150);
  }
  async function wrong(l, many) {
    const b = (text, v, soft = '') => el('button.btn' + soft, { type: 'button', onclick: () => shut(v) }, text), keep = b('Keep going', false, '.soft'), p = el('p');
    // With nobody in it yet, there is nothing to lose and nothing to ask.
    if (many || l.m.count) {
      const asked = beside('Wrong class?', el('h1', 'Wrong class?'), p, el('div.acts', b('Switch class', true), keep));
      refresh = () => { const n = l.joins ? l.m.students.length : l.m.count; p.textContent = l.joins ? `${n} joined ${l.class}. Switching takes them out again.` : many && l.fresh.length ? `${l.fresh.length} new here, but ${back(l) ? 'almost ' : ''}nobody from earlier sessions of ${l.class}. Switching takes the new ones out again.`
        : many ? `Most of these students aren't in ${l.class}.` : `${n} ${n === 1 ? 'is' : 'are'} marked present in ${l.class}. This session will be archived${l.fresh.length ? `, and the ${l.fresh.length} who joined in it leave the class again` : ''}.`; };
      refresh(); keep.focus(); if (!await asked || l.dead) return;
    }
    const free = NT.spin($('#end')); l.ending = true;
    try {
      const { out: gone } = await api(`/sessions/${l.id}/switch`, { method: 'POST' }); saved(store(l.id), null); if (own) { stop(); return location.assign('/professor'); }
      try { await choose(); } catch { return leave('Log in to choose the right class.'); } if (gone) toast(`${gone} ${gone === 1 ? 'student' : 'students'} taken out of ${l.class}`);
    } catch (x) { if (!l.dead) toast(x.message); } finally { l.ending = false; free(); if (!l.dead) T.focus(); }
  }
  $('#join i').innerHTML = icon('people'); $('#join button').onclick = () => wrong(L); if (pocket) $('#by-hand').onclick = e => { if (L?.joins && !L.askers.length) { e.preventDefault(); wrong(L); } };

  /* The session's name, the same one the dashboard shows. Changing it opens beside the QR like every other question. */
  const rename = (l, name, room = l.class) => { if (l.name === name && l.class === room) return; l.name = name; l.class = room; document.title = `${room} attendance`; titled(l); };
  const titled = l => $('#l-name').replaceChildren(el('span', l.name || 'Session ' + l.nth), el('i', { svg: 'edit' }));
  $('#l-name').onclick = async () => {
    const l = L, box = el('input.field', { autocomplete: 'off', spellcheck: 'false', maxlength: 80, value: l.name || '', 'aria-label': 'Session name', placeholder: 'Session ' + l.nth }), err = el('p.err', { role: 'alert' }), go = el('button.btn', 'Save');
    const form = el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (go.disabled) return; const v = box.value.trim(); if (v === (l.name || '')) return shut?.(); const free = NT.spin(go); err.textContent = ''; l.hold++;
      try { await api('/sessions/' + l.id, { method: 'PATCH', body: { name: v } }); l.acked++; l.name = v || null; if (l.dead) return; titled(l); if (panel.contains(box)) shut?.(); toast('Saved', null, 1300); }
      catch (x) { err.textContent = x.message; box.focus(); } finally { l.hold--; free(); }
    } }, box, err, el('div.acts', go, el('button.btn.soft', { type: 'button', onclick: () => shut() }, 'Cancel', el('kbd', 'Esc'))));
    // It doesn't end by itself with everyone marked while a name is being typed. When the time is up it still does.
    const asked = beside('Rename session', el('h1', 'Rename session'), form); l.naming = true; box.focus(); box.select(); await asked; l.naming = false;
  };

  /* End */
  $('#end').onclick = async () => {
    const l = L, why = l.m.busy;
    if (why) { toast(why === 'typing' ? 'Finish or clear the number you are typing first.' : 'Choose or skip the shared number first.'); return T.focus(); }
    // Someone who opened the wrong class sees it early on. Later, or in a class that is filling, there is another place for it.
    const none = !l.m.count && !l.m.queue.length && !l.m.server.size, early = l.off === null || performance.now() + l.off - new Date(l.started_at) < 5 * 60e3, p = el('p'), b = (text, v, soft = true) => el('button.btn' + (soft ? '.soft' : ''), { type: 'button', onclick: () => shut(v) }, text), keep = b('Keep going');
    const asked = beside('End session', el('h1', 'End session?'), p, el('div.acts', b(own ? 'End session' : 'End & log out', 'end', false), !l.joins && (none || early) && b('Wrong class?', 'wrong'), keep));
    // Students can still scan while this is open, so the number keeps up.
    refresh = () => { const n = l.m.students.length - l.m.count; p.textContent = none && n === l.m.students.length ? (l.askers.length ? 'Nobody is marked present yet.' : 'Nobody is marked, so it will not count for anyone.') : n ? `${n} will be marked absent.` : l.joins ? `${l.m.count} joined, all present.` : 'Everyone is present.'; if (l.askers.length) p.textContent += ` You can still answer the ${l.askers.length === 1 ? 'request' : l.askers.length + ' requests'} later, on your page.`; };
    refresh(); keep.focus(); // so a stray Enter never ends a class
    const go = await asked;
    if (l.dead || !go) return;
    return go === 'end' ? conclude(l) : wrong(l);
  };
  async function conclude(l) {
    if (l.dead || l.ending) return; l.ending = true; shut?.(); const free = NT.spin($('#end')), side = $('.side');
    try {
      for (let i = 0; l.m.queue.length && i < 40; i++) { save(l); await new Promise(r => setTimeout(r, 250)); }
      if (l.m.queue.length) return toast("Some marks aren't saved yet. Check the internet, then end again.");
      side.inert = true; l.sent = true; // nothing can be marked while it ends, as it would be lost
      finish(l, await api(`/sessions/${l.id}/end`, { method: 'POST' }));
    } catch (x) { if (!l.dead && !closed(x)) toast(x.message); } finally { side.inert = false; l.ending = false; l.due = 0; free(); if (!l.dead) T.focus(); }
  }
  // A classroom computer is logged out the moment the session ends. The result stays for 5 seconds, then the login is back.
  function finish(l, t) {
    if (l.dead) return; t = t || { total: l.students.length, present: l.m.count }; stop(); show('p-ended'); if (!own) out(); const k = l.askers?.length, wait = k ? `${k} ${k === 1 ? 'request is' : 'requests are'} waiting on your page` : '';
    $('#e-what').replaceChildren(`${l.class}, `, el('span', NT.when(l.started_at, { weekday: 'short', day: 'numeric', month: 'short' }))); $('#e-n').textContent = l.joins && t.present && t.present === t.total ? `${t.present} joined, all present` : t.present ? `${t.present} present, ${t.total - t.present} absent` + (wait && `. ${wait}`) : wait || 'Nobody was present, so it does not count';
    $('#e-acts').hidden = !own; $('#e-out').textContent = own ? '' : 'Logged out';
    if (own) $('#e-acts').replaceChildren(el('a.btn', { href: '/professor#lecture=' + l.id, onclick: () => full(false) }, 'See attendance')); else timer = setTimeout(code, 5000);
  }

  (async () => {
    try {
      if (own) return await open(own);
      const { user } = await api('/me');
      if (!user) return code();
      if (user.session) return await open(user.session).catch(x => { if (x.offline) throw x; return leave('This session has ended.'); });
      // Opened again, it asks for the password, so closing the window never leaves someone's classes open. A reload stays in.
      if (!inside()) return leave();
      await choose();
    } catch (x) { if (x.offline) { code(x.message); setTimeout(() => location.reload(), 5000); } else if (own) location.replace('/'); else code(); }
  })();
})();
