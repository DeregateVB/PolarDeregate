// v0.58.1: what may be spent is off by default; unknown is never a reason to repay; skills wait for their whole chain; skill pages and depots are checked first.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { PLAN, PARSE } = require('../polarlogix-dispatch-advisor.user.js');
const src = fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r/g, '');
const fn = name => { const i = src.indexOf('  async function ' + name + '('); assert.ok(i > 0, name); return src.slice(i, src.indexOf('\n  }\n', i) + 4); };
const run = (name, env) => vm.runInContext(fn(name) + '; ' + name, vm.createContext(env));
const H = 36e5, NOW = 1e12;

// ---------------------------------------------------------------- permissions
test('permissions: everything is off unless exactly it was switched on; damaged settings are off', () => {
  const off = { skills: false, invest: false, repay: false };
  for (const x of [undefined, null, {}, 'yes', [], { skills: 'true', invest: 1, repay: 'on' }, { skills: [] }, { skills: [3, ''] }, { all: true }]) assert.deepStrictEqual(PLAN.permitsOf(x), off, JSON.stringify(x));
  for (const k of PLAN.PERMITS) { const p = PLAN.permitsOf({ [k]: true }); for (const o of PLAN.PERMITS) assert.strictEqual(PLAN.permitted(p, o, 'Mill 3'), o === k, k + ' says nothing about ' + o); }
  assert.strictEqual(PLAN.permitted(PLAN.permitsOf({ skills: true, invest: true, repay: true }), 'coins', 'x'), false);
});
test('permissions: skills for one building; depots and HQ are not judged by earnings and need their name', () => {
  const one = PLAN.permitsOf({ skills: ['Mill 3'] }), all = PLAN.permitsOf({ skills: true });
  assert.ok(PLAN.permitted(one, 'skills', 'mill 3')); assert.ok(!PLAN.permitted(one, 'skills', 'mill 4')); assert.ok(!PLAN.permitted(one, 'skills', 'Depot 3', false));
  assert.ok(PLAN.permitted(PLAN.permitsOf({ skills: ['Cement works 1'] }), 'skills', 'cement_works 1'));
  assert.ok(PLAN.permitted(all, 'skills', 'mill 4')); assert.ok(!PLAN.permitted(all, 'skills', 'Depot 3', false)); assert.ok(PLAN.permitted(PLAN.permitsOf({ skills: ['Depot 3'] }), 'skills', 'Depot 3', false));
});
test('permissions: every click that spends asks again, and nothing is clicked when it is off', async () => {
  const boom = () => { throw new Error('touched the page'); }, asked = [];
  class Abort extends Error {}
  const env = { may: w => { asked.push(w); return false; }, need: (x, why) => { if (!x) throw new Abort(why); return x; }, Abort, document: { querySelector: boom, querySelectorAll: boom }, click: boom, waitFor: boom, toMap: boom, load: boom, save: boom, FINANCE: { minLoan: 1000 }, log() {} };
  assert.strictEqual(await run('buyClick', env)(boom, 1), false); assert.strictEqual(await run('capitalClick', env)(boom, 1), false);
  await assert.rejects(run('borrow', env)(5000), /not allowed/); await assert.rejects(run('repay', env)(5000), /not allowed/); await run('repayStep', env)([], null);
  assert.deepStrictEqual(asked, ['invest', 'invest', 'invest', 'repay', 'repay']);
  const did = []; await run('learnHere', { ...env, need: x => x, waitFor: async () => true })('depot', 'Depot 1', did); assert.deepStrictEqual(did, ['Depot 1: learning is not allowed for it']);
});
test('permissions: they are not part of the backup, so a new browser starts with all of them off', () => {
  const i = src.indexOf('const HISTORY = {'); assert.doesNotMatch(src.slice(i, src.indexOf('};', i)), /'permits'|'repayQuiet'/);
});
test('permissions: the routes button buys no truck without investments; what it wanted keeps its price', async () => {
  const saved = {}, notes = [], boom = () => { throw new Error('bought'); };
  const n = await run('buyRigs', { may: () => false, save: (k, v) => { saved[k] = JSON.parse(JSON.stringify(v)); }, RIGS: { box: { cost: 7500 } }, need: boom, guardedBuy: boom })([{ name: 'Mill 1', rig: 'box' }], notes);
  assert.strictEqual(n, 0); assert.match(notes[0], /not allowed/); assert.deepStrictEqual(saved.rigWaits.map(x => [x.what, x.cost]), [['truck for Mill 1', 7500]]);
});

