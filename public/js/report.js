// "Report a problem". Loaded when it is pressed, so it costs the page nothing until then.
const Report = (() => {
  const { api, el, ask, toast } = NT; let draft = '';
  return async () => {
    if (document.querySelector('dialog.report')) return;
    const me = await Promise.race([api('/me').then(r => r.user, () => null), new Promise(r => setTimeout(r, 2000, null))]);
    const text = el('textarea.field', { rows: 5, maxlength: 2000, placeholder: 'What happened?', 'aria-label': 'What happened', oninput: () => { draft = text.value; bad.textContent = ''; } }), bad = el('p.err', { role: 'alert' });
    const who = !me && el('input.field', { maxlength: 200, placeholder: 'Your college email', 'aria-label': 'Your college email', autocapitalize: 'off', spellcheck: 'false' }); text.value = draft;
    const done = ask('Report a problem', el('div', el('p.mut', 'Tell us what went wrong. Your page and device are sent along.'), text, who, bad),
      [{ text: 'Cancel', kind: 'soft' }, { text: 'Send', value: true, run: () => { if (!text.value.trim()) { text.focus(); throw new Error('Write what went wrong.'); } return api('/report', { body: { typed: true, text: text.value, contact: who ? who.value : undefined, last: NT.last(), ...NT.place() } }).then(() => true); } }], 'report');
    text.focus(); if (await done) { draft = ''; toast('Sent. Thank you!'); }
  };
})();
