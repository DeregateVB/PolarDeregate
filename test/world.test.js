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
  assert.deepStrictEqual(cement.next, { level: 2, costEur: 140000, minutes: 2160, slots: null, batch: 1.2, upkeepEur: 230 });
  assert.deepStrictEqual(cement.recipe, { id: 'cement', inputs: [{ good: 'limestone', units: 10 }], outputs: [{ good: 'cement', units: 8 }], cycleSec: 1500 });
  assert.deepStrictEqual([cement.terms.batch, cement.terms.sec, plant.terms], [1, 1500, null]);   // v0.57.1
  assert.deepStrictEqual(cement.stock, [{ good: 'cement', side: 'output', amount: 92, reserved: 0, capacity: 160 }]);
  assert.deepStrictEqual([plant.key, plant.state, plant.level], ['concrete_plant 4', 'building', 0]);
  assert.deepStrictEqual(plant.construction, { toLevel: 1, dueAt: Date.parse('2026-12-19T22:18:20.167Z'), costEur: 27757.5, finishing: false });
  assert.deepStrictEqual(w.types.map(({ recipes, land, upkeepEur, ...rest }) => rest), [{ type: 'quarry', max: 5, nextLevel: 24 }]);
});

test('world routes: goods routes and bus lines come from the same answer', () => {
  const w = PARSE.world('routes', api('routes')), [a, b, line] = w.routes;
  assert.deepStrictEqual([a.number, a.kind, a.depot, a.vehicles, a.held, a.paused, a.lapSec], [59, 'freight', 1, [16], [], false, 1051]);
  assert.deepStrictEqual(a.stops, [{ seq: 1, pos: [6.96, 51.24], label: 'concrete_plant 1', site: null, siteType: null, actions: ['collect'], takes: ['concrete'], gives: [] }, { seq: 2, pos: require('../fixtures/api-routes.json').routes.flatMap(r => r.stops).find(x => x.busStopName === 'Erkrath' || (x.site && x.site.nearestPlace === 'Erkrath')).position, label: 'Erkrath', site: null, siteType: 'construction', actions: ['sell'], takes: [], gives: [] }]);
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
  assert.strictEqual((src.replace(/nativeFetch\.call\(window, (HISTORY|LEASE)\.url,/g, '').match(/nativeFetch/g) || []).length, 2, 'new code must not call fetch itself');   // v0.48.0: only the helper on this PC is exempt (LEASE.url since v0.63.0)
  assert.ok(src.includes("url: 'http://127.0.0.1:8765/history'") && (src.match(/HISTORY\.url/g) || []).length === 2);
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

// ---------------------------------------------------------------- v0.35.1: the global Gate (pure part and wiring)
test('PARSE.gateWait: burst as calmWait, own page-change budget per minute, longer wait wins, capped', () => {
  const { PARSE, PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  const G = PLAN.GATE, now = 1e6, last = n => Array.from({ length: n }, (_, i) => now - i * 100);
  assert.deepStrictEqual(PARSE.gateWait([], [], now, G), { ms: 0, why: '' });
  assert.deepStrictEqual(PARSE.gateWait(undefined, undefined, now, G), { ms: 0, why: '' });
  assert.deepStrictEqual(PARSE.gateWait(last(5).map(t => t - 500), [], now, G), { ms: PARSE.calmWait(last(5).map(t => t - 500), now, G.burst), why: 'burst' }, 'same wait as calm() gave');
  const navs = n => Array.from({ length: n }, (_, i) => now - 50000 + i * 100);   // oldest 50 s ago
  assert.deepStrictEqual(PARSE.gateWait([], navs(29), now, G), { ms: 0, why: '' }, 'below the budget');
  assert.deepStrictEqual(PARSE.gateWait([], navs(30), now, G), { ms: 8000, why: 'budget' }, 'budget: oldest leaves the window in 10 s, capped at 8 s');
  assert.deepStrictEqual(PARSE.gateWait([], navs(30).map(t => t - 5000), now, G), { ms: 5000, why: 'budget' }, 'oldest leaves in 5 s');
  assert.strictEqual(PARSE.gateWait([], navs(30).map(t => t - 11000), now, G).ms, 0, 'all older than the minute');
  assert.strictEqual(PARSE.gateWait([], [now + 5000, now + 5100, now + 5200], now, { ...G, nav: { ...G.nav, max: 3 } }).ms, 0, 'future entries ignored');
  const both = PARSE.gateWait(last(5), navs(30).map(t => t - 5000), now, G);   // burst 2000 ms, budget 5000 ms
  assert.deepStrictEqual(both, { ms: 5000, why: 'budget' });
});
test('PARSE.gateStats / gateLine / loadLine: counts per hour and minute, readable journal lines', () => {
  const { PARSE } = require('../polarlogix-dispatch-advisor.user.js');
  const now = 1e7, st = PARSE.gateStats([now - 10, now - 30000, now - 2e6, now - 4e6], [now - 5, now - 7e4], [now - 1, now - 2, now - 3], now);
  assert.deepStrictEqual(st, { hits429Hour: 3, hits429Min: 2, navsHour: 2, navsMin: 1, clicksHour: 3 });
  const line = PARSE.gateLine(st, { ms: 12500, waits: 4, burst: 3, budget: 1, sinceMin: 30 }, { depots: { ageSec: 40, everySec: null }, routes: null });
  assert.ok(line.startsWith('Gate: 429 answers 3/h (2 last minute), own page changes 2/h (1 last minute), own clicks 3/h; held back 12.5 s in 4 waits (burst 3, budget 1) in 30 min; depots loaded 40 s ago, routes not loaded yet'), line);
  assert.ok(line.length < 600, 'fits the journal line limit');
  assert.strictEqual(PARSE.loadLine('depots', 74, ['Buildings', 'Depot 4'], 2), 'Gate: /api/depots loaded, 74 s after the last; own clicks just before: Buildings | Depot 4 (2 own page changes)');
  assert.strictEqual(PARSE.loadLine('routes', null, [], 0), 'Gate: /api/routes loaded (first load seen); no own click in the last seconds (0 own page changes)');
});
test('v0.35.1 source guards: gate() before every own page change, calm() is a wrapper, guards untouched', () => {
  const fs = require('fs'), src = fs.readFileSync(require('path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const cut = head => { const i = src.indexOf(head); assert.ok(i > 0, head); const j = src.indexOf('\n  }\n', i); return src.slice(i, j + 4); };
  assert.ok(/async function goTab\(re, ready\)[\s\S]*?await gate\('a tab'\)/.test(cut('async function goTab(re, ready) {')));
  assert.ok(cut('async function openEditor(number) {').includes('await calm();'));
  assert.ok(cut('async function openLineEditor(find) {').includes("await gate('the line editor')"));
  assert.ok(cut('async function openDepot(n) {').includes("await gate('depot ' + n)"));
  assert.strictEqual((src.match(/await gate\('the Buildings list'\)/g) || []).length, 2);
  assert.ok(src.includes("await gate('the map')") && src.includes("await gate('the depot filter')"));
  assert.ok(src.includes('async function calm() { return gate(\'the route editor\'); }'));
  assert.ok(src.includes('gateReport();') && src.includes('loadWatch(wk)'));
  assert.strictEqual((src.replace(/nativeFetch\.call\(window, (HISTORY|LEASE)\.url,/g, '').match(/nativeFetch/g) || []).length, 2, 'no new request');   // v0.48.0: only the helper on this PC is exempt (LEASE.url since v0.63.0)
  assert.ok(src.includes("url: 'http://127.0.0.1:8765/history'") && (src.match(/HISTORY\.url/g) || []).length === 2);
  assert.ok(/const forbidden = t => \/\^\\s\*\(Terminate\|Sell\|Buy\|Upgrade/.test(src));
});

// ---------------------------------------------------------------- v0.35.2: rig signature and wrong-rig detection
// The rigs below are synthetic (hand-built from the shapes of fixtures/api-depots.json); only model and body ids seen in that fixture are treated as known.
const veh = (num, model, tractor, trailer) => ({ num, model, tractor, trailer: trailer || null });
const tip = { num: 1, model: 'norrig_kippauflieger', body: 'tipper', cap: 27 }, boxTrailer = { num: 2, model: 'norrig_kofferauflieger', body: 'box', cap: 33 };
const route = (number, goods, vehicles, kind) => ({ number, kind: kind || 'freight', goods, vehicles });

test('rigSig: tractor + trailer ids, kind only for known models', () => {
  assert.deepStrictEqual(PLAN.rigSig(veh(33, 'norrig_zugpferd', true, tip)), { sig: 'norrig_zugpferd + norrig_kippauflieger', kind: 'tipper', problem: null });
  assert.deepStrictEqual(PLAN.rigSig(veh(5, 'stoltra_cityliner', false)), { sig: 'stoltra_cityliner', kind: 'box', problem: null });
  assert.deepStrictEqual(PLAN.rigSig(veh(9, 'norrig_zugpferd', true)), { sig: 'norrig_zugpferd + no trailer', kind: null, problem: 'no_trailer' });
  assert.strictEqual(PLAN.rigSig(veh(9, 'norrig_zugpferd', true, boxTrailer)).kind, 'other');   // a Zugpferd with a trailer that is not a tipper
  assert.strictEqual(PLAN.rigSig(veh(8, 'some_new_truck', false)).kind, null);
  assert.strictEqual(PLAN.rigSig(null), null);
});

test('routeNeed: the rig kind of the collected goods, null when unknown or mixed', () => {
  assert.strictEqual(PLAN.routeNeed({ goods: ['concrete'] }), 'tipper');
  assert.strictEqual(PLAN.routeNeed({ goods: ['flour'] }), 'box');
  assert.strictEqual(PLAN.routeNeed({ goods: ['logs'] }), 'heavy');
  assert.strictEqual(PLAN.routeNeed({ goods: ['concrete', 'flour'] }), null);
  assert.strictEqual(PLAN.routeNeed({ goods: ['mystery'] }), null);
  assert.strictEqual(PLAN.routeNeed({ goods: [] }), null);
});

test('wrongRigs: no trailer, wrong kind, missing vehicle; right rigs, unknown models and bus lines are left alone', () => {
  const depots = { depots: [{ vehicles: [veh(10, 'norrig_zugpferd', true, tip), veh(11, 'norrig_zugpferd', true), veh(12, 'stoltra_cityliner', false), veh(13, 'norrig_zugpferd', true, boxTrailer), veh(14, 'some_new_truck', false), veh(15, 'stoltra_kiesel', false)] }] };
  const routes = { routes: [route(70, ['concrete'], [10, 11, 12, 13, 14, 15]), route(73, ['flour'], [12, 10, 99]), route(7, ['concrete'], [12], 'passenger'), route(80, [], [12])] };
  assert.deepStrictEqual(PLAN.wrongRigs(depots, routes), [
    { route: 70, vehicle: 11, need: 'tipper', sig: 'norrig_zugpferd + no trailer', problem: 'no_trailer' },
    { route: 70, vehicle: 12, need: 'tipper', sig: 'stoltra_cityliner', problem: 'wrong_rig' },
    { route: 70, vehicle: 13, need: 'tipper', sig: 'norrig_zugpferd + norrig_kofferauflieger', problem: 'wrong_rig' },
    { route: 73, vehicle: 10, need: 'box', sig: 'norrig_zugpferd + norrig_kippauflieger', problem: 'wrong_rig' },
    { route: 73, vehicle: 99, need: 'box', sig: null, problem: 'not_in_depots' }]);
  assert.deepStrictEqual(PLAN.wrongRigs(null, null), []);
  assert.deepStrictEqual(PLAN.rigLines([]), ['No wrong rigs on goods routes in the snapshot']);
  assert.ok(PLAN.rigLines(PLAN.wrongRigs(depots, routes))[0].includes('Route 70 / vehicle #11') && PLAN.rigLines(PLAN.wrongRigs(depots, routes))[0].includes('cannot be dispatched'));
});

test('rigs on the fixtures: route goods are read, the tipper rig on a concrete route is right, an absent vehicle is reported', () => {
  const routes = PARSE.world('routes', api('routes')), depots = PARSE.world('depots', api('depots'));
  assert.deepStrictEqual(routes.routes[0].goods, ['concrete']);
  assert.deepStrictEqual(routes.routes[2].goods, []);   // a bus line collects no goods
  assert.deepStrictEqual(PLAN.wrongRigs(depots, routes).map(w => [w.route, w.vehicle, w.problem]), [[59, 16, 'not_in_depots'], [60, 18, 'not_in_depots']]);   // the sanitised fixtures hold only 3 of the vehicles
  const mine = { routes: [{ number: 1, kind: 'freight', goods: ['concrete'], vehicles: [33] }] };
  assert.deepStrictEqual(PLAN.wrongRigs(depots, mine), []);
});

test('v0.35.2 source guards: rigs() is read only and nothing acts on the result yet', () => {
  assert.ok(src.includes('rigs: () => { const d = world.depots'), '__plaAdvisor.rigs() is exported');
  const body = src.slice(src.indexOf('const rigSig = '), src.indexOf('const PLAN = {'));
  assert.ok(!/fetch|click|goto|navigate|\.submit|location\./i.test(body), 'the rig check only reads data');
  assert.strictEqual((src.match(/wrongRigs\(/g) || []).length, 4, 'wrongRigs is called only inside rigs() (three times) and observe()');
});

test('planSwaps: #100 and #101 (synthetic: no trailer / box trailer on tipper routes) get idle tipper rigs, own depot first; none left is said plainly', () => {
  const d = (number, vehicles) => ({ number, vehicles });
  const depots = { depots: [
    d(4, [Object.assign(veh(100, 'norrig_zugpferd', true), { onJob: false }), Object.assign(veh(101, 'norrig_zugpferd', true, boxTrailer), { onJob: false }), Object.assign(veh(110, 'norrig_zugpferd', true, tip), { onJob: false, reserved: false })]),
    d(6, [Object.assign(veh(120, 'norrig_zugpferd', true, tip), { onJob: false }), Object.assign(veh(121, 'norrig_zugpferd', true, tip), { onJob: true }), Object.assign(veh(122, 'norrig_zugpferd', true, tip), { reserved: true })])] };
  const routes = { routes: [{ number: 70, kind: 'freight', depot: 4, goods: ['concrete'], vehicles: [100] }, { number: 73, kind: 'freight', depot: 6, goods: ['gravel'], vehicles: [101] }, { number: 75, kind: 'freight', depot: 6, goods: ['sand'], vehicles: [122] }] };
  const wrong = PLAN.wrongRigs(depots, routes);
  assert.deepStrictEqual(wrong.map(w => [w.route, w.vehicle, w.problem]), [[70, 100, 'no_trailer'], [73, 101, 'wrong_rig']]);
  const sw = PLAN.planSwaps(depots, routes, wrong);
  assert.deepStrictEqual(sw.map(x => [x.route, x.out, x.in, x.inDepot]), [[70, 100, 110, 4], [73, 101, 120, 6]]);   // 121 is on a job, 122 is reserved on route 75
  const none = PLAN.planSwaps({ depots: [d(4, [])] }, { routes: [{ number: 70, depot: 4, vehicles: [] }] }, [{ route: 70, vehicle: 100, need: 'tipper', sig: 'x', problem: 'no_trailer' }]);
  assert.deepStrictEqual([none[0].in, none[0].why.startsWith('no idle tipper rig')], [null, true]);
});

test('rankDepots: idle rigs, then free slots, then trailer room, then the old order; no snapshot keeps the old order', () => {
  const v = (num, tractor, trailer, extra) => Object.assign({ num, tractor, trailer: trailer ? { num: 1 } : null, onJob: false, reserved: false, inService: false }, extra);
  const dep = (number, vehicles, free, room, extra) => Object.assign({ number, mode: 'freight', vehicles, free, trailerRoom: room, construction: null }, extra);
  const data = { depots: [dep(1, [v(1, false)], 5, 2), dep(4, [v(4, true, true), v(5, true, true)], 1, 0), dep(6, [v(6, true, true), v(7, true, true, { onJob: true })], 3, 4), dep(7, [], 9, 9, { construction: { toLevel: 2 } }), dep(9, [v(9, true)], 0, 0, { mode: 'passenger' })] };
  const old = n => [...n].sort((a, b) => ([4, 6].includes(b) - [4, 6].includes(a)));
  assert.deepStrictEqual(PLAN.rankDepots(data, [1, 4, 6, 7, 8], old), [4, 1, 6, 7, 8]);   // 4 (2 idle), then 1 and 6 (1 idle each: 1 has more free slots), 7 under construction and 8 unknown last
  assert.deepStrictEqual(PLAN.rankDepots(null, [1, 4, 6], old), [4, 6, 1]);
  assert.deepStrictEqual(PLAN.rankDepots({ depots: [] }, [1, 4], old), [4, 1]);
  assert.ok(src.includes('rankDepots(snap && Date.now() - snap.at < WORLD.staleSec.depots * 1000'), 'only a fresh snapshot is used');
});

// ---------------------------------------------------------------- v0.36.0: observe mode
test('observe: stalls, idle buses, free points, timers and money, from the snapshot alone', () => {
  const now = 1e9, store = {};
  const b = (key, state, stall, outputs, construction) => ({ key, state, stall, construction: construction || null, recipe: { outputs: (outputs || []).map(good => ({ good })) } });
  PLAN.worldNote(store, 'buildings', { buildings: [
    b('farm 1', 'stalled', { reason: 'output_full', good: 'grain' }, ['grain']),
    b('concrete_plant 3', 'stalled', { reason: 'missing_inputs', good: 'sand' }),
    b('quarry 2', 'running', null, ['sand']),
    b('mill 5', 'building', null, [], { dueAt: now + 30 * 60000 })] }, now);
  PLAN.worldNote(store, 'routes', { routes: [{ number: 7, kind: 'passenger', mode: 'interval', every: 15, lapSec: 1572, vehicles: Array.from({ length: 12 }, (_, i) => i) }] }, now);
  PLAN.worldNote(store, 'skills', { hq: 1, depots: 0, production: 2 }, now);
  PLAN.worldNote(store, 'company', { cash: 120000 }, now);
  const r = PLAN.observe(store, now), lines = r.todo.map(t => t.what + ' -> ' + t.action);
  assert.deepStrictEqual(lines, [
    'farm 1 stands still: its grain stock is full -> no route collects it: add one',
    'concrete_plant 3 stands still: no sand -> add a supply route from quarry 2',
    'bus line 7: every 15 min with 12 buses on a 26 min lap -> set it to every 2 min',
    'unused skill points: 2 production, 0 depot, 1 HQ -> spend them',
    'mill 5 is ready in 30 min -> have its route, vehicle and recipe prepared',
    'EUR 100000 above the EUR 20000 floor -> put it into the best purchase']);
  assert.deepStrictEqual(r.missing, ['depots (not seen)', 'stops (not seen)']);
  assert.deepStrictEqual(PLAN.observe({}, now).todo, []);
});

test('observe runs on the captured answers and only reads (source guard)', () => {
  const store = {};
  for (const [kind, file] of [['company', 'company'], ['depots', 'depots'], ['routes', 'routes'], ['buildings', 'production-buildings']]) PLAN.worldNote(store, kind, PARSE.world(kind, api(file)), 1000);
  assert.ok(PLAN.observe(store, 2000).todo.length > 0);
  const body = src.slice(src.indexOf('const observe = '), src.indexOf('const PLAN = {'));
  assert.ok(!/fetch|click|goto|navigate|\.submit|location\./i.test(body));
});

// ---------------------------------------------------------------- v0.37.0: the Director closes the loop
test('direct: starts the fixer at once, retries, then names what it cannot fix; notices solved and finished', () => {
  const todo = [{ id: 'stall:farm 1', fix: 'routes' }, { id: 'line:7', fix: 'bus' }, { id: 'rig:70:100', fix: null }, { id: 'ready:mill 5', fix: false }];
  let r = PLAN.direct(todo, {}, 0);
  assert.deepStrictEqual([r.wake.sort(), r.stuck.map(t => t.id), r.solved], [['bus', 'routes'], ['rig:70:100'], []]);
  r = PLAN.direct(todo, r.memory, 60000);
  assert.deepStrictEqual([r.wake, r.stuck], [[], []], 'no hammering, and each problem is told once');
  r = PLAN.direct(todo, r.memory, PLAN.DIRECT.retryMs);
  assert.deepStrictEqual(r.wake.sort(), ['bus', 'routes']);
  r = PLAN.direct(todo, r.memory, 2 * PLAN.DIRECT.retryMs);
  assert.deepStrictEqual([r.wake, r.stuck.map(t => t.id)], [[], ['stall:farm 1', 'line:7']]);
  r = PLAN.direct([], r.memory, 3 * PLAN.DIRECT.retryMs);
  assert.deepStrictEqual([r.wake, r.solved.sort()], [['routes'], ['line:7', 'rig:70:100', 'stall:farm 1']]);
});

test('v0.37.0 source guards: early hook only reads, the Director only starts existing fixers', () => {
  const tick = src.slice(src.indexOf('function directorTick()'), src.indexOf('function setGoods(v)'));
  assert.ok(!/click|goto|fetch|\.submit/i.test(tick));
  assert.ok(src.includes('// @run-at       document-start') && src.includes("document.addEventListener('DOMContentLoaded'"));
});

test('isStop: an entry may carry cargo and distance after the kind', () => {
  const label = 'Farm near Seppenrade · pickup';
  assert.ok(PARSE.isStop('Farm near Seppenrade · pickup General cargo · 33.4 km as the crow flies', label));
  assert.ok(PARSE.isStop('Farm near Seppenrade · pickup', label));
  assert.ok(!PARSE.isStop('Farm near Seppenrade · drop-off', label) && !PARSE.isStop('Old Farm near Seppenrade · pickup', label));
});

// ---------------------------------------------------------------- v0.38.0: recipe switching and the 429 flood brake
test('recipeSwitch: the live sand and milk shortage', () => {
  const data = require('../fixtures/recipes-live.json'), haul = g => g !== 'milk';
  const r = PLAN.recipeSwitch(data, haul);
  assert.deepStrictEqual(r.switches, [{ key: 'quarry 4', to: 'aggregate', good: 'sand' }]);
  assert.deepStrictEqual(r.blocked, { milk: 'no truck type here hauls it' });
  assert.deepStrictEqual(PLAN.recipeSwitch(data, () => true).switches[1], { key: 'farm 1', to: 'milk', good: 'milk' });
  assert.deepStrictEqual(PLAN.recipeSwitch(undefined).switches, []);
  assert.ok(PLAN.recipeButton('aggregate').test('Make Aggregate mix instead') && PLAN.recipeButton('deep_gravel').test('Make Deep gravel instead') && !PLAN.recipeButton('gravel').test('Make Deep gravel instead'));
  const t = require('../fixtures/api-production-buildings.json');
  assert.ok(PARSE.world('buildings', t).types[0].recipes[0].outputs[0].units > 0);
});

test('gateWait: a flood of 429 answers waits for quiet, a few do not', () => {
  const now = 1e7, o = { burst: { min: 99, windowMs: 1, quietMs: 1, maxMs: 1 }, nav: { windowMs: 1, max: 99, maxMs: 1 }, flood: { min: 15, windowMs: 60000, quietMs: 15000, maxMs: 60000 } };
  const hits = n => Array.from({ length: n }, (_, i) => now - 1000 - i);
  assert.deepStrictEqual(PARSE.gateWait(hits(15), [], now, o), { ms: 14000, why: 'flood' });
  assert.strictEqual(PARSE.gateWait(hits(14), [], now, o).ms, 0);
  assert.strictEqual(PARSE.gateWait(hits(15), [], now + 20000, o).ms, 0);
});

// ---------------------------------------------------------------- v0.38.2: open only what needs it
test('reusePage: an unchanged building is not reopened, its stock is the live one', () => {
  const b = { key: 'cement_works 1', level: 1, state: 'running', skillPoints: 0, recipe: { id: 'cement' }, stock: [{ good: 'cement', amount: 77, capacity: 160 }] };
  const entry = { sig: PLAN.pageSig(b), at: 1000, info: { stock: [{ good: 'Cement', have: 5, room: 160, unit: 't' }] }, near: null };
  assert.strictEqual(PLAN.buildingKey('Cement works 1'), b.key);
  assert.strictEqual(PLAN.reusePage(entry, b, 2000).info.stock[0].have, 77);
  assert.strictEqual(PLAN.reusePage(entry, b, 2000, true), null, 'buyers needed but never read');
  for (const changed of [{ level: 2 }, { recipe: { id: 'sand' } }, { skillPoints: 1 }, { state: 'building' }]) assert.strictEqual(PLAN.reusePage(entry, { ...b, ...changed }, 2000), null);
  assert.strictEqual(PLAN.reusePage(entry, b, 1000 + PLAN.REUSE.pageMs), null);
  assert.strictEqual(PLAN.reusePage(undefined, b, 2000), null);
});

test('buildingSig: a state or stall change is a different signature', () => {
  const b = { level: 1, state: 'running', recipe: { id: 'sand' } };
  assert.notStrictEqual(PLAN.buildingSig(b), PLAN.buildingSig({ ...b, state: 'stalled', stall: { good: 'sand' } }));
});

test('skillTargets: only pages with points the plan can use', () => {
  const owned = [{ name: 'Depot 1', kind: 'depot' }, { name: 'Quarry 1', kind: 'quarry' }, { name: 'Quarry 2', kind: 'quarry' }, { name: 'Glass works 1', kind: 'production' }];
  const r = PLAN.skillTargets(owned, new Set(['quarry 2', 'glass_works 1']), { hq: 1, depots: 3, production: 3 }, { 'Depot 1': 3, HQ: 1 });
  assert.deepStrictEqual([r.list.map(o => o.name), r.hq], [['Quarry 2', 'Glass works 1'], false]);
});

// ---------------------------------------------------------------- v0.38.3: pacing and purchase ranking
test('paceWait: a minimum gap, and a back-off while the game refuses', () => {
  assert.strictEqual(PLAN.paceWait(1000, [], 1200), 500);
  assert.strictEqual(PLAN.paceWait(1000, [], 5000), 0);
  assert.strictEqual(PLAN.paceWait(0, [9000, 9500, 9900], 10000), PLAN.PACE.backoffMs - 100);
  assert.strictEqual(PLAN.paceWait(0, [9000, 9500], 10000), 0);
  assert.strictEqual(PLAN.paceWait(0, [1, 2, 3], 1e6), 0, 'old refusals are over');
});

test('rankBuys: net after the sale, hours lost to a timer, only what the cash covers', () => {
  const r = PLAN.rankBuys([
    { what: 'swap', gross: 21000, salvage: 7000, perHour: 400 },
    { what: 'later', gross: 15000, perHour: 400, waitHours: 24 },
    { what: 'box', gross: 7500, perHour: 200 },
    { what: 'poor', gross: 140000, perHour: 100 }], 40000, 20000);
  assert.deepStrictEqual(r.map(o => [o.what, o.net, o.now]), [['swap', 14000, true], ['box', 7500, false], ['later', 15000, false]]);
  assert.ok(r[0].paybackH === 35);
});

test('observe: a reserved truck on no route is reported', () => {
  const store = {};
  PLAN.worldNote(store, 'depots', { depots: [{ number: 1, mode: 'freight', vehicles: [{ num: 7, reserved: true, onJob: false }, { num: 8, reserved: true, onJob: false }] }] }, 1);
  PLAN.worldNote(store, 'routes', { routes: [{ number: 60, kind: 'freight', vehicles: [8], stops: [] }] }, 1);
  assert.deepStrictEqual(PLAN.observe(store, 2).todo.filter(t => t.id.startsWith('idle_reserved')).map(t => t.id), ['idle_reserved:7']);
});

// ---------------------------------------------------------------- v0.38.4: editor reuse and duplicate routes
test('reuseFleet: the editor is read again only after a change or 30 minutes', () => {
  const R = [{ number: 86, vehicles: 2, departures: [30] }], V = [{ num: 2, reserved: false }, { num: 1, reserved: false }];
  const cache = { key: PLAN.fleetKey(R, V), at: 0, rows: ['x'] };
  assert.deepStrictEqual(PLAN.reuseFleet(cache, PLAN.fleetKey(R, V.slice().reverse()), 1000), ['x']);
  assert.strictEqual(PLAN.reuseFleet(cache, PLAN.fleetKey(R, V), PLAN.FLEET_MS), null);
  assert.strictEqual(PLAN.reuseFleet(cache, PLAN.fleetKey(R, V.concat({ num: 3 })), 1), null);
  assert.strictEqual(PLAN.reuseFleet(cache, PLAN.fleetKey([{ ...R[0], vehicles: 1 }], V), 1), null);
});

test('extraRoutes: keeps the one that covers alone, deletes nothing when none does', () => {
  const same = [{ number: 78, conflicts: 6 }, { number: 86, conflicts: 0 }, { number: 87, conflicts: 0 }], cap = () => 15;
  assert.deepStrictEqual(PLAN.extraRoutes(same, 75, cap, () => true).map(r => r.number), [78, 87]);
  assert.deepStrictEqual(PLAN.extraRoutes(same, 75, cap, () => false), []);
  assert.deepStrictEqual(PLAN.extraRoutes(same.slice(0, 1), 75, cap, () => true), []);
});

// ---------------------------------------------------------------- v0.38.5: supply diagnosis
const sq = { key: 'quarry 2', recipe: { outputs: [{ good: 'sand' }] }, stock: [{ good: 'gravel', side: 'output', amount: 230 }] };
const sroute = takes => [{ number: 67, kind: 'freight', lapSec: 3600, stops: [{ label: 'quarry 2', actions: ['collect'], takes }, { label: 'concrete_plant 3', actions: ['supply'], gives: ['sand'] }] }];

test('supplyCheck: a mixed pickup next to a full heap is crowded out, its own stop is not', () => {
  const bad = PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], sroute(['gravel', 'sand']), 0, 1);
  assert.strictEqual(bad.state, 'crowded');
  assert.ok(/own stop first .gravel/.test(bad.action));
  assert.deepStrictEqual([PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], sroute(['sand']), 1000, 2000).state, PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], sroute(['sand']), 1000, 2000).fix], ['waiting', false]);
});

test('supplyCheck: overdue after 1.5 laps; no route, no pickup, no source', () => {
  assert.strictEqual(PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], sroute(['sand']), 1, 91 * 60000).state, 'overdue');
  assert.deepStrictEqual(PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], [], 0, 1).fix, 'routes');
  assert.strictEqual(PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], sroute(['gravel']), 0, 1).state, 'no_pickup');
  assert.strictEqual(PLAN.supplyCheck('dairy 1', 'milk', [sq], [], 0, 1).state, 'no_source');
});

