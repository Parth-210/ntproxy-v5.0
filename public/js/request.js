// For a student who sits in class but can't scan: a calm way out, and the screen that waits for the answer.
const Request = (() => {
  const { api, el } = NT, KEEP = 'nt-ask';
  // Shown under whatever went wrong. send says what the button does. sent: they have asked already, so it opens that request.
  function card(send, text, sent) {
    const e = el('p.err', { role: 'alert', hidden: true }), b = el('button.btn.wide', { type: 'button' }, sent ? 'See request' : 'Send request');
    b.onclick = async () => { const free = NT.spin(b); e.hidden = true; try { await send(); } catch (x) { e.textContent = x.message; e.hidden = false; } finally { free(); } };
    return el('div.calm', { role: 'status' }, el('i', { svg: 'check' }), el('b', sent ? 'Request sent' : "Don't worry, stay seated"), el('p', text || (sent ? 'Waiting for approval' : 'Your professor can still mark you present.')), b, e);
  }
  const ask = async (why, proof) => { const r = await api('/my/request', { body: { why, ask: proof } }); NT.saved(KEEP, '1'); return r; };
  // Only while one of their own classes is running, and they are not marked yet.
  const running = async () => (await api('/my/now').catch(() => null))?.find(c => !c.present);
  const latest = async () => { const { request } = await api('/my/request'); return request; };
  // What became of it, in the shape of a scan's result.
  const answer = r => { NT.saved(KEEP, null); return { result: { present: 'present', gone: 'gone' }[r.state] || 'refused', class: r.class, professor: r.professor, room: r.room, session: r.session, name: r.name, roll: r.roll, at: r.at || undefined, stuck: r.why === 'passkey' || undefined }; };
  // The same screen as "You're marked present", still working on it. done gets the answer, once.
  function wait(into, r, more, done) {
    into.classList.add('fresh'); into.replaceChildren(el('span.badge.work', { svg: 'clock' }), el('h1', 'Request sent'), el('p.run.wait', el('i'), 'Waiting for approval'), el('p.sub', 'Stay seated. You can close this page.'),
      el('div.panel.facts', [['Class', r.class], ['Professor', r.professor], ['Student', `${r.name}, ${r.roll}`], ['Sent', NT.when(r.asked_at)]].map(([k, v]) => el('div', el('span.mut', k), el('b', v)))), more);
    const mark = into.querySelector('h1'), began = Date.now(), here = () => mark.isConnected && !into.closest('[inert]'); navigator.vibrate?.(40);
    (async () => {
      for (;;) {
        const age = Date.now() - began; await new Promise(ok => setTimeout(ok, (age < 18e4 ? 1500 : age < 9e5 ? 4000 : 20000) + Math.random() * 700)); if (!here()) return; if (document.hidden) continue;
        try { const n = await latest(); if (!here()) return; if (n?.id === r.id && n.state !== 'waiting') return done(answer(n)); } catch (x) { if (x.status === 401) return; }
      }
    })();
  }
  return { card, ask, running, latest, answer, wait, pending: () => NT.saved(KEEP) === '1', forget: () => NT.saved(KEEP, null) };
})();
