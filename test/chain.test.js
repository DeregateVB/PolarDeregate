'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PLAN, PARSE } = require('../polarlogix-dispatch-advisor.user.js');
const raw = (key, pos) => ({ key, type: 'forestry', pos, recipe: { inputs: [], outputs: [{ good: 'logs', units: 12 }] } });
const saw = (key, pos) => ({ key, type: 'sawmill', pos, recipe: { costEur: 18, inputs: [{ good: 'logs', units: 10 }], outputs: [{ good: 'timber', units: 8 }] } });
const route = (number, ...labels) => ({ number, stops: labels.map(label => ({ label })) });
const world = [raw('forestry 3', [7.247, 51.27]), raw('forestry 4', [7.27, 51.338]), saw('sawmill 3', [7.27, 51.3376]), saw('sawmill 4', [7.06, 51.24])];
const prices = { Logs: 8.83, Timber: 26.87 };

test('pairing: nearest producer first, one each', () => {
  assert.deepStrictEqual(PLAN.feedPairs(world, [route(99, 'forestry 4', 'Schwelm')]), { 'sawmill 3': 'forestry 4', 'sawmill 4': 'forestry 3' });
  assert.deepStrictEqual(PLAN.feedPairs(world, [route(1, 'forestry 4', 'sawmill 3', 'Hilden')]), { 'sawmill 4': 'forestry 3' });
  const names = [{ name: 'Sawmill 3' }, { name: 'Sawmill 4' }];
  assert.strictEqual(PLAN.pairFirstBy({ name: 'Forestry 3' }, names, { 'sawmill 4': 'forestry 3' })[0].name, 'Sawmill 4');
});
test('a raw route beside an empty factory is replaced, but not a far one, a trial or a poor price', () => {
  const routes = [route(99, 'forestry 4', 'Schwelm')];
  assert.strictEqual(PLAN.rawToChain(world, routes, prices).map(x => x.route).join(), '99');
  assert.strictEqual(PLAN.rawToChain(world, routes, prices, ['forestry 4']).length, 0);
  assert.strictEqual(PLAN.rawToChain(world, routes, { Logs: 8.83 }).length, 0);
  assert.strictEqual(PLAN.rawToChain(world, routes, { Logs: 8.83, Timber: 14 }).length, 0);
});
test('learning: promised gains are scaled by what earlier works delivered', () => {
  assert.strictEqual(PLAN.calibration([]), 1);
  assert.strictEqual(PLAN.calibration([{ kind: 'upgrade', predictedPerDay: 4000, beforePerDay: 1000, nowPerDay: 3000 }]), 0.5);
});
test('building limits are read and respected', () => {
  assert.deepStrictEqual(PLAN.typeCaps({ buildings: [{ type: 'mill' }, { type: 'mill' }, { type: 'glassworks' }], types: [{ type: 'mill', max: 2 }, { type: 'glassworks', max: 4 }] }), { mill: [2, 2], glassworks: [1, 4] });
});
test('open loans no longer hold own cash back from a feasible upgrade (v0.57.0, growth first)', () => {
  const p = debt => PLAN.capitalPlan({ cash: 500000, depots: [], buildings: [{ key: 'cement_works 1', type: 'cement_works', next: { level: 2, costEur: 100000 } }], gains: { 'cement_works 1': 2000 }, spent: 0, rate: 0.015, debt, dayLimit: 500000 }).actions.length;
  assert.strictEqual(p(0), 1);
  assert.strictEqual(p(1000000), 1);
});

test('a raw route is never removed for a chain no single truck can run', () => {
  const at = [7, 51];
  const farm = { key: 'farm 5', type: 'farm', pos: at, recipe: { inputs: [], outputs: [{ good: 'grain', units: 20 }] } };
  const mill = { key: 'mill 5', type: 'mill', pos: at, recipe: { inputs: [{ good: 'grain', units: 10 }], outputs: [{ good: 'flour', units: 8 }] } };
  const routes = [{ number: 137, stops: [{ label: 'farm 5' }, { label: 'Dortmund' }] }];
  assert.deepStrictEqual(PLAN.rawToChain([farm, mill], routes, { grain: 5, flour: 24 }), []);
});
test('an empty mill is paired with the farm next door that only sells its grain', () => {
  const farm = { key: 'farm 5', pos: [7.431, 51.539], recipe: { inputs: [], outputs: [{ good: 'grain', units: 20 }] } };
  const mill = { key: 'mill 5', pos: [7.4357, 51.5392], recipe: { inputs: [{ good: 'grain', units: 10 }], outputs: [{ good: 'flour', units: 8 }] } };
  assert.deepStrictEqual(PLAN.feedPairs([farm, mill], [route(137, 'farm 5', 'Dortmund')]), { 'mill 5': 'farm 5' });
});
test('a good only our own route is paid for still counts as an input cost', () => {
  const now = 1e12, seen = { '137|x': { t: now - 1000, prices: { Grain: 5.63, Flour: 9 } }, old: { t: now - 2e8, prices: { Milk: 1 } } };
  assert.deepStrictEqual(PLAN.fillPrices({ flour: 22 }, seen, now), { flour: 22, Grain: 5.63 });
});