test('stallSince: keeps the first time, drops a building that runs again', () => {
  const b = [{ key: 'a', state: 'stalled', stall: {} }, { key: 'b', state: 'running' }];
  assert.deepStrictEqual(PLAN.stallSince({ a: 5, b: 6 }, b, 9), { a: 5 });
  assert.deepStrictEqual(PLAN.stallSince({}, b, 9), { a: 9 });
});

// ---------------------------------------------------------------- v0.38.6: supply repair and slow chains
const mixed = [{ label: 'quarry 2', actions: ['collect'], takes: ['gravel', 'sand'] }, { label: 'concrete_plant 2', actions: ['supply'], gives: [] }, { label: 'concrete_plant 3', actions: ['supply'], gives: [] }];

test('repairPlan: before the mixed pickup; nothing to do once the good has its own', () => {
  assert.deepStrictEqual(PLAN.repairPlan(mixed, 'concrete_plant 3', 'sand'), { at: 0, source: 'quarry 2', good: 'sand' });
  const done = [{ label: 'quarry 2', actions: ['collect'], takes: ['sand'] }, mixed[2], ...mixed];
  assert.strictEqual(PLAN.repairPlan(done, 'concrete_plant 3', 'sand'), null);
  assert.strictEqual(PLAN.repairPlan(mixed, 'concrete_plant 1', 'sand'), null);
});

