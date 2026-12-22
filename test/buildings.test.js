// v0.58.0: one model for every production building, its skill tree and its investments.
// Real data: fixtures/api-skill-trees.json (Dec 22 2026, all eight types). Invented: a "glassworks" the game does not have, with another tree structure.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { PLAN, PARSE } = require('../polarlogix-dispatch-advisor.user.js');
const RAW = require('../fixtures/api-skill-trees.json'), NOW = 1e12, copy = o => JSON.parse(JSON.stringify(o));
const TYPES = ['quarry', 'concrete_plant', 'farm', 'mill', 'dairy', 'forestry', 'sawmill', 'cement_works'];
const read = (raw, trees) => { const w = PARSE.world('buildings', raw), by = {}; for (const t of trees) { const x = PARSE.skillTree(t); if (x) by[x.building] = x; } return w.buildings.map(b => ({ ...b, tree: by[b.id], construction: null, stall: null })); };
const real = read(RAW, Object.values(RAW.trees)), of = type => real.find(b => b.type === type), rawTree = key => copy(RAW.trees[key]);

// a complete chain around ANY building, made from its recipe alone: a source for each input, trucks, and a buyer of each output
const stop = (label, actions) => ({ label, actions });
function world(b, { feed = 10, buyer = 1e4, lapSec = 600, sell = true, bring = true } = {}) {
  const perH = (side, g) => b.terms[side].filter(x => x.good === g).reduce((n, x) => n + x.units, 0) * 3600 / b.terms.sec, ins = b.recipe.inputs.map(x => x.good), outs = b.recipe.outputs.map(x => x.good);
  const source = (g, i) => ({ key: 'source ' + (i + 1), type: 'source', level: 3, next: null, upkeepEur: 0, skillPoints: 0, stock: [], recipe: { cycleSec: 3600, inputs: [], outputs: [{ good: g, units: perH('inputs', g) * feed }] }, terms: { batch: 1, sec: 3600, cost: 0, inputs: [], outputs: [{ good: g, units: perH('inputs', g) * feed }] } });
  const cap = { num: 0, model: 'norrig_zugpferd', tractor: true, trailer: { body: 'tipper', cap: 300 } }, any = n => [n, n + 1, n + 2];
  const fit = n => [{ ...cap, num: n }, { ...cap, num: n + 1, model: 'grubner_schwerzug', trailer: { body: 'low_loader', cap: 300 } }, { num: n + 2, model: 'stoltra_cityliner', tractor: false, trailer: { cap: 300 } }];
  const routes = (bring ? ins.map((g, i) => ({ number: i + 1, kind: 'freight', lapSec, goods: [g], stops: [stop('source ' + (i + 1), ['collect']), stop(b.key, ['supply'])], vehicles: any(10 * i + 1) })) : [])
    .concat(sell ? outs.map((g, i) => ({ number: 50 + i, kind: 'freight', lapSec, goods: [g], stops: [stop(b.key, ['collect']), stop('Town', ['sell'])], vehicles: any(500 + 10 * i) })) : []);
  return { buildings: [b, ...ins.map(source)], routes, vehicles: [...ins.keys()].flatMap(i => fit(10 * i + 1)).concat([...outs.keys()].flatMap(i => fit(500 + 10 * i))), prices: Object.fromEntries(outs.map(g => [g, 20])), buyers: { Town: { at: NOW, goods: Object.fromEntries(outs.map(g => [g, { perHour: buyer }])) } }, now: NOW };
}
const fresh = (b, points = 40) => {   // the same building with nothing learned yet
  const raw = copy(RAW.trees[Object.keys(RAW.trees).find(k => RAW.trees[k].productionBuildingId === b.id)]), rb = copy(RAW.buildings.find(x => x.id === b.id));
  for (const n of raw.nodes) { n.rank = 0; delete n.reason; } for (const m of raw.modifiers) m.value = m.uncapped = 0; for (const f of raw.specializations) f.taken = null; raw.points = { ...raw.points, available: points };
  const t = rb.cycleTerms; for (const x of [t.cycleTime, t.cost]) { x.value = x.batched; x.modifier = null; } for (const x of t.inputs.concat(t.outputs)) x.modifier = null;
  return { ...read({ buildings: [{ ...rb, skillPoints: points }], types: RAW.types }, [raw])[0] };
};

