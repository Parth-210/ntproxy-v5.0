const { randomBytes, randomUUID } = require('crypto');
const wa = require('@simplewebauthn/server');
const { q, one, tx } = require('../lib/db');
const { h, fail, limiter, text } = require('../lib/http');
const { signIn, signOut, stay, stayToLook, LIFE, load, need, seal, unseal, cookies, setCookie, sha, codeFor, projectorKey, wantsProjector } = require('../lib/auth');
const { sendCode, sendWelcome } = require('../lib/mail');
const { ROLL, clean } = require('../lib/csv');
const device = require('../lib/device');
const { recordScan } = require('./scan');
const { rpID, origin } = require('../lib/config');
const r = require('express').Router();

const phoneOnly = req => { if (!device.isMobileDevice(req)) fail(403, 'Students use NTProxy on their phone. Open it there.', 'phone'); };
const lost = 'This sign-in expired. Please try again.';
// The whole college can share one campus address, so people on the list are never held up by
// guesses at other emails. Each email also has its own limit below. Staff skip the student one.
const unlisted = limiter(400, 10 * 60e3), students = limiter(3000, 10 * 60e3);
// Each email can get 10 codes an hour from one address and 30 altogether, so someone else asking can't easily use them up.
const mine = limiter(10, 60 * 60e3), theirs = limiter(30, 60 * 60e3), goneSoon = limiter(600, 60 * 60e3);
// Someone guessing 4-digit codes gets longer ones to guess, and nobody is ever locked out: after many wrong tries in a week the
// emailed code has 8 digits. Everyone's tries count together, because someone guessing would go through the whole list.
const digitsFor = async (email, role) => {
  const n = await one(`SELECT coalesce(sum(c.tries) FILTER (WHERE c.email = $1), 0)::int AS own, coalesce(sum(c.tries), 0)::int AS everyone FROM email_codes c
    WHERE c.tries > 0 AND EXISTS (SELECT 1 FROM students s WHERE s.email = c.email) = $2`, [email, role === 'student']);
  return n.own >= 20 || n.everyone >= (role === 'student' ? 400 : 60) ? 8 : 4;
};

