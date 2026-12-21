const test = require('node:test'), assert = require('node:assert');
const { routeDelta } = require('../tools/route-delta.js');
const H = 36e5;
// rows as the script writes them: [number, bus flag, all-time profit, all-time costs]
const L = [{ t: 0, r: [[137, 0, 100, 10]] }, { t: 10 * H, r: [[137, 0, 500, 30], [142, 0, 200, 5]] }];
test('routeDelta: booked difference per route; a route in both samples gets a per-hour figure', () => {
  const d = routeDelta(L, [137], 0), r = d.routes[0];
  assert.deepStrictEqual([d.hours, r.profitBooked, r.costsBooked, r.profitBookedPerHour, r.basis], [10, 400, 20, 40, 'both samples']);
  assert.ok(d.caveats.some(c => /not incremental profitability/.test(c)), 'always says what it is not');
  assert.ok(d.caveats.some(c => /supply stop/.test(c)));
});
test('routeDelta: a route that is new in the latest sample gets no per-hour figure unless its creation time is given', () => {
  assert.strictEqual(routeDelta(L, [142], 0).routes[0].profitBookedPerHour, undefined);
  assert.match(routeDelta(L, [142], 0).routes[0].basis, /creation time was not given/);
  const r = routeDelta(L, [142], 0, { created: { 142: 2 * H } }).routes[0];   // created 8 h before the latest sample
  assert.deepStrictEqual([r.observedHours, r.profitBookedPerHour], [8, 25]);
});
test('routeDelta: windows under 8 h give no per-hour figure; one sample and a missing route say so', () => {
  const short = routeDelta([{ t: 0, r: [[1, 0, 0, 0]] }, { t: 3 * H, r: [[1, 0, 90, 0]] }], [1], 0);
  assert.strictEqual(short.routes[0].profitBookedPerHour, undefined);
  assert.ok(short.caveats.some(c => /too short/.test(c)));
  assert.match(routeDelta(L, [137], 5 * H).note, /two samples/);
  assert.match(routeDelta(L, [999], 0).routes[0].note, /not in the latest sample/);
});
test('routeDelta: a change inside the window is flagged; fallen totals (replaced route) are not compared', () => {
  assert.match(routeDelta(L, [137], 0, { changed: { 137: 4 * H } }).routes[0].warning, /old and the new form/);
  assert.strictEqual(routeDelta(L, [137], 0, { changed: { 137: -1 } }).routes[0].warning, undefined);
  assert.match(routeDelta([{ t: 0, r: [[1, 0, 500, 9]] }, { t: 9 * H, r: [[1, 0, 20, 1]] }], [1], 0).routes[0].note, /replaced/);
  // net profit may fall while costs grow: a supply route books costs and no sales (live Route 137, Dec 21: 1526.95 -> 1454.82)
  const fall = routeDelta([{ t: 0, r: [[137, 0, 1526.95, 161.75]] }, { t: 12 * H, r: [[137, 0, 1454.82, 515.33]] }], [137], 0).routes[0];
  assert.deepStrictEqual([fall.profitBooked, fall.costsBooked, fall.note], [-72, 354, undefined]);
});
