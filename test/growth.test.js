// v0.57.0: growth first. Investment before repayment, borrowing for what can be used, nothing for what cannot.
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const known = x => ({ ...x, upkeepEur: 110, next: { ...x.next, batch: 1.2, upkeepEur: 180 }, terms: { batch: 1, sec: x.recipe.cycleSec, inputs: x.recipe.inputs, outputs: x.recipe.outputs, cost: 0 } });
const b = (key, inputs, outputs, extra = {}) => ({ ...known({ key, type: key.split(' ')[0], level: 1, stock: [], next: { level: 2, costEur: 100000 }, recipe: { cycleSec: 3600, inputs, outputs } }), ...extra });
const NOW = 1e12, takesAll = { at: NOW, goods: { flour: { perHour: 100 }, timber: { perHour: 100 }, concrete: { perHour: 100 } } }, buyers = { Town: takesAll };
const G = (good, units) => [{ good, units }];
const farm = (units, extra) => b('farm 1', [], G('grain', units), extra), mill = (units, extra) => b('mill 1', G('grain', units), G('flour', units * 0.8), extra);
const stop = (label, actions) => ({ label, actions });
const routes = (lapSec = 900) => [{ number: 2, kind: 'freight', goods: ['grain'], lapSec, stops: [stop('farm 1', ['collect']), stop('mill 1', ['supply'])], vehicles: [1, 2] },
  { number: 3, kind: 'freight', goods: ['flour'], lapSec, stops: [stop('mill 1', ['collect']), stop('Town', ['sell'])], vehicles: [3] }];
// grain goes by tipper, logs by low-loader, pallets and timber as the box trucks and semis the rig table knows
const semi = (num, model, body) => ({ num, model, tractor: true, trailer: { body, cap: 30 } });
const vehicles = [semi(1, 'norrig_zugpferd', 'tipper'), semi(2, 'norrig_zugpferd', 'tipper'), { num: 3, model: 'stoltra_cityliner' }];
const timber = [semi(1, 'grubner_schwerzug', 'low_loader'), semi(2, 'grubner_schwerzug', 'low_loader'), semi(3, 'grubner_schwerzug', 'low_loader')];
const prices = { Flour: 25 };
const look = (buildings, more) => PLAN.upgradeLook({ buildings, routes: routes(), vehicles, prices, buyers, now: NOW, ...more });
const queue = (buildings, more) => PLAN.upgradeQueue({ buildings, routes: routes(), vehicles, prices, buyers, now: NOW, ...more });
const money = (buildings, more) => ({ cash: 20000, depots: [], buildings, spent: 0, loan: 900000, rate: 0.015, debt: 2000000, dayLimit: 600000, ...queue(buildings), ...more });

test('a feasible upgrade comes before repayment, although its interest is higher than its gain', () => {
  const buildings = [farm(40), mill(30)];
  const u = queue(buildings).queue[0];
  assert.ok(u.gain < 100000 * 0.015 * 2, 'a slow one: ' + u.gain);
  const p = PLAN.capitalPlan(money(buildings, { cash: 130000 }));
  assert.deepStrictEqual(p.actions.map(a => [a.kind, a.depot, a.borrow]), [['upgrade', 'Mill 1', 0]]);
});

test('borrowing only what is short, and only while a day of profit covers the interest', () => {
  const buildings = [farm(40), mill(30)];
  assert.strictEqual(PLAN.capitalPlan(money(buildings, { cash: 50000 })).actions[0].borrow, 70000);
  for (const dayLimit of [0, 20000]) {
    const p = PLAN.capitalPlan(money(buildings, { dayLimit }));
    assert.strictEqual(p.actions.length, 0);
    assert.strictEqual(p.skipped.find(x => /^Mill 1/.test(x.what)).cost, 100000, 'kept for, not repaid away');
  }
  assert.strictEqual(PLAN.capitalPlan(money(buildings, { cash: 500000, dayLimit: 0 })).actions.length, 1, 'own money needs no profit figure');
  assert.ok(!PLAN.borrowCovered(30000, 2000000, 1, 0.015));
});