for (const type of TYPES) test('real data: ' + type + ' - found, read, tree discovered, skills and level judged by the shared evaluator', () => {
  const b = of(type), raw = RAW.buildings.find(x => x.type.id === type), t = raw.cycleTerms;
  assert.strictEqual(b.key, type + ' ' + raw.number);
  assert.deepStrictEqual([b.level, b.stockCap, b.upkeepEur], [raw.level, raw.stockCapacity, raw.upkeepCentsPerDay / 100]);
  assert.deepStrictEqual(b.recipe.inputs.map(x => x.good), raw.recipe.inputs.map(x => x.good.id));
  assert.deepStrictEqual(b.recipe.outputs.map(x => x.good), raw.recipe.outputs.map(x => x.good.id));
  assert.deepStrictEqual([b.terms.sec, b.terms.cost], [t.cycleTime.value, t.cost.value / 100]);
  assert.ok(b.next.costEur > 0 && b.next.minutes > 0 && b.next.upkeepEur > b.upkeepEur && b.next.batch > b.terms.batch);
  // the tree
  assert.strictEqual(b.tree.problem, undefined);
  assert.strictEqual(b.tree.nodes.length, Object.values(RAW.trees).find(x => x.productionBuildingId === b.id).nodes.length);
  const { paths, deferred } = PLAN.skillPaths(b.tree);
  assert.deepStrictEqual(deferred, [], 'every skill of today is understood');
  assert.ok(paths.length > 0);
  // judged: with a chain that takes everything the first thing worth learning is found, and it raises output
  const f = fresh(b), u = PLAN.upgradeQueue(world(f)), s = u.skills[f.key];
  assert.deepStrictEqual([s.state, s.raises, s.gain > 0, s.points <= f.skillPoints], ['ready', true, true, true], JSON.stringify(s.why));
  assert.ok(u.learn.length > 0 && u.learn.every(x => x.key === f.key));
  // and without free points its level is judged by the same function
  const lv = PLAN.upgradeQueue(world({ ...f, skillPoints: 0 }));
  assert.deepStrictEqual(lv.queue.map(x => x.keys), [[f.key]], JSON.stringify(lv.states[f.key]));
  assert.ok(lv.queue[0].gain > 0);
  // unknown data about the tree: safely put off, for this type too
  const odd = { ...f, tree: { ...f.tree, nodes: f.tree.nodes.map(n => ({ ...n, effect: { type: 'brand_new_effect', bp: 500 } })) } }, o = PLAN.upgradeQueue(world(odd));
  assert.deepStrictEqual([o.learn.length, o.skills[f.key].state, o.skills[f.key].deferred.length], [0, 'unknown', f.tree.nodes.length]);
});

test('the figures after learning are the ones the game shows: Mill 1 rebuilt from an empty tree', () => {
  const b = real.find(x => x.key === 'mill 1'), bare = fresh(b), steps = b.tree.nodes.filter(n => n.rank > 0), z = PLAN.withSkills(bare, steps);
  assert.ok(Math.abs(z.terms.sec - b.terms.sec) < 1e-6 && Math.abs(z.terms.cost - b.terms.cost) < 1e-6);
  assert.ok(Math.abs(z.terms.inputs[0].units - b.terms.inputs[0].units) < 1e-9 && Math.abs(z.terms.outputs[0].units - b.terms.outputs[0].units) < 1e-9);
});

