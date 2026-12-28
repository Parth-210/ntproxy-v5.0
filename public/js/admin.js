(() => {
  const { api, el, icon, $, ask, toast, when, menu, nothing } = NT, main = $('#main');
  const err = () => el('p.err', { role: 'alert', style: 'margin-top:.9rem' }), chip = (t, k) => el('span.chip' + (k ? '.' + k : ''), t), BY = { s: 'Scan', p: 'Professor', a: 'Admin' };
  const PAGES = { overview: 'Overview', classrooms: 'Classrooms', lectures: 'Sessions', students: 'Students', professors: 'Professors', admins: 'Admins', resets: 'Passkey resets', changes: 'Admin changes', reports: 'Problems' };
  const ICON = { overview: 'home', classrooms: 'people', lectures: 'clock', students: 'cap', professors: 'me', admins: 'shield', resets: 'key', changes: 'edit', reports: 'flag' };
  // cols: [heading, row => cell, right-aligned?, row => sort value]
  const table = (rows, cols, find, open, empty, place) => { const t = NT.table({ rows, cols: cols.map(([h, v, r, s]) => ({ h, v, r, s })), find, open, empty, place }); return { q: rows.length ? t.search : '', body: t.body }; };
  const { pct } = NT;
  const meter = (a, b) => (b ? el('span.pct', el('span.meter', el('i', { style: `width:${100 * a / b}%` })), el('span', pct(a, b))) : el('span.mut', 'None yet'));
  const back = (to, text) => el('a.link.back', { href: to }, { svg: 'left' }, text);
  const page = (title, sub, tools, ...body) => { document.title = title + ' · NTProxy admin'; main.replaceChildren(...(page.back ? [page.back] : []), el('div.title', el('div', el('h1', title), el('p.mut', sub || '')), el('div.tools', tools || [])), ...body.flat()); page.back = null; };

  const views = {
    async overview() {
      const [o, l] = await Promise.all([api('/admin/overview'), api('/admin/lectures')]), m = Object.fromEntries(o.marks.map(x => [x.source, x.n])), all = (m.scan || 0) + (m.professor || 0) + (m.admin || 0);
      const cell = (n, t, to) => el('a', { href: '#' + to }, el('b.num', n), el('span.mut', t)), live = l.filter(s => !s.ended_at), done = l.filter(s => s.counted).slice(0, 6);
      page('Overview', when(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' }), null,
        o.resets ? el('div.livebar.ask', el('i', { svg: 'key' }), el('div', el('b', `${o.resets} passkey ${o.resets === 1 ? 'reset is' : 'resets are'} waiting`), el('p', 'These students cannot sign in until you decide.')), el('span.grow'), el('a.btn', { href: '#resets' }, 'Review')) : '',
        o.reports ? el('div.livebar.ask', el('i', { svg: 'flag' }), el('div', el('b', `${o.reports} ${o.reports === 1 ? 'problem' : 'problems'} reported`), el('p', 'Written by students and professors.')), el('span.grow'), el('a.btn', { href: '#reports' }, 'Read')) : '',
        ...live.map(s => el('div.livebar', el('i.dot.on'), el('div', el('b', s.class), el('p', `${s.professor}, ${s.present} of ${s.total} present`)), el('span.grow'), el('a.btn.soft', { href: '#lectures=' + s.id }, 'View'))),
        el('div.stats', cell(o.students, 'Students', 'students'), cell(o.professors, 'Professors', 'professors'), cell(o.classrooms, 'Classrooms', 'classrooms'), cell(o.lectures, 'Sessions', 'lectures')),
        el('div.stats', el('div', el('b.num', pct(o.students_ready, o.students) || '0%'), el('span.mut', `${o.students_ready} of ${o.students} students have set up a phone`), el('div.meter', el('i', { style: `width:${pct(o.students_ready, o.students) || 0}` }))), el('div', el('b.num', pct(m.scan || 0, all) || '0%'), el('span.mut', `of present marks came from scans. ${m.professor || 0} by professors, ${m.admin || 0} by admins`), el('div.meter', el('i', { style: `width:${pct(m.scan || 0, all) || 0}` })))),
        el('h2.sec', 'Latest sessions'), ...table(done, [['Class', s => s.class], ['Professor', s => s.professor], ['Started', s => when(s.started_at)], ['Attendance', s => meter(s.present, s.total), 1]], s => s.class, s => { location.hash = 'lectures=' + s.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'Sessions appear here once a professor takes attendance.')).body);
    },
    async classrooms(id) {
      if (id) {
        const c = await api('/classrooms/' + id), t = table(c.students, [['Roll number', s => s.roll, 0, s => s.roll], ['Name', s => s.name, 0, s => s.name], ['Present', s => (s.held ? `${s.present} of ${s.held}` : ''), 1, s => s.present], ['Attendance', s => meter(s.present, s.held), 1, s => (s.held ? s.present / s.held : null)]], s => s.roll + ' ' + s.name, null, nothing('people', 'No students yet', 'The professor has not added a class list.'), 'Search students'); page.back = back('#classrooms', 'Classrooms');
        return page(c.name, `${c.professor}, ${c.students.length} student${c.students.length === 1 ? '' : 's'}${c.archived ? ', archived' : ''}`, [c.archived && el('button.btn.soft', { onclick: e => { const free = NT.spin(e.currentTarget); api(`/classrooms/${id}/restore`, { method: 'POST' }).then(() => { toast('Classroom restored'); route(); }, x => { toast(x.message); free(); }); } }, 'Restore'), !c.archived && el('button.btn.soft', { onclick: async () => { if (await Enroll.open(c)) route(); } }, 'Add students'), !c.archived && c.students.length > 0 && el('button.btn.soft', { onclick: () => past(c) }, 'Add past session'), el('a.btn.soft', { href: `/api/classrooms/${id}/csv`, download: true }, 'Download')],
          el('h2.sec', 'Sessions'), c.sessions.length ? table(c.sessions, SES, s => when(s.started_at) + (s.name || ''), s => { location.hash = 'lectures=' + s.id; }).body : el('p.mut', { style: 'margin-top:1.5rem' }, 'No sessions yet.'), el('h2.sec', 'Students'), el('div.filters', t.q), t.body);
      }
      const l = await api('/admin/classrooms'), t = table(l, [['Classroom', c => c.name, 0, c => c.name], ['Professor', c => c.professor, 0, c => c.professor], ['Students', c => c.students, 1, c => c.students], ['Sessions', c => c.lectures, 1, c => c.lectures], ['Attendance', c => (c.percent == null ? el('span.mut', 'None yet') : meter(c.percent, 100)), 1, c => c.percent], ['', c => (c.archived_at ? chip('Archived') : '')]], c => c.name + ' ' + c.professor, c => { location.hash = 'classrooms=' + c.id; }, nothing('people', 'No classrooms yet', 'Professors create their own classrooms. They appear here.'), 'Search classroom or professor');
      page('Classrooms', `${l.length} in total`, null, el('div.filters', t.q), t.body);
    },
    async lectures(id) {
      if (id) return lecture(id);
      const l = await api('/admin/lectures'), t = table(l, [['Class', s => s.class, 0, s => s.class], ['Professor', s => s.professor, 0, s => s.professor], ['Started', s => when(s.started_at), 0, s => +new Date(s.started_at)], ['Present', s => `${s.present} of ${s.total}`, 1, s => s.present], ['Attendance', s => meter(s.present, s.total), 1, s => s.present / (s.total || 1)], ['', s => (s.ended_at ? tag(s) : chip('Running', 'ok'))]], s => `${s.class} ${s.professor} ${when(s.started_at)}`, s => { location.hash = 'lectures=' + s.id; }, nothing('clock', 'No sessions yet', 'Every attendance session from every professor appears here.'), 'Search class, professor or date');
      page('Sessions', l.length < 300 ? `${l.length} in total` : 'The latest 300', null, el('div.filters', t.q), t.body);
    },
    students: id => (id ? student(id) : people('students')), professors: () => people('professors'), admins: () => people('admins'),
    async resets() {
      const l = await api('/admin/resets');
      const decide = (r, approve) => ask(approve ? `Approve ${r.name}'s reset?` : `Reject ${r.name}'s request?`, approve ? 'Their old passkey stops working and they are signed out everywhere. They then sign in with their email and set up a new phone.' : 'Their current passkey keeps working.', [{ text: 'Cancel', kind: 'soft' }, { text: approve ? 'Approve' : 'Reject', kind: approve ? '' : 'warn', value: true, run: () => api('/admin/resets/' + r.id, { body: { approve } }).then(() => true) }]).then(x => x && route());
      const t = table(l, [['Student', r => r.name], ['Roll number', r => r.roll], ['Asked', r => when(r.created_at)], ['Times so far', r => r.asked, 1], ['', r => (r.status === 'pending' ? el('span', el('button.btn.small', { onclick: () => decide(r, true) }, 'Approve'), ' ', el('button.btn.soft.small', { onclick: () => decide(r, false) }, 'Reject')) : `${r.by_professor ? 'Reset by professor' : r.direct ? 'Reset by' : r.status === 'approved' ? 'Approved by' : 'Rejected by'} ${r.decided_by}, ${when(r.decided_at)}`)]], r => r.name + ' ' + r.roll, r => { location.hash = 'students=' + r.student; }, nothing('key', 'No resets', 'When a student loses their phone, their request appears here. Resets done directly are listed too.'), 'Search student');
      page('Passkey resets', `${l.filter(r => r.status === 'pending').length} waiting`, null, el('div.filters', t.q), t.body);
    },
    async changes() {
      const t = table(await api('/admin/changes'), [['When', c => when(c.at)], ['Admin', c => c.by], ['Student', c => c.roll || 'Whole session'], ['Class', c => `${c.class}, ${when(c.started_at)}`], ['Changed to', c => (c.roll ? chip(c.present ? 'Present' : 'Absent', c.present ? 'ok' : 'no') : chip(c.counts ? 'Restored' : 'Archived'))], ['Reason', c => c.reason]], c => `${c.by} ${c.roll || 'whole session'} ${c.class} ${c.reason}`, null, nothing('edit', 'No admin changes', 'If an admin changes attendance, who did it and why is kept here for good.'), 'Search admin, student or class');
      page('Admin changes', 'Every attendance change made by an admin. Professors see the ones in their own classes.', null, el('div.filters', t.q), t.body);
    }
  };
  /* What went wrong for people: what they wrote, and what the pages noted by themselves */
  const WHERE = { '/': 'Login', '/index': 'Login', '/student': 'Student app', '/s': 'Scan result', '/professor': 'Professor dashboard', '/projector': 'Projector', '/admin': 'Admin' };
  const where = p => { const [a, b] = p.split('#'); return (WHERE[a] || a) + (b ? ', ' + b.replace('=', ' ') : ''); };
  const device = ({ ua = '', size, app }) => { const f = re => re.exec(ua)?.[1]?.split(/[._]/)[0], b = [['Edge', /Edg(?:A|iOS)?\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+)/]].find(([, re]) => re.test(ua));
    return [/iPhone|iPad/.test(ua) ? `iPhone, iOS ${f(/OS ([\d_]+)/) || ''}` : /Android/.test(ua) ? `Android ${f(/Android ([\d.]+)/) || ''}` : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : 'Unknown device', b && `${b[0]} ${f(b[1])}`, size, app && 'installed app'].filter(Boolean).join(', '); };
  const person = r => r.name ? `${r.name}${r.roll ? ', ' + r.roll : r.role === 'professor' ? ', professor' : ''}` : r.contact || 'Not logged in';
  views.reports = async id => {
    const done = id === 'done', { typed, noted } = await api(`/admin/reports?done=${done ? 1 : 0}`), groups = new Map(); for (const r of noted) groups.set(r.text, [...(groups.get(r.text) || []), r]);
    const mark = (ids, b) => { const free = NT.spin(b); return api('/admin/reports', { body: { ids, done: !done } }).then(() => { toast(done ? 'Moved back' : 'Marked done'); route(); }, x => { toast(x.message); free(); }); };
    const btn = ids => el('button.btn.soft.small', { onclick: e => mark(ids, e.currentTarget) }, done ? 'Move back' : 'Done');
    const people = l => new Set(l.map(r => (r.role ? r.role + r.user_id : r.contact || r.details.ua))).size;
    page('Problems', done ? 'Marked done' : `${typed.length} reported, ${groups.size} noticed by itself`, [el('a.btn.soft', { href: done ? '#reports' : '#reports=done' }, done ? 'Back to open' : 'Show done')],
      el('h2.sec', 'Reported by people'), typed.length ? el('div.probs', typed.map(r => el('article.prob', el('div.top', el('div', el('b', person(r)), el('small', [r.email || '', when(r.at)].filter(Boolean).join(', '))), btn([r.id])), el('p.said', r.text), r.photos?.length ? el('div.pics', r.photos.map(n => el('a', { href: `/api/admin/reports/${r.id}/photo/${n}`, target: '_blank', rel: 'noopener', 'aria-label': 'Open photo' }, el('img', { src: `/api/admin/reports/${r.id}/photo/${n}`, alt: '', loading: 'lazy' })))) : '', el('small', `${where(r.page)}. ${device(r.details)}`), r.details.last?.length ? el('details', el('summary', 'What went wrong just before'), r.details.last.map(x => el('small', x))) : ''))) : el('p.mut', { style: 'margin-top:.8rem' }, done ? 'Nothing marked done yet.' : 'Nobody has reported a problem.'),
      el('h2.sec', 'Noticed by itself'), groups.size ? el('div.probs', [...groups].sort((a, b) => people(b[1]) - people(a[1])).map(([text, l]) => el('article.prob', el('div.top', el('div', el('b', text), el('small', `${people(l)} ${people(l) === 1 ? 'person' : 'people'}, ${l.length} ${l.length === 1 ? 'time' : 'times'}, last ${when(l[0].at)}`)), btn(l.map(r => r.id))), el('details', el('summary', 'Who and where'), l.slice(0, 50).map(r => el('small', `${person(r)}. ${when(r.at)}. ${where(r.page)}. ${device(r.details)}`)))))) : el('p.mut', { style: 'margin-top:.8rem' }, done ? 'Nothing marked done yet.' : 'Nothing has gone wrong by itself.'));
  };
  // A session that counts for nobody says so wherever it is listed.
  const tag = s => (s.counted || !s.ended_at ? '' : chip(s.archived ? 'Archived' : 'Not counted'));
  const SES = [['Session', s => [s.name || when(s.started_at), ' ', tag(s)]], ['Started', s => when(s.started_at)], ['Present', s => `${s.present} of ${s.total}`, 1], ['By hand', s => s.by_hand, 1]];

  /* A lecture marked on paper: its day and time, and the roll numbers of everyone who was there */
  async function past(c) {
    const names = new Map(c.students.map(s => [s.roll, s.name])), session = crypto.randomUUID(), today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
    const day = el('input.field', { type: 'date', max: today }), time = el('input.field', { type: 'time' }), who = el('textarea.field', { rows: 6, placeholder: 'UI24CS01, UI24CS02, ...', spellcheck: 'false', style: 'resize:vertical' }), why = el('input.field', { maxlength: 200, value: 'From the paper sheet' }), sum = el('p.mut', { style: 'margin-top:.6rem', 'aria-live': 'polite' }), bad = err();
    const read = () => [...new Set(who.value.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean))];
    const tell = () => {
      const l = read(), odd = l.filter(r => !names.has(r)), n = l.length - odd.length, also = day.value ? c.sessions.filter(s => new Date(+new Date(s.started_at) + 5.5 * 36e5).toISOString().slice(0, 10) === day.value).length : 0;
      sum.textContent = [l.length ? `${n} present, ${names.size - n} absent.` : 'Everyone you leave out is marked absent.', odd.length ? `Not in this class: ${odd.slice(0, 5).join(', ')}${odd.length > 5 ? ` and ${odd.length - 5} more` : ''}.` : '', also ? `This class already has ${also === 1 ? 'a session' : also + ' sessions'} on that day.` : ''].filter(Boolean).join(' ');
    };
    who.oninput = day.oninput = time.oninput = () => { tell(); bad.textContent = ''; }; tell(); const lab = (t, x) => el('label.lab', { style: 'margin-top:.9rem;flex:1' }, t, x);
    const r = await ask('Add past session', el('div', el('p.mut', { style: 'margin-top:.6rem' }, `For a lecture marked on paper. ${c.professor} will see it, your name and the reason.`), el('div', { style: 'display:flex;gap:.8rem' }, lab('Date', day), lab('Time', time)), lab('Roll numbers of everyone present', who), sum, lab('Reason', why), bad),
      [{ text: 'Cancel', kind: 'soft' }, { text: 'Save session', run: () => api(`/classrooms/${c.id}/past`, { body: { id: session, date: day.value, time: time.value, present: read(), reason: why.value } }) }]);
    if (r?.session) { toast('Session saved'); location.hash = 'lectures=' + r.session; }
  }
  async function lecture(id) {
    const s = await api('/sessions/' + id); let at = new Map(s.marks.map(([r, p, by]) => [r, { p, by }]));
    // Every change asks for a reason, which the professor sees.
    const because = (title, text, btn, run) => { const why = el('input.field', { maxlength: 200, placeholder: 'Reason', 'aria-label': 'Reason', style: 'margin-top:1rem' });
      return ask(title, el('div', el('p.mut', { style: 'margin-top:.6rem' }, `${text}${s.professor} will see this change, your name and the reason.`), why, err()), [{ text: 'Cancel', kind: 'soft' }, { text: btn, run: () => run(why.value) }]); };
    const change = async x => {
      const to = !at.get(x.roll)?.p, r = await because(`Mark ${x.name} ${to ? 'present' : 'absent'}?`, '', to ? 'Mark present' : 'Mark absent', reason => api(`/sessions/${id}/marks`, { body: { reason, marks: [{ id: crypto.randomUUID(), roll: x.roll, present: to }] } }));
      if (r) { toast(`${x.name} marked ${to ? 'present' : 'absent'}`); route(); }
    };
    const here = [...at.values()].filter(m => m.p).length, counts = !!s.ended_at && (s.counts ?? here > 0), d = s.decided;
    const turn = async () => { if (await because(counts ? 'Archive this session?' : 'Count this session?', counts ? 'It stops counting for every student. Nothing is deleted, and you can restore it. ' : 'It counts for every student. ', counts ? 'Archive' : d ? 'Restore' : 'Count it', reason => api(`/sessions/${id}/counts`, { body: { counts: !counts, reason } }))) { toast(counts ? 'Session archived' : 'This session counts for everyone'); route(); } };
    const note = !s.ended_at || counts ? '' : el('div.livebar.ask', el('i', { svg: 'box' }), el('div', el('b', d ? 'This session is archived' : 'Nobody was present'), el('p', d ? `It does not count for anyone. Archived by ${d.by}, ${when(d.at)}.${d.reason ? ' Reason: ' + d.reason : ''}` : 'So this session does not count for anyone.')), el('span.grow'), el('button.btn', { onclick: turn }, d ? 'Restore' : 'Count it anyway'));
    const t = table(s.students, [['Roll number', x => x.roll, 0, x => x.roll], ['Name', x => x.name, 0, x => x.name], ['Status', x => chip(at.get(x.roll)?.p ? 'Present' : 'Absent', at.get(x.roll)?.p ? 'ok' : 'no'), 0, x => (at.get(x.roll)?.p ? 0 : 1)], ['Marked by', x => BY[at.get(x.roll)?.by] || ''], ['', x => el('button.btn.soft.small', { onclick: () => change(x) }, at.get(x.roll)?.p ? 'Mark absent' : 'Mark present'), 1]], x => x.roll + ' ' + x.name, null, null, 'Search students');
    page.back = back('#lectures', 'Sessions'); page(s.class, `${s.professor}, ${when(s.started_at)}. ${here} of ${s.students.length} present.`, [counts && el('button.btn.soft', { onclick: turn }, 'Archive session'), el('a.btn.soft', { href: '#classrooms=' + s.classroom }, 'Classroom'), el('a.btn.soft', { href: `/api/sessions/${id}/csv`, download: true }, 'Download')], note, el('div.filters', t.q), t.body);
  }
  /* One student: every class and every session */
  async function student(id) {
    const s = await api('/admin/people/students/' + id), sum = k => s.classes.reduce((n, c) => n + c[k], 0), held = sum('held'), cell = (b, t) => el('div', el('b.num', b), el('span.mut', t));
    const reset = async () => { if (await ask(`Reset ${s.name}'s passkey?`, 'Their passkey stops working and they are signed out everywhere. They then sign in with their email and set up a phone again.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Reset passkey', kind: 'warn', value: true, run: () => api(`/admin/people/students/${id}/reset-passkey`, { method: 'POST' }).then(() => true) }])) { toast('Passkey reset. They can set up a phone now.'); route(); } };
    const classes = table(s.classes, [['Class', c => [c.name, ' ', c.archived && chip('Archived')], 0, c => c.name], ['Professor', c => c.professor, 0, c => c.professor], ['Present', c => (c.held ? `${c.present} of ${c.held}` : ''), 1, c => c.present], ['Attendance', c => meter(c.present, c.held), 1, c => (c.held ? c.present / c.held : null)]], c => c.name, c => { location.hash = 'classrooms=' + c.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'No professor has added them to a classroom yet.'));
    const all = table(s.sessions, [['Class', x => x.class, 0, x => x.class], ['Started', x => when(x.started_at), 0, x => +new Date(x.started_at)], ['Status', x => chip(x.present ? 'Present' : 'Absent', x.present ? 'ok' : 'no'), 0, x => (x.present ? 0 : 1)], ['Marked by', x => BY[x.source?.[0]] || '', 0, x => x.source || ''], ['Marked at', x => (x.marked_at ? when(x.marked_at) : '')]], x => `${x.class} ${when(x.started_at)}`, x => { location.hash = 'lectures=' + x.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'No sessions yet.'), 'Search class or date');
    page.back = back('#students', 'Students'); page(s.name, [s.roll, s.email, [s.program, s.branch, s.specialization].filter(Boolean).join(' '), s.admission_year && 'joined ' + s.admission_year].filter(Boolean).join(', '),
      [s.ready && el('button.btn.soft', { onclick: reset }, 'Reset passkey'), el('button.btn.soft', { onclick: () => flip('students', s) }, s.active ? 'Turn off' : 'Turn on'), el('button.btn', { onclick: () => form('students', s) }, 'Edit')],
      s.active ? '' : el('div.livebar.ask', el('i', { svg: 'x' }), el('div', el('b', 'This student is turned off'), el('p', 'They cannot sign in. Their attendance is kept.'))),
      el('div.stats', cell(pct(sum('present'), held) || 'None yet', held ? `Present in ${sum('present')} of ${held} sessions` : 'Attendance'), cell(s.classes.length, s.classes.length === 1 ? 'Class' : 'Classes'), cell(s.ready ? 'Set up' : 'Not yet', 'Phone')),
      el('h2.sec', 'Classes'), classes.body, el('h2.sec', 'Sessions'), el('div.filters', all.q), all.body);
  }
  const ONE = { students: 'student', professors: 'professor', admins: 'admin' };
  async function people(kind) {
    const l = await api('/admin/people/' + kind), st = kind === 'students';
    const t = table(l, [st && ['Roll number', p => p.roll, 0, p => p.roll], ['Name', p => p.name, 0, p => p.name], ['Email', p => p.email], st && ['Branch', p => [p.branch, p.specialization].filter(Boolean).join(' ')], st && ['Joined', p => p.admission_year, 0, p => p.admission_year], ['', p => (!p.active ? chip('Turned off', 'no') : st ? (p.ready ? chip('Phone set up', 'ok') : el('span.mut', 'No phone yet')) : '')]].filter(Boolean), p => `${p.roll || ''} ${p.name} ${p.email} ${p.branch || ''} ${p.admission_year || ''}`, p => (st ? (location.hash = 'students=' + p.id) : form(kind, p)), nothing(ICON[kind], 'Nobody here yet', 'Add the first one with the button above.'), st ? 'Search name, roll number or email' : 'Search name or email');
    page(PAGES[kind], `${l.filter(p => p.active).length} active`, [el('button.btn', { onclick: () => form(kind) }, 'Add ' + ONE[kind])], el('div.filters', t.q), t.body);
  }
  async function form(kind, p) {
    const st = kind === 'students', one = ONE[kind], F = [...(st ? [['roll', 'Roll number']] : []), ['name', 'Name'], ['email', 'Email'], ...(st ? [['admission_year', 'Admission year'], ['program', 'Degree'], ['branch', 'Branch'], ['specialization', 'Specialization']] : [])], I = Object.fromEntries(F.map(([k, n]) => [k, el('input.field', { 'aria-label': n, value: p?.[k] ?? '' })]));
    if (st && !p) I.roll.onchange = () => { if (!I.email.value && I.roll.value.trim()) I.email.value = I.roll.value.trim().toLowerCase() + '@iiitsurat.ac.in'; };
    const save = () => api(`/admin/people/${kind}${p ? '/' + p.id : ''}`, { method: p ? 'PUT' : 'POST', body: Object.fromEntries(F.map(([k]) => [k, I[k].value])) }).then(() => 'ok');
    // A student has a page of their own, with this button on it.
    const r = await ask(p ? 'Edit ' + one : 'Add ' + one, el('div', F.map(([k, n]) => el('label.lab', { style: 'margin-top:.9rem' }, n, I[k])), err()), [p && !st && { text: p.active ? 'Turn off' : 'Turn on', kind: p.active ? 'warn' : 'soft', value: 'flip' }, { text: 'Cancel', kind: 'soft' }, { text: 'Save', run: save }].filter(Boolean));
    if (r === 'ok') { toast('Saved'); route(); }
    if (r === 'flip') flip(kind, p);
  }
  async function flip(kind, p) {
    if (await ask(`${p.active ? 'Turn off' : 'Turn on'} ${p.name}?`, p.active ? 'They are signed out everywhere and can no longer sign in. Their attendance is kept.' : 'They can sign in again.', [{ text: 'Cancel', kind: 'soft' }, { text: p.active ? 'Turn off' : 'Turn on', kind: p.active ? 'warn' : '', value: true, run: () => api(`/admin/people/${kind}/${p.id}/active`, { body: { active: !p.active } }).then(() => true) }])) { toast(`${p.name} is turned ${p.active ? 'off' : 'on'}`); route(); }
  }
  let at = null;
  async function route() {
    const hash = location.hash, [k, id] = (hash.slice(1) || 'overview').split('='), v = views[k] ? k : 'overview', moved = at !== hash, ready = moved ? NT.loading(main) : () => {}, keep = scrollY; at = hash;
    $('#side').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
    $('#nav').replaceChildren(...Object.entries(PAGES).map(([h, n]) => el('a', { href: '#' + h, 'aria-current': h === v ? 'page' : null }, { svg: ICON[h] }, el('span', n))));
    try { await views[v](id); if (moved) { scrollTo(0, 0); main.classList.remove('fresh'); void main.offsetWidth; main.classList.add('fresh'); } else scrollTo(0, keep); }
    catch (x) { if (x.status === 401) return location.replace('/'); main.replaceChildren(nothing('x', x.status === 404 ? 'This page is gone' : 'This page did not load', x.message, el('button.btn', { onclick: () => { at = null; route(); } }, 'Try again'))); }
    finally { ready(); }
    if (location.hash !== hash) route(); // moved on while this was loading
  }
  $('#burger').innerHTML = icon('menu'); $('#burger').onclick = () => $('#burger').setAttribute('aria-expanded', String($('#side').classList.toggle('open'))); $('#acct .more').innerHTML = icon('dots');
  $('#acct').onclick = e => { const dark = document.documentElement.dataset.theme === 'dark'; menu(e.currentTarget, [{ text: dark ? 'Light theme' : 'Dark theme', svg: dark ? 'sun' : 'moon', run: () => NT.flip() }, { text: 'Sign out', svg: 'out', run: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.replace('/'); } }]); };
  window.onhashchange = route; const booted = NT.loading(main);
  api('/me').then(({ user }) => { booted(); if (user?.role !== 'admin') return location.replace('/'); $('#me').textContent = user.name; $('#ini').textContent = NT.initials(user.name); route(); }, x => { booted(); main.replaceChildren(nothing('x', "Can't connect", x.message, el('button.btn', { onclick: () => location.reload() }, 'Try again'))); });
})();
