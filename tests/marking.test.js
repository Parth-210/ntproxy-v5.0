const test = require('node:test'), assert = require('node:assert/strict');
const Marking = require('../public/js/marking');
const list = ['UG26CSE012', 'UG26ECE012', 'UG26CSE112', 'UG26CSE013', 'UG26CSE014', 'UI24CS57'].map(roll => ({ roll, name: 'N ' + roll }));
const make = (o = {}) => { let i = 0; return new Marking({ students: list, newId: () => 'id' + ++i, ...o }); };
const on = m => list.filter(s => m.of(s.roll).present).map(s => s.roll);

test('Enter and a comma mark present', () => {
  const m = make();
  m.type('13'); assert.equal(m.found[0].roll, 'UG26CSE013'); assert.equal(m.count, 0);
  m.enter(); m.type('57,'); m.type('014'); m.enter();
  assert.deepEqual(on(m), ['UG26CSE013', 'UG26CSE014', 'UI24CS57']);
});
test('12 matches the whole ending only, and letters narrow it', () => {
  const m = make();
  assert.deepEqual(m.find('12').map(s => s.roll), ['UG26CSE012', 'UG26ECE012']);
  assert.deepEqual(m.find('cse12').map(s => s.roll), ['UG26CSE012']);
  assert.deepEqual(m.find('ug26-cse-112').map(s => s.roll), ['UG26CSE112']);
  assert.equal(m.find('2').length, 0); assert.equal(m.find('cse').length, 0);
});
test('fast typing through a shared number never picks someone by accident', () => {
  const m = make();
  for (const c of ['12', '13', '57', '14']) { m.type(c); m.enter(); }
  m.enter(); m.enter();
  assert.equal(m.count, 0); assert.deepEqual(m.line, ['13', '57', '14']); assert.equal(m.popup.at, -1);
  m.move(1); m.move(1); m.enter();
  assert.deepEqual(on(m), ['UG26ECE012', 'UG26CSE013', 'UG26CSE014', 'UI24CS57']); assert.equal(m.popup, null);
});
test('Esc skips only the shared number, and unknown numbers are shown', () => {
  const m = make(); m.type('12,99,13,'); m.escape();
  assert.deepEqual(on(m), ['UG26CSE013']);
  assert.deepEqual(m.recent.filter(r => r.status).map(r => [r.text, r.status]), [['99', 'Not found'], ['12', 'Skipped']]);
});
test('undo restores a scan underneath, and saves in order', () => {
  const m = make({ marks: [['UI24CS57', 1, 's']] });
  m.mark('UI24CS57', false); assert.equal(m.count, 0);
  m.undo(); assert.deepEqual(m.of('UI24CS57'), { present: true, by: 's' });
  assert.deepEqual(m.batch(), [{ id: 'id1', roll: 'UI24CS57', present: false }, { id: 'id2', roll: 'UI24CS57', present: false, undoes: 'id1' }]);
  assert.equal(m.undo(), null);
});
test('a reply from the server never hides a mark still waiting', () => {
  const m = make(); m.type('13'); m.enter(); const b = m.batch(); m.type('14'); m.enter();
  m.setServer([]); assert.equal(m.count, 2);
  m.saved(b, [['UG26CSE013', 1, 'p']]); assert.equal(m.count, 2); assert.equal(m.queue.length, 1);
});
test('each student is listed once, and a repeat saves nothing', () => {
  const m = make({ marks: [['UI24CS57', 1, 's']] });
  m.type('13'); m.enter(); m.type('14'); m.enter(); m.type('13,');
  assert.deepEqual(m.recent.map(r => [r.roll, !!r.again]), [['UG26CSE013', true], ['UG26CSE014', false]]); assert.equal(m.queue.length, 2);
  m.type('57,'); assert.equal(m.recent[0].again, true); assert.equal(m.queue.length, 2); assert.equal(m.of('UI24CS57').by, 's');
  m.mark('UG26CSE013', false); m.mark('UG26CSE013', false);
  assert.equal(m.queue.length, 3); assert.equal(m.recent.filter(r => r.roll === 'UG26CSE013').length, 1); assert.equal(m.count, 2);
  m.undo(); assert.equal(m.of('UG26CSE013').present, true); assert.deepEqual([m.recent[0].roll, m.recent[0].again], ['UG26CSE013', false]);
});
test('marking absent someone nobody has marked yet is still saved', () => { const m = make(); m.mark('UG26CSE013', false); assert.equal(m.queue.length, 1); assert.equal(m.recent[0].again, false); });
test('the unmarked are listed in number order, and leave when they scan or are marked either way', () => {
  const m = new Marking({ students: ['UI24EC7', 'UI24CS100', 'UI24CS9', 'UI24CS10', 'UI23CS50'].map(roll => ({ roll, name: 'x' })) }), left = () => m.unmarked.map(s => s.roll);
  assert.deepEqual(left(), ['UI23CS50', 'UI24CS9', 'UI24CS10', 'UI24CS100', 'UI24EC7']);
  m.setServer([['UI24CS10', 1, 's']]); m.type('9'); m.enter(); m.mark('UI24EC7', false); assert.deepEqual(left(), ['UI23CS50', 'UI24CS100']);
  m.undo(); m.undo(); assert.deepEqual(left(), ['UI23CS50', 'UI24CS9', 'UI24CS100', 'UI24EC7']);
});
test('Enter never makes anyone absent, however often it is pressed', () => {
  const m = make({ marks: [['UI24CS57', 1, 's'], ['UG26CSE012', 1, 's'], ['UG26CSE014', 0, 'p']] }), is = r => m.of(r).present;
  for (const n of ['57', '57', '12', '14']) { m.type(n); m.enter(); if (n === '12') m.move(1); for (let i = 0; i < 5; i++) m.enter(); }
  assert.equal(is('UI24CS57') && is('UG26CSE012') && is('UG26CSE014'), true); assert.equal(m.queue.length, 1); assert.equal(m.popup, null);
});
test('Backspace marks absent only the student who is shown', () => {
  const m = make({ marks: [['UI24CS57', 1, 's'], ['UG26CSE012', 1, 's']] }), is = r => m.of(r).present;
  m.type('57'); m.enter(); assert.equal(m.popup.one, true); assert.equal(m.busy, null); m.choose(m.popup.at, false); assert.equal(is('UI24CS57'), false);
  m.type('12'); m.enter(); m.choose(m.popup.at, false); assert.equal(is('UG26CSE012'), true); m.move(1); m.choose(m.popup.at, false); assert.equal(is('UG26CSE012'), false);
  m.type('57'); m.enter(); m.type('57'); m.enter(); m.type('13'); assert.equal(m.popup, null); m.enter(); assert.equal(is('UI24CS57') && is('UG26CSE013'), true);
});
test('whoever Enter just marked can still be made absent with Backspace, until the next number is typed', () => {
  const m = make(), is = r => m.of(r).present;
  m.type('13'); m.enter(); assert.equal(is('UG26CSE013'), true); assert.equal(m.popup.one, true); m.enter(); m.enter(); assert.equal(is('UG26CSE013'), true); assert.equal(m.queue.length, 1);
  m.type('14'); m.enter(); m.choose(m.popup.at, false); assert.deepEqual([is('UG26CSE014'), m.of('UG26CSE014').by, m.popup], [false, 'p', null]);
  m.type('12'); m.enter(); m.move(1); m.enter(); assert.equal(is('UG26CSE012'), true); m.choose(m.popup.at, false); assert.equal(is('UG26CSE012'), false);
  m.type('13'); m.enter(); m.type('5'); m.type(''); assert.equal(m.popup, null, 'a wrong number wiped with Backspace reaches nobody'); m.type('57'); m.enter(); m.type('14,13,'); assert.equal(m.line.length, 0); assert.equal(is('UG26CSE014'), true);
});
test('one undo takes back marking everyone', () => {
  const m = make(); m.type('13'); m.enter(); m.saved(m.batch(), list.map(s => [s.roll, 1, 'p'])); m.everyone([{ id: 'a', roll: 'UI24CS57' }, { id: 'b', roll: 'UG26CSE012' }]);
  m.undo(); assert.deepEqual(m.unmarked.map(s => s.roll), ['UG26CSE012', 'UI24CS57']); assert.deepEqual(m.batch().map(x => x.undoes), ['a', 'b']);
  m.undo(); assert.equal(m.batch()[2].undoes, 'id1');
});
