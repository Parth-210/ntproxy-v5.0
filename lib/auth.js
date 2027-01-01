const { randomBytes, createHash, createHmac, timingSafeEqual, hkdfSync, createCipheriv, createDecipheriv } = require('crypto');
const { q, one } = require('./db');
const { dev, secret, origin } = require('./config');
const { fail } = require('./http');
const device = require('./device');

const sha = s => createHash('sha256').update(s).digest('hex');
const DAY = 86400e3;
// Signed-in browsers renew on use, so these are "how long unused", not "how long".
const LIFE = { student: 180 * DAY, professor: 90 * DAY, admin: 30 * DAY, setup: 20 * 60e3, look: 30 * DAY, projector: 6 * 60e3 };
// A classroom PC logs itself out after 5 unused minutes. The server allows one more, then ends it even if the page was closed.
// Its cookie lasts longer than any class, because the login above is what decides.
// The classroom PC keeps its own cookie, so it never replaces a normal sign-in.
const NAME = kind => (dev ? '' : '__Host-') + (kind === 'projector' ? 'nt_pc' : 'nt');

function cookies(req) {
  const out = {};
  for (const p of (req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }
  return out;
}
const setCookie = (res, name, value, ms) => res.append('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${dev ? '' : '; Secure'}`);

// So admins can see who has not logged in yet. Signing in never fails because of it.
const seen = (role, id) => (role === 'professor' ? q('UPDATE professors SET seen_at = now() WHERE id = $1', [id]).catch(() => {}) : null);
async function signIn(res, role, userId, kind = 'full') {
  const token = randomBytes(32).toString('base64url'), life = LIFE[kind] || LIFE[role];
  await q(`INSERT INTO logins (token_hash, role, user_id, kind, expires_at) VALUES ($1,$2,$3,$4, now() + $5 * interval '1 ms')`, [sha(token), role, userId, kind, life]);
  setCookie(res, NAME(kind), token, kind === 'projector' ? 6 * 3600e3 : life); await seen(role, userId);
}
// Someone is still using a classroom PC, before a class is started.
const stay = u => q(`UPDATE logins SET expires_at = now() + $2 * interval '1 ms' WHERE token_hash = $1 AND kind = 'projector' AND session_id IS NULL`, [u.token_hash, LIFE.projector]);
// A student whose passkey will not work stays signed in to look around. It is still the login that can't scan, only a longer one.
async function stayToLook(req, res) {
  await q(`UPDATE logins SET expires_at = now() + $2 * interval '1 ms' WHERE token_hash = $1 AND kind = 'setup'`, [req.user.token_hash, LIFE.look]);
  setCookie(res, NAME('full'), cookies(req)[NAME('full')], LIFE.look);
}
async function signOut(req, res) {
  const kind = wantsProjector(req) ? 'projector' : 'full', token = cookies(req)[NAME(kind)];
  if (token) await q('DELETE FROM logins WHERE token_hash = $1', [sha(token)]);
  setCookie(res, NAME(kind), '', 0);
}
const wantsProjector = req => req.headers['x-nt-screen'] === 'projector';

async function load(req, res) {
  const kind = wantsProjector(req) ? 'projector' : 'full', token = cookies(req)[NAME(kind)];
  if (!token) return null;
  const u = await one(`SELECT l.token_hash, l.role, l.kind, l.user_id AS id, l.session_id, l.seen_at, l.expires_at,
      COALESCE(s.name, p.name, a.name) AS name, COALESCE(s.email, p.email, a.email) AS email, s.roll
    FROM logins l
    LEFT JOIN students s ON l.role = 'student' AND s.id = l.user_id AND s.active
    LEFT JOIN professors p ON l.role = 'professor' AND p.id = l.user_id AND p.active
    LEFT JOIN admins a ON l.role = 'admin' AND a.id = l.user_id AND a.active
    WHERE l.token_hash = $1 AND l.expires_at > now() AND COALESCE(s.id, p.id, a.id) IS NOT NULL
      AND (l.kind = 'projector') = $2`, [sha(token), kind === 'projector']);
  if (!u) return null;
  // Students use NTProxy on a phone. This keeps the product simple; it is not a security check.
  if (u.role === 'student' && !device.isMobileDevice(req)) return null;
  if (u.kind === 'full' && Date.now() - u.seen_at > DAY) {
    const life = LIFE[u.role];
    await q(`UPDATE logins SET seen_at = now(), expires_at = now() + $2 * interval '1 ms' WHERE token_hash = $1`, [u.token_hash, life]);
    setCookie(res, NAME(kind), token, life); await seen(u.role, u.id);
  }
  return u;
}
// need('professor') lets in only a normal professor sign-in; name 'projector' or 'setup' to allow those.
const need = (...ok) => (req, res, next) => load(req, res).then(u => {
  if (!u) fail(401, 'Please sign in.', 'signin');
  if (!ok.includes(u.kind === 'full' ? u.role : u.kind)) fail(403, "You can't open this.", 'forbidden');
  req.user = u; next();
}).catch(next);

// Browsers always send Origin with these requests; another site's page can't fake it.
function sameSite(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  if (req.headers.origin !== origin || !req.is('application/json')) return res.status(403).json({ error: 'This request came from another site.' });
  next();
}

// Small signed notes the browser can hold but not change.
const seal = (what, data) => { const b = Buffer.from(JSON.stringify(data)).toString('base64url'); return b + '.' + createHmac('sha256', secret).update(what + ':' + b).digest('base64url'); };
function unseal(what, s) {
  if (typeof s !== 'string' || s.length > 1000) return null;
  const [b, sig] = s.split('.'), want = createHmac('sha256', secret).update(what + ':' + b).digest('base64url');
  if (!sig || sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  const d = JSON.parse(Buffer.from(b, 'base64url')); return d.until > Date.now() ? d : null;
}
// An emailed code follows from the id of its request, whose first character says how many digits. So asking again sends the
// same code, and it works whichever of the emails arrives first.
const codeFor = id => String(createHmac('sha256', secret).update('code:' + id).digest().readUIntBE(0, 6) % 10 ** Number(id[0])).padStart(Number(id[0]), '0');
// The projector password alone says who is signing in, so it is looked up by a keyed
// hash. It is also kept encrypted, so its professor can read it on their own page.
// Neither can be read from a copy of the database without the server's secret.
const projectorKey = p => createHmac('sha256', secret).update('projector:' + String(p || '').trim().toLowerCase()).digest('hex');
const lockKey = Buffer.from(hkdfSync('sha256', secret, '', 'ntproxy projector password', 32)), GCM = { authTagLength: 16 };
function lock(text, owner) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lockKey, iv, GCM).setAAD(Buffer.from(String(owner))), body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
// Null when there is nothing to read, or it was locked for someone else or with another secret.
function unlock(sealed, owner) {
  try {
    const b = Buffer.from(sealed, 'base64url'), d = createDecipheriv('aes-256-gcm', lockKey, b.subarray(0, 12), GCM).setAAD(Buffer.from(String(owner))).setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}
module.exports = { stayToLook, LIFE, codeFor, lock, unlock, projectorKey, wantsProjector, signIn, signOut, stay, load, need, sameSite, seal, unseal, cookies, setCookie, sha };
