// Complete operating configurations (tools/company-planner.js): flows, trucks, buyers, packages. All figures are made up and small enough to check by hand
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const C = require('../tools/company-planner.js');
const DAY = 864e5, NOW = 1.8e12, near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d * Math.max(1, Math.abs(b)), a + ' is not about ' + b);
const R = (id, inputs, outputs, sec = 3600, cost = 0, unlockedBy = null) => ({ id, inputs: inputs.map(([good, units]) => ({ good, units })), outputs: outputs.map(([good, units]) => ({ good, units })), cycleSec: sec, costEur: cost, unlockedBy });
const TYPES = [
  { type: 'pit', max: 5, upkeepEur: 0, recipes: [R('sand', [], [['sand', 20]]), R('gravel', [], [['gravel', 20]]), R('gold', [], [['ore', 20]], 3600, 0, 'gold_skill')] },
  { type: 'plant', max: 2, upkeepEur: 0, recipes: [R('concrete', [['sand', 10]], [['concrete', 10]])] },
  // a type the code has never heard of
  { type: 'moon_smelter', max: 3, upkeepEur: 0, recipes: [R('ingots', [['ore', 10]], [['ingots', 10]])] },
];
const CARGO = { sand: 'bulk', gravel: 'bulk', concrete: 'bulk', ore: 'bulk', ingots: 'bulk', milk: 'liquid' };
const at = (x, y = 0) => [7 + x / 69.5, 51 + y / 111];
function bld(key, recipe, x, o = {}) { const type = key.split(' ')[0], r = TYPES.find(t => t.type === type).recipes.find(q => q.id === recipe), b = { key, type, level: 1, pos: at(x), recipe: r, skillPoints: 0, upkeepEur: 0, stock: [], stall: null, next: null, construction: null, ...o }; b.terms = o.terms || C.termsOf({}, r, 1); return b; }
const stop = (b, load, unload = []) => ({ pos: b.pos, label: b.key, site: null, siteType: null, actions: [load.length && 'collect', unload.length && 'supply'].filter(Boolean), takes: load, gives: unload });
const sell = (x, name = 'Town') => ({ pos: at(x), label: name, site: name + ' yard', siteType: 'construction', actions: ['sell'], takes: [], gives: [] });
const route = (number, goods, vehicles, stops, lapSec = 3600) => ({ number, kind: 'freight', mode: 'loop', paused: false, goods, vehicles, stops, lapSec });
const tipper = (num, cap = 27) => ({ num, model: 'norrig_zugpferd', class: 'semi', tractor: true, reserved: false, boughtAt: NOW - 30 * DAY, trailer: { body: 'tipper', cap } });
const LAPS = { handling: 1, secPerKm: 60 };
function world(buildings, routes, vehicles, o = {}) {
  return { now: NOW, world: { types: TYPES, cargo: CARGO, buildings, routes, vehicles, depots: o.depots || [{ number: 1, mode: 'freight', free: 0, trailerRoom: 0, parks: ['semi'], vehicles: [] }] }, facts: { vehicles: o.models || [], build: o.build || {} }, prices: { Sand: 10, Gravel: 10, Concrete: 40, Ore: 1, Ingots: 100, ...o.prices }, buyers: o.buyers || {}, laps: LAPS,
    earnings: { at: NOW, vehicles: (o.earns || []).map(([num, day]) => ({ num, profit: day * 7 })) }, money: { cash: o.cash === undefined ? 1e6 : o.cash, loan: 0, rate: 0.01 }, ages: o.ages };
}
const key = s => require('../polarlogix-dispatch-advisor.user.js').PLAN.sellKey(s), look = src => { const ctx = C.contextOf(src), b = C.baseline(src); return { ctx, b, sim: b.sim = C.simulate(b, ctx) }; };
const pit = (n = 1, x = 0, r = 'sand', o) => bld('pit ' + n, r, x, o), plant = (n = 1, x = 5, o) => bld('plant ' + n, 'concrete', x, o);
const best = r => r.packages[0], has = (p, re) => p.steps.some(s => re.test(s));

