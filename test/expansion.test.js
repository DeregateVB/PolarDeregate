// The report-only expansion planner: tools/expansion-planner.js. Real recipes from fixtures/api-skill-trees.json, one invented type.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const P = require('../tools/expansion-planner.js'), { PLAN } = require('../polarlogix-dispatch-advisor.user.js'), FACTS = require('../tools/expansion-facts.json'), RAW = require('../fixtures/api-skill-trees.json');
const NOW = 1e12, copy = o => JSON.parse(JSON.stringify(o)), TYPES = ['quarry', 'concrete_plant', 'farm', 'mill', 'dairy', 'forestry', 'sawmill', 'cement_works'];
const CARGO = { gravel: 'bulk', sand: 'bulk', limestone: 'bulk', concrete: 'bulk', cement: 'bulk', grain: 'bulk', flour: 'general', logs: 'heavy', timber: 'heavy', milk: 'liquid', dairy_products: 'refrigerated' };
const list = (g, u) => g ? [{ good: g, units: u }] : [], title = g => g[0].toUpperCase() + g.slice(1).replace(/_/g, ' ');
// a building that makes `out` units and takes `inn` units an hour
const b = (key, inn, out, more = {}) => { const recipe = { cycleSec: 3600, inputs: list(...inn), outputs: list(...out) }; return { key, type: key.split(' ')[0], number: +key.split(' ')[1], level: 1, pos: [7, 51.2], stock: [], skillPoints: 0, landEur: 2600, upkeepEur: 100, stall: null, construction: null, recipe, terms: { batch: 1, sec: 3600, cost: 0, inputs: recipe.inputs, outputs: recipe.outputs }, next: { level: 2, costEur: 100000, minutes: 2160, batch: 1.2, upkeepEur: 160 }, ...more }; };
const type = (t, inn, out, more = {}) => ({ type: t, max: 5, nextLevel: 26, land: null, upkeepEur: 140, recipes: [{ id: out[0], inputs: list(...inn), outputs: list(...out), cycleSec: 3600, costEur: 10, locked: false, unlockedBy: null }], ...more });
const semi = (num, body = 'tipper', more = {}) => ({ num, model: body === 'low_loader' ? 'grubner_schwerzug' : 'norrig_zugpferd', class: 'semi', tractor: true, reserved: false, boughtAt: NOW - 30 * 864e5, trailer: { model: 'norrig_kippauflieger', body, cap: 27 }, ...more });
const at = (lon, lat) => [7 + lon, 51.2 + lat], stop = (label, actions, pos) => ({ label, actions, pos });
const route = (number, good, stops, vehicles, lapSec = 1500) => ({ number, kind: 'freight', mode: 'loop', goods: [good], stops, vehicles, lapSec });
// simple laps at several distances, so that lap times can be learned (they carry nothing of interest)
const teach = [1, 3, 6, 10].map((d, i) => route(90 + i, 'logs', [stop('forestry 9', ['collect'], at(0, 0.9)), stop('Port ' + i, ['sell'], at(0, 0.9 + d / 111))], [90 + i], 1200 + d * 2 * 1.3 * 50));
const depot = more => ({ number: 1, mode: 'freight', level: 4, slots: 14, used: 14, free: 0, parks: ['van', 'box_truck', 'rigid', 'semi'], trailerSpaces: 8, trailerRoom: 0, construction: null, next: null, landEur: 5000, vehicles: [], ...more });
// their stops carry no position here: they teach no lap time and lend no truck
// Quarry 3 feeds Cement works 1; a second works is allowed. Four trucks work on contracts for `earn` a day each
function input({ stone = 60, more = [], types = [type('cement_works', ['limestone', 24], ['cement', 19.2])], refill = 50, price = 37, earn = 500, routes = [], trucks = [5, 6, 7, 8], facts = FACTS, money = {}, depots = [], vehicles = [], limits = {}, ...rest } = {}) {
  const fleet = [semi(1), semi(2)].concat(teach.map((_, i) => semi(90 + i, 'low_loader')), trucks.map(n => semi(n)), vehicles);
  const world = { buildings: [b('quarry 3', [], ['limestone', stone]), b('cement_works 1', ['limestone', 24], ['cement', 19.2], { pos: at(0, 0.002) }), b('forestry 9', [], ['logs', 5], { pos: at(0, 0.9) })].concat(more), types, cargo: CARGO,
    routes: [route(1, 'limestone', [stop('quarry 3', ['collect'], null), stop('cement_works 1', ['supply'], null)], [1], 3000), route(2, 'cement', [stop('cement_works 1', ['collect'], null), stop('Site', ['sell'], null)], [2], 4000)].concat(teach, routes),
    depots: [depot({ vehicles: fleet })].concat(depots), limits: { freight: { max: 1, next: 25 }, passenger: { max: 0, next: 25 }, ...limits }, stops: null, company: null };
  return { world, facts, now: NOW, prices: { Cement: 37, Limestone: 6, Logs: 9 }, buyers: { Site: { at: NOW, goods: { cement: { perHour: 20 } } } }, sites: { cement: [{ label: 'New site', km: 5, price, at: NOW, ...(refill === null ? {} : { perHour: refill }) }] },
    earnings: { at: NOW, vehicles: fleet.map(v => ({ num: v.num, profit: earn * 7 })) }, idle: 0, faresPerBus: 0, money: { cash: 300000, loan: 200000, debt: 2000000, rate: 0.015, profit: 800000, opCostPerDay: 250000, spent: 0, ...money }, ...rest };
}
const run = o => P.planExpansion(input(o)), find = (r, what) => r.candidates.concat(r.unresolved, r.rejected).find(c => c.what === what);

