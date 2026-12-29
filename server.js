const path = require('path'), fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const db = require('./lib/db');
const QR = require('qrcode'), device = require('./lib/device'), { origin } = require('./lib/config');
const { onError } = require('./lib/http');
const { sameSite } = require('./lib/auth');
const reports = require('./routes/reports'), { files, keep } = require('./lib/files'), { dev } = require('./lib/config');

// packed: send the pages small. Off while working on them, so a change shows at once.
function build({ packed = !dev } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', Number(process.env.PROXIES ?? 1));
  // Scans are judged by when they reached the server, however long the queue is.
  app.use((req, res, next) => {
    req.arrivedAt = Date.now();
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      ...(origin.startsWith('https:') ? { 'Strict-Transport-Security': 'max-age=15552000' } : {}) }); // never again without https, for half a year
    next();
  });
  // Sign-in works on one address only, so www leads there.
  app.use((req, res, next) => (req.headers.host === 'www.' + new URL(origin).host ? res.redirect(301, origin + req.originalUrl) : next()));
  // The host restarts the server when /health fails, so it says only that the server itself is alive. A crowd that keeps the
  // database busy for a while must never cause a restart in the middle of a class.
  app.get('/health', (req, res) => res.json({ ok: true }));
  app.get('/health/database', (req, res) => db.one('SELECT 1 AS ok').then(() => res.json({ ok: true }), () => res.status(503).json({ ok: false })));
  const api = express.Router();
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, sameSite, express.json({ limit: '1mb' }));
  api.use((req, res, next) => { req.body = req.body && typeof req.body === 'object' ? req.body : {}; next(); });
  api.use(require('./routes/auth'), require('./routes/scan'), reports);
  api.use('/admin', require('./routes/admin'));
  api.use(require('./routes/classes'));
  api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use('/api', api);
  // Search engines should show the login page and the projector's, and nothing behind them.
  app.use((req, res, next) => { if (/^\/(s|student|phone|professor|admin|practice|demo)\b/i.test(req.path)) res.set('X-Robots-Tag', 'noindex'); next(); });
  // The QR's link is in capitals, and file names on the server are not.
  app.use((req, res, next) => { if (req.path === '/S') req.url = '/s' + req.url.slice(2); next(); });
  // On a computer, the student pages only say to open them on a phone.
  app.get(['/student', '/student.html', '/s', '/s.html'], (req, res, next) => (device.isMobileDevice(req) ? next() : res.set({ 'Cache-Control': 'no-store', Vary: 'User-Agent, Sec-CH-UA-Platform, Sec-CH-UA-Mobile' }).sendFile(path.join(__dirname, 'public', 'phone.html'))));
  // The walkthrough's practice screen: the real projector page, with a pretend server in the browser in front of it.
  // It is the only page that may be shown inside another, and only inside our own.
  const pub = path.join(__dirname, 'public'), small = packed && files(pub); if (small) app.ready = small.ready;
  let drill; app.get('/practice', (req, res) => {
    drill ||= (small ? small.page('/projector.html') : fs.readFileSync(path.join(pub, 'projector.html'), 'utf8')).replace(/<link rel="canonical"[^>]*>/, '').replace('<script src="/js/common.js', '<script src="/js/example.js"></script><script src="/js/practice.js"></script>$&');
    res.set({ 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': res.get('Content-Security-Policy').replace("frame-ancestors 'none'", "frame-ancestors 'self'") }).type('html').send(drill);
  });
  // Examples of every page with made-up people, opened by typing student, prof or admin on the login page.
  app.use('/demo', require('./lib/demo')(f => (small ? small.page(f) : fs.readFileSync(path.join(pub, f), 'utf8'))));
  let site; app.get('/site-qr.svg', (req, res, next) => { (site ||= QR.toString(origin + '/', { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })).then(x => res.type('svg').set('Cache-Control', 'public, max-age=86400').send(x), next); });
  // Pages hold no private data; everything comes from the API, which checks who is asking.
  // People type addresses their own way, such as /Projector or /projector/.
  app.use((req, res, next) => { const p = req.path.toLowerCase().replace(/\/+$/, ''); req.path !== p && ['/projector', '/professor', '/student', '/admin'].includes(p) ? res.redirect(302, p) : next(); });
  if (small) app.use(small.serve);
  app.use(express.static(pub, { extensions: ['html'], setHeaders: (res, file) => res.set('Cache-Control', packed ? keep(file) : 'no-cache') }));
  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));
  app.use(onError);
  return app;
}
// Clears what has expired and closes lectures nobody ended.
const tidy = async () => {
  for (const sql of [`DELETE FROM logins WHERE expires_at < now()`, `DELETE FROM challenges WHERE expires_at < now()`, `DELETE FROM email_codes WHERE sent_at < now() - interval '7 days'`,
    `UPDATE sessions SET ended_at = qr_closes_at WHERE ended_at IS NULL AND qr_closes_at < now() - interval '1 hour'`,
    // The classroom PC still showing one of those is signed out too.
    `DELETE FROM logins WHERE kind = 'projector' AND session_id IN (SELECT id FROM sessions WHERE ended_at IS NOT NULL)`,
    `DELETE FROM reports WHERE NOT typed AND at < now() - interval '60 days'`]) await db.q(sql);
};
async function main() {
  if (!require('./lib/mail').ready()) throw new Error('Email is not set up. Add the SES settings, see README.md.');
  db.connect();
  await db.one('SELECT 1 FROM students LIMIT 1');
  await require('./lib/upgrade')().catch(e => console.error('The database is not up to date:', e.message)); // attendance works without it
  setInterval(() => tidy().catch(e => console.error('Tidy failed:', e.message)), 10 * 60e3).unref();
  const port = process.env.PORT || 3000;
  const server = build().listen(port, () => console.log('NTProxy 5.0 is on port ' + port));
  // The load balancer in front reuses its connections for 60 seconds. Closing one first would lose the request it is just sending.
  server.keepAliveTimeout = 75e3; server.headersTimeout = 80e3;
  // An update: finish what is being answered, then go. Browsers and the load balancer open new connections to the next one.
  process.on('SIGTERM', () => { server.close(() => db.close().then(() => process.exit(0))); setInterval(() => server.closeIdleConnections(), 500).unref(); });
}
// One forgotten promise must not stop a running class.
if (require.main === module) process.on('unhandledRejection', e => console.error('Unhandled:', e));
if (require.main === module) main().catch(e => { console.error('NTProxy could not start:', e.message); process.exit(1); });
module.exports = { build, tidy };
