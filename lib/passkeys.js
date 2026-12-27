// Removes a student's passkey and signs them out everywhere. To add a new one
// they must confirm a code sent to their college email.
const clear = async (run, student) => {
  await run('DELETE FROM passkeys WHERE student_id = $1', [student]);
  await run(`DELETE FROM logins WHERE role = 'student' AND user_id = $1`, [student]);
};
// A reset without waiting for a request. It settles the student's own request too, if they
// had sent one, and is kept in the list admins see. by is { admin } or { professor }.
async function reset(run, student, by) {
  const who = [student, by.admin || null, by.professor || null];
  const [open] = await run(`UPDATE reset_requests SET status = 'approved', decided_by = $2, professor_id = $3, decided_at = now() WHERE student_id = $1 AND status = 'pending' RETURNING id`, who);
  if (!open) await run(`INSERT INTO reset_requests (student_id, status, decided_by, professor_id, decided_at) VALUES ($1, 'approved', $2, $3, now())`, who);
  await clear(run, student);
}
module.exports = { clear, reset };
