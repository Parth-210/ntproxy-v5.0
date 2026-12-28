const zlib = require('zlib');
class Problem extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const fail = (status, message, code) => { throw new Problem(status, message, code); };
// Long answers, such as a class with a semester of sessions, travel packed, at about a fifth of the size.
function answer(req, res, v) {
  const s = JSON.stringify(v); res.type('json'); if (s.length < 4000) return res.send(s);
  res.vary('Accept-Encoding'); if (!/\bgzip\b/.test(req.headers['accept-encoding'])) return res.send(s);
  zlib.gzip(s, { level: 1 }, (e, z) => { if (!e) res.set('Content-Encoding', 'gzip'); res.send(e ? s : z); });
}
// Express 4 ignores rejected promises, so every handler goes through this.
const h = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res)).then(v => { if (v !== undefined && !res.headersSent) answer(req, res, v); }).catch(next);
function onError(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof Problem) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err.status >= 400 && err.status < 500) return res.status(400).json({ error: 'That request could not be read.' });
  console.error(req.method, req.path, err);
  res.status(503).json({ error: 'Something went wrong. Please try again.', code: 'retry' });
}
const text = (v, max, what) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > max) fail(400, `${what} must be 1 to ${max} characters.`);
  return s;
};
const uuid = v => (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? v : fail(404, 'Not found.'));
const id = v => (/^\d{1,15}$/.test(v) ? v : fail(404, 'Not found.'));

// Counts events per key in this process. Email codes are also limited in the database.
function limiter(max, ms) {
  const m = new Map();
  const live = k => { const e = m.get(k); if (e && e.until > Date.now()) return e; m.delete(k); return null; };
  return {
    blocked: k => (live(k)?.n || 0) >= max,
    hit(k) { const e = live(k); if (e) e.n++; else { if (m.size > 20000) m.delete(m.keys().next().value); m.set(k, { n: 1, until: Date.now() + ms }); } },
    back(k) { const e = live(k); if (e) e.n--; }, // it didn't happen after all
    clear: k => m.delete(k)
  };
}
module.exports = { Problem, fail, h, onError, text, uuid, id, limiter };
