// The example pages: type student, prof or admin on the login page. Each is the real page with public/js/demo.js in front
// of it, which answers every request in the browser. Nothing reaches the API or the database, and nothing is kept.
const fs = require('fs'), path = require('path'), device = require('./device');
const pub = path.join(__dirname, '../public'), SCRIPTS = ['professor', 'projector'];
// These two open each other, so in the example they open the example of the other.
const lead = js => js.replace(/(['"`])\/(projector#|professor(?=['"`#]))/g, '$1/demo/$2');
const wrap = f => `(() => { const module = {}; ${fs.readFileSync(path.join(__dirname, f), 'utf8')}\nObject.assign(window.LIB ||= {}, module.exports); })();\n`;

module.exports = page => {
  const r = require('express').Router(), made = new Map(), once = (k, f) => made.get(k) || made.set(k, f()).get(k);
  r.use((req, res, next) => { res.set({ 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-cache' }); next(); });
  r.get('/js/lib.js', (req, res) => res.type('js').send(once('lib', () => ['csv.js', 'time.js', 'batch.js'].map(wrap).join('')))); // reads and writes sheets exactly like the server
  for (const s of SCRIPTS) r.get(`/js/${s}.js`, (req, res) => res.type('js').send(once('js ' + s, () => lead(fs.readFileSync(path.join(pub, 'js', s + '.js'), 'utf8')))));
  for (const who of ['student', 'professor', 'projector', 'admin']) r.get('/' + who, (req, res) => {
    // On a computer the student app is shown inside a drawn phone, the only place an example may be shown inside another page.
    if (who === 'student') { res.set('Cache-Control', 'no-store'); if (!('in' in req.query) && !device.isMobileDevice(req)) return res.type('html').send(once('phone', () => page('/demo-phone.html')));
      res.set({ 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': res.get('Content-Security-Policy').replace("frame-ancestors 'none'", "frame-ancestors 'self'") }); }
    res.type('html').send(once(who, () => page(`/${who}.html`).replace(/<link rel="(?:preload|manifest|canonical)"[^>]*>/g, '').replace(/src="\/js\/(professor|projector)\.js[^"]*"/g, 'src="/demo/js/$1.js"')
      .replace('<script src="/js/common.js', `<script src="/demo/js/lib.js"></script>${/student|projector/.test(who) ? '<script src="/js/example.js"></script>' : ''}<script src="/js/demo.js" data-as="${who}"></script>$&`)));
  });
  r.get('/no-list', (req, res) => res.type('html').send(once('list', () => page('/demo-list.html')))); // one answer to one question, for the welcome email
  r.use((req, res) => res.redirect(302, '/'));
  return r;
};
module.exports.lead = lead;
