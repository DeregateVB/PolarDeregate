// v0.58.2: every unit of a good is given out once, over all routes and all planned steps (docs/building-model.md, "One ledger for materials")
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const NOW = 1e12, G = (good, units) => [{ good, units }], stop = (label, ...actions) => ({ label, actions });
const plain = (key, inputs, outputs, extra = {}) => { const r = { cycleSec: 3600, inputs, outputs }; return { key, type: key.split(' ')[0], level: 1, stock: [], upkeepEur: 110, recipe: r, terms: { batch: 1, sec: 3600, inputs, outputs, cost: 0 }, ...extra }; };
const b = (key, inputs, outputs, extra) => plain(key, inputs, outputs, { next: { level: 2, costEur: 50000, batch: 1.2, upkeepEur: 180 }, ...extra });
const semi = num => ({ num, model: 'norrig_zugpferd', tractor: true, trailer: { body: 'tipper', cap: 27 } });
const vehicles = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(semi);
const feed = (number, from, good, to, more) => ({ number, kind: 'freight', goods: [good], lapSec: 900, stops: [stop(from, 'collect'), stop(to, 'supply')], vehicles: [number], ...more });
const sale = (number, from, good, site, more) => ({ number, kind: 'freight', goods: [good], lapSec: 900, stops: [stop(from, 'collect'), stop(site, 'sell')], vehicles: [number], ...more });
const quarry = (units, extra) => plain('quarry 3', [], G('limestone', units), extra), works = (n, extra) => b('cement_works ' + n, G('limestone', 24), G('cement', 19.2), extra);
const buyers = Object.fromEntries(['A', 'B', 'C'].map(s => [s, { at: NOW, goods: { cement: { perHour: 200 }, limestone: { perHour: 200 } } }])), prices = { Cement: 35, Limestone: 9 };
// Quarry 3 feeds two (or three) cement works, each by a route of its own
const routes = [feed(1, 'quarry 3', 'limestone', 'cement_works 1'), sale(2, 'cement_works 1', 'cement', 'A'), feed(3, 'quarry 3', 'limestone', 'cement_works 2'), sale(4, 'cement_works 2', 'cement', 'B')];
const input = (buildings, more) => ({ buildings, routes, vehicles, prices, buyers, now: NOW, ...more });
const queued = i => PLAN.upgradeQueue(i).queue.map(u => u.keys.join('+')), look = i => PLAN.upgradeLook(i).looks;

test('Quarry 3 and two cement works on separate routes: the spare limestone is promised once', () => {
  assert.deepStrictEqual(queued(input([quarry(60), works(1), works(2)])), ['cement_works 1', 'cement_works 2'], '12 t spare are enough for both');
  assert.strictEqual(queued(input([quarry(53), works(1), works(2)])).length, 1, '5 t spare are enough for one');
  const none = look(input([quarry(48), works(1), works(2)]));
  for (const k of ['cement_works 1', 'cement_works 2']) assert.match(none[k].why, /too little spare limestone/, 'nothing is left: ' + k + ' ' + none[k].state);
});

test('the same answer on one shared route and on separate routes, in any order', () => {
  const shared = [{ ...feed(1, 'quarry 3', 'limestone', 'cement_works 1'), stops: [stop('quarry 3', 'collect'), stop('cement_works 1', 'supply'), stop('cement_works 2', 'supply')], vehicles: [1, 3] }, routes[1], routes[3]];
  for (const stone of [48, 50, 53, 60]) {
    const list = [quarry(stone), works(1), works(2)], n = queued(input(list)).length;
    assert.strictEqual(queued(input(list, { routes: shared })).length, n, 'one route, ' + stone);
    assert.strictEqual(queued(input(list.slice().reverse(), { routes: routes.slice().reverse() })).length, n, 'other order, ' + stone);
  }
});

test('works under way, a factory still being built and a paused route keep their share', () => {
  const upgrading = works(2, { construction: { toLevel: 2 } });
  assert.match(look(input([quarry(53), works(1), upgrading]))['cement_works 1'].why, /too little spare/, 'its upgrade under way takes the rest');
  const third = [...routes, feed(5, 'quarry 3', 'limestone', 'cement_works 3')], coming = { ...works(3), level: 0, terms: null, next: null, construction: { toLevel: 1 } };
  assert.match(look(input([quarry(74), works(1), works(2), coming], { routes: third }))['cement_works 1'].why, /too little spare/, 'not finished yet, but it will want its limestone');
  const paused = routes.map(r => r.number === 3 ? { ...r, paused: true } : r);
  assert.match(look(input([quarry(48), works(1), works(2)], { routes: paused }))['cement_works 1'].why, /too little spare/);
  assert.strictEqual(look(input([quarry(48), works(1)], { routes: routes.slice(0, 2) }))['cement_works 1'].state, 'ready', 'without the second works it is free');
});

