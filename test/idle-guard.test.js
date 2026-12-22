// v0.56.2: unknown idle trucks never buy. Live Dec 22: empty browser, no sample yet, six trucks bought with 33 free.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return src.slice(a, b); };

const NOW = 1e12, MIN = 60000;
// the live shape: full-slot depots except where six trucks fitted
const depot = (number, used, mode = 'freight') => ({ mode, number, slots: 14, used, parks: mode === 'freight' ? ['van', 'box_truck'] : ['solo_bus'], next: null });
const six = [depot(2, 13), depot(3, 13), depot(4, 12), depot(5, 13), depot(6, 13)];
const plan = idle => PLAN.capitalPlan({ cash: 127481, depots: six, waiting: 0, idle, spent: 0, dayLimit: 591135 });
const trucks = p => p.actions.filter(a => a.kind === 'vehicle').length;

for (const [name, samples] of Object.entries({
  'nothing stored (browser wiped)': [], undefined: undefined, null: null, 'not a list': 'x', 'a damaged sample': [null], 'no number': [[NOW, undefined, 0]], 'null count': [[NOW, null, 0]],
  'text count': [[NOW, '0', 0]], negative: [[NOW, -1, 0]], fraction: [[NOW, 0.5, 0]], 'no time': [[undefined, 0, 0]], 'from the future': [[NOW + MIN, 0, 0]], 'stale restored sample': [[NOW - 11 * MIN, 0, 0]],
})) {
  test('idle count unknown (' + name + '): nothing is bought and the reason is said', () => {
    const idle = PLAN.idleCount(samples, NOW);
    assert.strictEqual(idle, null);
    const p = plan(idle);
    assert.strictEqual(trucks(p), 0);
    assert.strictEqual(p.skipped.filter(x => x.why === 'the idle truck count is unknown').length, 5);
  });
}

test('a value passed straight to the planner is checked too', () => {
  for (const bad of [undefined, null, NaN, -1, '0', 1.5]) assert.strictEqual(trucks(plan(bad)), 0, String(bad));
});

test('a valid zero buys what pays; a valid positive count above the limit buys nothing', () => {
  assert.strictEqual(trucks(plan(PLAN.idleCount([[NOW - MIN, 0, 0]], NOW))), 3);   // v0.57.1: at most idle limit + 1 a pass
  const busy = plan(PLAN.idleCount([[NOW - MIN, 36, 52]], NOW));
  assert.strictEqual(trucks(busy), 0);
  assert.ok(!busy.skipped.some(x => /unknown/.test(x.why)));
});

test('a count that arrives later is used: nothing is blocked for good', () => {
  const samples = [];
  assert.strictEqual(PLAN.idleCount(samples, NOW), null);
  samples.push([NOW + MIN, 0, 0]);
  assert.strictEqual(PLAN.idleCount(samples, NOW + 2 * MIN), 0);
  assert.strictEqual(PLAN.idleCount(samples, NOW + 11 * MIN), 0, 'still within 10 minutes of the sample');
  assert.strictEqual(PLAN.idleCount(samples, NOW + 12 * MIN), null);
});

test('a purchase makes the older sample unusable', () => {
  assert.strictEqual(PLAN.idleCount([[NOW - 2 * MIN, 0, 0]], NOW, NOW - MIN), null);
  assert.strictEqual(PLAN.idleCount([[NOW - MIN, 0, 0]], NOW, NOW - 2 * MIN), 0);
});

test('depot level-ups wait for the count too; buses keep their own passenger guard', () => {
  const d = { mode: 'freight', number: 1, slots: 9, used: 9, parks: ['van', 'box_truck'], next: { parks: ['van', 'box_truck'], level: 2, slots: 11, costEur: 1000 } };
  assert.deepStrictEqual(PLAN.capitalPlan({ cash: 9e5, depots: [d], idle: null }).actions, []);
  assert.strictEqual(PLAN.capitalPlan({ cash: 9e5, depots: [d], idle: 0 }).actions.length, 1);
  assert.deepStrictEqual(PLAN.capitalPlan({ cash: 9e5, depots: [depot(1, 12, 'passenger')], waiting: undefined, idle: 0 }).actions, []);
});

