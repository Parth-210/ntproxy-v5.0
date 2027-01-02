const test = require('node:test'), assert = require('node:assert/strict');
Object.assign(process.env, { NODE_ENV: 'test', SESSION_SECRET: 'x'.repeat(40) });
const { deliver, sign } = require('../lib/mail');
const SES = { SES_ACCESS_KEY_ID: 'AKID', SES_SECRET_ACCESS_KEY: 'secret', MAIL_FROM: 'login@ntproxy.test' }, BOTH = { ...SES, RESEND_API_KEY: 're_x' };
const m = { to: 'a@b.test', subject: 'S', text: 'T', html: '<b>T</b>' };
// Answers each request with the next status. 0 means the network failed.
const fake = (...codes) => { const calls = []; return { calls, fetch: async (url, o) => { calls.push({ url, ...o }); const s = codes.shift() ?? 200; if (!s) throw new Error('network down'); return { ok: s < 300, status: s, text: async () => 'why' }; } }; };
const send = (f, env = SES) => deliver(m, { env, fetch: f.fetch, pauses: [1, 1] });

// The example from Amazon's own documentation of Signature Version 4 (get-vanilla in its test suite).
test('the Amazon signature matches the published example', () => {
  assert.match(sign({ method: 'GET', host: 'example.amazonaws.com', path: '/', headers: {}, body: '', region: 'us-east-1', service: 'service', key: 'AKIDEXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', at: '20150830T123600Z' }), /Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31$/);
});
test('a code goes to one person through SES in Mumbai', async () => {
  const f = fake(200); assert.equal(await send(f), 'SES'); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://email.ap-south-1.amazonaws.com/v2/email/outbound-emails');
  const b = JSON.parse(f.calls[0].body); assert.deepEqual(b.Destination.ToAddresses, ['a@b.test']); assert.equal(b.Content.Simple.Body.Text.Data, 'T'); assert.equal(b.Content.Simple.Body.Html.Data, '<b>T</b>');
});
test('replies reach a person when the email names one', async () => {
  const last = async (env, replyTo, ...codes) => { const f = fake(...codes); await deliver({ ...m, replyTo }, { env, fetch: f.fetch, pauses: [1, 1] }); return JSON.parse(f.calls.at(-1).body); };
  assert.deepEqual((await last(SES, 'p@b.test', 200)).ReplyToAddresses, ['p@b.test']); assert.equal((await last(BOTH, 'p@b.test', 403, 200)).reply_to, 'p@b.test'); assert.equal('ReplyToAddresses' in (await last(SES, undefined, 200)), false);
  assert.match(require('../lib/welcome-email')('A', 'https://ntproxy.test').replyTo, /@iiitsurat\.ac\.in$/);
});
test('a busy service or a dropped network is tried again', async () => { const f = fake(429, 0, 200); assert.equal(await send(f), 'SES'); assert.equal(f.calls.length, 3); });
test('it gives up after three tries, and at once when refused', async () => {
  const f = fake(500, 500, 500, 200); await assert.rejects(send(f), /500/); assert.equal(f.calls.length, 3);
  const g = fake(400, 200); await assert.rejects(send(g), /400/); assert.equal(g.calls.length, 1);
});
test('Resend takes over when SES cannot send', async () => { const f = fake(403, 200); assert.equal(await send(f, BOTH), 'Resend'); assert.equal(f.calls[1].url, 'https://api.resend.com/emails'); assert.equal(JSON.parse(f.calls[1].body).html, '<b>T</b>'); });
test('the code is in the subject, the plain words and the designed email', () => {
  const w = require('../lib/welcome-email')('Dr. <b>Asha</b> O\'Neil', 'https://ntproxy.test'); assert.ok(!w.html.includes('<b>Asha') && w.html.includes('&#60;b&#62;Asha')); for (const x of [w.text, w.html]) { assert.match(x, /reply to this email[^]*ui24cs57@iiitsurat\.ac\.in/); for (const to of ['/demo/no-list', '/demo/professor?dashboard']) assert.ok(x.includes('https://ntproxy.test' + to), to); }
  for (const [, f] of w.html.matchAll(/src="https:\/\/ntproxy\.test(\/img\/[^"]+)"/g)) assert.ok(require('fs').existsSync(require('path').join(__dirname, '../public', f)), f);
  const e = require('../lib/code-email')('0480', 'https://ntproxy.test'); for (const x of [e.subject, e.text, e.html]) assert.match(x, /0480/);
  assert.match(e.html, /src="https:\/\/ntproxy\.test\/img\/icon-192\.png"/); assert.ok(require('fs').existsSync(require('path').join(__dirname, '../public/img/icon-192.png')));
});
test('without any email service it says so', () => assert.rejects(send(fake(), {}), /No email service/));
test('a crowd takes turns, and nobody waits longer than allowed', () => {
  const next = require('../lib/mail').turns(10, 1000), got = Array.from({ length: 13 }, () => next(5000));
  assert.deepEqual(got.slice(0, 3), [0, 100, 200]); assert.equal(got[10], 1000); assert.equal(got[11], null); assert.equal(next(9000), 0);
});