test('lapOk: at most 1.7x and 180 min', () => {
  assert.deepStrictEqual([PLAN.lapOk(48, 71), PLAN.lapOk(48, 90), PLAN.lapOk(150, 190)], [true, false, false]);
});

test('supplyCheck: a crowded pickup is repairable, the finding names the plan', () => {
  const r = PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], [{ number: 67, kind: 'freight', lapSec: 3600, stops: mixed }], 0, 1);
  assert.deepStrictEqual([r.state, r.fix, r.repair.route, r.repair.at], ['crowded', 'supply', 67, 0]);
});

test('repairSupply: stop order and the lap guard (nothing saved when the lap bloats)', async () => {
  const fs = require('fs'), vm = require('vm'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r\n/g, '\n');
  const from = src.indexOf('  async function repairSupply(job) {'), code = src.slice(from, src.indexOf('  async function repairSupplies()', from));
  const run = async after => {
    const calls = [], laps = [48, after], note = n => async (...a) => { calls.push([n, ...a.filter(x => typeof x !== 'function')].join(' ')); };
    const env = vm.createContext({ placeName: k => k, readRoutes: note('read'), openEditor: note('open'), closeEditor: note('close'), saveForm: note('save-form'), pickStop: note('add'), moveStop: note('move'),
      setActions: note('act'), onlyGood: note('only'), freshLap: async () => laps.shift(), stopRows: () => [{}, {}, {}], txt: () => 'quarry 2', need: (v, w) => { if (!v) throw new Error(w); return v; }, lapOk: PLAN.lapOk, save: () => {}, load: () => ({}), PARSE: {}, asAbort: f => f(), guarded: (b, k, t, p, c, run) => run(() => {}), opsLog: {}, world: {} });
    const out = await vm.runInContext(code + '; repairSupply', env)({ route: 67, key: 'concrete_plant 3', source: 'quarry 2', at: 0, good: 'sand' });
    return { calls, out };
  };
  const ok = await run(71), bad = await run(200);
  assert.deepStrictEqual(ok.calls, ['read', 'open 67', 'add quarry 2', 'add concrete_plant 3', 'move 3 0', 'move 4 1', 'act 0 Collect', 'only 0 sand', 'act 1 Supply', 'only 1 sand', 'save-form', 'close']);
  assert.ok(!bad.calls.includes('save-form') && bad.calls.includes('close') && /left alone/.test(bad.out));
});