test('infeasible upgrades are rejected and say why', () => {
  assert.match(look([farm(30), mill(30)]).looks['mill 1'].why, /too little spare grain/);
  assert.strictEqual(look([farm(40), mill(30, { stall: { reason: 'missing_inputs' } })]).looks['mill 1'].state, 'blocked');
  assert.strictEqual(look([farm(40), mill(30, { stall: { reason: 'output_full' } })]).looks['mill 1'].state, 'complement');
  const slow = look([farm(40), mill(30)], { routes: routes(36000) }).looks['mill 1'];
  assert.deepStrictEqual([slow.state, /trucks .*cannot/.test(slow.why)], ['complement', true]);
  assert.strictEqual(look([farm(40), mill(30)], { prices: {} }).looks['mill 1'].state, 'unknown');
  assert.match(look([farm(40), mill(30)], { skip: ['mill 1'] }).looks['mill 1'].why, /test|added nothing/);
  assert.match(look([farm(40), mill(30)], { routes: routes().slice(0, 1) }).looks['mill 1'].why, /no working route/);
  const p = PLAN.capitalPlan(money([farm(30), mill(30, { stall: { reason: 'missing_inputs' } })], { cash: 9e5 }));
  assert.strictEqual(p.actions.length, 0);
  assert.ok(p.skipped.every(x => !x.cost), 'a blocked one does not hold money back from repayment');
});

test('a skipped building is matched by its name or its key', () => {
  const buildings = [b('quarry 1', [], G('gravel', 40)), b('concrete_plant 1', G('gravel', 30), G('concrete', 24))];
  const r = [{ number: 1, kind: 'freight', lapSec: 900, goods: ['gravel'], stops: [stop('quarry 1', ['collect']), stop('concrete_plant 1', ['supply'])], vehicles: [1] },
    { number: 2, kind: 'freight', lapSec: 900, goods: ['concrete'], stops: [stop('concrete_plant 1', ['collect']), stop('Town', ['sell'])], vehicles: [2] }];
  for (const name of ['Concrete plant 1', 'concrete plant 1', 'concrete_plant 1']) {
    assert.match(PLAN.upgradeLook({ buildings, routes: r, vehicles, prices: { Concrete: 30 }, buyers, now: NOW, skip: [name] }).looks['concrete_plant 1'].why, /added nothing/, name);
  }
});

test('an upgrade that could use under half of what it adds is wasteful', () => {
  assert.strictEqual(PLAN.GROWTH.usable, 0.5);
  assert.strictEqual(look([farm(32), mill(30)]).looks['mill 1'].state, 'blocked');
  assert.strictEqual(look([farm(34), mill(30)]).looks['mill 1'].state, 'ready');
});

test('complementary: a producer and its factory that are useless alone are one investment', () => {
  const buildings = [farm(30), mill(30)];
  assert.strictEqual(look(buildings).looks['farm 1'].state, 'blocked');
  assert.strictEqual(look(buildings).looks['mill 1'].state, 'blocked');
  const q = queue(buildings).queue;
  assert.deepStrictEqual([q.length, q[0].keys, q[0].cost], [1, ['farm 1', 'mill 1'], 200000]);
  const both = PLAN.capitalPlan(money(buildings, { cash: 250000 }));
  assert.deepStrictEqual(both.actions.map(a => a.depot), ['Farm 1', 'Mill 1']);
  const short = PLAN.capitalPlan(money(buildings, { cash: 140000, loan: 0 }));
  assert.strictEqual(short.actions.length, 0, 'both or neither');
});

test('a depot level and its vehicles: both start when the money is there', () => {
  const depot = { mode: 'freight', number: 7, slots: 9, used: 8, parks: ['van', 'box_truck'], next: { parks: ['van', 'box_truck'], level: 4, slots: 12, costEur: 30000 } };
  const p = PLAN.capitalPlan({ cash: 200000, depots: [depot], idle: 0 });
  assert.deepStrictEqual(p.actions.map(a => a.kind), ['vehicle', 'upgrade'], 'best return first');
});

test('construction delays: work in progress counts, so the same demand is not bought twice', () => {
  const two = [b('forestry 1', [], G('logs', 30)), b('forestry 2', [], G('logs', 30)), b('sawmill 1', G('logs', 66), G('timber', 50))];
  const r = [{ number: 1, kind: 'freight', lapSec: 900, goods: ['logs'], stops: [stop('forestry 1', ['collect']), stop('sawmill 1', ['supply'])], vehicles: [1] },
    { number: 4, kind: 'freight', lapSec: 900, goods: ['logs'], stops: [stop('forestry 2', ['collect']), stop('sawmill 1', ['supply'])], vehicles: [2] },
    { number: 5, kind: 'freight', lapSec: 900, goods: ['timber'], stops: [stop('sawmill 1', ['collect']), stop('Town', ['sell'])], vehicles: [3] }];
  const q = PLAN.upgradeQueue({ buildings: two, routes: r, vehicles: timber, prices: { Timber: 25 }, buyers, now: NOW }).queue;
  assert.deepStrictEqual(q.map(u => u.keys[0].split(' ')[0]), ['forestry'], 'one forestry fills the room, the second is not queued');
  const started = [farm(40, { construction: { toLevel: 2 } }), mill(30)];
  assert.strictEqual(look(started).looks['farm 1'], undefined, 'under construction: not judged again');
  assert.strictEqual(look([farm(30, { construction: { toLevel: 2 } }), mill(30)]).looks['mill 1'].state, 'ready', 'its factory can be started during the works');
});