// Someone who teaches here but is not on the list yet registers by logging in, with any email. Until an admin confirms them they can
// take attendance, but see no student who has not come to them (see known in classes.js). A college email that is a roll number is a
// student's, never a professor's. Someone turned off stays off.
const newcomers = limiter(60, 60 * 60e3), outsiders = limiter(20, 60 * 60e3), college = email => email.endsWith('@iiitsurat.ac.in');
const allowed = async email => { const who = (await one(`SELECT value FROM settings WHERE key = 'registering'`))?.value || 'any'; return who === 'any' || who === 'college' && college(email); };
const fresh = async email => (/^[a-z0-9._%+'-]{1,64}@([a-z0-9-]+\.)+[a-z]{2,}$/.test(email) && !(college(email) && ROLL.test(clean(email))) && await allowed(email) && !await one('SELECT 1 FROM admins WHERE email = $1 UNION ALL SELECT 1 FROM professors WHERE email = $1 UNION ALL SELECT 1 FROM students WHERE email = $1 LIMIT 1', [email]) ? { role: 'professor', fresh: true } : null);
const named = v => { const n = text(v, 80, 'Your name').replace(/\s+/g, ' '); if (!/\p{L}{2}/u.test(n) || /[<>@\d]/.test(n)) fail(400, 'Enter your full name.'); return n; };

r.post('/code', h(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]{1,100}@[^\s@]{1,100}$/.test(email)) fail(400, 'Enter your full email.');
  const listed = await find(email), busy = 'Too many codes were requested here. Wait a few minutes.';
  if (!listed && unlisted.blocked(req.ip)) fail(429, busy);
  if (!listed) unlisted.hit(req.ip);
  // Only on a computer: whoever types an unknown email on a phone is nearly always a student.
  const who = listed || !device.isMobileDevice(req) && await fresh(email);
  if (!who) fail(404, "This email isn't on the college list. Check the spelling.", 'unknown');
  // Asking for the name first also catches a spelling mistake, before a code goes to an address nobody has.
  if (who.fresh) { if (!req.body.name) fail(404, 'This email is new here. Check the spelling.', 'new'); named(req.body.name); const from = college(email); if (newcomers.blocked(from) || !from && outsiders.blocked(req.ip)) fail(429, busy); newcomers.hit(from); if (!from) outsiders.hit(req.ip); }
  if (wantsProjector(req) && who.role !== 'professor') fail(403, 'Only professors can sign in on this screen.');
  if (who.role === 'student') {
    phoneOnly(req);
    if (req.body.passkey === false) fail(400, "This browser can't keep a passkey.", 'browser'); // before a code is spent on it
    // With a passkey there is no email step, unless they say that phone is gone. That is rare, so it has its own limit:
    // one script asking for all students must not use up the day's emails.
    if (await hasPasskey(who.id)) { if (req.body.lost !== true) return { next: 'passkey', email, asked: await asked(who.id) }; if (goneSoon.blocked('all')) fail(429, busy); goneSoon.hit('all'); }
  }
  const here = req.ip + ' ' + email; if (mine.blocked(here) || theirs.blocked(email)) fail(429, 'Too many codes for this email. Try again in an hour.');
  if (who.role === 'student') { if (students.blocked(req.ip)) fail(429, busy); students.hit(req.ip); }
  const digits = await digitsFor(email, who.role), old = await one('SELECT id, code_hash FROM email_codes WHERE id = $1 AND email = $2 AND expires_at > now() AND tries < 5', [String(req.body.again || ''), email]);
  const same = old && Number(old.id[0]) === digits && sha(old.id + codeFor(old.id)) === old.code_hash, id = same ? old.id : digits + randomBytes(18).toString('base64url'), code = codeFor(id);
  if (same) await q(`UPDATE email_codes SET sent_at = now(), expires_at = now() + interval '10 minutes' WHERE id = $1`, [id]);
  else await q(`INSERT INTO email_codes (id, email, code_hash, expires_at) VALUES ($1,$2,$3, now() + interval '10 minutes')`, [id, email, sha(id + code)]);
  mine.hit(here); theirs.hit(email);
  try { await sendCode(email, code); }
  catch (e) {
    console.error('Code email failed:', e.message); mine.back(here); theirs.back(email);
    if (!same) await q('DELETE FROM email_codes WHERE id = $1', [id]);
    fail(502, e.busy ? 'Many people are signing in right now. Try again in a minute.' : "The email couldn't be sent. Please try again.", 'mail');
  }
  return { request: id, email, digits };
}));
const hasPasskey = async student => !!await one('SELECT id FROM passkeys WHERE student_id = $1', [student]);
// Their request for a reset is still waiting, so the page can say so. Left out of the answer when there is none.
const asked = async student => !!await one(`SELECT 1 FROM reset_requests WHERE student_id = $1 AND status = 'pending'`, [student]) || undefined;
const find = async email => {
  const w = await one(`SELECT 'admin' AS role, id FROM admins WHERE email = $1 AND active UNION ALL SELECT 'professor', id FROM professors WHERE email = $1 AND active UNION ALL SELECT 'student', id FROM students WHERE email = $1 AND active LIMIT 1`, [email]);
  return w;
};

