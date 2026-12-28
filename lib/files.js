// The pages, styles and scripts, packed once when the server starts, so a phone on slow mobile data loads about a fifth of
// the bytes. The files of the login, of professors and of classroom PCs get addresses that change with their content, so those
// computers keep them, open the page with a single request, and never mix two versions. The student pages don't, because sw.js
// already keeps theirs.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { promisify } = require('util'), { createHash } = require('crypto');
const TYPE = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' }, KEPT = ['/index.html', '/professor.html', '/projector.html', '/admin.html'];
const br = promisify(zlib.brotliCompress), gz = promisify(zlib.gzip), YEAR = 'public, max-age=31536000, immutable';
const walk = (dir, at = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? walk(path.join(dir, f.name), `${at}/${f.name}`) : [`${at}/${f.name}`]));

function files(dir) {
  const all = new Map(), hash = b => createHash('sha256').update(b).digest('hex').slice(0, 12);
  for (const f of walk(dir)) { const type = TYPE[path.extname(f)]; if (type) { const raw = fs.readFileSync(path.join(dir, f)); all.set(f, { type, raw, v: hash(raw) }); } }
  for (const f of KEPT) { const p = all.get(f); if (p) { p.raw = Buffer.from(p.raw.toString().replace(/(src|href)="(\/(?:js|css)\/[^"?]+)"/g, (x, how, a) => (all.has(a) ? `${how}="${a}?v=${all.get(a).v}"` : x))); p.v = hash(p.raw); } }
  // Until a file is packed, a moment after the start, it goes out as it is.
  const ready = (async () => { for (const f of all.values()) { f.gzip = await gz(f.raw, { level: 9 }); f.br = await br(f.raw, { params: { [zlib.constants.BROTLI_PARAM_SIZE_HINT]: f.raw.length } }); } })();
  const serve = (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const p = req.path, f = all.get(p) || all.get(p === '/' ? '/index.html' : p + '.html'); if (!f) return next();
    const able = String(req.headers['accept-encoding']), pack = ['br', 'gzip'].find(x => f[x] && able.includes(x)) || null; // browsers list gzip first, though br is smaller
    res.set({ 'Content-Type': f.type + '; charset=utf-8', 'Cache-Control': req.query.v === f.v ? YEAR : 'no-cache', ETag: `"${f.v}${pack ? '-' + pack : ''}"`, Vary: 'Accept-Encoding', ...(pack ? { 'Content-Encoding': pack } : {}) }).send(pack ? f[pack] : f.raw);
  };
  return { serve, ready, page: f => all.get(f).raw.toString() };
}
// How long everything else may be kept: the font and the libraries never change under the same name, pictures rarely do.
const keep = file => (/[\\/](fonts|vendor)[\\/]/.test(file) ? YEAR : /[\\/]img[\\/]/.test(file) ? 'public, max-age=86400' : 'no-cache');
module.exports = { files, keep };