// ---------------------------------------------------------------- v0.39.0: capital
const { allowedCapital } = require('../polarlogix-dispatch-advisor.user.js');
test('allowedCapital: the two upgrade buttons only, the price near the plan', () => {
  assert.ok(allowedCapital('Upgrade to level 4', 0));
  assert.ok(allowedCapital('Build for €24,000.00', 24000));
  for (const [t, c] of [['Build for €40,000.00', 24000], ['Build for €24,000.00', 0], ['Demolish', 1e6], ['Relocate', 1e6], ['Sell', 1e6], ['Finish now for 3 coins', 1e6], ['Build for 3 coins', 1e6]]) assert.ok(!allowedCapital(t, c), t);
});

const PARKS = { freight: ['van', 'box_truck'], passenger: ['solo_bus'] };
const d = (mode, number, slots, used, level, cost, more) => ({ mode, number, slots, used, parks: PARKS[mode], next: level ? { parks: PARKS[mode], level, costEur: cost, slots: more } : null, construction: null });
test('capitalPlan: free slots first, then the depot level', () => {
  const p = PLAN.capitalPlan({ cash: 200000, depots: [d('freight', 7, 9, 7, 4, 24000, 12), d('passenger', 3, 9, 9, 4, 24000, 12)], waiting: 1000, idle: 0 });
  assert.deepStrictEqual(p.actions.map(a => [a.kind, a.depot]), [['vehicle', 'Depot 7'], ['vehicle', 'Depot 7'], ['upgrade', 'Depot 7']]);
});
test('capitalPlan: the floor, the day cap, idle trucks and empty stops hold it back', () => {
  const depots = [d('freight', 7, 9, 7, 4, 24000, 12), d('passenger', 3, 9, 8, null)];
  assert.deepStrictEqual(PLAN.capitalPlan({ cash: 26000, depots, waiting: 1000, idle: 0 }).actions, []);
  assert.deepStrictEqual(PLAN.capitalPlan({ cash: 200000, depots, waiting: 0, idle: 9 }).actions, []);
  assert.deepStrictEqual(PLAN.capitalPlan({ cash: 200000, depots, waiting: 1000, idle: 0, spent: PLAN.CAPITAL.perDay }).actions, []);
});
test('capitalPlan: a slow upgrade is taken, one under construction is not', () => {
  const slow = PLAN.capitalPlan({ cash: 9e5, depots: [d('freight', 1, 9, 9, 3, 200000, 11)], idle: 0, dayLimit: 300000 });
  assert.strictEqual(slow.actions.length, 1);
  assert.deepStrictEqual(PLAN.capitalPlan({ cash: 9e5, depots: [{ ...d('freight', 1, 9, 9, 3, 1000, 11), construction: {} }], idle: 0 }), { actions: [], skipped: [] });
});

