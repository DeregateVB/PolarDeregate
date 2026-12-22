// node tools/expansion-report.js <capture.json> [history.json] [trees.json ...] [--json]
// Prints the expansion planner's report from SAVED answers of the game. Reads files, writes to the screen, does nothing else.
'use strict';
const fs = require('fs'), path = require('path'), P = require('./expansion-planner.js'), { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const r1 = n => Math.round(n * 10) / 10, parse = v => typeof v === 'string' ? JSON.parse(v) : v, eur = n => n === null || n === undefined ? '?' : (n < 0 ? '-' : '') + 'EUR ' + Math.abs(Math.round(n)).toLocaleString('en-US');

function inputOf(cap, hist, trees, facts) {
  const now = cap.at, h = k => hist && hist[k] !== undefined ? parse(hist[k]) : null, bank = cap['/api/bank'] || {}, company = cap['/api/company'] || {};
  const world = P.readWorld({ buildings: cap['/api/production-buildings'], depots: cap.depots, routes: cap.routes, stops: cap['/api/stops'], company, trees });
  cap.depots.depots.forEach((d, i) => { world.depots[i].landEur = d.landPriceCents / 100; });
  const buyers = {}, sitePrices = {}, sites = {}, used = new Set();
  for (const r of world.routes) for (const s of r.stops) if (s.actions.includes('sell')) used.add(s.site || s.label);
  for (const x of facts.buyerReadings || []) {
    const r = world.routes.find(q => q.number === x.route), sells = r ? r.stops.filter(s => s.actions.includes('sell')) : [], raw = r && cap.routes.routes.find(q => q.number === x.route).stops.find(s => s.site);
    if (sells.length === 1 && raw.site.nearestPlace === x.place) { const k = PLAN.sellKey(sells[0]); buyers[k] = { at: Date.parse(x.at), goods: { ...((buyers[k] || {}).goods), [x.good]: { perHour: x.perHour } } }; if (x.price > 0) sitePrices[k] = { ...sitePrices[k], [x.good]: x.price }; }
  }
  for (const [from, p] of Object.entries(h('probes') || {})) for (const s of p.list) for (const [g, price] of Object.entries(s.prices)) { const id = g.toLowerCase().replace(/ /g, '_'); (sites[id] = sites[id] || []).push({ label: s.name + ' (' + s.km + ' km from ' + from + ')', km: s.km, price, at: p.at, name: s.name, from, inUse: used.has(s.name) || undefined }); }
  for (const x of facts.siteReadings || []) { const s = (sites[x.good] || []).find(q => q.from === x.from && q.name === x.name && q.km === x.km && q.price === x.price); if (s) s.perHour = x.perHour; }
  // a buyer we drive to anyway may take other goods too: its price list was seen from a building near it
  for (const r of world.routes) for (const s of r.stops) if (s.actions.includes('sell') && s.site) for (const [g, l] of Object.entries(sites)) { const x = l.find(q => q.name.startsWith(s.site + ',')), k = PLAN.sellKey(s); if (x && !(sitePrices[k] || {})[g]) sitePrices[k] = { ...sitePrices[k], [g]: x.price }; }
  const earnings = h('earnings'), day = (earnings && earnings.pnl && earnings.pnl.yesterday) || {}, buses = world.depots.filter(d => d.mode !== 'freight').reduce((n, d) => n + d.vehicles.length, 0);
  return { world, facts, now, prices: h('prices') || {}, buyers, sitePrices, sites, earnings, idle: cap.idle === undefined ? null : cap.idle, faresPerBus: buses && day.Fare ? Math.round(day.Fare / buses * 0.75) : 0,
    money: { cash: company.balanceCents / 100, loan: cap.loanRoom === undefined ? 0 : cap.loanRoom, debt: cap.debt === undefined ? 0 : cap.debt, rate: cap.rate || 0.015, profit: PLAN.profitOf(earnings, now), opCostPerDay: day['Operating costs'] ? -day['Operating costs'] : null, spent: 0 } };
}

function show(r) {
  const L = [], p = s => L.push(s), money = c => c.money ? '   before trucks ' + eur(c.money.evaluator) + ' - driving ' + eur(c.money.driving) + ' - what its trucks and raw goods earn today ' + eur(c.money.displaced) + ' = ' + eur(c.money.net) + ' a day; cost ' + (c.money.costEur === null ? '?' : eur(c.money.costEur + c.money.trucksEur)) + ', first earnings after ' + c.firstEarningsH + ' h' : '';
  p('EXPANSION REPORT (report only, nothing is bought or changed)  ' + new Date(r.at).toISOString().slice(0, 16) + 'Z');
  p('\n1. ONE RANKING, payable now'); r.ranking.forEach((x, i) => p((i + 1) + '. ' + x.what + '  ' + eur(x.costEur) + (x.netPerDay ? ', +' + eur(x.netPerDay) + '/day' : '') + (x.shortfallEur ? ', of it borrowed ' + eur(x.shortfallEur) : ''))); if (!r.ranking.length) p('- nothing is proven enough');
  if (r.waiting.length) { p('\n   worth it, but not payable now'); r.waiting.forEach(x => p('- ' + x.what + ' ' + eur(x.costEur) + ': ' + x.why)); }
  p('\n2. READY NEW CAPACITY'); r.candidates.forEach(c => p('- ' + c.what + '\n' + money(c))); if (!r.candidates.length) p('- none');
  p('\n3. UNRESOLVED (the figures assume that everything unknown turns out well: an upper limit, not a forecast)');
  for (const c of r.unresolved) { p('- ' + c.what + ': ' + c.why); if (c.money) p(money(c)); for (const [k, v] of Object.entries(c.checks || {})) p('   ' + k + ': needs ' + v.need + ' an hour, spare ' + v.spare + ' at ' + v.from + ' (makes ' + v.made + '; ' + v.users.map(u => u.who + ' takes ' + u.perHour).join(', ') + ')'); for (const t of c.trucks || []) p('   ' + t.leg + ': ' + t.perHour + ' an hour by ' + t.truck + ', lap ' + t.lapMin + ' min'); if (c.needs) p('   needs ' + c.needs); }
  p('\n   Existing factories without input'); r.starved.forEach(x => p('- ' + x.what + ' lacks ' + x.perHour + ' ' + x.lacks + ' an hour (' + x.cause + '); ' + (x.spareAt.length ? 'spare or sold raw at ' + x.spareAt.map(y => y.who + ' ' + r1(y.spare + y.soldRaw)).join(', ') : 'nobody has any to spare')));
  p('\n4. REJECTED'); r.rejected.forEach(c => p('- ' + c.what + ': ' + c.why)); r.notBought.forEach(c => p('- ' + c.what + ': ' + c.why));
  p('\n5. FREE SKILLS'); r.skills.slice(0, 6).forEach(s => p('- ' + s.what + ': ' + s.steps.join(', ') + ' (' + s.points + ' points, +' + eur(s.gainPerDay) + '/day)')); if (r.skills.length > 6) p('- and ' + (r.skills.length - 6) + ' smaller steps, together +' + eur(r.skills.slice(6).reduce((n, s) => n + s.gainPerDay, 0)) + '/day'); if (!r.skills.length) p('- none proven');
  p('\n6. MISSING INFORMATION'); r.missing.forEach(m => p('- ' + m.what + ' (' + m.why + '): blocks ' + m.blocks.join(', '))); if (r.askRoutes.length) p('- what the buyers of routes ' + r.askRoutes.join(', ') + ' take an hour');
  p('\n7. REPAYMENT: ' + (r.repayment.amount ? eur(r.repayment.amount) : 'none, ' + r.repayment.why)); if (r.laps) p('\nLap model: ' + r.laps.routes + ' real routes, mean error ' + r.laps.meanErrorPct + ' %');
  return L.join('\n');
}
module.exports = { inputOf, show };
if (require.main === module) {
  const files = process.argv.slice(2).filter(a => !a.startsWith('--')), read = f => JSON.parse(fs.readFileSync(f, 'utf8')), cap = read(files[0]), hist = files[1] ? read(files[1]) : null;
  const trees = files.slice(2).flatMap(f => Object.values(read(f).trees || {})).filter(Boolean), facts = read(path.join(__dirname, 'expansion-facts.json'));
  const r = P.planExpansion(inputOf(cap, hist && (hist.data || hist), trees, facts));
  console.log(process.argv.includes('--json') ? JSON.stringify(r, null, 1) : show(r) + '\n\nNot judged at all\n' + facts.notJudged.map(x => '- ' + x.what + ': ' + x.why).join('\n'));
}
