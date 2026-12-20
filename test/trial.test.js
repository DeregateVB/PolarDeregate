// v0.47.0: one truck on trial on one supply route.
const test = require('node:test');
const assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const b = (key, inputs, outputs, stock = []) => ({ key, stock, placedAt: 0, recipe: { cycleSec: 900, inputs, outputs } });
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

test('the verdict waits a whole period and keeps the route only if it pays and more arrives', () => {
  const day = 864e5, trial = { route: 9, num: 126, from: 'forestry 1', to: 'sawmill 1', start: 0, baseline: { chainPerDay: 1000, truckPerDay: 200, takerReceivedPerDay: 500 } };
  const routes = [{ number: 9, vehicles: [126] }], after = (chain, received) => ({ at: 8 * day, chainPerDay: chain, takerReceivedPerDay: received });
  const v = (now, a, over = {}) => PLAN.trialVerdict(trial, { now, after: a, routes, actions: [], ...over }).verdict;
  assert.strictEqual(v(2 * day, after(5000, 900)), 'running');
  assert.strictEqual(v(8 * day, after(5000, 900)), 'keep');
  assert.strictEqual(v(8 * day, after(1100, 900)), 'remove');
  assert.strictEqual(v(8 * day, after(5000, 500)), 'remove');
  assert.strictEqual(v(8 * day, after(5000, 900), { actions: [{ t: day, kind: 'upgrade', target: 'Sawmill 1', what: 'x' }] }), 'confounded');
  assert.strictEqual(v(8 * day, after(5000, 900), { routes: [{ number: 9, vehicles: [126, 7] }] }), 'confounded');
  assert.strictEqual(v(8 * day, after(5000, 900), { routes: [] }), 'route gone');
});

test('v0.47.3: no route from a building that makes nothing', () => {
  const s = { stall: { reason: 'missing_inputs' }, stock: [], recipe: { outputs: [{ good: 'timber' }] } };
  assert.strictEqual(PLAN.makesNothing(s), true);
  assert.strictEqual(PLAN.makesNothing({ ...s, stock: [{ good: 'timber', amount: 5 }] }), false);
  assert.strictEqual(PLAN.makesNothing({ ...s, stall: null }), false);
});
