// The live database is older than some of the schema, and only the server can reach it. So the server adds what is missing when
// it starts. Each step can run again and again, and never removes anything.
const missing = async (t, c) => !(await q(`SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2`, [t, c])).length;
const fs = require('fs'), path = require('path'), { q } = require('./db');
async function upgrade() {
  const sql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'), table = t => new RegExp(`CREATE TABLE ${t} [\\s\\S]*?\\n\\);`).exec(sql)[0].replace('TABLE', 'TABLE IF NOT EXISTS');
  for (const t of ['reports', 'report_images', 'admin_log', 'mark_requests', 'settings']) await q(table(t));
  // Before the launch only testers had set up a phone or had one reset.
  if (await missing('students', 'tester')) await q(`ALTER TABLE students ADD COLUMN tester BOOLEAN NOT NULL DEFAULT FALSE;
    UPDATE students s SET tester = TRUE WHERE EXISTS (SELECT 1 FROM passkeys k WHERE k.student_id = s.id) OR EXISTS (SELECT 1 FROM reset_requests r WHERE r.student_id = s.id)`);
  if (await missing('professors', 'seen_at')) {
    await q('ALTER TABLE professors ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ');
    await q(`UPDATE professors p SET seen_at = l.at FROM (SELECT user_id, max(seen_at) AS at FROM logins WHERE role = 'professor' GROUP BY user_id) l WHERE l.user_id = p.id AND p.seen_at IS NULL`);
  }
  // Whoever logged in before there was a welcome email knows NTProxy already.
  if (await missing('professors', 'welcomed')) await q(`ALTER TABLE professors ADD COLUMN welcomed BOOLEAN NOT NULL DEFAULT FALSE; UPDATE professors SET welcomed = TRUE WHERE seen_at IS NOT NULL`);
  for (const [t, c, type] of [['professors', 'put_aside', 'JSONB'], ['professors', 'self_added', 'BOOLEAN NOT NULL DEFAULT FALSE'], ['classrooms', 'by_scan', 'BOOLEAN NOT NULL DEFAULT FALSE'], ['roster', 'joined_in', 'UUID'], ['roster', 'missed', 'UUID[]'], ['roster', 'leave_asked', 'TIMESTAMPTZ'], ['roster', 'leave_kept', 'TIMESTAMPTZ'], ['sessions', 'joins', 'BOOLEAN NOT NULL DEFAULT FALSE'], ['sessions', 'took_out', 'TEXT[]']])
    if (await missing(t, c)) await q(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS ${c} ${type}`);
}
module.exports = upgrade;
