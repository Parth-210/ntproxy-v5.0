// What went wrong for someone: in their own words, or noted by the page by itself. Read on the admin page.
const { tx } = require('../lib/db'), { h, fail, limiter } = require('../lib/http'), { load } = require('../lib/auth');
const r = require('express').Router();
// Many students share one address, so only a flood is stopped. A note that does not fit is dropped without a word.
const written = limiter(5, 60 * 60e3), here = limiter(150, 60 * 60e3), noted = limiter(300, 60 * 60e3), all = limiter(4000, 24 * 60 * 60e3), liked = limiter(5, 60 * 60e3); // feedback has its own, so it never uses up someone's reports
// Photos take room, so there is a limit for a day. Past it the words are still kept. Anyone can write from the login page, so there it is lower.
const photos = limiter(1000, 24 * 60 * 60e3), strange = limiter(100, 24 * 60 * 60e3);
const jpeg = v => { if (typeof v !== 'string' || v.length > 400e3) return null; const b = Buffer.from(v, 'base64'); return b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null; };
const clean = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/\0/g, '').trim().slice(0, max).toWellFormed();
r.post('/report', h(async (req, res) => {
  const b = req.body, u = await load(req, res), typed = b.typed === true, who = u ? `${u.role} ${u.id}` : null, face = typed && ['good', 'okay', 'bad'].includes(b.feedback) ? b.feedback : null;
  if (face && !u) fail(401, 'Log in first.');
  let pics = typed && !face && Array.isArray(b.photos) ? b.photos.slice(0, 3).map(jpeg).filter(Boolean) : []; const text = clean(b.text, 2000) || (pics.length ? 'Photo only' : '');
  if (!text && !face) fail(400, 'Write what went wrong.');
  const limits = face ? [[liked, who]] : typed ? [who ? [written, who] : [here, req.ip]] : [[noted, req.ip], [all, 'all']];
  if (limits.some(([l, k]) => l.blocked(k))) return typed ? fail(429, face ? 'You sent a few already. Try again in an hour.' : 'Too many reports from here. Try again in an hour.') : { ok: true };
  limits.forEach(([l, k]) => l.hit(k));
  const ago = Math.min(7 * 864e5, Math.max(0, Number(b.ago) || 0)); // a note can wait on the phone until there is internet
  const details = { ua: clean(req.headers['user-agent'], 300), size: clean(b.size, 20), app: b.app === true, last: (Array.isArray(b.last) ? b.last : []).slice(-5).map(x => clean(x, 200)).filter(Boolean) };
  if (face) details.feedback = face;
  // From the page for a passkey that will not work: only these, as plain text.
  const k = typed && !face && b.passkey; if (k && typeof k === 'object') details.passkey = { ...Object.fromEntries(['what', 'model', 'os', 'browser', 'lock', 'works', 'inside'].map(x => [x, clean(k[x], 120)])), tries: (Array.isArray(k.tries) ? k.tries : []).slice(-5).map(x => clean(x, 200)).filter(Boolean) };
  if (photos.blocked('all') || !u && strange.blocked('all')) pics = []; for (const _ of pics) { photos.hit('all'); if (!u) strange.hit('all'); }
  await tx(async run => { const [r] = await run(`INSERT INTO reports (at, typed, text, page, role, user_id, contact, details) VALUES (now() - $1 * interval '1 ms', $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [ago, typed, typed ? text : text.slice(0, 300), clean(b.page, 120), u?.role ?? null, u?.id ?? null, u ? null : clean(b.contact, 200) || null, JSON.stringify(details)]);
    for (const [n, x] of pics.entries()) await run('INSERT INTO report_images (report_id, n, data) VALUES ($1, $2, $3)', [r.id, n, x]); });
  return { ok: true };
}));
module.exports = r;
