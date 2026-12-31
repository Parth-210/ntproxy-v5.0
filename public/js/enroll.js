// Adding students to a classroom. While it is empty they can join by themselves when they scan, which is the easiest and comes
// first. An Excel or CSV file, checked against the college list, is as good. Picking by hand is for a few students.
const Enroll = (() => {
  const { api, el, toast, ask } = NT, many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  // "1-44, 50, 61-70" against the number at the end of each roll number.
  function range(text, students) {
    const want = [];
    for (const p of text.split(/[,\s]+(?![-–])/).map(x => x.trim()).filter(Boolean)) { const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(p); if (!m) return null; const a = +m[1], b = +(m[2] || m[1]); want.push([Math.min(a, b), Math.max(a, b)]); }
    return want.length ? students.filter(s => { const n = +(/(\d+)$/.exec(s.roll) || [])[1]; return want.some(([a, b]) => n >= a && n <= b); }) : null;
  }

  // The sentence and the steps professors see here and in the walkthrough.
  const BEST = 'One Excel or CSV file adds the whole class at once.', WAY = [['Excel', 'Upload the file as it is'], ['Google Sheets', 'File', 'Download', 'Microsoft Excel (.xlsx)']]; let app = 0;
  function howTo() {
    const way = el('span'), seg = el('div.seg', { role: 'group', 'aria-label': 'Where your sheet is' }), draw = () => {
      seg.replaceChildren(...WAY.map(([t], i) => el('button', { type: 'button', 'aria-pressed': String(i === app), onclick: () => { app = i; draw(); seg.children[i].focus(); } }, t)));
      way.replaceChildren(...WAY[app].slice(1).flatMap((x, i) => [i ? '  →  ' : '', el('b', x)]));
    }; draw();
    return el('div.csvhow', seg, way);
  }

  // The sections of the first-year batch, from the college's roll list of 2026: roll numbers start with this, from and to this number.
  const SECTIONS = [['ECE-A', 'UG26ECE', 1, 78], ['CSE-B', 'UG26CSE', 1, 98], ['CSE-C', 'UG26CCS', 1, 50], ['CSE-C', 'UG26CSE', 99, 146], ['CSE-D', 'UG26CAI', 1, 52], ['CSE-D', 'UG26MNC', 1, 34]];
  const section = roll => { const m = /^(.*?)(\d+)$/.exec(roll); return SECTIONS.find(([, p, a, b]) => p === m?.[1] && +m[2] >= a && +m[2] <= b)?.[0]; };

  let reader; const excel = () => (reader ||= new Promise((ok, no) => { const s = el('script', { src: '/js/excel.js', onload: () => ok(Excel), onerror: () => { s.remove(); reader = null; no(new Error("Can't connect. Check the internet and try again.")); } }); document.head.append(s); }));
  // Excel writes CSV files in more than one way, and sometimes the file is not a CSV at all, whatever its name says.
  async function words(f) {
    const b = new Uint8Array(await f.arrayBuffer()), is = (...x) => x.every((v, i) => b[i] === v), as = (how, strict) => new TextDecoder(how, { fatal: !!strict }).decode(b);
    if (is(80, 75, 3, 4)) return (await excel()).read(b);
    if (is(208, 207, 17, 224)) throw new Error('This Excel file is an old kind, or has a password. In Excel, choose Save As, pick Excel Workbook (.xlsx), then upload that file.');
    if (is(37, 80, 68, 70)) throw new Error('This is a PDF. Upload the sheet as an Excel or CSV file, or pick the students from the college list.');
    if (is(255, 254)) return as('utf-16le'); if (is(254, 255)) return as('utf-16be'); try { return as('utf-8', true); } catch { return as('windows-1252'); }
  }

  // The place to drop a class list, or to choose one. use gets its text, its name and its sheets when an Excel file has more
  // than one with roll numbers. Then the right one is asked for first. With sheets it starts at that question.
  function dropper(title, text, use, err, sheets) {
    const pick = el('input', { type: 'file', accept: '.xlsx,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain', hidden: true }), btn = el('button.btn.soft', { type: 'button', onclick: () => pick.click() }, 'Choose file');
    const area = el('div.drop', el('span.badge', { svg: 'down' }), el('p', el('b', title)), el('p.mut', text), btn, pick);
    const which = l => area.replaceChildren(el('p', el('b', 'Which class is this for?')), el('p.mut', l.file), el('div.sheets', l.map(s => { const b = el('button', { type: 'button', onclick: async () => { err.textContent = ''; const free = NT.spin(b); try { await use(s.csv, `${l.file}, ${s.name}`, l); } catch (x) { err.textContent = x.message; } finally { free(); } } }, el('b', s.name), el('span', many(s.count, 'student'))); return b; })), el('button.link', { type: 'button', onclick: () => pick.click() }, 'Choose another file'), pick);
    const read = async f => {
      err.textContent = ''; if (!f) return;
      if (f.size > (/\.xls/i.test(f.name) ? 15e6 : 900000)) { err.textContent = 'This file is too large to be a class list.'; return; }
      const free = NT.spin(btn); try { const x = await words(f); if (typeof x === 'string') await use(x, f.name); else if (x.length === 1) await use(x[0].csv, f.name); else which(Object.assign(x, { file: f.name })); } catch (x) { err.textContent = x.message; } finally { free(); }
    };
    pick.onchange = () => { read(pick.files[0]); pick.value = ''; };
    area.ondragover = e => { e.preventDefault(); area.classList.add('over'); }; area.ondragleave = () => area.classList.remove('over'); area.ondrop = e => { e.preventDefault(); area.classList.remove('over'); read(e.dataTransfer.files[0]); }; if (sheets) which(sheets);
    return area;
  }

  async function open(c) {
    let how = c.students.length ? 'csv' : 'scan', step = 1, got = null, drop = false, sheets = null; const picked = new Set(); let college = null;
    const box = el('div.enroll'), err = el('p.err', { role: 'alert' }), here = new Set(c.students.map(s => s.roll)), ways = here.size ? [['csv', 'Upload a file'], ['list', 'Pick from college list', 'College list']] : [['scan', 'Students join by scanning', 'By scanning'], ['csv', 'Upload a file', 'File'], ['list', 'Pick by hand', 'By hand']];
    const seg = el('div.seg', { role: 'group', 'aria-label': 'How to add students' }, ways.map(([v, t, short]) => el('button', { type: 'button', onclick: () => { how = v; step = 1; paint(); } }, (ways.length > 2 && matchMedia('(max-width:560px)').matches && short) || t)));
    const go = () => box.closest('dialog').querySelector('[type=submit]'), backBtn = () => box.closest('dialog').querySelector('.acts button');
    const label = (t, on) => { const b = go(); b.textContent = t; b.disabled = !on; };
    const cols = [{ h: 'Roll number', v: s => s.roll, s: s => s.roll }, { h: 'Name', v: s => s.name, s: s => s.name }, { h: 'Batch', v: s => el('span.mut', s.batch || ''), s: s => s.batch, c: 'opt-col' }];
    const review = list => NT.table({ rows: list, find: s => s.roll + s.name, cols }).body;
    const num = (n, t, k) => el('div' + (k ? '.' + k : ''), el('b.num', n), el('span', t));
    // Whoever joins late missed what was held before, unless they could not have been there.
    const held = Array.isArray(c.sessions) ? c.sessions.filter(s => s.counted).length : c.sessions || 0; let missed = true;
    const late = n => { if (!held || !n) return ''; const yes = el('div.seg', { role: 'group', 'aria-label': 'Count as absent' }), draw = () => yes.replaceChildren(...[[true, 'Yes'], [false, 'No']].map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(v === missed), onclick: () => { missed = v; draw(); yes.children[v ? 0 : 1].focus(); } }, t))); draw();
      return el('div.late', el('p', el('b', `${held === 1 ? '1 session was' : held + ' sessions were'} already held. Count ${n === 1 ? 'this student' : 'them'} as absent?`), el('span', 'Choose No only for new admissions or a changed elective.')), yes); };

    function csv() {
      if (got) {
        const add = got.students.filter(s => !here.has(s.roll)), was = got.students.length - add.length, gone = c.students.filter(s => !got.students.some(x => x.roll === s.roll));
        const bad = [...got.unknown.map(u => ({ v: u.roll + (u.name ? `, ${u.name}` : ''), why: 'Not on the college list' })), ...got.problems.map(p => ({ v: `Row ${p.line}${p.value ? `, ${p.value}` : ''}`, why: p.why }))];
        const sweep = el('input', { type: 'checkbox', onchange: () => { drop = sweep.checked; done(); } }); sweep.checked = drop;
        const done = () => label(add.length ? `Add ${many(add.length, 'student')}` : drop && gone.length ? `Remove ${many(gone.length, 'student')}` : 'Nothing to add', add.length || (drop && gone.length));
        box.replaceChildren(seg, el('div.file', el('span', { svg: 'down' }), el('b', got.file), el('span.grow'), el('button.link', { type: 'button', onclick: () => { sheets = got.sheets; got = null; drop = false; paint(); } }, got.sheets ? 'Change' : 'Choose another file')),
          el('div.tally', num(add.length, 'Ready to add', 'yes'), num(was, 'Already here'), num(got.unknown.length, 'Not on college list', got.unknown.length ? 'bad' : ''), num(got.problems.length, 'Rows with problems', got.problems.length ? 'bad' : '')),
          bad.length ? el('details.bad', el('summary', `${many(bad.length, 'row')} will be left out`), el('ul', bad.slice(0, 200).map(b => el('li', el('b', b.v), ' ', b.why))), got.unknown.length ? el('p', 'Check these roll numbers.') : '') : '',
          ...(add.length ? review(add) : []), late(add.length), gone.length ? el('label.check', sweep, el('span', `Also remove the ${many(gone.length, 'student')} here who ${gone.length === 1 ? 'is' : 'are'} not in this file`)) : '', err); return done();
      }
      const area = dropper(matchMedia('(max-width:860px)').matches ? 'Choose your class list' : 'Drop your class list here', 'Use the student sheet you get for this subject. Every roll number is checked against the college list before anything is added.', async (text, name, all) => { got = { ...(await api('/class-list/check', { body: { csv: text } })), file: name, sheets: all }; paint(); }, err, sheets);
      box.replaceChildren(seg, el('p.best', BEST), area, howTo(), err); label('Add students', false);
    }

    let batch = '';
    async function list() {
      if (!college) {
        const wait = el('div'); box.replaceChildren(seg, wait); label('Add students', false); const ready = NT.loading(wait, 5);
        try { college = (await api('/college-list')).filter(s => !here.has(s.roll)); } catch (x) { ready(); wait.replaceChildren(x.code === 'new' ? NT.nothing('people', 'Not open to you yet', x.message) : NT.nothing('x', 'The college list did not load', x.message, el('button.btn.soft', { type: 'button', onclick: paint }, 'Try again'))); return; }
        ready(); if (how !== 'list') return;
      }
      if (step === 2) {
        const l = college.filter(s => picked.has(s.roll)); backBtn().textContent = 'Back';
        box.replaceChildren(el('p.mut', `Check the names, then add ${l.length === 1 ? 'this student' : `these ${l.length} students`} to ${c.name}.`), ...review(l), late(l.length), err); return label(`Add ${many(l.length, 'student')}`, true);
      }
      const batches = [...new Set(college.map(s => s.batch).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      const parts = [...new Set(college.map(s => section(s.roll)).filter(Boolean))].sort().map(x => 'Section ' + x), fits = s => !batch || s.batch === batch || 'Section ' + section(s.roll) === batch, options = l => l.map(b => el('option', { value: b, selected: b === batch }, b));
      const sel = el('select.field', { 'aria-label': 'Batch', onchange: () => { batch = sel.value; t.filter(fits); some(); } }, el('option', { value: '' }, 'All batches'), options(batches), parts.length ? el('optgroup', { label: 'First-year sections' }, options(parts)) : '');
      const from = el('input.field', { placeholder: 'Range, such as 1-44', 'aria-label': 'Roll number range' });
      const apply = () => { err.textContent = ''; const hit = range(from.value, t.shown()); if (!hit) { err.textContent = 'Write a range like 1-44, or 1-20, 25-44.'; return; } if (!hit.length) { err.textContent = 'No students in that range.'; return; } hit.forEach(s => picked.add(s.roll)); from.value = ''; t.redraw(); some(); };
      from.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } };
      const n = el('b'), clear = el('button.link', { type: 'button', onclick: () => { picked.clear(); t.redraw(); some(); } }, 'Clear'), all = el('button.link', { type: 'button', onclick: () => { t.shown().forEach(s => picked.add(s.roll)); t.redraw(); some(); } });
      const some = () => { n.textContent = `${picked.size} selected`; clear.hidden = !picked.size; all.textContent = batch ? `Select whole ${batch.startsWith('Section') ? 'section' : 'batch'}` : `Select all ${t.shown().length}`; from.disabled = rb.disabled = !batch; from.title = batch ? '' : 'Choose a batch first'; label(picked.size ? `Review ${many(picked.size, 'student')}` : 'Review', picked.size > 0); };
      const rb = el('button.btn.soft', { type: 'button', onclick: apply }, 'Select');
      const t = NT.table({ rows: college, place: 'Search name or roll number', find: s => `${s.roll} ${s.name}`, cols, sort: [0, 1], none: 'No one here. Students already in this class are hidden.', pick: { set: picked, key: s => s.roll, change: () => some() } });
      t.filter(fits); t.search.addEventListener('input', () => some());
      box.replaceChildren(seg, here.size ? '' : el('p.mut', 'The slowest way. Scanning or one file does the whole class for you.'), el('div.pickbar', t.search, sel, el('span.rangebox', from, rb)), el('div.selbar', n, clear, el('span.grow'), all), ...t.body, err); some();
    }
    // No list at all. It is theirs to choose, and never happens by itself.
    function scan() {
      box.replaceChildren(seg, el('div.byscan', el('span.badge', { svg: 'scan' }), el('span.easy', 'Easiest'), el('b', 'Nothing to add. Students join by scanning'),
        el('ul', [['scan', 'Everyone who scans the first session joins'], ['people', 'Later, the same batch can join too. Others ask you'], ['cap', 'No phone? Type the roll number on the projector']].map(([i, t]) => el('li', { svg: i }, t)))), err); label('Use this', true);
    }
    function paint() { err.textContent = ''; seg.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', String(how === ways[i][0]))); backBtn().textContent = 'Cancel'; ({ csv, list, scan })[how](); }

    const asking = ask('Add students', box, [{ text: 'Cancel', kind: 'soft', run: () => { if (step === 2) { step = 1; paint(); return false; } return null; } }, { text: 'Add students', run: async () => {
      if (how === 'scan') { await api('/classrooms/' + c.id, { method: 'PATCH', body: { by_scan: true } }); return { scan: true }; }
      if (how === 'list' && step === 1) { step = 2; setTimeout(paint); return false; }
      const rolls = how === 'list' ? [...picked] : got.students.map(s => s.roll);
      return drop && how === 'csv' ? api(`/classrooms/${c.id}/students`, { method: 'PUT', body: { students: got.students, missed } }) : api(`/classrooms/${c.id}/students`, { body: { rolls, missed, file: how === 'csv' } });
    } }], 'tall');
    paint(); const r = await asking;
    if (r) toast(r.scan ? 'Students join by scanning' : r.removed ? `${many(r.added, 'student')} added, ${r.removed} removed` : `${many(r.added, 'student')} added`);
    return r;
  }
  return { open, range, howTo, dropper, BEST };
})();