test('an upgrade that depends on an unfunded one waits', () => {
  const p = PLAN.capitalPlan({ cash: 9e5, depots: [], spent: 0, buildings: [farm(30, { next: { level: 2, costEur: 2e6, batch: 1.2, upkeepEur: 120 } }), mill(30)],
    queue: [{ keys: ['farm 1'], gain: 5000, cost: 2e6 }, { keys: ['mill 1'], gain: 4000, cost: 100000, needsEarlier: true }] });
  assert.strictEqual(p.actions.length, 0);
  assert.match(p.skipped[1].why, /waits for/);
});

test('nothing worthwhile: the surplus repays', () => {
  const p = PLAN.capitalPlan(money([farm(30), mill(30, { stall: { reason: 'missing_inputs' } })], { cash: 200000 }));
  const r = PLAN.repayPlan({ cash: 200000, open: 2000000, rate: 0.015, opCostPerDay: 80000, depots: [], waiting: p.skipped.filter(x => x.cost), evidence: { unknown: [], since: 1e12 - 7 * 36e5 }, now: 1e12 });
  assert.ok(r.amount > 150000, String(r.amount));
  const held = PLAN.repayPlan({ cash: 200000, open: 2000000, rate: 0.015, opCostPerDay: 80000, depots: [], waiting: [{ what: 'Mill 1', cost: 110000 }], evidence: { unknown: [], since: 1e12 - 7 * 36e5 }, now: 1e12 });
  assert.ok(held.amount <= r.amount - 109000);
});

test('rigs: the share of one more that would be in use', () => {
  assert.strictEqual(PLAN.rigUse({ rate: 40, lap: 60, size: 30, have: 0 }), 1);
  assert.ok(PLAN.rigUse({ rate: 40, lap: 60, size: 30, have: 1 }) < 0.5);
});

// ---------------------------------------------------------------- v0.57.1: the pre-deployment audit
const ready = more => look([farm(40), mill(30)], more).looks['mill 1'];

test('a selling route alone proves no demand: unread = unknown and never bought, read = its hourly amount counts', () => {
  const none = ready({ buyers: {} });
  assert.deepStrictEqual([none.state, none.ask], ['unknown', [3]]);
  assert.match(none.why, /was not read yet/);
  assert.strictEqual(ready({ buyers: { Town: { ...takesAll, at: NOW - 4 * 864e5 } } }).state, 'unknown', 'too old');
  const q = queue([farm(40), mill(30)], { buyers: {} });
  assert.deepStrictEqual([q.queue.length, q.ask], [0, [3]]);
  const p = PLAN.capitalPlan(money([farm(40), mill(30)], { cash: 9e5, ...q }));
  assert.strictEqual(p.actions.length, 0);
  const at = perHour => ready({ buyers: { Town: { at: NOW, goods: { flour: { perHour } } } } });
  assert.strictEqual(at(28.8).share, 1);
  assert.deepStrictEqual([at(26).state, /buyer takes no more flour/.test(at(26).why)], ['blocked', true]);
  assert.ok(at(27.6).share > 0.7 && at(27.6).share < 0.8, 'part of it: only that part is worth money');
});

test('one buyer shared by two factories is given out once, also between two planned upgrades', () => {
  const two = [farm(40), mill(30), b('farm 2', [], G('grain', 40)), b('mill 2', G('grain', 30), G('flour', 24))];
  const r = [...routes(), { number: 6, kind: 'freight', lapSec: 900, goods: ['grain'], stops: [stop('farm 2', ['collect']), stop('mill 2', ['supply'])], vehicles: [4] },
    { number: 7, kind: 'freight', lapSec: 900, goods: ['flour'], stops: [stop('mill 2', ['collect']), stop('Town', ['sell'])], vehicles: [5] }];
  const v = [...vehicles, semi(4, 'norrig_zugpferd', 'tipper'), { num: 5, model: 'stoltra_cityliner' }];
  const q = perHour => queue(two, { routes: r, vehicles: v, buyers: { Town: { at: NOW, goods: { flour: { perHour } } } } }).queue.map(u => u.keys.join());
  assert.strictEqual(q(48).length, 0, 'both sell 48 already');
  assert.strictEqual(q(53).length, 1, 'room for one');
  assert.strictEqual(q(58).length, 2);
});

