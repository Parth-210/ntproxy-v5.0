// Opened by the phone's own camera. The scan is sent first; signing in comes after, only if needed, and ends here too.
(() => {
  const { api, el, $ } = NT, main = $('#main'), code = location.hash.slice(1);
  history.replaceState(null, '', '/s'); // a copied or reopened page can't scan again
  const home = () => el('a.btn.wide', { href: '/student#attendance' }, 'My attendance'), again = () => el('a.btn.wide', { href: '/student' }, 'Scan again');
  // The squares that become the tick. Fetched while the scan is already on its way; without them the plain tick shows.
  let deck; const squares = () => (deck ||= new Promise((ok, no) => { if (matchMedia('(prefers-reduced-motion:reduce)').matches) return no(); document.head.append(el('script', { src: '/js/bits.js', onload: ok, onerror: no })); setTimeout(no, 1500); }).then(() => window.Bits));
  // Present: the same whole screen as in the app's own scanner.
  let page = null, sky = null; const need = () => typeof Request === 'object' && Request.card ? null : new Promise((ok, no) => document.head.append(el('script', { src: '/js/request.js', onload: ok, onerror: () => no(new Error('This did not load. Check the internet and try again.')) })));
  async function asked(into, r) { await need(); if (r.state !== 'waiting') return show(Request.answer(r)); NT.saved('nt-ask', '1'); Request.wait(into, r, el('a.btn.wide', { href: '/student#attendance' }, 'Done'), show); sky?.then(b => b.work(into.querySelector('.badge')), () => {}); }
  const whole = () => { page = el('div.sheet.whole.alone.drawn', { role: 'status' }), d = el('div'), plain = () => page.classList.remove('drawn'); page.append(d); main.replaceChildren(); document.body.append(page);
    sky = squares().then(B => { const b = B && B(page, navigator.deviceMemory <= 2 || Number(NT.saved('nt-lite')) > Date.now() - 7 * 86400e3); if (!b) throw 0; b.mode('rest'); page.prepend(b.c); return b; }); sky.catch(plain); return d; };
  const show = r => { const good = ['present', 'already'].includes(r.result), mine = good && api('/my/classes'), into = page ? page.querySelector(':scope>div') : good || r.result === 'asked' ? whole() : main; if (r.result === 'asked') return asked(into, r); Result(into, r, r.ask ? [el('button.btn.wide', { onclick: async e => { const free = NT.spin(e.currentTarget); try { await need(); show({ result: 'asked', ...await Request.ask('list', r.ask) }); } catch (x) { NT.toast(x.message); free(); } } }, 'Send request'), el('a.link', { href: '/student#attendance' }, 'My attendance')] : ['old', 'late', 'gone'].includes(r.result) ? again() : r.stuck ? [el('p.sub', 'One thing left: your passkey, so next time you can scan.'), el('a.btn.wide', { href: '/#passkey' }, 'Get your passkey fixed'), el('a.link', { href: '/student#attendance' }, 'My attendance')] : home(), mine); if (good) sky.then(b => b.tick(into.querySelector('.badge')), () => {}); else if (page) { page.classList.remove('drawn'); sky.then(b => b.rest(), () => {}); } if (r.result !== 'present') return;
    try { sessionStorage.setItem('nt-just', JSON.stringify(r.room)); } catch {} // Attendance plays the reward
    if (r.stuck) return; // the passkey comes first, so nothing moves on by itself
    // The invitation to install comes in between. It is fetched only now, when the scan has long been counted.
    const got = new Promise(ok => { document.head.append(el('script', { src: '/js/install.js', onload: ok, onerror: ok })); }).then(() => typeof Install !== 'undefined' && (Install.ready(), true)), b = into.querySelector('.btn.wide');
    let gone = false; const on = () => location.replace('/student#attendance'), go = async () => { if (gone) return; gone = true; (await got) ? Install.big(on, true) : on(); };
    b.onclick = e => { e.preventDefault(); go(); }; Result.onward(b, into, mine, go); };
  const say = (icon, h, p, ...x) => main.replaceChildren(el('span.badge', { svg: icon }), el('h1', h), el('p.sub', p), ...x);
  async function send() {
    if (!code) { let r; try { r = JSON.parse(sessionStorage.getItem('nt-scan')); sessionStorage.removeItem('nt-scan'); } catch {} return r ? show(r) : location.replace('/student'); }
    say('search', 'Checking your scan', 'This takes a moment.');
    for (let i = 0; ; i++) {
      try { const sent = api('/scan', { body: { code }, timeout: 20000 }); squares().catch(() => {}); return show(await sent); }
      catch (x) {
        if (x.code === 'verify') return verify();
        if (x.code === 'old') return show({ result: 'old' });
        // Worth trying again only while this code can still be fresh.
        if (i < 2 && (x.offline || x.code === 'retry')) { await new Promise(r => setTimeout(r, 700)); continue; }
        say('x', 'Your scan was not saved', x.message, again()); return main.querySelector('.badge').classList.add('no');
      }
    }
  }
  // Not signed in on this phone. The scan is held, and the login page finishes it: a new student sets up there, and comes back here marked.
  function verify() {
    if (!Passkey.works()) return main.replaceChildren(...Help.browser(), el('p.sub', 'Then scan the QR code again.'));
    location.replace('/');
  }
  send();
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
})();
