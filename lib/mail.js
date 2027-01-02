// Sends sign-in codes through Amazon SES. If SES keeps failing and Resend is set up, Resend sends it instead.
const { createHash, createHmac } = require('crypto');
const { dev, origin } = require('./config'), codeEmail = require('./code-email'), welcomeEmail = require('./welcome-email');
let outbox = null; // tests read codes from here instead of sending email
const sha = s => createHash('sha256').update(s).digest('hex'), mac = (k, s) => createHmac('sha256', k).update(s).digest();
const wait = ms => new Promise(r => setTimeout(r, ms));

// Amazon's request signature (Signature Version 4), for a request without a query string.
function sign({ method, host, path, headers, body, region, service, key, secret, at }) {
  const day = at.slice(0, 8), scope = `${day}/${region}/${service}/aws4_request`;
  const all = Object.entries({ ...headers, host, 'x-amz-date': at }).map(([k, v]) => [k.toLowerCase(), v]).sort(([a], [b]) => (a < b ? -1 : 1)), names = all.map(([k]) => k).join(';');
  const request = [method, path, '', ...all.map(([k, v]) => `${k}:${v}`), '', names, sha(body)].join('\n');
  const signing = [day, region, service, 'aws4_request'].reduce(mac, 'AWS4' + secret);
  return `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${names}, Signature=${createHmac('sha256', signing).update(['AWS4-HMAC-SHA256', at, scope, sha(request)].join('\n')).digest('hex')}`;
}
const ways = env => [
  env.SES_ACCESS_KEY_ID && env.SES_SECRET_ACCESS_KEY && env.MAIL_FROM && { name: 'SES', request: m => {
    const region = env.SES_REGION || 'ap-south-1', host = `email.${region}.amazonaws.com`, path = '/v2/email/outbound-emails', at = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const body = JSON.stringify({ FromEmailAddress: `NTProxy <${env.MAIL_FROM}>`, Destination: { ToAddresses: [m.to] }, ...(m.replyTo && { ReplyToAddresses: [m.replyTo] }), Content: { Simple: { Subject: { Data: m.subject, Charset: 'UTF-8' }, Body: { Text: { Data: m.text, Charset: 'UTF-8' }, Html: { Data: m.html, Charset: 'UTF-8' } } } } });
    const headers = { 'content-type': 'application/json' };
    return [`https://${host}${path}`, { method: 'POST', body, headers: { ...headers, 'x-amz-date': at, authorization: sign({ method: 'POST', host, path, headers, body, region, service: 'ses', key: env.SES_ACCESS_KEY_ID, secret: env.SES_SECRET_ACCESS_KEY, at }) } }];
  } },
  env.RESEND_API_KEY && (env.RESEND_FROM_EMAIL || env.MAIL_FROM) && { name: 'Resend', request: m => ['https://api.resend.com/emails', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.RESEND_API_KEY}` },
    body: JSON.stringify({ from: `NTProxy <${env.RESEND_FROM_EMAIL || env.MAIL_FROM}>`, to: [m.to], ...(m.replyTo && { reply_to: m.replyTo }), subject: m.subject, text: m.text, html: m.html }) }] }
].filter(Boolean);

// Three tries each. A busy or unreachable service is tried again; a refusal is not, because it would only be refused again.
async function deliver(m, { env = process.env, fetch = globalThis.fetch, pauses = [300, 900], timeout = 4000 } = {}) {
  const list = ways(env), wrong = []; if (!list.length) throw new Error('No email service is set up.');
  for (const way of list) for (let i = 0; i <= pauses.length; i++) {
    let again = true, why;
    try {
      const r = await fetch(...way.request(m).map((x, n) => (n ? { ...x, signal: AbortSignal.timeout(timeout) } : x)));
      if (r.ok) { if (wrong.length) console.warn(`Email sent by ${way.name} after: ${wrong.join('; ')}`); return way.name; }
      again = r.status === 429 || r.status >= 500; why = `${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`;
    } catch (e) { why = e.name === 'TimeoutError' ? 'no answer in time' : e.message; }
    wrong.push(`${way.name}: ${why}`);
    if (!again) break; if (i < pauses.length) await wait(pauses[i] * (0.75 + Math.random() / 2));
  }
  throw new Error(wrong.join('; '));
}
// Email services refuse more than a set number a second, so a crowd takes turns. Nobody waits longer than a page would.
function turns(perSecond, longest) {
  let next = 0;
  return (now = Date.now()) => { const at = Math.max(now, next); if (at - now > longest) return null; next = at + 1000 / perSecond; return at - now; };
}
const turn = turns(Number(process.env.MAIL_PER_SECOND) || 10, 15000);
async function sendCode(email, code) {
  if (outbox) return outbox.set(email, code);
  if (dev) return console.log(`[development only] Code for ${email}: ${code}`);
  const ms = turn(); if (ms === null) throw Object.assign(new Error('Too many emails are waiting.'), { busy: true });
  if (ms) await wait(ms);
  await deliver({ to: email, ...codeEmail(code, origin) });
}
// After a professor's first login. Codes go first: in a crowd this one gives up, and the next login tries again.
async function sendWelcome(email, name) {
  const m = { to: email, ...welcomeEmail(name, origin) }; if (outbox) return outbox.welcomes.push(m);
  if (dev) return console.log(`[development only] Welcome email for ${email}`);
  const ms = turn(); if (ms === null) throw new Error('Too many emails are waiting.');
  if (ms) await wait(ms);
  await deliver(m);
}
module.exports = { sendCode, sendWelcome, turns, deliver, sign, ready: () => dev || ways(process.env).length > 0, capture: () => (outbox = Object.assign(new Map(), { welcomes: [] })) };
