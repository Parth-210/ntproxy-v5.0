// Putting NTProxy on the Home Screen. Android can ask for it; on an iPhone it takes three taps by hand.
const Install = (() => {
  const { el, saved, ask } = NT, LATER = 'nt-install-later', BIG = 'nt-install-big', HERE = 'nt-installed', WEEK = 7 * 86400e3, ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  // Only a phone is offered the app, because it opens the student page.
  if (/android|iphone|ipad|ipod/i.test(navigator.userAgent) && !document.querySelector('link[rel=manifest]')) document.head.append(el('link', { rel: 'manifest', href: '/manifest.json' }));
  const inside = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // Remembered, so the browser stops asking too. Android offers again only after the app is removed, and then so do we.
  let offer = null, done = inside || saved(HERE) === '1'; const got = () => { done = true; saved(HERE, '1'); }; if (inside) got();
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; if (!inside) { done = false; saved(HERE, null); } });
  addEventListener('appinstalled', got);
  const steps = () => el('ol.steps', (ios ? ['Tap the Share button in your browser.', 'Scroll down and tap Add to Home Screen.', 'Tap Add in the top-right corner to finish.'] : ['Tap the three dots at the top of your browser.', 'Tap Add to Home screen or Install app.', 'Tap Install to finish.']).map(t => el('li', el('span', t))));
  // The big screen after the first login and after a scan. Its files are fetched only for it, so they never slow a scan down.
  const wants = () => !done && !(Number(saved(BIG)) > Date.now() - WEEK) && typeof HTMLDialogElement !== 'undefined', zz = (ms, v) => new Promise(r => setTimeout(r, ms, v));
  const load = n => new Promise((ok, no) => { n.onload = ok; n.onerror = no; document.head.append(n); });
  let files; const ready = () => wants() && (files ||= Promise.all([load(el('link', { rel: 'stylesheet', href: '/css/getapp.css' })), load(el('script', { src: '/js/getapp.js' })), typeof Result === 'undefined' && load(el('script', { src: '/js/result.js' }))]).then(() => true, () => { files = null; return false; }));
  return {
    // Shown after a student was marked present, then next runs. Straight on when it is installed, was put off this week, or can't load.
    // plain is the login's own small page, for when it can't load. Not now there does not stop the one after the first scan.
    ready, async big(next, stay, plain) { if (await Promise.race([ready(), zz(1500, false)])) GetApp(next, stay, !!plain); else (plain || next)(); },
    ios, steps, title: 'Install NTProxy App', why: 'Add to Home Screen for fast 1-tap QR scanning.',
    can: () => !done,
    // Not now keeps it quiet for a week.
    due: () => !done && !(Number(saved(LATER)) > Date.now() - WEEK), later: big => { const t = String(Date.now()); saved(LATER, t); if (big) saved(BIG, t); },
    // True when it was installed. Without the phone's own question, it shows the steps instead.
    async now() {
      for (let i = 0; !offer && !ios && i < 10; i++) await zz(120); // it can come a moment after the page
      if (!offer) { await ask('Install NTProxy', steps(), [{ text: 'Got it' }]); return done; }
      const o = offer; offer = null; await o.prompt(); if ((await o.userChoice).outcome === 'accepted') got(); return done;
    }
  };
})();