test('spareBuses: a bus on no line goes to its depot\'s least frequent line', () => {
  const depots = [{ mode: 'passenger', number: 3, vehicles: [{ num: 1 }, { num: 2 }] }, { mode: 'freight', number: 3, vehicles: [{ num: 9 }] }];
  const routes = [{ kind: 'passenger', number: 9, depot: 3, every: 11, vehicles: [1] }, { kind: 'passenger', number: 10, depot: 3, every: 17, vehicles: [] }];
  assert.deepStrictEqual(PLAN.spareBuses(depots, routes), [{ bus: 2, line: 10 }]);
});

test('placement: a building far from its partners should move, one in the middle should not', () => {
  const now = 1e12, mk = (key, pos) => ({ key, pos, placedAt: now - 3600000, recipe: null });
  const route = a => ({ stops: [{ label: 'x', pos: [7.0, 51.2] }, { label: 'b 1', pos: a }, { label: 'y', pos: [7.0, 51.22] }] });
  assert.ok(PLAN.placement(mk('b 1', [7.4, 51.2]), [route([7.4, 51.2])], [], now).move);
  assert.ok(!PLAN.placement(mk('b 1', [7.0, 51.21]), [route([7.0, 51.21])], [], now).move);
  assert.strictEqual(PLAN.placement({ ...mk('b 1', [7, 51]), placedAt: now - 49 * 3600000 }, [], [], now).movable, false);
});

test('memory: a saved due time counts only while ahead and plausible; actions are capped; Gate lines stay out of the journal', () => {
  assert.strictEqual(PLAN.restoreDue(2000, 1000), 2000);
  for (const v of [undefined, 500, 1000 + 2 * 864e5]) assert.strictEqual(PLAN.restoreDue(v, 1000), 0);
  assert.deepStrictEqual(PLAN.addAction([1, 2], 3, 2), [2, 3]);
});

