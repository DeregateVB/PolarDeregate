// v0.47.0: one truck on trial on one supply route.
const test = require('node:test');
const assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const b = (key, inputs, outputs, stock = []) => ({ key, stock, placedAt: 0, level: 1, terms: { batch: 1, sec: 900, inputs, outputs, cost: 0 }, recipe: { cycleSec: 900, inputs, outputs } });
const forest = b('forestry 1', [], [{ good: 'logs', units: 12 }]);
const saw = (logs = 0, timber = 0) => b('sawmill 1', [{ good: 'logs', units: 15 }], [{ good: 'timber', units: 9 }], [{ good: 'logs', amount: logs, capacity: 100 }, { good: 'timber', amount: timber, capacity: 100 }]);
const truck = { num: 126, model: 'grubner_schwerzug', tractor: true, trailer: { model: 'low', body: 'lowloader', cap: 35 } };
const input = (over = {}) => ({ buildings: [forest, saw()], routes: [], vehicles: [truck], from: 'forestry 1', to: 'sawmill 1', num: 126, ...over });

test('a trial starts only with a truck that fits, intake to spare and room for the output', () => {
  assert.deepStrictEqual(PLAN.trialChecks(input()), []);
  assert.match(PLAN.trialChecks(input({ vehicles: [{ ...truck, trailer: null }] }))[0], /cannot carry/);
  assert.match(PLAN.trialChecks(input({ routes: [{ number: 1, kind: 'freight', vehicles: [126], stops: [] }] }))[0], /already on a route/);
  assert.match(PLAN.trialChecks(input({ buildings: [forest, saw(90)] }))[0], /holds enough/);
  assert.match(PLAN.trialChecks(input({ buildings: [forest, saw(0, 95)] }))[0], /cannot get rid/);
});

const H = 36e5;
const reading = (hours, sales, received, extra = {}) => ({ at: hours * H, sales, costs: 0, routeCosts: {}, received, passed: received, sourceBlockedH: 0, takerStarvedH: 0, ...extra });
const trial = { route: 9, num: 126, from: 'forestry 1', to: 'sawmill 1', start: 0, baseline: { chainPerDay: 1000, truckPerDay: 200, takerReceivedPerDay: 500 }, zero: reading(0, 0, 0) };
const routes = [{ number: 9, vehicles: [126], lapSec: 1200, stops: [{ label: 'forestry 1' }] }];
const verdict = (r, over = {}) => PLAN.trialVerdict(trial, { reading: r, routes, actions: [], ...over });

test('v0.48.0: the verdict comes as soon as the figures are clear, from the difference of two readings', () => {
  assert.strictEqual(verdict(reading(4, 1000, 300)).verdict, 'collecting');       // under 8 hours
  assert.strictEqual(verdict(reading(12, 1500, 450)).verdict, 'keep');            // 3000 a day against 1000, 900 a day received against 500
  assert.strictEqual(verdict(reading(12, 1500, 450)).preliminary, true);
  assert.strictEqual(verdict(reading(12, 100, 450)).verdict, 'remove');           // the chain fell
  assert.strictEqual(verdict(reading(12, 1500, 250)).verdict, 'remove');          // nothing more arrives
  assert.strictEqual(verdict(reading(12, 625, 450)).verdict, 'collecting');       // unclear: keep watching
  assert.strictEqual(verdict(reading(50, 2604, 2000)).verdict, 'keep');           // still close after two days: the sign decides
  assert.strictEqual(verdict(null).verdict, 'waiting for figures');
  assert.strictEqual(verdict(reading(12, 1500, 450), { actions: [{ t: H, kind: 'upgrade', target: 'Sawmill 1', what: 'x' }] }).verdict, 'confounded');
  assert.strictEqual(verdict(reading(12, 1500, 450), { routes: [{ number: 9, vehicles: [126, 7] }] }).verdict, 'confounded');
  assert.strictEqual(verdict(reading(12, 1500, 450), { routes: [] }).verdict, 'route gone');
});

test('a reading takes both buildings and the costs of every route that serves them', () => {
  const stats = [{ name: 'Forestry 1', sales: 0, costs: 10, passed: 70, received: 0, blockedH: 2, starvedH: 0 }, { name: 'Sawmill 1', sales: 100, costs: 20, passed: 0, received: 70, blockedH: 0, starvedH: 3 }];
  const r = PLAN.trialReading({ stats, routeStats: [{ number: 9, costs: 5 }, { number: 65, costs: 6 }, { number: 70, costs: 7 }], routes: [{ number: 9, stops: [{ label: 'forestry 1' }] }, { number: 65, stops: [{ label: 'sawmill 1' }] }], from: 'forestry 1', to: 'sawmill 1', at: 5 });
  assert.deepStrictEqual(r, { at: 5, sales: 100, costs: 30, routeCosts: { 9: 5, 65: 6 }, received: 70, passed: 70, sourceBlockedH: 2, takerStarvedH: 3 });
});

test('v0.47.3: no route from a building that makes nothing', () => {
  const s = { stall: { reason: 'missing_inputs' }, stock: [], recipe: { outputs: [{ good: 'timber' }] } };
  assert.strictEqual(PLAN.makesNothing(s), true);
  assert.strictEqual(PLAN.makesNothing({ ...s, stock: [{ good: 'timber', amount: 5 }] }), false);
  assert.strictEqual(PLAN.makesNothing({ ...s, stall: null }), false);
});
