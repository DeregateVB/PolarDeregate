// v0.45.0: route and building statistics, and the value of chains. Report only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PARSE, PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'fixtures', f), 'utf8');
const routes = PARSE.routeStats(read('route-stats.txt')), buildings = PARSE.productionStats(read('production-stats.txt'));
const world = [{ number: 69, kind: 'freight', vehicles: [1, 2], stops: [{ label: 'farm 1' }, { label: 'mill 1' }] }];
const now = 1e12;

test('route and production statistics are read', () => {
  assert.deepStrictEqual(routes.map(r => [r.number, r.bus, r.revenue, r.sales, r.costs, r.profit]), [[7, true, 25105.32, 0, 6902.6, 18202.72], [59, false, 0, 7803.12, 280.02, 7523.1], [69, false, 0, 0, 1739.02, -1739.02]]);
  assert.deepStrictEqual(buildings.map(b => [b.name, b.sales, b.costs, b.passed, b.received, b.made]), [['Farm 1', 0, 5645.06, 45900, 0, true], ['Mill 1', 87694.07, 8559.12, 0, 45900, true], ['Dairy 1', 0, 346.59, 0, 0, false]]);
  assert.strictEqual(buildings[2].starvedH, 86.6);
  assert.strictEqual(buildings[0].blockedH, 1.2);
});

test('a chain counts transfers once and a feeder is not a loss', () => {
  const r = PLAN.econReport({ routes, buildings, world, at: now, now });
  const chain = r.chains[0];
  assert.deepStrictEqual(chain.buildings, ['Farm 1', 'Mill 1']);
  assert.strictEqual(chain.netPerDay, Math.round((87694.07 - 5645.06 - 8559.12 - 1739.02) / 7));
  assert.ok(r.buildings.find(b => b.name === 'Farm 1').netPerDay > 0);
  assert.strictEqual(r.routes[0].kind, 'internal');
  assert.ok(!r.findings.some(f => f.what === 'route 69'));
  assert.ok(r.findings.some(f => f.kind === 'no supply' && f.what === 'Dairy 1'));
});

test('nothing is called sure before it was watched for the whole period, and old figures are stale', () => {
  const seen = { 'farm 1': 0, 'mill 1': 0, 'dairy 1': 0, 'route 69': 0 };
  assert.strictEqual(PLAN.econReport({ routes, buildings, world, at: now, now }).chains[0].confidence, 'early');
  assert.strictEqual(PLAN.econReport({ routes, buildings, world, seen, at: now, now }).chains[0].confidence, 'ok');
  assert.strictEqual(PLAN.econReport({ routes, buildings, world, seen, actions: [{ target: 'Mill 1', t: now - 1000 }], at: now, now }).chains[0].confidence, 'early');
  assert.strictEqual(PLAN.econReport({ routes, buildings, world, at: now - 7 * 36e5, now }).stale, true);
  assert.deepStrictEqual(PLAN.firstSeen({ a: 1, gone: 2 }, ['a', 'b'], 9), { a: 1, b: 9 });
});

test('a truck on a weak sale route is set against its contract work', () => {
  const v = (num, profit) => ({ num, model: 'Z', revenue: profit, costs: 1, profit });
  const w = [{ number: 59, kind: 'freight', vehicles: [1], stops: [{ label: 'mill 1' }] }];
  const r = PLAN.econReport({ routes, buildings, world: w, vehicles: [v(1, 0), v(2, 70000), v(3, 70000), v(4, 70000)], at: now, now });
  assert.ok(r.findings.some(f => f.kind === 'truck earns more elsewhere' && f.what === 'route 59'));
});

test('an action is judged only after a whole period', () => {
  const report = PLAN.econReport({ routes, buildings, world, at: now, now });
  const a = [{ what: 'x', target: 'mill 1', t: now - 864e5, predicted: 100 }, { what: 'y', target: 'mill 1', t: now - 8 * 864e5, before: 5 }];
  assert.deepStrictEqual(PLAN.judgeActions(a, report, now).map(o => o.verdict), ['too early', 'measured']);
});

test('v0.45.1: a box-trailer rig is not offered for bulk goods', () => {
  const semi = body => ({ model: 'norrig_zugpferd', tractor: true, trailer: { model: 'x', body } });
  assert.strictEqual(PLAN.canHaul(semi('box'), 'tipper'), false);
  assert.strictEqual(PLAN.canHaul(semi('tipper'), 'tipper'), true);
  assert.strictEqual(PLAN.canHaul({ model: 'stoltra_kiesel', tractor: false }, 'tipper'), true);
  assert.strictEqual(PLAN.canHaul(undefined, 'tipper'), true);
});
