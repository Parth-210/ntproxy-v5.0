// Class lists straight from Excel. The files are made here, with made-up people.
const test = require('node:test'), assert = require('node:assert/strict'), zlib = require('node:zlib'), Excel = require('../public/js/excel'), { readClassList } = require('../lib/csv');
function zip(files) {
  const parts = [], list = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = zlib.deflateRawSync(raw), a = Buffer.alloc(30), c = Buffer.alloc(46); a.writeUInt32LE(0x04034b50, 0); a.writeUInt16LE(8, 8); a.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(a, n, body); list.push(c, n); at += 30 + n.length + body.length; }
  const mid = Buffer.concat(list), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(mid.length, 12); e.writeUInt32LE(at, 16); return new Uint8Array(Buffer.concat([...parts, mid, e]));
}
const inline = rows => `<worksheet><cols><col min="1"/></cols><sheetData>${rows.map(([n, ...c]) => `<row r="${n}">${c.map((x, i) => (x === '' ? `<c r="${'ABCDEFG'[i]}${n}" s="3"/>` : typeof x === 'number' ? `<c r="${'ABCDEFG'[i]}${n}"><v>${x}</v></c>` : `<c r="${'ABCDEFG'[i]}${n}" t="inlineStr"><is><t>${x}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`;
const book = (sheets, more = {}) => zip({ 'xl/workbook.xml': `<workbook><sheets>${sheets.map(([n, , state], i) => `<sheet name="${n}" sheetId="${i + 7}"${state ? ` state="${state}"` : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`, 'xl/_rels/workbook.xml.rels': `<Relationships>${sheets.map((s, i) => `<Relationship Target="${i ? '' : '/xl/'}worksheets/s${i}.xml" Id="rId${i + 1}"/>`).join('')}</Relationships>`, ...Object.fromEntries(sheets.map(([, x], i) => [`xl/worksheets/s${i}.xml`, x])), ...more });
const HEAD = ['S. No.', 'Reg. No./Roll No.', 'Email', 'Name', 'Gender', 'PERMANENT ADDRESS', 'MOBILE'], who = (i, r, n) => [i, r, r + '@iiitsurat.ac.in', n, 'Male', '12 Secret Road', 9876500000 + i];

test('a college roll list: every section with its students, and nothing private', async () => {
  const got = await Excel.read(book([['ECE-A', inline([[1, 'ROLL LIST'], [2, ...HEAD], [3, ...who(1, 'UG26ECE001', 'ASHA RAO')], [4, ...who(2, 'UG26ECE002', 'DEV &amp; SHAH')]])], ['CSE &amp; B', inline([[2, ...HEAD], [3, ...who(1, 'UG26CSE001', 'MIRA JAIN')]])], ['Notes', inline([[1, 'nothing here']])], ['Old', inline([[1, 'UI24CS01', 'X Y']]), 'hidden']]));
  assert.deepEqual(got.map(s => [s.name, s.count]), [['ECE-A', 2], ['CSE & B', 1]]); assert.deepEqual(readClassList(got[0].csv), { students: [{ roll: 'UG26ECE001', name: 'ASHA RAO' }, { roll: 'UG26ECE002', name: 'DEV & SHAH' }], problems: [] });
  assert.doesNotMatch(JSON.stringify(got), /Secret|98765|Male|@/);
});
test('shared words, a sheet without headings, and rows named as in Excel', async () => {
  const s = '<sst><si><t>UI24CS01</t></si><si><r><t>Asha </t></r><r><t>Rao</t></r><rPh><t>no</t></rPh></si><si><t>UI24CS02</t></si></sst>', cell = (a, v) => `<c r="${a}" t="s"><v>${v}</v></c>`;
  const [l] = await Excel.read(book([['Sheet1', `<worksheet><sheetData><row r="5">${cell('B5', 0)}${cell('C5', 1)}</row><row r="6"><c r="B6" t="str"><f>A1</f><v>wrong</v></c></row><row r="9">${cell('B9', 2)}${cell('C9', 1)}</row></sheetData></worksheet>`]], { 'xl/sharedStrings.xml': s }));
  const r = readClassList(l.csv); assert.deepEqual(r.students, [{ roll: 'UI24CS01', name: 'Asha Rao' }, { roll: 'UI24CS02', name: 'Asha Rao' }]); assert.deepEqual(r.problems.map(p => [p.line, p.value]), [[6, 'wrong'], [7, ''], [8, '']].slice(0, 1));
});
test('other files say what to do', async () => {
  await assert.rejects(Excel.read(zip({ 'word/document.xml': '<a/>' })), /Save it as a CSV/); await assert.rejects(Excel.read(new Uint8Array(40)), /Save it as a CSV/); await assert.rejects(Excel.read(book([['A', inline([[1, 'Name']])]])), /No roll numbers/);
});
test('the same sheet saved as a CSV has no made-up problems', () => { assert.deepEqual(readClassList('ROLL LIST,,\nS. No.,Reg. No./Roll No.,Name\n1,UG26ECE001,ASHA RAO').problems, []); });
