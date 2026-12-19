// v0.46.0: the value of a truck where it is. Report only.
const test = require('node:test');
const assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const b = (key, inputs, outputs, cycleSec, stock = [], stall = null) => ({ key, stall, stock, recipe: { cycleSec, inputs, outputs } });
const farm = b('farm 1', [], [{ good: 'grain', units: 20 }], 1800, [{ good: 'grain', amount: 300, capacity: 320 }], { reason: 'output_full' });
const mill = b('mill 1', [{ good: 'grain', units: 10 }], [{ good: 'flour', units: 8 }], 1200, [{ good: 'grain', amount: 100, capacity: 200 }]);
const semi = (num, body = 'tipper') => ({ num, model: 'norrig_zugpferd', tractor: true, onJob: true, trailer: { model: 'x', body, cap: 27 } });
const route = vehicles => ({ number: 7, kind: 'freight', lapSec: 1800, goods: ['grain'], vehicles, stops: [{ label: 'farm 1', actions: ['collect'] }, { label: 'mill 1', actions: ['supply'] }] });
const report = { bench: { 'Norrig Zugpferd': 1000 }, vehicles: [], routes: [],
  buildings: [{ name: 'Farm 1', salesPerDay: 0, costsPerDay: 800, blockedH: 60 }, { name: 'Mill 1', salesPerDay: 12000, costsPerDay: 1200, blockedH: 0 }],
  chains: [{ buildings: ['Farm 1', 'Mill 1'], netPerDay: 9000, confidence: 'ok' }] };
const usage = { min: 6000, v: {} };

test('the flow needs one truck; a second is not needed, a box trailer cannot carry', () => {
  const r = PLAN.allocate({ report, routes: [route([1, 2, 3])], buildings: [farm, mill], vehicles: [semi(1), semi(2), semi(3, 'box')], usage, now: 0 });
  assert.strictEqual(r.routes[0].needed, 1);
  assert.deepStrictEqual(r.vehicles.map(v => [v.num, v.atStakePerDay, v.sharePerDay]), [[1, 10800, 4500], [2, 0, 4500], [3, 0, 0]]);
  assert.strictEqual(r.vehicles[0].verdict, 'keep');
  assert.strictEqual(r.vehicles[1].verdict, 'not needed here, contracts would pay more');
  assert.strictEqual(r.vehicles[2].verdict, 'cannot carry the goods');
});

test('the shares add up to the chain; idle trucks of the model make contract work worth nothing', () => {
  const idle = { min: 6000, v: { 9: { idle: 6000 } } };
  const r = PLAN.allocate({ report, routes: [route([1, 2])], buildings: [farm, mill], vehicles: [semi(1), semi(2), semi(9)], usage: idle, now: 0 });
  assert.strictEqual(r.vehicles.filter(v => v.activity === 'route:7').reduce((n, v) => n + v.sharePerDay, 0), 9000);
  assert.strictEqual(r.vehicles[1].contractsPerDay, 0);
  assert.strictEqual(r.moves[0].gainPerDay, 0);
});

test('a full farm: the mill takes 30 t/h of the 40 made, so trucks are not the limit', () => {
  const r = PLAN.allocate({ report, routes: [route([1])], buildings: [farm, mill], vehicles: [semi(1)], usage, now: 0 });
  assert.deepStrictEqual([r.full[0].cause, r.full[0].madePerHour, r.full[0].intakePerHour, r.full[0].haulPerHour], ['next building cannot take more', 40, 30, 54]);
  assert.strictEqual(PLAN.allocate({ report, routes: [], buildings: [farm, mill], vehicles: [], usage, now: 0 }).full[0].cause, 'no working route');
});

test('vehicle time is sampled per activity and gaps are not counted', () => {
  const v = [semi(1), semi(2), { num: 3, class: 'bus' }];
  let u = PLAN.usageSample(null, v, [route([1])], 1e6);
  u = PLAN.usageSample(u, v, [route([1])], 1e6 + 120000);
  assert.deepStrictEqual([u.min, u.v[1]['route:7'], u.v[2].job, u.v[3].bus], [2, 2, 2, 2]);
  assert.strictEqual(PLAN.usageSample(u, v, [], 1e6 + 36e5).min, 2);
});