test('company flows: production, transport and buyer each set the limit', () => {
  const p = pit(), src = (cap, buyers) => world([p], [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)])], [tipper(1, cap)], { buyers });
  near(look(src(27)).sim.sales[0].perHour, 20); near(look(src(12)).sim.sales[0].perHour, 12);
  near(look(src(27, { [key(sell(5))]: { at: NOW, goods: { sand: { perHour: 7 } } } })).sim.sales[0].perHour, 7);
  near(look(src(12)).sim.runs['pit 1'].run, 0.6);
});
test('company flows: goods that pass a factory without being unloaded do not feed it', () => {
  const p = pit(), q = plant(), good = look(world([p, q], [route(1, ['sand'], [1], [stop(p, ['sand']), stop(q, [], ['sand']), sell(9)]), route(2, ['concrete'], [2], [stop(q, ['concrete']), sell(9)])], [tipper(1), tipper(2)])).sim, bad = look(world([p, q], [route(1, ['sand', 'gravel'], [1], [stop(p, ['sand']), stop(q, [], ['gravel']), sell(9)]), route(2, ['concrete'], [2], [stop(q, ['concrete']), sell(9)])], [tipper(1), tipper(2)])).sim;
  near(good.runs['plant 1'].run, 1); near(good.sales.find(s => s.good === 'sand').perHour, 10); assert.equal(bad.runs['plant 1'].run, 0); assert.ok(bad.routes[1].dead[1]);
});
test('shared input and shared buyer are given out once, whatever the order', () => {
  const p = pit(), a = plant(1, 5), b = plant(2, -5), buyers = { [key(sell(9))]: { at: NOW, goods: { concrete: { perHour: 12 } } } }, big = { terms: C.termsOf({}, TYPES[1].recipes[0], 1.5) }, A = plant(1, 5, big), B = plant(2, -5, big);
  const make = (x, y, by) => world([p, x, y], [route(1, ['sand'], [1], [stop(p, ['sand']), stop(x, [], ['sand'])]), route(2, ['sand'], [2], [stop(p, ['sand']), stop(y, [], ['sand'])]), route(3, ['concrete'], [3], [stop(x, ['concrete']), sell(9)]), route(4, ['concrete'], [4], [stop(y, ['concrete']), sell(9)])], [1, 2, 3, 4].map(n => tipper(n)), { buyers: by });
  const s = look(make(A, B)).sim; near(s.runs['plant 1'].run + s.runs['plant 2'].run, 20 / 15); near(s.runs['plant 1'].run, s.runs['plant 2'].run);
  near(look(make(a, b, buyers)).sim.sales.reduce((n, x) => n + x.perHour, 0), 12);
});
test('a truck that cannot carry the goods brings nothing, and no other depot or trailer is assumed', () => {
  const p = pit(), box = { ...tipper(1), trailer: { body: 'box', cap: 33 } }, model = { model: 'norrig_zugpferd', name: 'Tipper rig', kind: 'tipper', class: 'semi', size: 27, price: 1000, perKm: 0, upkeepEur: 0, trailer: { body: 'tipper', cap: 27 } };
  const src = parks => world([p], [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)])], [box], { models: [model], depots: [{ number: 1, mode: 'freight', free: 1, trailerRoom: parks.room, parks: parks.cls, vehicles: [] }] });
  const s = look(src({ cls: ['semi'], room: 1 })); assert.deepEqual(s.sim.routes[1].bad, [1]); assert.equal(s.sim.sales.length, 0);
  assert.ok(C.changes(s.b, s.sim, s.ctx, null).some(c => /add new Tipper rig in depot 1/.test(c.steps[0].what)));
  for (const no of [{ cls: ['box_truck'], room: 1 }, { cls: ['semi'], room: 0 }]) { const x = look(src(no)); assert.ok(!C.changes(x.b, x.sim, x.ctx, null).some(c => /new Tipper rig/.test(c.steps[0].what)), JSON.stringify(no)); }
});
test('another recipe is found when it earns more for the company, not only for the building', () => {
  const p = pit(1, 0, 'gravel'), q = plant(), src = world([p, q], [route(1, ['gravel'], [1], [stop(p, ['gravel']), stop(q, [], ['gravel', 'sand']), sell(9)]), route(2, ['concrete'], [2], [stop(q, ['concrete']), sell(9)])], [tipper(1), tipper(2)]);
  const r = C.planCompany(src); assert.equal(best(r).state === 'worse', false); assert.ok(has(best(r), /Pit 1: make sand instead of gravel/), JSON.stringify(best(r).steps)); near(best(r).gainDay, 24 * (10 * 40 + 10 * 10 - 20 * 10), 0.05);
});
test('a skill that unlocks a recipe counts with its points; without points it is no candidate', () => {
  const node = { id: 'gold_skill', x: 0, y: 0, cost: 2, rank: 0, max: 1, effect: { type: 'recipe_unlock', bp: 1 }, drawback: null, links: [], requires: [], entry: true, branch: null, reason: null }, tree = { graph: true, free: 3, nodes: [node], mods: {}, forks: [] };
  const src = pts => { const p = pit(1, 0, 'sand', { skillPoints: pts, tree }), s = bld('moon_smelter 1', 'ingots', 5); return world([p, s], [route(1, ['sand'], [1], [stop(p, ['sand']), stop(s, [], ['ore']), sell(9)]), route(2, ['ingots'], [2], [stop(s, ['ingots']), sell(9)])], [tipper(1), tipper(2)]); };
  const r = C.planCompany(src(3)); assert.ok(has(best(r), /make gold instead of sand \(learn gold_skill, 2 free points\)/)); assert.ok(best(r).better.some(x => /Moon smelter 1 runs 0 % -> 100 %/.test(x)), 'a type without any code of its own');
  assert.ok(!C.planCompany(src(1)).alone.some(x => /gold/.test(x.what)));
});
test('an upgrade that needs another truck is judged with the truck, and is worth nothing without it', () => {
  const next = { level: 2, batch: 3, upkeepEur: 0, costEur: 20000, minutes: 0 }, p = pit(1, 0, 'sand', { next }), src = earns => world([p], [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)])], [tipper(1, 20), tipper(2, 20)], { earns: [[2, earns]] });
  const r = C.planCompany(src(500)), u = r.packages.find(x => has(x, /upgrade Pit 1/)); assert.ok(has(u, /#2 /), JSON.stringify(u.steps)); assert.equal(u.cost, 20000); assert.ok(u.gainDay > 4000); assert.ok(u.seedAloneDay < 0, 'alone it loses money');
  const dear = C.planCompany(src(9000)); assert.ok(!dear.packages.some(x => x.worth > 0 && has(x, /upgrade Pit 1/)), 'the truck earns more where it is now');
});
test('a building that pays only with its roads is found as one package; each road alone earns nothing', () => {
  const p = pit(), q = plant(1, 5), s = sell(9), src = world([p, q], [route(1, ['concrete'], [9], [stop(plant(9, 20), ['concrete']), s])], [tipper(1), tipper(2), tipper(9)], { earns: [[1, 100], [2, 100]] });
  const r = C.planCompany(src); assert.ok(best(r).worth > 0); assert.ok(best(r).better.some(x => /Plant 1 runs 0 % -> 100 %/.test(x)), JSON.stringify(best(r)));
  const roads = r.alone.filter(x => /-> Plant 1 \(sand\)/.test(x.what)); assert.ok(roads.length && roads.every(x => x.netDay <= 0));
});
test('one truck serves one route: two packages that need it are not both in the plan', () => {
  const a = pit(1, 0), b = pit(2, 60), src = world([a, b], [route(1, ['sand'], [1], [stop(a, ['sand']), sell(5)]), route(2, ['sand'], [2], [stop(b, ['sand']), sell(65, 'Port')])], [tipper(1, 10), tipper(2, 10), tipper(3, 10)], { earns: [[3, 100]] });
  const r = C.planCompany(src), uses = r.plan.filter(p => has(p, /#3 /)); assert.ok(r.packages.filter(p => p.worth > 0 && has(p, /#3 /)).length >= 2); assert.equal(uses.length, 1);
});
test('works under way are counted as finished and are not proposed again', () => {
  const p = pit(1, 0, 'sand', { next: { level: 2, batch: 2, upkeepEur: 5, costEur: 9, minutes: 60 }, construction: { toLevel: 2 } }), s = look(world([p], [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)])], [tipper(1, 60)]));
  near(s.sim.sales[0].perHour, 40); assert.ok(!C.changes(s.b, s.sim, s.ctx, null).some(c => /upgrade/.test(c.steps[0].what))); assert.match(s.b.notes[0], /finished at level 2/);
});
test('what is not known is named and never makes a package certain', () => {
  const p = pit(1, 0, 'sand', { next: { level: 2, batch: 1.5, upkeepEur: 0, costEur: 100, minutes: 0 } }), rt = lap => [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)], lap)], few = { prices: { Gravel: 0.1 } }, read = n => ({ [key(sell(5))]: { at: NOW, goods: { sand: { perHour: n } } } });
  const open = C.planCompany(world([p], rt(3600), [tipper(1, 60)])); assert.equal(best(open).state, 'unresolved'); assert.match(best(open).assumptions.join(), /not read/);
  assert.equal(best(C.planCompany(world([p], rt(3600), [tipper(1, 60)], { ...few, buyers: read(50) }))).state, 'better');
  const old = best(C.planCompany(world([p], rt(3600), [tipper(1, 60)], { ...few, buyers: read(50), ages: { routes: 30 } }))); assert.equal(old.state, 'unresolved'); assert.match(old.assumptions.join(), /30 h old/);
  assert.match(best(C.planCompany(world([p], rt(3600), [tipper(1, 60)], { ...few, buyers: read(50), ages: { routes: null } }))).assumptions.join(), /age unknown/);
  const noPrice = world([p], rt(3600), [tipper(1, 60)]); delete noPrice.prices.Sand; const s = look(noPrice); assert.match(s.sim.missing.join(), /price of sand/); assert.equal(s.sim.money.sales, 0);
  const noLap = world([p], rt(null), [tipper(1, 60)]); noLap.laps = null; assert.match(look(noLap).sim.missing.join(), /lap time/); assert.equal(look(noLap).sim.sales.length, 0);
});
test('keeping the company as it is can be the answer, and the input is never changed', () => {
  const p = pit(), src = world([p], [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)])], [tipper(1)], { prices: { Gravel: 9 } }), before = JSON.stringify(src), r = C.planCompany(src);
  assert.equal(r.plan.length, 0); assert.equal(JSON.stringify(src), before);
});
test('the order of buildings, routes, trucks, recipes and buyers never changes the answer', () => {
  const mk = () => { const a = pit(1, 0), b = pit(2, 8, 'gravel'), x = plant(1, 4), y = plant(2, 12); return world([a, b, x, y], [route(1, ['sand'], [1, 2], [stop(a, ['sand']), stop(x, [], ['sand']), sell(9)]), route(2, ['concrete'], [3], [stop(x, ['concrete']), sell(9)]), route(3, ['gravel'], [4], [stop(b, ['gravel']), sell(9)])], [1, 2, 3, 4, 5, 6].map(n => tipper(n, n % 2 ? 27 : 10)), { earns: [[5, 300], [6, 300]] }); };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, mix = l => l.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]), sum = r => JSON.stringify([r.packages.map(p => [p.steps, p.netDay]), r.plan.map(p => [p.steps, p.netDay])]), want = sum(C.planCompany(mk()));
  for (let n = 0; n < 12; n++) { const s = mk(); s.world = { ...s.world, buildings: mix(s.world.buildings), routes: mix(s.world.routes).map(r => ({ ...r, vehicles: mix(r.vehicles) })), vehicles: mix(s.world.vehicles), types: mix(s.world.types).map(t => ({ ...t, recipes: mix(t.recipes) })) }; s.earnings.vehicles = mix(s.earnings.vehicles); assert.equal(sum(C.planCompany(s)), want, 'shuffle ' + n); }
});
test('relocation: a building far from what it trades with moves while the game still allows it, with its routes set up again; never without gain, when locked or while it is upgraded', () => {
  const E = require('../polarlogix-dispatch-advisor.user.js').ENGINE, src = (x, o) => { const p = pit(), q = plant(1, x, { movableUntil: NOW + 20 * 36e5, ...o }); return world([p, q], [route(1, ['sand'], [1], [stop(p, ['sand']), stop(q, [], ['sand'])], 2 * (60 + 60 * x)), route(2, ['concrete'], [2], [stop(q, ['concrete']), sell(4)], 2 * (60 + 60 * (x - 4)))], [tipper(1, 6), tipper(2, 6)]); };
  const l = look(src(18)), c = E.changes(l.b, l.sim, l.ctx, null).filter(x => /^move Plant 1 /.test(x.steps[0].what)); assert.ok(c.length >= 1);
  const ops = E.opsOf(l.b, c[0], l.ctx); assert.deepEqual(ops.map(o => o.op), ['dropRoute', 'dropRoute', 'move', 'route', 'route']); assert.deepEqual(ops.map(o => o.op), ['dropRoute', 'dropRoute', 'move', 'route', 'route']); assert.ok(ops[3].id === null && ops[3].add[0] === 1 && ops[3].stops.length === 2); assert.ok(E.keysOf(ops).includes('truck 1') && E.keysOf(ops).includes('route 2') && E.keysOf(ops).includes('plant 1'));
  assert.ok(C.planCompany(src(18)).packages.some(x => x.worth > 0 && has(x, /^move Plant 1 /)));
  for (const s of [src(2), src(18, { movableUntil: NOW - 1 }), src(18, { construction: { toLevel: 2 } }), src(18, { movableUntil: null })]) { const y = look(s); assert.ok(!E.changes(y.b, y.sim, y.ctx, null).some(x => /^move /.test(x.steps[0].what))); }
});
test('no second factory for an input that an unconnected one is waiting for (Dec 22: three cement works for one quarry)', () => {
  const E = require('../polarlogix-dispatch-advisor.user.js').ENGINE, p = pit(), build = { plant: { costEur: 1000, hours: 12 } }, news = (list, routes) => { const y = look(world(list, routes, [tipper(1), tipper(2)], { build })); return E.changes(y.b, y.sim, y.ctx, null).filter(x => /^build Plant /.test(x.steps[0].what)).length; };
  const sale = route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)]), q = plant(1, 5); assert.ok(news([p], [sale]) > 0, 'none there: one may be built'); assert.equal(news([p, q], [sale]), 0, 'one stands without a road'); assert.equal(news([p, { ...q, level: 0, terms: null, construction: { toLevel: 1 } }], [sale]), 0, 'one is under construction');
  assert.ok(news([p, q], [route(1, ['sand'], [1], [stop(p, ['sand']), stop(q, [], ['sand'])])]) > 0, 'connected: its need is counted, another is judged');
});
test('two makers, one buyer: the second upgrade is judged after the first, in the company as it is then', () => {
  const p = pit(1, 0, 'sand', { next: { level: 2, batch: 2, costEur: 1000, minutes: 60, upkeepEur: 0 } }), q = pit(2, 6, 'sand', { next: { level: 2, batch: 2, costEur: 1000, minutes: 60, upkeepEur: 0 } }), end = sell(3), buy = n => ({ [key(end)]: { at: NOW, goods: { sand: { perHour: n }, gravel: { perHour: 1 } } } });
  const src = n => world([p, q], [route(1, ['sand'], [1], [stop(p, ['sand']), end]), route(2, ['sand'], [2], [stop(q, ['sand']), end])], [tipper(1, 60), tipper(2, 60)], { buyers: buy(n) }), ups = n => C.planCompany(src(n)).plan.flatMap(x => x.ops).filter(o => o.op === 'upgrade').length;
  assert.equal(ups(80), 2, 'the buyer takes both'); assert.equal(ups(60), 1, 'room for one'); assert.equal(ups(40), 0, 'room for none');
});
test('a buyer nobody has read is never unlimited', () => {
  const p = pit(), big = pit(1, 0, 'sand', { terms: C.termsOf({}, TYPES[0].recipes[0], 10) }), s = world([big], [route(1, ['sand'], [1], [stop(big, ['sand']), sell(5)])], [tipper(1, 400)]); s.facts.buyersTake = { concrete: 36 };
  const sold = look(s).sim.sales.reduce((n, x) => n + x.perHour, 0); near(sold, 36);
});
test('a building that stands without work and without a road can move beside a place that makes, or could make, what it needs', () => {
  const E = require('../polarlogix-dispatch-advisor.user.js').ENGINE, far = pit(1, 0), other = pit(2, 40, 'gravel'), list = o => { const y = look(world([far, other, plant(1, 20, { movableUntil: NOW + 20 * 36e5, ...o })], [route(1, ['sand'], [1], [stop(far, ['sand']), sell(3)])], [tipper(1), tipper(2)])); return E.changes(y.b, y.sim, y.ctx, null).map(c => c.steps[0].what).filter(t => /^move Plant 1/.test(t)); };
  const l = list({}); assert.ok(l.some(t => /beside Pit 1$/.test(t)), JSON.stringify(l)); assert.ok(l.some(t => /beside Pit 2, which makes sand instead of gravel$/.test(t)), JSON.stringify(l)); assert.deepEqual(list({ movableUntil: NOW - 1 }), []);
  // under construction: the plan counts with the two days after it stands, the move itself waits until then
  assert.ok(list({ level: 0, movableUntil: null, construction: { toLevel: 1, dueAt: NOW + 36e5 } }).length > 0);
});
test('a route goes to another buyer when its own one is full or served by another own route, and stays when it is not', () => {
  const p = pit(1, 0), q = pit(2, 1), full = { at: NOW, goods: { sand: { perHour: 20 } } }, src = (to2, by) => world([p, q], [route(1, ['sand'], [1], [stop(p, ['sand']), sell(5)]), route(2, ['sand'], [2], [stop(q, ['sand']), sell(...to2)])], [tipper(1), tipper(2)], { buyers: by });
  const third = s => { s.sites = { sand: [{ from: 'Pit 2', name: 'Free shop', km: 6, price: 10, at: NOW }, { from: 'Pit 1', name: 'Free shop', km: 6, price: 10, at: NOW }] }; return s; };
  const l = look(third(src([5], { [key(sell(5))]: full }))), c = C.changes(l.b, l.sim, l.ctx, null).filter(x => /: sell at Free shop/.test(x.steps[0].what)); near(l.sim.sales.reduce((n, x) => n + x.perHour, 0), 20); assert.equal(c.length, 2, 'either route may go');
  const v = C.value(c[0], l.b, l.ctx); near(c[0].sim.sales.reduce((n, x) => n + x.perHour, 0), 40); near(v.gain, 20 * 10 * 24, 0.1);
  const o = C.opsOf(l.b, c[0], l.ctx).find(x => x.op === 'route'); assert.ok(o.id > 0 && o.was && o.stops.some(s => s.sell && s.prices.sand === 10)); assert.deepEqual([o.add, o.remove], [[], []]); assert.equal(o.was.find(s => s.sell).prices.sand, 10, 'the way back knows its price');
  const free = look(third(src([9, 'Other'], {}))); assert.ok(!C.changes(free.b, free.sim, free.ctx, null).some(x => /: sell at/.test(x.steps[0].what)), 'both sell all they make');
});

test('the buyer is looked up by the good that brings the most money, not by leftovers', () => {
  const p = pit(1, 0), q = plant(1, 1), s = world([p, q], [route(1, ['sand', 'concrete'], [1], [stop(p, ['sand']), stop(q, ['concrete'], ['sand']), sell(5)])], [tipper(1)], { prices: { Concrete: 1 } }), l = look(s), r = l.b.routes[0];
  const next = { ...l.b, routes: [{ ...r, stops: r.stops.map(x => x.sell ? { ...x, label: 'Else', pos: [7.2, 51] } : x) }] }; next.sim = C.simulate(next, l.ctx);
  const o = C.opsOf(l.b, next, l.ctx).find(x => x.op === 'route'); assert.ok(r.goods.includes('sand') && r.goods.includes('concrete')); assert.equal(Object.keys(o.stops.find(x => x.sell).prices)[0], 'sand'); assert.equal(Object.keys(o.was.find(x => x.sell).prices)[0], 'sand');
});
