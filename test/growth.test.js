// v0.57.0: growth first. Investment before repayment, borrowing for what can be used, nothing for what cannot.
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const b = (key, inputs, outputs, extra = {}) => ({ key, type: key.split(' ')[0], level: 1, stock: [], next: { level: 2, costEur: 100000 }, recipe: { cycleSec: 3600, inputs, outputs }, ...extra });
const G = (good, units) => [{ good, units }];
const farm = (units, extra) => b('farm 1', [], G('grain', units), extra), mill = (units, extra) => b('mill 1', G('grain', units), G('flour', units * 0.8), extra);
const stop = (label, actions) => ({ label, actions });
const routes = lapSec => [{ number: 2, kind: 'freight', goods: ['grain'], lapSec, stops: [stop('farm 1', ['collect']), stop('mill 1', ['supply'])], vehicles: [1, 2] },
  { number: 3, kind: 'freight', goods: ['flour'], lapSec, stops: [stop('mill 1', ['collect']), stop('Town', ['sell'])], vehicles: [3] }];
// grain goes by tipper, logs by low-loader, pallets and timber as the box trucks and semis the rig table knows
const semi = (num, model, body) => ({ num, model, tractor: true, trailer: { body, cap: 30 } });
const vehicles = [semi(1, 'norrig_zugpferd', 'tipper'), semi(2, 'norrig_zugpferd', 'tipper'), { num: 3, model: 'stoltra_cityliner' }];
const timber = [semi(1, 'grubner_schwerzug', 'low_loader'), semi(2, 'grubner_schwerzug', 'low_loader'), semi(3, 'grubner_schwerzug', 'low_loader')];
const prices = { Flour: 25 };
const look = (buildings, more) => PLAN.upgradeLook({ buildings, routes: routes(), vehicles, prices, ...more });
const queue = (buildings, more) => PLAN.upgradeQueue({ buildings, routes: routes(), vehicles, prices, ...more });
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
    assert.strictEqual(p.skipped[0].cost, 100000, 'kept for, not repaid away');
  }
  assert.strictEqual(PLAN.capitalPlan(money(buildings, { cash: 500000, dayLimit: 0 })).actions.length, 1, 'own money needs no profit figure');
  assert.ok(!PLAN.borrowCovered(30000, 2000000, 1, 0.015));
});

test('infeasible upgrades are rejected and say why', () => {
  assert.match(look([farm(30), mill(30)]).looks['mill 1'].why, /too little spare grain/);
  assert.strictEqual(look([farm(40), mill(30, { stall: { reason: 'missing_inputs' } })]).looks['mill 1'].state, 'blocked');
  assert.strictEqual(look([farm(40), mill(30, { stall: { reason: 'output_full' } })]).looks['mill 1'].state, 'complement');
  const slow = look([farm(40), mill(30)], { routes: routes(36000) }).looks['mill 1'];
  assert.deepStrictEqual([slow.state, /cannot carry/.test(slow.why)], ['complement', true]);
  assert.strictEqual(look([farm(40), mill(30)], { prices: {} }).looks['mill 1'].state, 'unknown');
  assert.match(look([farm(40), mill(30)], { skip: ['mill 1'] }).looks['mill 1'].why, /test|added nothing/);
  assert.match(look([farm(40), mill(30)], { routes: routes().slice(0, 1) }).looks['mill 1'].why, /no working route/);
  const p = PLAN.capitalPlan(money([farm(30), mill(30, { stall: { reason: 'missing_inputs' } })], { cash: 9e5 }));
  assert.strictEqual(p.actions.length, 0);
  assert.ok(p.skipped.every(x => !x.cost), 'a blocked one does not hold money back from repayment');
});