// ---------------------------------------------------------------- a type that does not exist: raw answers as the game would send them
const good = (id, cargo, unit, units) => ({ good: { id, cargo: { id: cargo } }, unit: { id: unit }, units });
const glass = (more = {}) => {
  const recipe = { id: 'glass', inputs: [good('sand', 'bulk', 'ton', 6), good('soda_ash', 'powder', 'ton', 2)], outputs: [good('glass', 'fragile', 'pallet', 9)], cycleSeconds: 1800, costCents: 4000 }, term = list => list.map(x => ({ ...x, base: x.units, batched: x.units }));
  return { buildings: [{ id: 'g1', type: { id: 'glassworks' }, number: 1, level: 1, stockCapacity: 90, upkeepCentsPerDay: 15000, skillPoints: 12, state: 'running', stock: [], recipe,
    nextLevel: { level: 2, batchBp: 13500, upkeepCentsPerDay: 21000, upgradeCents: 9000000, constructionMinutes: 1000 },
    cycleTerms: { batchBp: 10000, cycleTime: { base: 1800, batched: 1800, value: 1800 }, cost: { base: 4000, batched: 4000, value: 4000 }, inputs: term(recipe.inputs), outputs: term(recipe.outputs) }, ...more }],
    types: [{ type: { id: 'glassworks' }, landuse: '', maxBuildings: 2, recipes: [recipe] }] };
};
// no graph but requirements, skills with several ranks, two independent branch choices, one effect nobody knows and one broken entry
const node = (id, cost, type, perRank, more = {}) => ({ id, cost, maxRank: 1, rank: 0, effect: { type, perRank }, requires: [], links: [], ...more });
const glassTree = (nodes, more = {}) => ({ tree: 'production/glassworks', graph: false, productionBuildingId: 'g1', points: { available: 12 },
  specializations: [{ id: 'colour', branches: [{ id: 'clear' }, { id: 'brown' }], taken: null }, { id: 'shift', branches: [{ id: 'day' }, { id: 'night' }], taken: 'night' }],
  modifiers: ['cycle_time', 'yield', 'input_saving', 'operating_cost', 'upkeep'].map(effect => ({ effect, value: 0, uncapped: 0, cap: 3000 })),
  nodes: nodes || [node('hot_start', 1, 'cycle_time', 300, { maxRank: 3 }), node('melt_control', 2, 'yield', 1500, { requires: ['hot_start', 'clean_sand'] }), node('clean_sand', 1, 'input_saving', 400), node('clear_glass', 2, 'yield', 900, { branch: 'clear' }),
    node('night_furnace', 2, 'cycle_time', 900, { branch: 'night', drawback: { type: 'operating_cost', perRank: 500 } }), node('day_crew', 1, 'upkeep', 900, { branch: 'day' }), node('quantum_annealing', 1, 'resonance', 777), { id: 'half_a_skill', cost: 1 }], ...more });
const works = (tree = glassTree(), more) => read(glass(more), tree ? [tree] : [])[0];

test('a type the game does not have today: discovered and judged without any code for it', () => {
  const src = fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8');
  assert.ok(!/glass_?works|soda_ash|melt_control|hot_start/i.test(src), 'nothing in the script knows it');
  const b = works(), u = PLAN.upgradeQueue(world(b)), s = u.skills['glassworks 1'];
  assert.deepStrictEqual([b.key, b.recipe.inputs.map(x => x.good), b.tree.nodes.length], ['glassworks 1', ['sand', 'soda_ash'], 8]);
  assert.strictEqual(s.state, 'ready');
  const order = u.learn.flatMap(x => x.steps.map(n => n.id));
  assert.ok(order.indexOf('melt_control') > Math.max(order.indexOf('hot_start'), order.indexOf('clean_sand')) && order.indexOf('clean_sand') >= 0, 'requirements first: ' + order);
  assert.strictEqual(order.filter(x => x === 'hot_start').length, 3, 'every rank');
  assert.ok(order.includes('night_furnace') && !order.includes('day_crew'), 'its taken branch only');
  assert.ok(!order.includes('clear_glass') && s.choice.node === 'clear_glass', 'an open branch is the choice of the user');
  assert.deepStrictEqual(s.deferred.map(d => [d.node, d.why]), [['quantum_annealing', 'unknown effect resonance'], ['half_a_skill', 'its data is incomplete']]);
  const notes = PLAN.skillNotes(u).join('\n');
  assert.match(notes, /Glassworks 1: not judged Quantum annealing \(unknown effect resonance\), Half a skill/);
  assert.match(notes, /Glassworks 1: worth learning/);
  const lv = PLAN.upgradeQueue(world({ ...b, skillPoints: 0 }));
  assert.deepStrictEqual([lv.queue[0].keys, lv.queue[0].cost], [['glassworks 1'], 90000]);
  assert.deepStrictEqual(PLAN.typeCaps(PARSE.world('buildings', glass())), { glassworks: [1, 2] });
  assert.strictEqual(PLAN.capitalPlan({ cash: 200000, depots: [], buildings: [b], spent: 0, dayLimit: 6e5, queue: lv.queue, states: lv.states }).actions[0].depot, 'Glassworks 1');
});

