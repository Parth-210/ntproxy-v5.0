// Students who could not scan and asked to be marked present, for the professor's and the admin's pages.
const Asks = (() => {
  const { el, api, toast, when } = NT, WHY = { camera: 'Camera not working', scan: 'The QR did not scan', passkey: 'Passkey not working', list: 'Not on the class list' };
  // named: also say which class. done runs after each answer.
  return (list, { named, done }) => {
    if (!list.length) return '';
    const answer = async (k, approve, b) => {
      const free = NT.spin(b); try { await api('/requests/' + k.id, { body: { approve } }); } catch (x) { toast(x.message); free(); if (x.code === 'answered') done(); return; }
      toast(`${k.name}: ${approve ? 'Present' : 'Request rejected'}`); done();
    };
    const row = k => el('div.askrow', el('div', el('b', k.name), el('span', `${k.roll}${named ? `, ${k.class}, ${when(k.started_at)}` : ''}`),
      el('span.why', el('em', WHY[k.why]), k.scanned ? el('em.yes', { svg: 'check' }, 'Read the QR in class') : '', k.unlisted && k.why !== 'list' ? el('em', WHY.list) : '')),
      el('span.two', el('button.btn.small', { type: 'button', 'aria-label': `Mark ${k.name} present`, onclick: e => answer(k, true, e.currentTarget) }, k.unlisted ? 'Add and mark present' : 'Mark present'), el('button.btn.soft.small', { type: 'button', 'aria-label': `Reject ${k.name}'s request`, onclick: e => answer(k, false, e.currentTarget) }, 'Reject')));
    const rows = list.map(row), more = list.length > 6 && el('button.btn.soft.small', { type: 'button', onclick: () => { more.remove(); box.append(...rows.slice(6)); } }, `Show ${list.length - 6} more`), box = el('section.asks', el('header', el('i', { svg: 'cap' }), el('div', el('b', `${list.length} ${list.length === 1 ? 'student' : 'students'} ${list.some(k => k.unlisted) ? 'asked to be marked present' : "couldn't scan"}`), el('p', 'Approve only those who were in class.'))), rows.slice(0, 6), more || '');
    return box;
  };
})();