test('switches: exactly the named ones are on afterwards, the Director included', () => {
  const line = src.match(/\n    switches: (o => \{.*\}),\n/)[1];
  for (const [start, want] of [[{ director: true, jobs: true, recurring: true, bus: true, routes: true }, { jobs: true }], [{}, { jobs: true }], [{}, { director: true, jobs: true }], [{ jobs: true }, {}]]) {
    const env = { runDirector: !!start.director, runDay: !!start.jobs, runNight: !!start.recurring, runBus: !!start.bus, runGoods: !!start.routes }, ctx = vm.createContext(env);
    vm.runInContext('const setDay = v => { runDay = v; }, setNight = v => { runNight = v; }, setBus = v => { runBus = v; }, setGoods = v => { runGoods = v; }, setDirector = v => { runDirector = v; setDay(v); setNight(v); setBus(v); setGoods(v); }', ctx);
    vm.runInContext('(' + line + ')', ctx)(want);
    assert.deepStrictEqual([env.runDirector, env.runDay, env.runNight, env.runBus, env.runGoods], ['director', 'jobs', 'recurring', 'bus', 'routes'].map(k => !!want[k]), JSON.stringify(want));
  }
});

// ---------------------------------------------------------------- repayment
const money = { cash: 317000, open: 2100000, rate: 0.015, opCostPerDay: 251000, depots: [], now: NOW }, fine = { look: { skills: {}, states: {}, ask: [] }, idle: 4, depots: [], profit: 8e5, bank: { open: 1 } };
test('repayment: the live case of Dec 22 (nothing selected because nothing was read) repays nothing', () => {
  const look = { skills: { 'mill 3': { state: 'unread' } }, states: { 'farm 1': { state: 'unknown' } }, ask: [72] }, unknown = PLAN.capitalUnknown({ ...fine, look, idle: null, profit: 0, bank: null });
  assert.deepStrictEqual(unknown.length, 6, unknown.join(' | '));
  const p = PLAN.repayPlan({ ...money, evidence: { unknown, since: NOW - 99 * H } }); assert.strictEqual(p.amount, 0); assert.match(p.why, /not all investments are known: the skill trees of Mill 3/);
});
test('repayment: each single gap is enough to keep the cash; a missing evaluation too', () => {
  assert.deepStrictEqual(PLAN.capitalUnknown(fine), []);
  for (const x of [{ look: null }, { look: { ...fine.look, ask: [3] } }, { look: { ...fine.look, skills: { a: { state: 'unread' } } } }, { look: { ...fine.look, states: { a: { state: 'unknown' } } } }, { idle: null }, { depots: null }, { depots: [{ mode: 'freight' }] }, { profit: 0 }, { bank: null }]) assert.strictEqual(PLAN.capitalUnknown({ ...fine, ...x }).length, 1, JSON.stringify(x));
  assert.match(PLAN.repayPlan(money).why, /not evaluated/);
});
test('repayment: one quiet pass proves nothing; a purchase, an unknown or a gap starts the count again', () => {
  const step = (prev, h, more) => PLAN.repayEvidence(prev, { unknown: [], bought: false, ...more }, NOW + h * H), pay = (e, h) => PLAN.repayPlan({ ...money, evidence: e, now: NOW + h * H }).amount;
  let e = step(null, 0); assert.strictEqual(pay(e, 0), 0);
  for (let h = 0.5; h <= 5.5; h += 0.5) { e = step(e, h); assert.strictEqual(pay(e, h), 0, h + ' h'); }
  const full = step(e, 6); assert.ok(pay(full, 6) > 0, 'known, quiet for 6 h: surplus repays');
  for (const more of [{ bought: true }, { unknown: ['x'] }]) { const x = step(e, 6, more); assert.strictEqual(pay(x, 6), 0); assert.strictEqual(pay(step(x, 6.5), 6.5), 0); }
  assert.strictEqual(pay(step(e, 9), 9), 0, 'PC off in between: nothing was looked at');
});

