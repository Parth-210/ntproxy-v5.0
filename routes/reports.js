// What went wrong for someone: in their own words, or noted by the page by itself. Read on the admin page.
const fs = require('fs'), path = require('path'), { q } = require('../lib/db'), { h, fail, limiter } = require('../lib/http'), { load } = require('../lib/auth');
const r = require('express').Router();
// Many students share one address, so only a flood is stopped. A note that does not fit is dropped without a word.
const written = limiter(20, 60 * 60e3), here = limiter(150, 60 * 60e3), noted = limiter(300, 60 * 60e3), all = limiter(4000, 24 * 60 * 60e3);
const clean = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\0/g, '').trim().slice(0, max).toWellFormed();
r.post('/report', h(async (req, res) => {
  const b = req.body, u = await load(req, res), typed = b.typed === true, text = clean(b.text, 2000), who = u ? `${u.role} ${u.id}` : null;
  if (!text) fail(400, 'Write what went wrong.');
  const limits = typed ? [who ? [written, who] : [here, req.ip]] : [[noted, req.ip], [all, 'all']];
  if (limits.some(([l, k]) => l.blocked(k))) return typed ? fail(429, 'Too many reports from here. Try again in an hour.') : { ok: true };
  limits.forEach(([l, k]) => l.hit(k));
  const ago = Math.min(7 * 864e5, Math.max(0, Number(b.ago) || 0)); // a note can wait on the phone until there is internet
  const details = { ua: clean(req.headers['user-agent'], 300), size: clean(b.size, 20), app: b.app === true, last: (Array.isArray(b.last) ? b.last : []).slice(-5).map(x => clean(x, 200)).filter(Boolean) };
  await q(`INSERT INTO reports (at, typed, text, page, role, user_id, contact, details) VALUES (now() - $1 * interval '1 ms', $2, $3, $4, $5, $6, $7, $8)`,
    [ago, typed, typed ? text : text.slice(0, 300), clean(b.page, 120), u?.role ?? null, u?.id ?? null, u ? null : clean(b.contact, 200) || null, JSON.stringify(details)]);
  return { ok: true };
}));
// The live database was made before this table existed, so the server adds it when it starts.
r.ready = async () => { const sql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'); await q(/CREATE TABLE reports[\s\S]*?\n\);/.exec(sql)[0].replace('TABLE', 'TABLE IF NOT EXISTS')); };
module.exports = r;
