const test = require('node:test'), assert = require('node:assert');
const { routeDelta } = require('../tools/route-delta.js');
test('routeDelta: profit and costs between two samples, per hour; one sample says so', () => {
  const L = [{ t: 0, r: [[137, 0, 100, 10]] }, { t: 2 * 36e5, r: [[137, 0, 500, 30], [142, 0, 200, 5]] }];
  const d = routeDelta(L, [137, 142], 0);
  assert.deepStrictEqual([d.hours, d.routes[0].profit, d.routes[0].profitPerHour, d.routes[0].costs], [2, 400, 200, 20]);
  assert.strictEqual(d.routes[1].since, 'route first seen in the latest sample');
  assert.match(routeDelta(L, [137], 5 * 36e5).note, /two samples/);
});
