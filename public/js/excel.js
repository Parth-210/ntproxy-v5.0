// Reads the class lists out of an Excel file, right here in the browser. Loaded only when someone chooses one.
// College sheets also hold addresses, phone numbers and birth dates. Only the roll number and the name leave this file.
const Excel = (() => {
  const OTHER = 'This file could not be read. Save it as a CSV, then upload that file.', PART = 60e6; // no sheet unpacks to more than this
  const ROLL = /^[A-Z]{1,6}\d{2}[A-Z]{1,6}\d{1,4}$/, clean = s => String(s || '').toUpperCase().replace(/@.*$/, '').replace(/[\s\-_/.]/g, ''); // the same as lib/csv.js
  const plain = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (all, x, d, n) => (n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, x ? parseInt(x, 16) : +d))));
  const tag = n => new RegExp(`<(?:\\w+:)?${n}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${n}>)`, 'g'), all = (xml, n) => [...(xml || '').matchAll(tag(n))].map(m => ({ at: k => { const v = new RegExp(`\\s${k}="([^"]*)"`).exec(m[1] || ''); return v ? plain(v[1]) : ''; }, in: m[2] || '' }));
  const words = xml => all(xml.replace(tag('rPh'), ''), 't').map(t => plain(t.in)).join('');

  // An Excel file is a zip: a list of its parts at the end, and each part packed on its own.
  function unzip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), files = new Map(); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error(OTHER);
    for (let i = 0, p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true); i < n; i++) { if (v.getUint32(p, true) !== 0x02014b50) throw new Error(OTHER); const len = v.getUint16(p + 28, true); files.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + len)), { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) }); p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    return async name => {
      const f = files.get(name); if (!f) return ''; const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = b.subarray(from, from + f.size); if (f.how === 0) return new TextDecoder().decode(raw);
      const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), text = new TextDecoder(); let out = '', size = 0;
      for (;;) { const { done, value } = await r.read(); if (done) return out + text.decode(); if ((size += value.length) > PART) { r.cancel(); throw new Error('This file is too large to be a class list.'); } out += text.decode(value, { stream: true }); }
    };
  }

  // One sheet as rows of { line, cells }, with the cells under their column letters.
  const table = (xml, shared) => all(xml, 'row').map((r, i) => { const cells = {}; for (const c of all(r.in, 'c')) { const t = c.at('t'), v = all(c.in, 'v')[0]?.in, x = t === 's' ? shared[+v] : t === 'inlineStr' ? words(c.in) : v && plain(v); if (x && x.trim()) cells[c.at('r').replace(/\d/g, '')] = x.trim(); } return { line: +r.at('r') || i + 1, cells }; }).filter(r => Object.keys(r.cells).length);

  // The roll numbers and names of a sheet, as a CSV with every student on the same row as in Excel. Nothing when it has no roll numbers.
  function list(rows) {
    const cols = [...new Set(rows.flatMap(r => Object.keys(r.cells)))].sort((a, b) => a.length - b.length || (a < b ? -1 : 1)), score = c => rows.filter(r => ROLL.test(clean(r.cells[c]))).length, roll = cols.reduce((a, c) => (score(c) > score(a) ? c : a), cols[0]), count = roll ? score(roll) : 0; if (!count) return null;
    const first = rows.findIndex(r => ROLL.test(clean(r.cells[roll]))), body = rows.slice(first), title = c => rows.slice(0, first).some(r => /^(name|fullname|studentname|nameofstudent|nameofthestudent|studentsname|candidatename)$/.test((r.cells[c] || '').toLowerCase().replace(/[^a-z]/g, '')));
    const name = cols.find(title) || cols.find(c => c !== roll && body.filter(r => /^\p{L}[\p{L} .'’-]+$/u.test(r.cells[c] || '')).length > body.length / 2), q = s => `"${(s || '').replace(/\s+/g, ' ').replace(/"/g, '""')}"`;
    const out = ['Roll number,Name']; for (const r of body) { while (out.length < Math.min(r.line, 20000) - 1) out.push(''); out.push(q(r.cells[roll]) + ',' + q(r.cells[name])); }
    return { count, csv: out.join('\n') };
  }

  // Every sheet someone can see that has roll numbers: [{ name, count, csv }].
  async function read(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to read Excel files. Update it, or save the file as a CSV and upload that.');
    try {
      const get = unzip(bytes), book = await get('xl/workbook.xml'); if (!book) throw new Error(OTHER);
      const rel = Object.fromEntries(all(await get('xl/_rels/workbook.xml.rels'), 'Relationship').map(r => [r.at('Id'), r.at('Target')])), shared = all(await get('xl/sharedStrings.xml'), 'si').map(s => words(s.in)), out = [];
      for (const s of all(book, 'sheet')) { const to = rel[s.at('(?:\\w+:)?id')]; if (!to || /hidden/i.test(s.at('state'))) continue; const l = list(table(await get(to[0] === '/' ? to.slice(1) : 'xl/' + to), shared)); if (l) out.push({ name: s.at('name').trim() || 'Sheet', ...l }); }
      if (!out.length) throw new Error('No roll numbers were found. The sheet needs a column of roll numbers, such as UI24CS57.'); return out;
    } catch (e) { throw /^(No roll|This )/.test(e.message) ? e : new Error(OTHER); }
  }
  return { read };
})();
if (typeof module !== 'undefined') module.exports = Excel;