test('a second cement works is ready when stone, trucks and a buyer are proven, and joins the one ranking', () => {
  const r = run(), c = find(r, 'Cement works 2');
  assert.strictEqual(c.state, 'ready', c.why);
  assert.deepStrictEqual([c.checks['input limestone'].need, c.checks['input limestone'].spare, c.share], [24, 36, 1]);
  assert.ok(c.money.net > 0 && c.money.net < c.money.evaluator && c.money.evaluator < c.money.revenue, 'net < before trucks < revenue');
  assert.strictEqual(c.money.net, Math.round(c.money.evaluator - c.money.driving - c.money.displaced));
  assert.ok(c.firstEarningsH > 12);
  assert.ok(c.site.kmFromPartner >= 5, 'as far from its own kind as the game asks');
  assert.strictEqual(r.ranking[0].what, 'New: Cement works 2');
});

test('all eight types of today are looked at, each with a stated reason', () => {
  const raw = { ...RAW, types: RAW.types.map(t => ({ ...t, maxBuildings: 9, upkeepCentsPerDay: 10000 })) };
  const w = P.readWorld({ buildings: raw, depots: { depots: [], maxDepots: 0, maxBusDepots: 0 }, routes: { routes: [] } }), r = P.planExpansion({ world: w, facts: FACTS, now: NOW, prices: {}, buyers: {}, sites: {}, idle: 0, money: { cash: 0, loan: 0, debt: 0 } });
  const all = r.candidates.concat(r.unresolved, r.rejected);
  for (const t of TYPES) { const c = all.find(x => x.type === t); assert.ok(c && c.why && c.why.length > 5, t + ': ' + JSON.stringify(c)); }
  assert.strictEqual(r.candidates.length, 0, 'without routes, prices and buyers nothing is ready');
});