test('unknown demand is not free supply, and what is not made is no supply', () => {
  const state = (...list) => look(input(list))['cement_works 1'];
  assert.strictEqual(state(quarry(60), works(1), works(2, { terms: null })).state, 'unknown', 'its real speed is not known');
  assert.strictEqual(state(quarry(60), works(1), works(2, { construction: { toLevel: 2 }, next: null })).state, 'unknown', 'what its upgrade will take is not known');
  assert.strictEqual(state(quarry(60), works(1), { ...works(2), recipe: null, terms: null }).state, 'unknown', 'no recipe');
  assert.strictEqual(state(quarry(60), works(1)).state, 'unknown', 'a supply stop at a building that is not in the list');
  assert.strictEqual(look(input([quarry(60), works(1), works(2)], { routes: routes.map(r => r.number === 3 ? { ...r, goods: [] } : r) }))['cement_works 1'].state, 'ready', 'a route without named goods counts for what its factory wants');
  assert.notStrictEqual(look(input([quarry(50), works(1), works(2)], { routes: routes.map(r => r.number === 3 ? { ...r, goods: [] } : r) }))['cement_works 1'].state, 'ready');
  assert.notStrictEqual(state(quarry(60, { level: 0 }), works(1), works(2)).state, 'ready', 'a quarry not finished yet makes nothing');
  assert.notStrictEqual(state(quarry(60, { stall: { reason: 'missing_inputs', good: 'x' } }), works(1), works(2)).state, 'ready', 'a supplier that stands makes nothing');
  assert.notStrictEqual(state(quarry(40, { stock: [{ good: 'limestone', side: 'output', amount: 783, capacity: 800 }] }), works(1), works(2)).state, 'ready', 'a full store is no supply');
});

test('old data approves nothing', () => {
  const list = [quarry(60), works(1), works(2)];
  assert.strictEqual(look(input(list, { asOf: NOW - 10 * 60000 }))['cement_works 1'].state, 'ready');
  assert.strictEqual(look(input(list, { asOf: NOW - 2 * 36e5 }))['cement_works 1'].state, 'unknown');
  assert.deepStrictEqual(queued(input(list, { asOf: NOW - 2 * 36e5 })), []);
});

test('a second supplier is used when the first is taken', () => {
  // cement works 2 can be fed by both quarries, cement works 1 only by quarry 3
  const both = [...routes, feed(6, 'quarry 4', 'limestone', 'cement_works 2')], q4 = plain('quarry 4', [], G('limestone', 24));
  assert.strictEqual(look(input([quarry(30), q4, works(1), works(2)], { routes: both }))['cement_works 1'].state, 'ready');
  const l = PLAN.materials(input([quarry(30), q4, works(1), works(2)], { routes: both }), 'limestone');
  assert.deepStrictEqual([l.to('cement_works 1').units, l.to('cement_works 2').units], [30, 30], 'each after the other was served');
  assert.ok(Math.abs(l.left['quarry 3'] + l.left['quarry 4'] - 6) < 1e-6);
});

test('a raw sale that processing displaces is taken off the gain', () => {
  const sells = [...routes.slice(0, 2), sale(7, 'quarry 3', 'limestone', 'C')], gain = p => { const x = look(input([quarry(60), works(1)], { routes: sells, prices: { Cement: 35, ...p } }))['cement_works 1']; return x; };
  const free = look(input([quarry(60), works(1)], { routes: routes.slice(0, 2) }))['cement_works 1'].gain, sold = gain({ Limestone: 9 });
  assert.ok(Math.abs(free - sold.gain - 4.8 * 9 * 24 * 0.85) < 2, free + ' ' + sold.gain);
  assert.strictEqual(gain({}).state, 'unknown', 'what the raw sale brings is not known');
});

