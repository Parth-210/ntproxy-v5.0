const path = require('path'), fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const db = require('./lib/db');
const QR = require('qrcode'), device = require('./lib/device'), { origin } = require('./lib/config');
const { onError } = require('./lib/http');
const { sameSite } = require('./lib/auth');

function build() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', Number(process.env.PROXIES ?? 1));
  // Scans are judged by when they reached the server, however long the queue is.
  app.use((req, res, next) => {
    req.arrivedAt = Date.now();
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" });
    next();
  });
  // Sign-in works on one address only, so www leads there.
  app.use((req, res, next) => (req.headers.host === 'www.' + new URL(origin).host ? res.redirect(301, origin + req.originalUrl) : next()));
  app.get('/health', (req, res) => db.one('SELECT 1 AS ok').then(() => res.json({ ok: true }), () => res.status(503).json({ ok: false })));
  const api = express.Router();
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, sameSite, express.json({ limit: '1mb' }));
  api.use((req, res, next) => { req.body = req.body && typeof req.body === 'object' ? req.body : {}; next(); });
  api.use(require('./routes/auth'), require('./routes/scan'));
  api.use('/admin', require('./routes/admin'));
  api.use(require('./routes/classes'));
  api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use('/api', api);
  // The QR's link is in capitals, and file names on the server are not.
  app.use((req, res, next) => { if (req.path === '/S') req.url = '/s' + req.url.slice(2); next(); });
  // On a computer, the student pages only say to open them on a phone.
  app.get(['/student', '/student.html', '/s', '/s.html'], (req, res, next) => (device.isMobileDevice(req) ? next() : res.set({ 'Cache-Control': 'no-store', Vary: 'User-Agent, Sec-CH-UA-Platform, Sec-CH-UA-Mobile' }).sendFile(path.join(__dirname, 'public', 'phone.html'))));
  // The walkthrough's practice screen: the real projector page, with a pretend server in the browser in front of it.
  // It is the only page that may be shown inside another, and only inside our own.
  let drill; app.get('/practice', (req, res) => {
    drill ||= fs.readFileSync(path.join(__dirname, 'public', 'projector.html'), 'utf8').replace('<script src="/js/common.js">', '<script src="/js/example.js"></script><script src="/js/practice.js"></script>$&');
    res.set({ 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': res.get('Content-Security-Policy').replace("frame-ancestors 'none'", "frame-ancestors 'self'") }).type('html').send(drill);
  });
  let site; app.get('/site-qr.svg', (req, res, next) => { (site ||= QR.toString(origin + '/', { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })).then(x => res.type('svg').set('Cache-Control', 'public, max-age=86400').send(x), next); });
  // Pages hold no private data; everything comes from the API, which checks who is asking.
  app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], setHeaders: res => res.set('Cache-Control', 'no-cache') }));
  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));
  app.use(onError);
  return app;
}
// Clears what has expired and closes lectures nobody ended.
const tidy = async () => {
  for (const sql of [`DELETE FROM logins WHERE expires_at < now()`, `DELETE FROM challenges WHERE expires_at < now()`, `DELETE FROM email_codes WHERE sent_at < now() - interval '1 day'`,
    `UPDATE sessions SET ended_at = started_at + interval '4 hours' WHERE ended_at IS NULL AND started_at < now() - interval '4 hours'`,
    // The classroom PC still showing one of those is signed out too.
    `DELETE FROM logins WHERE kind = 'projector' AND session_id IN (SELECT id FROM sessions WHERE ended_at IS NOT NULL)`]) await db.q(sql);
};
async function main() {
  if (!require('./lib/mail').ready()) throw new Error('Email is not set up. Add the SES settings, see README.md.');
  db.connect();
  await db.one('SELECT 1 FROM students LIMIT 1');
  setInterval(() => tidy().catch(e => console.error('Tidy failed:', e.message)), 10 * 60e3).unref();
  const port = process.env.PORT || 3000;
  const server = build().listen(port, () => console.log('NTProxy 5.0 is on port ' + port));
  process.on('SIGTERM', () => server.close(() => db.close().then(() => process.exit(0))));
}
if (require.main === module) main().catch(e => { console.error('NTProxy could not start:', e.message); process.exit(1); });
module.exports = { build, tidy };