test('an unknown lap time proves no transport, on the way out and on the way in', () => {
  const lap = (out, feed) => ready({ routes: routes().map(r => ({ ...r, lapSec: r.number === 3 ? out : feed })) });
  assert.deepStrictEqual([lap(null, 900).state, /its trucks is unknown/.test(lap(null, 900).why)], ['unknown', true]);
  assert.deepStrictEqual([lap(900, null).state, /feeding it is unknown/.test(lap(900, null).why)], ['unknown', true]);
  assert.match(lap(900, 7000).why, /feeding it cannot bring more/);
});

test('effect and upkeep are the game\'s own: level 3 adds 1.4 / 1.2, and no figures means unknown', () => {
  const l2 = extra => mill(30, { level: 2, next: { level: 3, costEur: 275000, batch: 1.4, upkeepEur: 300 }, upkeepEur: 180, terms: { batch: 1.2, sec: 3600, inputs: G('grain', 30), outputs: G('flour', 24), cost: 0 }, ...extra });
  const x = look([farm(60), l2()]).looks['mill 1'];
  assert.strictEqual(x.more, 4);
  assert.strictEqual(x.gain, Math.round(4 * 25 * 24 * 0.85 - 120));
  assert.strictEqual(look([farm(60), l2({ terms: null })]).looks['mill 1'].state, 'unknown');
  assert.strictEqual(look([farm(60), l2({ next: { level: 3, costEur: 275000 } })]).looks['mill 1'].state, 'unknown');
});

test('every input counts, not only the first', () => {
  const plant = b('concrete_plant 1', [{ good: 'gravel', units: 12 }, { good: 'sand', units: 8 }], G('concrete', 20));
  const r = [{ number: 1, kind: 'freight', lapSec: 900, goods: ['gravel'], stops: [stop('quarry 1', ['collect']), stop('concrete_plant 1', ['supply'])], vehicles: [1] },
    { number: 2, kind: 'freight', lapSec: 900, goods: ['sand'], stops: [stop('quarry 2', ['collect']), stop('concrete_plant 1', ['supply'])], vehicles: [2] },
    { number: 3, kind: 'freight', lapSec: 900, goods: ['concrete'], stops: [stop('concrete_plant 1', ['collect']), stop('Town', ['sell'])], vehicles: [4] }];
  const v = [...vehicles, semi(4, 'norrig_zugpferd', 'tipper')];
  const sand = units => look([b('quarry 1', [], G('gravel', 40)), b('quarry 2', [], G('sand', units)), plant], { routes: r, vehicles: v, prices: { Concrete: 30 } }).looks['concrete_plant 1'];
  assert.match(sand(8).why, /too little spare sand/);
  assert.strictEqual(sand(12).state, 'ready');
});

test('more raw material is worth nothing when its factory cannot get its product away', () => {
  const buildings = [farm(30), mill(40)], fit = perHour => look(buildings, { buyers: { Town: { at: NOW, goods: { flour: { perHour } } } } }).looks['farm 1'];
  assert.strictEqual(fit(100).state, 'ready');
  assert.deepStrictEqual([fit(32).state, /cannot leave: its buyer/.test(fit(32).why)], ['blocked', true]);
});

test('free skill points whose tree was not read yet are looked at before a level is paid', () => {
  const x = look([farm(40), mill(30, { skillPoints: 8 })]).looks['mill 1'];
  assert.deepStrictEqual([x.state, /not read yet \(8 free points\)/.test(x.why)], ['complement', true]);
  assert.strictEqual(look([farm(40), mill(30, { skillPoints: 8, tree: { problem: 'its data is incomplete' } })]).looks['mill 1'].state, 'ready', 'an unreadable tree is reported, it does not hold a level back for ever');
});

test('evidence is said, and only what the game shows is called confirmed', () => {
  const stock = (a, z) => [{ good: 'grain', side: 'input', amount: a, capacity: 200 }, { good: 'flour', side: 'output', amount: z, capacity: 200 }];
  const e = (a, z) => look([farm(40), mill(30, { stock: stock(a, z) })]).looks['mill 1'].evidence;
  assert.deepStrictEqual(e(200, 0), { effect: 'confirmed', inputs: 'confirmed', transport: 'confirmed', buyer: 'confirmed' });
  assert.deepStrictEqual(e(60, 150), { effect: 'confirmed', inputs: 'probable', transport: 'probable', buyer: 'confirmed' });
});

