// "Get help with your passkey". Loaded only when it is pressed. What the phone can tell is gathered by itself, and the student adds the rest.
const Stuck = (() => {
  const { api, el } = NT, WHAT = ['Nothing opens', 'It opens, then closes or fails', 'It asks for a QR code or another phone', 'It asks me to set a screen lock', 'It shows an error message', 'Something else'];
  let chosen = '', phone = null, draft = '', mail = ''; const shots = Report.photos();
  const first = (re, t) => re.exec(t)?.[1]?.replace(/_/g, '.') || '';
  async function look() {
    const ua = navigator.userAgent, more = await Promise.race([navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion', 'fullVersionList']).catch(() => null), new Promise(r => setTimeout(r, 1500, null))]), full = n => more?.fullVersionList?.find(b => b.brand === n)?.version;
    const b = [['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['Edge', /Edg(?:A|iOS)?\/([\d.]+)/], ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+)/]].find(([, re]) => re.test(ua));
    // Chrome writes Android 10 for every phone, so the real number comes from the other source.
    const android = (more?.platform === 'Android' && more.platformVersion || first(/Android ([\d.]+)/, ua)).replace(/(\.0)+$/, '');
    return { model: more?.model || (Help.ios ? 'iPhone' : first(/Android [\d.]+; ([^;)]+?)(?: Build|\))/, ua).replace(/^K$/, '')), os: Help.ios ? `iOS ${first(/OS ([\d_]+)/, ua)}` : android ? `Android ${android}` : 'Not known',
      browser: b ? `${b[0]} ${(b[0] === 'Chrome' && full('Google Chrome')) || first(b[1], ua)}` : 'Not known', lock: await Passkey.ready() ? 'Found' : 'Not found', works: window.PublicKeyCredential ? 'Yes' : 'No', inside: Help.app ? 'Inside another app' : Help.inside ? 'Installed app' : 'Browser', tries: Passkey.tries() };
  }
  // into: the page. again: back to the passkey. on: to their attendance, for who is signed in.
  return async (into, again, on) => {
    const [me, got] = await Promise.all([Promise.race([api('/me').then(r => r.user, () => null), new Promise(r => setTimeout(r, 2500, null))]), look()]);
    const bad = el('p.err', { role: 'alert' }), pick = el('div.whats', { role: 'radiogroup', 'aria-label': 'What happens' }, WHAT.map(w => el('button', { type: 'button', role: 'radio', 'aria-checked': String(w === chosen), onclick: e => { chosen = w; bad.textContent = ''; for (const b of pick.children) b.setAttribute('aria-checked', String(b === e.currentTarget)); } }, w)));
    const model = el('input.field', { maxlength: 80, placeholder: 'Like Redmi Note 12', 'aria-label': 'Your phone', autocomplete: 'off', oninput: () => { phone = model.value; } }), text = el('textarea.field', { rows: 3, maxlength: 1500, placeholder: 'What the message says, or what you tried', 'aria-label': 'Anything else', oninput: () => { draft = text.value; } });
    model.value = phone ?? got.model; text.value = draft; const who = !me && el('input.field', { maxlength: 200, placeholder: 'Roll number or college email', 'aria-label': 'Roll number or college email', autocapitalize: 'off', spellcheck: 'false', oninput: () => { mail = who.value; bad.textContent = ''; } }); if (who) who.value = mail;
    const row = (k, v, no) => el('div', el('span.mut', k), el(no ? 'b.bad' : 'b', v)), n = got.tries.length, send = el('button.btn.wide', { type: 'button' }, 'Send');
    send.onclick = async () => {
      if (!chosen) { bad.textContent = 'Choose what happens.'; return pick.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      if (who && !who.value.trim()) { bad.textContent = 'Type your roll number.'; return who.focus(); }
      const free = NT.spin(send); bad.textContent = '';
      try {
        await shots.wait(); await api('/report', { timeout: 60000, body: { typed: true, text: text.value.trim() || chosen, photos: shots.list(), contact: who ? who.value : undefined, last: NT.last(), ...NT.place(), passkey: { ...got, what: chosen, model: model.value } } });
        chosen = draft = ''; shots.clear(); into.replaceChildren(el('div.stuck.sent', el('span.badge', { svg: 'check' }), el('h1', 'Sent'), el('p.sub', 'You may get an answer on your college email. Until then, your professor can mark you present in class.'), me && on ? el('button.btn.wide', { type: 'button', onclick: on }, 'My attendance') : '', el(me && on ? 'button.btn.soft.wide' : 'button.btn.wide', { type: 'button', onclick: again }, 'Try the passkey again'))); scrollTo(0, 0);
      } catch (x) { bad.textContent = x.message; } finally { free(); }
    };
    into.classList.remove('tight');
    into.replaceChildren(el('div.stuck', el('h1', 'Get help with your passkey'), el('p.sub', 'Two taps are enough. The more you add, the faster it gets fixed.'), el('b', 'What happens?'), pick, who && [el('b', 'Who are you?'), who], el('b', 'Your phone'), model,
      el('b', 'Anything else?'), text, shots.shown, shots.more, shots.file, el('b', 'Sent along by itself'), el('div.panel.found', row('System', got.os), row('Browser', got.browser), row('Screen lock', got.lock, got.lock !== 'Found'), got.works === 'No' && row('Passkeys', 'Not supported', true), got.inside === 'Inside another app' && row('Opened', got.inside, true), row('Passkey tries', n ? `${n} failed` : 'None on this phone')),
      bad, send, el('div.pair', el('button.link.back', { type: 'button', onclick: again }, 'Back'), me && on ? el('button.link', { type: 'button', onclick: on }, 'My attendance') : ''))); scrollTo(0, 0);
  };
})();
