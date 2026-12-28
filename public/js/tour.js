// The walkthrough for professors: an example class they watch, a practice session on the real projector page,
// then two places to begin on their own dashboard. It creates nothing and asks the server for nothing.
const Tour = (() => {
  const { el } = NT, SOFT = 'cubic-bezier(.22,1,.36,1)', EASE = 'cubic-bezier(.45,.05,.25,1)', calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  // On a phone the same steps are drawn upright, and the practice PC is worked with one button at a time.
  const S = matchMedia('(max-width:860px)').matches, W = S ? 340 : 820, H = S ? 380 : 400;
  const { name: CLASS, password: PASS, students: PEOPLE, qr: QRS } = EXAMPLE, LOGO = '/img/logo.svg', img = k => el('img' + (k || ''), { src: LOGO, alt: '' });
  const word = () => el('span.name', el('span.nt', 'NT'), 'Proxy'), brand = () => el('span.brand', el('img', { src: LOGO, alt: '', width: 34, height: 34 }), word());

  /* Movement. A scene is a list of soft moves, and leaving it stops all of them. */
  class Gone extends Error {}
  let run = null; const halt = () => { if (run) run.dead = true; };
  async function play(scene) {
    halt(); const r = run = { dead: false }, wait = ms => new Promise((ok, no) => setTimeout(() => (r.dead ? no(new Gone()) : ok()), calm ? 0 : ms));
    const to = async (n, frames, ms = 700, o = {}) => { if (r.dead) throw new Gone(); Object.assign(n.style, frames.at(-1)); if (!calm) n.animate(frames, { duration: ms, easing: o.ease || SOFT, delay: o.delay || 0, fill: 'backwards' }); await wait(ms * .8 + (o.delay || 0)); };
    const come = (n, ms = 800, o = {}) => to(n, [{ opacity: 0, transform: `translate(${o.x || 0}px,${o.y ?? 16}px) scale(${o.s || 1})` }, { opacity: 1, transform: 'none' }], ms, o), go = (n, ms = 500) => to(n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], ms);
    const write = async (n, text, ms) => { for (let i = 1; i <= text.length; i++) { n.textContent = text.slice(0, i); await wait(ms + (i * 37 % 40)); } };
    const free = p => { p.catch(() => {}); }; // starts a move without waiting for it
    try { await scene({ wait, to, come, go, write, free }); } catch (e) { if (!(e instanceof Gone)) throw e; }
  }
  // A mouse pointer that glides, and a soft ring when it presses.
  function hand(m, stage) {
    const c = el('div.cur.off', el('i.tap')), T = p => `translate(${p[0]}px,${p[1]}px)`; let at = S ? [250, 350] : [620, 380];
    c.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M5 2.500v17l4.600-4.300 2.900 6.600 3-1.300-2.900-6.500h6.300z" fill="#10191f" stroke="#fff" stroke-width="1.500" stroke-linejoin="round"/></svg>'); stage.append(c);
    const spot = n => { const a = stage.getBoundingClientRect(), b = n.getBoundingClientRect(), k = a.width / W || 1; return [(b.left - a.left + b.width * .62) / k, (b.top - a.top + b.height * .55) / k]; };
    return {
      async to(n, ms) { const p = spot(n), from = at; at = p; await m.to(c, [{ transform: T(from), opacity: c.style.opacity || 0 }, { opacity: 1, offset: .25 }, { transform: T(p), opacity: 1 }], ms, { ease: EASE }); await m.wait(ms * .22); },
      async press(n) { if (!calm) { c.firstChild.animate([{ opacity: .45, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.7)' }], { duration: 750, easing: 'ease-out' }); n.animate([{ transform: 'none' }, { transform: 'scale(.965)' }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' }); } await m.wait(330); },
      leave: () => m.to(c, [{ opacity: 1, transform: T(at) }, { opacity: 0, transform: T([at[0] + 40, at[1] + 50]) }], 700)
    };
  }
  // Pictures are drawn once at one size and scaled to the room there is.
  const fit = () => { document.querySelectorAll('.tour .stagebox').forEach(b => b.firstChild.style.setProperty('--k', Math.min(1.3, b.clientWidth / W, b.clientHeight / H))); if (S) document.querySelectorAll('.tour .pc').forEach(b => b.style.setProperty('--p', b.clientWidth / 1120)); };
  const again = fn => el('button.again', { type: 'button', onclick: fn }, 'Play again');
  function picture(reset, scene, ...parts) { const s = el('div.stage', { 'aria-hidden': 'true' }, parts); reset(); return { box: el('div.stagebox', s), start: () => play(m => { reset(); return scene(m, s); }) }; }
  function paint(cv, { size, bits }) { const b = Uint8Array.from(atob(bits), x => x.charCodeAt(0)), e = 2, px = 12, g = cv.getContext('2d'); cv.width = cv.height = (size + 2 * e) * px; g.fillStyle = '#e6e8ea'; g.fillRect(0, 0, cv.width, cv.width); g.fillStyle = '#000'; for (let i = 0; i < size * size; i++) if (b[i >> 3] & (128 >> (i & 7))) g.fillRect((i % size + e) * px, (Math.floor(i / size) + e) * px, px, px); }
  const gone = (...n) => n.forEach(x => { x.style.cssText = 'opacity:0'; });

  /* The steps. Each gives its page, and what starts to move once it is there. */
  let me, shut, setNext;
  const welcome = () => ({ node: el('div.page.hello', img('.logo'), el('h1', 'Welcome, ' + me.name), el('p.lead', 'See how NTProxy takes attendance, with an example class.'), el('p.promise', { svg: 'eye' }, 'Just watch and try. Nothing here is saved.')), next: 'Start' });

  function make() {
    const title = el(S ? 'b' : 'h3', CLASS), sub = el(S ? 'small' : 'p.mut', 'Now it needs its students'), tall = S ? '62px' : '42px';
    const nav = el('div.it.new', { svg: 'plus' }, 'New class'), it = S ? el('div.itr', title, sub) : el('div.it.sel', CLASS), typed = el('span'), create = el('span.pill', 'Create'), veil = el('div.veil'), dlg = el('div.dlg', el('b', 'New class'), el('div.fld', typed), create);
    const p = picture(() => { gone(dlg, veil, title, sub); it.style.cssText = 'opacity:0;height:0'; typed.textContent = ''; }, async (m, s) => {
      s.querySelector('.cur')?.remove(); const h = hand(m, s); await m.wait(700); await h.to(nav, 1300); await h.press(nav); m.free(m.to(veil, [{ opacity: 0 }, { opacity: 1 }], 600)); await m.come(dlg, 750, { y: 24, s: .97 });
      await m.wait(250); await m.write(typed, CLASS, 70); await m.wait(350); await h.to(create, 950); await h.press(create); m.free(m.to(veil, [{ opacity: 1 }, { opacity: 0 }], 600)); await m.go(dlg, 480);
      m.free(m.to(it, [{ height: '0px', opacity: 0 }, { height: tall, opacity: 0, offset: .55 }, { height: tall, opacity: 1 }], 950)); m.free(h.leave()); await m.wait(350); await m.come(title, 850); await m.come(sub, 850);
    }, S ? el('div.win.mob', el('div.nmx', img(), word()), el('div.mobh', el('b', 'Your classes'), nav), it, [250, 190, 225].map(w => el('div.ghost', { style: `width:${w}px;margin-top:20px` })), veil, dlg) : el('div.win.mini', el('div.sidebar', el('div.nmx', img(), word()), el('div.it', { svg: 'home' }, 'Home'), el('div.cap', 'Classes'), it, nav), el('div.content', title, sub, [240, 330, 290].map(w => el('div.ghost', { style: `width:${w}px;margin-top:22px` }))), veil), S ? '' : dlg);
    return { node: el('div.page', el('h1', 'One class for each subject'), el('p.lead', 'Press New class and give it a name.'), p.box, again(p.start)), start: p.start };
  }

  function students() {
    const sheet = el('div.win.sheetw', el('header', el('i', 'X'), 'Sheet for Data Structures'), el('div.g', el('u'), el('span.hd', 'Roll No'), el('span.hd', 'Name'), PEOPLE.slice(0, S ? 3 : 7).flatMap((p, i) => [el('u', String(i + 2)), el('span', p.roll), el('span', p.name)]))), file = el('div.filec', { svg: 'people' }, 'CSV');
    const n = el('em'), lines = PEOPLE.slice(0, S ? 3 : 6).map(p => el('div.ln', el('b', p.roll), p.name, el('span', { svg: 'check', style: 'margin-left:auto;display:flex' }))), cls = el('div.win.classw', el('header', el('span', CLASS), n), lines), bar = el('i');
    const p = picture(() => { sheet.style.cssText = bar.style.cssText = ''; gone(file, ...lines); n.textContent = '0 students'; }, async m => {
      m.free(m.come(cls, 1000, S ? { y: 30 } : { x: 30, y: 0 })); await m.come(sheet, 1000, S ? { y: -30 } : { x: -30, y: 0 }); await m.wait(1100);
      m.free(m.to(sheet, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(0,6px) scale(.3)' }], 1000, { ease: EASE })); await m.wait(430); await m.come(file, 800, { y: 0, s: .6 }); await m.wait(550);
      m.free(m.to(bar, [{ transform: S ? 'translateY(-101%)' : 'translateX(-101%)' }, { transform: 'none' }], 1300, { ease: EASE })); m.free(m.to(sheet, [{ opacity: 0, transform: 'none' }, { opacity: .28, transform: 'none' }], 1400, { delay: 350 }));
      await m.to(file, [{ transform: 'none', opacity: 1 }, { transform: S ? 'translate(10px,96px) rotate(4deg)' : 'translate(225px,-22px) rotate(4deg)', opacity: 1, offset: .55 }, { transform: S ? 'translate(0,205px) scale(.55)' : 'translate(448px,0) scale(.55)', opacity: 0 }], 1700, { ease: EASE });
      lines.forEach((x, i) => m.free(m.come(x, 850, { y: 18, delay: i * 150 }))); for (let i = 1; i <= PEOPLE.length; i++) { n.textContent = `${i} students`; await m.wait(30 + i * 3); }
    }, sheet, cls, el('div.path', bar), file);
    return { node: el('div.page', el('h1', 'Add everyone with one file'), el('p.lead', 'Use the student sheet you get for each subject, and save it as a CSV.'), el('p.best', Enroll.BEST), p.box, Enroll.howTo(), again(p.start)), start: p.start };
  }

  function password() {
    const sec = el('span'), box = el('div.win.box1', el('small', 'Projector password'), el('div.sec.caret', sec), el('p', 'Remember it!')), dots = el('span'), cont = el('span.pill', 'Continue'), login = el('div.in', img(), el('h4', 'Projector login'), el('div.pf', dots), cont);
    const cv = el('canvas'), num = el('strong'), qr = el('div.in.qrin', cv, el('div', num, el('span', `of ${PEOPLE.length} present`))), pc = el('div.win.pcw', login, qr), fly = el('div.fly', PASS);
    const p = picture(() => { sec.textContent = dots.textContent = login.style.cssText = ''; gone(qr, fly); num.textContent = '0'; paint(cv, QRS[0]); }, async m => {
      m.free(m.come(pc, 1000, S ? { y: 30 } : { x: 30, y: 0 })); await m.come(box, 1000, S ? { y: -30 } : { x: -30, y: 0 }); await m.wait(300); await m.write(sec, PASS, 85); await m.wait(700);
      await m.to(fly, [{ opacity: 0, transform: 'none' }, { opacity: 1, transform: 'translate(0,-6px)', offset: .2 }, { opacity: 1, transform: S ? 'translate(20px,80px)' : 'translate(230px,-34px)', offset: .6 }, { opacity: 0, transform: S ? 'translate(48px,168px) scale(.7)' : 'translate(436px,30px) scale(.7)' }], 1900, { ease: EASE }); for (let i = 1; i <= PASS.length; i++) { dots.textContent = '•'.repeat(i); await m.wait(38); }
      await m.wait(350); if (!calm) cont.animate([{ transform: 'none' }, { transform: 'scale(.96)' }, { transform: 'none' }], { duration: 480, easing: 'ease-in-out' }); await m.wait(420); m.free(m.go(login, 650)); await m.wait(250); await m.come(qr, 1000, { y: 0, s: .97 });
      for (let i = 1; i <= PEOPLE.length - EXAMPLE.absent.length; i++) { num.textContent = i; if (i % 5 === 0) paint(cv, QRS[i / 5]); await m.wait(110 + i * 7); }
    }, el('div.lab1', 'On your dashboard'), box, el('div.lab2', 'On the classroom PC'), pc, el('div.stand'), fly);
    return { node: el('div.page', el('h1', 'One password starts attendance'), el('p.lead', `You choose it once. In class, type it at ${location.host}/projector on the classroom PC.`), p.box, again(p.start)), start: p.start };
  }

  function practice() {
    const f = el('iframe', { title: 'Practice classroom PC', allow: "fullscreen 'none'" }), B = t => el('b', t), who = PEOPLE[EXAMPLE.absent[1]], title = el('h1', 'Now you try'); let at = 0;
    // On a phone: what the button below the picture does on the pretend PC. Its boxes never open the phone's keyboard.
    const send = k => { f.contentDocument.querySelectorAll('input').forEach(i => { i.inputMode = 'none'; }); f.contentWindow.postMessage({ key: k }, location.origin); }, nap = ms => new Promise(r => setTimeout(r, ms));
    const typeIn = async text => { for (const c of text) { send(c); await nap(75); } await nap(350); send('Enter'); }, act = (text, run) => el('button.btn.act', { type: 'button', onclick: e => { e.currentTarget.disabled = true; run(); } }, text);
    const list = S ? [['Log in', ['Type your projector password on the classroom PC.'], '#code', () => act(`Type ${PASS}`, () => typeIn(PASS))], ['Choose the class', ['Press its number, or click it.'], '.room.on', () => act('Press 1', () => send('1'))], ['Students scan', ['They scan the QR with their phones. Watch them come in.'], ''],
      ['Mark one by hand', [`${who.name}'s phone is dead. Type the end of the roll number.`], '.find', () => act(`Type ${who.roll.slice(-2)} and press Enter`, () => typeIn(who.roll.slice(-2)))], ['End the session', ['The PC logs out by itself.'], '#end', () => act('End session & log out', async () => { f.contentDocument.querySelector('#end').click(); await nap(1100); f.contentDocument.querySelector('#ask .btn')?.click(); })]] : [['Log in', ['Type ', B(PASS), ' and press Enter.'], '#code'], ['Choose the class', ['Press ', B('1'), ' or click it.'], '.room.on'], ['Students scan', ['They scan the QR with their phones. Watch them come in.'], ''], ['Mark one by hand', [`${who.name}'s phone is dead. Type `, B(who.roll.slice(-2)), ' and press Enter.'], '.find'], ['End the session', ['Press ', B('End session & log out'), ', then ', B('End & log out'), '.'], '#end']];
    const li = list.map(([t, p]) => el('li', t, el('p', el('span', p)))), spot = el('div.actbox'), lens = el('div.lens', f);
    const set = n => { at = n; li.forEach((x, i) => { x.className = i < n ? 'ok' : i === n ? 'now' : ''; }); spot.replaceChildren(list[n]?.[3]?.() || ''); if (S) lens.dataset.at = n; f.contentWindow?.postMessage({ point: list[n]?.[2] || '' }, location.origin); };
    const redo = () => { title.textContent = 'Now you try'; setNext('Skip practice', true); set(0); f.contentWindow.location.replace('/practice'); };
    f.onload = () => { set(0); if (!S) f.contentWindow.focus(); }; f.src = '/practice';
    return { node: el('div.page', el('div.play', el('div.coach', el('span.tag', 'Practice, nothing is saved'), title, el('ol', li), S && spot, again(redo)), el('div.pc', S ? lens : f))), next: 'Skip practice', soft: true, frame: f, start: () => set(at),
      hear: what => { const n = { in: 1, live: 2, scanned: 3, marked: 4, ended: 5 }[what]; if (what === 'marked' && at < 2) return; if (n > at || what === 'live') set(n); if (what === 'ended') { title.textContent = 'You did it!'; setNext('Continue'); } } };
  }

  function ready() {
    const c = (i, b, p) => el('div', el('i', { svg: i }), el('b', b), el('p', p)), t = el('span.tickbig', { svg: 'check' }), cards = [c('screen', `Open ${location.host}/projector`, 'On the classroom PC, in any browser.'), c('key', 'Type your projector password', 'It is always on your dashboard.'), c('scan', 'Choose your class', 'The QR opens. Students scan it.')];
    return { node: el('div.page', t, el('h1.big1', 'From now on, all you need to take attendance is a screen and your projector password'), el('p.lead', 'In class, it is just these three steps.'), el('div.day', cards)), next: 'Show me',
      start: () => play(async m => { if (!calm) t.querySelector('path').animate([{ strokeDashoffset: 30 }, { strokeDashoffset: 0 }], { duration: 900, delay: 350, fill: 'backwards', easing: EASE }); cards.forEach((x, i) => m.free(m.come(x, 1000, { y: 22, delay: 450 + i * 260 }))); }) };
  }

  /* Around the steps */
  const STEPS = [welcome, make, students, password, practice, ready], page = () => document.querySelector('.shell');
  let root = null, step = 0, now = null, main, back, next, dots, ctx;
  setNext = (text, soft) => { next.replaceChildren(text); next.className = 'btn' + (soft ? ' soft' : ''); };
  function shell() {
    back = el('button.btn.soft.bk', { type: 'button', svg: 'right', onclick: () => go(step - 1) }, 'Back'); next = el('button.btn', { type: 'button', onclick: () => go(step + 1) }); main = el('main'); now = null;
    dots = STEPS.slice(1).map((_, i) => el('button', { type: 'button', 'aria-label': `Step ${i + 1} of ${STEPS.length - 1}`, onclick: () => go(i + 1) }, el('i')));
    root = el('div.tour' + (S ? '.sm' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'How NTProxy works' }, el('header', brand(), el('button.link.skip', { type: 'button', onclick: finish }, 'Skip')), main, el('footer', back, el('div.dots', dots), next));
    root.onclick = e => { if (!S && now?.frame && !e.target.closest('footer,header,button')) now.frame.contentWindow.focus(); };
    document.body.append(root); page().inert = true; document.documentElement.classList.add('touring');
  }
  function go(n) {
    if (n >= STEPS.length) return finish(); if (n < 0) return; if (!root) shell();
    const by = n < step ? -1 : 1, old = now?.node; halt(); step = n; const s = now = STEPS[n](); NT.saved('nt-tour', String(n));
    if (old) { old.inert = true; if (calm) old.remove(); else old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-46 * by}px)` }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).onfinish = () => old.remove(); }
    main.append(s.node); fit(); if (!calm) [...s.node.children].forEach((x, i) => x.animate([{ opacity: 0, transform: `translateX(${46 * by}px)` }, { opacity: 1, transform: 'none' }], { duration: 950, delay: (old ? 260 : 80) + i * 90, easing: SOFT, fill: 'backwards' }));
    back.style.visibility = dots[0].parentNode.style.visibility = n ? '' : 'hidden'; setNext(s.next || 'Continue', s.soft); dots.forEach((d, i) => { d.classList.toggle('on', i < n); if (i === n - 1) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
    if (!s.frame) { const h = s.node.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
    setTimeout(() => { if (now === s) s.start?.(); }, calm || !old ? 0 : 520);
  }
  function close() { halt(); now = null; const r = root; root = null; if (!r) return; if (calm) r.remove(); else { r.inert = true; r.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease', fill: 'forwards' }).onfinish = () => r.remove(); } }
  const finish = () => { NT.saved('nt-tour', 'done'); close(); point(); };
  addEventListener('message', e => { if (now?.frame && e.origin === location.origin && e.source === now.frame.contentWindow && e.data?.practice) now.hear(e.data.practice); });
  addEventListener('resize', () => { fit(); shut?.place(true); });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const btn = e.target.closest?.('button') && (e.key === 'Enter' || e.key === ' ');
    if (shut) { if (e.key === 'Escape') shut.bye(); else if (e.key === 'ArrowLeft') shut.move(-1); else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !btn)) shut.move(1); else return; return e.preventDefault(); }
    if (!root || btn) return;
    // In the practice every key belongs to the pretend screen, also after a click beside it.
    if (now?.frame) { if (e.key.length === 1 || /^(Enter|Backspace|Arrow|Escape)/.test(e.key)) { e.preventDefault(); now.frame.contentWindow.postMessage({ key: e.key }, location.origin); now.frame.contentWindow.focus(); } return; }
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(step + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(step - 1); }
  });

  /* Then their own page: what it is for, and the two places to begin */
  async function point() {
    document.documentElement.classList.remove('touring'); await ctx.home(); if (root || shut) return; const has = ctx.has(), $ = NT.$; scrollTo(0, 0); page().inert = true;
    const at = [[$('#main'), 'This is your dashboard', S ? 'Check and manage attendance here at any time. In class, attendance starts from the projector screen.' : 'It stays on your own laptop, to manage and view attendance at any time. In class, attendance starts from the projector screen.', !(has.classes && has.password) && (() => el('div.two1', el('b', 'You only need to do two things here now'), el('span', { svg: 'plus' }, 'Add your classes'), el('span', { svg: 'key' }, 'Set your projector password')))],
      [S ? $('.sechead .pillbtn') || $('.empty .btn') : $('#new'), 'Add your classes here', S ? 'Press New class when you have the student sheet for a subject. It is smoother on your laptop.' : 'When you have the student sheet for a subject, press New class. The CSV steps are shown there again.'],
      has.password ? [$('#pw'), 'Your projector password', 'You type it on the classroom PC. It stays right here, so you can always look it up.'] : [$('#pw'), 'Set your projector password', 'Choose it before your first class. It stays right here, so you can always look it up.']]; let i = 0;
    const spot = el('div.spot', { style: 'opacity:0' }), note = el('div.note1', { role: 'dialog', 'aria-label': 'Where to begin', tabindex: -1, style: 'opacity:0' }), shade = el('div.shade'); document.body.append(shade, spot, note);
    const bye = () => { shut = null; shade.remove(); page().inert = false; note.inert = true; spot.style.opacity = note.style.opacity = 0; setTimeout(() => { spot.remove(); note.remove(); }, calm ? 0 : 700); };
    const move = by => { i += by; if (i >= at.length) return bye(); if (i < 0) { bye(); return go(STEPS.length - 1); } place(); };
    const place = same => {
      const [n, h, p, more] = at[i], big = !i, pad = big ? 0 : 6; if (S && big) scrollTo(0, 0); else n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(), end = Math.min(r.bottom, innerHeight - 8); if (!r.width) return bye(); // a small window hides the side panel
      Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: end - r.top + 2 * pad + 'px' });
      if (!same) {
        const kids = [el('h2', h), el('p', p), more && more(), el('div.row', el('button.btn.soft', { type: 'button', onclick: () => move(-1) }, 'Back'), el('span.mut', `${i + 1} of ${at.length}`), el('button.btn', { type: 'button', onclick: () => move(1) }, i === at.length - 1 ? 'Got it' : more ? 'Show me where' : 'Next'))].filter(Boolean);
        note.replaceChildren(...kids); if (!calm) kids.forEach((k, j) => k.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 650, delay: 180 + j * 80, easing: SOFT, fill: 'backwards' })); note.focus({ preventScroll: true });
      }
      const H = note.offsetHeight, W = note.offsetWidth; if (S) { const under = r.bottom + pad + 16; note.style.left = (innerWidth - W) / 2 + 'px'; note.style.top = (big ? innerHeight - H - 16 : under + H < innerHeight ? under : Math.max(16, r.top - pad - 16 - H)) + 'px'; return; } note.style.left = (big ? r.left + r.width / 2 - W / 2 : r.right + 26) + 'px'; note.style.top = Math.max(16, Math.min(innerHeight - H - 16, r.top + (end - r.top) * (big ? .62 : .5) - H / 2)) + 'px';
    };
    shut = { bye, move, place }; place(); setTimeout(() => { if (shut?.bye === bye) spot.style.opacity = note.style.opacity = 1; }, calm ? 0 : 450);
  }

  return { open(c, from = 0) { if (root || shut) return; ctx = c; me = c.me; step = 0; go(Math.min(Math.max(0, from | 0), STEPS.length - 1)); } };
})();