test('routeListComplete: the list on screen must equal one loaded after the last route change', () => {
  const snap = { at: 100, data: { routes: [{ number: 2, kind: 'freight' }, { number: 1, kind: 'freight' }, { number: 9, kind: 'passenger' }] } };
  assert.ok(PLAN.routeListComplete(snap, [{ t: 90, text: 'Save route' }, { t: 200, text: 'Contracts' }], [1, 2]));
  assert.ok(!PLAN.routeListComplete(snap, [{ t: 150, text: 'Delete route' }], [1, 2]), 'loaded before the change');
  assert.ok(!PLAN.routeListComplete(snap, [], [1]), 'list shows only part');
  assert.ok(!PLAN.routeListComplete(null, [], []));
});
test('the Director timers have their own storage name', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  assert.ok(src.includes("save('dirDue'") && !/save\('due', \{/.test(src));
});

test('claimed: only the building being moved, only while the move is fresh', () => {
  const m = { key: 'concrete_plant 4', since: 1000 };
  assert.ok(PLAN.claimed('Concrete plant 4', m, 2000));
  assert.ok(!PLAN.claimed('Concrete plant 3', m, 2000) && !PLAN.claimed('Concrete plant 4', m, 1000 + 41 * 60000) && !PLAN.claimed('Farm 5', null, 0));
});

test('fleetStats and earningsReport on the captured vehicle table', () => {
  const v = require('../polarlogix-dispatch-advisor.user.js').PARSE.fleetStats(require('fs').readFileSync(require('path').join(__dirname, '..', 'fixtures', 'fleet-stats.txt'), 'utf8'));
  assert.deepStrictEqual(v.map(x => [x.num, x.profit, x.reserved, x.used]), [[50, 69962.19, true, 88], [126, 107.16, false, 32.6], [114, 0, false, 0]]);
  assert.strictEqual(v[0].emptyKm, 1853.5);
  const r = PLAN.earningsReport(v);
  assert.strictEqual(r.models[0].model, 'Grubner Schwerzug');
  assert.deepStrictEqual(r.weakest.map(x => x.num), [114, 126, 50]);
});

test('v0.44.0 request budget: jobs never wait, planning waits above its ceiling and after a refusal', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  const now = 1e6, reqs = Array.from({ length: 265 }, (_, i) => now - 50000 + i * 100);
  assert.strictEqual(PLAN.budgetWait(reqs, [now - 1000], now, 'job'), 0);
  assert.strictEqual(PLAN.budgetWait(reqs, [], now, 'run'), 0);
  assert.strictEqual(PLAN.budgetWait(reqs, [], now, 'plan'), reqs[25] + 60000 - now);
  assert.strictEqual(PLAN.budgetWait(reqs, [], now, 'step'), reqs[15] + 60000 - now, 'own page changes wait too');
  assert.strictEqual(PLAN.budgetWait([], [now - 5000], now, 'read'), 15000, 'no reading on right after a refusal');
  assert.strictEqual(PLAN.budgetWait(reqs.slice(0, 239), [], now, 'plan'), 0);
  assert.strictEqual(PLAN.budgetWait([], [now - 5000], now, 'plan'), 15000);
  assert.strictEqual(PLAN.budgetWait([], [now - 5000], now, 'run'), 0);
});

