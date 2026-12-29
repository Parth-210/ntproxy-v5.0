// The live database is older than some of the schema, and only the server can reach it. So the server adds what is missing when
// it starts. Each step can run again and again, and never removes anything.
const fs = require('fs'), path = require('path'), { q } = require('./db');
async function upgrade() {
  const sql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'), table = t => new RegExp(`CREATE TABLE ${t} [\\s\\S]*?\\n\\);`).exec(sql)[0].replace('TABLE', 'TABLE IF NOT EXISTS');
  for (const t of ['reports', 'report_images', 'admin_log', 'mark_requests']) await q(table(t));
  if (!(await q(`SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'professors' AND column_name = 'seen_at'`)).length) {
    await q('ALTER TABLE professors ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ');
    await q(`UPDATE professors p SET seen_at = l.at FROM (SELECT user_id, max(seen_at) AS at FROM logins WHERE role = 'professor' GROUP BY user_id) l WHERE l.user_id = p.id AND p.seen_at IS NULL`);
  }
}
module.exports = upgrade;
