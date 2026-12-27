// One line for who is in a classroom, from the groups in it: { program, branch, specialization, year }.
// Whatever everyone shares is shown once, and what differs is joined: "B.Tech CSE + ECE, 2025". A specialization
// is named only when every student has it, so CSE with CSE AI-ML is just CSE.
function blend(groups) {
  const all = k => [...new Set(groups.map(g => g[k]).filter(Boolean))].sort(), programs = all('program'), special = groups[0]?.specialization;
  const what = programs.length > 1 ? programs.join(' + ') : [...programs, all('branch').join(' + '), groups.every(g => g.specialization === special) && special].filter(Boolean).join(' ');
  return [what, all('year').join(' + ')].filter(Boolean).join(', ') || null;
}
module.exports = { blend };
