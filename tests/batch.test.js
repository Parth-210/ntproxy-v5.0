const test = require('node:test'), assert = require('node:assert/strict'), { blend } = require('../lib/batch');
const g = (program, branch, specialization, year) => ({ program, branch, specialization, year });
test('a classroom is described by what its students share', () => {
  const cse = g('B.Tech', 'CSE', null, 2025), ece = g('B.Tech', 'ECE', null, 2025), ai = g('B.Tech', 'CSE', 'AI-ML', 2025), old = g('B.Tech', 'CSE', null, 2024), m = g('M.Tech', 'CSE', 'DS & AI/ML', 2026);
  for (const [l, want] of [[[], null], [[cse], 'B.Tech CSE, 2025'], [[ai], 'B.Tech CSE AI-ML, 2025'], [[ece, cse], 'B.Tech CSE + ECE, 2025'], [[ai, cse], 'B.Tech CSE, 2025'], [[cse, ai], 'B.Tech CSE, 2025'], [[cse, old], 'B.Tech CSE, 2024 + 2025'], [[ai, m], 'B.Tech + M.Tech, 2025 + 2026'], [[g(null, null, null, null)], null]]) assert.equal(blend(l), want);
});