test('its cargo decides the trucks: one we have no rig for is not carried, a known one is', () => {
  PLAN.learnCargo({ glass_bulk: 'bulk', soda_ash: 'powder', milk: 'liquid' });
  assert.deepStrictEqual(['glass_bulk', 'soda_ash', 'milk', 'gravel', 'timber'].map(PLAN.rigOfId), [true, false, false, true, true]);
});

test('effects: more output, less input and cheaper running are each worth something only where they help', () => {
  const only = (n, w) => PLAN.upgradeQueue(world(works(glassTree([n])), w)).skills['glassworks 1'];
  const out = only(node('a', 1, 'yield', 1000)), cost = only(node('a', 1, 'operating_cost', 1000)), upkeep = only(node('a', 1, 'upkeep', 1000));
  assert.deepStrictEqual([out.gain, out.raises], [Math.round(18 * 0.1 * 20 * 24 * 0.85), true]);
  assert.deepStrictEqual([cost.gain, cost.raises], [Math.round(80 * 24 * 0.1), false]);
  assert.strictEqual(upkeep.gain, 15);
  // saving input earns nothing while there is plenty, and becomes output where input is short
  const save = node('a', 1, 'input_saving', 1000);
  assert.strictEqual(only(save).state, 'blocked');
  const short = only(save, { feed: 0.8 });
  assert.deepStrictEqual([short.state, short.gain > 0.05 * 18 * 20 * 24 * 0.85], ['ready', true], JSON.stringify(short));
  // more speed is useless there
  assert.strictEqual(only(node('a', 1, 'cycle_time', 1000), { feed: 0.8 }).state, 'blocked');
  // a skill whose drawback outweighs it, and one the figures cannot price
  assert.strictEqual(only(node('a', 1, 'operating_cost', 100, { drawback: { type: 'yield', perRank: 1000 } })).state, 'blocked');
  assert.strictEqual(only(node('a', 1, 'stock_capacity', 1000)).state, 'blocked');
});

test('the limit of an effect counts: beyond it more points bring nothing', () => {
  const near = glassTree([node('a', 1, 'yield', 1000)]); near.modifiers[1] = { effect: 'yield', value: 3000, uncapped: 3200, cap: 3000 };
  const b = works(near); b.terms.mods.yield = 3000;
  assert.strictEqual(PLAN.upgradeQueue(world(b)).skills['glassworks 1'].state, 'blocked');
});