test('the best return comes first, whatever its kind', () => {
  const p = PLAN.capitalPlan(money([farm(40), mill(30)], { cash: 125000, loan: 0, idle: 0, depots: [{ mode: 'freight', number: 8, slots: 6, used: 4, parks: ['van', 'box_truck'], next: null }] }));
  assert.deepStrictEqual(p.actions.map(a => a.kind), ['vehicle', 'vehicle'], 'EUR 105,000 free: two trucks at 33 % a day, not the mill at 2 %');
  assert.strictEqual(p.skipped.find(x => /Mill/.test(x.what)).cost, 100000);
});

test('a better investment that is payable within the hour is not pushed back by a smaller one', () => {
  const one = (key, costEur) => ({ key, type: 'mill', next: { level: 2, costEur } });
  const p = cash => PLAN.capitalPlan({ cash, loan: 0, depots: [], spent: 0, dayLimit: 480000, buildings: [one('mill 1', 250000), one('mill 2', 100000)], gains: { 'mill 1': 6000, 'mill 2': 2000 } });
  assert.strictEqual(p(260000).actions.length, 0, 'EUR 10,000 short, EUR 20,000 an hour come in');
  assert.match(p(260000).skipped[1].why, /within the hour/);
  assert.deepStrictEqual(p(200000).actions.map(a => a.depot), ['Mill 2'], 'hours away: the money works now');
});

test('few idle trucks do not prove room for six more, and empty slots come before a new depot level', () => {
  const depots = [{ mode: 'freight', number: 8, slots: 6, used: 0, parks: ['van', 'box_truck'], next: { parks: ['van', 'box_truck'], level: 2, slots: 8, costEur: 7500 } }];
  const p = idle => PLAN.capitalPlan({ cash: 500000, depots, idle, dayLimit: 600000 });
  assert.deepStrictEqual([0, 1, 2, 3].map(i => p(i).actions.length), [3, 2, 1, 0]);
  assert.match(p(0).skipped.find(x => /level 2/.test(x.what)).why, /3 slots are still empty/);
});

test('an old or missing profit figure carries no loan', () => {
  const pnl = { yesterday: { 'Operating profit': 500000 } };
  assert.strictEqual(PLAN.profitOf({ at: NOW - 36e5, pnl }, NOW), 500000);
  for (const bad of [null, {}, { at: NOW - 2 * 864e5, pnl }, { at: NOW + 1000, pnl }, { at: NOW, pnl: {} }]) assert.strictEqual(PLAN.profitOf(bad, NOW), 0);
});

test('a covered loan does not make an infeasible upgrade feasible', () => {
  const stuck = [farm(30), mill(30, { stall: { reason: 'missing_inputs' } })];
  assert.strictEqual(PLAN.capitalPlan(money(stuck, { cash: 20000, loan: 9e6, dayLimit: 9e6 })).actions.length, 0);
});

test('several investments: each euro of cash is used once and the loan is the sum of the shortfalls', () => {
  const buildings = ['mill 1', 'mill 2'].map(key => ({ key, type: 'mill', next: { level: 2, costEur: 100000 } }));
  const p = PLAN.capitalPlan({ cash: 150000, loan: 500000, debt: 0, depots: [], spent: 0, dayLimit: 600000, buildings, gains: { 'mill 1': 3000, 'mill 2': 2000 } });
  assert.deepStrictEqual(p.actions.map(a => a.borrow), [0, 70000]);
});

test('buyerRoom reads what an opened sell stop says (Route 72, Dec 22)', () => {
  const { PARSE } = require('../polarlogix-dispatch-advisor.user.js');
  const text = '2\nALDI Süd, Hilden\nSell\nFlour\n€24.42 for 1 pallet · demand today ▲ 114.91%\ntakes 292 pallets of 300 pallets · +30 pallets an hour\nSell\nSell for';
  assert.deepStrictEqual(PARSE.buyerRoom(text), { flour: { free: 292, cap: 300, perHour: 30 } });
  const two = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'fixtures', 'sell-stop.txt'), 'utf8');
  assert.deepStrictEqual(PARSE.buyerRoom(two), { gravel: { free: 395, cap: 400, perHour: 40 }, sand: { free: 400, cap: 400, perHour: 40 } });
});
