// Keeps what an admin did, for the History page. Changes to attendance and passkey resets already have histories of their own.
// run: q, or the one from tx, so that the note and the change are saved together. type: people, classes or sessions.
// link: the page it is about, such as 'students=12'.
const note = (run, user, type, what, about, detail, link) => (user.role === 'admin' ? run('INSERT INTO admin_log (admin_id, type, what, about, detail, link) VALUES ($1,$2,$3,$4,$5,$6)', [user.id, type, what, about, detail || null, link || null]) : null);
module.exports = note;