// ---------------------------------------------------------------- skills
const G = (good, units) => [{ good, units }], stop = (label, actions) => ({ label, actions });
const node = (id, cost, type, bp, more) => ({ id, rank: 0, max: 1, cost, reason: null, links: [], requires: [], effect: { type, bp }, ...more });
const tree = (nodes, forks = []) => ({ free: 9, graph: false, nodes, forks, mods: Object.fromEntries(['cycle_time', 'yield', 'input_saving', 'operating_cost', 'upkeep'].map(t => [t, { value: 0, cap: 5000 }])) });
const b = (key, inputs, outputs, nodes, more) => ({ key, type: key.split(' ')[0], level: 3, next: null, upkeepEur: 100, skillPoints: 9, stock: [], tree: nodes && (nodes.free ? nodes : tree(nodes)), recipe: { cycleSec: 3600, inputs, outputs }, terms: { batch: 1, sec: 3600, cost: 50, inputs, outputs }, ...more });
const speed = (id = 'speed', cost = 2) => node(id, cost, 'cycle_time', 1000), cheap = node('cheap', 1, 'operating_cost', 1000);
const semi = num => ({ num, model: 'norrig_zugpferd', tractor: true, trailer: { body: 'tipper', cap: 60 } }), box = num => ({ num, model: 'stoltra_cityliner' });
const chain = (farm, mill, n = 1) => ({ buildings: [farm, mill], routes: [{ number: 10 * n, kind: 'freight', goods: ['grain'], lapSec: 1200, stops: [stop(farm.key, ['collect']), stop(mill.key, ['supply'])], vehicles: [10 * n] }, { number: 10 * n + 1, kind: 'freight', goods: ['flour'], lapSec: 1200, stops: [stop(mill.key, ['collect']), stop('Town ' + n, ['sell'])], vehicles: [10 * n + 1] }], vehicles: [semi(10 * n), box(10 * n + 1)] });
const world = (parts, buyer = 100) => ({ buildings: parts.flatMap(p => p.buildings), routes: parts.flatMap(p => p.routes), vehicles: parts.flatMap(p => p.vehicles), prices: { Flour: 25 }, now: NOW, buyers: buyer === null ? {} : Object.fromEntries(parts.map((p, i) => ['Town ' + (i + 1), { at: NOW, goods: { flour: { perHour: buyer } } }])) });
const pair = (n = 1, farmTree = [cheap], millTree = [speed(), cheap]) => chain(b('farm ' + n, [], G('grain', 50), farmTree), b('mill ' + n, G('grain', 30), G('flour', 24), millTree), n);
const all = PLAN.permitsOf({ skills: true }), work = (w, p = all) => PLAN.skillWork(PLAN.upgradeQueue(w), w, p);

