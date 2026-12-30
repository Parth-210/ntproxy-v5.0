(() => {
  const { el, icon, $, ask, toast, when, spin } = NT, main = $('#main'), go = h => { location.hash = h; };
  // Signed out in another tab, or after months without use: the login page, not an error on every button.
  const api = (path, o) => { const soon = !o && early.get(path); early.delete(path); return (soon || NT.api(path, o)).catch(e => { if (e.status === 401) location.replace('/'); throw e; }); };
  // On a slow line every question is a wait, so what the first page needs is asked for together with who is signed in.
  const early = new Map(), [, kind, one] = /^#(class|lecture)=([\w-]+)$/.exec(location.hash) || [];
  for (const p of ['/classrooms', '/projector-password', kind ? (kind === 'class' ? '/classrooms/' : '/sessions/') + one : '/overview']) { const r = NT.api(p); r.catch(() => {}); early.set(p, r); }
  let memo = {}, rooms = [], view = 'sessions', show = 'all', want = null, cheer = false, at = null, here = null, min = 75, me = {}, watch, known; // known: the projector password has been asked for once
  const { pct } = NT, phone = matchMedia('(max-width:860px)'), err = () => el('p.err', { role: 'alert', style: 'margin-top:.9rem' });
  const day = d => when(d, { weekday: 'short', day: 'numeric', month: 'short' }), time = d => when(d, { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0'), date = d => when(d, { day: 'numeric', month: 'short' });
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, below = (a, b) => 100 * a < min * b;
  // Orange below the minimum. 74.6% is still below 75%, so it never rounds up to it.
  const share = (a, b) => (below(a, b) && Math.round(100 * a / b) >= min ? min - 1 + '%' : pct(a, b));
  // One student's attendance, to one decimal place.
  const exact = (a, b) => { if (!b) return ''; if (!a || a >= b) return a ? '100%' : '0%'; const n = Math.min(99.9, Math.round(1000 * a / b) / 10); return (below(a, b) && n >= min ? min - .1 : n).toFixed(1) + '%'; };
  const meter = (a, b, say = share) => (b ? el('span.pct' + (below(a, b) ? '.low' : ''), el('span.meter', el('i', { style: `width:${100 * a / b}%` })), el('span', say(a, b))) : el('span.mut', 'No sessions yet'));
  const nameOf = s => s.name || 'Session ' + s.nth, dot = title => el('i.dot.on', { title });
  const group = (label, list, cur, pick) => el('div.seg', { role: 'group', 'aria-label': label }, list.map(([v, t]) => el('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === cur), onclick: () => pick(v) }, t)));
  // The one download professors come for says what is in it.
  const download = (href, head, small) => el('a.btn.dl', { href, download: true }, { svg: 'down' }, el('span', head, el('small', small)));

  /* On a phone each page holds less, under a slim bar that leads back. Going back finds the page as it was left:
     the same place in the list, the same tab, the same search. */
  const trail = [], places = new Map(); let seen; if (phone.matches) window.history.scrollRestoration = 'manual';
  const two = (a, b, c = '') => el('span.two' + c, el('b', a), el('small', b));
  const navbar = (parent, name, title, ...right) => { const home = !trail.at(-2) && trail.length > 1, to = home ? '#' : parent; return el('div.navbar', el('a.link.back', { href: to, onclick: e => { if (trail.length > 1 && (trail.at(-2) || '#') === to) { e.preventDefault(); window.history.back(); } } }, { svg: 'left' }, el('span', home ? 'Home' : name)), el('b', title), el('span.end', right)); };
  // The name moves into the bar once the big one has scrolled away.
  const watchTitle = () => { seen?.disconnect(); const b = main.querySelector('.navbar'), h = main.querySelector('h1'); if (!b || !h) return; seen = new IntersectionObserver(([e]) => b.classList.toggle('past', !e.isIntersecting), { rootMargin: '-52px 0px 0px' }); seen.observe(h); };

  // A name with a pencil. Enter or clicking away saves, Esc keeps the old name. hint: what an empty name becomes.
  const editing = () => !!main.querySelector('.nm input');
  // What a page checks again while it is open, and at once when someone comes back to it. It never redraws under someone's hands.
  let check = null; const follow = (ms, fn) => { clearInterval(watch); check = fn; watch = fn && setInterval(() => { if (!document.hidden) fn(); }, ms); };
  const busy = () => editing() || !!document.querySelector('dialog[open],.g-shade') || !!document.activeElement?.matches('#main input,#main select');
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check?.(); });
  function named(label, text, was, save, hint) {
    const box = el('span.nm', text, el('button.pen', { type: 'button', 'aria-label': label, title: label, onclick: () => {
      const old = [...box.childNodes], i = el('input', { maxlength: 80, value: was || '', placeholder: hint, 'aria-label': label, autocomplete: 'off' }); let over;
      const end = async ok => {
        if (over) return; over = true; const v = i.value.trim();
        if (!ok || v === (was || '') || (!v && !hint)) return box.replaceChildren(...old);
        i.disabled = true; try { await save(v); toast('Saved'); } catch (x) { toast(x.message); box.replaceChildren(...old); }
      };
      i.onblur = () => end(true); i.onkeydown = e => { if (e.isComposing) return; if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); };
      box.replaceChildren(i); i.focus(); i.select();
    } }, { svg: 'edit' }));
    return box;
  }
  const nameSession = (s, text, after) => named('Rename session', text, s.name, async v => { await api('/sessions/' + s.id, { method: 'PATCH', body: { name: v } }); s.name = v || null; after(); }, 'Session ' + s.nth);

  const nameClass = (c, text) => named('Rename ' + c.name, text, c.name, async v => { await api('/classrooms/' + c.id, { method: 'PATCH', body: { name: v } }); await route(); });

  function nav() {
    $('#side').classList.toggle('at-home', !here); if (here) $('#home').removeAttribute('aria-current'); else $('#home').setAttribute('aria-current', 'page');
    if ($('#nav input:enabled')) return; // a new name is being typed there
    $('#nav').replaceChildren(...rooms.map(c => nameClass(c, el('a', { href: '#class=' + c.id, title: c.name, 'aria-current': String(here) === String(c.id) ? 'page' : null }, el('span', c.name), c.live && dot('Taking attendance')))));
  }
  async function side() { rooms = await api('/classrooms'); nav(); }
  async function route() {
    const hash = location.hash, [, what, id] = /^#(class|lecture)=([\w-]+)$/.exec(hash) || [];
    const moved = at !== hash, ready = moved ? NT.loading(main) : () => {}, keep = scrollY; let left = null, back = false;
    if (moved) { if (at !== null) places.set(at, { y: scrollY, view, show, memo }); back = trail.length > 1 && trail.at(-2) === hash; if (back) trail.pop(); else if (trail.at(-1) !== hash) trail.push(hash); if (back && phone.matches) left = places.get(hash); } at = hash;
    if (moved) { view = want?.view || left?.view || 'sessions'; show = want?.show || left?.show || 'all'; } want = null;
    shutDrawer(); follow(0, null); if (moved) memo = left?.memo || { sessions: {}, students: {}, marks: {} };
    try {
      const list = side();
      if (what === 'class') { here = id; nav(); await Promise.all([list, room(id, hash)]); }
      else if (what === 'lecture') await Promise.all([list, lecture(id, hash)]);
      else { here = null; nav(); await Promise.all([list, home(hash)]); }
      if (location.hash !== hash) return;
      nav(); watchTitle(); if (phone.matches) greeted.then(() => hints(what || 'home')).catch(() => {}); if (moved) { scrollTo(0, left?.y || 0); main.classList.toggle('out', back); main.classList.remove('fresh'); void main.offsetWidth; main.classList.add('fresh'); } else scrollTo(0, keep);
    } catch (x) { if (x.status === 401) return location.replace('/'); if (location.hash === hash) main.replaceChildren(NT.nothing('x', x.status === 404 ? 'This page is gone' : 'This page did not load', x.message, x.status === 404 ? el('button.btn', { onclick: () => go('') }, 'Home') : el('button.btn', { onclick: () => { at = null; route(); } }, 'Try again'))); }
    finally { ready(); }
  }
  // The example page with a full semester. They have just seen the walkthrough, so it does not open there again.
  const demo = () => { try { sessionStorage.removeItem('nt-demo'); sessionStorage.setItem('nt-demo-back', Date.now()); } catch {} location.assign('/demo/professor'); };
  const first = put => { document.title = 'NTProxy'; main.replaceChildren(NT.nothing('people', put > 0 ? 'Create a class' : 'Create your first class', 'Give it a name, and students join by scanning. Your sessions and downloads will appear here.', el('div.acts.mid', el('button.btn', { onclick: () => create() }, 'New class'), !put && el('button.btn.soft', { onclick: demo }, 'Show demo')), (put > 0 || phone.matches) && el('div.under', phone.matches && howBtn(), put > 0 && el('button', { type: 'button', onclick: archive }, { svg: 'box' }, 'Archived classes')))); };

  // Requests to be marked present are answered inside their session. Home only says that some are waiting, in one line.
  const waits = n => (n ? el('span.chip.ask', many(n, 'request')) : ''), running = s => (s.total ? `, ${s.present} of ${s.total}` : '');
  // Those to leave a class are answered in the class.
  const toAsk = s => (s.session ? '#lecture=' + s.session : '#class=' + s.room);
  const askedIn = l => ask('Requests waiting', el('div.lines.pickl', l.map(s => el('a.li', { href: toAsk(s), onclick: e => e.currentTarget.closest('dialog').shut() }, el('span', el('b', s.class), el('small', s.session ? when(s.started_at) : 'Asked to leave')), el('em', s.n), { svg: 'right' }))), [{ text: 'Close' }]);
  const asked = l => { const [a] = l; if (!a) return ''; const one = l.length === 1, all = l.every(s => s.session), rooms = new Set(l.map(s => s.class)).size, x = [{ svg: 'cap' }, el('b', many(l.reduce((n, s) => n + s.n, 0), 'request') + (phone.matches ? '' : ' waiting')), el('span', one || rooms === 1 ? a.class : all ? `${l.length} sessions` : `${rooms} classes`), { svg: 'right' }]; return one ? el('a.asked', { href: toAsk(a) }, x) : el('button.asked', { type: 'button', onclick: () => askedIn(l) }, x); };

  /* Home: everything in numbers, each class with its download, the latest sessions and who comes least */
  async function home(hash) {
    const o = await api('/overview'); if (location.hash !== hash) return; document.title = 'NTProxy'; min = o.min;
    // Whoever already has sessions needs no walkthrough, except in the example, which asks for it every time.
    if (unseen()) { if (NT.saved('nt-tour') !== 'again' && o.classes.some(c => c.sessions)) NT.saved('nt-tour', 'done'); else if (!shown && !phone.matches) { shown = true; await Promise.race([guide(Number(NT.saved('nt-tour')) || 0).catch(() => {}), new Promise(r => setTimeout(r, 1200))]); if (location.hash !== hash) return; } }
    const was = JSON.stringify(o); follow(o.sessions.some(s => !s.ended_at) ? 5000 : 20000, async () => { try { const n = JSON.stringify(await api('/overview')); if (location.hash === hash && n !== was && !busy()) route(); } catch {} });
    if (!o.classes.length) return first(o.archived);
    const sum = k => o.classes.reduce((n, c) => n + c[k], 0), num = (n, t) => el('div', el('b.num', n), el('span', t)), on = c => o.sessions.find(s => !s.ended_at && s.classroom === c.id), several = o.classes.length > 1;
    // One card for each class: how it is going, its last sessions as bars, and its download.
    const card = c => {
      const l = on(c), open = '#class=' + c.id;
      return el('article.cl', { onclick: e => e.target.closest('a,button') || go(open.slice(1)) },
        el('header', el('h3', el('a', { href: open }, c.name)), el('p', l ? [dot(), ' Taking attendance now' + running(l)] : [c.batch, many(c.students, 'student')].filter(Boolean).join(', '))),
        c.sessions ? el('div.how-far', el('div', el('b.num' + (below(c.present, c.held) ? '.low' : ''), share(c.present, c.held) || '–'), el('span', 'average attendance', el('br'), `over ${many(c.sessions, 'session')}`)),
          c.recent.length > 1 && el('div.mini-bars', { role: 'group', 'aria-label': 'Attendance in the last sessions' }, c.recent.map(s => { const t = `${day(s.started_at)}: ${s.present} of ${s.total} present`; return el('a', { href: '#lecture=' + s.id, title: t, 'aria-label': t }, el('i', { style: `height:${Math.max(6, 100 * s.present / (s.total || 1))}%` })); }))) : el('p.none', c.ended ? `${many(c.ended, 'session')}, nobody marked present yet.` : c.students ? 'No sessions yet.' : c.by_scan ? 'Students join by scanning.' : 'No students yet.'),
        c.sessions ? el('footer', el('span' + (c.low ? '.low' : ''), el('b', c.low), `${c.low === 1 ? ' student' : ' students'} below ${min}%`), el('a.btn', { href: `/api/classrooms/${c.id}/csv`, download: true, 'aria-label': `Download attendance for ${c.name}` }, { svg: 'down' }, 'Download attendance'))
          : el('footer', c.students || c.by_scan ? el('a.btn.soft', { href: open }, 'Open class') : el('button.btn', { type: 'button', onclick: () => add({ ...c, students: [] }) }, 'Add students')));
    };
    const row = (href, a, b, end, click) => el('a.li', { href, onclick: click }, el('span', el('b', a), el('small', b)), end, { svg: 'right' });
    const near = d => { const k = x => when(x, { dateStyle: 'short' }), n = Date.now(); return k(d) === k(n) ? 'Today' : k(d) === k(n - 864e5) ? 'Yesterday' : day(d); };
    if (phone.matches) {
      const line = c => { const l = on(c), open = '#class=' + c.id; return el('div.rowl', el('a.cover', { href: open, 'aria-label': c.name }), two(c.name, l ? [dot(), ' Running now' + running(l)] : !c.students && c.by_scan ? ['Students join by scanning'] : [many(c.students, 'student'), !c.sessions ? (c.ended ? 'nobody present yet' : 'no sessions yet') : c.low ? el('i.low', `${c.low} below ${min}%`) : ''].filter(Boolean).flatMap((x, i) => (i ? [', ', x] : [x]))),
        c.sessions ? [two(share(c.present, c.held) || '–', 'average', '.r' + (below(c.present, c.held) ? '.low' : '')), el('a.round.small', { href: `/api/classrooms/${c.id}/csv`, download: true, 'aria-label': `Download attendance for ${c.name}` }, { svg: 'down' })] : c.students || c.by_scan ? el('i.chev', { svg: 'left' }) : el('button.pillbtn', { type: 'button', onclick: () => add({ ...c, students: [] }) }, 'Add students')); };
      main.replaceChildren(...[el('div.title', el('h1', 'Welcome, ' + me.name)), asked([...o.asks, ...o.leaving]), several && el('div.nums', num(pct(sum('present'), sum('held')) || '–', 'Average attendance'), num(o.students, o.students === 1 ? 'Student' : 'Students'), num(o.low, `Below ${min}%`)),
        el('div.sechead', el('h2.sec', several ? 'Your classes' : 'Your class'), el('button.pillbtn', { type: 'button', onclick: () => create() }, { svg: 'plus' }, 'New class')), el('div.group', o.classes.map(line)),
        o.sessions.length > 0 && el('section', el('h2.sec', 'Latest sessions'), el('div.group', o.sessions.slice(0, 3).map(s => el('div.rowl', el('a.cover', { href: '#lecture=' + s.id, 'aria-label': `${s.class}, ${nameOf(s)}` }), two(several ? s.class : nameOf(s), s.ended_at ? several ? `${nameOf(s)}, ${near(s.started_at)}` : `${near(s.started_at)}, ${time(s.started_at)}` : [dot(), ' Running now']), two(`${s.present} of ${s.total}`, 'present', '.r'), el('i.chev', { svg: 'left' }))))),
        el('div.under', howBtn(), o.archived > 0 && el('button', { type: 'button', onclick: archive }, { svg: 'box' }, 'Archived classes'))].filter(Boolean)); return;
    }
    main.replaceChildren(el('div.title', el('div', el('h1', 'Welcome, ' + me.name), el('p.mut', when(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })))), asked([...o.asks, ...o.leaving]),
      // With one class, its card already says all of this.
      several ? el('div.nums', num(pct(sum('present'), sum('held')) || '–', 'Average attendance'), num(o.students, `Student${o.students === 1 ? '' : 's'} in ${o.classes.length} classes`), num(sum('sessions'), sum('sessions') === 1 ? 'Session held' : 'Sessions held'), num(o.low, `Below ${min}%`)) : '',
      el('h2.sec', several ? 'Your classes' : 'Your class'), el('div.cls' + (several ? '' : '.one'), o.classes.map(card)),
      o.sessions.length ? el('div.duo' + (o.lowest.length ? '' : '.one'), el('section', el('h2.sec', 'Latest sessions'), o.sessions.map(s => { const t = `${near(s.started_at)}, ${time(s.started_at)}`; return row('#lecture=' + s.id, several ? s.class : nameOf(s), s.ended_at ? (several ? `${nameOf(s)}, ${t}` : t) : [dot(), ' Running now'], el('em', `${s.present} of ${s.total}`)); })),
        o.lowest.length > 0 && el('section', el('h2.sec', 'Lowest attendance'), o.lowest.map(p => row('#class=' + p.classroom, p.name, several ? `${p.roll}, ${o.classes.find(c => c.id === p.classroom).name}` : p.roll, el('em.low', exact(p.present, p.held)), () => { want = { view: 'students', show: 'low' }; })))) : '');
    if (o.archived) main.append(el('div.under', el('button', { type: 'button', onclick: archive }, { svg: 'box' }, 'Archived classes')));
  }

  // Students who asked to leave this class, such as someone who scanned in the wrong room.
  function leavers(c) {
    const l = c.leaving.map(r => c.students.find(s => s.roll === r)).filter(Boolean); if (!l.length) return '';
    const answer = async (some, leave, b) => { const free = spin(b); try { await api(`/classrooms/${c.id}/leaving`, { body: { rolls: some.map(s => s.roll), leave } }); toast(`${some.length > 1 ? many(some.length, 'student') : some[0].name}: ${leave ? 'Left the class' : 'Kept in the class'}`); route(); } catch (x) { toast(x.message); free(); if (x.code === 'answered') route(); } };
    const rows = l.map(s => el('div.askrow', el('div', el('b', s.name), el('span', `${s.roll}${s.held ? `, present in ${s.present} of ${s.held}` : ''}`)), el('span.two', el('button.btn.small', { type: 'button', 'aria-label': `Let ${s.name} leave`, onclick: e => answer([s], true, e.currentTarget) }, 'Let them leave'), el('button.btn.soft.small', { type: 'button', 'aria-label': `Keep ${s.name}`, onclick: e => answer([s], false, e.currentTarget) }, 'Keep')))), more = l.length > 6 && el('button.btn.soft.small', { type: 'button', onclick: () => { more.remove(); box.append(...rows.slice(6)); } }, `Show ${l.length - 6} more`);
    const box = el('section.asks', el('header', el('i', { svg: 'cap' }), el('div', el('b', `${many(l.length, 'student')} asked to leave this class`), el('p', 'Attendance already taken is kept.')), l.length > 2 ? el('button.btn.soft.small.allgo', { type: 'button', onclick: e => answer(l, true, e.currentTarget) }, 'Let all leave') : ''), rows.slice(0, 6), more || ''); return box;
  }
  /* One class: its sessions, and its students with their passkeys */
  // A session that counts for nobody says so wherever it is listed. While requests wait in it, that isn't known yet.
  const tag = s => (s.counted || !s.ended_at || s.asks ? '' : el('span.chip', s.archived ? 'Archived' : 'Not counted'));
  async function room(id, hash) {
    const [c] = await Promise.all([api('/classrooms/' + id), known]); if (location.hash !== hash) return; min = c.min; const say = x => JSON.stringify(x, (k, v) => (k === 'passkey_used' ? undefined : v)), was = say(c);
    const live = c.sessions.find(s => !s.ended_at), counted = c.sessions.filter(s => s.counted), sum = k => c.students.reduce((n, s) => n + s[k], 0); let table;
    c.sessions.forEach((s, i) => { s.nth = c.sessions.length - i; }); document.title = c.name + ' · NTProxy';
    const bar = el('div.bar'), body = el('div'), foot = el('div.under'), small = phone.matches, off = leavers(c);
    if (small) main.replaceChildren(navbar('#', 'Home', c.name), el('div.title', el('div', el('h1', nameClass(c, el('span', c.name))), el('p.mut', [many(c.students.length, 'student'), c.batch].filter(Boolean).join(', ')))),
      sum('held') ? el('div.how-far', el('div', el('b.num' + (below(sum('present'), sum('held')) ? '.low' : ''), share(sum('present'), sum('held'))), el('span', 'average attendance')), counted.length > 1 && el('div.mini-bars', { 'aria-hidden': 'true' }, counted.slice(0, 12).reverse().map(s => el('a', el('i', { style: `height:${Math.max(6, 100 * s.present / (s.total || 1))}%` }))))) : el('div'),
      el('div.tools', counted.length > 0 && el('a.btn', { href: `/api/classrooms/${c.id}/csv`, download: true }, { svg: 'down' }, 'Download attendance'), live ? el('a.btn.sky', { href: '#lecture=' + live.id }, dot(), 'See who is here') : (c.students.length > 0 || c.by_scan) && el('button.btn.sky', { onclick: () => begin(c) }, 'Start session')), off, bar, body, foot);
    else main.replaceChildren(el('div.title', el('div', el('h1', nameClass(c, el('span', c.name))),
      el('p.mut', [c.batch, many(c.students.length, 'student'), sum('held') && pct(sum('present'), sum('held')) + ' average attendance'].filter(Boolean).join(', '))),
    el('div.tools', live ? el('a.btn.sky', { href: '#lecture=' + live.id }, dot(), 'See who is here') : (c.students.length > 0 || c.by_scan) && el('button.btn.sky', { onclick: () => begin(c) }, { svg: 'screen' }, 'Start session'), counted.length > 0 && download(`/api/classrooms/${c.id}/csv`, 'Download attendance', `${counted.length > 1 ? 'All ' : ''}${many(counted.length, 'session')}, opens in Excel`))), off, bar, body, foot);
    const tabs = () => group('Show', [['sessions', `Sessions ${c.sessions.length}`], ['students', `Students ${c.students.length}`]], view, v => { view = v; show = 'all'; paint(); });
    function paint() {
      table = null; bar.hidden = !c.sessions.length && !c.students.length; bar.replaceChildren(tabs());
      foot.replaceChildren(...[view === 'students' && c.students.length > 0 && el('button', { onclick: () => removeMany(c) }, { svg: 'minus' }, 'Remove students'), view === 'sessions' && c.students.length > 0 && !c.archived && el('button', { onclick: () => past(c) }, { svg: 'plus' }, 'Add past session'), el('button', { onclick: () => putAway(c) }, { svg: c.sessions.length ? 'box' : 'x' }, c.sessions.length ? 'Archive this class' : 'Delete this class')].filter(Boolean));
      if (view === 'students') return students();
      if (!c.sessions.length) return body.replaceChildren(howTo(c));
      table = NT.table({ memo: memo.sessions, rows: c.sessions, find: s => nameOf(s), open: s => go('lecture=' + s.id), cols: small ? [{ h: 'Session', v: s => two(s.ended_at ? [nameOf(s), tag(s), waits(s.asks)] : [dot(), ' ' + (s.name || 'Running now'), waits(s.asks)], `${day(s.started_at)}, ${time(s.started_at)}`) }, { h: '', v: s => two(s.counted || !s.ended_at ? share(s.present, s.total) : '–', `${s.present} of ${s.total}`, '.r' + (s.counted && below(s.present, s.total) ? '.low' : '')) }, { h: '', v: () => el('i.chev', { svg: 'left' }) }] : [
        { h: 'Session', own: true, s: s => +new Date(s.started_at), v: s => { const b = el('button', { type: 'button', onclick: () => go('lecture=' + s.id) }, s.ended_at ? nameOf(s) : [dot(), ' ' + (s.name || 'Running now')]); return s.ended_at ? [nameSession(s, b, () => table?.redraw()), tag(s), waits(s.asks)] : [b, waits(s.asks)]; } },
        { h: 'Date', v: s => day(s.started_at), s: s => +new Date(s.started_at) }, { h: 'Started', v: s => time(s.started_at) }, { h: 'Present', v: s => s.present, s: s => s.present, r: 1 }, { h: 'Absent', v: s => s.total - s.present, s: s => s.total - s.present, r: 1 },
        { h: 'Attendance', c: 'far', v: s => (s.counted || !s.ended_at ? meter(s.present, s.total) : ''), s: s => (s.counted ? s.present / (s.total || 1) : null) },
        { h: '', r: 1, v: s => (s.ended_at ? el('a.round.small', { href: `/api/sessions/${s.id}/csv`, download: true, 'aria-label': `Download ${nameOf(s)}`, title: 'Download this session' }, { svg: 'down' }) : '') }] });
      const top = small ? [] : counted.slice(0, 12).reverse();
      body.replaceChildren(top.length > 1 ? el('div.chart', el('b', 'Attendance by session'), el('div.bars', top.map(s => el('a', { href: '#lecture=' + s.id, 'aria-label': `${nameOf(s)}, ${day(s.started_at)}: ${s.present} of ${s.total} present`, title: `${nameOf(s)}, ${s.present} of ${s.total} present` },
        el('span', share(s.present, s.total)), el('div', el('i', { style: `height:${100 * s.present / (s.total || 1)}%` })), el('span.mut', date(s.started_at)))))) : '', ...table.body);
    }
    function students() {
      if (!c.students.length) return body.replaceChildren(NT.nothing('people', c.by_scan ? 'Students join by scanning' : 'No students yet', c.by_scan ? 'Everyone who scans the first session joins. Later, so can anyone from the same batch.' : 'They can join by scanning, or you upload your class list.', el('button.btn' + (c.by_scan ? '.soft' : ''), { onclick: () => add(c) }, c.by_scan ? 'Add a list instead' : 'Add students')));
      const is = { all: () => true, low: s => below(s.present, s.held), none: s => !s.joined };
      const t = NT.table({ memo: memo.students, rows: c.students, place: 'Name or roll number', none: 'No students here.', find: s => s.roll + ' ' + s.name, open: s => student(c, s, () => { filters(); t.redraw(); }), cols: small ? [{ h: 'Name', v: s => two(s.name, [s.roll, !s.joined && ', no passkey']) }, { h: '', v: s => (s.held ? two(exact(s.present, s.held), `${s.present} of ${s.held}`, '.r' + (below(s.present, s.held) ? '.low' : '')) : '') }, { h: '', v: () => el('i.chev', { svg: 'left' }) }] : [
        { h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }, { h: 'Present', v: s => (s.held ? `${s.present} of ${s.held}` : ''), s: s => s.present, c: 'mid' },
        { h: 'Attendance', v: s => meter(s.present, s.held, exact), s: s => (s.held ? s.present / s.held : null) },
        { h: 'Passkey', s: s => (s.joined ? +new Date(s.passkey_at) : null), v: s => (s.joined ? el('span.key', { svg: 'key' }, 'Set up ' + date(s.passkey_at)) : el('span.mut', 'Not set up')) },
        { h: '', r: 1, v: s => (s.joined ? el('button.rev', { type: 'button', 'aria-label': `Revoke ${s.name}'s passkey`, onclick: () => revoke(c, s, () => { filters(); t.redraw(); }) }, 'Revoke') : '') }] });
      const slot = el('span.slot'), filters = () => { const n = k => c.students.filter(is[k]).length; slot.replaceChildren(group('Which students', [['all', 'All'], ['low', `Below ${min}%: ${n('low')}`], ['none', `No passkey: ${n('none')}`]], show, v => { show = v; filters(); })); t.filter(is[show]); };
      // They can still come in by themselves, until the professor would rather be asked.
      const scans = c.by_scan && el('p.mut.byline', 'New students can join by scanning if their batch is already here. ', el('button.link', { type: 'button', onclick: async e => { const free = spin(e.currentTarget), put = on => api('/classrooms/' + c.id, { method: 'PATCH', body: { by_scan: on } }); try { await put(false); toast('New students have to ask now', { text: 'Undo', run: () => put(true).then(route, x => toast(x.message)) }); await route(); } catch (x) { toast(x.message); free(); } } }, 'Turn off'));
      filters(); bar.append(...(small ? [t.search, el('button.btn.soft', { onclick: () => add(c) }, { svg: 'plus' }, 'Add'), slot] : [slot, t.search, el('button.btn.soft', { onclick: () => add(c) }, { svg: 'plus' }, 'Add')])); body.replaceChildren(...[scans, ...t.body].filter(Boolean));
    }
    paint();
    const anew = async () => { try { const n = say(await api('/classrooms/' + id)); if (location.hash === hash && n !== was && !busy()) route(); } catch (x) { if (x.status === 404 && location.hash === hash && !busy()) route(); } };
    if (live) follow(3000, async () => { try { const r = await api(`/sessions/${live.id}/live?from=9e15`); if (location.hash !== hash || editing()) return; if (r.ended) return busy() || route(); const n = r.marks.filter(m => m[1]).length; if (n !== live.present || r.size !== live.total || r.asks.length !== live.asks) { live.present = n; live.total = r.size; live.asks = r.asks.length; table?.redraw(); } } catch (x) { if (x.status === 404) anew(); } });
    else follow(12000, anew); // a session started in the classroom, a new passkey, or a change made in another tab
  }
  // This may be the professor's own device, so the QR never opens here without asking.
  const askScreen = (yes, run, first) => ask('Heads up!', el('div', first && el('p.headsup', { svg: 'people' }, el('span', el('b', first), ' Everyone who scans will join it.')), el('p.headsup', { svg: 'screen' }, el('span', el('b', `The QR code opens on this ${phone.matches ? 'phone' : 'screen'}.`), phone.matches ? ' It is too small for a whole class to scan.' : ' So this screen should be the one on the projector.')), el('p.mut', phone.matches ? `It works for a few students at a time, up close. For the whole class, open ${location.host}/projector on the classroom PC and type your projector password.` : `Is the class looking at another computer? Go back, and open ${location.host}/projector on that one.`)), [{ text: 'Go back', kind: 'soft' }, { text: yes, run }]);
  const begin = async c => { const r = await askScreen('Start session here', () => api(`/classrooms/${c.id}/start`, { method: 'POST' }), !c.students.length && `${c.name} is empty.`); if (r) toScreen(r.session); };
  const howTo = c => { const now = cheer && c.students.length > 0, n = el('span', c.students.length); cheer = false; if (now) { n.goal = 0; n.textContent = 0; setTimeout(NT.count, 450, n, c.students.length); }
    return el('div.how' + (now ? '.fresh' : ''), el('h2', 'Start your first session'), el('p.mut', 'Your sessions and downloads appear here afterwards.'), el('ol',
    !c.students.length && c.by_scan ? el('li.done-step', el('b', 'Students join by scanning'), el('p.mut', 'Everyone who scans the first session joins. '), el('button.link', { onclick: () => add(c) }, 'Add a list instead')) : el('li' + (c.students.length ? '.done-step' : ''), el('b', 'Add your students'), c.students.length ? el('p.mut', n, c.students.length === 1 ? ' student added' : ' students added') : el('button.link', { onclick: () => add(c) }, 'Add students')),
    el('li' + (pc.set ? '.done-step' : ''), el('b', 'Set a projector password'), pc.set ? el('p.mut', phone.matches ? 'Done. You can always see it on Home.' : 'Done. You can always see it at the side of this page.') : el('button.link', { onclick: password }, 'Set password')),
    el('li', el('b', 'Open the projector screen in class'), el('p.mut', `On the classroom PC, go to ${location.host}, press Projector login and type your projector password. Then choose ${c.name}.${c.students.length || c.by_scan ? ' To take attendance on this screen instead, press Start session above.' : ''}`)))); };
  const chip = p => el('span.chip.' + (p ? 'ok' : 'no'), p ? 'Present' : 'Absent');
  // One student: every session, and what can be done for them.
  async function student(c, row, after) {
    let s; try { s = await api(`/classrooms/${c.id}/students/${row.roll}`); } catch (x) { return toast(x.message); }
    const held = s.sessions.filter(x => x.counted), n = held.filter(x => x.present).length, BY = { scan: 'Scanned', professor: 'Marked by you', admin: 'Changed' };
    const what = await ask(s.name, el('div', el('p.mut', [s.roll, s.email].filter(Boolean).join(', ')), el('div.stats', el('div', el('b.num', exact(n, held.length) || '–'), el('span.mut', `Present in ${n} of ${held.length}`))),
      phone.matches && el('div.passrow', { svg: 'key' }, el('span', row.joined ? 'Passkey set up ' + date(row.passkey_at) : 'No passkey yet'), row.joined && el('button.rev', { type: 'button', onclick: e => { e.target.closest('dialog').shut(); revoke(c, row, after); } }, 'Revoke')),
      el('div.lines', s.sessions.length ? s.sessions.map(x => el('div', el('span', x.name || when(x.started_at), el('small', x.asked_at ? 'Asked to be marked present' : x.source ? BY[x.source] : 'No scan')), x.asked_at ? el('span.chip', 'Waiting') : chip(x.present))) : el('p.mut', 'No sessions yet.'))),
    [{ text: 'Remove from class', kind: 'warn', value: 'remove' }, { text: 'Done' }]);
    if (what === 'remove') remove(c, s);
  }

  /* One session: who was there, and corrections */
  async function lecture(id, hash) {
    const [s, asks] = await Promise.all([api('/sessions/' + id), api('/requests?session=' + id).catch(() => [])]); if (location.hash !== hash) return; const live = !s.ended_at;
    here = s.classroom; const title = live ? s.name || 'Running now' : nameOf(s); document.title = `${title} · ${s.class}`;
    const got = new Map(s.marks.map(([r, p, by]) => [r, { p, by }])), BY = { s: 'Scan', p: 'You', a: 'Changed' }, is = x => !!got.get(x.roll)?.p; let only = memo.marks.only || 'all', saves = 0, waiting = 0, was = '';
    // Students who could not scan. Marking them in the list below answers them too.
    const reqs = el('div'); let asked = '', open = 0; const requests = async list => { try { const l = list || await api('/requests?session=' + id), next = JSON.stringify(l); if (location.hash !== hash || next === asked) return; asked = next; open = l.length; reqs.replaceChildren(Asks(l, { done: async () => { const n = await api('/sessions/' + id).catch(() => null); if (!n || location.hash !== hash) return; if (n.students.length !== s.students.length) { s.students = n.students; t.set(n.students); } saves++; take(n.marks); fill(); requests(); } })); if (!list) fill(); } catch {} };
    const note = el('div'), bar = el('div.bar'), slot = el('span.slot');
    const now = () => JSON.stringify([s.marks, s.counts, s.name]), take = marks => { s.marks = marks; got.clear(); marks.forEach(([r, p, by]) => got.set(r, { p, by })); };
    // Shown at once, then saved. If it can't be saved, it goes back to what it was.
    const set = async (x, present, undo) => {
      const old = got.get(x.roll); got.set(x.roll, { p: present, by: 'p' }); saves++; waiting++; fill();
      try { const r = await api(`/sessions/${id}/marks`, { body: { marks: [{ id: crypto.randomUUID(), roll: x.roll, present }] } }); if (!--waiting) take(r.marks); toast(`${x.name}: ${present ? 'Present' : 'Absent'}`, undo ? null : { text: 'Undo', run: () => set(x, !present, true) }); if (reqs.firstChild) requests(); }
      catch (y) { waiting--; if (old) got.set(x.roll, old); else got.delete(x.roll); toast(y.message); }
      saves++; fill();
    };
    const pa = (x, on) => el('button' + (on ? '.p' : '.a'), { type: 'button', 'data-k': x.roll + on, title: on ? 'Present' : 'Absent', 'aria-label': `${x.name}: ${on ? 'present' : 'absent'}`, 'aria-pressed': String(is(x) === on), onclick: () => { if (is(x) !== on) set(x, on); } }, on ? 'P' : 'A');
    const t = NT.table({ memo: memo.marks, rows: s.students, place: 'Name or roll number', none: 'No students here.', find: x => x.roll + ' ' + x.name, cols: phone.matches ? [{ h: 'Name', v: x => { const by = BY[got.get(x.roll)?.by]; return two(x.name, x.roll + (by ? { Scan: ', scanned', You: ', marked by you', Changed: ', changed' }[by] : '')); } }, { h: '', r: 1, v: x => el('span.pa', { role: 'group' }, pa(x, true), pa(x, false)) }] : [{ h: 'Roll number', v: x => x.roll, s: x => x.roll }, { h: 'Name', v: x => x.name, s: x => x.name }, { h: 'Marked by', v: x => el('span.mut', BY[got.get(x.roll)?.by] || ''), s: x => BY[got.get(x.roll)?.by] || null },
      { h: 'Present or absent', r: 1, s: x => (is(x) ? 1 : 0), v: x => el('span.pa', { role: 'group' }, pa(x, true), pa(x, false)) }] });
    function fill() {
      const n = s.students.filter(is).length, all = s.students.length, focus = main.contains(document.activeElement) && document.activeElement.dataset.k;
      slot.replaceChildren(group('Show', [['all', `All ${all}`], ['in', `Present ${n}`], ['out', `Absent ${all - n}`]], only, v => { only = memo.marks.only = v; fill(); })); t.filter(x => only === 'all' || is(x) === (only === 'in'));
      if (focus) main.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus();
      // It counts if anyone was present, unless someone decided otherwise. While requests wait, nobody can say yet that no one was.
      const counts = s.counts ?? n > 0, d = s.decided, say = (head, text, btn) => el('div.livebar.ask', el('i', { svg: 'box' }), el('div', el('b', head), el('p', text)), el('span.grow'), el('button.btn', { onclick: e => turn(true, e.currentTarget) }, btn)); away.hidden = live || !counts;
      note.replaceChildren(live || counts || (open && !d) ? '' : d ? say('This session is archived', `It does not count for anyone${s.took_out ? `, and the ${s.took_out === 1 ? 'student' : s.took_out + ' students'} who joined in it ${s.took_out === 1 ? 'is' : 'are'} out of the class` : ''}. Archived ${when(d.at)}.`, 'Restore') : say('Nobody was present', 'So this session does not count for anyone.', 'Count it anyway'));
    }
    const turn = async (on, b, out) => { const free = b ? spin(b) : () => {}; try { const r = await api(`/sessions/${id}/counts`, { body: { counts: on, out } }); toast(on ? 'This session counts for everyone' + (r.back ? `, and ${many(r.back, 'student')} ${r.back === 1 ? 'is' : 'are'} back` : '') : 'Session archived' + (r.out ? `, ${many(r.out, 'student')} removed` : ''), on ? null : { text: 'Undo', run: () => turn(true) }); await route(); } catch (x) { toast(x.message); free(); } };
    const away = el('button', { onclick: async () => {
      // Whoever joined in a session that was never this class's leaves with it.
      const n = s.joined, box = el('input', { type: 'checkbox' }), text = 'It stops counting for every student. Nothing is deleted, and you can restore it here at any time.'; box.checked = !!(s.joins && s.alone || s.by_scan && !s.joins && !s.students.some(x => is(x) && !s.fresh.includes(x.roll)));
      const yes = await ask('Archive this session?', n ? el('div', el('p.mut', { style: 'margin-top:.6rem' }, text), el('label.check', box, el('span', n === 1 ? 'Also remove the student who joined in it' : `Also remove the ${n} students who joined in it`))) : text, [{ text: 'Cancel', kind: 'soft' }, { text: 'Archive', run: () => ({ out: n > 0 && box.checked }) }]); if (yes) turn(false, null, yes.out);
    } }, { svg: 'box' }, 'Archive this session');
    bar.append(slot, t.search);
    main.replaceChildren(phone.matches ? navbar('#class=' + s.classroom, s.class, title, !live && el('a.pillbtn', { href: `/api/sessions/${id}/csv`, download: true, 'aria-label': 'Download this session' }, { svg: 'down' }, 'Download')) : el('a.link.back', { href: '#class=' + s.classroom }, { svg: 'left' }, s.class), el('div.title', el('div', el('h1', live ? title : nameSession(s, el('span', title), route)), el('p.mut', live ? [dot(), ` Started ${time(s.started_at)}${s.joins ? '. Everyone who scans joins the class' : ''}`] : s.started_at === s.ended_at ? `${day(s.started_at)}, ${time(s.started_at)}` : phone.matches ? `${day(s.started_at)}, ${time(s.started_at)} to ${time(s.ended_at)}` : `${day(s.started_at)}, started ${time(s.started_at)}, ended ${time(s.ended_at)}`)),
      el('div.tools', live ? [el('button.btn.warn', { onclick: () => end(s) }, 'End session'), el('button.btn', { onclick: async () => { if (phone.matches || await askScreen('Show QR here', () => true)) toScreen(id); } }, { svg: 'screen' }, 'Show QR here')] : !phone.matches && download(`/api/sessions/${id}/csv`, 'Download this session', 'Opens in Excel'))), reqs, note, bar, ...t.body,
    el('div.under', el('button', { onclick: () => history(id) }, { svg: 'clock' }, 'See every change'), away));
    requests(asks); fill(); let few = -1;
    // While it runs, this follows the classroom screen.
    if (live) follow(2000, async () => { if (waiting) return; const k = saves; try { const r = await api(`/sessions/${id}/live?from=9e15`); if (location.hash !== hash) return; if (r.ended) { at = null; return route(); } if (few !== r.asks.length) { few = r.asks.length; requests(); } if (r.size !== s.students.length) { s.students = (await api('/sessions/' + id)).students; t.set(s.students); } const next = JSON.stringify(r.marks); if (k !== saves || waiting || next === was) return; was = next; take(r.marks); fill(); } catch (x) { if (x.status === 404 && location.hash === hash) { toast('This session was discarded'); go('class=' + s.classroom); } } });
    else follow(20000, async () => { requests(); try { const n = await api('/sessions/' + id); if (location.hash === hash && !waiting && !busy() && JSON.stringify([n.marks, n.counts, n.name]) !== now()) route(); } catch {} });
  }
  async function end(s) {
    if (await ask('End this session?', 'The classroom screen closes and students can no longer scan. You can still correct attendance here.', [{ text: 'Cancel', kind: 'soft' }, { text: 'End session', kind: 'warn', value: true, run: () => api(`/sessions/${s.id}/end`, { method: 'POST' }).then(() => true) }])) { at = null; route(); }
  }
  async function history(id) {
    const h = await api(`/sessions/${id}/history`).catch(x => { toast(x.message); });
    if (h) ask('Every change to this session', el('div.scroll', { style: 'max-height:55vh;overflow:auto;margin-top:1rem' }, h.length ? h.map(x => el('p', { style: 'padding:.5rem 0;border-bottom:1px solid var(--line)' }, x.roll ? [el('b', `${x.name} (${x.roll})`), ': ', x.undo ? 'last mark undone' : x.present ? 'present' : 'absent'] : el('b', x.counts ? 'Session restored' : 'Session archived'), el('br'), el('span.mut', `${when(x.at)}, ${x.source === 'scan' ? 'scanned by the student' : x.source === 'admin' ? 'changed' : `by ${x.by}${x.on_projector ? ' on the projector' : ''}`}`))) : 'Nothing was marked.'), [{ text: 'Close' }]);
  }

  /* Create a class, then add its students */
  async function create() {
    // Joining by scanning works from anywhere, but a class list is usually on the laptop.
    if (phone.matches && !(await ask('Heads up!', el('div', el('p.headsup', { svg: 'people' }, el('span', el('b', 'Students can join by scanning,'), ' so you need no class list.')), el('p.mut', "Want to upload a class list instead? That's smoother on your laptop.")), [{ text: 'Go back', kind: 'soft' }, { text: 'Create here', value: true }]))) return;
    const name = el('input.field', { maxlength: 80, placeholder: 'Class name, such as DSA 2nd Year', 'aria-label': 'Class name', autocomplete: 'off' });
    const c = await ask('New class', el('div', el('p.mut', { style: 'margin:.6rem 0 1.2rem' }, 'Make one for each subject. Students can join by scanning.'), name, err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Create', run: async () => {
      if (!name.value.trim()) throw new Error('Give the class a name.');
      return api('/classrooms', { body: { name: name.value, students: [] } });
    } }]);
    if (c) { go('class=' + c.id); add({ ...c, students: [] }); }
  }
  // Before the first session, what comes next is shown. Later on, the students who were just added.
  const add = async c => { if (await Enroll.open(c)) { const held = c.sessions?.length ?? c.sessions; cheer = !held; want = { view: held ? 'students' : 'sessions' }; if (location.hash !== '#class=' + c.id) return go('class=' + c.id); at = null; route(); } };
  // A lecture marked on paper: its day and time, and who was there. Closing it by accident loses nothing until the page is left.
  const drafts = new Map();
  async function past(c) {
    if (!drafts.has(c.id)) drafts.set(c.id, { id: crypto.randomUUID(), day: '', time: '', in: new Set() }); const d = drafts.get(c.id), india = x => new Date(+new Date(x) + 5.5 * 36e5).toISOString().slice(0, 10);
    const date = el('input.field', { type: 'date', max: india(Date.now()), value: d.day }), at = el('input.field', { type: 'time', value: d.time }), said = el('p.mut.said', { 'aria-live': 'polite' }), bad = err(), all = el('button.btn.soft', { type: 'button', onclick: () => { const on = d.in.size < c.students.length; d.in = new Set(on ? c.students.map(s => s.roll) : []); draw(); } });
    const pa = (s, on) => el('button' + (on ? '.p' : '.a'), { type: 'button', 'data-k': s.roll + on, 'aria-label': `${s.name}: ${on ? 'present' : 'absent'}`, 'aria-pressed': String(d.in.has(s.roll) === on), onclick: () => { d.in[on ? 'add' : 'delete'](s.roll); draw(); } }, on ? 'P' : 'A'), both = s => el('span.pa', { role: 'group' }, pa(s, true), pa(s, false));
    const t = NT.table({ rows: c.students, place: phone.matches ? 'Search' : 'Name or roll number', none: 'No students here.', find: s => s.roll + ' ' + s.name, cols: phone.matches ? [{ h: 'Name', v: s => two(s.name, s.roll) }, { h: '', r: 1, v: both }] : [{ h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }, { h: 'Present or absent', r: 1, v: both }] }), q = t.search.querySelector('input');
    const also = () => { const n = d.day ? c.sessions.filter(s => india(s.started_at) === d.day).length : 0; return n ? `This class already has ${n === 1 ? 'a session' : n + ' sessions'} on that day.` : ''; };
    const draw = () => {
      const k = document.activeElement?.dataset?.k; t.redraw(); if (k) box.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus();
      bad.textContent = ''; said.textContent = also(); all.textContent = d.in.size < c.students.length ? 'Mark all present' : 'Mark all absent'; const b = box.closest('dialog')?.querySelector('[type=submit]'); if (b) b.textContent = d.in.size ? `Save, ${d.in.size} of ${c.students.length} present` : 'Save';
    };
    date.oninput = at.oninput = () => { d.day = date.value; d.time = at.value; bad.textContent = ''; said.textContent = also(); };
    // The end of a roll number and Enter marks that student present, as on the classroom computer.
    q.addEventListener('input', () => { said.textContent = also(); });
    q.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const v = q.value.trim(); if (!v) return; const ends = /^\d+$/.test(v) ? c.students.filter(s => +/(\d*)$/.exec(s.roll)[1] === +v) : [], hit = ends.length ? ends : t.shown(); if (hit.length !== 1) { said.textContent = hit.length ? 'More than one student matches. Choose from the list.' : 'Nobody matches.'; return; } d.in.add(hit[0].roll); q.value = ''; draw(); said.textContent = `${hit[0].name}: Present`; };
    const lab = (x, i) => el('label.lab', x, i), box = el('div.enroll.past', el('p.mut', { style: 'margin-top:.4rem' }, 'For a lecture you marked on paper. Everyone starts as absent.'), el('div.pair', lab('Date', date), lab('Time', at)), el('div.pickbar', t.search, all), said, ...t.body, bad);
    const asking = ask('Add past session', box, [{ text: 'Cancel', kind: 'soft' }, { text: 'Save', run: () => api(`/classrooms/${c.id}/past`, { body: { id: d.id, date: d.day, time: d.time, present: [...d.in] } }) }], 'tall'); draw();
    const r = await asking; if (r) { drafts.delete(c.id); toast('Session saved'); go('lecture=' + r.session); }
  }
  async function removeMany(c) {
    const set = new Set(), t = NT.table({ rows: c.students, place: 'Search name or roll number', find: s => s.roll + ' ' + s.name, cols: [{ h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }], pick: { set, key: s => s.roll, change: () => paint() } });
    const paint = () => { const b = box.closest('dialog').querySelector('[type=submit]'); b.textContent = set.size ? `Remove ${many(set.size, 'student')}` : 'Remove'; b.disabled = !set.size; };
    const box = el('div.enroll', el('p.mut', { style: 'margin-top:.4rem' }, 'They leave this class. Attendance already taken is kept.'), el('div.pickbar', t.search), ...t.body, err());
    const asking = ask('Remove students', box, [{ text: 'Cancel', kind: 'soft' }, { text: 'Remove', kind: 'warn', run: () => api(`/classrooms/${c.id}/students/remove`, { body: { rolls: [...set] } }) }], 'tall'); paint();
    const r = await asking; if (r) { toast(`${many(r.removed, 'student')} removed`); route(); }
  }
  async function remove(c, s) {
    if (await ask(`Remove ${s.name}?`, 'They leave this class. Attendance already taken is kept.', [{ text: 'Cancel', kind: 'soft' }, { text: 'Remove', kind: 'warn', value: true, run: () => api(`/classrooms/${c.id}/students/${s.roll}`, { method: 'DELETE' }).then(() => true) }])) route();
  }
  async function revoke(c, s, after) {
    const line = (k, v) => [el('dt', k), el('dd', v)];
    if (await ask(`${s.name}'s passkey`, el('div', el('p.mut', s.roll), el('dl', line('Set up on', when(s.passkey_at, { day: 'numeric', month: 'short', year: 'numeric' })), line('Last used', s.passkey_used ? when(s.passkey_used) : 'Never')),
      el('p.careful', el('b', 'Only revoke it if the student is standing in front of you'), ' with a new or reset phone. They are logged out, and set up the new phone with a code sent to their college email.')),
    [{ text: 'Cancel', kind: 'soft' }, { text: 'Revoke passkey', kind: 'warn', value: true, run: () => api(`/classrooms/${c.id}/students/${s.roll}/reset-passkey`, { method: 'POST' }).then(() => true) }])) { s.joined = false; after(); toast(`${s.name}: passkey revoked`); }
  }
  async function putAway(c) {
    const has = c.sessions.length;
    if (await ask(`${has ? 'Archive' : 'Delete'} ${c.name}?`, has ? 'It disappears from your list. Its attendance is kept.' : 'It has no sessions yet, so nothing else is lost.', [{ text: 'Cancel', kind: 'soft' }, { text: has ? 'Archive' : 'Delete', kind: 'warn', value: true, run: () => api('/classrooms/' + c.id, { method: 'DELETE' }).then(() => true) }])) { toast(has ? 'Class archived' : 'Class deleted', has ? { text: 'Undo', run: () => bring(c) } : null); location.hash = ''; }
  }
  const bring = async c => { try { await api(`/classrooms/${c.id}/restore`, { method: 'POST' }); toast(`${c.name} is back`); location.hash === '#class=' + c.id ? route() : go('class=' + c.id); } catch (x) { toast(x.message); } };
  async function archive() {
    let l; try { l = await api('/classrooms/archived'); } catch (x) { return toast(x.message); }
    const box = el('div.lines', { style: 'margin-top:1rem' }, l.map(c => el('div', el('span', c.name, el('small', many(c.sessions, 'session'))), el('button.btn.soft', { type: 'button', onclick: () => { box.closest('dialog').shut(); bring(c); } }, 'Restore'))));
    ask('Archived classes', l.length ? box : 'There are none.', [{ text: 'Close' }]);
  }

  /* Projector password: always in view here, and never on a screen the class is looking at */
  let pc = {};
  // After "Yes, start here" this screen is on the projector, so the password stays covered
  // for 4 hours, the longest a session runs, or until Show is pressed.
  const covered = () => { const c = NT.saved('nt-cover'); return Number(c) > Date.now() ? 'Covered because you started a session on this screen.' : ''; };
  const cover = v => { NT.saved('nt-cover', v); paintPc(); };
  const toScreen = id => { if (!phone.matches) cover(String(Date.now() + 4 * 3600e3)); location.assign('/projector#' + id); };
  // Set as text, exactly as it was typed.
  const secret = n => { const hid = covered(); n.textContent = hid ? '••••••••' : pc.password; if (hid) n.setAttribute('aria-label', 'Hidden'); return n; };
  function paintPc() {
    if (pc.set === undefined) return;
    const box = $('#pw'), why = covered(), n = pc.screens.length, key = JSON.stringify([pc, why]); if (key === box.key) return; box.key = key; box.hidden = false; box.classList.toggle('below', !!(why || (pc.password && n))); /* on a phone the line under the password needs the whole width */
    const link = (text, run) => el('button', { type: 'button', onclick: run }, text), top = (...links) => el('span.of', 'Projector password', el('span', links)), say = (text, btn) => box.replaceChildren(top(), el('p', text), el('button.btn', { type: 'button', onclick: password }, btn));
    if (!pc.set) return say('You type it on the classroom PC to take attendance. It stays visible here.', 'Set password');
    if (!pc.password) return say("It can't be shown here yet. Enter it once more, or choose a new one.", 'Enter password');
    box.replaceChildren(top(link('Change', password)), secret(el('b.secret')),
      el('div.of', el('p', why || (n ? [dot(), ` Signed in on ${many(n, 'PC')}. `, link('Sign out there', signOutPcs)] : 'Remember it!')), why && link('Show', () => cover(null))));
  }
  const code = async () => { pc = await api('/projector-password'); paintPc(); };
  const signOutPcs = async () => { try { await api('/projector-signout', { method: 'POST' }); toast('Signed out of every classroom PC'); await code(); } catch (x) { toast(x.message); } };
  addEventListener('storage', e => { if (e.key === 'nt-cover') paintPc(); });
  async function password() {
    const i = el('input.field', { type: covered() ? 'password' : 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 64, placeholder: 'At least 8 characters', 'aria-label': 'Projector password' });
    const r = await ask(pc.set ? 'Change projector password' : 'Set a projector password', el('div', el('p.mut', { style: 'margin:.6rem 0 1rem' }, "You type this on the classroom PC, and it stays visible on your dashboard. Don't use a password you have anywhere else, or one students could guess."), i,
      el('p.mut', { style: 'margin-top:.6rem' }, `Capital letters don't matter.${pc.set && pc.screens.length ? ' A new password signs out classroom PCs.' : ''}`), err()), [{ text: 'Cancel', kind: 'soft' }, { text: 'Save', run: () => api('/projector-password', { body: { password: i.value } }) }]);
    if (!r) return; toast(r.signed_out ? `Password saved, and ${many(r.signed_out, 'PC')} signed out` : 'Projector password saved');
    await code().catch(() => {}); if ($('.how')) route();
  }
  /* The walkthrough opens by itself on a professor's first visit, on a laptop, until it is finished or skipped.
     Its files are only fetched for that, or when How it works is pressed. */
  let shown = false, files, greeted; const unseen = () => NT.saved('nt-tour') !== 'done';
  const load = n => new Promise((ok, no) => { n.onload = ok; n.onerror = () => { n.remove(); no(new Error("The walkthrough didn't load. Check the internet and try again.")); }; document.head.append(n); });
  const tour = () => (files ||= Promise.all([load(el('link', { rel: 'stylesheet', href: '/css/tour.css' })), load(el('script', { src: '/js/example.js' })).then(() => load(el('script', { src: '/js/tour.js' })))]).catch(e => { files = null; throw e; }));
  const guide = async from => { await tour(); Tour.open({ me, has: () => ({ classes: rooms.length > 0, password: !!pc.set }), home: async () => { if (!location.hash) return; location.hash = ''; for (let i = 0; i < 40 && !$('#side').classList.contains('at-home'); i++) await new Promise(r => setTimeout(r, 25)); } }, from); };
  // A phone gets its own first steps instead: pointers on the buttons of this page, each shown once.
  let small; const firstSteps = () => (small ||= Promise.all([load(el('link', { rel: 'stylesheet', href: '/css/guide.css' })), load(el('script', { src: '/js/guide.js' }))]).catch(e => { small = null; throw e; }));
  const hints = async page => { const s = NT.saved('nt-hints') || ''; if (s === 'all' || (page === 'home' && !unseen() && !s) || document.querySelector('#main .tools .warn,#main .tools a.sky')) return; await firstSteps(); await Guide.show(page); };
  const again = () => { shown = true; guide(0).catch(x => toast(x.message)); }, howBtn = () => el('button', { type: 'button', onclick: async e => { const free = NT.spin(e.currentTarget); try { await firstSteps(); Guide.again(); } catch (x) { toast(x.message); } finally { free(); } } }, { svg: 'cap' }, 'How it works');
  $('#guide i').innerHTML = icon('cap'); $('#guide').onclick = again;
  // The first time on a phone: everything works here too, but the laptop is the better place.
  const onPhone = async () => {
    if (!phone.matches || NT.saved('nt-phone') === 'seen') return;
    await ask('For a better experience, log in on your laptop', el('div', el('div.tolap', { svg: 'screen' }, el('span', 'On your laptop, open', el('b', location.host), 'and log in with the same email.')), el('p.lead', 'You can still do everything on this phone.')), [{ text: 'Continue on phone', value: true }], 'first');
    NT.saved('nt-phone', 'seen');
  };
  phone.addEventListener('change', () => { at = null; trail.length = 0; route(); });
  /* Side panel */
  const shutDrawer = () => { $('#side').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); };
  $('#burger').innerHTML = icon('menu'); $('#burger').onclick = () => $('#burger').setAttribute('aria-expanded', String($('#side').classList.toggle('open')));
  $('#home i').innerHTML = icon('home'); $('#new i').innerHTML = icon('plus'); $('#new').onclick = () => create(); $('#out').innerHTML = icon('out');
  $('#out').onclick = async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.replace('/'); };
  window.onhashchange = route;
  const booted = NT.loading(main);
  api('/me').then(({ user }) => { booted(); if (user?.role !== 'professor') return location.replace('/'); me = user; NT.saved('nt-projector', null); $('#me').textContent = me.name; $('#me').title = me.email; known = code().catch(() => {}); greeted = onPhone(); if (phone.matches) firstSteps().catch(() => {}); else if (unseen()) tour().catch(() => {}); route(); setInterval(() => { if (!document.hidden) { code().catch(() => {}); side().catch(() => {}); } }, 20000); }, x => { booted(); main.replaceChildren(NT.nothing('x', "Can't connect", x.message, el('button.btn', { onclick: () => location.reload() }, 'Try again'))); });
})();
