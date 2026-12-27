(() => {
  const { api, el, icon, $, ask, toast, when, menu, spin } = NT, main = $('#main'), go = h => { location.hash = h; };
  let rooms = [], view = 'sessions', at = null, here = null, me = {};
  const pct = (a, b) => (b ? Math.round(100 * a / b) + '%' : '');
  const chip = p => el('span.chip.' + (p ? 'ok' : 'no'), p ? 'Present' : 'Absent');
  const err = () => el('p.err', { role: 'alert', style: 'margin-top:.9rem' });
  const day = d => when(d, { weekday: 'short', day: 'numeric', month: 'short' }), time = d => when(d, { hour: 'numeric', minute: '2-digit' });
  const meter = (a, b) => (b ? el('span.pct', el('span.meter', el('i', { style: `width:${100 * a / b}%` })), el('span', pct(a, b))) : el('span.mut', 'No sessions'));
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  function nav() {
    if (here) $('#home').removeAttribute('aria-current'); else $('#home').setAttribute('aria-current', 'page');
    $('#nav').replaceChildren(...rooms.map(c => el('a', { href: '#class=' + c.id, title: c.name, 'aria-current': String(here) === String(c.id) ? 'page' : null }, { svg: 'people' }, el('span', c.name), el('small', c.live ? el('i.dot.on', { title: 'Attendance is running' }) : c.students))));
  }
  async function side() { rooms = await api('/classrooms'); nav(); }
  async function route() {
    const hash = location.hash, [, what, id] = /^#(class|lecture)=([\w-]+)$/.exec(hash) || [];
    const moved = at !== hash, ready = moved ? NT.loading(main) : () => {}, keep = scrollY; at = hash;
    shutDrawer(); clearInterval(watch);
    try {
      const list = side();
      if (what === 'class') { here = id; nav(); await Promise.all([list, room(id, hash)]); }
      else if (what === 'lecture') await Promise.all([list, lecture(id, hash)]);
      else { here = null; await list; if (location.hash !== hash) return; if (rooms.length) await home(hash); else first(); }
      if (location.hash !== hash) return;
      nav(); if (moved) { scrollTo(0, 0); main.classList.remove('fresh'); void main.offsetWidth; main.classList.add('fresh'); } else scrollTo(0, keep);
    } catch (x) { if (x.status === 401) return location.replace('/'); if (location.hash === hash) main.replaceChildren(NT.nothing('x', x.status === 404 ? 'This page is gone' : 'This page did not load', x.message, el('button.btn', { onclick: () => { at = null; route(); } }, 'Try again'))); }
    finally { ready(); }
  }
  const first = () => { document.title = 'NTProxy'; main.replaceChildren(NT.nothing('people', 'Create your first classroom', 'Give it a name and add your students. Your sessions and downloads will appear here.', el('button.btn', { onclick: () => create() }, 'Create classroom'))); };

  /* Home: classrooms, then every past session with its download */
  async function home(hash) {
    const [all] = await Promise.all([api('/sessions'), known]); if (location.hash !== hash) return; document.title = 'NTProxy';
    const past = all.filter(s => s.ended_at), live = all.filter(s => !s.ended_at); let only = '';
    const card = c => {
      const mine = past.filter(s => s.classroom === c.id && s.counted), a = mine.reduce((n, s) => n + s.present, 0), b = mine.reduce((n, s) => n + s.total, 0), to = v => () => { view = v; };
      return el('div.room-card', el('a.cover', { href: '#class=' + c.id, 'aria-label': c.name, onclick: to('sessions') }), el('div.top', el('b', c.name), c.live ? el('span.chip.ok', el('i.dot.on'), ' Live') : ''), el('p.mut', mine[0] ? 'Last session ' + day(mine[0].started_at) : 'No sessions yet'),
        b ? el('div.avg', el('b.num', pct(a, b)), el('span.mut', 'average attendance')) : '',
        el('div.chips', el('a.pillbtn', { href: '#class=' + c.id, onclick: to('students') }, { svg: 'people' }, many(c.students, 'student')), el('a.pillbtn', { href: '#class=' + c.id, onclick: to('sessions') }, { svg: 'clock' }, many(mine.length, 'session')), mine.length ? el('a.round.small', { href: `/api/classrooms/${c.id}/csv`, download: true, title: 'Download all attendance', 'aria-label': `Download all attendance for ${c.name}` }, { svg: 'down' }) : ''));
    };
    const t = NT.table({ rows: past, place: 'Search sessions', find: s => `${s.class} ${s.name || ''} ${day(s.started_at)}`, open: s => go('lecture=' + s.id), none: 'No sessions match.', cols: [
      { h: 'Session', v: named, s: s => +new Date(s.started_at) }, { h: 'Classroom', v: s => s.class, s: s => s.class }, { h: 'Started', v: s => (s.name ? day(s.started_at) + ', ' : '') + time(s.started_at), c: 'opt-col' }, { h: 'Present', v: s => `${s.present} of ${s.total}`, s: s => s.present, r: 1 },
      share, { h: '', r: 1, v: s => get(s) }] });
    const pick = el('select.field.slim', { 'aria-label': 'Classroom', onchange: () => { only = pick.value; t.filter(s => !only || s.classroom === only); } }, el('option', { value: '' }, 'All classrooms'), rooms.map(c => el('option', { value: c.id }, c.name)));
    main.replaceChildren(el('div.title', el('div', el('h1', 'Welcome, ' + me.name), el('p.mut', when(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' }))), el('div.tools', el('button.btn.soft', { onclick: () => create() }, { svg: 'plus' }, 'New classroom'))),
      ...live.map(l => el('div.livebar', el('i.dot.on'), el('div', el('b', `Attendance is running in ${l.class}`), el('p', `${l.present} of ${l.total} present`)), el('span.grow'), el('a.btn', { href: '#lecture=' + l.id }, 'See who is here'))),
      pwcard, el('div.room-cards', rooms.map(card)), past.length ? el('h2.sec', 'Past sessions') : '', ...(past.length ? [el('div.filters', t.search, rooms.length > 1 ? pick : ''), ...t.body] : []));
    if (live.length) watch = setInterval(async () => { if (document.hidden) return; try { const l = await api('/sessions'); if (location.hash !== hash) return; const key = x => JSON.stringify(x.filter(s => !s.ended_at)); if (key(l) !== key(all)) route(); } catch {} }, 5000);
  }
  // A session that counts for nobody says so wherever it is listed.
  const tag = s => (s.counted ? '' : el('span.chip', s.archived ? 'Archived' : 'Not counted')), named = s => [s.name || day(s.started_at), ' ', tag(s)];
  const share = { h: 'Attendance', v: s => (s.counted ? meter(s.present, s.total) : ''), s: s => (s.counted ? s.present / (s.total || 1) : null), r: 1, c: 'opt-col' };
  const get = s => el('a.round.small', { href: `/api/sessions/${s.id}/csv`, download: true, 'aria-label': `Download ${s.name || day(s.started_at)}`, title: 'Download this session' }, { svg: 'down' });

  /* One classroom */
  let watch, known; // known: the projector password has been asked for once
  async function room(id, hash) {
    const [c] = await Promise.all([api('/classrooms/' + id), known]); if (location.hash !== hash) return;
    const live = c.sessions.find(s => !s.ended_at), past = c.sessions.filter(s => s.ended_at), counted = past.filter(s => s.counted); document.title = c.name + ' · NTProxy';
    const seg = el('div.seg', { role: 'group', 'aria-label': 'Show' }, ['sessions', 'students'].map(v => el('button', { type: 'button', onclick: () => { view = v; paint(); } }, v === 'sessions' ? 'Sessions' : 'Students')));
    const body = el('div'), dots = el('button.round', { 'aria-label': 'More', title: 'More', 'aria-haspopup': 'menu', onclick: () => menu(dots, [{ text: 'Rename classroom', svg: 'edit', run: () => edit(c) }, { text: 'Add students', svg: 'plus', run: () => add(c) }, c.students.length && { text: 'Remove students', svg: 'people', run: () => removeMany(c) }, { text: c.sessions.length ? 'Archive classroom' : 'Delete classroom', svg: 'x', kind: 'warn', run: () => putAway(c) }]) }, { svg: 'dots' });
    main.replaceChildren(el('div.title', el('div', el('h1', c.name), el('p.mut', many(c.students.length, 'student') + ', ' + many(counted.length, 'session'))), el('div.tools', dots, !live && past.length > 0 && el('button.btn.soft', { onclick: () => begin(c) }, 'Start session'), past.length ? el('a.btn', { href: `/api/classrooms/${c.id}/csv`, download: true }, { svg: 'down' }, 'Download attendance') : '')), live ? banner(live) : '', past.length || c.students.length ? el('div.row2', seg) : '', body);
    const held = c.students.reduce((n, s) => n + s.held, 0), came = c.students.reduce((n, s) => n + s.present, 0), last = counted[0], ready = c.students.filter(s => s.joined).length;
    const stat = (n, t, x) => el('div', el('b.num', n), el('span.mut', t), x || '');
    function paint() {
      seg.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', String(view === ['sessions', 'students'][i])));
      if (view === 'students') {
        if (!c.students.length) return body.replaceChildren(NT.nothing('people', 'No students yet', 'Upload your class list, or pick students from the college list.', el('button.btn', { onclick: () => add(c) }, 'Add students')));
        const t = NT.table({ rows: c.students, place: 'Search name or roll number', find: s => s.roll + ' ' + s.name, open: s => student(c, s), cols: [
          { h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }, { h: 'Present', v: s => (s.held ? `${s.present} of ${s.held}` : ''), s: s => s.present, r: 1, c: 'opt-col' },
          { h: 'Attendance', v: s => meter(s.present, s.held), s: s => (s.held ? s.present / s.held : null), r: 1 }, { h: 'Phone', v: s => (s.joined ? 'Set up' : el('span.mut', 'Not yet')), s: s => (s.joined ? 1 : 0), c: 'opt-col' }] });
        return body.replaceChildren(el('div.filters', t.search, el('span.grow'), el('button.btn.soft', { onclick: () => add(c) }, { svg: 'plus' }, 'Add students')), ...t.body);
      }
      if (!past.length) return body.replaceChildren(live ? '' : howTo(c));
      const top = counted.slice(0, 12).reverse();
      const t = NT.table({ rows: past, place: 'Search sessions', find: s => `${s.name || ''} ${day(s.started_at)}`, open: s => go('lecture=' + s.id), cols: [
        { h: 'Session', v: named, s: s => +new Date(s.started_at) }, { h: 'Started', v: s => (s.name ? day(s.started_at) + ', ' : '') + time(s.started_at), c: 'opt-col' }, { h: 'Present', v: s => s.present, s: s => s.present, r: 1 }, { h: 'Absent', v: s => s.total - s.present, s: s => s.total - s.present, r: 1 },
        share, { h: 'By hand', v: s => s.by_hand, s: s => s.by_hand, r: 1, c: 'opt-col' }, { h: '', r: 1, v: s => get(s) }] });
      body.replaceChildren(!last ? '' : el('div.stats', stat(pct(came, held) || '0%', 'Average attendance'), stat(`${last.present} of ${last.total}`, `Last session, ${day(last.started_at)}`), stat(`${ready} of ${c.students.length}`, 'Phones set up')),
        top.length > 1 ? el('div.chart', el('b', 'Attendance by session'), el('div.bars', top.map(s => el('a', { href: '#lecture=' + s.id, 'aria-label': `${day(s.started_at)}: ${s.present} of ${s.total} present`, title: `${day(s.started_at)}, ${s.present} of ${s.total} present` }, el('span', pct(s.present, s.total)), el('div', el('i', { style: `height:${100 * s.present / (s.total || 1)}%` })), el('span.mut', when(s.started_at, { day: 'numeric', month: 'short' })))))) : '',
        past.length > 8 ? el('div.filters', t.search) : '', ...t.body);
    }
    paint();
    function banner(l) {
      const n = el('b.num', l.present), total = el('span', ` of ${l.total} present`);
      watch = setInterval(async () => { if (document.hidden) return; try { const r = await api(`/sessions/${l.id}/live?from=9e15`); if (location.hash !== hash) return; if (r.ended) { at = null; return route(); } NT.count(n, r.marks.filter(m => m[1]).length); total.textContent = ` of ${r.size} present`; } catch {} }, 3000);
      return el('div.livebar', el('i.dot.on'), el('div', el('b', 'Attendance is running'), el('p', n, total)), el('span.grow'), el('a.btn', { href: '#lecture=' + l.id }, 'See who is here'));
    }
  }
  // This may be the professor's own device, so the QR never opens here without asking.
  const askScreen = run => ask('Is this screen on the projector?', 'This opens the QR code and typing screen on this device. If students are looking at another screen, open Projector login on that one instead.', [{ text: 'No, go back', kind: 'soft' }, { text: 'Yes, start here', run }]);
  const begin = async c => { const r = await askScreen(() => api(`/classrooms/${c.id}/start`, { method: 'POST' })); if (r) toScreen(r.session); };
  const howTo = c => el('div.how', el('h2', 'Start your first class'), el('p.mut', 'Your sessions and downloads appear here afterwards.'), el('ol',
    el('li' + (c.students.length ? '.done-step' : ''), el('b', 'Add your students'), c.students.length ? el('p.mut', many(c.students.length, 'student') + ' added') : el('button.link', { onclick: () => add(c) }, 'Add students')),
    el('li' + (pc.set ? '.done-step' : ''), el('b', 'Set a projector password'), pc.set ? el('p.mut', 'Done. You can always see it on your Home page.') : el('button.link', { onclick: password }, 'Set password')),
    el('li', el('b', 'Open the projector screen in class'), el('p.mut', `On the classroom PC, go to ${location.host}, press Projector login and type your projector password. Then choose ${c.name}.`), c.students.length ? el('button.link', { onclick: () => begin(c) }, 'Or start on this screen') : '')));
  // One student: every session, and what can be done for them.
  async function student(c, row) {
    let s; try { s = await api(`/classrooms/${c.id}/students/${row.roll}`); } catch (x) { return toast(x.message); }
    const n = s.sessions.filter(x => x.present).length, BY = { scan: 'Scanned', professor: 'Marked by hand', admin: 'Changed by an admin' };
    const what = await ask(s.name, el('div', el('p.mut', [s.roll, s.email].filter(Boolean).join(', ')), el('div.stats', el('div', el('b.num', pct(n, s.sessions.length) || '0%'), el('span.mut', `Present in ${n} of ${s.sessions.length}`)), el('div', el('b', s.joined ? 'Set up' : 'Not yet'), el('span.mut', 'Phone'))),
      el('div.lines', s.sessions.length ? s.sessions.map(x => el('div', el('span', x.name || when(x.started_at), el('small', x.source ? BY[x.source] : 'No scan')), chip(x.present))) : el('p.mut', 'No sessions yet.'))),
    [{ text: 'Remove', kind: 'warn', value: 'remove' }, s.joined && { text: 'Reset passkey', kind: 'soft', value: 'reset' }, { text: 'Done' }].filter(Boolean));
    if (what === 'remove') remove(c, s); if (what === 'reset') reset(c, s);
  }

  /* One past lecture: view and correct */
  async function lecture(id, hash) {
    const s = await api('/sessions/' + id); if (location.hash !== hash) return; const live = !s.ended_at;
    here = s.classroom; const title = s.name || day(s.started_at); document.title = `${title} · ${s.class}`;
    const got = new Map(s.marks.map(([r, p, by]) => [r, { p, by }])), BY = { s: 'Scan', p: 'By hand', a: 'Admin' }, is = x => !!got.get(x.roll)?.p; let only = 'all', saves = 0, was = '';
    const note = el('div'), bar = el('div.meter', el('i')), a = el('b.num'), b = el('b.num'), c = el('b.num');
    const seg = el('div.seg', { role: 'group', 'aria-label': 'Show' }, [['all', 'All'], ['in', 'Present'], ['out', 'Absent']].map(([v, n]) => el('button', { type: 'button', 'data-v': v, onclick: () => { only = v; fill(); } }, n)));
    const set = async (x, present, btn, undo) => {
      const free = btn ? spin(btn) : () => {};
      try { const r = await api(`/sessions/${id}/marks`, { body: { marks: [{ id: crypto.randomUUID(), roll: x.roll, present }] } }); saves++; got.clear(); r.marks.forEach(([r, p, by]) => got.set(r, { p, by })); fill(); toast(`${x.name} marked ${present ? 'present' : 'absent'}`, undo ? null : { text: 'Undo', run: () => set(x, !present, null, true) }); }
      catch (y) { toast(y.message); free(); }
    };
    const t = NT.table({ rows: s.students, place: 'Search name or roll number', none: 'No students here.', find: x => x.roll + ' ' + x.name, cols: [{ h: 'Roll number', v: x => x.roll, s: x => x.roll }, { h: 'Name', v: x => x.name, s: x => x.name }, { h: 'Status', v: x => chip(is(x)), s: x => (is(x) ? 0 : 1) }, { h: 'Marked by', v: x => el('span.mut', BY[got.get(x.roll)?.by] || ''), s: x => BY[got.get(x.roll)?.by] || null, c: 'opt-col' },
      { h: '', r: 1, v: x => el('button.btn.soft.small', { onclick: e => set(x, !is(x), e.currentTarget) }, is(x) ? 'Mark absent' : 'Mark present') }] });
    function fill() {
      const n = s.students.filter(is).length, all = s.students.length; NT.count(a, n); NT.count(b, all - n); c.textContent = pct(n, all); bar.firstChild.style.width = pct(n, all);
      seg.childNodes.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === only))); t.filter(x => only === 'all' || is(x) === (only === 'in'));
      // It counts if anyone was present, unless someone decided otherwise.
      counts = s.counts ?? n > 0; const d = s.decided, say = (head, text, btn) => el('div.livebar.ask', el('i', { svg: 'box' }), el('div', el('b', head), el('p', text)), el('span.grow'), el('button.btn', { onclick: e => turn(true, e.currentTarget) }, btn));
      note.replaceChildren(live || counts ? '' : d ? say('This session is archived', `It does not count for anyone. ${d.source === 'admin' ? 'Archived by admin ' : 'Archived by '}${d.by}, ${when(d.at)}.${d.reason ? ' Reason: ' + d.reason : ''}`, 'Restore') : say('Nobody was present', 'So this session does not count for anyone.', 'Count it anyway'));
    }
    let counts; // whether this session is in everyone's attendance
    const turn = async (on, b) => { const free = b ? spin(b) : () => {}; try { await api(`/sessions/${id}/counts`, { body: { counts: on } }); toast(on ? 'This session counts for everyone' : 'Session archived', on ? null : { text: 'Undo', run: () => turn(true) }); await route(); } catch (x) { toast(x.message); free(); } };
    const archive = async () => { if (await ask('Archive this session?', 'It stops counting for every student. Nothing is deleted, and you can restore it here at any time.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Archive', value: true }])) turn(false); };
    const dots = el('button.round', { 'aria-label': 'More', title: 'More', 'aria-haspopup': 'menu', onclick: () => menu(dots, [{ text: 'Rename session', svg: 'edit', run: () => rename(s) }, { text: 'See every change', svg: 'clock', run: () => history(id) }, !live && counts && { text: 'Archive session', svg: 'box', run: archive }, live && { text: 'Show the QR on this screen', svg: 'screen', run: async () => { if (await askScreen(() => true)) toScreen(id); } }, live && { text: 'End session', svg: 'x', kind: 'warn', run: () => end(s) }]) }, { svg: 'dots' });
    main.replaceChildren(el('a.link.back', { href: '#class=' + s.classroom }, { svg: 'left' }, s.class), el('div.title', el('div', el('h1', title), el('p.mut', live ? [el('i.dot.on'), ` Running since ${time(s.started_at)}`] : `Started ${when(s.started_at)}, ended ${time(s.ended_at)}`)), el('div.tools', dots, el('a.btn', { href: `/api/sessions/${id}/csv`, download: true }, { svg: 'down' }, 'Download'))), note,
      el('div.stats', el('div', a, el('span.mut', 'Present')), el('div', b, el('span.mut', 'Absent')), el('div', c, el('span.mut', 'Attendance'), bar)), el('div.filters', t.search, seg), ...t.body);
    fill();
    // While it runs, this follows the classroom screen.
    if (live) watch = setInterval(async () => { if (document.hidden) return; const k = saves; try { const r = await api(`/sessions/${id}/live?from=9e15`); if (location.hash !== hash) return; if (r.ended) { at = null; return route(); } if (r.size !== s.students.length) { s.students = (await api('/sessions/' + id)).students; t.set(s.students); } const next = JSON.stringify(r.marks); if (k !== saves || next === was) return; was = next; got.clear(); r.marks.forEach(([r, p, by]) => got.set(r, { p, by })); fill(); } catch {} }, 2000);
  }
  async function end(s) {
    if (await ask('End this session?', 'The classroom screen closes and students can no longer scan. You can still correct attendance here.', [{ text: 'Cancel', kind: 'soft' }, { text: 'End session', kind: 'warn', value: true, run: () => api(`/sessions/${s.id}/end`, { method: 'POST' }).then(() => true) }])) { at = null; route(); }
  }
  async function rename(s) {
    const i = el('input.field', { maxlength: 80, value: s.name || '', placeholder: day(s.started_at), 'aria-label': 'Session name', style: 'margin-top:1rem' });
    if (await ask('Rename session', el('div', i, err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Save', value: true, run: () => api('/sessions/' + s.id, { method: 'PATCH', body: { name: i.value } }).then(() => true) }])) route();
  }
  async function history(id) {
    const h = await api(`/sessions/${id}/history`).catch(x => { toast(x.message); });
    if (h) ask('Every change to this session', el('div.scroll', { style: 'max-height:55vh;overflow:auto;margin-top:1rem' }, h.length ? h.map(x => el('p', { style: 'padding:.5rem 0;border-bottom:1px solid var(--line)' }, x.roll ? [el('b', `${x.name} (${x.roll})`), ': ', x.undo ? 'last mark undone' : x.present ? 'present' : 'absent'] : el('b', x.counts ? 'Session restored' : 'Session archived'), el('br'), el('span.mut', `${when(x.at)}, ${x.source === 'scan' ? 'scanned by the student' : x.source === 'admin' ? `changed by admin ${x.by}. Reason: ${x.reason}` : `by ${x.by}${x.on_projector ? ' on the projector' : ''}`}`))) : 'Nothing was marked.'), [{ text: 'Close' }]);
  }

  /* Create a classroom, then add its students */
  async function create() {
    const name = el('input.field', { maxlength: 80, placeholder: 'DSA 2nd Year', 'aria-label': 'Classroom name' });
    const c = await ask('Create classroom', el('div', { style: 'margin-top:1.2rem' }, el('label.lab', 'Name', name), el('p.mut', { style: 'margin-top:.7rem' }, 'Only you and the admins can see it. Next, you add its students.'), err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Create', run: async () => {
      if (!name.value.trim()) throw new Error('Give the classroom a name.');
      return api('/classrooms', { body: { name: name.value, students: [] } });
    } }]);
    if (c) { go('class=' + c.id); add({ ...c, students: [] }); }
  }
  const add = async c => { if (await Enroll.open(c)) { view = 'students'; if (location.hash !== '#class=' + c.id) return go('class=' + c.id); at = null; route(); } };
  async function removeMany(c) {
    const set = new Set(), t = NT.table({ rows: c.students, place: 'Search name or roll number', find: s => s.roll + ' ' + s.name, cols: [{ h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }], pick: { set, key: s => s.roll, change: () => paint() } });
    const paint = () => { const b = box.closest('dialog').querySelector('[type=submit]'); b.textContent = set.size ? `Remove ${many(set.size, 'student')}` : 'Remove'; b.disabled = !set.size; };
    const box = el('div.enroll', el('p.mut', { style: 'margin-top:.4rem' }, 'They leave this classroom. Attendance already taken is kept.'), el('div.pickbar', t.search), ...t.body, err());
    const asking = ask('Remove students', box, [{ text: 'Cancel', kind: 'soft' }, { text: 'Remove', kind: 'warn', run: () => api(`/classrooms/${c.id}/students/remove`, { body: { rolls: [...set] } }) }], 'tall'); paint();
    const r = await asking; if (r) { toast(`${many(r.removed, 'student')} removed`); route(); }
  }
  async function remove(c, s) {
    if (await ask(`Remove ${s.name}?`, 'They leave this classroom. Attendance already taken is kept.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Remove', kind: 'warn', value: true, run: () => api(`/classrooms/${c.id}/students/${s.roll}`, { method: 'DELETE' }).then(() => true) }])) route();
  }
  async function reset(c, s) {
    if (await ask(`Reset ${s.name}'s passkey?`, 'Do this when they changed or lost their phone. They are signed out, and set up the new phone with a code sent to their college email. Admins can see that you reset it.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Reset passkey', kind: 'warn', value: true, run: () => api(`/classrooms/${c.id}/students/${s.roll}/reset-passkey`, { method: 'POST' }).then(() => true) }])) { toast('Passkey reset'); route(); }
  }
  async function edit(c) {
    const i = el('input.field', { maxlength: 80, value: c.name, 'aria-label': 'Classroom name' });
    if (await ask('Rename classroom', el('div', { style: 'margin-top:1.2rem' }, i, err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Save', value: 'saved', run: () => api('/classrooms/' + c.id, { method: 'PATCH', body: { name: i.value } }).then(() => 'saved') }])) { toast('Saved'); route(); }
  }
  async function putAway(c) {
    const has = c.sessions.length;
    if (await ask(`${has ? 'Archive' : 'Delete'} ${c.name}?`, has ? 'It disappears from your list. Its attendance is kept, and an admin can restore it.' : 'It has no sessions yet, so nothing else is lost.', [{ text: 'Cancel', kind: 'soft' }, { text: has ? 'Archive' : 'Delete', kind: 'warn', value: true, run: () => api('/classrooms/' + c.id, { method: 'DELETE' }).then(() => true) }])) { toast(has ? 'Classroom archived' : 'Classroom deleted'); location.hash = ''; }
  }

  /* Projector password: always in view here, and never on a screen the class is looking at */
  let pc = {};
  const pwcard = el('section.pwcard', { 'aria-label': 'Projector password' });
  // After "Yes, start here" this screen is on the projector, so the password stays covered
  // for 4 hours, the longest a session runs. Hide covers it until Show is pressed.
  const covered = () => { const c = NT.saved('nt-cover'); return c === 'hide' ? 'Hidden on this device.' : Number(c) > Date.now() ? 'Covered because you started a session on this screen.' : ''; };
  const cover = v => { NT.saved('nt-cover', v); paintPc(); };
  const toScreen = id => { if (NT.saved('nt-cover') !== 'hide') cover(String(Date.now() + 4 * 3600e3)); location.assign('/projector#' + id); };
  // Set as text, exactly as it was typed.
  const secret = n => { const hid = covered(); n.textContent = hid ? '••••••••' : pc.password; if (hid) n.setAttribute('aria-label', 'Hidden'); return n; };
  function paintPc() {
    if (pc.set === undefined) return;
    const why = covered(), n = pc.screens.length, key = JSON.stringify([pc, why]); if (key === pwcard.key) return; pwcard.key = key;
    $('#pwdot').hidden = !n; $('#pw').title = n ? `Signed in on ${many(n, 'PC')}` : '';
    $('#pwsay').replaceChildren(pc.password ? secret(el('span.secret')) : pc.set ? 'Enter it again to see it here' : 'Set one to start');
    const say = (head, text, btn) => pwcard.replaceChildren(el('span.ic', { svg: 'key' }), el('div.what', el('b', head), el('p.mut', text)), el('button.btn', { onclick: password }, btn));
    if (!pc.set) return say('Set a projector password', 'You type it on the classroom PC to take attendance there. It is shown here, so you never have to remember it.', 'Set password');
    if (!pc.password) return say('Enter your projector password again', "It can't be shown here yet. Enter it once more, or choose a new one.", 'Enter password');
    const at = n === 1 && pc.screens[0].class;
    pwcard.replaceChildren(el('span.ic', { svg: 'key' }), el('div.what', el('span.mut', 'Projector password'), secret(el('b.secret')),
      el('p.mut', why || (n ? [el('i.dot.on'), ` Signed in on ${many(n, 'PC')}${at ? `, showing ${at}` : ''}. `, el('button.link', { type: 'button', onclick: signOutPcs }, 'Sign out there')] : 'Type this on the classroom PC, under Projector login.'))),
      el('div.tools', el('button.link', { type: 'button', onclick: () => cover(why ? null : 'hide') }, why ? 'Show' : 'Hide'), el('button.btn.soft', { onclick: password }, 'Change')));
  }
  const code = async () => { pc = await api('/projector-password'); paintPc(); };
  const signOutPcs = async () => { try { await api('/projector-signout', { method: 'POST' }); toast('Signed out of every classroom PC'); await code(); } catch (x) { toast(x.message); } };
  $('#pw').onclick = e => {
    if (!pc.password) return password();
    const why = covered(), n = pc.screens.length;
    menu(e.currentTarget, [{ text: why ? 'Show password' : 'Hide on this device', svg: 'eye', run: () => cover(why ? null : 'hide') }, { text: 'Change password', svg: 'key', run: password }, n && { text: `Sign out of ${many(n, 'PC')}`, svg: 'out', run: signOutPcs }]);
  };
  addEventListener('storage', e => { if (e.key === 'nt-cover') paintPc(); });
  async function password() {
    const i = el('input.field', { type: covered() ? 'password' : 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 64, placeholder: 'At least 8 characters', 'aria-label': 'Projector password' });
    const r = await ask(pc.set ? 'Change projector password' : 'Set a projector password', el('div', el('p.mut', { style: 'margin:.6rem 0 1rem' }, "You type this on the classroom PC, and it stays visible on your dashboard. Don't use a password you have anywhere else, or one students could guess."), i,
      el('p.mut', { style: 'margin-top:.6rem' }, `Capital letters don't matter.${pc.set && pc.screens.length ? ' A new password signs out classroom PCs.' : ''}`), err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Save', run: () => api('/projector-password', { body: { password: i.value } }) }]);
    if (!r) return; toast(r.signed_out ? `Password saved, and ${many(r.signed_out, 'PC')} signed out` : 'Projector password saved');
    await code().catch(() => {}); if ($('.how')) route();
  }
  /* Side panel */
  const shutDrawer = () => { $('#side').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); };
  $('#burger').innerHTML = icon('menu'); $('#burger').onclick = () => $('#burger').setAttribute('aria-expanded', String($('#side').classList.toggle('open')));
  $('#home i').innerHTML = icon('home'); $('#new').innerHTML = icon('plus'); $('#new').onclick = () => create(); $('#pw-ic').innerHTML = icon('screen'); $('#acct .more').innerHTML = icon('dots');
  $('#acct').onclick = e => { const dark = document.documentElement.dataset.theme === 'dark'; menu(e.currentTarget, [{ text: dark ? 'Light theme' : 'Dark theme', svg: dark ? 'sun' : 'moon', run: () => NT.flip() }, { text: 'Sign out', svg: 'out', run: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.replace('/'); } }]); };
  window.onhashchange = route;
  const booted = NT.loading(main);
  api('/me').then(({ user }) => { booted(); if (user?.role !== 'professor') return location.replace('/'); me = user; $('#me').textContent = me.name; $('#mail').textContent = me.email; $('#ini').textContent = NT.initials(me.name); known = code().catch(() => {}); route(); setInterval(() => { if (!document.hidden) { code().catch(() => {}); side().catch(() => {}); } }, 20000); }, x => { booted(); main.replaceChildren(NT.nothing('x', "Can't connect", x.message, el('button.btn', { onclick: () => location.reload() }, 'Try again'))); });
})();