test('skills: what adds output of unknown worth keeps the points; small savings do not spend them first', () => {
  const blind = PLAN.upgradeQueue(world([pair()], null));
  assert.deepStrictEqual(blind.learn.filter(x => x.key === 'mill 1'), []); assert.strictEqual(blind.skills['mill 1'].state, 'unknown'); assert.deepStrictEqual(blind.ask, [11]);
  const seen = PLAN.upgradeQueue(world([pair()])); assert.strictEqual(seen.learn[0].key, 'mill 1'); assert.deepStrictEqual(seen.learn[0].steps.map(n => n.id), ['speed'], 'best use of the points first');
});
test('skills: a partly discovered chain learns nothing; the missing tree is read first; another chain is free to go on', () => {
  const w = world([pair(1), pair(2)]); w.buildings.find(x => x.key === 'farm 1').tree = undefined; w.buildings.find(x => x.key === 'farm 1').skillPoints = 3;
  const r = work(w); assert.deepStrictEqual(r.read, ['farm 1']); assert.match(r.waits['mill 1'], /Farm 1 in its chain was not read/); assert.deepStrictEqual([...r.learn].sort(), ['farm 2', 'mill 2']);
});
test('skills: an unread buyer anywhere in the chain holds the chain', () => {
  const r = work(world([pair()], null)); assert.deepStrictEqual(r.learn, []); assert.ok(Object.values(r.waits).every(x => /buyer of route 11/.test(x)), JSON.stringify(r.waits));
});
test('skills: only the permitted building learns, its chain is read first, and without any permission nothing is even opened', () => {
  const w = world([pair(1), pair(2)]), one = PLAN.permitsOf({ skills: ['Mill 2'] });
  assert.deepStrictEqual(work(w, one).learn, ['mill 2']); assert.match(work(w, one).waits['mill 1'], /not allowed/);
  const dark = world([pair(1), pair(2)]); for (const x of dark.buildings) x.tree = undefined;
  assert.deepStrictEqual(work(dark, one).read, ['farm 2', 'mill 2']); assert.deepStrictEqual(work(dark, PLAN.permitsOf({ skills: ['Mill 2'], invest: true })).read, ['farm 2', 'mill 2', 'farm 1', 'mill 1'], 'money needs all of them'); assert.deepStrictEqual(work(dark, PLAN.permitsOf()), { read: [], learn: [], waits: {} });
});
test('skills: chains that share a truck or a buyer are one', () => {
  const w = world([pair(1), pair(2)]), keys = x => [...PLAN.chainOf('mill 1', x).keys].sort();
  assert.deepStrictEqual(keys(w), ['farm 1', 'mill 1']);
  const shop = { ...w, routes: w.routes.map(r => r.number === 21 ? { ...r, stops: [r.stops[0], stop('Town 1', ['sell'])] } : r) }, truck = { ...w, routes: w.routes.map(r => r.number === 21 ? { ...r, vehicles: [11] } : r) };
  for (const x of [shop, truck]) assert.deepStrictEqual(keys(x), ['farm 1', 'farm 2', 'mill 1', 'mill 2']);
});
test('skills: two mills compete for one buyer: the better one gets the demand, it is not promised twice', () => {
  const p = [pair(1, [], [speed('a', 1)]), pair(2, [], [speed('b', 3)])], w = world(p); p[1].routes[1].stops[1] = stop('Town 1', ['sell']); w.routes = p.flatMap(x => x.routes);
  const want = need => { w.buyers = { 'Town 1': { at: NOW, goods: { flour: { perHour: 48 + need } } } }; return PLAN.upgradeQueue(w).learn.map(x => x.key); };
  assert.deepStrictEqual(want(6), ['mill 1', 'mill 2']); assert.deepStrictEqual(want(3), ['mill 1']);
});
test('skills: a branch worth more a point keeps the points it needs for the user\'s pick', () => {
  const forks = [{ branches: ['x', 'y'], taken: null }], t = () => ({ ...tree([node('big', 9, 'cycle_time', 4000, { branch: 'x' }), cheap], forks), free: 9 });
  const w = world([chain(b('farm 1', [], G('grain', 90), []), b('mill 1', G('grain', 30), G('flour', 24), t()))]), s = PLAN.upgradeQueue(w);
  assert.deepStrictEqual(s.learn, []); assert.strictEqual(s.skills['mill 1'].state, 'choice'); assert.strictEqual(s.skills['mill 1'].choice.node, 'big');
  w.buildings[1].skillPoints = 10; w.buildings[1].tree.free = 10; assert.deepStrictEqual(PLAN.upgradeQueue(w).learn.map(x => x.node), ['cheap'], 'with a point to spare both are possible');
});