test('no buyer, no transport, no input: output is not bought with points, a certain saving still is', () => {
  const b = () => works(glassTree([node('fast', 1, 'cycle_time', 1000), node('lease', 2, 'upkeep', 1000)]));
  for (const [w, why] of [[{ buyer: 0 }, /buyer takes no more/], [{ lapSec: 1e6 }, /trucks/], [{ sell: false }, /no working route/], [{ bring: false }, /too little spare/]]) {
    const u = PLAN.upgradeQueue(world(b(), w)), ids = u.learn.flatMap(x => x.steps.map(n => n.id));
    assert.deepStrictEqual(ids, ['lease'], String(why));
    assert.match(u.states['glassworks 1'].why, why);
    assert.strictEqual(u.queue.length, 0);
  }
  // a buyer whose amount was not read yet: unknown, asked for, nothing spent on output
  const w = world(works(glassTree([node('fast', 1, 'cycle_time', 1000)]))); w.buyers = {};
  const u = PLAN.upgradeQueue(w);
  assert.deepStrictEqual([u.learn.length, u.skills['glassworks 1'].state, u.ask], [0, 'unknown', [50]]);
});

test('buildings without skills, without points, and with a tree not read or out of date', () => {
  const st = (b, w) => PLAN.upgradeQueue(world(b, w)).skills['glassworks 1'].state;
  assert.strictEqual(st(works(glassTree([]))), 'none');
  assert.strictEqual(st(works(glassTree(undefined, { points: { available: 0 } }), { skillPoints: 0 })), 'none');
  assert.strictEqual(st(works(null)), 'unread');
  assert.strictEqual(PLAN.upgradeQueue(world(works(null))).states['glassworks 1'].state, 'complement', 'read the tree before paying for a level');
  assert.strictEqual(st(works(undefined, { skillPoints: 5 })), 'unread', 'points were spent since');
  assert.strictEqual(st(works(glassTree([node('big', 20, 'yield', 1000)]))), 'save');
  const b = works(); b.terms.mods.cycle_time = 300;
  assert.strictEqual(st(b), 'unread', 'the building shows a skill the stored tree does not');
});

test('missing or malformed answers never approve anything and never throw', () => {
  for (const j of [null, 7, {}, { nodes: [] }]) assert.strictEqual(PARSE.skillTree(j), null);
  for (const j of [{ productionBuildingId: 'g1' }, glassTree(null, { points: null }), { ...glassTree(), nodes: 'x' }]) if (PARSE.skillTree(j)) {
    const u = PLAN.upgradeQueue(world(works({ ...j, productionBuildingId: 'g1', ...(j.nodes ? {} : { nodes: undefined }) })));
    assert.deepStrictEqual([u.learn.length, u.skills['glassworks 1'].state], [0, 'unknown']);
    assert.match(PLAN.skillNotes(u).join(), /Glassworks 1: skill points kept, the game/);
  }
  const why = (n, more) => PLAN.skillPaths(PARSE.skillTree(glassTree([n], more))).deferred[0].why;
  assert.match(why(node('a', 0, 'yield', 1)), /incomplete/);
  assert.match(why(node('a', 1, 'yield', NaN)), /incomplete/);
  assert.match(why(node('a', 1, 'yield', 1), { modifiers: undefined }), /limit for yield/);
  assert.match(why(node('a', 1, 'yield', 1, { branch: 'mystery' })), /branch mystery is unknown/);
  assert.match(why(node('a', 1, 'yield', 1, { requires: ['gone'] })), /does not list/);
  assert.match(why(node('a', 1, 'yield', 1, { reason: 'weather' })), /unknown reason: weather/);
  assert.match(why(node('a', 1, 'yield', 1, { reason: 'prerequisite_missing' })), /although its way looks open/);
  assert.match(why(node('a', 1, 'yield', 1, { drawback: { type: 'noise', perRank: 5 } })), /unknown effect noise/);
  const loop = [node('a', 1, 'yield', 1, { requires: ['b'] }), node('b', 1, 'yield', 1, { requires: ['a'] })];
  assert.strictEqual(PLAN.skillPaths(PARSE.skillTree(glassTree(loop))).paths.length, 0, 'a circle ends');
  // the building itself without figures: no level and no skill
  for (const more of [{ cycleTerms: null }, { nextLevel: null, cycleTerms: null }]) { const b = works(undefined, more), w = world(works()); w.buildings[0] = b; const u = PLAN.upgradeQueue(w); assert.deepStrictEqual([u.queue.length, u.learn.length], [0, 0]); }
});