test('the sample is not part of the backup, so an unreachable or restored server cannot supply one; the pass reads it only through idleCount', () => {
  const keys = cut('const HISTORY = {', '};');
  assert.doesNotMatch(keys, /'idle'/);
  assert.strictEqual((src.match(/load\('idle', \[\]\)\.slice\(-1\)/g) || []).length, 0);
  assert.match(src, /idleNow = idleCount\(load\('idle', \[\]\), Date\.now\(\)[\s\S]{0,1200}idle: idleNow,/);
});

test('a free-truck list that was not read is marked unknown, a real zero is not', async () => {
  const run = async (button, rows) => {
    const li = t => ({ t, closest: () => ({}) }), b = button && { t: button, getAttribute: () => 'true', click() {}, parentElement: { querySelectorAll: () => [] } };
    const env = { txt: e => e.t, document: { querySelectorAll: q => q === 'button' ? (b ? [b] : []) : rows.map(li) }, load: (k, d) => d, waitFor: async f => f() || null,
      idleByUnit: l => ({ pallets: l.length, t: 0 }), idleNums: l => l.map((x, i) => i), unitOfModel: () => 'pallets', weightOfModel: () => 1 };
    return vm.runInContext('let idle;' + cut('  async function idleTrucks() {', '  const offerItems = () => {') + '; idleTrucks()', vm.createContext(env));
  };
  assert.strictEqual((await run(null, [])).known, false, 'no button on screen');
  assert.strictEqual((await run('3 vehicles free for a job', [])).known, false, 'the list did not come');
  assert.strictEqual((await run('0 vehicles free for a job', [])).known, true);
  assert.strictEqual((await run('1 vehicle free for a job', ['Stoltra Cityliner #9'])).known, true);
  assert.match(src, /if \(free\.known\) sampleIdle\(0, 0, offers\)/);
});

test('routes pass: the depot list decides whether "no free truck" is known', async () => {
  const run = async (listed, snap) => {
    const env = { editorTrucks: async () => listed, fresh_: () => snap, RIGS: { box: { models: ['Stoltra Cityliner'] } }, loadOf: () => 15, load: (k, d) => d, save() {}, log() {}, canHaul: () => true, snapVehicle: () => ({}), heldForTrial: () => false };
    return (await vm.runInContext(cut('  const haulers = async', '  // ---------------------------------------------------------------- v0.30.0') + '; haulers("box", 8)', vm.createContext(env))).known;
  };
  const snap = vehicles => ({ depots: [{ mode: 'freight', number: 8, vehicles }, { mode: 'passenger', number: 8, vehicles: [] }] });
  assert.strictEqual(await run([], snap([{ num: 1 }])), false, 'the depot has trucks but none were listed');
  assert.strictEqual(await run([], snap([])), true, 'a new empty depot');
  assert.strictEqual(await run([{ model: 'Stoltra Cityliner', num: 1, others: '', checked: true }], snap([{ num: 1 }])), true);
  assert.strictEqual(await run([], null), false);
});

test('routes pass: no rig without a read truck list; with one it is bought', async () => {
  const run = async freeKnown => {
    const bought = [], notes = [];
    const env = { fleetNow: () => [], need: v => v, PARSE: { header: () => ({ cash: 1e6 }) }, document: { querySelector: () => null }, load: (k, d) => d, save() {}, may: () => true, openOps: () => [], rigVeto: () => null, RIGS: { box: { tractor: 'Stoltra Cityliner', trailer: null, cost: 7500 } },
      mayBuy: () => null, RIG_UPKEEP: 0, loanRoom: () => ({ available: 0 }), readDepotInfos: async () => [], pickDepot: () => ({ n: 1, free: 1 }), ROUTING: { cashReserve: 20000 }, asAbort: f => f(), opsLog: {},
      guardedBuy: async () => bought.push(1), recordAct() {}, coupleTrailers: async () => {}, reservedSeen: null, soonAgain: false };
    const buyRigs = vm.runInContext(cut('  async function buyRigs(', '  // one building that cannot be served') + '; buyRigs', vm.createContext(env));
    await buyRigs([{ name: 'F', rig: 'box', perDay: 5000, freeKnown }], notes);
    return { bought: bought.length, notes };
  };
  for (const unknown of [undefined, false, null]) {
    const r = await run(unknown);
    assert.strictEqual(r.bought, 0);
    assert.match(r.notes[0], /not read/);
  }
  assert.strictEqual((await run(true)).bought, 1);
  assert.strictEqual((src.match(/job\.wants\.push\(\{ freeKnown: free\.known, /g) || []).length, 4);
  assert.strictEqual((src.match(/job\.wants\.push\(/g) || []).length, 4);
});