// ---------------------------------------------------------------- skill pages and the request budget
test('skill pages: only with room for the whole page in the minute and in the last 10 s, and not while the server refuses', () => {
  const at = (n, ago) => Array.from({ length: n }, () => NOW - ago), wait = (r, h = []) => PLAN.skillPageWait(r, h, NOW);
  assert.strictEqual(wait(at(90, 1000)), 0); assert.ok(wait(at(100, 1000)) > 8000, 'two pages in 10 s are enough'); assert.strictEqual(wait(at(100, 11000)), 0);
  assert.ok(wait(at(250, 30000)) >= 29000, 'the minute is full: the page would not fit'); assert.ok(wait([], [NOW - 1000]) >= 18000);
  // replay of Dec 22: pages of 48 requests, one after the other: never near the 232 in 10 s that were refused
  let t = NOW, r = [], most = 0; for (let i = 0; i < 17; i++) { t += PLAN.skillPageWait(r, [], t); for (let k = 0; k < 48; k++) r.push(t + k * 25); t += 1200; most = Math.max(most, ...r.map(x => r.filter(y => y > x - 10000 && y <= x).length)); }
  assert.ok(most <= 150, String(most));
});
test('skill pages: 43 equal reads are one request, a refusal is shared too, a write or time asks again, an abandoned one is asked by the next', async () => {
  let now = 0, sent = 0, answer = async () => ({ status: 200, clone() { return { ...this }; } });
  const s = PLAN.sharedReads(() => now, 2000), ask = k => s.get(k, () => { sent++; return answer(); });
  const got = [...Array(43)].map(() => ask('m3')); assert.deepStrictEqual([sent, got.filter(x => x.first).length], [1, 1]); assert.strictEqual((await Promise.all(got.map(x => x.answer))).filter(r => r.status === 200).length, 43);
  now = 1999; ask('m3'); assert.strictEqual(sent, 1); now = 2000; await ask('m3').answer; assert.strictEqual(sent, 2); s.clear(); await ask('m3').answer; assert.strictEqual(sent, 3, 'after a skill was learned'); ask('m4'); assert.strictEqual(sent, 4, 'another building');
  answer = async () => ({ status: 429, clone() { return this; } }); s.clear(); sent = 0; for (let i = 0; i < 20; i++) assert.strictEqual((await ask('m3').answer).status, 429); assert.strictEqual(sent, 1, 'its retries do not multiply');
  let n = 0; answer = () => ++n === 1 ? Promise.reject(new Error('page left')) : Promise.resolve({ status: 200, clone() { return this; } }); s.clear(); const a = ask('m5'), c = ask('m5'), d = ask('m5');
  await assert.rejects(a.answer); assert.deepStrictEqual([(await c.answer).status, (await d.answer).status, n], [200, 200, 2]);
});
test('skill pages: the page\'s own fetch - equal tree reads count and go out once, everything else is untouched, learning makes the next read fresh', async () => {
  const out = [], reqs = [], saves = [], w = { fetch: async (u, o) => { out.push((o && o.method || 'GET') + ' ' + u); return { status: 200, clone() { return this; }, json: async () => ({}) }; } };
  const i = src.indexOf('  const nativeFetch = window.fetch;'), code = src.slice(i, src.indexOf('\n  };\n', i) + 5);
  vm.runInContext(code, vm.createContext({ window: w, Date, String, PARSE: { ...PARSE, treeUrl: PARSE.treeUrl, skillTree: () => ({ building: 'm3' }), worldKind: () => null }, sharedReads: PLAN.sharedReads, trees: {}, save: k => saves.push(k), load: (k, d) => d, replies: [], depotSnap: null }));
  const url = '/api/production-buildings/m3/skills', all = await Promise.all([...Array(43)].map(() => w.fetch(url))); assert.ok(all.every(r => r.status === 200)); assert.deepStrictEqual(out, ['GET ' + url]);
  await Promise.all([w.fetch('/api/company'), w.fetch('/api/company')]); assert.strictEqual(out.length, 3);
  await w.fetch(url + '/one', { method: 'POST' }); await w.fetch(url); await new Promise(r => setTimeout(r, 5)); assert.strictEqual(out.filter(x => x === 'GET ' + url).length, 2); assert.strictEqual(saves.filter(k => k === 'trees').length, 2);
});
test('skill pages: with the budget used up the pass opens nothing and asks to go on later', async () => {
  const opened = [], env = { may: (w, n, j) => j !== false, buildingsList: async () => {}, panel: () => ({ innerText: '' }), PARSE: { production: () => [{ name: 'Mill 1' }, { name: 'Mill 2' }] }, kindOfName: () => 'production', planPrints: () => 1, SKILL_ORDER: {}, load: (k, d) => k === 'keptPlan' ? 1 : d, save() {}, chainInput: () => ({}), upgradeSkip: () => [], upgradeQueue: () => ({}), skillWork: () => ({ read: ['mill 1', 'mill 2'], learn: [], waits: {} }), permits: () => ({}), world: { buildings: { data: { buildings: [] } } },
    skillTargets: o => ({ list: o, hq: true }), fresh_: () => null, buildingKey: n => n.toLowerCase(), hits429: [], skillPause: async () => false, gate: async n => opened.push(n), need: x => x, skillsAsked: false };
  const did = []; await run('learnSkills', env)(did); assert.deepStrictEqual(opened, []); assert.match(did.join(), /budget is used up, Mill 1/); assert.strictEqual(vm.runInContext('skillsAsked', env), true);
});

