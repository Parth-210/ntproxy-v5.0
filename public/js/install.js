// Putting NTProxy on the Home Screen. Android can ask for it; on an iPhone it takes three taps by hand.
const Install = (() => {
  const { el, saved, ask } = NT, LATER = 'nt-install-later', HERE = 'nt-installed', WEEK = 7 * 86400e3, ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  // Only a phone is offered the app, because it opens the student page.
  if (/android|iphone|ipad|ipod/i.test(navigator.userAgent) && !document.querySelector('link[rel=manifest]')) document.head.append(el('link', { rel: 'manifest', href: '/manifest.json' }));
  const inside = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // Remembered, so the browser stops asking too. Android offers again only after the app is removed, and then so do we.
  let offer = null, done = inside || saved(HERE) === '1'; const got = () => { done = true; saved(HERE, '1'); }; if (inside) got();
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; if (!inside) { done = false; saved(HERE, null); } });
  addEventListener('appinstalled', got);
  const steps = () => el('ol.steps', (ios ? ['Tap the Share button in your browser.', 'Scroll down and tap Add to Home Screen.', 'Tap Add in the top-right corner to finish.'] : ['Tap the three dots at the top of your browser.', 'Tap Add to Home screen or Install app.', 'Tap Install to finish.']).map(t => el('li', el('span', t))));
  return {
    ios, steps, title: 'Install NTProxy App', why: 'Add to Home Screen for fast 1-tap QR scanning.',
    can: () => !done,
    // Not now keeps it quiet for a week.
    due: () => !done && !(Number(saved(LATER)) > Date.now() - WEEK), later: () => saved(LATER, String(Date.now())),
    // True when it was installed. Without the phone's own question, it shows the steps instead.
    async now() {
      if (!offer) { await ask('Install NTProxy', steps(), [{ text: 'Got it' }]); return done; }
      const o = offer; offer = null; await o.prompt(); if ((await o.userChoice).outcome === 'accepted') got(); return done;
    }
  };
})();
