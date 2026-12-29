// Opened by the phone's own camera. The scan is sent first; signing in comes after, only if needed, and ends here too.
(() => {
  const { api, el, $ } = NT, main = $('#main'), code = location.hash.slice(1);
  history.replaceState(null, '', '/s'); // a copied or reopened page can't scan again
  const home = () => el('a.btn.wide', { href: '/student#attendance' }, 'My attendance'), again = () => el('a.btn.wide', { href: '/student' }, 'Scan again');
  const show = r => { const mine = ['present', 'already'].includes(r.result) && api('/my/classes'); Result(main, r, ['old', 'late'].includes(r.result) ? again() : home(), mine); if (r.result !== 'present') return;
    try { sessionStorage.setItem('nt-just', JSON.stringify(r.room)); } catch {} // Attendance plays the reward
    // The invitation to install comes in between. It is fetched only now, when the scan has long been counted.
    const got = new Promise(ok => { document.head.append(el('script', { src: '/js/install.js', onload: ok, onerror: ok })); }).then(() => typeof Install !== 'undefined' && (Install.ready(), true)), b = main.querySelector('.btn.wide');
    let gone = false; const on = () => location.replace('/student#attendance'), go = async () => { if (gone) return; gone = true; (await got) ? Install.big(on, true) : on(); };
    b.onclick = e => { e.preventDefault(); go(); }; Result.onward(b, main, mine, go); };
  const say = (icon, h, p, ...x) => main.replaceChildren(el('span.badge', { svg: icon }), el('h1', h), el('p.sub', p), ...x);
  async function send() {
    if (!code) { let r; try { r = JSON.parse(sessionStorage.getItem('nt-scan')); sessionStorage.removeItem('nt-scan'); } catch {} return r ? show(r) : location.replace('/student'); }
    say('search', 'Checking your scan', 'This takes a moment.');
    for (let i = 0; ; i++) {
      try { return show(await api('/scan', { body: { code }, timeout: 20000 })); }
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
