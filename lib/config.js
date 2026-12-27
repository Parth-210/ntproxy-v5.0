const dev = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
const secret = process.env.SESSION_SECRET || '';
// No fallback: a known secret would let anyone forge QR codes.
if (secret.length < 32) throw new Error('SESSION_SECRET must be set and at least 32 characters long.');
const origin = process.env.RP_ORIGIN || process.env.BASE_URL || (dev ? 'http://localhost:3000' : '');
if (!origin) throw new Error('RP_ORIGIN must be set, for example https://ntproxy.in');
module.exports = {
  dev, secret,
  origin: origin.replace(/\/$/, ''),
  rpID: process.env.RP_ID || new URL(origin).hostname,
  poolMax: Number(process.env.DB_POOL_MAX) || 10,
  // How long students can scan. The projector can add 5 minutes, but only in the last 3.
  qrMinutes: 10, addMinutes: 5, addWhenLeft: 3,
  // The attendance percentage the college asks for.
  minAttendance: Math.min(99, Math.max(1, Math.round(Number(process.env.MIN_ATTENDANCE)) || 75))
};
