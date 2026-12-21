// What did these routes book between two ledger samples (the Director keeps one after every measurement in history/history.json)?
// Usage: node tools/route-delta.js 137,142 [from HH:MM today or YYYY-MM-DDTHH:MM] [created:142=20:42] [changed:137=20:35] [file]
// A ledger row r = [route number, bus flag, all-time profit, all-time costs] (game totals counted on its server). The difference between two samples is
// what the route BOOKED in between. It is NOT incremental profitability: no baseline, nothing about the trucks' alternative use, and goods that a route
// hands to a factory (supply stop) book nothing on that route; the value shows up on the route or building that sells the product. The tool says so.
const fs = require('fs'), path = require('path');
const MIN_HOURS = 8;   // as LEDGER.minHours in the script: shorter windows are not judged
function routeDelta(ledger, numbers, fromMs, o = {}) {
  const created = o.created || {}, changed = o.changed || {};
  const rows = (ledger || []).filter(l => l.t >= fromMs), a = rows[0], b = rows[rows.length - 1];
  const caveats = ['Booked difference between two samples, not incremental profitability: no baseline, no alternative use of the trucks.',
    'A supply stop (goods handed to a factory) books nothing here; the product is sold on another route: judge a chain together.',
    'Vehicle changes between the samples are not visible in the totals.'];
  if (!a || !b || a === b) return { samples: rows.length, note: 'need two samples after the start', caveats };
  const hours = (b.t - a.t) / 36e5, get = (l, n) => (l.r || []).find(r => r[0] === n);
  if (hours < MIN_HOURS) caveats.push('Window of ' + hours.toFixed(1) + ' h is shorter than ' + MIN_HOURS + ' h: too short for any per-hour or per-day figure.');
  return { samples: rows.length, from: a.t, to: b.t, hours: +hours.toFixed(2), caveats, routes: numbers.map(n => {
    const x = get(a, n), y = get(b, n);
    if (!y) return { route: n, note: 'not in the latest sample (deleted or not yet existing)' };
    const profit = y[2] - (x ? x[2] : 0), costs = y[3] - (x ? x[3] : 0), out = { route: n, profitBooked: Math.round(profit), costsBooked: Math.round(costs) };
    if (x && y[3] < x[3]) return { route: n, note: 'costs fell: the route number was reused or the route replaced, nothing to compare' };   // profit is net and may fall (a route that only supplies a factory books costs and no sales); costs only grow
    const start = x ? a.t : created[n], h = start !== undefined ? (b.t - start) / 36e5 : null;
    out.observedHours = h === null ? null : +Math.max(0, h).toFixed(2);
    out.basis = x ? 'both samples' : start !== undefined ? 'created at the given time (all totals since then)' : 'route is new in the latest sample and its creation time was not given: no per-hour figure';
    if (changed[n] && changed[n] > a.t && changed[n] < b.t) out.warning = 'the route was changed inside the window: the figure mixes the old and the new form';
    if (h !== null && h >= MIN_HOURS) out.profitBookedPerHour = Math.round(profit / h);
    return out;
  }) };
}
if (require.main === module) {
  const args = process.argv.slice(2), nums = (args[0] || '').split(',').map(Number).filter(Boolean), at = s => { if (/\d{4}-\d\d-\d\d/.test(s)) return new Date(s).getTime(); const [h, m] = s.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
  const map = p => Object.fromEntries(args.filter(x => x.startsWith(p)).map(x => x.slice(p.length).split('=')).map(([k, v]) => [+k, at(v)]));
  const from = args.slice(1).find(x => /^(\d{4}-\d\d-\d\dT)?\d\d:\d\d$/.test(x)), file = args.slice(1).find(x => /\.json$/.test(x)) || path.join(__dirname, '..', 'history', 'history.json');
  console.log(JSON.stringify(routeDelta(JSON.parse(fs.readFileSync(file, 'utf8')).data.ledger, nums, from ? at(from) : 0, { created: map('created:'), changed: map('changed:') }), null, 1));
}
module.exports = { routeDelta, MIN_HOURS };