test('goods planner: two routes of one source share it, they do not both get all of it', () => {
  const f = name => ({ name, recipe: { inputs: [{ good: 'Limestone', perHour: 24 }] } }), goods = [{ good: 'Limestone', unit: 't', perHour: 30 }], got = {};
  assert.deepStrictEqual(PLAN.allot([f('A')], goods, got, 'Quarry 3').map(x => x.name), ['A']);
  PLAN.allot([f('B')], goods, got, 'Quarry 3');
  assert.ok(Math.abs(got.BLimestone - 6) < 1e-9, 'B gets the rest: ' + got.BLimestone);
  assert.deepStrictEqual(PLAN.allot([f('B')], goods, got, 'Quarry 4').map(x => x.name), ['B'], 'another quarry fills it up');
  assert.deepStrictEqual(PLAN.allot([f('C')], goods, got, 'Quarry 3'), []);
});

test('a trial does not take what another factory already gets', () => {
  const t = stone => PLAN.trialChecks({ buildings: [quarry(stone), works(1), works(2)], routes: routes.slice(0, 2), vehicles, from: 'quarry 3', to: 'cement_works 2', num: 9 });
  assert.deepStrictEqual(t(48), []);
  assert.match(t(24).join(), /no limestone to spare/);
});

test('a recipe switch leaves a factory under construction its inputs', () => {
  const r = (id, inputs, outputs) => ({ id, cycleSec: 3600, inputs, outputs }), data = coming => ({ types: [{ type: 'shop', recipes: [r('a', [], G('x', 5)), r('y', G('sand', 10), G('y', 10))] }],
    buildings: [{ key: 'pit 1', type: 'pit', level: 1, state: 'running', recipe: r('sand', [], G('sand', 12)) }, { key: 'shop 1', type: 'shop', level: 1, state: 'running', recipe: r('a', [], G('x', 5)) },
      { key: 'user 1', type: 'user', level: 1, state: 'stalled', stall: { reason: 'missing_inputs', good: 'y' }, recipe: r('u', G('y', 10), G('z', 1)) }, ...(coming ? [{ key: 'plant 1', type: 'plant', level: 0, state: 'building', recipe: r('p', G('sand', 10), G('q', 1)) }] : [])] });
  assert.strictEqual(PLAN.recipeSwitch(data(false), () => true).switches.length, 1);
  assert.strictEqual(PLAN.recipeSwitch(data(true), () => true).switches.length, 0);
});

test('random networks: never more given out than made, the same answer in any order, nobody already served gets less', () => {
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 300; k++) {
    const src = [...Array(1 + rnd(4))].map((_, i) => plain('quarry ' + (i + 1), [], G('limestone', rnd(60)))), use = [...Array(1 + rnd(5))].map((_, i) => works(i + 1, { terms: { batch: 1, sec: 3600, inputs: G('limestone', 5 + rnd(30)), outputs: G('cement', 10), cost: 0 } }));
    const net = []; for (const s of src) for (const u of use) if (rnd(2)) net.push(feed(net.length + 1, s.key, 'limestone', u.key, { vehicles: [1] }));
    const a = PLAN.materials({ buildings: [...src, ...use], routes: net, vehicles }, 'limestone'), z = PLAN.materials({ buildings: [...use.slice().reverse(), ...src.slice().reverse()], routes: net.slice().reverse(), vehicles }, 'limestone');
    const total = o => Object.values(o).reduce((n, x) => n + x, 0), made = src.reduce((n, b) => n + PLAN.makesOf(b, 'limestone'), 0), need = use.reduce((n, b) => n + PLAN.takesOf(b, 'limestone'), 0);
    assert.ok(Object.values(a.left).every(x => x >= -1e-6) && Math.abs(need - total(a.unmet) + total(a.left) - made) < 1e-6, 'every unit once, case ' + k);
    for (const u of use) {
      const x = a.to(u.key).units, rest = use.filter(o => o !== u), without = PLAN.materials({ buildings: [...src, ...rest], routes: net.filter(r => r.stops[1].label !== u.key), vehicles }, 'limestone');
      assert.ok(Math.abs(x - z.to(u.key).units) < 1e-6, 'order, case ' + k);
      assert.ok(x + rest.reduce((n, o) => n + PLAN.takesOf(o, 'limestone'), 0) - total(without.unmet) <= made + 1e-6, 'others keep theirs, case ' + k);
    }
  }
});