test('v0.44.0 a route list behind the sent list is not believed', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  const snap = { at: 1, data: { routes: [{ number: 1 }, { number: 2 }, { number: 3, kind: 'passenger' }] } };
  assert.deepStrictEqual(PLAN.missingRoutes(snap, {}, [1]), [2]);
  assert.deepStrictEqual(PLAN.missingRoutes(snap, { 2: 1 }, [1]), []);
  assert.deepStrictEqual(PLAN.missingRoutes(null, {}, []), []);
});
test('supplyCheck: a route changed a moment ago is not overdue, however long the stall', () => {
  const now = 200 * 60000, r = sroute(['sand']);
  assert.strictEqual(PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], r, 1, now, { [r[0].number]: now - 60000 }).state, 'waiting');
  assert.strictEqual(PLAN.supplyCheck('concrete_plant 3', 'sand', [sq], r, 1, now, { [r[0].number]: 1 }).state, 'overdue');
});
// transportNeed: one calculation for the stall advice, the planner's top-up, the full-output cause and the upgrade cap
const forest = { key: 'forestry 1', recipe: { cycleSec: 600, outputs: [{ good: 'logs', units: 12 }], inputs: [] } };   // 72 logs an hour
const stops = (...labels) => labels.map((l, i) => ({ label: l, actions: [i === 0 ? 'collect' : 'supply'], takes: [] }));
const lorry = (num, trailerCap) => ({ num, model: 'grubner_schwerzug', tractor: true, trailer: { cap: trailerCap } });
const mk = (routes, vehicles, b = forest) => PLAN.routeFlows(routes.map(r => ({ kind: 'freight', goods: ['logs'], paused: false, ...r })), [b, { key: 'sawmill 1', recipe: { cycleSec: 600, inputs: [{ good: 'logs', units: 10 }], outputs: [{ good: 'timber', units: 8 }] } }], vehicles);
test('transportNeed: one route that is too slow wants more trucks, one that is fast enough does not', () => {
  const slow = PLAN.transportNeed(forest, mk([{ number: 65, lapSec: 3780, vehicles: [1], stops: stops('forestry 1', 'sawmill 1') }], [lorry(1, 35)]));
  assert.deepStrictEqual([slow.short, slow.haul, slow.made, slow.extra], [true, 33, 72, 2]);
  const fast = PLAN.transportNeed(forest, mk([{ number: 65, lapSec: 1800, vehicles: [1, 2], stops: stops('forestry 1', 'sawmill 1') }], [lorry(1, 35), lorry(2, 35)]));
  assert.strictEqual(fast.short, false);
});
test('transportNeed: Forestry 1 - two collecting routes together carry it, the first alone did not', () => {
  const flows = mk([{ number: 65, lapSec: 3783, vehicles: [50], stops: stops('forestry 1', 'sawmill 1') }, { number: 121, lapSec: 1218, vehicles: [126], stops: stops('forestry 1', 'sawmill 1') }], [lorry(50, 35), lorry(126, 27)]);
  const both = PLAN.transportNeed(forest, flows), first = PLAN.transportNeed(forest, flows.slice(0, 1));
  assert.deepStrictEqual([both.routes, both.short, both.rigs], [[65, 121], false, 2]);
  assert.strictEqual(first.short, true);
  assert.ok(both.haul > 72 && both.haul === 33 + 80);
});
test('transportNeed: a truck listed on two routes counts once; a route that only passes through does not count', () => {
  const flows = mk([{ number: 65, lapSec: 3600, vehicles: [1], stops: stops('forestry 1', 'sawmill 1') }, { number: 66, lapSec: 1800, vehicles: [1], stops: stops('forestry 1', 'sawmill 1') }, { number: 67, lapSec: 600, vehicles: [2], stops: [{ label: 'quarry 1', actions: ['collect'], takes: [] }, { label: 'forestry 1', actions: ['supply'], takes: [] }] }], [lorry(1, 35), lorry(2, 35)]);
  const t = PLAN.transportNeed(forest, flows);
  assert.deepStrictEqual([t.routes, t.rigs, t.haul], [[65, 66], 1, 70]);
});
test('transportNeed: capacity follows the trucks (incompatible rig, different loads) and the goods the route carries', () => {
  const box = { num: 3, model: 'stoltra_cityliner' };
  const wrong = PLAN.transportNeed(forest, mk([{ number: 70, lapSec: 1800, vehicles: [3], stops: stops('forestry 1', 'sawmill 1') }], [box]));
  assert.deepStrictEqual([wrong.known, wrong.haul], [false, 0]);
  const other = PLAN.transportNeed(forest, mk([{ number: 71, lapSec: 1800, goods: ['timber'], vehicles: [1], stops: stops('forestry 1', 'sawmill 1') }], [lorry(1, 35)]));
  assert.deepStrictEqual([other.routes, other.known], [[], false]);
  const two = { key: 'dairy 1', recipe: { cycleSec: 3600, inputs: [], outputs: [{ good: 'logs', units: 20 }, { good: 'timber', units: 20 }] } };
  const both = PLAN.transportNeed(two, mk([{ number: 72, lapSec: 3600, vehicles: [1], stops: stops('dairy 1', 'sawmill 1') }], [lorry(1, 35)], two));
  assert.strictEqual(both.made, 20);
});
test('transportNeed: a route changed a moment ago is settling', () => {
  const flows = mk([{ number: 65, lapSec: 3600, vehicles: [1], stops: stops('forestry 1', 'sawmill 1') }], [lorry(1, 35)]);
  assert.strictEqual(PLAN.transportNeed(forest, flows, { 65: 1000 }, 2000).settling, true);
  assert.strictEqual(PLAN.transportNeed(forest, flows, { 65: 1000 }, 1000 + 1.5 * 3600000 + 1).settling, false);
});
// memoDeps / memoValid: a remembered planning decision is reused only while what it rests on is unchanged
const mill = { key: 'mill 5', level: 1, state: 'running', skillPoints: 0, recipe: { id: 'flour', inputs: [{ good: 'grain' }], outputs: [{ good: 'flour' }] } };
const farm = { key: 'farm 5', level: 1, state: 'running', skillPoints: 0, recipe: { id: 'grain', inputs: [], outputs: [{ good: 'grain' }] } };
const dep = [{ free: 0, trailerRoom: 1, idleTrailers: [], vehicles: [{ num: 7, model: 'stoltra_cityliner' }] }];
const base = (o = {}) => PLAN.memoDeps({ buildings: [farm, mill], rates: { 'mill 5': { perHour: 24 } }, route: { number: 137, vehicles: [19], paused: false, lapSec: 1285 }, need: { known: true, haul: 28, made: 40 }, depots: dep, routes: [], kind: 'box', shape: 'sell', prices: { 'best:flour': 24.3, 'best:grain': 5.63, 'paid:Grain': 5.63 }, ...o });
const seenAt = (d, over = {}) => ({ ...d, at: 0, served: true, ...over });
test('memo: an unchanged building reuses its decision, the clock and old formats do not', () => {
  assert.ok(PLAN.memoValid(seenAt(base()), base(), 1000));
  assert.ok(!PLAN.memoValid(seenAt(base()), base(), PLAN.REUSE.routeMs), 'expiry stays the fallback');
  assert.ok(!PLAN.memoValid({ sig: 'a', at: 0, served: true }, base(), 1), 'a memo of the old format (restored after a reload) is not current');
  assert.ok(!PLAN.memoValid(undefined, base(), 1));
});
test('memo: a changed production rate, level, skill point, route lap or truck capacity invalidates it', () => {
  for (const cur of [base({ rates: { 'mill 5': { perHour: 33.33 } } }), base({ buildings: [farm, { ...mill, level: 2 }] }), base({ buildings: [farm, { ...mill, skillPoints: 1 }] }), base({ route: { number: 137, vehicles: [19], paused: false, lapSec: 1900 } }),
    base({ need: { known: true, haul: 54, made: 40 } }), base({ route: { number: 137, vehicles: [19, 20], paused: false, lapSec: 1285 } }), base({ shape: 'feed' })])
    assert.ok(!PLAN.memoValid(seenAt(base()), cur, 1000));
});
test('memo: price changes invalidate beyond the tolerance, measured from the value the decision used', () => {
  const at = (k, f) => base({ prices: { 'best:flour': 24.3, 'best:grain': 5.63, 'paid:Grain': 5.63, [k]: ({ 'best:flour': 24.3, 'best:grain': 5.63, 'paid:Grain': 5.63 })[k] * f } });
  assert.ok(PLAN.memoValid(seenAt(base()), at('best:flour', 1.019), 1000), 'inside the tolerance: no needless replanning');
  assert.ok(!PLAN.memoValid(seenAt(base()), at('best:flour', 1.021), 1000), 'output price');
  assert.ok(!PLAN.memoValid(seenAt(base()), at('best:grain', 0.97), 1000), 'input price');
  assert.ok(!PLAN.memoValid(seenAt(base()), at('paid:Grain', 1.05), 1000), 'what the present buyer pays');
  // small steps add up: three 1 % steps from the decision's own price are 3 %
  assert.ok(!PLAN.memoValid(seenAt(base()), at('best:flour', 1.01 ** 3), 1000));
  assert.ok(!PLAN.memoValid(seenAt(base()), base({ prices: { 'best:flour': 24.3 } }), 1000), 'a price that is no longer known');
});
test('memo: idle rigs, trailer room and an unrelated building', () => {
  const idle = [{ ...dep[0], vehicles: [] }];
  assert.ok(!PLAN.memoValid(seenAt(base()), base({ depots: idle }), 1000), 'the idle truck is gone');
  assert.ok(!PLAN.memoValid(seenAt(base()), base({ depots: [{ ...dep[0], trailerRoom: 0 }] }), 1000));
  const other = { key: 'quarry 2', level: 3, state: 'stalled', skillPoints: 4, recipe: { id: 'gravel', inputs: [], outputs: [{ good: 'gravel' }] } };
  const unrelated = base({ prices: { 'best:flour': 24.3, 'best:grain': 5.63, 'paid:Grain': 5.63 } });
  assert.ok(PLAN.memoValid(seenAt(base()), unrelated, 1000), 'a change at another building is not in this decision\'s key');
  assert.notStrictEqual(PLAN.memoDeps({ buildings: [other], rates: {}, route: null, need: null, depots: dep, routes: [], kind: 'tipper', shape: 'sell', prices: {} }).k, base().k);
});
test('idleHaulers: only unbound, free trucks of the rig kind', () => {
  const d = [{ vehicles: [{ num: 1, model: 'stoltra_cityliner' }, { num: 2, model: 'stoltra_cityliner', onJob: true }, { num: 3, model: 'stoltra_cityliner' }, { num: 4, model: 'stoltra_kiesel' }] }];
  assert.strictEqual(PLAN.idleHaulers(d, [{ vehicles: [3] }], 'box'), 1);
});
test('first-truck purchases and the live capacity agree on what a rig carries', () => {
  // a building with no collecting route has nothing to count in transportNeed; the rig to buy is sized from the table, which must equal what the fleet snapshot gives for the same rig
  assert.strictEqual(PLAN.RIGS.box.size, PLAN.sizeOf({ model: 'stoltra_cityliner' }));
  assert.strictEqual(PLAN.RIGS.heavy.size, PLAN.sizeOf({ model: 'grubner_schwerzug' }));
  assert.strictEqual(PLAN.RIGS.tipper.size, PLAN.sizeOf({ model: 'norrig_zugpferd' }));
  assert.deepStrictEqual(PLAN.transportNeed({ key: 'x 1', recipe: { cycleSec: 600, outputs: [{ good: 'logs', units: 12 }] } }, []), { routes: [], made: 0, haul: 0, rigs: 0, known: false, short: false, extra: 0, settling: false });
});
test('memo: a factory that newly needs this producer, or a buyer another route now uses, invalidates the decision', () => {
  // Farm 5 sold raw and its memo said so; once Mill 5 is to be supplied, the planned supply differs and the old look must not be replayed
  assert.ok(PLAN.memoValid(seenAt(base({ supply: [] })), base({ supply: [] }), 1000));
  assert.ok(!PLAN.memoValid(seenAt(base({ supply: [] })), base({ supply: ['mill 5'] }), 1000));
  assert.ok(!PLAN.memoValid(seenAt(base({ taken: [] })), base({ taken: [{ name: 'Rewe, Erkrath' }] }), 1000));
  assert.ok(PLAN.memoValid(seenAt(base({ taken: ['b', 'a'] })), base({ taken: ['a', 'b'] }), 1000), 'the order of the taken buyers does not matter');
});
test('memoBuildings: the buyer at the end of a route is no building and must not stop the memo (live Dec 20: 0 of 30 memos were saved)', () => {
  const by = { 'Farm 5': { key: 'farm 5' }, 'Mill 5': { key: 'mill 5' } };
  assert.deepStrictEqual(PLAN.memoBuildings(['Farm 5', 'Mill 5', 'Hardenberghafen, Dortmund'], n => by[n] || null).map(b => b.key), ['farm 5', 'mill 5']);
  assert.strictEqual(PLAN.memoBuildings(['Unknown 1', 'Mill 5'], n => by[n] || null), null);
});

