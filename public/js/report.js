// "Report a problem". Loaded when it is pressed, so it costs the page nothing until then.
const Report = (() => {
  const { api, el, ask, toast } = NT, MOST = 3; let draft = '';
  // A photo is drawn again, smaller, before it leaves the phone. That also leaves out where it was taken.
  async function small(file) {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error("That photo can't be opened. Try a screenshot of it."); } finally { URL.revokeObjectURL(url); }
    let side = 1600, q = .82;
    for (;;) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = el('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q); if (data.length < 300e3) return data; if (q > .6) q -= .12; else side *= .75;
    }
  }
  // The photos of one form. bad is where a problem with one is written.
  function photos() {
    let pics = [], busy = Promise.resolve(), bad = null;
    const file = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { take([...file.files]); file.value = ''; } }), shown = el('div.pics'), more = el('button.btn.soft.addpic', { type: 'button', svg: 'camera', onclick: () => file.click() }, 'Add photo');
    const draw = () => { shown.replaceChildren(...pics.map(p => el('span', el('img', { src: p, alt: '' }), el('button', { type: 'button', svg: 'x', 'aria-label': 'Remove photo', onclick: () => { pics = pics.filter(x => x !== p); draw(); } })))); more.hidden = pics.length >= MOST; };
    const say = t => { if (bad) bad.textContent = t; else if (t) toast(t); };
    const take = files => { files = files.filter(f => f.type.startsWith('image/') || !f.type); if (!files.length) return; say(''); const free = NT.spin(more); busy = busy.then(async () => { try { for (const f of files) if (pics.length < MOST) { const p = await small(f); if (!pics.includes(p)) pics.push(p); } } catch (x) { say(x.message); } finally { free(); draw(); } }); };
    return { file, shown, more, take, tell: e => { bad = e; }, wait: () => busy, count: () => pics.length, list: () => pics.map(p => p.slice(p.indexOf(',') + 1)), clear: () => { pics = []; draw(); } };
  }
  const pics = photos();
  // How someone likes it: a face, and words only if they want.
  const FACES = [['bad', 'Bad'], ['okay', 'Okay'], ['good', 'Good']];
  async function feedback() {
    if (document.querySelector('dialog.report')) return; let chosen = null;
    const text = el('textarea.field', { rows: 3, maxlength: 2000, placeholder: 'Anything to add? (optional)', 'aria-label': 'Anything to add' }), bad = el('p.err', { role: 'alert' });
    const faces = el('div.faces', { role: 'group', 'aria-label': 'How do you like NTProxy?' }, FACES.map(([k, n]) => el('button', { type: 'button', svg: k, 'aria-pressed': 'false', onclick: e => { chosen = k; bad.textContent = ''; for (const b of faces.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, n)));
    if (await ask('How do you like NTProxy?', el('div', faces, text, bad), [{ text: 'Cancel', kind: 'soft' }, { text: 'Send', value: true, run: async () => { if (!chosen) throw new Error('Tap a face first.'); await api('/report', { body: { typed: true, feedback: chosen, text: text.value, ...NT.place() } }); return true; } }], 'report')) toast('Thank you!');
  }
  return Object.assign(async () => {
    if (document.querySelector('dialog.report')) return;
    const me = await Promise.race([api('/me').then(r => r.user, () => null), new Promise(r => setTimeout(r, 2000, null))]);
    const text = el('textarea.field', { rows: 4, maxlength: 2000, placeholder: 'What happened?', 'aria-label': 'What happened', oninput: () => { draft = text.value; bad.textContent = ''; } }), bad = el('p.err', { role: 'alert' });
    const who = !me && el('input.field', { maxlength: 200, placeholder: 'Your college email', 'aria-label': 'Your college email', autocapitalize: 'off', spellcheck: 'false' }); text.value = draft;
    text.onpaste = e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); pics.take(f); } }; // a screenshot straight from the clipboard
    pics.tell(bad); const done = ask('Report a problem', el('div', el('p.mut', 'Tell us what went wrong. Your page and device are sent along.'), text, who, pics.shown, pics.more, pics.file, bad),
      [{ text: 'Cancel', kind: 'soft' }, { text: 'Send', value: true, run: async () => {
        await pics.wait(); if (!text.value.trim() && !pics.count()) { text.focus(); throw new Error('Write what went wrong, or add a photo.'); }
        await api('/report', { timeout: 60000, body: { typed: true, text: text.value, photos: pics.list(), contact: who ? who.value : undefined, last: NT.last(), ...NT.place() } }); return true;
      } }], 'report');
    text.focus(); if (await done) { draft = ''; pics.clear(); toast('Sent. Thank you!'); }
  }, { photos, feedback });
})();
