// The pretend server behind the example pages. It stands in front of the real page and answers every request here, so nothing
// reaches NTProxy. Everyone in it is made up. A refresh starts it afresh.
(() => {
  const ROLE = document.currentScript.dataset.as, real = sessionStorage, KEY = 'nt-demo', DAY = 864e5, MIN = 6e4, LIVE = 10 * MIN, lib = window.LIB, min = 75;
  // The example leaves no trace: only the light or dark choice is read, and what the page wants to remember lasts until it closes.
  const theme = (() => { try { return localStorage.getItem('nt-theme'); } catch { return null; } })();
  // The professor's walkthrough opens every time the example does, but not again on the way back from the projector screen.
  const again = performance.getEntriesByType?.('navigation')[0]?.type === 'reload', BACK = 'nt-demo-back', back = Date.now() - (real.getItem(BACK) || 0) < 9000, guided = ROLE === 'professor' && (again || !back);
  real.removeItem(BACK); if (ROLE === 'projector') addEventListener('pagehide', () => real.setItem(BACK, Date.now()));
  for (const store of ['localStorage', 'sessionStorage']) { const m = new Map([['nt-theme', theme], ['nt-installed', '1'], ['nt-tour', guided ? 'again' : 'done'], ['nt-hints', guided ? 'new' : 'all'], ['nt-phone', guided ? null : 'seen'], ['nt-projector-app', '1']]); Object.defineProperty(window, store, { value: { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } } }); }
  const own = (o, k, value) => Object.defineProperty(o, k, { value, configurable: true });
  own(navigator, 'serviceWorker', undefined); addEventListener('beforeinstallprompt', e => { e.preventDefault(); e.stopImmediatePropagation(); });
  const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), iso = t => new Date(t).toISOString();
  const fail = (status, error, code) => { throw { status, error, code }; };

  /* The made-up college */
  function make() {
    let seed = 20270104; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const first = 'Aarav Meera Yash Kavya Om Ritika Rohan Sneha Nikhil Neha Tejas Isha Dev Ananya Harsh Pooja Arjun Diya Karan Riya Vivek Simran Aditya Tanvi Kabir Naina Manav Zoya Parag Leela'.split(' '), last = 'Shah Joshi Verma Gupta Jain Rao Desai Bhatt Mishra Thakkar Kulkarni Reddy Patel Nair Mehta Iyer Singh Kapoor Malhotra Sinha Tiwari Kaur Bose Pillai Menon Dutta Chauhan Khan Solanki Naik'.split(' ');
    const people = Array.from({ length: 60 }, (_, i) => { const cs = i < 36, n = String(cs ? i + 1 : i - 35).padStart(2, '0'), roll = `UI27${cs ? 'CS' : 'EC'}${n}`; return { id: i + 1, roll, name: `${first[i % 30]} ${last[(i < 30 ? i : i * 7 + 4) % 30]}`, email: roll.toLowerCase() + '@example.com', admission_year: 2027, program: 'B.Tech', branch: cs ? 'CSE' : 'ECE', specialization: null, active: true, key: [8, 21, 40].includes(i) ? null : Date.now() - (30 + i % 6) * DAY - i * 7 * MIN, used: Date.now() - (i % 5 + 1) * 5 * 36e5, luck: i % 9 === 5 ? .58 : i % 13 === 7 ? .7 : .84 + .15 * rnd() }; });
    const cs = people.slice(0, 36), ec = people.slice(36), roll = l => l.map(p => p.roll), D = { people, classes: [], sessions: [], next: 100, password: 'purple lamp 42', in: false, screens: [], resets: [], turns: [],
      professors: ['Dr. Kavita Rao', 'Dr. Sameer Bakshi', 'Dr. Leena Mathew'].map((name, i) => ({ id: i + 1, name, email: `professor${i + 1}@example.com`, active: true })), staff: [{ id: 1, name: 'Vikram Shetty', email: 'office@example.com', active: true }] };
    const room = (id, name, professor, rolls, n, days, hour, archived) => {
      D.classes.push({ id, name, professor, rolls, archived: archived ? Date.now() - 9 * DAY : null }); const held = [];
      for (let d = 1; held.length < n; d++) { const t = new Date(Date.now() - (d + (archived ? 12 : 0)) * DAY); if (days.includes(t.getDay())) held.push(new Date(t.getFullYear(), t.getMonth(), t.getDate(), hour, 5).getTime()); }
      held.reverse().forEach((at, k) => { const m = {}; rolls.forEach((r, i) => { const p = people.find(x => x.roll === r), me = r === 'UI27CS01' ? id === 2 || ![2, 6, 9, 11].slice(0, id === 4 ? 4 : 2).includes(k) : rnd() < p.luck; if (me) m[r] = [1, i % 17 === 11 && k % 4 === 1 ? 'p' : 's', at + 2e4 + Math.floor(rnd() * 24e4)]; });
        D.sessions.push({ id: uuid(D.next++), room: id, name: k === n - 2 && id === 1 ? 'Linked lists lab' : null, at, end: at + 6 * MIN, closes: at + LIVE, counts: null, turn: null, rolls: [...rolls], m, log: [] }); });
    };
    room(1, 'Data Structures CSE', 1, roll(cs), 14, [1, 3, 5], 10); room(2, 'Computer Networks CSE', 1, roll(cs), 11, [2, 4], 11); room(3, 'Digital Electronics ECE', 1, roll(ec), 9, [1, 4], 14);
    room(4, 'Discrete Mathematics', 2, roll(people), 12, [2, 3, 5], 9); room(5, 'Signals and Systems', 3, roll(ec), 8, [2, 5], 15); room(6, 'C Programming Lab', 1, roll(cs), 5, [3], 16, true);
    const ask = (i, ago, status, x = {}) => D.resets.push({ id: D.resets.length + 1, student: people[i].id, at: Date.now() - ago, status, ...x });
    ask(10, 40 * MIN, 'pending'); ask(44, 5 * 36e5, 'pending'); ask(17, 3 * DAY, 'approved', { done: 3 * DAY - 36e5, who: 'Vikram Shetty' }); ask(26, 6 * DAY, 'approved', { done: 6 * DAY, who: 'Dr. Kavita Rao', prof: true }); for (const r of D.resets) if (r.done) r.done = Date.now() - r.done;
    const s = D.sessions.find(s => s.room === 4 && s.end), who = s.rolls.find(r => !s.m[r]); mark(s, { id: uuid(9), roll: who, present: true }, 'a', 'Was present, the phone had no battery', D.staff[0].name, s.at + 5 * 36e5);
    return D;
  }
  const pair = ['professor', 'projector'].includes(ROLE);
  // The dashboard and the projector screen belong together, so going from one to the other keeps what was done.
  let D = null; if (pair && !again) try { D = JSON.parse(real.getItem(KEY)); } catch {} D ||= make(); const save = () => { if (pair) try { real.setItem(KEY, JSON.stringify(D)); } catch {} };

  /* The same rules as the server */
  const person = r => D.people.find(p => p.roll === r), klass = id => D.classes.find(c => c.id === +id) || fail(404, 'Classroom not found.'), session = id => D.sessions.find(s => s.id === id) || fail(404, 'This session is not open here.', 'gone');
  const boss = c => D.professors.find(p => p.id === c.professor).name, here = s => Object.values(s.m).filter(m => m[0]).length, counted = s => !!s.end && (s.counts ?? here(s) > 0), of = c => D.sessions.filter(s => s.room === c.id).sort((a, b) => a.at - b.at);
  const mine = () => D.classes.filter(c => c.professor === 1 && !c.archived).sort((a, b) => a.name.localeCompare(b.name)), batch = c => lib.blend([...new Map(c.rolls.map(person).map(p => [p.branch + p.admission_year, { program: p.program, branch: p.branch, specialization: p.specialization, year: p.admission_year }])).values()]);
  const records = c => { const l = of(c).filter(counted); return [...c.rolls].sort().map(r => { const at = l.filter(s => s.rolls.includes(r)); return { classroom: c.id, roll: r, name: person(r).name, held: at.length, present: at.filter(s => s.m[r]?.[0]).length }; }); };
  const marks = s => Object.entries(s.m).sort((a, b) => b[1][2] - a[1][2]).map(([r, m]) => [r, m[0], m[1]]), row = s => ({ id: s.id, name: s.name, started_at: iso(s.at), ended_at: s.end && iso(s.end), counted: counted(s), archived: s.counts === false, total: s.rolls.length, present: here(s), by_hand: Object.values(s.m).filter(m => m[0] && m[1] !== 's').length });
  const spare = (p, h) => { const over = 100 * p - min * h; return over >= 0 ? Math.floor(over / min) : -Math.ceil(-over / (100 - min)); };
  function mark(s, x, by, why, who, at = Date.now()) {
    const was = s.m[x.roll] || null, undone = x.undoes && s.log.find(l => l.id === x.undoes); if (!s.rolls.includes(x.roll)) return;
    if (was && !s.log.some(l => l.roll === x.roll)) s.log.push({ roll: x.roll, p: was[0], by: was[1], at: was[2], who: 'Dr. Kavita Rao' }); // the first one stays in the history
    if (x.undoes) { if (!undone) return; if (undone.was) s.m[x.roll] = undone.was; else delete s.m[x.roll]; } else s.m[x.roll] = [x.present ? 1 : 0, by, at];
    s.log.push({ id: x.id, roll: x.roll, p: x.present ? 1 : 0, by, at, was, why, who: who || 'Dr. Kavita Rao', undo: !!x.undoes, screen: ROLE === 'projector' });
  }
  // The pretend class scans one after another while a session runs, and a few phones never do.
  function scans() {
    const now = Date.now(); let any = false;
    for (const s of D.sessions) if (!s.end) {
      const come = s.rolls.map((r, i) => [(i * 17) % (s.rolls.length + 7), r, i]).filter(x => x[2] % 11 !== 6).sort((a, b) => a[0] - b[0]), n = Math.floor((now - s.at - 1500) / 330);
      come.slice(0, Math.max(0, n)).forEach(([, r], i) => { const at = s.at + 1500 + (i + 1) * 330; if (!s.m[r] && !s.log.some(l => l.roll === r) && at < s.closes) { s.m[r] = [1, 's', at]; any = true; } });
    }
    if (any) save();
  }
  const add = (c, list) => { const fresh = list.filter(r => !c.rolls.includes(r)); c.rolls.push(...fresh); const l = of(c).find(s => !s.end); if (l) l.rolls = [...new Set([...l.rolls, ...fresh])].sort(); return fresh.length; };
  // In a real sheet nobody is on this made-up list, so whoever it names joins the example. It never leaves this browser.
  const know = l => l.forEach(s => { if (!person(s.roll)) { const y = /^\D+(\d\d)(\D+)/.exec(s.roll); D.people.push({ id: 1e3 + D.people.length, roll: s.roll, name: s.name || s.roll, email: s.roll.toLowerCase() + '@example.com', admission_year: 2000 + +y[1], program: 'B.Tech', branch: { CS: 'CSE', EC: 'ECE' }[y[2]] || y[2], specialization: null, active: true, key: null }); } });
  const listed = r => { const p = person(r); return { roll: p.roll, name: p.name, batch: `${p.program} ${p.branch}, ${p.admission_year}` }; }, rolls = l => (l || []).map(x => x.roll || x);
  const student = p => { const { key, used, luck, ...x } = p; return { ...x, ready: !!key }; }, record = r => D.classes.filter(c => c.rolls.includes(r)).map(c => { const x = records(c).find(x => x.roll === r); return { c, held: x.held, present: x.present }; });
  const ME = 'UI27CS01', who = { professor: () => D.professors[0], projector: () => (D.in ? D.professors[0] : null), student: () => person(ME), admin: () => D.staff[0] }[ROLE], LIST = { students: () => D.people, professors: () => D.professors, admins: () => D.staff };
  let scanned = null; const began = Date.now() - 2 * MIN; // the student's own scan

  const API = [
    ['GET', '/me', () => { const u = who(); return { user: u && { role: ROLE === 'projector' ? 'professor' : ROLE, name: u.name, email: u.email, roll: u.roll, kind: ROLE === 'projector' ? 'projector' : 'full' } }; }],
    ['POST', '/logout', () => { D.in = false; return { ok: true }; }], ['POST', '/stay', () => ({ ok: true })],
    ['POST', '/projector', b => { if (!String(b.password || '').trim()) fail(400, 'Type anything. Every password works in this example.'); D.in = true; return { name: who().name }; }],
    ['POST', '/code', b => ({ request: 'example', email: b.email || 'you@example.com', digits: 4 })], ['POST', '/code/verify', () => { D.in = true; return { role: 'professor', next: 'home' }; }],
    // Classes
    ['GET', '/classrooms', () => mine().map(c => { const l = of(c); return { id: c.id, name: c.name, students: c.rolls.length, live: l.find(s => !s.end)?.id || null, last: l.length ? iso(l.at(-1).at) : null }; })],
    ['GET', '/classrooms/archived', () => D.classes.filter(c => c.professor === 1 && c.archived).map(c => ({ id: c.id, name: c.name, sessions: of(c).length }))],
    ['GET', '/overview', () => { const l = mine(), people = l.flatMap(records), low = people.filter(p => 100 * p.present < min * p.held), sum = (a, k) => a.reduce((n, p) => n + p[k], 0), all = l.flatMap(c => of(c).map((s, i) => ({ ...row(s), classroom: c.id, class: c.name, nth: i + 1 })));
      return { min, archived: D.classes.filter(c => c.professor === 1 && c.archived).length, students: new Set(people.map(p => p.roll)).size, low: new Set(low.map(p => p.roll)).size, sessions: all.sort((a, b) => !!a.ended_at - !!b.ended_at || (a.started_at < b.started_at ? 1 : -1)).slice(0, 4),
        classes: l.map(c => { const p = people.filter(x => x.classroom === c.id), h = of(c).filter(counted); return { id: c.id, name: c.name, sessions: h.length, batch: batch(c), students: p.length, held: sum(p, 'held'), present: sum(p, 'present'), low: low.filter(x => x.classroom === c.id).length, recent: h.slice(-10).map(row) }; }), lowest: low.sort((a, b) => a.present / a.held - b.present / b.held).slice(0, 4) }; }],
    ['POST', '/classrooms', b => { const name = String(b.name || '').trim() || fail(400, 'Give the class a name.'), c = { id: D.next++, name, professor: 1, rolls: [], archived: null }; D.classes.push(c); return { id: c.id, name }; }],
    ['GET', '/classrooms/:id', (b, id) => { const c = klass(id); return { id: c.id, name: c.name, professor: boss(c), archived: !!c.archived, batch: batch(c), min, sessions: of(c).reverse().map(row), students: records(c).map(({ classroom, ...s }) => { const p = person(s.roll); return { ...s, joined: !!p.key, passkey_at: p.key && iso(p.key), passkey_used: p.key && p.used ? iso(p.used) : null }; }) }; }],
    ['GET', '/classrooms/:id/students/:roll', (b, id, r) => { const c = klass(id), p = person(r); return { roll: r, name: p.name, email: p.email, joined: !!p.key, sessions: of(c).filter(s => counted(s) && s.rolls.includes(r)).reverse().map(s => seen(s, r)) }; }],
    ['PATCH', '/classrooms/:id', (b, id) => { const c = klass(id); roomTold(c, 'Renamed class', 'Now ' + b.name); c.name = b.name; return { ok: true }; }],
    ['POST', '/classrooms/:id/students', (b, id) => { const c = klass(id), l = rolls(b.rolls).filter(person), added = add(c, l); if (added) roomTold(c, 'Added to class', l.join(', ')); return { added, unknown: [] }; }],
    ['PUT', '/classrooms/:id/students', (b, id) => { const c = klass(id), l = rolls(b.students), was = c.rolls.length; c.rolls = c.rolls.filter(r => l.includes(r)); const removed = was - c.rolls.length; return { added: add(c, l), removed }; }],
    ['POST', '/classrooms/:id/students/remove', (b, id) => { const c = klass(id), n = c.rolls.length; c.rolls = c.rolls.filter(r => !b.rolls.includes(r)); return { removed: n - c.rolls.length }; }],
    ['DELETE', '/classrooms/:id/students/:roll', (b, id, r) => { const c = klass(id); c.rolls = c.rolls.filter(x => x !== r); roomTold(c, 'Removed from class', r); return { ok: true }; }],
    ['POST', '/classrooms/:id/students/:roll/reset-passkey', (b, id, r) => { person(r).key = null; return { ok: true }; }],
    ['DELETE', '/classrooms/:id', (b, id) => { const c = klass(id), l = of(c); if (l.some(s => !s.end)) fail(409, 'End the session that is running first.'); if (l.length || ROLE === 'admin') { c.archived = Date.now(); roomTold(c, 'Archived class'); } else D.classes = D.classes.filter(x => x !== c); return { deleted: !c.archived }; }],
    ['POST', '/classrooms/:id/restore', (b, id) => { klass(id).archived = null; roomTold(klass(id), 'Restored class'); return { ok: true }; }],
    ['POST', '/class-list/check', b => { const got = lib.readClassList(b.csv); if (got.error) fail(400, got.error, 'file'); know(got.students); return { students: got.students.map(s => listed(s.roll)), unknown: [], problems: got.problems }; }],
    ['GET', '/college-list', () => D.people.map(p => listed(p.roll))],
    // Sessions
    ['POST', '/classrooms/:id/start', (b, id) => { const c = klass(id); if (!c.rolls.length) fail(400, 'Add students to this classroom first.'); let s = of(c).find(s => !s.end); if (!s) D.sessions.push(s = { id: uuid(D.next++), room: c.id, name: null, at: Date.now(), end: null, closes: Date.now() + LIVE, counts: null, turn: null, rolls: [...c.rolls].sort(), m: {}, log: [] }); return { session: s.id }; }],
    ['POST', '/classrooms/:id/past', (b, id) => { const c = klass(id), at = Date.parse(`${b.date}T${b.time}:00+05:30`), odd = b.present.filter(r => !c.rolls.includes(r)), staff = ROLE === 'admin'; if (staff && String(b.reason || '').trim().length < 3) fail(400, 'Write a short reason. The professor will see it.'); if (isNaN(at)) fail(400, 'Choose the date and time of the lecture.'); if (at > Date.now()) fail(400, 'This time has not come yet.'); if (!b.present.length) fail(400, 'Mark at least one student present.'); if (odd.length) fail(400, `Not in this class: ${odd.join(', ')}.`); const s = { id: b.id, room: c.id, name: null, at, end: at, closes: at, counts: null, turn: null, rolls: [...c.rolls].sort(), m: {}, log: [] }; D.sessions.push(s); D.sessions.sort((x, y) => x.at - y.at); for (const roll of b.present) mark(s, { id: crypto.randomUUID(), roll, present: true }, staff ? 'a' : 'p', b.reason, who().name); return { session: s.id }; }],
    ['GET', '/sessions/:id', (b, id) => { const s = session(id), c = klass(s.room); return { id, name: s.name, nth: of(c).indexOf(s) + 1, class: c.name, classroom: c.id, professor: boss(c), started_at: iso(s.at), ended_at: s.end && iso(s.end), now: Date.now(), counts: s.counts, decided: s.counts === null ? null : s.turn, students: s.rolls.map(r => ({ roll: r, name: person(r).name })), marks: marks(s) }; }],
    ['GET', '/sessions/:id/live', (b, id, q) => { const s = session(id), now = Date.now(), open = !s.end && now < s.closes, first = Math.floor(now / 1500), codes = [], qr = typeof EXAMPLE === 'object' ? EXAMPLE.qr : []; if (open && qr.length) for (let n = Math.max(first, Math.min(+q.get('from') || 0, first + 21)); n <= first + 20; n++) codes.push({ n, in: n * 1500 - now, ...qr[n % qr.length] }); return { now, ended: !!s.end, name: s.name, class: klass(s.room).name, marks: marks(s), size: s.rolls.length, closes_in: open ? s.closes - now : 0, codes }; }],
    ['POST', '/sessions/:id/marks', (b, id) => { const s = session(id), staff = ROLE === 'admin'; if (staff && String(b.reason || '').trim().length < 3) fail(400, 'Write a short reason. The professor will see it.'); for (const m of b.marks) mark(s, m, staff ? 'a' : 'p', b.reason, who()?.name); return { marks: marks(s), missing: [] }; }],
    ['POST', '/sessions/:id/everyone', (b, id) => { const s = session(id), all = s.rolls.filter(r => !s.m[r]).map(roll => ({ id: crypto.randomUUID(), roll })); if (!String(b.password || '').trim()) fail(400, 'Type anything. Every password works in this example.', 'wrong'); all.forEach(a => mark(s, { ...a, present: true }, 'p')); return { all, marks: marks(s) }; }],
    ['POST', '/sessions/:id/extend', (b, id) => { const s = session(id), now = Date.now(); if (s.closes - now > 3 * MIN) fail(409, 'You can add 5 minutes when 3 or less are left.'); s.closes = Math.max(s.closes, now) + 5 * MIN; return { closes_in: s.closes - now }; }],
    ['POST', '/sessions/:id/end', (b, id) => { const s = session(id); s.end ||= Date.now(); return { total: s.rolls.length, present: here(s) }; }],
    ['POST', '/sessions/:id/counts', (b, id) => { const s = session(id); if (ROLE === 'admin' && String(b.reason || '').trim().length < 3) fail(400, 'Write a short reason. The professor will see it.'); s.counts = !b.counts ? false : here(s) ? null : true; s.turn = { counts: b.counts, source: ROLE, reason: b.reason || null, at: iso(Date.now()), by: who().name }; D.turns.push({ ...s.turn, session: s.id }); return { ok: true }; }],
    ['PATCH', '/sessions/:id', (b, id) => { session(id).name = String(b.name || '').trim() || null; return { ok: true }; }],
    ['DELETE', '/sessions/:id', (b, id) => { const s = session(id); if (Object.keys(s.m).length || s.log.length) fail(409, "This session has attendance, so it can't be discarded.", 'has-marks'); D.sessions = D.sessions.filter(x => x !== s); return { ok: true }; }],
    ['GET', '/sessions/:id/history', (b, id) => { const s = session(id), long = { s: 'scan', p: 'professor', a: 'admin' }, had = new Set(s.log.map(l => l.roll)); return [...D.turns.filter(t => t.session === id), ...s.log.map(l => ({ roll: l.roll, name: person(l.roll).name, present: !!l.p, source: long[l.by], on_projector: !!l.screen, reason: l.why, at: iso(l.at), undo: !!l.undo, by: l.who })), ...Object.entries(s.m).filter(([r]) => !had.has(r)).map(([r, m]) => ({ roll: r, name: person(r).name, present: !!m[0], source: long[m[1]], at: iso(m[2]), by: boss(klass(s.room)) }))].sort((a, b) => (a.at < b.at ? 1 : -1)); }],
    ['GET', '/projector-password', () => ({ set: !!D.password, password: D.password, screens: [] })], ['POST', '/projector-signout', () => ({ signed_out: 0 })],
    ['POST', '/projector-password', b => { const p = String(b.password || '').trim(); if (p.length < 8) fail(400, 'Use at least 8 characters.', 'weak'); D.password = p; return { signed_out: 0 }; }],
    // The student's own
    ['POST', '/scan', () => { const c = klass(1), was = scanned; scanned ||= Date.now(); return { result: was ? 'already' : 'present', class: c.name, professor: boss(c), session: uuid(1), room: 1, name: person(ME).name, roll: ME, at: iso(scanned), by: 'scan' }; }],
    ['POST', '/report', () => ({ ok: true })],
    ['GET', '/my/now', () => [{ name: klass(1).name, present: !!scanned, open: true }]],
    ['GET', '/my/classes', () => record(ME).filter(x => !x.c.archived).map(({ c, held, present }) => { const n = scanned && c.id === 1 ? 1 : 0; return { id: c.id, name: c.name, professor: boss(c), held: held + n, present: present + n, spare: spare(present + n, held + n), min }; }).sort((a, b) => a.name.localeCompare(b.name))],
    ['GET', '/my/classes/:id', (b, id) => [...(scanned && +id === 1 ? [{ id: uuid(1), name: null, started_at: iso(began), present: true, source: 'scan', marked_at: iso(scanned) }] : []), ...of(klass(id)).filter(s => counted(s) && s.rolls.includes(ME)).reverse().map(s => seen(s, ME))]],
    // The office
    ['GET', '/admin/overview', () => { const l = lectures(), on = D.people.filter(p => p.active); return { students: on.length, students_ready: on.filter(p => p.key).length, professors: D.professors.filter(p => p.active).length, classrooms: D.classes.filter(c => !c.archived).length, lectures: l.length, resets: D.resets.filter(r => r.status === 'pending').length, reports: 2 - (D.done || []).length, waiting: D.resets.filter(r => r.status === 'pending').map(r => { const p = D.people.find(p => p.id === r.student); return { id: r.id, created_at: iso(r.at), student: p.id, name: p.name, roll: p.roll, asked: D.resets.filter(x => x.student === p.id).length }; }), live: l.filter(s => !s.ended_at), latest: l.filter(s => s.counted).slice(0, 6) }; }],
    ['GET', '/admin/classrooms', () => rooms()],
    ['GET', '/admin/lectures', () => lectures()],
    ['GET', '/admin/reports', (b, q) => { const x = (id, r, text, page, last = []) => { const p = D.people[r]; return { id, at: iso(Date.now() - id * 47 * MIN), text, page, role: 'student', user_id: p.id, name: p.name, roll: p.roll, email: p.email, details: { ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140.0.0.0', size: '360x740', app: true, last } }; }, done = D.done || [], show = l => l.filter(r => done.includes(r.id) === /done/.test(location.hash));
      return { typed: show([x(1, 4, 'I scanned two times but it says the code has changed.', '/student', ['10:14:02 POST /scan: That code has changed'])]), noted: show([x(2, 7, 'Camera not allowed', '/student'), x(3, 11, 'Camera not allowed', '/student')]) }; }],
    ['POST', '/admin/reports', b => { D.done = b.done ? [...(D.done || []), ...b.ids] : (D.done || []).filter(i => !b.ids.includes(i)); return { ok: true }; }],
    ['GET', '/admin/history', () => [...D.sessions.flatMap(s => { const at = `${klass(s.room).name}, ${NT.when(s.at)}`, link = 'lectures=' + s.id; return [...s.log.filter(l => l.by === 'a').map(l => ({ at: iso(l.at), by: l.who, type: 'attendance', what: l.p ? 'Marked present' : 'Marked absent', about: `${l.roll}, ${at}`, detail: l.why, link })), ...D.turns.filter(t => t.session === s.id).map(t => ({ at: t.at, by: t.by, type: 'sessions', what: t.counts ? 'Restored session' : 'Archived session', about: at, detail: t.reason, link }))]; }),
      ...D.resets.filter(r => r.done).map(r => { const p = D.people.find(p => p.id === r.student); return { at: iso(r.done), by: r.who, professor: !!r.prof, type: 'passkeys', what: r.direct || r.prof ? 'Reset passkey' : r.status === 'approved' ? 'Approved reset' : 'Rejected reset', about: `${p.name}, ${p.roll}`, detail: null, link: 'students=' + p.id }; }), ...(D.notes || [])].sort((a, b) => (a.at < b.at ? 1 : -1))],
    ['GET', '/admin/people/professors/:id', (b, id) => { const p = D.professors.find(p => p.id === +id) || fail(404, 'This professor is not on the list.'), l = lectures().filter(s => s.professor_id === p.id); return { ...p, ...worked(p), held: l.length, classes: rooms().filter(c => c.professor_id === p.id), sessions: l.slice(0, 8) }; }],
    ['POST', '/admin/students/check', b => { const got = b.roll != null ? { students: lib.ROLL.test(lib.clean(b.roll)) ? [{ roll: lib.clean(b.roll), name: '' }] : [], problems: [] } : lib.readClassList(b.csv); if (got.error) fail(400, got.error, 'file'); return { fresh: got.students.filter(s => !person(s.roll)).map(guess), here: got.students.map(s => person(s.roll)).filter(Boolean).map(student), problems: got.problems }; }],
    ['POST', '/admin/students/add', b => { const l = b.students.filter(s => !person(s.roll)).map(guess); for (const { sure, ...s } of l) D.people.push({ ...s, id: D.next++, active: true, key: null }); if (l.length) told('people', l.length === 1 ? 'Added student' : 'Added students', l.length === 1 ? l[0].roll : l.length + ' students'); return { added: l.length, skipped: b.students.length - l.length }; }],
    ['POST', '/admin/students/bulk', b => { const l = D.people.filter(p => b.ids.includes(p.id) && (b.act === 'reset' ? p.key : p.active !== (b.act === 'on'))); for (const p of l) if (b.act === 'reset') { p.key = null; D.resets.push({ id: D.resets.length + 1, student: p.id, at: Date.now(), done: Date.now(), status: 'approved', who: who().name, direct: true }); } else p.active = b.act === 'on'; if (l.length && b.act !== 'reset') told('people', b.act === 'on' ? 'Turned on' : 'Turned off', l.length === 1 ? l[0].roll : l.length + ' students', l.map(p => p.roll).join(', ')); return { done: l.length }; }],
    ['POST', '/admin/resets/:id', (b, id) => { const r = D.resets.find(r => r.id === +id); Object.assign(r, { status: b.approve ? 'approved' : 'rejected', done: Date.now(), who: who().name }); if (b.approve) D.people.find(p => p.id === r.student).key = null; return { ok: true }; }],
    ['GET', '/admin/people/:kind', (b, k) => LIST[k]().map(p => (k === 'students' ? { ...student(p), ...sum(p.roll) } : k === 'professors' ? { ...p, ...worked(p) } : p))],
    ['GET', '/admin/people/students/:id', (b, id) => { const p = D.people.find(p => p.id === +id || p.roll === id) || fail(404, 'This student is not on the list.'); return { ...student(p), ...sum(p.roll), classes: record(p.roll).map(({ c, held, present }) => ({ id: c.id, name: c.name, professor: boss(c), archived: !!c.archived, held, present })), sessions: D.sessions.filter(s => counted(s) && s.rolls.includes(p.roll)).sort((a, b) => b.at - a.at).map(s => ({ ...seen(s, p.roll), class: klass(s.room).name })) }; }],
    ['POST', '/admin/people/students/:id/reset-passkey', (b, id) => { const p = D.people.find(p => p.id === +id); p.key = null; D.resets.push({ id: D.resets.length + 1, student: p.id, at: Date.now(), done: Date.now(), status: 'approved', who: who().name, direct: true }); return { ok: true }; }],
    ['POST', '/admin/people/:kind', (b, k) => { const p = { ...tidy(b, k), id: D.next++, active: true }; LIST[k]().push(p); told('people', 'Added ' + k.slice(0, -1), p.name, null, k === 'admins' ? k : `${k}=${p.id}`); return { id: p.id }; }],
    ['PUT', '/admin/people/:kind/:id', (b, k, id) => { const p = LIST[k]().find(p => p.id === +id), was = p.roll, v = tidy(b, k, p); if (v.roll && v.roll !== was && D.sessions.some(s => s.rolls.includes(was))) fail(409, "This roll number already has attendance, so it can't be changed."); Object.assign(p, v); told('people', 'Edited ' + k.slice(0, -1), p.name, null, k === 'admins' ? k : `${k}=${id}`); return { ok: true }; }],
    ['POST', '/admin/people/:kind/:id/active', (b, k, id) => { if (k === 'admins' && !b.active && +id === who().id) fail(400, "You can't turn off your own account."); const p = LIST[k]().find(p => p.id === +id); p.active = b.active; told('people', b.active ? 'Turned on' : 'Turned off', p.name, null, k === 'admins' ? k : `${k}=${id}`); return { ok: true }; }]
  ].map(([how, path, run]) => ({ how, run, at: new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$') }));
  const rooms = () => D.classes.map(c => { const r = records(c), held = r.reduce((n, x) => n + x.held, 0), l = of(c); return { id: c.id, name: c.name, archived_at: c.archived && iso(c.archived), professor_id: c.professor, professor: boss(c), students: c.rolls.length, lectures: l.filter(counted).length, last: l.length ? iso(l.at(-1).at) : null, percent: held ? Math.round(1000 * r.reduce((n, x) => n + x.present, 0) / held) / 10 : null }; }).sort((a, b) => a.professor.localeCompare(b.professor) || a.name.localeCompare(b.name));
  // Whatever is changed in this example is in its history too.
  const told = (type, what, about, detail, link) => { if (ROLE === 'admin') (D.notes ||= []).push({ at: iso(Date.now()), by: who().name, type, what, about, detail: detail || null, link: link || null }); };
  const roomTold = (c, what, detail) => told('classes', what, `${c.name}, ${boss(c)}`, detail, 'classrooms=' + c.id);
  const guess = ({ roll, name }) => { const [, a, y, b] = /^([A-Z]+)(\d\d)([A-Z]+)/.exec(roll), like = D.people.find(p => p.roll.startsWith(a + y + b)) || D.people.find(p => p.roll.replace(/\d+/g, '') === a + b); return { roll, name, email: roll.toLowerCase() + '@example.com', admission_year: 2000 + +y, program: like?.program || null, branch: like?.branch || null, specialization: null, sure: !!like }; };
  const lectures = () => D.sessions.map(s => { const c = klass(s.room); return { ...row(s), classroom: c.id, class: c.name, professor_id: c.professor, professor: boss(c) }; }).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
  const sum = r => { const l = record(r), n = k => l.reduce((n, c) => n + c[k], 0), p = person(r); return { classes: l.filter(x => !x.c.archived).length, held: n('held'), present: n('present'), passkey_at: p.key && iso(p.key), passkey_used: p.key && iso(p.used) }; };
  const worked = p => { const c = D.classes.filter(c => c.professor === p.id), l = c.flatMap(of); return { classes: c.filter(x => !x.archived).length, sessions: l.length, password: p.id !== 3, seen_at: l.length ? iso(Math.max(...l.map(s => s.at))) : null }; };
  const seen = (s, r) => { const m = s.m[r]; return { id: s.id, name: s.name, started_at: iso(s.at), present: !!m?.[0], source: m ? { s: 'scan', p: 'professor', a: 'admin' }[m[1]] : null, marked_at: m ? iso(m[2]) : null }; };
  function tidy(b, k, p) {
    const v = { name: String(b.name || '').trim() || fail(400, 'The name must be 1 to 150 characters.'), email: String(b.email || '').trim().toLowerCase() }; if (!/^[^\s@]+@[^\s@]+$/.test(v.email)) fail(400, "This email doesn't look right.");
    if (k === 'students') { v.roll = lib.clean(b.roll); if (!lib.ROLL.test(v.roll)) fail(400, 'Enter the full roll number.'); for (const x of ['program', 'branch', 'specialization']) v[x] = b[x] || null; v.admission_year = +b.admission_year || null; }
    if (LIST[k]().some(x => x !== p && (x.email === v.email || (v.roll && x.roll === v.roll)))) fail(409, 'Someone already has this email or roll number.'); return v;
  }
  const say = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async (u, o = {}) => {
    const url = new URL(u, location.origin), path = url.pathname.replace(/^\/api/, ''), how = o.method || 'GET'; await new Promise(r => setTimeout(r, 60)); scans();
    for (const a of API) { const m = a.how === how && a.at.exec(path); if (!m) continue; try { const v = a.run(o.body ? JSON.parse(o.body) : {}, ...m.slice(1).map(decodeURIComponent), url.searchParams); if (how !== 'GET') save(); return say(v); } catch (x) { if (!x.status) throw x; return say({ error: x.error, code: x.code }, x.status); } }
    return say({ error: 'This is not part of the example.' }, 404);
  };

  /* Downloads are made here too, the same sheets as the real ones */
  function sheet(path) {
    const { date, dayTime, write } = lib, [, what, id] = /^\/api\/(classrooms|sessions)\/([^/]+)\/csv$/.exec(path), BY = { s: 'Scan', p: 'Professor', a: 'Changed' };
    if (what === 'sessions') { const s = session(id); return [`${klass(s.room).name} ${date(s.at)}`, write([['Roll number', 'Name', 'Status', 'Marked by', 'Time'], ...[...s.rolls].sort().map(r => { const m = s.m[r]; return [r, person(r).name, m?.[0] ? 'Present' : 'Absent', m ? BY[m[1]] : '', m ? dayTime(m[2]) : '']; })])]; }
    const c = klass(id), held = of(c).filter(counted); return [c.name, write([['Roll number', 'Name', ...held.map(s => dayTime(s.at)), 'Present', 'Sessions', 'Percent'], ...[...new Set([...c.rolls, ...held.flatMap(s => s.rolls)])].sort().map(r => { const on = held.filter(s => s.rolls.includes(r)), n = on.filter(s => s.m[r]?.[0]).length; return [r, person(r).name, ...held.map(s => (s.rolls.includes(r) ? (s.m[r]?.[0] ? 'P' : 'A') : '')), n, on.length, on.length ? Math.round(1000 * n / on.length) / 10 : '']; })])];
  }
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="/api/"]'); if (!a) return; e.preventDefault(); const [name, text] = sheet(a.getAttribute('href')), f = document.createElement('a'); f.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); f.download = name + '.csv'; f.click(); setTimeout(() => URL.revokeObjectURL(f.href), 9000);
  }, true);

  /* The student's camera: a drawn classroom, held by a slightly unsteady hand. The real camera is never asked for. */
  if (ROLE === 'student') {
    if (!/android|iphone|ipad|ipod/i.test(navigator.userAgent)) Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
    let ready = Infinity; const code = 'EXAMPLE'.padEnd(35, '0');
    function camera() {
      const c = document.createElement('canvas'), g = c.getContext('2d'), W = c.width = 720, H = c.height = 1440, box = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); }; let on = true;
      const qrs = EXAMPLE.qr.map(({ size, bits }) => { const b = atob(bits), q = document.createElement('canvas'), z = q.getContext('2d'); q.width = q.height = size; z.fillStyle = '#e9eef2'; z.fillRect(0, 0, size, size); z.fillStyle = '#10212c'; for (let i = 0; i < size * size; i++) if (b.charCodeAt(i >> 3) >> (7 - (i & 7)) & 1) z.fillRect(i % size, i / size | 0, 1, 1); return q; });
      const draw = () => {
        const t = Date.now() / 1000; g.setTransform(1, 0, 0, 1, 0, 0); const wall = g.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#3b444b'); wall.addColorStop(.62, '#59636a'); wall.addColorStop(.63, '#2c3338'); wall.addColorStop(1, '#14191c'); g.fillStyle = wall; g.fillRect(0, 0, W, H);
        g.translate(W / 2 + 9 * Math.sin(t * 1.1) + 4 * Math.sin(t * 2.7), H / 2 + 8 * Math.cos(t * .9) + 3 * Math.sin(t * 3.1)); g.rotate(.012 * Math.sin(t * .8));
        g.shadowColor = 'rgba(215,235,248,.5)'; g.shadowBlur = 70; box(-290, -250, 580, 330, '#e9eef2'); g.shadowBlur = 0; g.imageSmoothingEnabled = false; g.drawImage(qrs[Math.floor(t / 1.5) % qrs.length], -262, -222, 274, 274);
        g.fillStyle = '#10212c'; g.font = '600 24px Inter,sans-serif'; g.fillText('Data Structures', 36, -186); g.font = '700 58px Inter,sans-serif'; g.fillText(String(Math.min(31, 12 + Math.floor(t % 40))), 36, -110); g.font = '500 20px Inter,sans-serif'; g.fillStyle = '#5b6b75'; g.fillText('of 36 present', 36, -80); box(36, -56, 220, 9, '#cfd9df'); box(36, -56, 150, 9, '#2a9fe0');
        for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = -400 + i * 160 + (r % 2) * 80, y = 245 + r * 165, k = 1 + r * .35; g.fillStyle = ['#20272b', '#191f22', '#101416'][r]; g.beginPath(); g.arc(x, y, 34 * k, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + 112 * k, 68 * k, 82 * k, 0, 0, 7); g.fill(); }
      };
      draw(); const run = setInterval(() => (on ? draw() : clearInterval(run)), 40), s = c.captureStream(25), t = s.getVideoTracks()[0], stop = t.stop.bind(t); t.stop = () => { on = false; stop(); }; ready = Date.now() + 4200; return s;
    }
    own(navigator, 'mediaDevices', { getUserMedia: async () => camera() });
    own(window, 'BarcodeDetector', class { static async getSupportedFormats() { return ['qr_code']; } async detect() { await new Promise(r => setTimeout(r, 40)); return Date.now() > ready ? [{ rawValue: location.origin.toUpperCase() + '/S#' + code }] : []; } });
  }

  // Says what this is, wherever it is not already said around it.
  if (window.top === window) addEventListener('DOMContentLoaded', () => {
    const css = document.createElement('style'), b = document.createElement('p'), a = document.createElement('a'); b.id = 'demo'; b.textContent = ROLE === 'projector' ? 'Example, any password works' : 'Example, nothing is saved'; a.href = '/'; a.textContent = 'Exit'; b.append(a);
    css.textContent = `#demo{position:fixed;z-index:30;display:flex;align-items:center;gap:.7rem;padding:.3rem .35rem .3rem .95rem;border-radius:99rem;background:var(--ink);color:var(--bg);font-size:.8125rem;font-weight:500;white-space:nowrap;${{ student: 'top:calc(.6rem + env(safe-area-inset-top));left:50%;transform:translateX(-50%)', projector: 'left:1rem;top:1rem' }[ROLE] || 'right:1rem;bottom:1rem'}}#demo a{color:inherit;font-weight:700;text-decoration:none;padding:.2rem .7rem;border-radius:99rem;background:color-mix(in srgb,var(--bg) 22%,transparent)}${['professor', 'admin'].includes(ROLE) ? '#main{padding-bottom:5.5rem!important}' : ''}${ROLE === 'student' ? '#detail{top:calc(3rem + env(safe-area-inset-top))!important}.app{padding-top:calc(3.2rem + env(safe-area-inset-top))!important}.tip{top:calc(3.6rem + env(safe-area-inset-top))!important}' : ''}body[data-on=p-live] #demo,body[data-on=p-choose] #demo{display:none}`;
    document.head.append(css); document.body.append(b);
  });
})();
