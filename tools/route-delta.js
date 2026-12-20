// What did these routes earn between two ledger samples (kept by the Director in history/history.json after every measurement)?
// Usage: node tools/route-delta.js 137,142 [fromHH:MM] [file]   Prints hours, profit and costs per route and per hour; says so when there is only one sample.
const fs = require('fs'), path = require('path');
function routeDelta(ledger, numbers, fromMs) {
  const rows = (ledger || []).filter(l => l.t >= fromMs), a = rows[0], b = rows[rows.length - 1];
  if (!a || !b || a === b) return { samples: rows.length, note: 'need two samples after the start' };
  const hours = (b.t - a.t) / 36e5, get = (l, n) => (l.r || []).find(r => r[0] === n);
  return { samples: rows.length, hours: +hours.toFixed(2), routes: numbers.map(n => { const x = get(a, n), y = get(b, n); if (!y) return { route: n, note: 'not in the latest sample' }; const p = y[2] - (x ? x[2] : 0), c = y[3] - (x ? x[3] : 0); return { route: n, profit: Math.round(p), costs: Math.round(c), profitPerHour: Math.round(p / hours), since: x ? 'both samples' : 'route first seen in the latest sample' }; }) };
}
if (require.main === module) {
  const nums = (process.argv[2] || '').split(',').map(Number).filter(Boolean), [h, m] = (process.argv[3] || '00:00').split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0);
  const file = process.argv[4] || path.join(__dirname, '..', 'history', 'history.json');
  console.log(JSON.stringify(routeDelta(JSON.parse(fs.readFileSync(file, 'utf8')).data.ledger, nums, d.getTime()), null, 1));
}
module.exports = { routeDelta };