// Once, after a professor's first login. Nobody waits for it, and if it fails the next login sends it.
const welcome = async pid => {
  const p = await one('UPDATE professors SET welcomed = TRUE WHERE id = $1 AND NOT welcomed RETURNING name, email', [pid]); if (!p) return;
  try { await sendWelcome(p.email, p.name); } catch (e) { console.error('Welcome email failed:', e.message); await q('UPDATE professors SET welcomed = FALSE WHERE id = $1', [pid]); }
};
r.post('/code/verify', h(async (req, res) => {
  const code = String(req.body.code || '').replace(/\s/g, ''), id = String(req.body.request || '');
  // Count the try before checking it, so parallel guesses can't exceed five.
  const c = await one('UPDATE email_codes SET tries = tries + 1 WHERE id = $1 AND expires_at > now() AND tries < 5 RETURNING email, code_hash, tries', [id]);
  if (!c) fail(400, 'This code has expired. Ask for a new one.', 'expired');
  if (sha(id + code) !== c.code_hash) fail(400, c.tries < 5 ? `That code isn't right. ${5 - c.tries} ${c.tries === 4 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.', c.tries < 5 ? 'wrong' : 'expired');
  const who = await find(c.email) || await fresh(c.email) || fail(403, 'This account is no longer active.');
  if (id[0] !== '8' && await digitsFor(c.email, who.role) === 8) fail(400, 'This code has expired. Ask for a new one.', 'expired');
  if (who.fresh) who.id = (await one('INSERT INTO professors (name, email, self_added) VALUES ($1,$2,$3) ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING id', [named(req.body.name), c.email, !college(c.email)])).id;
  // It works for one more minute, only in the page that asked for it, in case this answer gets lost on the way.
  await q(`UPDATE email_codes SET tries = tries - 1, expires_at = LEAST(expires_at, now() + interval '1 minute') WHERE id = $1`, [id]);
  if (who.role === 'professor') welcome(who.id).catch(e => console.error('Welcome email failed:', e.message));
  // On a classroom PC the code opens only the classroom screen, never the professor's own pages.
  if (wantsProjector(req)) {
    if (who.role !== 'professor') fail(403, 'Only professors can sign in on this screen.');
    trust(req, res); await signIn(res, 'professor', who.id, 'projector'); return { role: 'professor', next: 'projector' };
  }
  if (who.role !== 'student') { await signIn(res, who.role, who.id); return { role: who.role, next: 'home' }; }
  phoneOnly(req);
  await signIn(res, 'student', who.id, 'setup');
  return { role: 'student', next: await hasPasskey(who.id) ? 'passkey' : 'register' };
}));

r.get('/me', h(async (req, res) => {
  const u = await load(req, res);
  return { scan: u?.kind !== 'full' && unseal('scan', cookies(req).nt_scan)?.name || undefined, user: u && { role: u.role, name: u.name, email: u.email, roll: u.roll || undefined, kind: u.kind, session: u.session_id || undefined,
    // Where a student who confirmed their code stopped, and how long a classroom PC stays signed in.
    next: u.kind === 'setup' ? (await hasPasskey(u.id) ? 'passkey' : 'register') : undefined, asked: u.kind === 'setup' ? await asked(u.id) : undefined, look: u.kind === 'setup' && u.expires_at - Date.now() > LIFE.setup || undefined, left: u.kind === 'projector' ? u.expires_at - Date.now() : undefined } };
}));
// For the projector's login page, which anyone can open: only how many different students were marked present today, in India,
// and only above 100. One count a minute, however many screens ask.
let today = null, counted = 0;
const present = () => { if (!today || Date.now() - counted > 60e3) { counted = Date.now(); today = one(`SELECT count(DISTINCT a.roll)::int AS n FROM sessions s JOIN attendance a ON a.session_id = s.id AND a.present
  WHERE s.counts IS NOT FALSE AND s.started_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`).catch(x => { today = null; throw x; }); } return today; };
r.get('/today', h(async () => { const { n } = await present(); return { present: n > 100 ? n : 0 }; }));
r.post('/stay', need('projector'), h(async req => { await stay(req.user); return { ok: true }; }));
r.post('/logout', h(async (req, res) => { await signOut(req, res); return { ok: true }; }));

/* Passkeys */
async function remember(purpose, challenge, student) {
  const id = randomBytes(18).toString('base64url');
  await q(`INSERT INTO challenges (id, purpose, student_id, challenge, expires_at) VALUES ($1,$2,$3,$4, now() + interval '5 minutes')`, [id, purpose, student || null, challenge]);
  return id;
}
r.post('/passkey/register/options', need('setup'), h(async req => {
  phoneOnly(req);
  if (await hasPasskey(req.user.id)) fail(409, 'You already have a passkey. Use it to sign in.', 'has-passkey');
  const options = await wa.generateRegistrationOptions({
    rpName: 'NTProxy', rpID, userName: req.user.email, userDisplayName: req.user.name, userID: new TextEncoder().encode('student:' + req.user.id), attestationType: 'none',
    // Saved on the phone, so signing in later needs no email.
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }
  });
  return { id: await remember('register', options.challenge, req.user.id), options };
}));
r.post('/passkey/register', need('setup'), h(async (req, res) => {
  phoneOnly(req);
  const c = await one(`DELETE FROM challenges WHERE id = $1 AND purpose = 'register' AND student_id = $2 AND expires_at > now() RETURNING challenge`, [String(req.body.id), req.user.id]) || fail(400, lost, 'expired');
  const v = await wa.verifyRegistrationResponse({ response: req.body.response, expectedChallenge: c.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(e => { console.warn('Passkey not accepted:', e.message); });
  if (!v?.verified) fail(400, "The passkey couldn't be saved. Please try again.");
  const k = v.registrationInfo.credential;
  const saved = await one('INSERT INTO passkeys (id, student_id, public_key, counter, transports, last_used_at) VALUES ($1,$2,$3,$4,$5, now()) ON CONFLICT DO NOTHING RETURNING id', [k.id, req.user.id, Buffer.from(k.publicKey), k.counter, k.transports || []]);
  if (!saved) fail(409, 'You already have a passkey. Use it to sign in.', 'has-passkey');
  await q(`DELETE FROM logins WHERE role = 'student' AND user_id = $1 AND kind = 'setup'`, [req.user.id]);
  await signIn(res, 'student', req.user.id);
  return { ok: true, ...(await scanWith(req, res, { id: req.user.id, roll: req.user.roll })) };
}));

r.post('/passkey/options', h(async req => {
  phoneOnly(req);
  // No account named: the phone offers whichever NTProxy passkey it holds.
  const options = await wa.generateAuthenticationOptions({ rpID, userVerification: 'required' });
  return { id: await remember('login', options.challenge), options };
}));
r.post('/passkey/login', h(async (req, res) => {
  phoneOnly(req);
  const a = req.body.response || {};
  if (a.authenticatorAttachment && a.authenticatorAttachment !== 'platform') fail(400, 'That passkey is on another phone. Open NTProxy there instead.');
  const c = await one(`DELETE FROM challenges WHERE id = $1 AND purpose = 'login' AND expires_at > now() RETURNING challenge`, [String(req.body.id)]) || fail(400, lost, 'expired');
  const k = await one(`SELECT k.*, s.roll FROM passkeys k JOIN students s ON s.id = k.student_id AND s.active WHERE k.id = $1`, [String(a.id)])
    || fail(403, 'Your old passkey was reset. Type your roll number to set up again.', 'no-passkey');
  const v = await wa.verifyAuthenticationResponse({
    response: a, expectedChallenge: c.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
    credential: { id: k.id, publicKey: new Uint8Array(k.public_key), counter: Number(k.counter), transports: k.transports }
  }).catch(e => { console.warn('Passkey not accepted:', e.message); });
  if (!v?.verified) fail(400, "Your passkey couldn't be checked. Please try again.");
  // Fails if an admin reset the passkey while this was being checked.
  if (!await one('UPDATE passkeys SET counter = GREATEST(counter, $2), last_used_at = now() WHERE id = $1 RETURNING id', [k.id, v.authenticationInfo.newCounter])) fail(403, 'Your old passkey was reset. Type your roll number to set up again.', 'no-passkey');
  await signIn(res, 'student', k.student_id);
  return { ok: true, ...(await scanWith(req, res, { id: k.student_id, roll: k.roll })) };
}));
// A scan made before signing in is held in a cookie, and saved now.
async function scanWith(req, res, student) {
  const held = cookies(req).nt_scan; if (!held) return {};
  const t = unseal('scan', held), scan = t ? await recordScan(t.session, student, t.at) : { result: 'late' };
  setCookie(res, 'nt_scan', '', 0); return { scan };
}
r.post('/passkey/later', need('setup'), h(async (req, res) => { await stayToLook(req, res); return { ok: true }; }));
r.post('/passkey/reset', need('setup'), h(async req => {
  if (!await hasPasskey(req.user.id)) fail(409, 'You have no passkey to reset.');
  await q('INSERT INTO reset_requests (student_id) VALUES ($1) ON CONFLICT DO NOTHING', [req.user.id]);
  return { ok: true };
}));

/* Projector password */
// A PC that has signed in before keeps its own count, so wrong guesses made elsewhere on
// campus can never lock it out. A new PC can always use an email code instead.
const perPc = limiter(8, 10 * 60e3), strangers = limiter(30, 60 * 60e3), anywhere = limiter(600, 60 * 60e3), known = req => unseal('pc', cookies(req).nt_known);
const trust = (req, res) => setCookie(res, 'nt_known', seal('pc', { id: known(req)?.id || randomUUID(), until: Date.now() + 365 * 86400e3 }), 365 * 86400e3);
r.post('/projector', h(async (req, res) => {
  const pc = known(req), gate = pc ? perPc : strangers, key = pc ? pc.id : req.ip;
  if (gate.blocked(key) || !pc && anywhere.blocked('all')) fail(429, 'Too many wrong passwords here. Use an email code instead.', 'wait');
  const p = await one('SELECT id, name FROM professors WHERE projector_key = $1 AND active', [projectorKey(req.body.password)]);
  if (!p) { gate.hit(key); if (!pc) anywhere.hit('all'); console.warn(`Wrong projector password from ${req.ip}, ${pc ? 'a known' : 'a new'} computer`); fail(400, "That password isn't right. You can set a new one on your NTProxy page.", 'wrong'); }
  gate.clear(key); trust(req, res);
  await signIn(res, 'professor', p.id, 'projector');
  return { name: p.name };
}));
module.exports = r;