test('an unknown skill is not walked through to reach a known one', () => {
  const g = glassTree([node('gate', 1, 'resonance', 1, { entry: true, links: ['prize'] }), node('prize', 1, 'yield', 2000)], { graph: true });
  assert.deepStrictEqual(PLAN.skillPaths(PARSE.skillTree(g)).deferred.map(d => d.node), ['gate', 'prize']);
});

test('a graph tree: the cheapest way in, the better one of two equals', () => {
  const n = [node('in', 1, 'yield', 100, { entry: true, links: ['dull', 'fine'] }), node('dull', 1, 'handling_time', 900, { links: ['top'] }), node('fine', 1, 'yield', 100, { links: ['top'] }), node('top', 1, 'yield', 2000)];
  const u = PLAN.upgradeQueue(world(works(glassTree(n, { graph: true }))));
  assert.deepStrictEqual(u.learn[0].steps.map(x => x.id), ['in', 'fine', 'top']);
});

test('two different types in one chain: skill with skill, skill with level, never counted twice', () => {
  // glassworks -> a second invented type that turns glass into windows; each at its limit because of the other
  const T = nodes => glassTree(nodes), g = works(T([node('fast', 1, 'cycle_time', 2000)])), w = world(g, { feed: 10 });
  const next = { ...copy({ ...g, tree: undefined }), key: 'window_factory 1', type: 'window_factory', id: 'w1', tree: { ...copy(g.tree), building: 'w1' }, recipe: { cycleSec: 1800, inputs: [{ good: 'glass', units: 9 }], outputs: [{ good: 'window', units: 9 }] } };
  next.terms = { ...g.terms, inputs: [{ good: 'glass', units: 9 }], outputs: [{ good: 'window', units: 9 }] };
  w.buildings.push(next);
  const sell = w.routes.find(r => r.number === 50); sell.stops = [stop('glassworks 1', ['collect']), stop('window_factory 1', ['supply'])];
  w.routes.push({ number: 60, kind: 'freight', lapSec: 600, goods: ['window'], stops: [stop('window_factory 1', ['collect']), stop('Town', ['sell'])], vehicles: [900] });
  w.vehicles.push({ num: 900, model: 'norrig_zugpferd', tractor: true, trailer: { body: 'tipper', cap: 300 } });
  w.prices.window = 40; w.buyers.Town.goods.window = { perHour: 1e4 };
  const alone = PLAN.upgradeLook(w);
  assert.deepStrictEqual([alone.skills['glassworks 1'].state, alone.skills['window_factory 1'].state], ['blocked', 'blocked']);
  const both = PLAN.upgradeQueue(w);
  assert.deepStrictEqual(both.learn.map(x => x.key).sort(), ['glassworks 1', 'window_factory 1'], 'learned together');
  // only one has points: its skill goes with the level of the other, and only the level is paid
  const mixed = { ...w, buildings: w.buildings.map(b => b.key === 'window_factory 1' ? { ...b, skillPoints: 0 } : b) }, m = PLAN.upgradeQueue(mixed);
  assert.strictEqual(m.learn.length, 0, 'not learned before the level it needs is under way');
  assert.deepStrictEqual([m.queue[0].keys, m.queue[0].skills.map(s => s.key), m.queue[0].cost], [['window_factory 1'], ['glassworks 1'], 90000]);
  const under = { ...mixed, buildings: mixed.buildings.map(b => b.key === 'window_factory 1' ? { ...b, construction: { toLevel: 2 } } : b) };
  assert.deepStrictEqual(PLAN.upgradeQueue(under).learn.map(x => x.key), ['glassworks 1'], 'with the works under way it is worth it alone');
  // the window buyer has room for a fifth of what both could add: the gain never exceeds what he pays for
  const tight = PLAN.upgradeQueue({ ...w, buyers: { Town: { at: NOW, goods: { window: { perHour: 18 * 1.2 } } } } }), sum = tight.learn.concat(tight.queue).reduce((n, x) => n + x.gain, 0);
  assert.ok(sum <= 18 * 0.2 * 40 * 24, 'sum ' + sum);
});