// ---- v0.58.2 audit: order, coverage, freshness
const shuffler = seed => { const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n; return a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }; };
const text = o => JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
// every raw material of the game with a factory that uses it (recipes of Dec 22)
const KINDS = [['limestone', 'cement', 24, 19.2, 35, 'tipper'], ['sand', 'concrete', 9.6, 24, 30, 'tipper'], ['gravel', 'concrete', 14.4, 24, 30, 'tipper'], ['grain', 'flour', 30, 20, 24, 'tipper'], ['logs', 'timber', 60, 36, 29, 'low_loader'], ['milk', 'dairy_products', 24, 20, 39, null]];
const net = (raw, out, takes, makes, price, body, spare) => {
  const v = body === 'low_loader' ? n => ({ num: n, model: 'grubner_schwerzug', tractor: true, trailer: { body, cap: 35 } }) : semi, one = (k, from) => [feed(k, from, raw, 'works ' + k), sale(k + 10, 'works ' + k, out, 'S' + k)];
  return { buildings: [plain('source 1', [], G(raw, takes * 2 + spare)), plain('source 2', [], G(raw, takes * 1.1)), ...[1, 2, 3].map(k => b('works ' + k, G(raw, takes), G(out, makes)))], routes: [...one(1, 'source 1'), ...one(2, 'source 1'), ...one(3, 'source 2'), feed(4, 'source 2', raw, 'works 2')].map(r => ({ ...r, lapSec: 300, vehicles: [r.number] })),
    vehicles: [1, 2, 3, 4, 11, 12, 13].map(v), prices: { [out[0].toUpperCase() + out.slice(1).replace(/_/g, ' ')]: price }, buyers: Object.fromEntries([1, 2, 3].map(k => ['S' + k, { at: NOW, goods: { [out]: { perHour: 500 } } }])), now: NOW };
};

test('permutations: buildings, routes, trucks and candidates in any order give the same ledger and the same investments', () => {
  for (const [raw, out, takes, makes, price, body] of KINDS) for (const spare of [0, takes * 0.12, takes * 0.5]) {
    const i = net(raw, out, takes, makes, price, body, spare), answer = x => { const l = PLAN.materials(x, raw), q = PLAN.upgradeQueue(x); return text([l.left, l.users, l.unmet, l.sold, [1, 2, 3].map(k => l.to('works ' + k)), q.queue, q.states, PLAN.rivals(x, raw)]); }, want = answer(i);
    for (let k = 1; k <= 40; k++) { const mix = shuffler(k * 7919); assert.strictEqual(answer({ ...i, buildings: mix(i.buildings), routes: mix(i.routes), vehicles: mix(i.vehicles) }), want, raw + ' spare ' + spare + ' shuffle ' + k); }
  }
});

test('permutations: a route with different trucks does not depend on which is listed first', () => {
  const cars = [semi(1), { num: 2, model: 'stoltra_kiesel' }], cap = order => PLAN.routeFlows([feed(1, 'quarry 3', 'limestone', 'cement_works 1', { vehicles: order })], [quarry(60), works(1)], cars)[0].capPerRig;
  assert.strictEqual(cap([1, 2]), cap([2, 1]));
});

test('coverage: every raw material is given out once, whatever it is called', () => {
  for (const [raw, out, takes, makes, price, body] of KINDS) {
    const i = net(raw, out, takes, makes, price, body, 0), l = PLAN.materials(i, raw);
    assert.ok(Math.abs(Object.values(l.left).reduce((n, x) => n + x, 0) - takes * 0.1) < 1e-6, raw + ' left ' + text(l.left));
    const n = PLAN.upgradeQueue(i).queue.length;
    if (body && raw !== 'milk') assert.ok(n <= 1, raw + ': ' + n + ' upgrades for a rest that is enough for half of one');
  }
});