// ---------------------------------------------------------------- depots
const depot8 = (level, used = 0) => ({ mode: 'freight', number: 8, level, slots: level === 1 ? 6 : 8, used, parks: level === 1 ? ['van'] : ['van', 'box_truck'], next: level === 1 ? { level: 2, slots: 8, costEur: 7500, parks: ['van', 'box_truck'] } : null });
const buy = (d, more) => PLAN.capitalPlan({ cash: 5e5, depots: [d], idle: 0, dayLimit: 6e5, ...more });
test('depots: no box truck for a depot that parks only vans (Depot 8, level 1); from level 2 it is one', () => {
  const small = buy(depot8(1)); assert.deepStrictEqual(small.actions.filter(a => a.kind === 'vehicle'), []); assert.match(small.skipped[0].why, /does not park this vehicle at level 1/);
  assert.deepStrictEqual(small.actions.map(a => [a.kind, a.level]), [['upgrade', 2]], 'its empty places are of no use, the level that opens them is'); assert.strictEqual(buy({ ...depot8(1), construction: { toLevel: 2 } }).actions.length, 0);
  assert.strictEqual(buy(depot8(2)).actions.length, 3);
});
test('depots: unknown parking, now or after the next level, buys nothing', () => {
  for (const parks of [undefined, null, []]) { assert.strictEqual(buy({ ...depot8(2), parks }).actions.length, 0); const d = depot8(2, 8); assert.strictEqual(buy({ ...d, next: { level: 3, slots: 9, costEur: 9000, parks } }).actions.length, 0); }
});
test('depots: the parking of the next level comes from the game; works that open places reserve for all of them', () => {
  const raw = [...fs.readFileSync(path.join(__dirname, '../fixtures/api-depots.json'), 'utf8').matchAll(/"nextLevel":\{/g)]; assert.ok(raw.length);
  const d = PARSE.world('depots', JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/api-depots.json'), 'utf8'))).depots.find(x => x.next); assert.ok(d.next.parks.includes('box_truck') || d.mode !== 'freight');
  const p = PLAN.repayPlan({ ...money, depots: [{ ...depot8(1), construction: { dueAt: NOW + H } }] }); assert.strictEqual(p.parts.find(x => /vehicles for depot 8/.test(x.what)).eur, 8 * 7500, 'level 2 parks no semi');
});
test('depots: the depot page itself has the last word before the shop opens', async () => {
  class Abort extends Error {}
  const env = parks => ({ RIGS: {}, document: { body: {}, querySelector: () => null, querySelectorAll: () => [] }, openPlace: async () => {}, panel: () => ({ innerText: 'x' }), PARSE: { depotInfo: () => ({ parks }) }, waitFor: async f => f(), need: (x, why) => { if (!x) throw new Abort(why); return x; }, buyClick: async () => { throw new Error('shop opened'); }, txt: x => x });
  await assert.rejects(run('buyRig', env(['Van']))({ parks: 'Box truck' }, 8, 'Depot 8'), /does not park a Box truck/); await assert.rejects(run('buyRig', env(['Van', 'Box truck']))({ parks: 'Box truck' }, 8, 'Depot 8'), /shop opened/);
});
