// Keeps the student pages on the phone, so the scanner opens even on a weak
// network. Attendance itself always goes to the server and is never cached.
// Files changed? Give NAME the next number, or phones keep the old ones. The tests check this against the line below.
// shell: cb3ca3b94f23
const NAME = 'nt5-48', SHELL = ['/student', '/s', '/css/app.css', '/fonts/inter.woff2', '/css/student.css', '/js/common.js', '/js/help.js', '/js/passkey.js', '/js/student.js', '/js/finder.js', '/js/scan.js', '/js/result.js', '/js/install.js', '/vendor/jsqr-1.4.0.js', '/img/logo.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== NAME).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  // The saved copy is shown at once. A new version is saved whole or not at all, so a weak network never leaves half of each.
  // Full or broken storage must not stop the page from opening either.
  e.respondWith(caches.open(NAME).then(c => c.match(u.pathname)).catch(() => null).then(old => old || fetch(e.request)));
});
