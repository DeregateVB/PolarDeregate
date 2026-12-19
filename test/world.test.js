// World snapshot (v0.35.0): the pure normalisers and the age bookkeeping, run on sanitised copies of the game's own /api/ answers
// (fixtures/api-*.json, captured Dec 19 2026 from the page; ids replaced, company name and balance neutral, answers trimmed).
// Hand-edited on purpose: depot 1 has a second, uncoupled tipper trailer; the cement works has one output stock row; route 7 (a bus line) is cut to 2 stops and 3 buses.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PARSE, PLAN } = require('../polarlogix-dispatch-advisor.user.js');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'polarlogix-dispatch-advisor.user.js'), 'utf8');
const api = name => JSON.parse(fs.readFileSync(path.join(root, 'fixtures', 'api-' + name + '.json'), 'utf8'));

test('worldKind: the six endpoints the page loads, nothing else', () => {
  const k = u => PARSE.worldKind(u);
  assert.strictEqual(k('https://polarlogix.de/api/company'), 'company');
  assert.strictEqual(k('/api/depots?x=1'), 'depots');
  assert.strictEqual(k('/api/routes'), 'routes');
  assert.strictEqual(k('https://polarlogix.de/api/production-buildings'), 'buildings');
  assert.strictEqual(k('/api/skill-points'), 'skills');
  assert.strictEqual(k('/api/stops'), 'stops');
  for (const u of ['/api/company/options', '/api/depots/abc', '/api/routes/12/vehicles', '/api/stops/preview', '/api/production-buildings/preview', '/api/contracts/1/vehicles', '', null, undefined])
    assert.strictEqual(k(u), null, String(u));
});

test('world company: EUR, level, coins', () => {
  assert.deepStrictEqual(PARSE.world('company', api('company')), { cash: 350000, coins: 181, level: 20, xp: 3250618, reputation: 5399 });
});

test('world depots: slots, free room, parking classes, rigs with their trailer, construction timer', () => {
  const w = PARSE.world('depots', api('depots')), [d1, d7, bus] = w.depots;
  assert.deepStrictEqual([w.maxDepots, w.maxBusDepots, w.nextDepotLevel], [7, 3, 22]);
  assert.deepStrictEqual([d1.number, d1.mode, d1.level, d1.slots, d1.used, d1.free], [1, 'freight', 4, 13, 2, 11]);
  assert.deepStrictEqual(d1.parks, ['van', 'box_truck', 'rigid', 'semi']);
  assert.deepStrictEqual([d1.trailerSpaces, d1.trailerRoom], [8, 6]);
  assert.deepStrictEqual(d1.idleTrailers, [{ num: 2, model: 'norrig_kippauflieger', cap: 27 }]);
  const rig = d1.vehicles.find(v => v.num === 33);
  assert.deepStrictEqual([rig.model, rig.tractor, rig.reserved, rig.onJob, rig.cond], ['norrig_zugpferd', true, true, true, 85.29]);
  assert.deepStrictEqual(rig.trailer, { num: 1, model: 'norrig_kippauflieger', body: 'tipper', cap: 27 });   // the rig is tractor + trailer, not the tractor model alone
  assert.strictEqual(d1.vehicles.find(v => v.num === 5).trailer, null);
  assert.deepStrictEqual(d7.parks, ['van', 'box_truck']);
  assert.deepStrictEqual(d7.construction, { toLevel: 3, dueAt: Date.parse('2026-12-19T20:35:27.389Z'), costEur: 15000, finishing: false });
  assert.deepStrictEqual([d7.next.level, d7.next.costEur, d7.next.minutes, d7.next.slots], [3, 15000, 720, 9]);
  assert.strictEqual(d1.construction, null);
  assert.strictEqual(d1.next, null);
  assert.deepStrictEqual([bus.mode, bus.parks.includes('articulated_bus'), bus.vehicles[0].model], ['passenger', true, 'stoltra_stadtbus']);
});

test('world depots: the existing fleet parser still reads the same answer', () => {
  const f = PARSE.depotsApi(api('depots'));
  assert.deepStrictEqual(f.vehicles.map(v => v.num), [5, 33, 114]);   // freight vehicles only, as before
  assert.strictEqual(f.vehicles.find(v => v.num === 33).trailer, 1);
});

test('world buildings: state, why it stalls, timers, upgrade, stock', () => {
  const w = PARSE.world('buildings', api('production-buildings')), [cement, plant] = w.buildings;
  assert.deepStrictEqual([cement.key, cement.state, cement.stall, cement.level], ['cement_works 1', 'stalled', { reason: 'missing_inputs', good: 'limestone' }, 1]);
  assert.deepStrictEqual(cement.next, { level: 2, costEur: 140000, minutes: 2160, slots: null });
  assert.deepStrictEqual(cement.recipe, { id: 'cement', inputs: [{ good: 'limestone', units: 10 }], outputs: [{ good: 'cement', units: 8 }], cycleSec: 1500 });
  assert.deepStrictEqual(cement.stock, [{ good: 'cement', side: 'output', amount: 92, reserved: 0, capacity: 160 }]);
  assert.deepStrictEqual([plant.key, plant.state, plant.level], ['concrete_plant 4', 'building', 0]);
  assert.deepStrictEqual(plant.construction, { toLevel: 1, dueAt: Date.parse('2026-12-19T22:18:20.167Z'), costEur: 27757.5, finishing: false });
  assert.deepStrictEqual(w.types, [{ type: 'quarry', max: 5, nextLevel: 24 }]);
});

