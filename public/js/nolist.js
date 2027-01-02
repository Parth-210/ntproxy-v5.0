// "No student list needed", and nothing else: an empty class, phones that scan it, and one student without a phone. Linked from
// the welcome email, so it opens without a login, on a phone too. The class is invented and nothing is saved.
(() => {
  const { el, $ } = NT, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, SOFT = 'cubic-bezier(.22,1,.36,1)', { name: CLASS, students: ALL, qr: QRS } = EXAMPLE, LATE = ALL[EXAMPLE.absent[1]], CAME = ALL.filter(p => p !== LATE);
  const say = el('div.nl-say', { 'aria-live': 'polite' }), cv = el('canvas', { 'aria-hidden': 'true' }), num = el('strong'), find = el('div.nl-find'), under = el('div'), mobs = Array.from({ length: 6 }, () => el('i', { svg: 'check' }));
  const pc = el('div.nl-pc', cv, el('div.nl-side', num, el('span', 'joined'), find, under), el('div.nl-mobs', { 'aria-hidden': 'true' }, mobs)), count = el('em'), rows = el('div.nl-rows'), list = el('div.nl-list', el('header', el('span', CLASS), count), rows), foot = el('div.nl-foot');
  $('#main').append(el('p.wordmark', el('img', { src: '/img/logo.svg', alt: '' }), el('span.name', el('span.nt', 'NT'), 'Proxy')), say, el('div.nl-set', pc, list), foot);
  function paint({ size, bits }) { const b = Uint8Array.from(atob(bits), x => x.charCodeAt(0)), e = 2, px = 12, g = cv.getContext('2d'); cv.width = cv.height = (size + 2 * e) * px; g.fillStyle = '#e6e8ea'; g.fillRect(0, 0, cv.width, cv.width); g.fillStyle = '#000'; for (let i = 0; i < size * size; i++) if (b[i >> 3] & (128 >> (i & 7))) g.fillRect((i % size + e) * px, (Math.floor(i / size) + e) * px, px, px); }
  const wait = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 900) : ms)), move = (n, frames, duration, o) => { if (!calm) return n.animate(frames, { duration, easing: SOFT, fill: 'backwards', ...o }); };
  const come = (n, y = 14, delay = 0) => move(n, [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], 650, { delay });
  const tell = (n, title, more) => { say.replaceChildren(el('h1', title), el('p', more)); [...say.children].forEach((x, i) => come(x, 16, i * 90)); foot.replaceChildren(el('div.nl-bar', { 'aria-hidden': 'true' }, [1, 2, 3].map(i => el(i <= n ? 'i.on' : 'i')))); };
  const row = (p, k = '') => el('div.nl-row' + k, el('b', p.roll), p.name, el('span', { svg: 'check', style: 'display:contents' })), total = n => { num.textContent = n; count.textContent = n === 1 ? '1 student' : `${n} students`; };
  const at = n => { const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  // A green dot carries the scan from the phone to the list.
  const fly = (from, to) => { if (calm) return; const d = el('div.nl-dot'), [a, b] = at(from), [x, y] = at(to), T = (x, y, s) => `translate(${x}px,${y}px) scale(${s})`; document.body.append(d); d.animate([{ opacity: 0, transform: T(a, b, .5) }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .75 }, { opacity: 0, transform: T(x, y, .6) }], { duration: 760, easing: 'cubic-bezier(.45,.05,.25,1)' }).onfinish = () => d.remove(); };
  async function play() {
    total(0); paint(QRS[0]); find.className = 'nl-find'; find.textContent = 'Roll number'; under.replaceChildren(); mobs.forEach(m => { m.className = ''; }); mobs[0].parentNode.classList.remove('away'); rows.scrollTop = 0; rows.replaceChildren(el('p.nl-none', 'No students yet'));
    tell(1, 'No student list? Just start the session', 'An empty class is fine'); come(pc, 20, 150); come(list, 20, 250); mobs.forEach((m, i) => move(m, [{ opacity: 0, transform: 'translateY(50px)' }, { opacity: 1, transform: 'none' }], 700, { delay: 1500 + i * 80 })); await wait(3600);
    tell(2, 'Students scan, and your list makes itself', 'They are marked present too'); await wait(900);
    for (let i = 0; i < CAME.length; i++) {
      const m = mobs[i]; if (m) { m.className = 'in'; fly(m, i < 4 ? rows : count); await wait(300); }
      if (!i) rows.replaceChildren(); const r = row(CAME[i]); rows.append(r); if (i < 9) come(r, 12); total(i + 1); if (i % 5 === 4) paint(QRS[(i + 1) / 5]); await wait(m ? 260 : 60 + i * 5);
    }
    await wait(1900);
    tell(3, 'No phone? Type the roll number', 'Then press Enter'); mobs[0].parentNode.classList.add('away'); await wait(1300); const short = LATE.roll.slice(-2); find.className = 'nl-find on'; find.textContent = ''; for (const c of short) { find.textContent += c; await wait(320); }
    const hit = el('div.nl-hit', LATE.name, el('small', LATE.roll)), key = el('span.nl-key', 'Enter'); under.replaceChildren(hit, key); come(hit, 8); come(key, 8, 200); await wait(1600);
    move(key, [{ transform: 'none' }, { transform: 'translateY(3px) scale(.94)', background: '#2a9fe0', color: '#fff' }, { transform: 'none' }], 460, { easing: 'ease-in-out' }); await wait(330);
    const mine = row(LATE, '.new'), next = rows.children[ALL.indexOf(LATE)]; rows.insertBefore(mine, next); total(ALL.length); move(num, [{ transform: 'scale(1.25)' }, { transform: 'none' }], 480); rows.scrollTo({ top: mine.offsetTop - rows.clientHeight / 2 + mine.offsetHeight / 2, behavior: calm ? 'auto' : 'smooth' }); fly(key, list); under.replaceChildren(); find.className = 'nl-find'; find.textContent = 'Roll number'; await wait(2900);
    say.replaceChildren(el('h1', 'Your list is ready'), el('p', 'It stays for every class after this')); [...say.children].forEach((x, i) => come(x, 16, i * 90));
    foot.replaceChildren(el('button.btn.soft', { type: 'button', onclick: play }, 'Play again'), el('a.btn', { href: '/' }, 'Open NTProxy')); come(foot, 10);
  }
  play();
})();
