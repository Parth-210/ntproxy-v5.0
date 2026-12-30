// The first steps on a professor's phone: pointers on the real buttons, in the order they are needed up to the first
// attendance. Each one shows once, on the page where its button is, and the button it points at really works.
const Guide = (() => {
  const { el } = NT, host = location.host, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, SOFT = 'cubic-bezier(.22,1,.36,1)';
  const find = q => q && [...document.querySelectorAll(q)].find(e => e.getClientRects().length), line = (n, b, t) => el('li', pic(n), el('span', el('b', b), t)), step = (b, t) => el('li', el('span', el('b', b), t));
  const DRAWN = { phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.300h2"/>', laptop: '<rect x="4.500" y="5" width="15" height="10.500" rx="1.800"/><path d="M2.500 19h19"/>' };
  const pic = n => { const i = el('i', DRAWN[n] ? {} : { svg: n }); if (DRAWN[n]) i.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DRAWN[n]}</svg>`; return i; };
  const pc = (...t) => el('p.g-pc', pic('screen'), el('span', ...t));

  // How a class goes. It is told before the first session, or when How it works is pressed: on Home, or in the new class once it has students.
  const day = need => ({ id: 'day', need, h: 'Taking attendance in class', body: () => [el('ol.g-list', step(`Open ${host}/projector`, 'On the classroom PC'), step('Type your projector password', 'Then choose your class'), step('Students scan the QR', 'You see it here too'))] });
  // Shown the first time a request is on the page, with the real one under the pointer: on Home the line that leads to it.
  const asked = { id: 'asked', alone: true, at: '.asked', tap: '.asked', h: 'Requests show up here', body: () => [el('p', 'Tap to answer them.')] }, asks = { id: 'asks', alone: true, at: '.asks', h: 'Answer requests here', body: () => [el('p', 'Were they in class? Then mark them present.')] };
  // at: what it points at, and without that on the page it waits. tap: what can be pressed right there. alone: not part of a row.
  const STEPS = {
    home: [
      { id: 'where', h: 'What to use where', body: () => [el('ul.g-list', line('screen', 'Classroom PC', 'Shows the QR to the class'), line('phone', 'This phone', 'See and correct attendance'), line('laptop', 'Your laptop', 'The same, just bigger'))] },
      { id: 'password', at: '#pw', tap: '#pw .btn', h: () => (find('#pw .btn') ? 'Set your projector password' : 'Your projector password'),
        body: () => [el('p', find('#pw .btn') ? 'You type it in class to start attendance.' : 'You type it in class. Forgot it? It is always here.')] },
      { id: 'class', at: '.sechead .pillbtn,.empty .btn', tap: '.sechead .pillbtn,.empty .btn', h: 'Make a class for each subject',
        body: () => [el('p', 'Tap New class. Students join by scanning, so you add nobody.'), pc('Rather upload a sheet? Do it on your laptop.')] },
      day(() => seen().includes('new') || !find('#main section')),
      { id: 'report', at: '[data-report]', h: 'Something not working?', body: () => [el('p', 'Tap it and write what went wrong.')] }, asked],
    class: [
      { id: 'students', at: '.how li:not(.done-step):first-child .link', tap: '.how li:not(.done-step):first-child .link', h: 'Add your students',
        body: () => [el('p', 'Easiest: they join by scanning. Or upload the student sheet.'), pc('Sheet on your laptop? Add it there.')] },
      day(() => find('.tools button.sky') && !find('.tools a[download]')),
      { id: 'start', at: '.tools button.sky', h: 'Start session is for a few students',
        body: () => [pc('For the whole class, use the classroom PC.')] },
      { id: 'people', at: '.bar [data-v=students]', h: 'Your students are here', body: () => [el('p', 'See who is below 75%. New phone? Open the name and tap Revoke.')] },
      { id: 'sheet', alone: true, at: '.tools a[download]', h: 'Download the full sheet', body: () => [el('p', 'Every student, every session, in one file.')] }],
    lecture: [asks,
      { id: 'marks', at: '.pa', h: 'Correct anyone here', body: () => [el('p', 'Tap P or A. It saves by itself.')] }]
  };

  const KEY = 'nt-hints', seen = () => (NT.saved(KEY) || '').split(' '), did = id => { if (!seen().includes(id)) NT.saved(KEY, [...seen(), id].join(' ').trim()); };
  // The row for this page, and where to go on in it: the first one not seen yet.
  const left = page => { const s = seen(), all = s.includes('all') ? [] : STEPS[page].filter(x => (!x.at || find(x.at)) && (!x.need || x.need())), first = all.find(x => !s.includes(x.id)); if (!first) return []; const list = first.alone ? [first] : all.filter(x => !x.alone); return [list, list.indexOf(first)]; };
  let on = null, turn = 0;

  // Nothing is said while a question is open, and one often opens right after another.
  async function show(page) {
    const mine = ++turn, here = location.hash; for (let quiet = 0; quiet < 3;) { await new Promise(r => setTimeout(r, 150)); if (mine !== turn || location.hash !== here) return; quiet = document.querySelector('dialog[open]') ? 0 : quiet + 1; }
    let [list, i] = left(page); if (!list || on) return;
    const shell = document.querySelector('.shell'), shade = el('div.g-shade'), spot = el('div.g-spot'), note = el('div.g-note', { role: 'dialog', tabindex: -1, 'aria-label': 'First steps' }); shell.inert = true; document.body.append(shade, spot, note);
    const low = () => innerHeight < 500, target = () => (low() && find(list[i].tap)) || find(list[i].at); // sideways there is only room for the button itself
    const shut = () => { if (!on) return; on = null; shell.inert = false; shade.remove(); note.inert = true; spot.style.opacity = note.style.opacity = 0; setTimeout(() => { spot.remove(); note.remove(); }, calm ? 0 : 350); };
    const move = by => { if (by > 0) did(list[i].id); i += by; if (i >= list.length) return shut(); draw(); };
    const skip = () => { STEPS[page].forEach(x => did(x.id)); shut(); };
    function place() {
      const t = target(), H = note.offsetHeight, gap = 16; if (!t) { Object.assign(spot.style, { left: '50%', top: '50%', width: 0, height: 0 }); spot.classList.add('none'); note.style.top = Math.max(gap, (innerHeight - H) / 2) + 'px'; return; }
      let r = t.getBoundingClientRect(); const pad = 6, room = H + 2 * gap + pad; // scrolls only when the button or its note would not fit
      if (r.top < gap || r.bottom + gap > innerHeight || (r.bottom + room > innerHeight && r.top - room < 0)) { scrollBy(0, r.top - (low() ? gap + pad : 90)); r = t.getBoundingClientRect();
        if (r.bottom + room > innerHeight && r.top - room < 0) { scrollBy(0, r.bottom + gap + pad - innerHeight); r = t.getBoundingClientRect(); } } // the page ends there, so the note goes above it
      spot.classList.remove('none'); Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
      const under = r.bottom + pad + gap; note.style.top = (under + H + gap <= innerHeight ? under : Math.max(gap, r.top - pad - gap - H)) + 'px';
    }
    function draw() {
      const s = list[i], last = i === list.length - 1, kids = [el('header', el('h2', typeof s.h === 'function' ? s.h() : s.h), !last && el('button.link', { type: 'button', onclick: skip }, 'Skip')), ...s.body(),
        el('footer', i ? el('button.btn.soft', { type: 'button', onclick: () => move(-1) }, 'Back') : el('span'), list.length > 1 ? el('span.mut', `${i + 1} of ${list.length}`) : el('span'), el('button.btn', { type: 'button', onclick: () => move(1) }, last ? 'Got it' : 'Next'))];
      note.replaceChildren(...kids); place(); if (!calm) [spot, note].forEach(n => n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease' })), note.animate([{ transform: 'translateY(10px)' }, { transform: 'none' }], { duration: 450, easing: SOFT }); note.focus({ preventScroll: true });
    }
    // The button it points at does what it always does. The next pointer comes once that is finished.
    shade.onclick = e => { const s = list[i], t = s.tap && find(s.tap), r = t?.getBoundingClientRect(); if (!r || e.clientX < r.left - 6 || e.clientX > r.right + 6 || e.clientY < r.top - 6 || e.clientY > r.bottom + 6) return; did(s.id); shut(); t.click(); show(page); };
    on = { shut, place, skip }; draw();
  }
  addEventListener('hashchange', () => { turn++; on?.shut(); }); addEventListener('resize', () => on?.place());
  document.addEventListener('keydown', e => { if (on && e.key === 'Escape') on.skip(); });
  return { show, again: () => { NT.saved(KEY, 'new'); show('home'); }, get on() { return !!on; } };
})();