test('world routes: goods routes and bus lines come from the same answer', () => {
  const w = PARSE.world('routes', api('routes')), [a, b, line] = w.routes;
  assert.deepStrictEqual([a.number, a.kind, a.depot, a.vehicles, a.held, a.paused, a.lapSec], [59, 'freight', 1, [16], [], false, 1051]);
  assert.deepStrictEqual(a.stops, [{ seq: 1, label: 'concrete_plant 1', actions: ['collect'] }, { seq: 2, label: 'Erkrath', actions: ['sell'] }]);
  assert.deepStrictEqual([b.vehicles, b.held], [[18], [18]]);   // a truck waiting for cargo is "held"
  assert.deepStrictEqual([line.number, line.kind, line.mode, line.vehicles], [7, 'passenger', 'interval', [17, 27, 32]]);
  assert.deepStrictEqual(line.stops.map(s => s.label), ['Heinrichstraße', 'Spichernstraße']);
});

test('world skills and stops: counts only', () => {
  assert.deepStrictEqual(PARSE.world('skills', api('skill-points')), { hq: 1, depots: 4, production: 5 });
  assert.deepStrictEqual(PARSE.world('stops', api('stops')), { max: 185, count: 2, waiting: 118, loose: 1, building: 0 });
});

test('world: an answer that does not look right is dropped, not half read', () => {
  for (const kind of ['company', 'depots', 'routes', 'buildings', 'skills', 'stops']) {
    for (const bad of [null, undefined, 'x', 5, {}, { error: 'rate_limited' }, []]) assert.strictEqual(PARSE.world(kind, bad), null, kind + ' ' + JSON.stringify(bad));
  }
  assert.strictEqual(PARSE.world('nothing', { a: 1 }), null);
});

test('world ages: age, stale, passive, load rhythm, never-seen kinds', () => {
  const store = {}, t0 = Date.parse('2026-12-19T16:00:00Z'), at = s => t0 + s * 1000;
  for (const s of [0, 6, 12, 30]) PLAN.worldNote(store, 'company', { cash: 1 }, at(s));
  PLAN.worldNote(store, 'depots', { depots: [] }, at(0));
  const a = PLAN.worldAges(store, at(100));
  assert.deepStrictEqual(a.company, { ageSec: 70, stale: true, passive: true, loads: 4, everySec: 6 });   // gaps 6, 6, 18: the median gap is 6 s
  assert.deepStrictEqual(a.depots, { ageSec: 100, stale: false, passive: false, loads: 1, everySec: null });
  assert.strictEqual(a.routes, null);
  assert.strictEqual(PLAN.worldAges(store, at(700)).depots.stale, true);
});

test('world store keeps only the last loads, and world(full) carries the data', () => {
  const store = {};
  for (let i = 0; i < 30; i++) PLAN.worldNote(store, 'stops', { count: i }, 1000 + i);
  assert.strictEqual(store.stops.loads.length, PLAN.WORLD.keepLoads);
  const v = PLAN.worldView(store, 5000, true);
  assert.deepStrictEqual(v.data, { stops: { count: 29 } });
  assert.strictEqual(v.ages.company, null);
  assert.deepStrictEqual(Object.keys(PLAN.worldView(store, 5000, false)).sort(), ['buildings', 'company', 'depots', 'routes', 'skills', 'stops']);
});

test('the snapshot makes no request of its own and the guards are untouched (source guards)', () => {
  // the only users of the page's fetch are the hook itself: the declaration and the one call that passes the page's request on
  assert.strictEqual((src.match(/nativeFetch/g) || []).length, 2, 'new code must not call fetch itself');
  assert.ok(!/\bXMLHttpRequest\b|sendBeacon|new WebSocket/.test(src), 'no other network access');
  assert.ok(src.includes("const wk = PARSE.worldKind("), 'the hook reads the snapshot answers');
  assert.ok(src.includes('world: full => worldView(world, Date.now(), !!full)'), '__plaAdvisor.world() is exported');
  // forbidden() and allowedBuy() stay exactly as they were in v0.34.39 (see test/guards.test.js for their behaviour)
  assert.ok(src.includes("const forbidden = t => /^\\s*(Terminate|Sell|Buy|Upgrade|Re-?roll|Demolish|Relocate)\\b|^\\s*Send [\\d,]+ (t|pallets|TEU)\\b|^\\s*\\d+\\s*Coins?\\s*$/i.test(String(t || ''));"));
  assert.ok(src.includes("if (t === 'Buy vehicle') return true;") && src.includes('<= price * 1.1;'));
});

test('version drift: package.json, README and docs/features.md name the script version', () => {
  const v = src.match(/@version\s+(\S+)/)[1];
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, v);
  assert.ok(fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('(current: **' + v + '**)'));
  assert.ok(fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8').includes('Current version: ' + v + '.'));
  assert.ok(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').startsWith('# Changelog\n\n## ' + v + '\n'));
});