test('one ranking across types: a quarry level, a mill level, a dairy skill and a concrete plant level', () => {
  const parts = ['quarry', 'mill', 'dairy', 'concrete_plant'].map(t => ({ ...fresh(of(t), t === 'dairy' ? 7 : 0) })), all = { buildings: [], routes: [], vehicles: [], prices: {}, buyers: {}, now: NOW };
  parts.forEach((b, i) => {   // four separate chains side by side
    const w = world(b), k = i * 1000, ren = l => /^source /.test(l) ? l.replace('source', 'source_' + 'abcd'[i]) : l === 'Town' ? 'Town ' + i : l;
    all.buildings.push(...w.buildings.map(x => ({ ...x, key: ren(x.key) }))); all.vehicles.push(...w.vehicles.map(v => ({ ...v, num: v.num + k }))); Object.assign(all.prices, w.prices); all.buyers['Town ' + i] = w.buyers.Town;
    all.routes.push(...w.routes.map(r => ({ ...r, number: r.number + k, vehicles: r.vehicles.map(n => n + k), stops: r.stops.map(s => ({ ...s, label: ren(s.label) })) })));
  });
  const u = PLAN.upgradeQueue(all), rates = u.queue.map(x => x.gain / x.cost);
  assert.ok(u.learn.length && u.learn.every(x => x.key === 'dairy 1'), 'free points first');
  assert.deepStrictEqual(u.queue.map(x => x.keys[0].split(' ')[0]).sort(), ['concrete_plant', 'mill', 'quarry']);
  assert.deepStrictEqual(rates, rates.slice().sort((a, b) => b - a));
  assert.match(u.states['dairy 1'].why, /free skill points first/);
});

test('a skill is found on the page by its place, whatever it is called, and only while it can be learned', () => {
  const t = real.find(x => x.key === 'cement_works 1').tree, drawn = t.nodes.map(n => ({ label: 'Name of it, can be learned', x: n.x * 40, y: n.y * 40 }));
  t.nodes.forEach((n, i) => assert.strictEqual(PLAN.skillOnPage(t, n.id, drawn), i));
  assert.strictEqual(PLAN.skillOnPage(t, 'preheater_tower', drawn.map(d => ({ ...d, label: 'X, locked' }))), -1);
  assert.strictEqual(PLAN.skillOnPage(t, 'preheater_tower', drawn.map(d => ({ ...d, label: 'X, can be learned, picks a branch' }))), -1);
  assert.ok(PLAN.skillOnPage(t, 'preheater_tower', drawn.map(d => ({ ...d, label: 'X, can be learned, picks a branch' })), true) >= 0, 'the engine judged both branches');
  assert.strictEqual(PLAN.skillOnPage(t, 'preheater_tower', drawn.slice(1)), -1);
  assert.strictEqual(PLAN.skillOnPage(t, 'nothing', drawn), -1);
});

test('source guard: no list of building types or production skills is left in the script', () => {
  const src = fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8').split('\n').map(l => l.replace(/\/\/.*$/, ''));
  const names = ['quarry', 'concrete[ _]plant', 'farm', 'mill', 'dairy', 'forestry', 'sawmill', 'cement(?:[ _]works)?'].map(n => new RegExp('\\b' + n + '\\b', 'i'));
  const lists = src.filter(l => names.filter(r => r.test(l)).length >= 3);
  assert.deepStrictEqual(lists, []);
  assert.ok(!src.some(l => /milling_rhythm|Crusher tuning|crop_rotation|Felling plan/i.test(l)));
});

