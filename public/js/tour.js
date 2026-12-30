// The walkthrough for professors: an example class they watch, a practice session on the real projector page,
// then two places to begin on their own dashboard. It creates nothing and asks the server for nothing.
const Tour = (() => {
  const { el } = NT, SOFT = 'cubic-bezier(.22,1,.36,1)', EASE = 'cubic-bezier(.45,.05,.25,1)', calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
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
    const c = el('div.cur.off', el('i.tap')), T = p => `translate(${p[0]}px,${p[1]}px)`; let at = [620, 380];
    c.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M5 2.500v17l4.600-4.300 2.900 6.600 3-1.300-2.900-6.500h6.300z" fill="#10191f" stroke="#fff" stroke-width="1.500" stroke-linejoin="round"/></svg>'); stage.append(c);
    const spot = n => { const a = stage.getBoundingClientRect(), b = n.getBoundingClientRect(), k = a.width / 820 || 1; return [(b.left - a.left + b.width * .62) / k, (b.top - a.top + b.height * .55) / k]; };
    return {
      async to(n, ms) { const p = spot(n), from = at; at = p; await m.to(c, [{ transform: T(from), opacity: c.style.opacity || 0 }, { opacity: 1, offset: .25 }, { transform: T(p), opacity: 1 }], ms, { ease: EASE }); await m.wait(ms * .22); },
      async press(n) { if (!calm) { c.firstChild.animate([{ opacity: .45, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.7)' }], { duration: 750, easing: 'ease-out' }); n.animate([{ transform: 'none' }, { transform: 'scale(.965)' }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' }); } await m.wait(330); },
      leave: () => m.to(c, [{ opacity: 1, transform: T(at) }, { opacity: 0, transform: T([at[0] + 40, at[1] + 50]) }], 700)
    };
  }
  // Pictures are drawn once at 820 by 400 and scaled to the room there is.
  const fit = () => document.querySelectorAll('.tour .stagebox').forEach(b => b.firstChild.style.setProperty('--k', Math.min(1.3, b.clientWidth / 820, b.clientHeight / 400)));
  const again = fn => el('button.again', { type: 'button', onclick: fn }, 'Play again');
  function picture(reset, scene, ...parts) { const s = el('div.stage', { 'aria-hidden': 'true' }, parts); reset(); return { box: el('div.stagebox', s), start: () => play(m => { reset(); return scene(m, s); }) }; }
  function paint(cv, { size, bits }) { const b = Uint8Array.from(atob(bits), x => x.charCodeAt(0)), e = 2, px = 12, g = cv.getContext('2d'); cv.width = cv.height = (size + 2 * e) * px; g.fillStyle = '#e6e8ea'; g.fillRect(0, 0, cv.width, cv.width); g.fillStyle = '#000'; for (let i = 0; i < size * size; i++) if (b[i >> 3] & (128 >> (i & 7))) g.fillRect((i % size + e) * px, (Math.floor(i / size) + e) * px, px, px); }
  const gone = (...n) => n.forEach(x => { x.style.cssText = 'opacity:0'; });

  /* The steps. Each gives its page, and what starts to move once it is there. */
  let me, shut, setNext;
  const welcome = () => ({ node: el('div.page.hello', img('.logo'), el('h1', 'Welcome, ' + me.name), el('p.promise', { svg: 'eye' }, 'One minute, and nothing here is saved')), next: 'Start' });

  function make() {
    const nav = el('div.it.new', { svg: 'plus' }, 'New class'), it = el('div.it.sel', CLASS), typed = el('span'), create = el('span.pill', 'Create'), veil = el('div.veil'), dlg = el('div.dlg', el('b', 'New class'), el('div.fld', typed), create), title = el('h3', CLASS), sub = el('p.mut', 'No students to add');
    const p = picture(() => { gone(dlg, veil, title, sub); it.style.cssText = 'opacity:0;height:0'; typed.textContent = ''; }, async (m, s) => {
      s.querySelector('.cur')?.remove(); const h = hand(m, s); await m.wait(700); await h.to(nav, 1300); await h.press(nav); m.free(m.to(veil, [{ opacity: 0 }, { opacity: 1 }], 600)); await m.come(dlg, 750, { y: 24, s: .97 });
      await m.wait(250); await m.write(typed, CLASS, 70); await m.wait(350); await h.to(create, 950); await h.press(create); m.free(m.to(veil, [{ opacity: 1 }, { opacity: 0 }], 600)); await m.go(dlg, 480);
      m.free(m.to(it, [{ height: '0px', opacity: 0 }, { height: '42px', opacity: 0, offset: .55 }, { height: '42px', opacity: 1 }], 950)); m.free(h.leave()); await m.wait(350); await m.come(title, 850); await m.come(sub, 850);
    }, el('div.win.mini', el('div.sidebar', el('div.nmx', img(), word()), el('div.it', { svg: 'home' }, 'Home'), el('div.cap', 'Classes'), it, nav), el('div.content', title, sub, [240, 330, 290].map(w => el('div.ghost', { style: `width:${w}px;margin-top:22px` }))), veil), dlg);
    return { node: el('div.page', el('h1', 'Make a class for each subject'), p.box, again(p.start)), start: p.start };
  }

  // The easiest way to fill a class: nothing. Phones scan the empty class, and each one becomes a line in the list.
  function joining() {
    const cv = el('canvas'), num = el('strong'), pc = el('div.win.pcw.left', el('div.in.qrin', cv, el('div', num, el('span', 'joined')))), mobs = Array.from({ length: 6 }, (_, i) => el('div.mob', el('i', { svg: 'check' }))), n = el('em');
    const lines = PEOPLE.slice(0, 6).map(p => el('div.ln', el('b', p.roll), p.name, el('span', { svg: 'check', style: 'margin-left:auto;display:flex' }))), cls = el('div.win.classw', el('header', el('span', CLASS), n), lines), dots = mobs.map(() => el('div.dotback')), none = el('p.mut.nobody', 'Empty class');
    const count = i => { num.textContent = i; n.textContent = `${i} student${i === 1 ? '' : 's'}`; };
    const p = picture(() => { none.style.cssText = ''; gone(...lines, ...mobs, ...dots); mobs.forEach((x, i) => { x.classList.remove('in'); x.style.left = `${46 + i * 58}px`; }); count(0); paint(cv, QRS[0]); }, async m => {
      m.free(m.come(pc, 1000, { x: -30, y: 0 })); await m.come(cls, 1000, { x: 30, y: 0 }); await m.wait(500);
      mobs.forEach((x, i) => m.free(m.come(x, 750, { y: 60, delay: i * 90 }))); await m.wait(1300); m.free(m.to(none, [{ opacity: 1 }, { opacity: 0 }], 300));
      for (let i = 0; i < 6; i++) {
        mobs[i].classList.add('in'); if (i % 2) paint(cv, QRS[(i + 1) / 2]); const x = 62 + i * 58, y = 60 + i * 44;
        m.free(m.to(dots[i], [{ opacity: 0, transform: `translate(${x}px,330px) scale(.5)` }, { opacity: 1, offset: .15 }, { opacity: 1, transform: `translate(${(x + 490) / 2}px,${y + 40}px) scale(1.1)`, offset: .55 }, { opacity: 0, transform: `translate(490px,${y + 44}px) scale(.6)` }], 800, { ease: EASE }));
        m.free(m.come(lines[i], 700, { y: 14, delay: 560 })); m.free(m.wait(620).then(() => count(i + 1))); await m.wait(380);
      }
      await m.wait(700); for (let i = 7; i <= PEOPLE.length; i++) { count(i); if (i % 6 === 0) paint(cv, QRS[i / 6]); await m.wait(40 + i * 4); }
    }, el('div.lab2.up.lft', 'Classroom PC'), pc, cls, none, ...mobs, ...dots);
    return { node: el('div.page', el('span.easy', 'The easiest way'), el('h1', 'Students add themselves by scanning'), el('p.lead', 'No list, no typing. ', el('b', 'Everyone who scans the first session is in')), p.box, again(p.start)), start: p.start };
  }

  function students() {
    const sheet = el('div.win.sheetw', el('header', el('i', 'X'), 'Sheet for Data Structures'), el('div.g', el('u'), el('span.hd', 'Roll No'), el('span.hd', 'Name'), PEOPLE.slice(0, 7).flatMap((p, i) => [el('u', String(i + 2)), el('span', p.roll), el('span', p.name)]))), file = el('div.filec', { svg: 'people' }, 'Excel');
    const n = el('em'), lines = PEOPLE.slice(0, 6).map(p => el('div.ln', el('b', p.roll), p.name, el('span', { svg: 'check', style: 'margin-left:auto;display:flex' }))), cls = el('div.win.classw', el('header', el('span', CLASS), n), lines), bar = el('i');
    const p = picture(() => { sheet.style.cssText = bar.style.cssText = ''; gone(file, ...lines); n.textContent = '0 students'; }, async m => {
      m.free(m.come(cls, 1000, { x: 30, y: 0 })); await m.come(sheet, 1000, { x: -30, y: 0 }); await m.wait(1100);
      m.free(m.to(sheet, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(0,6px) scale(.3)' }], 1000, { ease: EASE })); await m.wait(430); await m.come(file, 800, { y: 0, s: .6 }); await m.wait(550);
      m.free(m.to(bar, [{ transform: 'translateX(-101%)' }, { transform: 'none' }], 1300, { ease: EASE })); m.free(m.to(sheet, [{ opacity: 0, transform: 'none' }, { opacity: .28, transform: 'none' }], 1400, { delay: 350 }));
      await m.to(file, [{ transform: 'none', opacity: 1 }, { transform: 'translate(225px,-22px) rotate(4deg)', opacity: 1, offset: .55 }, { transform: 'translate(448px,0) scale(.55)', opacity: 0 }], 1700, { ease: EASE });
      lines.forEach((x, i) => m.free(m.come(x, 850, { y: 18, delay: i * 150 }))); for (let i = 1; i <= PEOPLE.length; i++) { n.textContent = `${i} students`; await m.wait(30 + i * 3); }
    }, sheet, cls, el('div.path', bar), file);
    return { node: el('div.page', el('h1', 'Have a class list? One file adds everyone'), el('p.lead', 'Just as good. ', el('b', 'Picking students by hand'), ' is the slowest way.'), p.box, again(p.start)), start: p.start };
  }

  function password() {
    const sec = el('span'), box = el('div.win.box1', el('small', 'Projector password'), el('div.sec.caret', sec), el('p', 'Remember it!')), dots = el('span'), cont = el('span.pill', 'Continue'), login = el('div.in', el('img', { src: '/img/projector.svg', alt: '' }), el('h4', 'NTProxy Projector'), el('div.pf', dots), cont);
    const cv = el('canvas'), num = el('strong'), qr = el('div.in.qrin', cv, el('div', num, el('span', `of ${PEOPLE.length} present`))), pc = el('div.win.pcw', login, qr), fly = el('div.fly', PASS);
    const p = picture(() => { sec.textContent = dots.textContent = login.style.cssText = ''; gone(qr, fly); num.textContent = '0'; paint(cv, QRS[0]); }, async m => {
      m.free(m.come(pc, 1000, { x: 30, y: 0 })); await m.come(box, 1000, { x: -30, y: 0 }); await m.wait(300); await m.write(sec, PASS, 85); await m.wait(700);
      await m.to(fly, [{ opacity: 0, transform: 'none' }, { opacity: 1, transform: 'translate(0,-6px)', offset: .2 }, { opacity: 1, transform: 'translate(230px,-34px)', offset: .6 }, { opacity: 0, transform: 'translate(436px,30px) scale(.7)' }], 1900, { ease: EASE }); for (let i = 1; i <= PASS.length; i++) { dots.textContent = '•'.repeat(i); await m.wait(38); }
      await m.wait(350); if (!calm) cont.animate([{ transform: 'none' }, { transform: 'scale(.96)' }, { transform: 'none' }], { duration: 480, easing: 'ease-in-out' }); await m.wait(420); m.free(m.go(login, 650)); await m.wait(250); await m.come(qr, 1000, { y: 0, s: .97 });
      for (let i = 1; i <= PEOPLE.length - EXAMPLE.absent.length; i++) { num.textContent = i; if (i % 5 === 0) paint(cv, QRS[i / 5]); await m.wait(110 + i * 7); }
    }, el('div.lab1', 'On your dashboard'), box, el('div.lab2', 'On the classroom PC'), pc, el('div.stand'), fly);
    return { node: el('div.page', el('h1', 'One password starts attendance'), el('p.lead', 'In class, type it at ', el('b', location.host + '/projector')), p.box, again(p.start)), start: p.start };
  }

  // A phone that can't scan. Its request flies to the top of the classroom screen, one press answers it, and the phone knows at once.
  function stuck() {
    const who = PEOPLE[EXAMPLE.absent[0]], tip = el('i.tip'), send = el('span.pill', 'Send request', tip), eye = el('i.nocam', { svg: 'camera' }), side = (k, ...x) => el('div.ps' + k, x), n = PEOPLE.length - EXAMPLE.absent.length;
    const cam = side('', eye, el('b', "Camera won't open"), send), wait = side('', el('div.orbit', Array.from({ length: 12 }, (_, i) => el('i', { style: `--a:${i * 30}deg;--d:${(i * .125 - 1.5).toFixed(3)}s` }))), el('b', 'Request sent'), el('small', 'Waiting')), tick = el('i.yes', { svg: 'check' }), done = side('', tick, el('b', "You're marked present"));
    const cv = el('canvas'), num = el('strong'), down = el('kbd', '↓'), enter = el('kbd', 'Enter'), keys = el('div.rkeys', down, enter), card = k => el('div.rq' + k, el('div', el('b', who.roll), who.name)), line = card(''), box = el('div.rbox', el('em', "1 couldn't scan"), line), cells = el('div.rcells', EXAMPLE.absent.map(i => el('i', PEOPLE[i].roll.slice(-2)))), fly = card('.flyer'), dot = el('div.dotback');
    const phone = el('div.win.phonew', cam, wait, done), pc = el('div.win.pcw.big', el('div.in.qrin', cv, el('div.rside', num, el('span', `of ${PEOPLE.length} present`), box, cells, keys))), UP = 'translateY(-86px)';
    const p = picture(() => { cam.style.cssText = line.style.cssText = send.style.cssText = ''; gone(wait, done, box, fly, dot, tip, keys); cells.style.cssText = 'transform:' + UP; [...cells.children].forEach(x => { x.style.cssText = ''; }); num.textContent = n; paint(cv, QRS[3]); }, async (m, s) => {
      s.querySelector('.cur')?.remove(); m.free(m.come(phone, 1000, { x: -30, y: 0 })); await m.come(pc, 1000, { x: 30, y: 0 }); await m.wait(500);
      if (!calm) eye.animate([0, -5, 5, -3, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 520 }); await m.wait(1000);
      if (!calm) { tip.animate([{ opacity: 0, transform: 'translate(26px,40px) scale(1.5)' }, { opacity: .9, transform: 'scale(1.1)', offset: .45 }, { opacity: 1, transform: 'scale(.75)', offset: .6 }, { opacity: 0, transform: 'scale(1.7)' }], { duration: 1150, easing: 'ease-in-out' }); send.animate([{ transform: 'none' }, { transform: 'scale(.92)' }, { transform: 'none' }], { duration: 420, delay: 560, easing: 'ease-in-out' }); } await m.wait(950); m.free(m.go(cam, 400)); m.free(m.come(wait, 700, { y: 0, s: .96, delay: 480 }));
      // It leaves the phone, and the list makes room for it at the top.
      m.free(m.to(cells.firstChild, [{ opacity: 1 }, { opacity: 0 }], 400, { delay: 600 })); [...cells.children].slice(1).forEach(x => m.free(m.to(x, [{ transform: 'none' }, { transform: 'translateX(-48px)' }], 600, { delay: 850 }))); m.free(m.to(cells, [{ transform: UP }, { transform: 'none' }], 800, { delay: 800 })); m.free(m.to(box, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], 700, { delay: 850 })); line.style.opacity = 0;
      await m.to(fly, [{ opacity: 0, transform: 'translate(2px,244px) scale(.6)' }, { opacity: 1, transform: 'translate(34px,214px) scale(.72)', offset: .16 }, { opacity: 1, transform: 'translate(300px,62px) scale(1.08)', offset: .62 }, { opacity: 1, transform: 'translate(569px,126px) scale(1)' }], 1800, { ease: EASE }); await m.wait(330); line.style.opacity = 1; fly.style.opacity = 0;
      if (calm) return; await m.wait(500); const press = k => k.animate([{ transform: 'none' }, { transform: 'translateY(3px) scale(.92)', background: '#2a9fe0', color: '#fff' }, { transform: 'none' }], { duration: 480, easing: 'ease-in-out' }); await m.come(keys, 500, { y: 10 }); await m.wait(450);
      // The same two keys as in class: the arrow chooses, Enter marks.
      press(down); await m.wait(200); m.free(m.to(line, [{ background: 'var(--panel)', color: 'var(--ink)' }, { background: '#023047', color: '#fff' }], 200)); await m.wait(1000); press(enter); await m.wait(200); m.free(m.to(line, [{ background: '#023047', color: '#fff' }, { background: '#d3f1e1', color: '#0c6848' }], 260)); num.textContent = n + 1; num.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 480, easing: SOFT });
      // The answer goes back to the phone.
      await m.to(dot, [{ opacity: 0, transform: 'translate(724px,143px) scale(.4)' }, { opacity: 1, offset: .15 }, { opacity: 1, transform: 'translate(420px,110px) scale(1.2)', offset: .5 }, { opacity: 0, transform: 'translate(110px,170px) scale(.5)' }], 1000, { ease: EASE });
      m.free(m.go(wait, 350)); m.free(m.come(done, 700, { y: 0, s: .9, delay: 120 })); tick.querySelector('path').animate([{ strokeDashoffset: 30 }, { strokeDashoffset: 0 }], { duration: 650, delay: 320, fill: 'backwards', easing: EASE }); m.free(m.go(keys, 400)); m.free(m.go(box, 500)); m.free(m.to(cells, [{ transform: 'none' }, { transform: UP }], 800, { delay: 200 }));
    }, el('div.lab1.up', "Student's phone"), phone, el('div.lab2.up', 'Classroom PC'), pc, el('div.stand.big'), fly, dot);
    return { node: el('div.page', el('h1', "Someone can't scan? Press ↓ then Enter"), el('p.lead', 'First check that they are in class'), p.box, again(p.start)), start: p.start };
  }

  // The wrong class was started. The screen notices, and one press leads back to the list of classes.
  function mixup() {
    const WRONG = 'Computer Networks CSE', cv = el('canvas'), name = el('b.cn'), num = el('strong'), of = el('span'), yes = el('span.pill', 'Switch class'), box = el('div.rbox.mixq', el('h4', 'Wrong class?'), el('p', "Most of these students aren't in this class."), yes, el('span.pill.soft', 'Keep going'));
    const row = t => el('div.rm', t), right = row(CLASS), list = el('div.in.rms', el('h4', 'Choose class'), row(WRONG), right, row('Digital Electronics ECE')), qr = el('div.in.qrin', cv, el('div.rside', name, num, of, box)), pc = el('div.win.pcw.mid', list, qr), all = PEOPLE.length - EXAMPLE.absent.length;
    const p = picture(() => { qr.style.cssText = right.style.cssText = ''; gone(box, list); name.textContent = WRONG; num.textContent = '0'; of.textContent = 'of 36 present'; paint(cv, QRS[0]); }, async (m, s) => {
      s.querySelector('.cur')?.remove(); const h = hand(m, s); await m.come(pc, 1000); await m.wait(700); paint(cv, QRS[1]); await m.wait(700); paint(cv, QRS[2]); await m.come(box, 800, { y: 12, s: .96 }); await m.wait(700);
      await h.to(yes, 1300); await h.press(yes); m.free(m.go(qr, 450)); await m.wait(250); await m.come(list, 700, { y: 0, s: .97 }); await m.wait(250); await h.to(right, 1000); m.free(m.to(right, [{ background: 'var(--panel)', color: 'var(--ink)' }, { background: 'var(--bt)', color: 'var(--on)' }], 220)); await h.press(right);
      name.textContent = CLASS; of.textContent = `of ${PEOPLE.length} present`; paint(cv, QRS[3]); box.style.opacity = 0; m.free(h.leave()); m.free(m.go(list, 450)); await m.wait(250); await m.come(qr, 900, { y: 0, s: .97 });
      for (let i = 1; i <= all; i++) { num.textContent = i; if (i % 6 === 0) paint(cv, QRS[i / 6]); await m.wait(60 + i * 5); }
    }, pc, el('div.stand.mid'));
    return { node: el('div.page', el('h1', 'Wrong class? Press Switch class'), el('p.lead', 'Nobody stays marked in the wrong one'), p.box, again(p.start)), start: p.start };
  }

  // One thing to do at a time, in big letters, while the screen beside it glows where to do it.
  function practice() {
    const f = el('iframe', { title: 'Practice classroom PC', allow: "fullscreen 'none'" }), K = t => el('kbd', t), first = i => PEOPLE[i].name.split(' ')[0], [a, b] = EXAMPLE.absent; let at = 0;
    const list = [['key', ['Type ', K(PASS), ' and press ', K('Enter')], '#code'], ['cap', ['Press ', K('1'), ' to choose the class'], '.room.on'], ['scan', ['Watch them scan'], ''], ['camera', [first(a) + "'s camera won't open. Press ", K('↓'), ' then ', K('Enter')], '.ask'],
      ['edit', [first(b) + ' has no phone. Type ', K(PEOPLE[b].roll.slice(-2)), ' and press ', K('Enter')], '.find'], ['out', ['All done? End the session'], '.side:not(.asks) #end,#ask:not([hidden]) .acts .btn:first-child']];
    const say = el('div.do', { 'aria-live': 'polite' }), marks = list.map(() => el('i')), told = (icon, ...x) => { const n = el('div', el('span.ic', { svg: icon }), el('h1', x)); say.replaceChildren(n); if (!calm) n.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: SOFT }); };
    const set = n => { if (n !== at || !say.firstChild) { if (list[n]) told(list[n][0], ...list[n][1]); else { told('check', 'You did it!'); say.firstChild.classList.add('ok'); } } at = n; marks.forEach((x, i) => { x.className = i < n ? 'ok' : i === n ? 'now' : ''; }); f.contentWindow?.postMessage({ point: list[n]?.[2] || '' }, location.origin); };
    const redo = () => { setNext('Skip practice', true); set(0); f.contentWindow.location.replace('/practice'); };
    f.onload = () => { set(0); f.contentWindow.focus(); }; f.src = '/practice';
    return { node: el('div.page', el('div.play', el('div.coach', el('span.tag', 'Your turn. Nothing is saved.'), say, el('div.steps6', { 'aria-hidden': 'true' }, marks), again(redo)), el('div.pc', f))), next: 'Skip practice', soft: true, frame: f, start: () => set(at),
      hear: what => { const n = { in: 1, again: 1, live: 2, scanned: 3, answered: 4, marked: 5, ended: 6 }[what]; if (/marked|answered/.test(what) && at < 2) return; if (n > at || /live|again/.test(what)) set(n); if (what === 'ended') setNext('Continue'); } };
  }

  function ready() {
    const c = (i, ...b) => el('div', el('i', { svg: i }), el('b', b)), t = el('span.tickbig', { svg: 'check' }), cards = [c('screen', 'Open ', el('span', location.host + '/projector')), c('key', 'Type your password'), c('scan', 'Choose your class')];
    return { node: el('div.page', t, el('h1.big1', 'From now on, all you need to take attendance is a screen and your projector password'), el('div.day', cards)), next: 'Show me',
      start: () => play(async m => { if (!calm) t.querySelector('path').animate([{ strokeDashoffset: 30 }, { strokeDashoffset: 0 }], { duration: 900, delay: 350, fill: 'backwards', easing: EASE }); cards.forEach((x, i) => m.free(m.come(x, 1000, { y: 22, delay: 450 + i * 260 }))); }) };
  }

  /* Around the steps */
  const STEPS = [welcome, make, joining, students, password, stuck, mixup, practice, ready], page = () => document.querySelector('.shell');
  let root = null, step = 0, now = null, main, back, next, dots, ctx;
  setNext = (text, soft) => { next.replaceChildren(text); next.className = 'btn' + (soft ? ' soft' : ''); };
  function shell() {
    back = el('button.btn.soft.bk', { type: 'button', svg: 'right', onclick: () => go(step - 1) }, 'Back'); next = el('button.btn', { type: 'button', onclick: () => go(step + 1) }); main = el('main'); now = null;
    dots = STEPS.slice(1).map((_, i) => el('button', { type: 'button', 'aria-label': `Step ${i + 1} of ${STEPS.length - 1}`, onclick: () => go(i + 1) }, el('i')));
    root = el('div.tour', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'How NTProxy works' }, el('header', brand(), el('button.link.skip', { type: 'button', onclick: finish }, 'Skip')), main, el('footer', back, el('div.dots', dots), next));
    root.onclick = e => { if (now?.frame && !e.target.closest('footer,header,button')) now.frame.contentWindow.focus(); };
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
    document.documentElement.classList.remove('touring'); await ctx.home(); if (root || shut) return; const has = ctx.has(), $ = NT.$, line = $('.asked'); scrollTo(0, 0); page().inert = true;
    const at = [[$('#main'), 'This is your dashboard', has.classes && has.password ? 'See and correct attendance here, any time.' : 'Just two things to do here now:', !(has.classes && has.password) && (() => el('div.two1', el('span', { svg: 'plus' }, 'Add your classes'), el('span', { svg: 'key' }, 'Set your projector password')))],
      line && [line, 'Requests show up here', 'Press it to answer them.'],
      [$('#new'), 'Add your classes here', 'Press New class. Students join by scanning, so you add nobody.'],
      has.password ? [$('#pw'), 'Your projector password', 'You type it in class. Forgot it? It is always here.'] : [$('#pw'), 'Set your projector password', 'You type it in class to start attendance.'],
      [$('#drawer [data-report]'), 'Something not working?', 'Press it and write what went wrong.']].filter(Boolean); let i = 0;
    const spot = el('div.spot', { style: 'opacity:0' }), note = el('div.note1', { role: 'dialog', 'aria-label': 'Where to begin', tabindex: -1, style: 'opacity:0' }), shade = el('div.shade'); document.body.append(shade, spot, note);
    const bye = () => { shut = null; shade.remove(); page().inert = false; note.inert = true; spot.style.opacity = note.style.opacity = 0; setTimeout(() => { spot.remove(); note.remove(); }, calm ? 0 : 700); };
    const move = by => { i += by; if (i >= at.length) return bye(); if (i < 0) { bye(); return go(STEPS.length - 1); } place(); };
    const place = same => {
      const [n, h, p, more] = at[i], big = !i, pad = big ? 0 : 6; n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(), end = Math.min(r.bottom, innerHeight - 8); if (!r.width) return bye(); // a small window hides the side panel
      Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: end - r.top + 2 * pad + 'px' });
      if (!same) {
        const kids = [el('h2', h), el('p', p), more && more(), el('div.row', el('button.btn.soft', { type: 'button', onclick: () => move(-1) }, 'Back'), el('span.mut', `${i + 1} of ${at.length}`), el('button.btn', { type: 'button', onclick: () => move(1) }, i === at.length - 1 ? 'Got it' : more ? 'Show me where' : 'Next'))].filter(Boolean);
        note.replaceChildren(...kids); if (!calm) kids.forEach((k, j) => k.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 650, delay: 180 + j * 80, easing: SOFT, fill: 'backwards' })); note.focus({ preventScroll: true });
      }
      const H = note.offsetHeight, W = note.offsetWidth, under = !big && r.right + 42 + W > innerWidth; note.style.left = (big || under ? r.left + r.width / 2 - W / 2 : r.right + 26) + 'px'; note.style.top = Math.max(16, Math.min(innerHeight - H - 16, under ? end + 26 : r.top + (end - r.top) * (big ? .62 : .5) - H / 2)) + 'px';
    };
    shut = { bye, move, place }; place(); setTimeout(() => { if (shut?.bye === bye) spot.style.opacity = note.style.opacity = 1; }, calm ? 0 : 450);
  }

  return { open(c, from = 0) { if (root || shut) return; ctx = c; me = c.me; step = 0; go(Math.min(Math.max(0, from | 0), STEPS.length - 1)); } };
})();
