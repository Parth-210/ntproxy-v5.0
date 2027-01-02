(() => {
  const { api, el, icon, $, ask, toast, when, menu, nothing } = NT, main = $('#main');
  const err = () => el('p.err', { role: 'alert', style: 'margin-top:.9rem' }), chip = (t, k) => el('span.chip' + (k ? '.' + k : ''), t), BY = { s: 'Scan', p: 'Professor', a: 'Admin' };
  const PAGES = { overview: 'Overview', logins: 'Logins', students: 'Students', professors: 'Professors', classrooms: 'Classrooms', lectures: 'Sessions', stats: 'Stats', history: 'History', reports: 'Problems', admins: 'Admins' };
  const ICON = { overview: 'home', logins: 'finger', classrooms: 'people', lectures: 'clock', students: 'cap', professors: 'me', admins: 'shield', stats: 'chart', history: 'edit', reports: 'flag' }, OLD = { resets: 'overview', changes: 'history' };
  // Gone once everyone has done it.
  const share = (n, of, what, to) => n < of && el('a', { href: '#' + to }, el('b.num', pct(n, of) || '0%'), el('span.mut', `${n} of ${of} ${what}`), el('div.meter', el('i', { style: `width:${pct(n, of) || 0}` })));
  // On a phone there are no headings, so the chip says what is set up.
  const KEY = () => [el('span.lg', chip('Set up', 'ok')), el('span.sm', chip('Passkey', 'ok'))];
  // On a phone these are in the bar at the bottom, and the others behind More.
  const BAR = ['overview', 'students', 'classrooms', 'lectures'];
  // cols: [heading, row => cell, right-aligned?, row => sort value]
  const table = (rows, cols, find, open, empty, place) => { const t = NT.table({ rows, cols: cols.map(([h, v, r, s, c]) => ({ h, v, r, s, c: List.kind(h, c) })), find, open, empty, place }); return { q: rows.length ? t.search : '', body: t.body }; };
  const { pct } = NT;
  const meter = (a, b) => (b ? el('span.pct', el('span.meter', el('i', { style: `width:${100 * a / b}%` })), el('span', pct(a, b))) : el('span.mut', 'None yet'));
  // Goes back to the list as it was left, with its filters and at the same place.
  let prev = ''; const back = (to, text) => { const page = to.slice(1); return el('a.link.back', { href: List.last[page] || to, onclick: e => { if (prev === page) { e.preventDefault(); history.back(); } } }, { svg: 'left' }, text); };
  const group = p => [p.program, p.branch, p.specialization].filter(Boolean).join(' '), many = List.many, day = d => when(d, { day: 'numeric', month: 'short', ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
  const page = (title, sub, tools, ...body) => { document.title = title + ' · NTProxy admin'; main.replaceChildren(...(page.back ? [page.back] : []), el('div.title', el('div', el('h1', title, page.pen ? el('button.icon.rename', { 'aria-label': page.pen[0], onclick: page.pen[1] }, { svg: 'edit' }) : ''), el('p.mut', sub || '')), el('div.tools', tools || [])), ...body.flat()); page.back = page.pen = null; };

  const PHONE = matchMedia('(max-width:860px)'), WAIT = 'These students cannot sign in on a new phone until you decide.', resets = l => table(l, [['Student', r => r.name], ['Roll number', r => r.roll], ['Asked', r => when(r.created_at)], ['Times so far', r => r.asked, 1], ['', r => el('span.two', el('button.btn.small', { onclick: () => decide(r, true) }, 'Approve'), el('button.btn.soft.small', { onclick: () => decide(r, false) }, 'Reject')), 1]], r => r.name, r => { location.hash = 'students=' + r.student; }).body;
  PHONE.onchange = () => { if (at === 'overview') route(); };

  let upTo = 100, since = null; // how many logins are shown, and up to when they were seen before
  const views = {
    async overview() {
      const o = await api('/admin/overview'), cell = (n, t, to) => el('a', { href: '#' + to }, el('b.num', n), el('span.mut', t));
      // On a phone the percentages come first, and each kind of request has a page of its own.
      const small = PHONE.matches, done = [...[[share(o.students_ready, o.students, 'students have set up a passkey', 'students?passkey=yes'), share(o.professors_in, o.professors, 'professors have logged in', 'professors?login=yes'), o.resets_done ? cell(o.resets_done, o.resets_done === 1 ? 'passkey reset, without testers' : 'passkey resets, without testers', 'students?resets=1&sort=-resets') : null].filter(Boolean)].filter(l => l.length).map(l => el('div.stats', l))], go = (svg, n, one, more, text, to) => (n ? el('div.livebar.ask', el('i', { svg }), el('div', el('b', `${n} ${n === 1 ? one : more}`), el('p', text)), el('span.grow'), el('a.btn', { href: '#requests=' + to }, 'Open')) : '');
      page('Overview', when(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' }), null, ...(small ? done : []),
        o.reports ? el('div.livebar.ask', el('i', { svg: 'flag' }), el('div', el('b', `${o.reports} ${o.reports === 1 ? 'problem' : 'problems'} reported`), el('p', 'Written by students and professors.')), el('span.grow'), el('a.btn', { href: '#reports' }, 'Read')) : '',
        ...(small ? [go('me', o.newcomers.length, 'new professor', 'new professors', 'Registered by themselves.', 'professors'), go('cap', o.asks.length, 'attendance request', 'attendance requests', 'Students asking to be marked present.', 'attendance'), go('key', o.waiting.length, 'passkey reset', 'passkey resets', 'Students with a new phone.', 'passkeys')] : [newcomers(o.newcomers), Asks(o.asks, { named: true, done: () => route() })]),
        ...o.live.map(s => el('div.livebar', el('i.dot.on'), el('div', el('b', s.class), el('p', `${s.professor}, ${s.present} of ${s.total} present`)), el('span.grow'), el('a.btn.soft', { href: '#lectures=' + s.id }, 'View'))),
        ...(!small && o.waiting.length ? [el('h2.sec', `Waiting for a passkey reset (${o.waiting.length})`), el('p.mut', WAIT), ...resets(o.waiting)] : []),
        el('div.stats', cell(o.students, 'Students', 'students'), cell(o.professors, 'Professors', 'professors'), cell(o.classrooms, 'Classrooms', 'classrooms?status=active'), cell(o.lectures, 'Sessions', 'lectures')),
        ...(small ? [] : done),
        el('h2.sec', 'Latest sessions'), ...table(o.latest, [['Class', s => s.class], ['Professor', s => s.professor], ['Started', s => when(s.started_at)], ['Attendance', s => meter(s.present, s.total), 1]], s => s.class, s => { location.hash = 'lectures=' + s.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'Sessions appear here once a professor takes attendance.')).body);
    },
    // One kind of request, opened from Overview on a phone.
    async requests(kind) {
      const o = await api('/admin/overview'), [title, l, body] = { attendance: ['Attendance requests', o.asks, () => [Asks(o.asks, { named: true, done: () => route() })]], passkeys: ['Passkey resets', o.waiting, () => resets(o.waiting)] }[kind] || ['New professors', o.newcomers, () => [newcomers(o.newcomers)]];
      page.back = back('#overview', 'Overview'); page(title, kind === 'passkeys' && l.length ? WAIT : '', null, ...(l.length ? body() : [nothing('check', 'All done', 'New requests appear here.')]));
    },
    async classrooms(id) {
      if (id) {
        const c = await api('/classrooms/' + id); page.back = back('#classrooms', 'Classrooms');
        const act = (what, done, path = '', method = 'POST') => async e => { const free = NT.spin(e.currentTarget); try { await api(`/classrooms/${id}${path}`, { method }); toast(done); route(); } catch (x) { toast(x.message); free(); } };
        const archive = async () => { if (await ask(`Archive ${c.name}?`, `It leaves ${c.professor}'s dashboard, and nobody can take attendance in it. Nothing is deleted, and you can restore it.`, [{ text: 'Cancel', kind: 'soft' }, { text: 'Archive', kind: 'warn', value: true, run: () => api('/classrooms/' + id, { method: 'DELETE' }).then(() => true) }])) { toast('Class archived'); route(); } };
        page.pen = ['Rename class', async () => { const name = el('input.field', { value: c.name, maxlength: 80, 'aria-label': 'Class name', style: 'margin-top:1rem' }), r = ask('Rename class', el('div', name, err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Save', value: true, run: () => api('/classrooms/' + id, { method: 'PATCH', body: { name: name.value } }).then(() => true) }]); name.select(); if (await r) { toast('Class renamed'); route(); } }];
        const drop = async s => { if (await ask(`Remove ${s.name} from this class?`, 'They are not in the next sessions. Attendance already taken is kept.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Remove', kind: 'warn', value: true, run: () => api(`/classrooms/${id}/students/${s.roll}`, { method: 'DELETE' }).then(() => true) }])) { toast(`${s.name} removed`); route(); } };
        const t = table(c.students, [['Roll number', s => s.roll, 0, s => s.roll], ['Name', s => s.name, 0, s => s.name], ['Present', s => (s.held ? `${s.present} of ${s.held}` : ''), 1, s => s.present], ['Attendance', s => meter(s.present, s.held), 1, s => (s.held ? s.present / s.held : null)], ['Passkey', s => (s.joined ? KEY() : el('span.mut.lg', 'Not yet')), 0, s => (s.joined ? 0 : 1)], ['', s => el('button.btn.soft.small', { onclick: () => drop(s), 'aria-label': `Remove ${s.name}` }, el('span.lg', 'Remove'), el('span.sm', { svg: 'x' })), 1]], s => s.roll + ' ' + s.name, s => { location.hash = 'students=' + s.roll; }, nothing('people', 'No students yet', c.by_scan ? 'Everyone who scans the first session joins.' : 'The professor has not added a class list.'), 'Search students');
        const all = table(c.sessions, SES, s => when(s.started_at) + ' ' + (s.name || ''), s => { location.hash = 'lectures=' + s.id; }, nothing('clock', 'No sessions yet', 'They appear here once the professor takes attendance.'), 'Search date');
        const box = el('div'), seg = el('div.seg', { role: 'group', 'aria-label': 'Show' }), show = v => { side.set(id, v); seg.replaceChildren(...[['students', `Students (${c.students.length})`], ['sessions', `Sessions (${c.sessions.length})`]].map(([k, n]) => el('button', { type: 'button', 'aria-pressed': String(k === v), onclick: () => show(k) }, n))); const x = v === 'students' ? t : all; box.replaceChildren(el('div.filters', x.q), ...x.body); }; show(side.get(id) || 'students');
        return page(c.name, [c.professor, c.batch, c.archived && 'archived'].filter(Boolean).join(', '), c.archived ? [el('a.btn.soft', { href: `/api/classrooms/${id}/csv`, download: true }, 'Download'), el('button.btn', { onclick: act('restore', 'Class restored', '/restore') }, 'Restore')]
          : [el('button.btn.soft.late', { onclick: archive }, 'Archive'), c.students.length > 0 && el('button.btn.soft', { onclick: () => past(c) }, 'Add past session'), el('a.btn.soft', { href: `/api/classrooms/${id}/csv`, download: true }, 'Download'), el('button.btn', { onclick: async () => { if (await Enroll.open(c)) route(); } }, 'Add students')],
          el('div', { style: 'margin-top:1.4rem' }, seg), box);
      }
      const l = await api('/admin/classrooms');
      const t = List.make({ page: 'classrooms', one: 'classroom', rows: l, find: c => c.name + ' ' + c.professor, place: 'Search classroom or professor', open: c => { location.hash = 'classrooms=' + c.id; },
        cols: [['Classroom', c => [c.name, c.archived_at && [' ', chip('Archived')]].flat(), 0, c => c.name], ['Professor', c => c.professor, 0, c => c.professor], ['Students', c => c.students, 1, c => c.students], ['Sessions', c => c.lectures, 1, c => c.lectures], ['Last session', c => (c.last ? day(c.last) : ''), 1, c => (c.last ? +new Date(c.last) : null)], ['Attendance', c => (c.percent == null ? el('span.mut', 'None yet') : meter(c.percent, 100)), 1, c => c.percent]],
        filters: [{ key: 'professor', any: 'All professors', of: c => c.professor_id, options: named(l, 'professor_id', 'professor') }, { key: 'status', any: 'Active and archived', of: c => (c.archived_at ? 'archived' : 'active'), options: [['active', 'Active'], ['archived', 'Archived']] }, { key: 'sessions', any: 'Any sessions', of: c => (c.last ? 'some' : 'none'), options: [['none', 'No sessions yet'], ['some', 'Has sessions']] }, { key: 'students', any: 'Any students', of: c => (c.students ? 'some' : 'none'), options: [['none', 'No students added'], ['some', 'Has students']] }, { key: 'attendance', any: 'Any attendance', of: c => band(c.percent, c.percent == null ? 0 : 100), options: BANDS }],
        sheet: [['Classroom', c => c.name], ['Professor', c => c.professor], ['Students', c => c.students], ['Sessions', c => c.lectures], ['Last session', c => (c.last ? when(c.last) : '')], ['Attendance %', c => c.percent], ['Archived', c => (c.archived_at ? 'Yes' : 'No')]], empty: nothing('people', 'No classrooms yet', 'Professors create their own classrooms. They appear here.') });
      page('Classrooms', t.count, [t.save], ...t.body);
    },
    async lectures(id) {
      if (id) return lecture(id);
      const l = await api('/admin/lectures'), rooms = named(l, 'classroom', 'class', 'professor');
      const t = List.make({ page: 'lectures', one: 'session', rows: l, find: s => `${s.class} ${s.name || ''} ${s.professor} ${when(s.started_at)}`, place: 'Search class or professor', open: s => { location.hash = 'lectures=' + s.id; },
        cols: [['Class', s => [s.class, s.name && el('span.mut', ', ' + s.name), ' ', s.ended_at ? tag(s) : chip('Running', 'ok')], 0, s => s.class], ['Professor', s => s.professor, 0, s => s.professor], ['Started', s => when(s.started_at), 0, s => +new Date(s.started_at), 'nw'], ['Present', s => `${s.present} of ${s.total}`, 1, s => s.present, 'nw'], ['Attendance', s => meter(s.present, s.total), 1, s => (s.total ? s.present / s.total : null)]],
        filters: [dates(s => s.started_at), { key: 'professor', any: 'All professors', of: s => s.professor_id, options: named(l, 'professor_id', 'professor') }, { key: 'class', any: 'All classes', of: s => s.classroom, options: rooms }, { key: 'status', any: 'Any status', of: s => (!s.ended_at ? 'running' : s.counted ? 'counted' : s.archived ? 'archived' : 'empty'), options: [['running', 'Running now'], ['counted', 'Counted'], ['empty', 'Nobody was present'], ['archived', 'Archived']] }, { key: 'attendance', any: 'Any attendance', of: s => (s.ended_at ? band(s.present, s.total) : ''), options: BANDS.slice(0, 3) }],
        sheet: [['Class', s => s.class], ['Session', s => s.name], ['Professor', s => s.professor], ['Started', s => when(s.started_at)], ['Present', s => s.present], ['Students', s => s.total], ['By hand', s => s.by_hand], ['Counts', s => (s.counted ? 'Yes' : 'No')]], empty: nothing('clock', 'No sessions yet', 'Every attendance session from every professor appears here.') });
      page('Sessions', t.count, [t.save], ...t.body);
    },
    students: id => (id ? student(id) : people('students')), professors: id => (id ? professor(id) : people('professors')), admins: () => people('admins'),
    async stats() {
      const d = await api('/admin/stats'); if (!d.sessions.length) return page('Stats', '', null, nothing('chart', 'No stats yet', 'They appear here after the first sessions: attendance by week, day and time, who is falling behind, and more.'));
      const box = el('div'), draw = () => { const { ask } = List.at(); box.replaceChildren(...Stats.draw(d, { ask, table, meter, put: (k, v) => { v ? ask.set(k, v) : ask.delete(k); const h = '#stats' + ([...ask].length ? '?' + ask : ''); List.last.stats = h; history.replaceState(history.state, '', h); draw(); box.querySelector(`[aria-label="${{ period: 'Period', batch: 'All batches', branch: 'All branches' }[k]}"]`).focus(); } })); }; draw();
      page('Stats', `Every session that counts, as of ${when(d.at, { hour: 'numeric', minute: '2-digit' })}`, null, box);
    },
    // Who logged in, like notifications. A dot marks whoever came since this page was last opened.
    async logins() {
      const old = main.querySelector('.feed'), { total, today, people } = await api('/admin/logins?n=' + upTo); if (!old) since = NT.saved('nt-logins') || people[0]?.at;
      const had = old && new Set([...old.querySelectorAll('a')].map(a => a.dataset.k)), now = Date.now(), dayOf = d => NT.day(d), T = dayOf(now), Y = dayOf(now - 864e5), days = new Map(); if (people[0]) NT.saved('nt-logins', people[0].at);
      const ago = d => { const m = Math.floor((now - new Date(d)) / 6e4); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : when(d, { hour: 'numeric', minute: '2-digit' }); };
      for (const p of people) { const d = dayOf(p.at); days.set(d, [...(days.get(d) || []), p]); }
      const row = p => { const k = p.role + p.id + p.at; return el('a' + (had && !had.has(k) ? '.in' : ''), { href: `#${p.role}s=${p.id}`, 'data-k': k }, el('i' + (p.role === 'professor' ? '.prof' : ''), { 'aria-hidden': 'true' }, NT.initials(p.name)), el('span', el('b', p.name), el('small', [p.role === 'professor' ? 'Professor' : p.roll, !p.ready && 'no passkey yet'].filter(Boolean).join(', '))), el('time', p.at > since && el('em', { role: 'img', 'aria-label': 'New' }), ago(p.at))); };
      page('Logins', total ? `${today} today` : '', null, total ? el('div.feed', [...days].flatMap(([d, l]) => [el('h2.sec', d === T ? 'Today' : d === Y ? 'Yesterday' : when(l[0].at, { weekday: 'long', day: 'numeric', month: 'long' })), el('div', l.map(row))])) : nothing('finger', 'Nobody yet', 'Students and professors appear here as they log in.'),
        total > people.length ? el('button.btn.soft.wide', { style: 'margin-top:1.2rem', onclick: e => { NT.spin(e.currentTarget); upTo += 100; route(); } }, 'Show more') : '');
    },
    async history() {
      const l = await api('/admin/history'), TYPE = [['attendance', 'Attendance'], ['sessions', 'Sessions'], ['passkeys', 'Passkey resets'], ['classes', 'Classes'], ['people', 'People']];
      const t = List.make({ page: 'history', one: 'change', rows: l, find: c => `${c.by} ${c.what} ${c.about} ${c.detail || ''}`, place: 'Search name, roll number or class', open: c => { if (c.link) location.hash = c.link; },
        cols: [['What', c => c.what, 0, c => c.what, 'nw'], ['About', c => c.about], ['Details', c => c.detail || ''], ['By', c => [c.by, c.professor ? el('span.mut', ', professor') : ''], 0, c => c.by], ['When', c => when(c.at), 0, c => +new Date(c.at), 'nw']],
        filters: [{ key: 'type', any: 'All changes', of: c => c.type, options: TYPE }, dates(c => c.at), { key: 'by', any: 'By anyone', of: c => c.by, options: v => v }],
        sheet: [['When', c => when(c.at)], ['By', c => c.by], ['What', c => c.what], ['About', c => c.about], ['Details', c => c.detail]], empty: nothing('edit', 'Nothing yet', 'Whatever an admin changes, and every passkey reset, is kept here for good.') });
      page('History', t.count, [t.save], ...t.body);
    }
  };
  /* What went wrong for people: what they wrote, and what the pages noted by themselves */
  const WHERE = { '/': 'Login', '/index': 'Login', '/student': 'Student app', '/s': 'Scan result', '/professor': 'Professor dashboard', '/projector': 'Projector', '/admin': 'Admin' };
  const where = p => { const [a, b] = p.split('#'); return (WHERE[a] || a) + (b ? ', ' + b.replace('=', ' ') : ''); };
  const device = ({ ua = '', size, app }) => { const f = re => re.exec(ua)?.[1]?.split(/[._]/)[0], b = [['Edge', /Edg(?:A|iOS)?\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+)/]].find(([, re]) => re.test(ua));
    return [/iPhone|iPad/.test(ua) ? `iPhone, iOS ${f(/OS ([\d_]+)/) || ''}` : /Android/.test(ua) ? `Android ${f(/Android ([\d.]+)/) || ''}` : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : 'Unknown device', b && `${b[0]} ${f(b[1])}`, size, app && 'installed app'].filter(Boolean).join(', '); };
  const person = r => r.name ? `${r.name}${r.roll ? ', ' + r.roll : r.role === 'professor' ? ', professor' : ''}` : r.contact || 'Not logged in';
  // What the phone told points at the reason, most telling first.
  const likely = k => k.inside === 'Inside another app' ? 'Opened inside another app, like WhatsApp or Instagram. It has to be opened in Chrome.' : k.works === 'No' ? 'This browser is too old for passkeys. Update Chrome, or the phone is older than Android 9.' : k.lock !== 'Found' ? 'No screen lock on the phone. Set a PIN or fingerprint first.' : /QR code|another phone/.test(k.what) ? 'The phone is not saving passkeys itself. Turn on Google Password Manager in phone settings.' : k.tries.some(t => /NotAllowedError/.test(t)) ? 'The prompt was closed or timed out. Check that Google is signed in and Google Password Manager is on.' : '';
  const facts = k => el('dl.pkfacts', [['Phone', k.model], ['System', k.os], ['Browser', k.browser], ['Screen lock', k.lock], ['Passkey support', k.works], ['Opened in', k.inside], ['Likely reason', likely(k)]].filter(x => x[1]).map(([a, b]) => el('div', el('dt', a), el('dd', b))));
  // Feedback: how many of each face so far, then whoever wrote something. Faces without words share one card.
  const FACE = [['good', 'Good'], ['okay', 'Okay'], ['bad', 'Bad']], face = k => el('i.face.f-' + k, { svg: k, role: 'img', 'aria-label': FACE.find(f => f[0] === k)[1] });
  const liking = (l, n, btn, done) => { const said = l.filter(r => r.text), only = l.filter(r => !r.text), line = r => [r.email || '', when(r.at)].filter(Boolean).join(', ');
    return [el('h2.sec', 'Feedback'), FACE.some(([k]) => n[k]) ? el('div.moods', FACE.map(([k, t]) => el('span', face(k), el('b', String(n[k] || 0)), t))) : '', l.length ? el('div.probs', said.map(r => el('article.prob', el('div.top', el('div.faced', face(r.details.feedback), el('div', el('b', person(r)), el('small', line(r)))), btn([r.id])), el('p.said', r.text))),
      only.length ? el('article.prob', el('div.top', el('div', el('b', `${only.length} without words`)), btn(only.map(r => r.id))), el('details', el('summary', 'Who'), only.map(r => el('small.faced', face(r.details.feedback), `${person(r)}, ${when(r.at)}`)))) : '') : el('p.mut', { style: 'margin-top:.8rem' }, done ? 'Nothing marked done yet.' : 'No new feedback.')]; };
  views.reports = async id => {
    const done = id === 'done', { typed, noted, feedback, faces } = await api(`/admin/reports?done=${done ? 1 : 0}`), groups = new Map(); for (const r of noted) groups.set(r.text, [...(groups.get(r.text) || []), r]);
    const mark = (ids, b) => { const free = NT.spin(b); return api('/admin/reports', { body: { ids, done: !done } }).then(() => { toast(done ? 'Moved back' : 'Marked done'); route(); }, x => { toast(x.message); free(); }); };
    const btn = ids => el('button.btn.soft.small', { onclick: e => mark(ids, e.currentTarget) }, done ? 'Move back' : 'Done');
    const people = l => new Set(l.map(r => (r.role ? r.role + r.user_id : r.contact || r.details.ua))).size;
    const shots = r => r.photos?.length ? el('div.pics', r.photos.map(n => el('a', { href: `/api/admin/reports/${r.id}/photo/${n}`, target: '_blank', rel: 'noopener', 'aria-label': 'Open photo' }, el('img', { src: `/api/admin/reports/${r.id}/photo/${n}`, alt: '', loading: 'lazy' })))) : '', keys = typed.filter(r => r.details.passkey), rest = typed.filter(r => !r.details.passkey);
    const stuck = r => { const k = r.details.passkey; return el('article.prob', el('div.top', el('div', el('b', person(r)), el('small', [r.email || '', when(r.at)].filter(Boolean).join(', '))), btn([r.id])), el('p.said', el('b', k.what), r.text !== k.what && r.text), shots(r), facts(k), k.tries.length ? el('details', el('summary', `${k.tries.length} failed ${k.tries.length === 1 ? 'try' : 'tries'}`), k.tries.map(x => el('small', x))) : '', r.keyed ? el('p.fixed', { svg: 'check' }, 'Has a passkey now') : ''); };
    page('Problems', done ? 'Marked done' : `${typed.length} reported, ${groups.size} noticed by itself`, [el('a.btn.soft', { href: done ? '#reports' : '#reports=done' }, done ? 'Back to open' : 'Show done')],
      keys.length ? [el('h2.sec', `Passkey not working, ${keys.length}`), el('div.probs', keys.map(stuck))] : '', el('h2.sec', 'Reported by people'), rest.length ? el('div.probs', rest.map(r => el('article.prob', el('div.top', el('div', el('b', person(r)), el('small', [r.email || '', when(r.at)].filter(Boolean).join(', '))), btn([r.id])), el('p.said', r.text), shots(r), el('small', `${where(r.page)}. ${device(r.details)}`), r.details.last?.length ? el('details', el('summary', 'What went wrong just before'), r.details.last.map(x => el('small', x))) : ''))) : el('p.mut', { style: 'margin-top:.8rem' }, done ? 'Nothing marked done yet.' : 'Nobody has reported a problem.'),
      liking(feedback, faces, btn, done), el('h2.sec', 'Noticed by itself'), groups.size ? el('div.probs', [...groups].sort((a, b) => people(b[1]) - people(a[1])).map(([text, l]) => el('article.prob', el('div.top', el('div', el('b', text), el('small', `${people(l)} ${people(l) === 1 ? 'person' : 'people'}, ${l.length} ${l.length === 1 ? 'time' : 'times'}, last ${when(l[0].at)}`)), btn(l.map(r => r.id))), el('details', el('summary', 'Who and where'), l.slice(0, 50).map(r => el('small', `${person(r)}. ${when(r.at)}. ${where(r.page)}. ${device(r.details)}`)))))) : el('p.mut', { style: 'margin-top:.8rem' }, done ? 'Nothing marked done yet.' : 'Nothing has gone wrong by itself.'));
  };
  // Which side of a class page was open: its students or its sessions.
  const side = new Map();
  const dates = at => { const now = Date.now(), T = NT.day(now), Y = NT.day(now - 864e5); return { key: 'date', any: 'Any date', day: true, of: r => { const t = +new Date(at(r)), d = NT.day(t); return [d, d === T && 'today', d === Y && 'yesterday', now - t < 7 * 864e5 && 'week', now - t < 30 * 864e5 && 'month']; }, options: [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'Last 7 days'], ['month', 'Last 30 days']] }; };
  const decide = (r, approve) => ask(approve ? `Approve ${r.name}'s reset?` : `Reject ${r.name}'s request?`, approve ? 'Their old passkey stops working and they are signed out everywhere. They then sign in with their email and set up a new phone.' : 'Their current passkey keeps working.', [{ text: 'Cancel', kind: 'soft' }, { text: approve ? 'Approve' : 'Reject', kind: approve ? '' : 'warn', value: true, run: () => api('/admin/resets/' + r.id, { body: { approve } }).then(() => true) }]).then(x => { if (x) { toast(approve ? 'Approved. They can set up a new phone now.' : 'Request rejected'); route(); } });
  // Below 60% also counts as below 75%.
  const BANDS = [['75', 'Below 75%'], ['60', 'Below 60%'], ['ok', '75% or more'], ['none', 'No sessions yet']], band = (a, b) => (!b ? 'none' : 100 * a < 60 * b ? ['75', '60'] : 100 * a < 75 * b ? '75' : 'ok');
  // The name to show for each id. Two with the same name also say whose they are.
  const named = (rows, id, name, more) => { const m = new Map(), n = new Map(); for (const r of rows) if (!m.has(r[id])) { m.set(r[id], r); n.set(r[name], (n.get(r[name]) || 0) + 1); } return x => { const r = m.get(x); return !r ? x : r[name] + (more && n.get(r[name]) > 1 ? ', ' + r[more] : ''); }; };
  // A session that counts for nobody says so wherever it is listed. While requests wait in it, that isn't known yet.
  const tag = s => (s.asks ? chip(`${s.asks} ${s.asks === 1 ? 'request' : 'requests'}`) : s.counted || !s.ended_at ? '' : chip(s.archived ? 'Archived' : 'Not counted'));
  const SES = [['Session', s => [when(s.started_at), s.name && el('span.mut', ', ' + s.name), ' ', s.ended_at ? tag(s) : chip('Running', 'ok')], 0, s => +new Date(s.started_at)], ['Present', s => `${s.present} of ${s.total}`, 1, s => s.present], ['By hand', s => s.by_hand, 1, s => s.by_hand], ['Attendance', s => meter(s.present, s.total), 1, s => (s.total ? s.present / s.total : null)]];

  /* A lecture marked on paper: its day and time, and the roll numbers of everyone who was there */
  async function past(c) {
    const names = new Map(c.students.map(s => [s.roll, s.name])), session = crypto.randomUUID(), today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
    const day = el('input.field', { type: 'date', max: today }), time = el('input.field', { type: 'time' }), who = el('textarea.field', { rows: 6, placeholder: 'UI24CS01, UI24CS02, ...', spellcheck: 'false', style: 'resize:vertical' }), sum = el('p.mut', { style: 'margin-top:.6rem', 'aria-live': 'polite' }), bad = err();
    const read = () => [...new Set(who.value.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean))];
    const tell = () => {
      const l = read(), odd = l.filter(r => !names.has(r)), n = l.length - odd.length, also = day.value ? c.sessions.filter(s => new Date(+new Date(s.started_at) + 5.5 * 36e5).toISOString().slice(0, 10) === day.value).length : 0;
      sum.textContent = [l.length ? `${n} present, ${names.size - n} absent.` : 'Everyone you leave out is marked absent.', odd.length ? `Not in this class: ${odd.slice(0, 5).join(', ')}${odd.length > 5 ? ` and ${odd.length - 5} more` : ''}.` : '', also ? `This class already has ${also === 1 ? 'a session' : also + ' sessions'} on that day.` : ''].filter(Boolean).join(' ');
    };
    who.oninput = day.oninput = time.oninput = () => { tell(); bad.textContent = ''; }; tell(); const lab = (t, x) => el('label.lab', { style: 'margin-top:.9rem;flex:1 1 9.5rem;min-width:0' }, t, x);
    const r = await ask('Add past session', el('div', el('p.mut', { style: 'margin-top:.6rem' }, 'For a lecture marked on paper.'), el('div', { style: 'display:flex;flex-wrap:wrap;gap:0 .8rem' }, lab('Date', day), lab('Time', time)), lab('Roll numbers of everyone present', who), sum, bad),
      [{ text: 'Cancel', kind: 'soft' }, { text: 'Save session', run: () => api(`/classrooms/${c.id}/past`, { body: { id: session, date: day.value, time: time.value, present: read() } }) }]);
    if (r?.session) { toast('Session saved'); location.hash = 'lectures=' + r.session; }
  }
  async function lecture(id) {
    const [s, asks] = await Promise.all([api('/sessions/' + id), api('/requests?session=' + id).catch(() => [])]); let at = new Map(s.marks.map(([r, p, by]) => [r, { p, by }]));
    // One tap marks a student, and the same button takes it back. Only that row changes, so the list stays where it is.
    const sum = () => `${s.professor}, ${when(s.started_at)}. ${[...at.values()].filter(m => m.p).length} of ${s.students.length} present.`;
    const change = async (x, b) => {
      const to = !at.get(x.roll)?.p, row = b.closest('tr'), free = NT.spin(b);
      try { const r = await api(`/sessions/${id}/marks`, { body: { marks: [{ id: crypto.randomUUID(), roll: x.roll, present: to }] } }); at = new Map(r.marks.map(([r, p, by]) => [r, { p, by }])); } catch (e) { free(); return toast(e.message); }
      free(); b.textContent = to ? 'Mark absent' : 'Mark present'; row.querySelector('.c-status').replaceChildren(chip(to ? 'Present' : 'Absent', to ? 'ok' : 'no')); row.querySelector('.c-marked-by').textContent = BY.a; const p = main.querySelector('.title p.mut'); if (p) p.textContent = sum(); toast(`${x.name} marked ${to ? 'present' : 'absent'}`);
    };
    const here = [...at.values()].filter(m => m.p).length, counts = !!s.ended_at && (s.counts ?? here > 0), d = s.decided;
    const turn = async e => {
      // Whoever joined in a session that was never this class's leaves with it, as on the professor's page.
      const b = e.currentTarget, n = s.joined, box = el('input', { type: 'checkbox' }), put = () => api(`/sessions/${id}/counts`, { body: { counts: !counts, out: n > 0 && box.checked } }), text = 'It stops counting for every student. Nothing is deleted, and you can restore it.', them = n => `${n} ${n === 1 ? 'student' : 'students'}`; let r; box.checked = !!(s.joins && s.alone || s.by_scan && !s.joins && !s.marks.some(([r, p]) => p && !s.fresh.includes(r)));
      if (counts) { r = await ask('Archive this session?', n ? el('div', el('p.mut', { style: 'margin-top:.6rem' }, text), el('label.check', box, el('span', n === 1 ? 'Also remove the student who joined in it' : `Also remove the ${n} students who joined in it`))) : text, [{ text: 'Cancel', kind: 'soft' }, { text: 'Archive', run: put }]); if (!r) return; }
      else { const free = NT.spin(b); try { r = await put(); } catch (x) { free(); return toast(x.message); } }
      toast(counts ? 'Session archived' + (r.out ? `, ${them(r.out)} removed` : '') : 'This session counts for everyone' + (r.back ? `, and ${them(r.back)} ${r.back === 1 ? 'is' : 'are'} back` : '')); route();
    };
    const note = !s.ended_at || counts || (asks.length && !d) ? '' : el('div.livebar.ask', el('i', { svg: 'box' }), el('div', el('b', d ? 'This session is archived' : 'Nobody was present'), el('p', d ? `It does not count for anyone${s.took_out ? `, and the ${s.took_out === 1 ? 'student' : s.took_out + ' students'} who joined in it ${s.took_out === 1 ? 'is' : 'are'} out of the class` : ''}. Archived ${when(d.at)}.` : 'So this session does not count for anyone.')), el('span.grow'), el('button.btn', { onclick: turn }, d ? 'Restore' : 'Count it anyway'));
    const t = table(s.students, [['Roll number', x => x.roll, 0, x => x.roll], ['Name', x => x.name, 0, x => x.name], ['Status', x => chip(at.get(x.roll)?.p ? 'Present' : 'Absent', at.get(x.roll)?.p ? 'ok' : 'no'), 0, x => (at.get(x.roll)?.p ? 0 : 1)], ['Marked by', x => BY[at.get(x.roll)?.by] || ''], ['', x => el('button.btn.soft.small.lg-btn', { onclick: e => change(x, e.currentTarget) }, at.get(x.roll)?.p ? 'Mark absent' : 'Mark present'), 1]], x => x.roll + ' ' + x.name, null, null, 'Search students');
    page.back = back('#lectures', 'Sessions'); page(s.class, sum(), [counts && el('button.btn.soft.late', { onclick: turn }, 'Archive session'), el('a.btn.soft', { href: '#classrooms=' + s.classroom }, 'Classroom'), el('a.btn.soft', { href: `/api/sessions/${id}/csv`, download: true }, 'Download')], Asks(asks, { done: () => route() }), note, el('div.filters', t.q), t.body);
  }
  /* One student: every class and every session */
  async function student(id) {
    const s = await api('/admin/people/students/' + id), sum = k => s.classes.reduce((n, c) => n + c[k], 0), held = sum('held'), cell = (b, t) => el('div', el('b.num', b), el('span.mut', t));
    const reset = async () => { if (await ask(`Reset ${s.name}'s passkey?`, 'Their passkey stops working and they are signed out everywhere. They then sign in with their email and set up a phone again.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Reset passkey', kind: 'warn', value: true, run: () => api(`/admin/people/students/${s.id}/reset-passkey`, { method: 'POST' }).then(() => true) }])) { toast('Passkey reset. They can set up a phone now.'); route(); } };
    const test = async () => { await api('/admin/students/bulk', { body: { ids: [s.id], act: s.tester ? 'untester' : 'tester' } }); toast(s.tester ? 'Their passkey resets count again' : 'Marked as a tester. Their passkey resets are not counted.'); route(); };
    const classes = table(s.classes, [['Class', c => [c.name, ' ', c.archived && chip('Archived')], 0, c => c.name], ['Professor', c => c.professor, 0, c => c.professor], ['Present', c => (c.held ? `${c.present} of ${c.held}` : c.waiting ? `${c.waiting} waiting` : ''), 1, c => c.present], ['Attendance', c => meter(c.present, c.held), 1, c => (c.held ? c.present / c.held : null)]], c => c.name, c => { location.hash = 'classrooms=' + c.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'No professor has added them to a classroom yet.'));
    const all = table(s.sessions, [['Class', x => x.class, 0, x => x.class], ['Started', x => when(x.started_at), 0, x => +new Date(x.started_at)], ['Status', x => (x.asked_at ? chip('Waiting') : chip(x.present ? 'Present' : 'Absent', x.present ? 'ok' : 'no')), 0, x => (x.present ? 0 : x.asked_at ? 1 : 2)], ['Marked by', x => BY[x.source?.[0]] || '', 0, x => x.source || ''], ['Marked at', x => (x.marked_at ? when(x.marked_at) : '')]], x => `${x.class} ${when(x.started_at)}`, x => { location.hash = 'lectures=' + x.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'No sessions yet.'), 'Search class or date');
    page.back = back('#students', 'Students'); page(s.name, [s.roll, s.email, [s.program, s.branch, s.specialization].filter(Boolean).join(' '), s.admission_year && 'joined ' + s.admission_year].filter(Boolean).join(', '),
      [s.ready && el('button.btn.soft', { onclick: reset }, 'Reset passkey'), el('button.btn.soft.late', { onclick: () => flip('students', s) }, s.active ? 'Turn off' : 'Turn on'), el('button.btn', { onclick: () => form('students', s) }, 'Edit')],
      s.active ? '' : el('div.livebar.ask', el('i', { svg: 'x' }), el('div', el('b', 'This student is turned off'), el('p', 'They cannot sign in. Their attendance is kept.'))),
      el('div.stats', cell(pct(sum('present'), held) || 'None yet', held ? `Present in ${sum('present')} of ${held} sessions` : 'Attendance'), cell(s.classes.length, s.classes.length === 1 ? 'Class' : 'Classes'), cell(s.ready ? 'Set up' : 'Not yet', s.ready ? `Passkey, ${day(s.passkey_at)}${s.passkey_used ? `. Last used ${day(s.passkey_used)}` : ''}` : 'Passkey'), cell(s.tester ? 'Tester' : s.resets, s.tester ? 'Passkey resets are not counted' : s.resets === 1 ? 'Passkey reset' : 'Passkey resets')),
      el('button.link', { type: 'button', style: 'margin-top:.8rem', onclick: test }, s.tester ? 'Not a tester' : 'Mark as a tester'),
      el('h2.sec', 'Classes'), classes.body, el('h2.sec', 'Sessions'), el('div.filters', all.q), all.body);
  }
  /* Professors who registered by themselves. Each is confirmed or rejected, here or on their own page. */
  const GONE = 'They are signed out, and their classes disappear from every student. You can let them back in later.';
  const confirmed = async (p, b) => { const free = NT.spin(b); try { await api(`/admin/people/professors/${p.id}/confirm`, { method: 'POST' }); toast(`${p.name} is confirmed`); route(); } catch (x) { toast(x.message); free(); } };
  const rejected = async l => { const r = await ask(l.length === 1 ? `Reject ${l[0].name}?` : `Reject all ${l.length}?`, el('div', el('p.mut', { style: 'margin-top:.6rem' }, GONE), l.length > 1 ? el('ul.names', l.map(p => el('li', el('b', p.name), ' ', p.email))) : '', err()), [{ text: 'Cancel', kind: 'soft' }, { text: l.length === 1 ? 'Reject' : 'Reject all', kind: 'warn', run: () => api('/admin/professors/reject', { body: { ids: l.map(p => p.id) } }) }]); if (r) { toast(l.length === 1 ? `${l[0].name} is rejected` : `${many(r.done, 'professor')} rejected`); route(); } };
  // For good, so it says first how much goes with them.
  const erased = async (x, b) => {
    const free = NT.spin(b); let p; try { p = await api('/admin/people/professors/' + x.id); } catch (e) { return toast(e.message); } finally { free(); }
    const made = [p.classes.length && many(p.classes.length, 'class'), p.held && many(p.held, 'session')].filter(Boolean).join(', ');
    const r = await ask(`Delete ${p.name}?`, el('div', el('p.mut', { style: 'margin-top:.6rem' }, `${made ? `Their account, ${made}${p.held ? ' and all the attendance' : ''}` : 'Their account'} will be gone, as if they were never here. This can't be undone.`), err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Delete for good', kind: 'warn', run: () => api('/admin/people/professors/' + p.id, { method: 'DELETE' }) }]);
    if (r) { toast(`${p.name} is deleted`); if (location.hash.startsWith('#professors=')) location.hash = 'professors'; else route(); }
  };
  function newcomers(l) {
    if (!l.length) return '';
    const row = p => el('div.askrow', el('div', el('a', { href: '#professors=' + p.id }, el('b', p.name)), el('span', `${p.email}, ${when(p.created_at)}`), el('span.why', p.college ? el('em.yes', { svg: 'check' }, 'College email') : el('em', 'Not a college email'), el('em', p.classes.length ? `${p.classes.slice(0, 2).join(', ')}${p.classes.length > 2 ? ` and ${p.classes.length - 2} more` : ''}: ${many(p.students, 'student')}` : 'No class yet'), p.live ? el('em', 'Taking attendance now') : '')),
      el('span.two', el('button.btn.small', { type: 'button', 'aria-label': `Confirm ${p.name}`, onclick: e => confirmed(p, e.currentTarget) }, 'Confirm'), el('button.btn.soft.small', { type: 'button', 'aria-label': `Reject ${p.name}`, onclick: () => rejected([p]) }, 'Reject'), !p.college && el('button.btn.soft.small', { type: 'button', 'aria-label': `Delete ${p.name}`, onclick: e => erased(p, e.currentTarget) }, 'Delete')));
    const rows = l.map(row), more = l.length > 5 && el('button.btn.soft.small', { type: 'button', onclick: () => { more.remove(); box.append(...rows.slice(5)); } }, `Show ${l.length - 5} more`);
    const box = el('section.asks', el('header', el('i', { svg: 'me' }), el('div', el('b', `${l.length} new ${l.length === 1 ? 'professor' : 'professors'}`), el('p', 'They registered by themselves. Confirm only those you know.')), el('span.grow'), l.length > 2 ? el('button.btn.soft.small', { type: 'button', onclick: () => rejected(l) }, 'Reject all') : ''), rows.slice(0, 5), more || '');
    return box;
  }
  // Who can still register. Those on the list always log in, whatever is chosen here.
  function registering(now) {
    const seg = el('div.seg', { role: 'group', 'aria-label': 'Who can register as a professor' }), draw = () => seg.replaceChildren(...[['any', 'Any email'], ['college', 'College email'], ['none', 'Nobody']].map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(v === now), onclick: async () => {
      if (v === now) return; const was = now; now = v; draw(); try { await api('/admin/registering', { method: 'PUT', body: { who: v } }); toast(v === 'none' ? 'Nobody new can register' : `${t === 'Any email' ? t : 'Only a ' + t.toLowerCase()} can register`); } catch (x) { now = was; draw(); toast(x.message); }
    } }, t))); draw();
    return el('div.registering', el('div', el('b', 'Who can register as a professor'), el('span', 'Professors on this list can always log in.')), seg);
  }
  /* One professor: their classes and latest sessions */
  async function professor(id) {
    const p = await api('/admin/people/professors/' + id), cell = (b, t) => el('div', el('b.num', b), el('span.mut', t)), on = p.classes.filter(c => !c.archived_at), rated = on.filter(c => c.percent != null);
    page.back = back('#professors', 'Professors'); page(p.name, p.email, [el('button.btn.soft', { onclick: () => List.copy(p.email, 'Email copied') }, 'Copy email'), p.self_added ? '' : el('button.btn.soft.late', { onclick: () => flip('professors', p) }, p.active ? 'Turn off' : 'Turn on'), p.college === false && el('button.btn.soft', { onclick: e => erased(p, e.currentTarget) }, 'Delete'), el('button.btn', { onclick: () => form('professors', p) }, 'Edit')],
      p.active ? '' : p.self_added ? el('div.livebar.ask', el('i', { svg: 'x' }), el('div', el('b', 'You rejected this professor'), el('p', 'They cannot log in, and students no longer see their classes.')), el('span.grow'), el('button.btn', { onclick: () => flip('professors', p) }, 'Let back in')) : el('div.livebar.ask', el('i', { svg: 'x' }), el('div', el('b', 'This professor is turned off'), el('p', 'They cannot sign in. Their classes and attendance are kept.'))),
      p.active && p.self_added ? el('div.livebar.ask', el('i', { svg: 'me' }), el('div', el('b', 'They registered by themself'), el('p', 'Until you confirm, they cannot see the student list or reset a passkey. Not a professor here? Reject them.')), el('span.grow'), el('button.btn.soft', { onclick: () => rejected([p]) }, 'Reject'), el('button.btn', { onclick: e => confirmed(p, e.currentTarget) }, 'Confirm')) : '',
      el('div.stats', cell(on.length, on.length === 1 ? 'Class' : 'Classes'), cell(p.held, p.held === 1 ? 'Session' : 'Sessions'), cell(rated.length ? Math.round(rated.reduce((n, c) => n + c.percent, 0) / rated.length) + '%' : 'None yet', 'Average of their classes'), cell(p.seen_at ? day(p.seen_at) : 'Never', 'Last login'), cell(p.password ? 'Set' : 'Not yet', 'Projector password')),
      el('h2.sec', 'Classes'), ...table(p.classes, [['Class', c => [c.name, ' ', c.archived_at && chip('Archived')], 0, c => c.name], ['Students', c => c.students, 1, c => c.students], ['Sessions', c => c.lectures, 1, c => c.lectures], ['Last session', c => (c.last ? day(c.last) : ''), 1, c => (c.last ? +new Date(c.last) : null)], ['Attendance', c => (c.percent == null ? el('span.mut', 'None yet') : meter(c.percent, 100)), 1, c => c.percent]], c => c.name, c => { location.hash = 'classrooms=' + c.id; }, el('p.mut', { style: 'margin-top:.8rem' }, 'They have not made a class yet.')).body,
      ...(p.sessions.length ? [el('div.secrow', el('h2.sec', 'Latest sessions'), el('a.link', { href: '#lectures?professor=' + p.id }, 'See all')), ...table(p.sessions, [['Class', s => [s.class, s.name && el('span.mut', ', ' + s.name), ' ', s.ended_at ? tag(s) : chip('Running', 'ok')]], ['Started', s => when(s.started_at)], ['Attendance', s => meter(s.present, s.total), 1]], s => s.class, s => { location.hash = 'lectures=' + s.id; }).body] : []));
  }
  const ONE = { students: 'student', professors: 'professor', admins: 'admin' };
  const off = p => (p.active ? '' : [' ', chip(p.self_added ? 'Rejected' : 'Turned off', 'no')]), ACTIVE = { key: 'account', any: 'Any account', of: p => (p.active ? 'on' : 'off'), options: [['on', 'Turned on'], ['off', 'Turned off']] };
  async function people(kind) {
    const [l, reg] = await Promise.all([api('/admin/people/' + kind), kind === 'professors' ? api('/admin/registering') : null]), adder = el('button.btn', { onclick: e => (kind === 'students' ? menu(e.currentTarget, [{ text: 'One student', svg: 'me', run: addOne }, { text: 'Many, from a file', svg: 'people', run: addMany }]) : form(kind)) }, kind === 'students' ? 'Add students' : 'Add ' + ONE[kind]);
    const copy = (what, k) => { const x = t.shown().map(p => p[k]); if (!x.length) return toast('There is nothing to copy.'); List.copy(x.join(k === 'email' ? ', ' : '\n'), `${many(x.length, what)} copied`); };
    const mails = el('button.btn.soft', { onclick: e => (kind === 'students' ? menu(e.currentTarget, [{ text: 'Copy emails', run: () => copy('email', 'email') }, { text: 'Copy roll numbers', run: () => copy('roll number', 'roll') }]) : copy('email', 'email')) }, kind === 'students' ? 'Copy' : 'Copy emails');
    const KINDS = {
      students: { find: p => `${p.roll} ${p.name} ${p.email} ${group(p)} ${p.admission_year || ''}`, place: 'Search, or paste roll numbers', rolls: true, open: p => { location.hash = 'students=' + p.id; },
        cols: [['Roll number', p => p.roll, 0, p => p.roll, 'nw'], ['Name', p => [p.name, off(p)].flat(), 0, p => p.name], ['Branch', p => group(p), 0, p => group(p)], ['Batch', p => p.admission_year, 0, p => p.admission_year], ['Classes', p => p.classes, 1, p => p.classes], ['Attendance', p => meter(p.present, p.held), 1, p => (p.held ? p.present / p.held : null)], ['Passkey', p => (p.ready ? KEY() : el('span.mut.lg', 'Not yet')), 0, p => (p.ready ? +new Date(p.passkey_at) : null), 'nw'], ['Resets', p => (p.tester ? el('span.mut', 'Tester') : p.resets || ''), 1, p => (p.tester ? null : p.resets)]],
        filters: [{ key: 'passkey', any: 'Any passkey', of: p => (p.ready ? 'yes' : 'no'), options: [['yes', 'Passkey set up'], ['no', 'No passkey']] }, { key: 'resets', any: 'Any resets', of: p => (p.tester ? 'tester' : p.resets > 1 ? ['1', '2'] : p.resets ? '1' : '0'), options: [['1', 'Passkey reset'], ['2', 'Reset more than once'], ['0', 'Never reset'], ['tester', 'Testers']] }, { key: 'batch', any: 'All batches', of: p => p.admission_year || 'none', options: v => (v === 'none' ? 'No batch' : v + ' batch') }, { key: 'branch', any: 'All branches', of: p => group(p) || 'none', options: v => (v === 'none' ? 'No branch' : v) }, { key: 'attendance', any: 'Any attendance', of: p => band(p.present, p.held), options: BANDS }, { key: 'classes', any: 'Any classes', of: p => (p.classes ? 'some' : 'none'), options: [['none', 'In no class'], ['some', 'In a class']] }, ACTIVE],
        sheet: [['Roll number', p => p.roll], ['Name', p => p.name], ['Email', p => p.email], ['Degree', p => p.program], ['Branch', p => p.branch], ['Specialization', p => p.specialization], ['Batch', p => p.admission_year], ['Classes', p => p.classes], ['Present', p => p.present], ['Sessions', p => p.held], ['Attendance %', p => (p.held ? Math.round(1000 * p.present / p.held) / 10 : '')], ['Passkey', p => (p.ready ? 'Set up' : 'Not yet')], ['Passkey set up on', p => (p.passkey_at ? when(p.passkey_at) : '')], ['Passkey resets', p => (p.tester ? 'Tester' : p.resets)], ['Account', p => (p.active ? 'On' : 'Off')]] },
      professors: { find: p => `${p.name} ${p.email}`, place: 'Search name or email', open: p => { location.hash = 'professors=' + p.id; },
        cols: [['Name', p => [p.name, off(p), p.active && p.self_added ? [' ', chip('New')] : ''].flat(), 0, p => p.name], ['Email', p => p.email, 0, p => p.email], ['Classes', p => p.classes, 1, p => p.classes], ['Sessions', p => p.sessions, 1, p => p.sessions], ['Projector password', p => (p.password ? chip('Set', 'ok') : el('span.mut', 'Not yet')), 0, p => (p.password ? 0 : 1)], ['Last login', p => (p.seen_at ? day(p.seen_at) : el('span.mut', 'Never')), 0, p => (p.seen_at ? +new Date(p.seen_at) : null), 'nw']],
        filters: [{ key: 'login', any: 'Any login', of: p => (p.seen_at ? 'yes' : 'no'), options: [['no', 'Never logged in'], ['yes', 'Has logged in']] }, { key: 'classes', any: 'Any classes', of: p => (p.classes ? 'some' : 'none'), options: [['none', 'No classes'], ['some', 'Has classes']] }, { key: 'sessions', any: 'Any sessions', of: p => (p.sessions ? 'some' : 'none'), options: [['none', 'No sessions yet'], ['some', 'Has taken attendance']] }, { key: 'password', any: 'Any password', of: p => (p.password ? 'set' : 'none'), options: [['none', 'No projector password'], ['set', 'Projector password set']] }, { ...ACTIVE, of: p => (!p.active ? (p.self_added ? 'rejected' : 'off') : p.self_added ? ['on', 'new'] : 'on'), options: [...ACTIVE.options, ['new', 'New, not confirmed'], ['rejected', 'Rejected']] }],
        sheet: [['Name', p => p.name], ['Email', p => p.email], ['Classes', p => p.classes], ['Sessions', p => p.sessions], ['Projector password', p => (p.password ? 'Set' : 'Not yet')], ['Last login', p => (p.seen_at ? when(p.seen_at) : 'Never')], ['Account', p => (p.active ? 'On' : 'Off')]] },
      admins: { find: p => `${p.name} ${p.email}`, place: 'Search name or email', open: p => form(kind, p), cols: [['Name', p => [p.name, off(p)].flat(), 0, p => p.name], ['Email', p => p.email, 0, p => p.email]] }
    };
    // A pasted list of roll numbers can be changed in one go, after a look at who is on it.
    const bar = el('div.bulk', { hidden: true }), changed = (x, want) => { bar.hidden = kind !== 'students' || !want || !x.length; if (!bar.hidden) bar.replaceChildren(el('b', `With these ${many(x.length, 'student')}`), ...[['Add to a class', () => toClass(x)], ['Reset passkeys', () => bulk(x, 'reset')], ['Turn off', () => bulk(x, 'off')], ['Turn on', () => bulk(x, 'on')], ['Mark as testers', () => bulk(x, 'tester')]].map(([n, run]) => el('button.btn.soft.small', { onclick: run }, n))); };
    const t = List.make({ page: kind, one: ONE[kind], rows: l, bar, changed, empty: nothing(ICON[kind], 'Nobody here yet', 'Add the first one with the button above.'), ...KINDS[kind] });
    page(PAGES[kind], t.count, [kind !== 'admins' && l.length > 0 && mails, t.save, adder], reg ? registering(reg.who) : '', ...t.body);
  }
  /* Many students at once */
  const names = l => el('ul.names', l.map(s => el('li', el('b', s.roll), ' ', s.name)));
  async function bulk(l, act) {
    const T = { reset: ['Reset passkeys', p => p.ready, 'Their passkeys stop working and they are signed out everywhere. They then sign in with their email and set up a phone again.', 'Reset', 'None of them has a passkey.'], off: ['Turn off', p => p.active, 'They are signed out everywhere and can no longer sign in. Their attendance is kept.', 'Turned off', 'All of them are turned off already.'], on: ['Turn on', p => !p.active, 'They can sign in again.', 'Turned on', 'All of them are turned on already.'], tester: ['Mark as testers', p => !p.tester, 'Their passkey resets are not counted. Nothing else changes.', 'Marked', 'All of them are testers already.'] }[act], x = l.filter(T[1]);
    if (!x.length) return toast(T[4]); if (x.length > 200) return toast('Choose up to 200 students at a time.');
    const r = await ask(act === 'tester' ? `Mark ${many(x.length, 'student')} as testers?` : `${T[0]}${act === 'reset' ? ' of' : ''} ${many(x.length, 'student')}?`, el('div', el('p.mut', { style: 'margin-top:.6rem' }, T[2]), names(x), err()), [{ text: 'Cancel', kind: 'soft' }, { text: T[0], kind: act === 'on' || act === 'tester' ? '' : 'warn', run: () => api('/admin/students/bulk', { body: { ids: x.map(p => p.id), act } }) }]);
    if (r) { toast(act === 'reset' ? `${many(r.done, 'passkey')} reset` : `${many(r.done, 'student')} ${T[3].toLowerCase()}`); route(); }
  }
  async function toClass(l) {
    const rooms = (await api('/admin/classrooms')).filter(c => !c.archived_at), who = l.filter(p => p.active); if (!who.length) return toast('All of them are turned off.');
    const pick = el('select.field', { 'aria-label': 'Class', style: 'margin-top:1rem' }, el('option', { value: '' }, 'Choose a class'), rooms.map(c => el('option', { value: c.id }, `${c.name}, ${c.professor}`)));
    const r = await ask(`Add ${many(who.length, 'student')} to a class`, el('div', pick, names(who), err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Add', run: () => { if (!pick.value) throw new Error('Choose a class first.'); return api(`/classrooms/${pick.value}/students`, { body: { rolls: who.map(p => p.roll) } }); } }]);
    if (r) { toast(r.added ? `${many(r.added, 'student')} added${r.added < who.length ? ', the rest were there already' : ''}` : 'They were all there already'); route(); }
  }
  async function addMany() {
    let got = null; const box = el('div.enroll'), bad = err(), go = () => box.closest('dialog').querySelector('[type=submit]'), label = (t, on) => { go().textContent = t; go().disabled = !on; }, num = (n, t, k) => el('div' + (k ? '.' + k : ''), el('b.num', n), el('span', t));
    const paint = () => {
      if (!got) { box.replaceChildren(Enroll.dropper('Drop the student list here', 'An Excel or CSV file with roll numbers and names. The email, batch and branch follow from each roll number. You see everything before it is saved.', async text => { got = await api('/admin/students/check', { body: { csv: text } }); paint(); }, bad), Enroll.howTo(), bad); return label('Add students', false); }
      const n = got.fresh.length, odd = got.fresh.filter(s => !s.sure).length;
      box.replaceChildren(el('div.tally', num(n, 'Ready to add', 'yes'), num(got.here.length, 'Already here'), num(got.problems.length, 'Rows with problems', got.problems.length ? 'bad' : '')),
        got.problems.length ? el('details.bad', el('summary', `${many(got.problems.length, 'row')} will be left out`), el('ul', got.problems.slice(0, 200).map(p => el('li', el('b', [p.line && `Row ${p.line}`, p.value].filter(Boolean).join(', ')), ' ', p.why)))) : '',
        odd ? el('p.mut', `${many(odd, 'student')} ${odd === 1 ? 'has' : 'have'} a branch code that is new here, so the branch stays empty.`) : '',
        ...(n ? NT.table({ rows: got.fresh, find: s => s.roll, cols: [{ h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }, { h: 'Branch', v: s => group(s), c: 'opt-col' }, { h: 'Batch', v: s => s.admission_year, c: 'opt-col' }, { h: 'Email', v: s => s.email, c: 'opt-col' }] }).body : []), el('button.link', { type: 'button', onclick: () => { got = null; paint(); } }, 'Choose another file'), bad); label(n ? `Add ${many(n, 'student')}` : 'Nothing to add', n);
    };
    const asking = ask('Add students from a file', box, [{ text: 'Cancel', kind: 'soft' }, { text: 'Add students', run: () => api('/admin/students/add', { body: { students: got.fresh.map(({ roll, name }) => ({ roll, name })) } }) }], 'tall'); paint();
    const r = await asking; if (r) { toast(`${many(r.added, 'student')} added`); route(); }
  }
  const REST = [['email', 'Email'], ['admission_year', 'Admission year'], ['program', 'Degree'], ['branch', 'Branch'], ['specialization', 'Specialization']], input = (n, v) => el('input.field', { 'aria-label': n, value: v ?? '', autocomplete: 'off', spellcheck: 'false' });
  const lab = (n, i, wide) => el('label.lab' + (wide ? '.wide' : ''), n, i);
  // A roll number and a name are enough: the rest is filled in from students like them, and can be changed.
  async function addOne() {
    const roll = input('Roll number'), name = input('Name'), I = Object.fromEntries(REST.map(([k, n]) => [k, input(n)])), said = el('p.mut.said', { 'aria-live': 'polite' }), rest = el('div.form2', { hidden: true }, REST.map(([k, n]) => lab(n, I[k], k === 'email'))), more = el('button.link', { type: 'button', onclick: () => { rest.hidden = false; more.hidden = true; } }, 'Change these details'), bad = err(); more.hidden = true;
    let wait, last = ''; const own = new Set(); for (const [k] of REST) I[k].oninput = () => own.add(k);
    const look = async () => {
      const v = roll.value.trim(); if (v === last) return; last = v; said.textContent = ''; more.hidden = true; if (v.length < 6) return;
      const r = await api('/admin/students/check', { body: { roll: v } }).catch(() => null); if (!r || v !== roll.value.trim()) return;
      if (r.here.length) { said.textContent = `Already on the list: ${r.here[0].name}.`; return; } const s = r.fresh[0]; if (!s) { said.textContent = r.problems[0]?.why || 'Enter the full roll number, such as UI24CS57.'; return; }
      for (const [k] of REST) if (!own.has(k)) I[k].value = s[k] ?? ''; said.textContent = s.sure ? `${group(s)}, ${s.admission_year} batch. ${s.email}` : 'Nobody here has a roll number like this, so check the details.'; if (s.sure) more.hidden = !rest.hidden; else rest.hidden = false;
    };
    roll.oninput = () => { clearTimeout(wait); wait = setTimeout(look, 250); };
    const save = async () => { clearTimeout(wait); await look(); return api('/admin/people/students', { method: 'POST', body: { roll: roll.value, name: name.value, ...Object.fromEntries(REST.map(([k]) => [k, I[k].value])) } }); };
    const r = await ask('Add student', el('div', el('div.form2', lab('Roll number', roll), lab('Name', name)), said, more, rest, bad), [{ text: 'Cancel', kind: 'soft' }, { text: 'Add student', run: save }]);
    if (r) { toast(`${name.value.trim()} added`); route(); }
  }
  async function form(kind, p) {
    const st = kind === 'students', one = ONE[kind], F = [...(st ? [['roll', 'Roll number']] : []), ['name', 'Name'], ...(st ? REST : [['email', 'Email']])], I = Object.fromEntries(F.map(([k, n]) => [k, input(n, p?.[k])]));
    const save = () => api(`/admin/people/${kind}${p ? '/' + p.id : ''}`, { method: p ? 'PUT' : 'POST', body: Object.fromEntries(F.map(([k]) => [k, I[k].value])) }).then(() => 'ok');
    // Students and professors have a page of their own, with this button on it.
    const r = await ask(p ? 'Edit ' + one : 'Add ' + one, el('div', el('div' + (st ? '.form2' : '.form1'), F.map(([k, n]) => lab(n, I[k], k === 'email'))), err()), [p && kind === 'admins' && { text: p.active ? 'Turn off' : 'Turn on', kind: p.active ? 'warn' : 'soft', value: 'flip' }, { text: 'Cancel', kind: 'soft' }, { text: 'Save', run: save }].filter(Boolean));
    if (r === 'ok') { toast('Saved'); route(); }
    if (r === 'flip') flip(kind, p);
  }
  async function flip(kind, p) {
    if (await ask(`${p.active ? 'Turn off' : 'Turn on'} ${p.name}?`, p.active ? 'They are signed out everywhere and can no longer sign in. Their attendance is kept.' : p.self_added ? 'They can sign in again, and their classes come back. You can then confirm them.' : 'They can sign in again.', [{ text: 'Cancel', kind: 'soft' }, { text: p.active ? 'Turn off' : 'Turn on', kind: p.active ? 'warn' : '', value: true, run: () => api(`/admin/people/${kind}/${p.id}/active`, { body: { active: !p.active } }).then(() => true) }])) { toast(`${p.name} is turned ${p.active ? 'off' : 'on'}`); route(); }
  }
  // Every page visited has a number, kept by the browser, so going back finds the place it was left at.
  const spots = new Map(); let at = null, spot = 0; history.scrollRestoration = 'manual';
  async function route(e) {
    const { page: asked, id } = List.at(), k = OLD[asked] || asked, v = views[k] ? k : 'overview', key = v + (id ? '=' + id : ''), tab = v === 'requests' ? 'overview' : v, moved = at !== key || !!e, keep = scrollY; let to = keep;
    if (e) spots.set(spot, scrollY);
    if (e || !spot) { const was = history.state?.spot; to = (was && spots.get(was)) || 0; spot = was || Date.now() + Math.random(); if (!was) history.replaceState({ spot }, ''); }
    if (at !== key) { prev = at; at = key; } const ready = moved ? NT.loading(main) : () => {}; List.reset();
    sheet(false);
    $('#nav').replaceChildren(...Object.entries(PAGES).filter(([h]) => h !== 'admins').map(([h, n]) => el('a' + (BAR.includes(h) ? '.inbar' : ''), { href: '#' + h, 'aria-current': h === tab ? 'page' : null }, { svg: ICON[h] }, el('span', n))));
    $('#bar').replaceChildren(...BAR.map(h => el('a', { href: '#' + h, 'aria-current': h === tab ? 'page' : null, onclick: () => { if (location.hash === '#' + h) scrollTo({ top: 0, behavior: 'smooth' }); } }, el('i', { svg: ICON[h] }), el('span', PAGES[h]))), el('button', { type: 'button', 'aria-current': BAR.includes(tab) ? null : 'page', 'aria-expanded': 'false', 'aria-controls': 'drawer', onclick: () => sheet(true) }, el('i', { svg: 'dots' }), el('span', 'More')));
    try { await views[v](id); List.upTo(to); scrollTo(0, to); if (moved) { main.classList.remove('fresh'); void main.offsetWidth; main.classList.add('fresh'); } }
    catch (x) { if (x.status === 401) return location.replace('/'); main.replaceChildren(nothing('x', x.status === 404 ? 'This page is gone' : 'This page did not load', x.message, el('button.btn', { onclick: () => { at = null; route(); } }, 'Try again'))); }
    finally { ready(); }
    const n = List.at(), to2 = OLD[n.page] || n.page; if ((views[to2] ? to2 : 'overview') + (n.id ? '=' + n.id : '') !== key) route(); // moved on while this was loading
  }
  function sheet(on) { $('#side').classList.toggle('open', on); for (const b of [$('#burger'), $('#bar button')]) b?.setAttribute('aria-expanded', String(on)); if (on) $('#acct').focus({ preventScroll: true, focusVisible: false }); }
  $('#side').onclick = e => { if (e.target === e.currentTarget) sheet(false); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog,.menu')) sheet(false); });
  // Classes that are running now fill up while someone watches.
  setInterval(() => { if ((at === 'overview' || at === 'logins' || at?.startsWith('requests')) && !document.hidden && !document.querySelector('dialog,.menu')) route(); }, 20e3);
  $('#burger').innerHTML = icon('menu'); $('#burger').onclick = () => sheet(!$('#side').classList.contains('open')); $('#acct .more').innerHTML = icon('dots');
  $('#acct').onclick = e => { const dark = document.documentElement.dataset.theme === 'dark'; menu(e.currentTarget, [{ text: 'Admins', svg: 'shield', run: () => { location.hash = 'admins'; } }, { text: dark ? 'Light theme' : 'Dark theme', svg: dark ? 'sun' : 'moon', run: () => NT.flip() }, { text: 'Sign out', svg: 'out', run: async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.replace('/'); } }]); };
  window.onhashchange = route; const booted = NT.loading(main);
  api('/me').then(({ user }) => { booted(); if (user?.role !== 'admin') return location.replace('/'); NT.saved('nt-projector', null); $('#me').textContent = user.name; $('#ini').textContent = NT.initials(user.name); route(); }, x => { booted(); main.replaceChildren(nothing('x', "Can't connect", x.message, el('button.btn', { onclick: () => location.reload() }, 'Try again'))); });
})();