// the runtime step on a fake page: it clicks only what was judged, found by place, open and at the expected price
function page({ price = n => n.cost, state = () => 'can be learned', allow = { skills: ['Glassworks 1'] }, may = () => true, skillPause = async () => true } = {}) {
  const src = fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r/g, ''), i = src.indexOf('  async function learnPlanned('), code = src.slice(i, src.indexOf('\n  }\n', i) + 4);
  const tree = { ...PARSE.skillTree(glassTree([node('one', 1, 'yield', 500, { x: -3, y: 0 }), node('two', 2, 'yield', 500, { x: 6, y: 2 })])), at: 2 }, clicked = []; let open = null; const done = new Set();
  const nodes = tree.nodes.map(n => ({ getAttribute: a => a === 'transform' ? 'translate(' + n.x * 40 + ' ' + n.y * 40 + ')' : 'Label ' + n.id + ', ' + (done.has(n.id) ? 'learned' : state(n)), dispatchEvent: () => { open = n; } }));
  class Abort extends Error {}
  const env = { may, skillPause, skillsAsked: false, chainInput: () => ({ buildings: [], routes: [], vehicles: [] }), skillWork: PLAN.skillWork, permits: () => PLAN.permitsOf(allow), trees: { g1: tree }, skillNodes: () => nodes, chainLook: () => ({ learn: [{ key: 'glassworks 1', steps: [tree.nodes[0]] }, { key: 'other 1', steps: [] }, { key: 'glassworks 1', steps: [tree.nodes[1]] }], skills: { 'glassworks 1': { state: 'ready' } } }), upgradeSkip: () => [], skillOnPage: PLAN.skillOnPage, placeName: x => x, nap: async () => {}, log() {}, MouseEvent: class {},
    waitFor: async f => f(), need: (x, why) => { if (!x) throw new Abort(why); return x; }, txt: x => x.text, document: { querySelectorAll: () => open ? [{ text: 'Learn · ' + price(open) + ' point' + (price(open) > 1 ? 's' : '') }] : [] }, click: async f => { if (!f()) return false; clicked.push(open.id); done.add(open.id); return true; } };
  return { clicked, run: async () => { const did = []; await new Function(...Object.keys(env), code + '\nreturn learnPlanned;')(...Object.values(env))({ id: 'g1', key: 'glassworks 1', since: 1 }, 'Glassworks 1', did); return did; } };
}
test('learning on the page: the whole plan of the building in order, nothing else', async () => {
  const p = page(); assert.deepStrictEqual(await p.run(), ['Glassworks 1: learned Label one', 'Glassworks 1: learned Label two']); assert.deepStrictEqual(p.clicked, ['one', 'two']);
  const dear = page({ price: () => 9 }); await assert.rejects(dear.run(), /cannot learn/); assert.deepStrictEqual(dear.clicked, []);
  const shut = page({ state: () => 'locked' }); assert.match((await shut.run())[0], /points kept/); assert.deepStrictEqual(shut.clicked, []);
  // v0.58.1: not allowed, switched off half way, no room in the request budget
  for (const allow of [null, { skills: ['Mill 3'] }, { invest: true, repay: true }]) { const no = page({ allow }); assert.match((await no.run())[0], /not allowed/); assert.deepStrictEqual(no.clicked, []); }
  let asked = 0; const off = page({ may: () => ++asked < 2 }); assert.match((await off.run())[1], /switched off/); assert.deepStrictEqual(off.clicked, ['one']);
  let pages = 0; const full = page({ skillPause: async () => ++pages < 2 }); assert.match((await full.run())[1], /budget is used up/); assert.deepStrictEqual(full.clicked, ['one']);
});

test('unread trees: a few a pass, those that hold a level back first', () => {
  const skills = Object.fromEntries([...Array(9).keys()].map(i => ['x ' + i, { state: i === 0 ? 'none' : 'unread' }]));
  assert.deepStrictEqual(PLAN.treesToRead({ skills, states: { 'x 8': { held: true } } }), ['x 8', 'x 1', 'x 2', 'x 3', 'x 4', 'x 5']);
});
