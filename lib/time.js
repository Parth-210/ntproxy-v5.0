// Spreadsheets always use India time, wherever the server runs.
const f = o => { const x = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', ...o }); return d => x.format(new Date(d)).replace(',', ''); };
module.exports = { date: f({}), dayTime: f({ hour: '2-digit', minute: '2-digit' }) };