test('a route that carries the good past a factory without unloading it is no supply (Route 67, Dec 22)', () => {
  const s = (label, what, x) => ({ label, actions: [what], ...x }), i = { buildings: [plain('quarry 2', [], G('sand', 50)), b('concrete_plant 2', G('sand', 11), G('concrete', 28)), b('concrete_plant 3', G('sand', 13), G('concrete', 34))], vehicles,
    routes: [{ number: 67, kind: 'freight', goods: ['sand', 'gravel'], lapSec: 4285, vehicles: [1, 2], stops: [s('quarry 2', 'collect', { takes: ['sand'] }), s('concrete_plant 3', 'supply', { gives: ['gravel', 'sand'] }), s('quarry 2', 'collect', { takes: ['gravel'] }), s('concrete_plant 2', 'supply', { gives: ['gravel'] })] }] }, l = PLAN.materials(i, 'sand');
  assert.strictEqual(l.to('concrete_plant 2').units, 0);
  assert.strictEqual(l.to('concrete_plant 3').units, 39, 'what plant 2 is meant to get stays reserved for it');
  i.routes[0].stops[3].gives = ['sand', 'gravel'];
  assert.strictEqual(PLAN.materials(i, 'sand').to('concrete_plant 2').units, 37);
});

test('a bought upgrade that the list does not show yet, and a planned pair, take their share', () => {
  const list = [quarry(53), works(1), works(2)], op = (state, at) => [{ kind: 'buy', state, at, stage: 'buy-click', params: { upgrade: { depot: 'Cement works 2', level: 2 } } }];
  for (const ops of [op('open', 5), op('done', 20)]) assert.match(look(input(PLAN.withBought(list, ops, 10)))['cement_works 1'].why, /too little spare/);
  for (const ops of [[], op('dropped', 20), op('done', 5), [null, { kind: 'route', state: 'open' }].filter(Boolean)]) assert.strictEqual(look(input(PLAN.withBought(list, ops, 10)))['cement_works 1'].state, 'ready');
  // quarry and works as one package: what the package uses is gone for the next candidate
  const q = b('quarry 3', [], G('limestone', 48)), out = PLAN.upgradeQueue(input([q, works(1), works(2)])).queue.map(u => u.keys.slice().sort().join('+'));
  const units = PLAN.materials(input([{ ...q, construction: { toLevel: 2 } }, works(1, { construction: { toLevel: 2 } }), works(2, { construction: { toLevel: 2 } })]), 'limestone');
  assert.ok(out.length && out[0].includes('quarry 3'), 'package first: ' + out);
  assert.ok(Object.values(units.unmet).every(x => x < 1e-6), 'and what was approved is really there');
});

test('contradictory figures are unknown, never supply', () => {
  const state = (...list) => look(input(list))['cement_works 1'].state;
  for (const n of [NaN, Infinity, -5, undefined]) assert.notStrictEqual(state(quarry(n), works(1), works(2)), 'ready', 'a quarry making ' + n);
  assert.strictEqual(state(quarry(60), works(1), works(2, { terms: { batch: 1, sec: 3600, inputs: G('limestone', -3), outputs: G('cement', 5), cost: 0 } })), 'unknown');
  assert.strictEqual(state(quarry(60), works(1), works(2), works(2, { level: 3 })), 'unknown', 'one building, two different records');
});

test('age: the oldest list counts, an own route change makes the route list worthless, and it is read again at most once in a while and within the budget', () => {
  assert.strictEqual(PLAN.dataAt({ buildingsAt: 900, routesAt: 500 }), 500);
  assert.strictEqual(PLAN.dataAt({ buildingsAt: 900, routesAt: 500, changedAt: 600 }), 0);
  const o = { dataMin: 60, retryMin: 30 }, m = 60000, go = x => PLAN.routeRefresh({ now: 1000 * m, ...x }, o);
  assert.strictEqual(go({ asOf: 950 * m }), 'fresh');
  assert.strictEqual(go({ asOf: 900 * m }), '');
  assert.strictEqual(go({ asOf: 900 * m, tried: 990 * m }), 'tried', 'a failed try is not repeated in the same pass or the next ones');
  assert.strictEqual(go({ asOf: 900 * m, wait: 1 }), 'busy', 'no room in the shared budget: later');
});

test('who earns most with a unit: reported, not acted on', () => {
  const rich = b('cement_works 2', G('limestone', 24), G('cement', 30)), r = PLAN.rivals(input([quarry(30), works(1), rich]), 'limestone');
  assert.deepStrictEqual(r.users.map(u => u.key), ['cement_works 2', 'cement_works 1']);
  assert.ok(r.users[0].worth > r.users[1].worth && r.users[1].worth > r.raw);
  assert.strictEqual(PLAN.rivals(input([quarry(30), works(1, { terms: null })]), 'limestone').users[0].worth, null, 'unknown stays unknown');
});
