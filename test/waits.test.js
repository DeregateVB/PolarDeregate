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

test('planner queue: no duplicates; a finished job leaves, a failed one stays for three tries; later additions stay', () => {
  const q = PLAN.queueAdd(PLAN.queueAdd([], ['a', 'a']), ['a', 'b']);
  assert.deepStrictEqual(q.map(x => x.name), ['a', 'b']);
  assert.deepStrictEqual(PLAN.queueAfter(q, ['a'], true).map(x => x.name), ['b']);
  let f = q;
  f = PLAN.queueAfter(f, ['a'], false); assert.strictEqual(f.length, 2);
  f = PLAN.queueAfter(PLAN.queueAfter(f, ['a'], false), ['a'], false); assert.deepStrictEqual(f.map(x => x.name), ['b']);
});
test('skills: only trees of a changed plan are reopened', () => {
  const kept = { 'Depot 1': 3, 'Mill 1': 4, 'Sawmill 1': 4, HQ: 2 };
  const now = PLAN.planPrints({ depot: ['a'], mill: ['b'], hq: ['c'] });
  assert.deepStrictEqual(PLAN.keptAfter(kept, null, now), { 'Depot 1': 3, 'Sawmill 1': 4, HQ: 2 });
  assert.deepStrictEqual(PLAN.keptAfter(kept, now, now), kept);
  assert.deepStrictEqual(PLAN.keptAfter(kept, { ...now, depot: 'x' }, now), { 'Mill 1': 4, 'Sawmill 1': 4, HQ: 2 });
});
test('skills: a producer whose output is not taken keeps its points', () => {
  const full = [{ building: 'farm 1', cause: 'next building cannot take more' }, { building: 'forestry 3', cause: 'no working route' }];
  assert.ok(PLAN.skillHold('farm', 'Farm 1', full));
  assert.ok(!PLAN.skillHold('forestry', 'Forestry 3', full));
  assert.ok(!PLAN.skillHold('mill', 'Mill 1', full));
});
test('dueToKeep: a stopped copy keeps the due time of the pass it finished, never over a later one', () => {
  const now = 1000, mine = { bus: 5, goods: 4000, capital: 7 };
  assert.deepStrictEqual(PLAN.dueToKeep({ bus: 1, goods: 0, capital: 2 }, mine, now, false), mine);
  assert.deepStrictEqual(PLAN.dueToKeep({ bus: 1, goods: 0, capital: 2 }, mine, now, true), { bus: 1, goods: 4000, capital: 2 });
  assert.strictEqual(PLAN.dueToKeep({ goods: 9000 }, mine, now, true), null, 'a newer copy has set a later time');
  assert.strictEqual(PLAN.dueToKeep({ goods: 0 }, { ...mine, goods: 500 }, now, true), null, 'a time already past is not kept');
});

test('plannerHold: names why a due or queued pass is not running', () => {
  const on = { runGoods: true, queued: true, due: false, onContracts: true, budgetMs: 0 };
  assert.strictEqual(PLAN.plannerHold(on), null);
  assert.match(PLAN.plannerHold({ ...on, budgetMs: 12400 }), /budget.*13 s/);
  assert.match(PLAN.plannerHold({ ...on, onContracts: false }), /contracts page/);
  assert.strictEqual(PLAN.plannerHold({ ...on, queued: false }), null, 'nothing waits');
  assert.strictEqual(PLAN.plannerHold({ ...on, runGoods: false, budgetMs: 5 }), null);
});

test('backupHold: only an empty browser without a reachable backup is held, and only for ten minutes', () => {
  const t0 = 1e9, ten = 10 * 60000;
  assert.strictEqual(PLAN.backupHold(false, true, t0, t0 + 1000), true);
  assert.strictEqual(PLAN.backupHold(false, true, t0, t0 + ten), false, 'then it goes on without the backup');
  assert.strictEqual(PLAN.backupHold(true, true, t0, t0 + 1000), false, 'backup read');
  assert.strictEqual(PLAN.backupHold(false, false, t0, t0 + 1000), false, 'a browser with its own history is not held (the local state is the newest)');
});
test('plannerStarved: planner work that waited two minutes makes the jobs yield; fresh or unset work does not', () => {
  assert.strictEqual(PLAN.plannerStarved(0, 5e5), false);
  assert.strictEqual(PLAN.plannerStarved(1000, 1000 + 119999), false);
  assert.strictEqual(PLAN.plannerStarved(1000, 1000 + 120000), true);
});
test('step: the hold and the starvation guard sit where they must (source order)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const hold = src.indexOf('backupHold(histOk, histWasEmpty, bootAt'), first = src.indexOf('if (runDirector && recipeAsked'), jobs = src.indexOf('await jobsStep();   // v0.44.0'), guard = src.indexOf("await room('plan'); }"), night = src.indexOf('if (runNight) await night(false)');
  assert.ok(hold > 0 && hold < first && first < jobs, 'the hold comes before every Director action and before the normal jobs step');
  assert.ok(jobs < guard && guard < night);
});

test('burstMore: a jobs turn goes on only while steps send jobs and for at most 60 s', () => {
  assert.strictEqual(PLAN.burstMore(0, 10000, true), true);
  assert.strictEqual(PLAN.burstMore(0, 10000, false), false);
  assert.strictEqual(PLAN.burstMore(0, 60000, true), false);
  assert.strictEqual(PLAN.burstMore(0, 59999, true), true);
});

test('idleHaulers: counted only up to the most trucks one route takes, so a job sent while many rigs idle does not change the memo key', () => {
  const v = n => Array.from({ length: n }, (_, i) => ({ num: i + 1, model: 'stoltra_cityliner', onJob: false }));
  assert.strictEqual(PLAN.idleHaulers([{ vehicles: v(9) }], [], 'box'), 6);
  assert.strictEqual(PLAN.idleHaulers([{ vehicles: v(8) }], [], 'box'), 6);
  assert.strictEqual(PLAN.idleHaulers([{ vehicles: v(3) }], [], 'box'), 3);
  assert.strictEqual(PLAN.idleHaulers([{ vehicles: v(0) }], [], 'box'), 0);
});

test('busFirst: the bus check yields only to a due full goods pass that has waited too long', () => {
  assert.strictEqual(PLAN.busFirst({ runGoods: true, goodsDue: true, starved: true }), false);
  assert.strictEqual(PLAN.busFirst({ runGoods: true, goodsDue: false, starved: true }), true);
  assert.strictEqual(PLAN.busFirst({ runGoods: true, goodsDue: true, starved: false }), true);
  assert.strictEqual(PLAN.busFirst({ runGoods: false, goodsDue: true, starved: true }), true);
});

test('memoUsable: only an entry with both lists can be reused', () => {
  assert.strictEqual(PLAN.memoUsable({ taken: [], reserve: [] }), true);
  assert.strictEqual(PLAN.memoUsable({ taken: [] }), false);
  assert.strictEqual(PLAN.memoUsable({ taken: 'x', reserve: [] }), false);
  assert.strictEqual(PLAN.memoUsable(undefined), false);
});
test('idleHaulers: the cap sits exactly at six (6 and 7 idle rigs give the same key part, 5 and 6 do not)', () => {
  const v = n => Array.from({ length: n }, (_, i) => ({ num: i + 1, model: 'stoltra_cityliner', onJob: false }));
  const k = n => PLAN.idleHaulers([{ vehicles: v(n) }], [], 'box');
  assert.strictEqual(k(6), k(7));
  assert.notStrictEqual(k(5), k(6));
});
