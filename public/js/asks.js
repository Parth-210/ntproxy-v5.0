// Students who could not scan and asked to be marked present, for the professor's and the admin's pages.
const Asks = (() => {
  const { el, api, toast, ask, when } = NT, WHY = { camera: 'Camera not working', scan: 'The QR did not scan', passkey: 'Passkey not working', list: 'Not on the class list' };
  // named: also say which class. reason: an admin's change always carries one. done runs after each answer.
  return (list, { named, reason, done }) => {
    if (!list.length) return '';
    const answer = async (k, approve, b) => {
      if (reason) {
        const box = el('input.field', { value: approve ? `Asked in class: ${WHY[k.why].toLowerCase()}` : '', maxlength: 200, 'aria-label': 'Reason', placeholder: 'Reason', style: 'margin-top:1rem' });
        const x = ask(approve ? `Mark ${k.name} present?` : `Reject ${k.name}'s request?`, el('div', el('p.mut', { style: 'margin-top:.5rem' }, `${k.class}, ${when(k.started_at)}. The professor sees your reason.`), box, el('p.err', { role: 'alert' })), [{ text: 'Cancel', kind: 'soft' }, { text: approve ? 'Mark present' : 'Reject', kind: approve ? '' : 'warn', run: () => api('/requests/' + k.id, { body: { approve, reason: box.value } }) }]); box.select();
        if (!await x) return;
      } else { const free = NT.spin(b); try { await api('/requests/' + k.id, { body: { approve } }); } catch (x) { toast(x.message); free(); if (x.code === 'answered') done(); return; } }
      toast(`${k.name}: ${approve ? 'Present' : 'Request rejected'}`); done();
    };
    const row = k => el('div.askrow', el('div', el('b', k.name), el('span', `${k.roll}${named ? `, ${k.class}, ${when(k.started_at)}` : ''}`),
      el('span.why', el('em', WHY[k.why]), k.scanned ? el('em.yes', { svg: 'check' }, 'Read the QR in class') : '', k.unlisted && k.why !== 'list' ? el('em', WHY.list) : '')),
      el('span.two', el('button.btn.small', { type: 'button', 'aria-label': `Mark ${k.name} present`, onclick: e => answer(k, true, e.currentTarget) }, k.unlisted ? 'Add and mark present' : 'Mark present'), el('button.btn.soft.small', { type: 'button', 'aria-label': `Reject ${k.name}'s request`, onclick: e => answer(k, false, e.currentTarget) }, 'Reject')));
    const rows = list.map(row), more = list.length > 6 && el('button.btn.soft.small', { type: 'button', onclick: () => { more.remove(); box.append(...rows.slice(6)); } }, `Show ${list.length - 6} more`), box = el('section.asks', el('header', el('i', { svg: 'cap' }), el('div', el('b', `${list.length} ${list.length === 1 ? 'student' : 'students'} couldn't scan`), el('p', 'Approve only those who were in class.'))), rows.slice(0, 6), more || '');
    return box;
  };
})();
