// Class lists come from many different sheets. The roll numbers must be found in all of them.
const test = require('node:test'), assert = require('node:assert/strict'), { readClassList, ROLL } = require('../lib/csv');
const rolls = t => readClassList(t).students.map(s => s.roll + ':' + s.name).join(' ');
test('ordinary sheets', () => {
  for (const t of ['Roll No,Name\nUI24CS01,Asha Rao\nUI24CS02,Dev Shah', 'Sr No;Enrollment No.;Student Name\n1;ui24cs01;Asha Rao\n2;UI24-CS-02;Dev  Shah\n', '\uFEFFNAME\tROLL NUMBER\r\nAsha Rao\tUI24CS01\r\nDev Shah\tUI24CS02\r\n',
    'IIIT Surat\nDatabase Systems CS301\n\nS.No.,Roll No.,Name of the Student,Sign\n1,UI24CS01,Asha Rao,\n2,UI24CS02,Dev Shah,', 'IIIT Surat, Odd Semester\nS.No.;Roll No.;Name\n1;UI24CS01;Asha Rao\n2;UI24CS02;Dev Shah', 'UI24CS01,Asha Rao\nUI24CS02,Dev Shah', '"Roll No","Name"\n"UI24CS01","Asha Rao"\n"UI24CS02","Dev Shah"'])
    assert.equal(rolls(t), 'UI24CS01:Asha Rao UI24CS02:Dev Shah', JSON.stringify(t.slice(0, 60)));
});
test('college emails are roll numbers too, and a column with something else is passed over', () => {
  assert.equal(rolls('Name,ID\nAsha Rao,ui24cs01@iiitsurat.ac.in\nDev Shah,ui24cs02@iiitsurat.ac.in'), 'UI24CS01:Asha Rao UI24CS02:Dev Shah');
  assert.equal(rolls('ID,Name,Roll\n1,Asha Rao,UI24CS01\n2,Dev Shah,UI24CS02'), 'UI24CS01:Asha Rao UI24CS02:Dev Shah');
  assert.equal(rolls('ID,Name,USN\n1,Asha Rao,UI24CS01\n2,Dev Shah,UI24CS02'), 'UI24CS01:Asha Rao UI24CS02:Dev Shah');
});
test('mistakes are shown with their row, and nothing is guessed', () => {
  const r = readClassList('Roll No,Name\nUI24CS01,A\nUI24CS01,A\nabc,B\n,C\nUI24CS5,D'); assert.deepEqual(r.students.map(s => s.roll), ['UI24CS01', 'UI24CS5']); assert.deepEqual(r.problems.map(p => p.line), [3, 4, 5]);
  assert.match(readClassList('').error, /empty/); assert.match(readClassList('Name\nAsha').error, /No roll numbers/); assert.ok(ROLL.test('UI24CS57'));
});
