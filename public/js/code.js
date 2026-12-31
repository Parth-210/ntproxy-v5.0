// The code from an email, 4 digits or sometimes 8, on the sign-in page and on a classroom PC.
// c is { request, email, at }, with a name for a professor who is new here. done(answer) runs once the code is right, send(c) sends it again, back() changes the email.
const CodeStep = (() => {
  const { api, el } = NT, WAIT = 30e3; // how long before another code can be sent
  function step(c, { done, send, back }) {
    let SIZE = 0, cells = [];
    // One real box lies over the drawn ones, so pasting and the phone's own code suggestion fill all of them.
    const input = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', autocapitalize: 'off', spellcheck: 'false', }), otp = el('div.otp', input), note = el('p.err', { role: 'alert' }), retry = el('button.btn.wide', { hidden: true }, 'Try again'), again = el('button.link', { type: 'button' });
    let code = '', busy = false;
    const size = n => { SIZE = n || 4; cells.forEach(x => x.remove()); cells = Array.from({ length: SIZE }, () => el('i', { 'aria-hidden': 'true' })); input.before(...cells); input.setAttribute('aria-label', SIZE + '-digit code'); };
    const draw = v => { code = input.value = v; cells.forEach((x, i) => { x.textContent = v[i] || ''; x.classList.toggle('on', i === Math.min(v.length, SIZE - 1)); }); };
    const say = (text, kind = '') => { note.textContent = text; note.className = 'err ' + (kind === 'busy' ? 'quiet' : ''); otp.className = `otp ${kind}${SIZE > 4 ? ' long' : ''}`; };
    async function check() {
      if (busy || code.length < SIZE) return; busy = true; retry.hidden = true; say('Checking', 'busy');
      try { await done(await api('/code/verify', { body: { request: c.request, code, name: c.name } })); }
      catch (x) {
        // Without internet the code is still good, so it stays. A wrong one shakes and clears.
        const keep = x.offline || x.status >= 500; say(x.message, keep ? '' : 'bad'); retry.hidden = !keep;
        if (!keep) { await new Promise(r => setTimeout(r, 450)); draw(''); say(note.textContent); input.focus(); }
      } finally { busy = false; }
    }
    input.oninput = () => { if (busy) { input.value = code; return; } retry.hidden = true; say(''); draw(input.value.replace(/\D/g, '').slice(0, SIZE)); check(); };
    input.onfocus = input.onclick = () => input.setSelectionRange(SIZE, SIZE);
    // The server sends another only after a while, so the button counts down until it works.
    const count = () => { if (!again.isConnected) return clearInterval(tick); const s = Math.ceil((c.at + WAIT - Date.now()) / 1000); again.disabled = s > 0; again.textContent = s > 0 ? `Send again in ${s}` : 'Send again'; if (s <= 0 && !note.textContent && !code) say('No email yet? Look in spam too.', 'busy'); };
    again.onclick = async () => { again.disabled = true; try { c = await send(c); retry.hidden = true; say(''); size(c.digits); draw(''); input.focus(); NT.toast('Sent again'); } catch (x) { say(x.message); } count(); };
    const tick = setInterval(count, 500); setTimeout(count); size(c.digits); draw('');
    return [el('h1', 'Enter your code'), el('p.sub', 'Sent to ' + c.email), el('form', { novalidate: true, onsubmit: e => { e.preventDefault(); check(); } }, otp, note, retry), el('div.pair', el('button.link', { type: 'button', onclick: back }, 'Change email'), again)];
  }
  // An email that is not on the list yet: whoever teaches here registers with their name. On a phone it is mostly a student who
  // typed their own email, so that is asked first. student() takes them back.
  function hello(email, { send, back, student }) {
    const input = el('input.field', { autocomplete: 'name', spellcheck: 'false', maxlength: 80, placeholder: 'Your full name', 'aria-label': 'Your full name', style: 'margin-top:1.6rem' }), note = el('p.err', { role: 'alert', style: 'margin-top:.8rem' }), b = el('button.btn.wide', { style: 'margin-top:.8rem' }, 'Send code');
    const mine = /@iiitsurat\.ac\.in$/.test(email), sub = el('p.sub', el('b', email), ' is not on our list yet. ', mine ? 'If the spelling is right, register as a professor.' : 'Use your college email if you have one, or register as a professor.');
    const form = el('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); const name = input.value.trim(); if (!name) { note.textContent = 'Type your full name.'; return input.focus(); } const free = NT.spin(b); note.textContent = '';
      try { await send(name); } catch (x) { note.textContent = x.message; } finally { free(); }
    } }, input, note, b), h1 = el('h1', "You're new here"), change = el('button.link', { type: 'button', style: 'margin-top:1.4rem', onclick: back }, 'Change email');
    if (!student) return [h1, sub, form, change];
    const box = el('div', el('button.btn.wide', { type: 'button', style: 'margin-top:1.6rem', onclick: student }, "I'm a student"), el('button.btn.soft.wide', { type: 'button', style: 'margin-top:.8rem', onclick: () => { box.replaceWith(form); input.focus(); } }, "I'm a professor"));
    return [h1, el('p.sub', el('b', email), ' is not on our list yet.'), box, change];
  }
  return Object.assign(step, { WAIT, hello });
})();
