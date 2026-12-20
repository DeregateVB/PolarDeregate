'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const H = 3600000, now = 100 * H;
const truck = { num: 110, model: 'Grubner Schwerzug', onJob: false, inService: false, cond: 90 };
const wait = { building: 'Forestry 3', model: 'Grubner Schwerzug', since: now - H, tries: 0 };

test('waits: a chain without a free truck is remembered once', () => {
  const w = PLAN.chainWaits(['Forestry 3: no free Grubner Schwerzug for a chain route', 'x: fine'], [], now);
  assert.deepStrictEqual(w, [{ building: 'Forestry 3', model: 'Grubner Schwerzug', since: now, tries: 0 }]);
  assert.strictEqual(PLAN.chainWaits(['Forestry 3: no free Grubner Schwerzug for a chain route'], w, now + H).length, 1);
});
test('waits: runs only when a truck of the model is home and on no route', () => {
  assert.deepStrictEqual(PLAN.dueWaits([wait], [truck], [], now).run, ['Forestry 3']);
  assert.deepStrictEqual(PLAN.dueWaits([wait], [{ ...truck, onJob: true }], [], now).run, []);
  assert.deepStrictEqual(PLAN.dueWaits([wait], [truck], [{ vehicles: [110] }], now).run, []);
});
test('waits: they end after a day or after three tries', () => {
  assert.strictEqual(PLAN.dueWaits([{ ...wait, since: now - 25 * H }], [truck], [], now).dropped.length, 1);
  assert.strictEqual(PLAN.dueWaits([{ ...wait, tries: 3 }], [truck], [], now).dropped.length, 1);
});
test('focused pass: the named building, its partner and what shares a route', () => {
  const keys = PLAN.focusKeys(['Forestry 4'], { 'sawmill 3': 'forestry 4' }, [{ stops: ['Forestry 4', 'Schwelm'] }, { stops: ['Farm 1', 'Mill 1'] }]);
  assert.deepStrictEqual([...keys].sort(), ['forestry 4', 'sawmill 3', 'schwelm']);
});

test('a woken routes pass looks at the buildings that woke it, else at everything', () => {
  const item = id => ({ id, fix: 'routes', what: id });
  assert.deepStrictEqual(PLAN.direct([item('stall:forestry 3')], {}, now).focus, ['forestry 3']);
  assert.strictEqual(PLAN.direct([item('stall:forestry 3'), item('somethingelse')], {}, now).focus, null);
});
