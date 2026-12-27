// Opened by the phone's own camera. The scan is sent first; signing in comes after, only if needed.
(() => {
  const { api, el, $ } = NT, main = $('#main'), code = location.hash.slice(1);
  history.replaceState(null, '', '/s'); // a copied or reopened page can't scan again
  const home = () => el('a.btn.wide', { href: '/student#attendance' }, 'My attendance'), again = () => el('a.btn.wide', { href: '/student' }, 'Scan again');
  const show = r => { const mine = ['present', 'already'].includes(r.result) && api('/my/classes'); Result(main, r, ['old', 'late'].includes(r.result) ? again() : home(), mine); if (r.result === 'present') onward(r.room, mine); };
  // Marked just now: Attendance opens by itself after the tick, and plays the reward there. A touch keeps this page open.
  function onward(room, ready) {
    let held = false; main.onpointerdown = () => { held = true; }; try { sessionStorage.setItem('nt-just', JSON.stringify(room)); } catch {}
    Promise.all([ready, new Promise(r => setTimeout(r, 1800))]).then(() => { if (!held && !document.hidden) location.replace('/student#attendance'); }, () => {});
  }
  const say = (icon, h, p, ...x) => main.replaceChildren(el('span.badge', { svg: icon }), el('h1', h), el('p.sub', p), ...x);
  async function send() {
    if (!code) return location.replace('/student');
    say('search', 'Checking your scan', 'This takes a moment.');
    for (let i = 0; ; i++) {
      try { return show(await api('/scan', { body: { code }, timeout: 20000 })); }
      catch (x) {
        if (x.code === 'verify') return verify(x.body);
        if (x.code === 'old') return show({ result: 'old' });
        // Worth trying again only while this code can still be fresh.
        if (i < 2 && (x.offline || x.code === 'retry')) { await new Promise(r => setTimeout(r, 700)); continue; }
        say('x', 'Your scan was not saved', x.message, again()); return main.querySelector('.badge').classList.add('no');
      }
    }
  }
  function verify({ ticket, class: name }) {
    if (!Passkey.works()) return main.replaceChildren(...Help.browser().map(n => n), el('p.sub', 'Then scan the QR code again.'));
    const till = Date.now() + 30000, left = el('p.sub'), err = el('p.err', { role: 'alert', style: 'margin-top:.9rem' }), b = el('button.btn.wide', { svg: 'finger' }, 'Use passkey');
    const t = setInterval(tick, 500); function tick() { const s = Math.ceil((till - Date.now()) / 1000); if (s <= 0 && !b.disabled) { clearInterval(t); return show({ result: 'late' }); } left.textContent = `Your scan for ${name} was received. Confirm it's you within ${Math.max(0, s)} seconds.`; }
    b.onclick = async () => { b.disabled = true; err.textContent = ''; try { const r = await Passkey.use(ticket); clearInterval(t); NT.saved('nt-pk', '1'); show(r.scan); } catch (x) { Passkey.prepareUse(); err.textContent = x.message; } finally { b.disabled = false; } };
    Passkey.prepareUse();
    main.replaceChildren(el('span.badge', { svg: 'finger' }), el('h1', 'One more step'), left, b, err, el('a.link', { href: '/' }, 'First time here? Set up passkey'));
    tick();
  }
  send();
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
})();
