// v0.56.1: place and depot matching, built from what the live game showed on Dec 21 (fixtures/night-live.json).
const test = require('node:test'), assert = require('node:assert');
const { PARSE, PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const live = require('../fixtures/night-live.json');

// a stop in the route answer's own format, then through the real parser
const rawStop = ([town, name, type], i) => ({ seq: i + 1, siteId: 'w' + i, site: { id: 'w' + i, name, siteType: { id: type }, nearestPlace: town }, position: [6, 51], actions: [] });
const routes = (...lists) => PARSE.world('routes', { routes: lists.map((stops, i) => ({ number: 80 + i, name: 'PLA x', kind: 'freight', mode: 'schedule', paused: false, stops: stops.map(rawStop), vehicles: [{ number: 4 }] })) }).routes;
const contract = (from, to) => ({ from, to, pair: from + ' → ' + to });
const grade = (c, ...lists) => { const n = PLAN.nightCheck([c], routes(...lists)); return n.matched.length ? 'matched' : n.unsure.length ? 'unsure' : 'without'; };

test('the parser keeps the business name and site type of a stop', () => {
  const [s] = routes([['Bottrop', 'Tankport Bottrop', 'retail']])[0].stops;
  assert.deepStrictEqual([s.label, s.site, s.siteType], ['Bottrop', 'Tankport Bottrop', 'retail']);
});

test('"Business, Town" against a stop whose label is only the town', () => {
  const c = contract('Endorfer Mühle, Endorf (Sauerland)', 'Tankport Bottrop, Bottrop');
  assert.strictEqual(grade(c, [['Endorf (Sauerland)', 'Endorfer Mühle', 'industrial'], ['Bottrop', 'Tankport Bottrop', 'retail']]), 'matched');
});

test('a plain town name matches the same town; a building matches its own label', () => {
  assert.strictEqual(grade(contract('Hagen', 'Essen'), [['Hagen', null, 'warehouse'], ['Essen', null, 'retail']]), 'matched');
});

test('two businesses in one town: only the named one is matched, an unnamed stop is never called covered', () => {
  const origin = ['Herten', 'toom Baumarkt & Gartencenter', 'warehouse'], a = contract('toom Baumarkt & Gartencenter, Herten', 'ARAL, Essen'), b = contract('toom Baumarkt & Gartencenter, Herten', 'Shell, Essen');
  const route = [origin, ['Essen', 'ARAL', 'fuel_station']];
  assert.strictEqual(grade(a, route), 'matched');
  assert.strictEqual(grade(b, route), 'without');
  assert.strictEqual(grade(a, [origin, ['Essen', null, 'fuel_station']]), 'unsure');
  assert.strictEqual(grade(contract('Warehouse near Wuppertal', 'ARAL, Essen'), [['Wuppertal', null, 'warehouse'], route[1]]), 'unsure');
});

test('an unnamed site of another type in the same town is another site', () => {
  const c = contract('Warehouse near Stürzelberg', 'ARAL, Essen'), to = ['Essen', 'ARAL', 'fuel_station'];
  assert.strictEqual(grade(c, [['Stürzelberg', null, 'industrial'], to]), 'without');
  assert.strictEqual(grade(c, [['Stürzelberg', null, 'something_new'], to]), 'unsure');
});

test('unmatched: other town, paused route, or no vehicle', () => {
  const c = contract('Maple Ranch, Rodau', 'Lidl, Herne'), r = routes([['Rodau', 'Maple Ranch', 'farm'], ['Herne', 'Lidl', 'retail']]);
  assert.strictEqual(grade(c, [['Rodau', 'Maple Ranch', 'farm'], ['Marl', 'Lidl', 'retail']]), 'without');
  for (const off of [{ paused: true }, { vehicles: [] }]) assert.strictEqual(PLAN.nightCheck([c], [{ ...r[0], ...off }]).without.length, 1);
});

test('the 20 live contracts: 5 matched by business, 14 by town only, 1 without a route', () => {
  const n = PLAN.nightCheck(live.rows.map(x => contract(x.from, x.to)), routes(...live.rows.filter(x => x.stops).map(x => x.stops)));
  assert.strictEqual(n.contracts, 20);
  assert.deepStrictEqual([n.matched.length, n.unsure.length], [5, 14]);
  assert.deepStrictEqual(n.without, ['Maple Ranch, Rodau → Lidl, Herne']);
});

// freight and bus depots share numbers, as the live depot answer shows (freight 1-8, passenger 1-3)
const depots = (freight, bus) => ({ reliable: true, depots: { at: 2000, data: PARSE.world('depots', { depots: [
  { number: 1, mode: 'freight', level: 2, slots: 9, vehicles: freight.map(([number, id]) => ({ number, model: { id }, trailer: null })) },
  { number: 1, mode: 'passenger', level: 1, slots: 9, vehicles: bus.map(([number, id]) => ({ number, model: { id }, trailer: null })) }] }) } });
const buy = (target, model) => ({ id: 'b', kind: 'buy', state: 'open', stage: 'buy-click', at: 1000, target, params: { depot: 1, tractor: { model }, trailer: null, before: [2, 3] } });

test('a purchase is checked against the depot of its own kind', () => {
  const ev = depots([[2, 'stoltra_kiesel'], [7, 'stoltra_cityliner']], [[3, 'stoltra_stadtbus'], [8, 'stoltra_stadtbus']]);
  const bus = PLAN.classify(buy('Bus depot 1', 'Stoltra Stadtbus'), ev);
  assert.strictEqual(bus.outcome, 'completed');
  assert.match(bus.why, /#8 at bus depot 1$/);
  const rig = PLAN.classify(buy('Forestry 1', 'Stoltra Cityliner'), ev);
  assert.strictEqual(rig.outcome, 'completed');
  assert.match(rig.why, /#7 at depot 1$/);
  assert.strictEqual(PLAN.classify(buy('Depot 1', 'Stoltra Cityliner'), ev).outcome, 'completed');
});

test('a match in the other namespace proves nothing; a missing depot of the kind is missing', () => {
  assert.strictEqual(PLAN.classify(buy('Bus depot 1', 'Stoltra Cityliner'), depots([[7, 'stoltra_cityliner']], [])).outcome, 'ambiguous');
  const only = depots([], []);
  only.depots.data.depots.pop();
  assert.strictEqual(PLAN.classify(buy('Bus depot 1', 'Stoltra Stadtbus'), only).outcome, 'missing');
});
