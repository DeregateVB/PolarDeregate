// node tools/company-report.js <capture.json> [history.json] [trees.json ...] [--json] [--top=12]
// Prints complete operating configurations compared with today's company, from SAVED answers of the game. Reads files, writes to the screen, does nothing else.
'use strict';
const fs = require('fs'), path = require('path'), C = require('./company-planner.js'), { inputOf } = require('./expansion-report.js');
const eur = n => (n < 0 ? '-' : '+') + 'EUR ' + Math.abs(Math.round(n)).toLocaleString('en-US');
function show(r, top = 12) {
  const L = [], p = s => L.push(s), b = r.baseline.sim, one = (x, i) => {
    p((i + 1) + '. [' + x.state + '] ' + eur(x.netDay) + ' a day after interest; cost EUR ' + x.cost.toLocaleString('en-US') + (x.waitH ? ', ready after ' + Math.round(x.waitH) + ' h' : '')); x.steps.forEach(s => p('     - ' + s));
    p('     sales ' + eur(x.money.sales) + ', production ' + eur(x.money.production) + ', driving ' + eur(x.money.driving) + ', upkeep and what its trucks earn today ' + eur(x.money.upkeepAndDisplaced) + ', interest ' + eur(-x.interestDay));
    if (x.better.length) p('     more: ' + x.better.join('; ')); if (x.displaced.length) p('     less: ' + x.displaced.join('; ')); if (x.assumptions.length) p('     assumed: ' + x.assumptions.join('; '));
    if (x.seed && x.steps.length > 1) p('     first step alone: ' + eur(x.seedAloneDay) + ' a day');
  };
  p('WHOLE-COMPANY REPORT (report only, nothing is bought or changed)  ' + new Date(r.at).toISOString().slice(0, 16) + 'Z');
  p('\n1. TODAY, with the works under way finished (calculated, goods chains only)\n   sales ' + eur(b.money.sales) + ', production -' + Math.round(b.money.production) + ', driving -' + Math.round(b.money.driving) + ', upkeep -' + Math.round(b.money.upkeep) + ' = ' + eur(b.money.net) + ' a day');
  p('   below 95 %: ' + Object.entries(b.runs).filter(([, x]) => x.run < 0.95).map(([k, x]) => k + ' ' + Math.round(x.run * 100) + ' % (' + (x.input <= x.output ? 'input' : 'output') + ')').join(', '));
  p('   stops where nothing changes hands: ' + (Object.entries(b.routes).filter(([, x]) => x.dead.some(Boolean)).map(([k, x]) => 'route ' + k + ' (' + x.dead.map((d, i) => d ? i + 1 : 0).filter(Boolean).join(', ') + ')').join('; ') || 'none') + '\n   trucks that cannot carry their goods: ' + (Object.entries(b.routes).filter(([, x]) => x.bad.length).map(([k, x]) => 'route ' + k + ' #' + x.bad.join(' #')).join('; ') || 'none'));
  p('\n2. ONE PLAN out of all packages (each judged after the ones before it, so nothing is used twice)'); r.plan.forEach(one); if (!r.plan.length) p('- keep the company as it is'); else p('   together ' + eur(r.planTotal.netDay) + ' a day after interest, cost EUR ' + r.planTotal.cost.toLocaleString('en-US'));
  p('\n3. PACKAGES, each alone against today'); r.packages.filter(x => x.worth > 0).slice(0, top).forEach(one);
  p('\n4. WORSE THAN TODAY, even with everything that would help'); r.packages.filter(x => x.worth <= 0).slice(0, 25).forEach(x => p('- ' + eur(x.netDay) + ' a day: ' + x.steps.join(' + ')));
  if (r.notes.length) p('\n5. ' + r.notes.join('; ')); return L.join('\n');
}
module.exports = { show };
const WT = require('worker_threads'), inputFrom = files => { const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), hist = files[1] ? read(files[1]) : null; return inputOf(read(files[0]), hist && (hist.data || hist), files.slice(2).flatMap(f => Object.values(read(f).trees)).filter(Boolean), read(path.join(__dirname, 'expansion-facts.json'))); };
if (!WT.isMainThread && WT.workerData && WT.workerData.companyFiles) WT.parentPort.postMessage(C.searchPart(inputFrom(WT.workerData.companyFiles), WT.workerData.k, WT.workerData.of));
else if (require.main === module) (async () => {
  const files = process.argv.slice(2).filter(a => !a.startsWith('--')), of = 3, input = inputFrom(files);
  const parts = await Promise.all(Array.from({ length: of }, (_, k) => new Promise((yes, no) => new WT.Worker(__filename, { workerData: { companyFiles: files, k, of } }).on('message', yes).on('error', no))));
  const top = (process.argv.find(a => a.startsWith('--top=')) || '').slice(6), r = C.planCompany(input, parts.flat());
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ...r, ctx: undefined, baseline: undefined, packages: r.packages.map(x => ({ ...x, cfg: undefined })) }, null, 1)); else console.log(show(r, +top || 12));
})();