test('a skipped building is matched by its name or its key', () => {
  const buildings = [b('quarry 1', [], G('gravel', 40)), b('concrete_plant 1', G('gravel', 30), G('concrete', 24))];
  const r = [{ number: 1, kind: 'freight', goods: ['gravel'], stops: [stop('quarry 1', ['collect']), stop('concrete_plant 1', ['supply'])], vehicles: [1] },
    { number: 2, kind: 'freight', goods: ['concrete'], stops: [stop('concrete_plant 1', ['collect']), stop('Town', ['sell'])], vehicles: [2] }];
  for (const name of ['Concrete plant 1', 'concrete plant 1', 'concrete_plant 1']) {
    assert.match(PLAN.upgradeLook({ buildings, routes: r, vehicles, prices: { Concrete: 30 }, skip: [name] }).looks['concrete_plant 1'].why, /added nothing/, name);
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
  const depot = { mode: 'freight', number: 7, slots: 9, used: 8, next: { level: 4, slots: 12, costEur: 30000 } };
  const p = PLAN.capitalPlan({ cash: 200000, depots: [depot], idle: 0 });
  assert.deepStrictEqual(p.actions.map(a => a.kind), ['upgrade', 'vehicle']);
});

test('construction delays: work in progress counts, so the same demand is not bought twice', () => {
  const two = [b('forestry 1', [], G('logs', 30)), b('forestry 2', [], G('logs', 30)), b('sawmill 1', G('logs', 66), G('timber', 50))];
  const r = [{ number: 1, kind: 'freight', goods: ['logs'], stops: [stop('forestry 1', ['collect']), stop('sawmill 1', ['supply'])], vehicles: [1] },
    { number: 4, kind: 'freight', goods: ['logs'], stops: [stop('forestry 2', ['collect']), stop('sawmill 1', ['supply'])], vehicles: [2] },
    { number: 5, kind: 'freight', goods: ['timber'], stops: [stop('sawmill 1', ['collect']), stop('Town', ['sell'])], vehicles: [3] }];
  const q = PLAN.upgradeQueue({ buildings: two, routes: r, vehicles: timber, prices: { Timber: 25 } }).queue;
  assert.deepStrictEqual(q.map(u => u.keys[0].split(' ')[0]), ['forestry'], 'one forestry fills the room, the second is not queued');
  const started = [farm(40, { construction: { toLevel: 2 } }), mill(30)];
  assert.strictEqual(look(started).looks['farm 1'], undefined, 'under construction: not judged again');
  assert.strictEqual(look([farm(30, { construction: { toLevel: 2 } }), mill(30)]).looks['mill 1'].state, 'ready', 'its factory can be started during the works');
});

test('an upgrade that depends on an unfunded one waits', () => {
  const p = PLAN.capitalPlan({ cash: 9e5, depots: [], spent: 0, buildings: [farm(30, { next: { level: 2, costEur: 2e6 } }), mill(30)],
    queue: [{ keys: ['farm 1'], gain: 5000, cost: 2e6 }, { keys: ['mill 1'], gain: 4000, cost: 100000, needsEarlier: true }] });
  assert.strictEqual(p.actions.length, 0);
  assert.match(p.skipped[1].why, /waits for/);
});

test('nothing worthwhile: the surplus repays', () => {
  const p = PLAN.capitalPlan(money([farm(30), mill(30, { stall: { reason: 'missing_inputs' } })], { cash: 200000 }));
  const r = PLAN.repayPlan({ cash: 200000, open: 2000000, rate: 0.015, opCostPerDay: 80000, depots: [], waiting: p.skipped.filter(x => x.cost), now: 1e12 });
  assert.ok(r.amount > 150000, String(r.amount));
  const held = PLAN.repayPlan({ cash: 200000, open: 2000000, rate: 0.015, opCostPerDay: 80000, depots: [], waiting: [{ what: 'Mill 1', cost: 110000 }], now: 1e12 });
  assert.ok(held.amount <= r.amount - 109000);
});

test('rigs: the share of one more that would be in use', () => {
  assert.strictEqual(PLAN.rigUse({ rate: 40, lap: 60, size: 30, have: 0 }), 1);
  assert.ok(PLAN.rigUse({ rate: 40, lap: 60, size: 30, have: 1 }) < 0.5);
});
