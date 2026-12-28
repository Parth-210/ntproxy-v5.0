// Reads a class list. Only the roll number is required.
function rows(text) {
  text = text.replace(/^\uFEFF/, '');
  const top = text.split('\n').slice(0, 10).join('\n'); // a title above the table has no separators
  const sep = [',', ';', '\t'].map(s => [top.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
  const out = []; let row = [], cell = '', quoted = false, line = 1, start = 1;
  const endRow = () => { row.push(cell); if (row.some(c => c.trim())) out.push({ line: start, cells: row.map(c => c.trim()) }); row = []; cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { endRow(); start = line; }
    else if (c !== '\r') cell += c;
  }
  endRow();
  return out;
}
const ROLL = /^[A-Z]{1,6}\d{2}[A-Z]{1,6}\d{1,4}$/;
const clean = s => String(s || '').toUpperCase().replace(/@.*$/, '').replace(/[\s\-_/.]/g, ''); // a college email starts with the roll number
const head = s => s.toLowerCase().replace(/[^a-z]/g, '');

function readClassList(text) {
  const all = rows(String(text || ''));
  if (!all.length) return { students: [], problems: [], error: 'The file is empty.' };
  let r = -1, n = -1, body = all;
  // Look for the heading row near the top; some exports start with a title.
  for (let i = 0; i < Math.min(all.length, 10); i++) {
    const hs = all[i].cells.map(head);
    r = hs.findIndex(x => /^(roll|rollno|rollnumber|rollnum|enrol?lment(no|number)?|studentid|id|reg(istration)?(no|number)|reg(istration)?(no|number)?roll(no|number)?)$/.test(x));
    if (r >= 0) { n = hs.findIndex(x => /^(name|fullname|studentname|nameofstudent|nameofthestudent)$/.test(x)); body = all.slice(i + 1); break; }
  }
  // The column that mostly holds roll numbers, for a sheet without a heading, or one whose "ID" or "Enrollment" is something else.
  const width = Math.max(...all.map(x => x.cells.length)), score = Array.from({ length: width }, (_, i) => body.filter(x => ROLL.test(clean(x.cells[i]))).length), best = Math.max(...score);
  if (r >= 0 && best > 2 * score[r]) r = score.indexOf(best);
  if (r < 0) {
    if (!best) return { students: [], problems: [], error: 'No roll numbers were found. The file needs a column of roll numbers, such as UI24CS57.' };
    r = score.indexOf(best);
    n = Array.from({ length: width }, (_, i) => i).find(i => i !== r && all.filter(x => /^[\p{L}][\p{L} .'’-]+$/u.test(x.cells[i] || '')).length > all.length / 2) ?? -1;
  }
  const students = [], problems = [], seen = new Map();
  for (const { line, cells } of body) {
    const raw = cells[r] || '', roll = clean(raw), name = n >= 0 ? (cells[n] || '').replace(/\s+/g, ' ').slice(0, 150) : '';
    if (!roll) problems.push({ line, value: name, why: 'No roll number' });
    else if (!ROLL.test(roll)) problems.push({ line, value: raw.slice(0, 40), why: 'This is not a full roll number' });
    else if (seen.has(roll)) problems.push({ line, value: roll, why: `Already on row ${seen.get(roll)}` });
    else { seen.set(roll, line); students.push({ roll, name }); }
  }
  return { students, problems };
}
// Spreadsheets run cells that start with these characters as formulas.
const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const write = table => '\uFEFF' + table.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
module.exports = { readClassList, write, ROLL, clean };