test('memoInputs: a route that ends at a buyer gets a key (the live code once threw "live is not defined" here and lost the whole full pass)', () => {
  const farmB = { key: 'farm 5', level: 1, state: 'running', skillPoints: 0, recipe: { id: 'grain', cycleSec: 1800, inputs: [], outputs: [{ good: 'grain', units: 20 }] } };
  const millB = { key: 'mill 5', level: 1, state: 'stalled', skillPoints: 0, recipe: { id: 'flour', cycleSec: 1200, inputs: [{ good: 'grain', units: 10 }], outputs: [{ good: 'flour', units: 8 }] } };
  const veh = { num: 19, model: 'stoltra_kiesel', onJob: false };
  const routes = [{ number: 137, kind: 'freight', goods: ['grain'], lapSec: 1285, vehicles: [19], paused: false, stops: [{ label: 'farm 5', actions: ['collect'] }, { label: 'mill 5', actions: ['supply'] }, { label: 'Dortmund', actions: ['sell'] }] }];
  const by = { 'Farm 5': farmB, 'Mill 5': millB };
  const ctx = { b: { name: 'Farm 5' }, own: { r: { number: 137, vehicles: 1, paused: false }, stops: [{ name: 'Farm 5' }, { name: 'Mill 5' }, { name: 'Hardenberghafen, Dortmund' }] }, supply: ['Mill 5'], shape: 'sell', kind: 'tipper', best: { Grain: 5.63, flour: 24.3 }, taken: [], live: n => by[n] || null, depots: [{ free: 0, vehicles: [veh] }], routes, buildings: [farmB, millB], rates: {}, seen: { '137|Hardenberghafen, Dortmund': { prices: { Grain: 5.63 } } } };
  const d = PLAN.memoInputs(ctx);
  assert.strictEqual(d.v, PLAN.MEMO.v);
  assert.deepStrictEqual(Object.keys(d.p).sort(), ['best:flour', 'best:grain', 'paid:Grain'].sort());
  assert.ok(PLAN.memoValid({ ...d, at: 0, served: true }, PLAN.memoInputs(ctx), 1000));
  assert.strictEqual(PLAN.memoInputs({ ...ctx, depots: null }), null, 'a missing snapshot is no memo');
  assert.strictEqual(PLAN.memoInputs({ ...ctx, live: () => null }), null);
  const unserved = PLAN.memoInputs({ ...ctx, own: null, supply: [], shape: 'sell' });
  assert.ok(unserved && unserved.k !== d.k);
});
test('memo: survives a reload (JSON round trip through localStorage) and expires on the fallback clock, shorter when nothing was served', () => {
  const stored = JSON.parse(JSON.stringify(seenAt(base(), { at: 5000, taken: ['Dortmund'], reserve: [[19, { id: 'x', depot: 3 }]] })));
  assert.ok(PLAN.memoValid(stored, base(), 5000 + 1000), 'a restored memo is current when nothing changed');
  assert.ok(!PLAN.memoValid(stored, base(), 5000 + PLAN.REUSE.routeMs), 'served: expires after routeMs');
  assert.ok(PLAN.memoValid(stored, base(), 5000 + PLAN.REUSE.routeMs - 1));
  const idle = JSON.parse(JSON.stringify(seenAt(base(), { at: 5000, served: false })));
  assert.ok(PLAN.memoValid(idle, base(), 5000 + PLAN.REUSE.retryMs - 1));
  assert.ok(!PLAN.memoValid(idle, base(), 5000 + PLAN.REUSE.retryMs), 'not served: looked at again after retryMs (shorter)');
  assert.ok(PLAN.REUSE.retryMs < PLAN.REUSE.routeMs);
});
test('step order: queued focused planning runs before the bus check (a bus check of 1.1 min held a stalled building, Dec 20 21:47)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const queued = src.indexOf('if (runGoods && queue.length && Date.now() < goodsAt'), bus = src.indexOf('if (runBus && Date.now() >= busAt && onContracts() && spare() && busFirst('), full = src.indexOf('if (runGoods && Date.now() >= goodsAt && onContracts() && spare())');
  assert.ok(queued > 0 && bus > 0 && full > 0 && queued < bus && bus < full);
});

test('memoWhy names the reason a decision is looked at again; memoLine summarises a pass', () => {
  const d = base(), s = seenAt(d);
  assert.strictEqual(PLAN.memoWhy(s, base(), 1000), null);
  assert.strictEqual(PLAN.memoWhy(undefined, d, 1), 'none');
  assert.strictEqual(PLAN.memoWhy({ sig: 'x', at: 0 }, d, 1), 'format');
  assert.strictEqual(PLAN.memoWhy(s, d, PLAN.REUSE.routeMs), 'expired');
  assert.strictEqual(PLAN.memoWhy(s, { ...d, p: { 'best:flour': 99 } }, 1), 'price');
  assert.strictEqual(PLAN.memoWhy(s, PLAN.memoDeps({ buildings: [farm, mill], rates: { 'mill 5': { perHour: 30 } }, route: { number: 137, vehicles: [19], paused: false, lapSec: 1285 }, need: { known: true, haul: 28, made: 40 }, depots: dep, routes: [] }), 1), 'rate');
  assert.strictEqual(PLAN.memoWhy(s, PLAN.memoDeps({ buildings: [farm, { ...mill, level: 2 }], rates: { 'mill 5': { perHour: 24 } }, route: { number: 137, vehicles: [19], paused: false, lapSec: 1285 }, need: { known: true, haul: 28, made: 40 }, depots: dep, routes: [] }), 1), 'building');
  assert.strictEqual(PLAN.memoLine({ reused: 12, saved: 3, why: { price: 2, 'idle rigs': 1 } }), 'Routes: memo - 12 reused, 3 written, looked at again: 2 price, 1 idle rigs');
  assert.match(PLAN.memoLine({ reused: 0, saved: 0, why: {} }), /looked at again: none/);
});
test('the exempt addresses are on this PC', () => { for (const k of ['HISTORY', 'LEASE']) assert.match(src, new RegExp('const ' + k + " = \\{ url: 'http://127\\.0\\.0\\.1:8765/")); });

test('only what the game limits is counted: no tiles, program files or the history server', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  for (const u of ['/api/depots', 'https://polarlogix.de/api/lessons', '/en/play/fleet?_rsc=1']) assert.ok(PLAN.countsForLimit(u), u);
  for (const u of ['/tiles/basemap.pmtiles', 'https://polarlogix.de/_next/static/a.js', 'http://127.0.0.1:8765/history', 'https://example.org/polarlogix.de/']) assert.ok(!PLAN.countsForLimit(u), u);
});

test('a bus check that made way for the engine goes on with the next line and starts over at the end', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js'), l = [7, 8, 11].map(number => ({ number })), n = d => PLAN.linesLeft(l, d).map(x => x.number);
  assert.deepStrictEqual([n(0), n(7), n(8), n(11)], [[7, 8, 11], [8, 11], [11], [7, 8, 11]]);
});

test('the answer to a saved route takes the place of the old one in the list; other answers change nothing', () => {
  const { PARSE, PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  const j = { id: 'x', number: 64, name: 'Goods Mill 4', kind: 'freight', mode: 'loop', depotNumber: 1, lapSeconds: 1452, vehicles: [{ id: 'v', number: 8 }], stops: [{ seq: 1, productionType: 'mill', productionNumber: 4, position: [6.9, 51.2], actions: [{ kind: 'collect', goodsServed: [{ id: 'flour' }] }] }, { seq: 2, site: { name: 'Netto', siteType: { id: 'retail' }, nearestPlace: 'Erkrath' }, position: [6.8, 51.2], actions: [{ kind: 'sell', goodsServed: [{ id: 'flour' }] }] }] };
  const x = PARSE.routeSaved(j); assert.strictEqual(x.stops[1].site, 'Netto'); assert.deepStrictEqual(x.vehicles, [8]);
  const w = { at: 5, loads: [5], data: { routes: [{ number: 63 }, { number: 64, stops: [] }] } }, n = PLAN.routeInto(w, x, 9); assert.deepStrictEqual([n.at, n.data.routes.map(r => r.number), n.data.routes[1].stops.length, w.data.routes[1].stops.length], [9, [63, 64], 2, 0]);
  assert.deepStrictEqual(PLAN.routeInto(w, { number: 70 }, 9).data.routes.map(r => r.number), [63, 64, 70]);
  for (const no of [null, {}, { ok: true }, { number: 3 }, { error: 'x', stops: [] }]) assert.strictEqual(PARSE.routeSaved(no), null);
});
