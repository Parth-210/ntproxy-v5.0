// The 4-digit code from an email, on the sign-in page and on a classroom PC.
// c is { request, email, at }. done(answer) runs once the code is right, send() asks for another, back() changes the email.
const CodeStep = (() => {
  const { api, el } = NT, SIZE = 4, WAIT = 30e3; // how long before another code can be sent
  function step(c, { done, send, back }) {
    // One real box lies over four drawn ones, so pasting and the phone's own code suggestion fill all of them.
    const input = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '4-digit code' }), cells = Array.from({ length: SIZE }, () => el('i', { 'aria-hidden': 'true' }));
    const otp = el('div.otp', ...cells, input), note = el('p.err', { role: 'alert' }), retry = el('button.btn.wide', { hidden: true }, 'Try again'), again = el('button.link', { type: 'button' });
    let code = '', busy = false;
    const draw = v => { code = input.value = v; cells.forEach((x, i) => { x.textContent = v[i] || ''; x.classList.toggle('on', i === Math.min(v.length, SIZE - 1)); }); };
    const say = (text, kind = '') => { note.textContent = text; note.className = 'err ' + (kind === 'busy' ? 'quiet' : ''); otp.className = 'otp ' + kind; };
    async function check() {
      if (busy || code.length < SIZE) return; busy = true; retry.hidden = true; say('Checking', 'busy');
      try { await done(await api('/code/verify', { body: { request: c.request, code } })); }
      catch (x) {
        // Without internet the code is still good, so it stays. A wrong one shakes and clears.
        const keep = x.offline || x.status >= 500; say(x.message, keep ? '' : 'bad'); retry.hidden = !keep;
        if (!keep) { await new Promise(r => setTimeout(r, 450)); draw(''); otp.className = 'otp'; input.focus(); }
      } finally { busy = false; }
    }
    input.oninput = () => { if (busy) { input.value = code; return; } retry.hidden = true; say(''); draw(input.value.replace(/\D/g, '').slice(0, SIZE)); check(); };
    input.onfocus = input.onclick = () => input.setSelectionRange(SIZE, SIZE);
    // The server sends another only after a while, so the button counts down until it works.
    const count = () => { if (!again.isConnected) return clearInterval(tick); const s = Math.ceil((c.at + WAIT - Date.now()) / 1000); again.disabled = s > 0; again.textContent = s > 0 ? `Send again in ${s}` : 'Send again'; if (s <= 0 && !note.textContent && !code) say('No email yet? Look in spam too.', 'busy'); };
    again.onclick = async () => { again.disabled = true; try { c = await send(); retry.hidden = true; say(''); draw(''); input.focus(); NT.toast('A new code was sent'); } catch (x) { say(x.message); } count(); };
    const tick = setInterval(count, 500); setTimeout(count); draw('');
    return [el('h1', 'Enter your code'), el('p.sub', 'Sent to ' + c.email), el('form', { novalidate: true, onsubmit: e => { e.preventDefault(); check(); } }, otp, note, retry), el('div.pair', el('button.link', { type: 'button', onclick: back }, 'Change email'), again)];
  }
  return Object.assign(step, { WAIT });
})();
