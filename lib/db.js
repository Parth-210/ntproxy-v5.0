const { Pool } = require('pg');
const { poolMax } = require('./config');

let pool;
function connect(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL must be set.');
  const u = new URL(url);
  const local = ['localhost', '127.0.0.1'].includes(u.hostname);
  u.searchParams.delete('sslmode'); u.searchParams.delete('channel_binding');
  // DATABASE_CA holds the provider's certificate when it isn't publicly trusted.
  const ssl = local ? false : { rejectUnauthorized: true, ...(process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA } : {}) };
  // Without these limits, one connection that died silently could keep its request, and in the end everyone, waiting for minutes.
  pool = new Pool({ connectionString: u.toString(), ssl, max: poolMax, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000, keepAlive: true, keepAliveInitialDelayMillis: 10000, statement_timeout: 15000, query_timeout: 20000, idle_in_transaction_session_timeout: 30000 });
  pool.on('error', e => console.warn('Idle database connection lost:', e.message));
  return pool;
}
const q = async (sql, args) => (await pool.query(sql, args)).rows;
const one = async (sql, args) => (await q(sql, args))[0] || null;

// Everything inside tx must use the client it is given. Asking the pool for a
// second connection here is what made sign-ins block each other in 4.x.
async function tx(fn) {
  const c = await pool.connect();
  let broken; const lost = e => { broken = e; }; c.on('error', lost); // unheard, a lost connection would stop the whole server
  try {
    await c.query('BEGIN');
    const out = await fn(async (sql, args) => (await c.query(sql, args)).rows);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(x => { broken = x; });
    throw e;
  } finally { c.off('error', lost); c.release(broken); }
}
module.exports = { connect, q, one, tx, close: () => pool.end() };
