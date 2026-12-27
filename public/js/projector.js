(() => {
  const { api, el, icon, $, ask, toast, saved } = NT;
  // /projector uses the classroom PC's password sign-in. /projector#<lecture> is the
  // same screen opened from the professor's own sign-in.
  const own = /^#[0-9a-f-]{36}$/i.test(location.hash) ? location.hash.slice(1) : null;
  NT.useScreen(!own);
  let L = null, timer; // the lecture on screen, and the time until this PC signs itself out
  const show = id => { clearInterval(timer); document.querySelectorAll('body>section').forEach(s => { s.hidden = s.id !== id; if (s.id === id) $('#boot')?.remove(); }); };

  /* Password */
  function code(msg) { stop(); document.querySelector('dialog')?.close(); document.title = 'NTProxy projector'; show('p-code'); $('#code').value = ''; $('#code-err').textContent = msg || ''; $('#code').focus(); }
  $('#code-form').onsubmit = async e => {
    e.preventDefault(); const free = NT.spin($('#code-form .wide'));
    try { await api('/projector', { body: { password: $('#code').value } }); await choose(); }
    catch (x) { if (x.code === 'wait') return mail('', x.message); $('#code-err').textContent = x.message; $('#code').select(); } finally { free(); }
  };
  /* Or a code by email. It opens only this screen, the same as the password. */
  const mailbox = (...x) => { $('#p-mail main').replaceChildren(el('img.logo', { src: '/img/logo.svg', alt: '' }), ...x.flat()); show('p-mail'); $('#p-mail input').focus(); };
  function mail(value = '', msg = '') {
    const err = el('p.err', { role: 'alert', style: 'margin-top:.8rem' }, msg), box = el('input.field', { type: 'email', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'name@iiitsurat.ac.in', 'aria-label': 'College email', style: 'margin-top:1.75rem' }), b = el('button.btn.wide', 'Send code'); box.value = value;
    const send = async email => ({ ...await api('/code', { body: { email }, timeout: 30000 }), at: Date.now() });
    mailbox(el('h1', 'Projector login'), el('p.sub', 'Enter your college email to get a code'), el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); const free = NT.spin(b); err.textContent = '';
      try { const c = await send(box.value); mailbox(CodeStep(c, { done: choose, send: () => send(c.email), back: () => mail(c.email) })); } catch (x) { err.textContent = x.message; } finally { free(); }
    } }, box, err, b), el('button.link', { type: 'button', onclick: () => code() }, 'Use the password instead'));
  }
  $('#by-mail').onclick = () => mail();
  $('#peek').innerHTML = icon('eye'); $('#peek').onclick = () => { const i = $('#code'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; $('#peek').setAttribute('aria-label', on ? 'Hide password' : 'Show password'); i.focus(); };
  $('#code').oninput = () => { $('#code-err').textContent = ''; };

  /* Choose */
  async function choose() {
    stop();
    const [{ user }, rooms] = await Promise.all([api('/me'), api('/classrooms')]);
    if (!user) return code();
    $('#who').textContent = user.name;
    $('#rooms').replaceChildren(...rooms.map(c => el('button.room.panel', { onclick: e => begin(c, e.currentTarget), disabled: !c.students }, el('span', el('b', c.name), c.live ? el('span.live.mut', el('i.dot.on'), 'Running now. Press to continue') : el('span.mut', c.students ? `${c.students} students${c.last ? `, last session ${NT.when(c.last, { weekday: 'short', day: 'numeric', month: 'short' })}` : ', no sessions yet'}` : 'No students yet')), el('span.go', { svg: 'right' }))));
    if (!rooms.length) $('#rooms').append(el('p.mut', { style: 'font-size:1.6rem;text-align:center;grid-column:1/-1' }, 'No classrooms yet. Create one on your own computer or phone, then come back.'));
    show('p-choose'); $('#rooms button')?.focus();
    // Nobody stays signed in on a shared PC. The server ends it at the same moment.
    timer = setTimeout(() => leave('Signed out because nobody used this screen.'), user.left);
  }
  async function begin(c, b) { const free = NT.spin(b); try { await open((await api(`/classrooms/${c.id}/start`, { method: 'POST' })).session); } catch (x) { toast(x.message); free(); } }
  const leave = async msg => { stop(); await api('/logout', { method: 'POST' }).catch(() => {}); code(msg); };
  $('#leave').onclick = () => leave();

  /* Lecture */
  const store = id => 'nt-unsaved-' + id;
  async function open(id) {
    const s = await api('/sessions/' + id);
    if (s.ended_at) return own ? location.replace('/professor#lecture=' + id) : choose();
    let waiting = []; try { waiting = JSON.parse(saved(store(id))) || []; } catch {}
    L = { ...s, codes: [], next: 0, closesAt: null, sent: 0, acked: 0, offline: false };
    L.m = new Marking({ students: s.students, marks: s.marks, waiting, changed: draw });
    $('#l-class').textContent = s.class; $('#l-prof').textContent = s.professor;
    document.title = `${s.class} attendance`; fed = ''; show('p-live'); $('#type').value = ''; $('#type').focus(); draw();
    const me = L;
    poll(me); frame(me); tick(me);
  }
  function stop() { if (L) L.dead = true; L = null; }
  $('#more').onclick = async e => { const l = L, free = NT.spin(e.currentTarget); try { await api(`/sessions/${l.id}/extend`, { method: 'POST' }); toast('Scanning stays open 5 more minutes'); } catch (x) { toast(x.message); } finally { free(); T.focus(); } };
  const later = (l, fn, ms) => setTimeout(() => { if (!l.dead) fn(l); }, ms);

  async function poll(l) {
    if (l.dead) return;
    const began = l.acked; let wait = 1000;
    try {
      const r = await api(`/sessions/${l.id}/live?from=${l.next}`, { timeout: 6000 });
      if (l.dead) return;
      const now = performance.now();
      l.offline = false;
      l.codes.push(...r.codes.map(c => ({ ...c, at: now + c.in })));
      if (l.codes.length) l.next = l.codes[l.codes.length - 1].n + 1;
      // The QR may stop early if someone closed it elsewhere, so this always replaces.
      l.closesAt = now + r.closes_in;
      if (r.ended && !l.m.queue.length) return finish(l);
      if (r.size !== l.students.length) { const s = await api('/sessions/' + l.id); l.students = s.students; l.m = Object.assign(new Marking({ students: s.students, marks: s.marks, waiting: l.m.queue, changed: draw }), { text: l.m.text, popup: l.m.popup, scans: l.m.scans, line: l.m.line, recent: l.m.recent, undoable: l.m.undoable }); }
      // A reply that set off before a save finished is already out of date.
      if (began === l.acked) l.m.setServer(r.marks);
      draw();
    } catch (x) { if (l.dead) return; if (x.status === 404 || x.status === 401) return gone(l); l.offline = true; wait = 2000; draw(); }
    later(l, poll, wait);
  }
  async function save(l) {
    if (l.saving || l.waiting || l.dead || !l.m.queue.length) return;
    l.saving = true; const batch = l.m.batch(); let again = 0;
    try {
      const r = await api(`/sessions/${l.id}/marks`, { body: { marks: batch }, timeout: 8000 });
      l.acked++; l.offline = false; l.m.saved(batch, r.marks);
    } catch (x) { if (x.status === 404 || x.status === 401) return gone(l); l.offline = true; again = 1500; draw(); }
    finally { l.saving = false; }
    if (again) { l.waiting = true; later(l, () => { l.waiting = false; save(l); }, again); } else if (l.m.queue.length) save(l);
  }
  function gone(l) {
    if (l.dead) return; const n = l.m.queue.length; stop(); if (own) return location.replace('/professor');
    leave('This session was ended on another device.' + (n ? ` ${n} ${n === 1 ? 'mark was' : 'marks were'} not saved.` : ''));
  }

  /* QR: drawn here from codes sent ahead, so it keeps turning without a network */
  let shown;
  function frame(l) {
    if (l.dead) return;
    const now = performance.now(), open = l.closesAt !== null && now < l.closesAt;
    while (l.codes.length > 1 && l.codes[1].at <= now) l.codes.shift();
    const c = l.codes[0], live = open && c && now < c.at + 1500 + 4500;
    if (live && shown !== c) paint(shown = c);
    $('#qr-msg').hidden = live || l.closesAt === null;
    if (!live && l.closesAt !== null) { $('#qr-msg p').textContent = open ? 'Reconnecting. You can keep typing.' : 'Scanning is closed. You can keep typing.'; $('#qr-msg button').hidden = open; }
    // Time left to scan, so it never closes by surprise.
    const s = open ? Math.ceil((l.closesAt - now) / 1000) : 0, say = l.closesAt === null ? '' : open ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left to scan` : 'Scanning is closed';
    if ($('#left').textContent !== say) { $('#left').textContent = say; $('.count .left').classList.toggle('soon', open && s <= 60); }
    later(l, frame, 50);
  }
  function paint({ size, bits }) {
    const b = Uint8Array.from(atob(bits), x => x.charCodeAt(0)), edge = 4, all = size + 2 * edge, px = Math.max(8, Math.ceil(1000 / all)), cv = $('#qr'), g = cv.getContext('2d');
    cv.width = cv.height = all * px; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.width); g.fillStyle = '#000';
    for (let i = 0; i < size * size; i++) if (b[i >> 3] & (128 >> (i & 7))) g.fillRect((i % size + edge) * px, (Math.floor(i / size) + edge) * px, px, px);
  }
  $('#qr-msg button').onclick = e => { const free = NT.spin(e.currentTarget); api(`/sessions/${L.id}/extend`, { method: 'POST' }).catch(x => toast(x.message)).finally(() => { free(); $('#type').focus(); }); };
  function tick(l) { $('#clock').textContent = NT.when(Date.now(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); later(l, tick, 5000); }

  /* Screen */
  // Everyone who scanned, newest first, apart from the marks typed by hand.
  let fed = '', known = new Set();
  function feed(m) {
    const now = m.scanned, key = L.id + ':' + now.join(); if (key === fed) return;
    const first = !fed.startsWith(L.id + ':'); fed = key;
    $('#sn').textContent = now.length || '';
    $('#feed').replaceChildren(...(now.length ? now.map(r => el('div' + (first || known.has(r) ? '' : '.fresh'), { role: 'listitem' }, el('span', m.byRoll.get(r).name), el('small.mut', r))) : [el('p.mut', 'Names appear here as students scan.')]));
    known = new Set(now);
  }
  // Everyone still not present. Pressing a name marks them, and pressing again takes it back.
  $('#missing').onclick = async () => {
    const l = L, list = l.m.students.filter(blank);
    const box = el('div.miss', list.map(s => el('button', { type: 'button', onclick: e => { const b = e.currentTarget, to = !b.classList.contains('in'); if (l.dead) return; l.m.mark(s.roll, to); b.classList.toggle('in', to); b.setAttribute('aria-pressed', String(to)); } }, el('b.num', s.roll), el('span', s.name))));
    const wait = ask('Not marked yet', el('div', el('p.mut', { style: 'margin-top:.5rem' }, 'Press a name to mark that student present.'), box), [{ text: 'Done' }], 'wide-d'); document.querySelector('dialog [type=submit]').focus(); await wait; T.focus();
  };
  // Neither scanned nor marked by hand. Someone marked absent on purpose is not here.
  const blank = s => { const x = L.m.of(s.roll); return !x.present && !x.by; };
  const chip = (p, again) => el('span.chip.' + (p ? 'ok' : 'no'), again ? 'Already ' + (p ? 'present' : 'absent') : p ? 'Present' : 'Absent');
  const keys = list => $('#keys').replaceChildren(...list.map(([k, t]) => el('span', el('kbd', k), t)));
  let top;
  function draw() {
    if (!L?.m) return; const m = L.m, pick = $('#pick'), list = $('#recent'), t = $('#type');
    const total = m.students.length, here = m.count; NT.count($('#n'), here); $('#of').textContent = total; $('#fill').style.width = (total ? 100 * here / total : 0) + '%';
    const left = here < total ? m.students.filter(blank).length : 0; $('#missing').textContent = left ? `${left} not marked` : here < total ? 'All marked' : 'All present'; $('#missing').disabled = !left;
    feed(m);
    if (t.value !== m.text) t.value = m.text;
    const w = m.queue.length; saved(store(L.id), w ? JSON.stringify(m.queue) : null);
    const s = $('#save'); s.className = L.offline ? 'wait' : 'mut';
    s.textContent = L.offline ? `Reconnecting${w ? `, ${w} ${w === 1 ? 'mark' : 'marks'} waiting` : ''}` : w ? 'Saving' : 'Saved';
    if (w) save(L);
    const p = m.popup; list.hidden = !!p; $('.spot').classList.toggle('asking', !!p);
    if (p) {
      const wait = [...m.line, m.text.trim()].filter(Boolean).join(', ');
      pick.replaceChildren(el('div.q', `Mark which ${p.text.replace(/^-/, '')} ${p.present ? 'present' : 'absent'}?`, wait && el('span', 'Next: ' + (wait.length > 24 ? wait.slice(0, 24) + '…' : wait))),
        el('div.opts', { role: 'listbox', 'aria-label': 'Students sharing this number' }, p.options.map((o, i) => el('button.ln.opt', { type: 'button', role: 'option', 'aria-selected': String(i === p.at), onclick: () => { m.choose(i); t.focus(); } }, el('span.nm', o.name, el('small', o.roll)), chip(m.of(o.roll).present)))));
      pick.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
      return keys([['↑ ↓', 'Choose'], ['Enter', p.present ? 'Present' : 'Absent'], ['Esc', 'Skip']]);
    }
    const typed = m.text.trim().replace(/^-/, ''), f = typed ? m.found : [];
    pick.replaceChildren(...(!typed ? [] : f.length === 1 ? [el('div.ln.hit', el('span.nm', f[0].name, el('small', f[0].roll)), chip(m.of(f[0].roll).present))]
      : [el('div.ln.none', f.length ? `${f.length} students share ${typed}` : 'No student with this number')]));
    if (m.recent[0] !== top) { top = m.recent[0]; list.scrollTop = 0; }
    list.replaceChildren(...(m.recent.length ? m.recent.map(r => (r.roll
      ? el('div.ln' + (r.seen ? '' : ((r.seen = 1), '.fresh')), el('span.nm', r.name), el('span.mut', r.roll), chip(m.of(r.roll).present, r.again))
      : el('div.ln', el('span.nm', r.text), el('span.chip', r.status)))) : typed ? [] : [el('p.mut', 'No phone? Type the end of a roll number, such as 12, and press Enter. For several, type 12, 15, 31.')]));
    keys([['Enter', m.absent ? 'Absent' : 'Present'], ['-12', 'Absent'], ['Esc', 'Clear'], ['Ctrl Z', 'Undo']]);
  }
  const T = $('#type');
  T.oninput = () => L?.m.type(T.value);
  T.onpaste = e => { e.preventDefault(); L?.m.type(T.value + e.clipboardData.getData('text').replace(/[\s;]+/g, ',')); };
  document.addEventListener('keydown', e => {
    if (!L || $('#p-live').hidden || document.querySelector('dialog')) return;
    if (e.target.closest?.('button') && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('.opts')) return;
    const m = L.m;
    if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) m.enter(); }
    else if (e.key === 'ArrowDown' && m.popup) { e.preventDefault(); m.move(1); }
    else if (e.key === 'ArrowUp' && m.popup) { e.preventDefault(); m.move(-1); }
    else if (e.key === 'Escape') { if (!document.fullscreenElement || m.popup || m.text) e.preventDefault(); m.escape(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); const u = m.undo(); toast(u ? `Undone: ${m.byRoll.get(u.roll)?.name || u.roll}` : 'Nothing to undo'); }
    // Typing works even if the field lost focus. Focusing now lets this key land in it.
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== T) T.focus();
  });
  $('#s-ic').innerHTML = icon('search'); $('#tick').innerHTML = icon('check'); $('#full').innerHTML = icon('full');
  $('#full').onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); T.focus(); };

  /* End */
  $('#end').onclick = async () => {
    const l = L, why = l.m.busy;
    if (why) { toast(why === 'typing' ? 'Finish or clear the number you are typing first.' : 'Choose or skip the shared number first.'); return T.focus(); }
    const n = l.m.count, none = !n && !l.m.queue.length && ![...l.m.server].length;
    const go = await ask('End this session?', none ? 'Nobody has been marked, so it will not count for anyone. You can discard it.' : `${n} of ${l.students.length} are present. Students can still scan until you end it.`,
      [{ text: 'Keep going', kind: 'soft' }, none && { text: 'Discard', kind: 'warn', value: 'discard' }, { text: 'End session', value: 'end' }].filter(Boolean));
    if (l.dead) return;
    if (go === 'discard') { try { await api('/sessions/' + l.id, { method: 'DELETE' }); stop(); return leaveTo(); } catch (x) { toast(x.message); } }
    if (go === 'end') {
      for (let i = 0; l.m.queue.length && i < 40; i++) { save(l); await new Promise(r => setTimeout(r, 250)); }
      if (l.m.queue.length) { toast("Some marks aren't saved yet. Check the internet, then end again."); return T.focus(); }
      try { return finish(l, await api(`/sessions/${l.id}/end`, { method: 'POST' })); } catch (x) { toast(x.message); }
    }
    T.focus();
  };
  const leaveTo = () => (own ? location.assign('/professor') : choose().catch(() => code()));
  function finish(l, t) {
    if (l.dead) return; t = t || { total: l.students.length, present: l.m.count }; stop(); document.querySelector('dialog')?.close(); show('p-ended');
    $('#e-what').textContent = `${l.class}, ${NT.when(l.started_at, { weekday: 'short', day: 'numeric', month: 'short' })}`; $('#e-p').textContent = t.present; $('#e-a').textContent = t.total - t.present;
    $('#e-acts').replaceChildren(...(own ? [el('a.btn', { href: '/professor#lecture=' + l.id }, 'See attendance')] : [el('button.btn', { onclick: () => leave() }, 'Sign out now'), el('button.btn.soft', { onclick: () => choose().catch(() => leave()) }, 'Another classroom')]));
    $('#e-out').hidden = !!own; if (own) return;
    let n = 10; const count = () => { $('#e-out').textContent = `This PC signs out in ${n} ${n === 1 ? 'second' : 'seconds'}`; if (!n--) leave(); };
    count(); timer = setInterval(count, 1000);
  }

  (async () => {
    try {
      if (own) return await open(own);
      const { user } = await api('/me');
      if (!user) return code();
      if (user.session) return await open(user.session).catch(x => { if (x.offline) throw x; return choose(); });
      await choose();
    } catch (x) { if (x.offline) { code(x.message); setTimeout(() => location.reload(), 5000); } else if (own) location.replace('/'); else code(); }
  })();
})();
