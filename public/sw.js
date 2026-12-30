// Keeps the student pages on the phone, so the scanner opens even on a weak
// network. Attendance itself always goes to the server and is never cached.
// Files changed? Give NAME the next number, or phones keep the old ones. The tests check this, and say what SUM must be.
const NAME = 'nt5-81', SUM = 'a23f47506fd9', SHELL = ['/student', '/s', '/css/app.css', '/fonts/inter.woff2', '/css/student.css', '/js/common.js', '/js/help.js', '/js/passkey.js', '/js/student.js', '/js/finder.js', '/js/bits.js', '/js/scan.js', '/js/result.js', '/js/install.js', '/js/request.js', '/js/getapp.js', '/css/getapp.css', '/vendor/jsqr-1.4.0.js', '/img/logo.svg'];
// Everything from one version, or nothing. While an update goes online, the old and the new server both answer for a moment, and
// a phone with "Desktop site" on is sent another page. Neither may ever be saved as the app, so all of it is checked against SUM.
self.addEventListener('install', e => e.waitUntil((async () => {
  const all = await Promise.all(SHELL.map(async p => { const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw new Error(p); return [p, r.clone(), await r.arrayBuffer()]; }));
  const sum = await crypto.subtle.digest('SHA-256', await new Blob([NAME, ...all.flatMap(([p, , b]) => [p, b])]).arrayBuffer());
  if (![...new Uint8Array(sum)].map(x => x.toString(16).padStart(2, '0')).join('').startsWith(SUM)) throw new Error('Not all from one version');
  const c = await caches.open(NAME); await Promise.all(all.map(([p, r]) => c.put(p, r))); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== NAME).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), page = u.pathname === '/S' ? '/s' : u.pathname; // the QR's link is in capitals
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('v') || !SHELL.includes(page)) return; // ?v= asks for one exact version
  // The saved copy is shown at once. A new version is saved whole or not at all, so a weak network never leaves half of each.
  // Full or broken storage must not stop the page from opening either.
  e.respondWith(caches.open(NAME).then(c => c.match(page)).catch(() => null).then(old => old || fetch(e.request)));
});
