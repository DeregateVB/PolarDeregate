// v0.51.0: upgrades are judged by what they would add here and now.
const test = require('node:test');
const assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const known = x => ({ ...x, upkeepEur: 110, next: { ...x.next, batch: 1.2, upkeepEur: 180 }, terms: { batch: 1, sec: x.recipe.cycleSec, inputs: x.recipe.inputs, outputs: x.recipe.outputs, cost: 0 } });
const b = (key, inputs, outputs, extra = {}) => ({ ...known({ key, type: key.split(' ')[0], level: 1, stock: [], next: { level: 2, costEur: 100000 }, recipe: { cycleSec: 3600, inputs, outputs } }), ...extra });
const buyers = { Haan: { at: Date.now(), goods: { timber: { perHour: 100 } } }, Town: { at: Date.now(), goods: { flour: { perHour: 100 } } } };
const forest = b('forestry 2', [], [{ good: 'logs', units: 48 }]), saw = b('sawmill 2', [{ good: 'logs', units: 60 }], [{ good: 'timber', units: 48 }]);
const farm = b('farm 1', [], [{ good: 'grain', units: 40 }]), mill = b('mill 1', [{ good: 'grain', units: 30 }], [{ good: 'flour', units: 24 }]);
const stop = (label, actions, takes = [], gives = []) => ({ label, actions, takes, gives });
const route = (number, stops, vehicles) => ({ number, kind: 'freight', lapSec: 1500, stops, vehicles, goods: [...new Set(stops.flatMap(x => x.takes))] });
const routes = [route(1, [stop('forestry 2', ['collect'], ['logs']), stop('sawmill 2', ['supply', 'collect'], ['timber'], ['logs']), stop('Haan', ['sell'], [], ['timber'])], [1, 2, 3]),
  route(2, [stop('farm 1', ['collect'], ['grain']), stop('mill 1', ['supply'], [], ['grain'])], [4]), route(3, [stop('mill 1', ['collect'], ['flour']), stop('Town', ['sell'], [], ['flour'])], [5])];
const truck = (num, body) => ({ num, model: num <= 3 ? 'grubner_schwerzug' : num === 5 ? 'stoltra_cityliner' : 'norrig_zugpferd', tractor: num !== 5, trailer: body ? { body, cap: 35 } : null });
const vehicles = [truck(1, 'low_loader'), truck(2, 'low_loader'), truck(3, 'low_loader'), truck(4, 'tipper'), truck(5)];
const prices = { Timber: 26, Flour: 25, Logs: 11 };

test('an upgrade is worth what the chain can really take, nothing if it has nowhere to go', () => {
  const g = PLAN.upgradeGains({ buildings: [forest, saw, farm, mill], routes, vehicles, prices, buyers });
  assert.ok(g['forestry 2'] > 3500 && g['forestry 2'] < 5000, String(g['forestry 2']));
  assert.ok(g['mill 1'] > 1500 && g['mill 1'] < 3000, String(g['mill 1']));
  assert.strictEqual(g['sawmill 2'], undefined);   // no spare logs
  assert.strictEqual(g['farm 1'], undefined);      // the mill already takes less than the farm makes
  assert.strictEqual(PLAN.upgradeGains({ buildings: [forest, saw], routes, vehicles, prices, skip: ['forestry 2'] })['forestry 2'], undefined);
});

test('spare cash buys the best upgrade (every feasible one); a bus slot is valued at real fares', () => {
  const buildings = [{ ...forest }, { ...mill }];
  const p = PLAN.capitalPlan({ cash: 200000, depots: [], buildings, gains: { 'forestry 2': 4100, 'mill 1': 2500 }, spent: 0, loan: 100000, dayLimit: 600000 });
  assert.deepStrictEqual(p.actions.map(a => a.depot), ['Forestry 2', 'Mill 1'], 'every feasible one, best first');
  const d = { number: 3, mode: 'passenger', slots: 10, used: 10, parks: ['solo_bus'], next: { parks: ['solo_bus'], level: 4, costEur: 200000, slots: 12 } };
  const plan = perSlot => PLAN.capitalPlan({ cash: 400000, depots: [d], waiting: 2000, perSlot, spent: 0, dayLimit: 300000 }).actions.length;
  assert.strictEqual(plan({}), 1);   // v0.57.0: no payback limit; the waiting passengers are the demand test
  assert.strictEqual(plan({ passenger: 4000 }), 1);
});

test('unused output is reported', () => {
  const notes = PLAN.surplusNotes([farm, { ...farm, key: 'farm 2' }, { ...farm, key: 'farm 3' }, mill]);
  assert.match(notes[0], /^90 grain an hour/);
});

test('an upgrade whose extra output no truck can carry is worth nothing', () => {
  const slow = routes.map(r => ({ ...r, lapSec: 36000 }));
  assert.strictEqual(PLAN.upgradeGains({ buildings: [forest, saw, farm, mill], routes: slow, vehicles, prices, buyers })['forestry 2'], undefined);
});

test('the real rate from its page replaces the base recipe time', () => {
  const mill = { key: 'mill 1', recipe: { cycleSec: 1200, inputs: [], outputs: [{ good: 'flour', units: 8 }] } };
  const d = PLAN.skilledBuildings({ buildings: [mill] }, { 'mill 1': { good: 'flour', perHour: 8 * 3600 / 864 } });
  assert.strictEqual(d.buildings[0].recipe.cycleSec, 864);
});