test('a type the game does not have today needs no code', () => {
  for (const f of ['../tools/expansion-planner.js', '../polarlogix-dispatch-advisor.user.js']) assert.ok(!/glass_?works/i.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  assert.ok(!TYPES.some(t => fs.readFileSync(path.join(__dirname, '../tools/expansion-planner.js'), 'utf8').includes("'" + t + "'")), 'no type is named in the planner');
  const o = { types: [type('glassworks', ['limestone', 24], ['glass', 20])], facts: { ...FACTS, build: { ...FACTS.build, glassworks: { costEur: 30000, hours: 10 } } } }, i = input(o);
  i.world.cargo.glass = 'bulk'; i.sites.glass = [{ label: 'Glazier', km: 4, price: 40, at: NOW, perHour: 40 }];
  const c = find(P.planExpansion(i), 'Glassworks 1');
  assert.strictEqual(c.state, 'ready', c.why);
  const u = P.planExpansion({ ...i, facts: FACTS }), v = find(u, 'Glassworks 1');
  assert.deepStrictEqual([v.state, /building price/.test(v.why)], ['unresolved', true], 'its price is not guessed');
});

test('insufficient input: a full store is no supply', () => {
  const i = input({ stone: 30 }); i.world.buildings[0].stock = [{ good: 'limestone', side: 'output', amount: 783, capacity: 810 }];
  const c = find(P.planExpansion(i), 'Cement works 2');
  assert.strictEqual(c.state, 'rejected'); assert.match(c.why, /too little spare limestone: 6 of 24/);
  assert.match(find(run({ types: [type('dairy', ['milk', 24], ['dairy_products', 19])] }), 'Dairy 1').why, /nobody in the company makes milk/);
});

test('an existing factory that stands for want of the same good comes first', () => {
  const c = find(run({ more: [b('cement_works 3', ['limestone', 24], ['cement', 19], { pos: at(0.3, 0), stall: { reason: 'missing_inputs', good: 'limestone' } })] }), 'Cement works 4');
  assert.strictEqual(c.state, 'rejected'); assert.match(c.why, /Cement works 3 already stands for want of limestone/);
});

test('insufficient transport', () => {
  const o = { trucks: [], facts: { ...FACTS, vehicles: [] } }, i = input(o);
  i.world.routes[0].lapSec = i.world.routes[1].lapSec = 4000;   // their own trucks have no time to lend
  i.world.depots[0].vehicles.forEach(v => { v.reserved = true; });
  const c = find(P.planExpansion(i), 'Cement works 2');
  assert.strictEqual(c.state, 'rejected'); assert.match(c.why, /no truck can carry its limestone/);
});

test('insufficient downstream capacity: the only taker is another factory that is already served', () => {
  const plant = b('concrete_plant 1', ['cement', 10], ['concrete', 20], { pos: at(0, 0.03) });
  const c = find(run({ more: [plant], routes: [route(3, 'cement', [stop('cement_works 1', ['collect'], at(0, 0.002)), stop('concrete_plant 1', ['supply'], at(0, 0.03))], [5])], refill: 5 }), 'Cement works 2');
  assert.strictEqual(c.state, 'rejected'); assert.match(c.why, /buyer takes no more cement/);
});

test('one buyer shared by several suppliers is given out once', () => {
  const r = run({ stone: 90, refill: 25 });
  assert.strictEqual(find(r, 'Cement works 2').state, 'ready');
  assert.notStrictEqual((find(r, 'Cement works 3') || {}).state, 'ready', 'the 25 t an hour are used up by the first');
  assert.strictEqual(r.ranking.filter(x => x.kind === 'new').length, 1);
  const both = run({ stone: 80, refill: 60 });
  assert.strictEqual(both.ranking.filter(x => x.kind === 'new').length, 2, 'room for both: both');
});

test('proposals that need the same stone or the same trucks do not both count them', () => {
  const stone = run({ stone: 58, refill: 100 });   // 34 spare: one works needs 24, the second would find 10
  assert.strictEqual(stone.candidates.length, 1);
  assert.match(find(stone, 'Cement works 3').why, /too little spare limestone: 10 of 24/);
  const i = input({ stone: 200, refill: 200, trucks: [5], facts: { ...FACTS, vehicles: FACTS.vehicles.map(v => ({ ...v, class: 'none' })) } });
  i.world.routes[0].lapSec = i.world.routes[1].lapSec = 4000;
  const names = P.planExpansion(i).candidates.flatMap(c => c.trucks.map(t => t.truck)), used = P.planExpansion(i).candidates.map(c => new Set(c.trucks.map(t => t.truck)));
  for (const t of new Set(names)) if (/from contracts/.test(t)) assert.strictEqual(used.filter(s => s.has(t)).length, 1, t);
});

test('works under way count: an upgrade in progress already uses its input', () => {
  const o = { stone: 42 };
  assert.strictEqual(find(run(o), 'Cement works 2').state, 'ready', '18 of 24 spare');
  const i = input(o); i.world.buildings[1].construction = { toLevel: 2 }; i.world.buildings[1].next.batch = 1.4;
  const c = find(P.planExpansion(i), 'Cement works 2');
  assert.strictEqual(c.state, 'rejected'); assert.match(c.why, /too little spare limestone: 8.4/);
});

test('what an upgrade needs is not given to it when another route already uses the same supplier', () => {
  // the shared evaluator looks at one route's takers only; two factories on separate routes of one quarry would both be promised the rest
  const o = { stone: 50, more: [b('cement_works 2', ['limestone', 24], ['cement', 19.2], { pos: at(0.09, 0) })], types: [type('cement_works', ['limestone', 24], ['cement', 19.2], { max: 2 })],
    routes: [route(3, 'limestone', [stop('quarry 3', ['collect'], at(0, 0)), stop('cement_works 2', ['supply'], at(0.09, 0))], [5]), route(4, 'cement', [stop('cement_works 2', ['collect'], at(0.09, 0)), stop('Site B', ['sell'], null)], [6])] };
  const i = input(o); i.buyers.Site.goods.cement.perHour = 90; i.buyers['Site B'] = { at: NOW, goods: { cement: { perHour: 90 } } };
  const plain = PLAN.upgradeQueue({ buildings: i.world.buildings, routes: i.world.routes, vehicles: i.world.depots[0].vehicles, prices: i.prices, buyers: i.buyers, now: NOW }).queue.map(u => u.keys.join('+'));
  assert.ok(plain.includes('cement_works 1') && plain.includes('cement_works 2'), 'the evaluator alone: ' + plain);
  const r = P.planExpansion(i);
  assert.ok(!r.ranking.some(x => /^Cement works/.test(x.what)), JSON.stringify(r.ranking));
  assert.ok(r.notBought.some(x => /limestone is already used by others/.test(x.why)));
});

test('unknown recipe, buyer, price, cost, limit or truck figures never approve anything', () => {
  const state = (o, fix) => { const i = input(o); if (fix) fix(i); const r = P.planExpansion(i), c = find(r, 'Cement works 2'); assert.ok(!r.ranking.some(x => x.kind === 'new'), c.why); assert.ok(r.repayment.amount === 0 && c.state === 'unresolved', JSON.stringify(r.repayment)); return c; };
  assert.match(state({ refill: null }).why, /what the buyer of cement takes an hour/);
  assert.ok(state({ refill: null }).money.net > 0, 'an upper limit is shown, marked as unresolved');
  assert.match(state({}, i => { i.sites = {}; }).why, /no known buyer/);
  assert.match(state({}, i => { i.sites.cement[0].at = NOW - 4 * 864e5; }).why, /no known buyer/, 'an old price is no evidence');
  assert.match(state({ facts: { ...FACTS, build: {} } }).why, /building price/);
  assert.match(state({}, i => { i.world.types[0].recipes = []; }).missing[0].what, /recipe/);
  assert.match(state({}, i => { i.world.types[0].max = null; }).why, /how many are allowed/);
  assert.match(state({}, i => { i.world.types[0].recipes[0].locked = null; }).why, /recipe lock/);
  assert.match(state({}, i => { i.world.types[0].recipes[0].costEur = null; }).why, /cost of a cycle/);
  assert.match(state({}, i => { i.world.routes = i.world.routes.filter(x => x.number < 90); }).why, /lap times/);
  assert.match(state({}, i => { i.world.types[0].land = 'quarry'; }).why, /free place on quarry land/);
});

test('a recipe that needs a skill cannot be planned for a new building', () => {
  const i = input(); Object.assign(i.world.types[0].recipes[0], { locked: true, unlockedBy: 'deep_kiln' });
  assert.match(find(P.planExpansion(i), 'Cement works 2').why, /needs the skill Deep kiln/);
});

test('profitable before transport, a loss after it', () => {
  const dear = { earn: 20000, facts: { ...FACTS, vehicles: FACTS.vehicles.map(v => ({ ...v, class: 'none' })) } }, i = input(dear);
  i.world.routes[0].lapSec = i.world.routes[1].lapSec = 4000;
  const c = find(P.planExpansion(i), 'Cement works 2');
  assert.strictEqual(c.state, 'rejected'); assert.match(c.why, /it would lose money: \d+ a day before trucks/);
  assert.ok(c.money.evaluator > 0 && c.money.net <= 0);
});

test('a new depot without vehicles that have work is refused, whatever the limit allows', () => {
  const lim = { freight: { max: 2, next: 25 } }, d = o => find(run({ limits: lim, ...o }), 'Depot 2');
  assert.match(d({ idle: 9 }).why, /9 trucks already stand idle/);
  assert.deepStrictEqual([d({ idle: null }).state, /unknown/.test(d({ idle: null }).why)], ['unresolved', true]);
  assert.match(d({ facts: { ...FACTS, depotLevels: { freight: [FACTS.depotLevels.freight[0]] } } }).why, /no level of it parks/);
  assert.strictEqual(d({}).state, 'unresolved', 'nobody knows yet what one more box truck earns');
  const i = input({ limits: lim }); i.world.depots[0].free = 3; i.world.depots[0].used = 11;
  assert.match(find(P.planExpansion(i), 'Depot 2').why, /3 slots of the existing ones are still empty/);
  assert.match(find(run(), 'Depot 2').why, /all 1 allowed are built; the next comes at company level 25/);
  const box = { num: 50, model: 'stoltra_cityliner', class: 'box_truck', tractor: false, trailer: null, reserved: false, boughtAt: NOW - 30 * 864e5 };
  const good = find(run({ limits: lim, vehicles: [box] }), 'Depot 2');
  assert.strictEqual(good.state, 'ready', good.why); assert.strictEqual(good.money.trucksEur, 8 * 7500, 'judged with its vehicles');
});

test('several proposals for the same scarce money: best return first, the rest waits and nothing is spent twice', () => {
  const r = run({ stone: 90, refill: 60, money: { cash: 60000, loan: 0 } });
  assert.strictEqual(r.ranking.length, 1);
  assert.ok(r.ranking[0].costEur <= 40000);
  assert.ok(r.waiting.some(x => /not enough cash/.test(x.why)), JSON.stringify(r.waiting));
});

test('growth first: a worthwhile project comes before repayment and may borrow only its shortfall', () => {
  const evidence = { unknown: [], since: NOW - 9 * 36e5 }, r = run({ repayEvidence: evidence });
  assert.strictEqual(r.repayment.amount, 0);
  const b1 = run({ money: { cash: 30000 } }).ranking[0];
  assert.ok(b1.shortfallEur > 0 && b1.shortfallEur === b1.costEur - 10000, JSON.stringify(b1));
  assert.strictEqual(run({ money: { cash: 30000, profit: 0 } }).ranking.length, 0, 'an unknown profit carries no loan');
});

test('longer works rank lower at the same return: time has a price', () => {
  const slow = { ...FACTS, build: { ...FACTS.build, cement_works: { costEur: 27500, hours: 240 } } };
  const i = input({ facts: slow }); i.world.types.push(type('glassworks', ['limestone', 24], ['glass', 19.2]));
  i.facts = { ...slow, build: { ...slow.build, glassworks: { costEur: 27500, hours: 12 } } }; i.world.cargo.glass = 'bulk'; i.sites.glass = [{ label: 'Glazier', km: 5, price: 37, at: NOW, perHour: 50 }]; i.prices.Glass = 37;
  assert.strictEqual(P.planExpansion(i).ranking[0].what, 'New: Glassworks 1');
});

test('report only: no page, no network, no storage, no way back into the game', () => {
  const src = fs.readFileSync(path.join(__dirname, '../tools/expansion-planner.js'), 'utf8'), code = src.replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/\.click|fetch\(|XMLHttp|localStorage|child_process|require\('(node:)?(fs|http|https|net)'\)|opsBook|guarded|recordAct|eval\(/.test(code), 'nothing that acts');
  assert.deepStrictEqual([...code.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]), ['../polarlogix-dispatch-advisor.user.js']);
  assert.ok(!/expansion-planner/.test(fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8')), 'the userscript does not know it');
  for (const page of [{ document: {} }, { window: {} }]) assert.throws(() => vm.runInNewContext(src, { ...page, require, module: { exports: {} } }), /report-only/);
  // every global that could act is a trap while it runs, the input stays as it was, and the result cannot be changed or executed
  const trap = ['fetch', 'localStorage', 'navigator'], had = trap.map(k => Object.getOwnPropertyDescriptor(globalThis, k)); let touched = 0;
  trap.forEach(k => Object.defineProperty(globalThis, k, { configurable: true, get() { touched++; throw new Error('touched ' + k); } }));
  let r; const i = input(), before = JSON.stringify(i);
  try { r = P.planExpansion(i); } finally { trap.forEach((k, n) => had[n] ? Object.defineProperty(globalThis, k, had[n]) : delete globalThis[k]); }
  assert.deepStrictEqual([touched, JSON.stringify(i) === before, r.reportOnly, Object.isFrozen(r) && Object.isFrozen(r.ranking[0])], [0, true, true, true]);
  assert.ok(!('actions' in r) && !JSON.stringify(r).includes('"apply"'), 'no action list');
  assert.throws(() => { 'use strict'; r.ranking.push({}); });
});
