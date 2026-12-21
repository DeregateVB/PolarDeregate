// v0.55.0: interruption safety. A "crash" throws and, like a closed browser, nothing is written after it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { PLAN, PARSE } = require('../polarlogix-dispatch-advisor.user.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r\n/g, '\n');
const HOUR = 36e5;

// one browser, one backup server; sync is the real merge
function pc() {
  const w = { local: {}, server: {}, dead: false, offline: false, full: false, now: 100 * 864e5 };
  w.sync = async () => {
    if (w.dead || w.offline) return false;
    const merged = PLAN.mergeHistory(w.local, w.server, w.now);
    w.local = structuredClone(merged); w.server = structuredClone(merged);
    return true;
  };
  w.book = () => PLAN.opsBook({
    read: () => ({ ok: true, value: w.local.ops ? structuredClone(w.local.ops) : null }),
    write: t => { if (w.dead || w.full) return false; w.local.ops = structuredClone(t); return true; },
    sync: w.sync, now: () => ++w.now,
  });
  w.restart = (wipe) => { w.dead = false; if (wipe) w.local = {}; return w.book(); };
  return w;
}
class Crash extends Error {}

// a game with one depot; crash = the name of the point where the browser closes
function game(crash) {
  const g = { cash: 1000, loans: 0, vehicles: [], clicks: [] };
  const die = (w, at) => { if (crash === at) { crash = null; w.dead = true; throw new Crash(at); } };
  g.io = w => ({
    borrow: async (n, hook) => {
      die(w, 'before-first-click');
      await hook('borrow-click'); die(w, 'before-borrow');
      g.clicks.push('borrow'); g.loans += n; g.cash += n; die(w, 'after-borrow');
    },
    buy: async hook => {
      die(w, 'before-buy');
      await hook('buy-click'); die(w, 'before-tractor');
      g.clicks.push('tractor'); g.cash -= 9000; g.vehicles.push({ num: 7, model: 'Norrig Zugpferd', trailer: null }); die(w, 'after-tractor');
      await hook('tractor'); die(w, 'after-tractor-verified');
      await hook('trailer-click'); die(w, 'before-trailer');
      g.clicks.push('trailer'); g.cash -= 6000; g.vehicles[0].trailer = 3; die(w, 'after-trailer');
    },
  });
  return g;
}
const rigSpec = g => ({ target: 'Forestry 1', cost: 15000, borrow: Math.max(0, 15000 - g.cash), openBefore: g.loans, depot: 1, tractor: { model: 'Norrig Zugpferd' }, trailer: { model: 'Norrig Tipper trailer' }, before: [] });
// what a restarted Director does before it may buy: judge the open records against the game, then try
async function restartAndBuy(w, g, book) {
  await w.sync();
  for (const op of book.open('buy')) {
    const r = PLAN.assessBuy(op, { bankOpen: g.loans, vehicles: g.vehicles, snapAt: w.now + HOUR });
    if (r.state === 'open') await book.check(op.id, r.why); else await book.close(op.id, r.state, r.why);
  }
  if (book.open('buy').length || g.vehicles.length) return 'held';
  await PLAN.guardedBuy(book, rigSpec(g), g.io(w));
  return 'bought';
}

const POINTS = ['before-first-click', 'before-borrow', 'after-borrow', 'before-buy', 'before-tractor', 'after-tractor', 'after-tractor-verified', 'before-trailer', 'after-trailer'];
for (const wipe of [false, true]) for (const at of POINTS) {
  test(`rig purchase cut ${at}${wipe ? ', browser wiped' : ''}: never a second loan or tractor`, async () => {
    const w = pc(), g = game(at), book = w.book();
    await assert.rejects(PLAN.guardedBuy(book, rigSpec(g), g.io(w)), Crash);
    const after = w.restart(wipe);
    await w.sync();
    assert.strictEqual(after.open('buy').length, 1, 'the unfinished record survives');
    const out = await restartAndBuy(w, g, after);
    for (const c of ['borrow', 'tractor', 'trailer']) assert.ok(g.clicks.filter(x => x === c).length <= 1, c + ' clicked twice: ' + g.clicks);
    if (['before-tractor', 'after-tractor', 'after-tractor-verified', 'before-trailer'].includes(at)) {
      assert.strictEqual(out, 'held');
      assert.strictEqual(after.open('buy').length, 1, 'stays visible');
      await assert.rejects(after.begin('buy', 'another', {}), /unresolved buy/);
      if (g.vehicles.length) assert.match(after.open('buy')[0].check.why, /trailer is missing/);
    }
    if (['after-borrow', 'before-buy', 'before-borrow', 'before-first-click'].includes(at)) {
      assert.strictEqual(out, 'bought', 'the purchase was provably never clicked');
      assert.strictEqual(g.loans, 14000, 'the second run used the money already there');
    }
    if (at === 'after-trailer') assert.strictEqual(after.open('buy').length, 0);
  });
}

test('cut after verification but before the completion record: the game settles it, nothing is bought again', async () => {
  const w = pc(), g = game(null), book = w.book(), sync = w.sync;
  let n = 0;
  const b2 = PLAN.opsBook({ read: () => ({ ok: true, value: w.local.ops || null }), write: t => { if (Object.values(t)[0].state === 'done') return false; w.local.ops = structuredClone(t); n++; return true; }, sync, now: () => ++w.now });
  await PLAN.guardedBuy(b2, rigSpec(g), g.io(w));
  assert.strictEqual(book.open('buy').length, 1);
  await restartAndBuy(w, g, book);
  assert.strictEqual(book.open('buy').length, 0);
  assert.deepStrictEqual(g.clicks, ['borrow', 'tractor', 'trailer']);
});

test('no record, no click: backup unreachable, empty browser, or a browser that cannot save', async () => {
  for (const how of ['offline', 'full']) {
    const w = pc(), g = game(null); w[how] = true;
    await assert.rejects(PLAN.guardedBuy(w.book(), rigSpec(g), g.io(w)), PLAN.Hold);
    assert.deepStrictEqual(g.clicks, [], how);
  }
  const g = game(null), damaged = PLAN.opsBook({ read: () => ({ ok: false, value: null }), write: () => true, sync: async () => true, now: () => 1 });
  await assert.rejects(PLAN.guardedBuy(damaged, rigSpec(g), g.io(pc())), /damaged/);
  assert.deepStrictEqual(g.clicks, []);
});

test('the backup goes away between two clicks: the next click does not happen', async () => {
  const w = pc(), g = game(null), io = g.io(w);
  const cut = { borrow: async (n, hook) => { await io.borrow(n, hook); w.offline = true; }, buy: io.buy };
  await assert.rejects(PLAN.guardedBuy(w.book(), rigSpec(g), cut), /did not confirm/);
  assert.deepStrictEqual(g.clicks, ['borrow']);
  assert.strictEqual(w.book().open('buy').length, 1);
});

test('a click that did not happen leaves nothing blocking', async () => {
  const w = pc(), book = w.book();
  const no = async hook => { await hook('save-click'); throw Object.assign(new Error('Save is disabled'), { noClick: true }); };
  await assert.rejects(PLAN.guarded(book, 'route', 'Mill 1', {}, 0, no), /disabled/);
  assert.strictEqual(book.open().length, 0);
});

test('goods route changed, completion not written: done when it matches, held when it does not', () => {
  const p = { route: 5, expected: ['Mill 1', 'Shop'], before: ['Mill 1', 'Old'], vehicles: 1, vehiclesBefore: 1, price: 30 };
  const op = { stage: 'save-click', at: 0, target: 'Mill 1', params: p }, row = stops => [{ number: 5, stops, vehicles: 1, paused: false }];
  assert.strictEqual(PLAN.assessRoute(op, row(['Mill 1', 'Shop']), HOUR, true).state, 'done');
  assert.strictEqual(PLAN.assessRoute(op, row(['Mill 1', 'Shop']), HOUR, false).state, 'open');   // the other buyer of the same name
  assert.strictEqual(PLAN.assessRoute(op, row(['Mill 1', 'Old']), HOUR).state, 'dropped');
  assert.strictEqual(PLAN.assessRoute(op, row(['Mill 1', 'Elsewhere']), HOUR, true).state, 'open');
  assert.strictEqual(PLAN.assessRoute(op, row(['Mill 1', 'Old']), 1000).state, 'open');              // too soon
  assert.strictEqual(PLAN.assessRoute(op, [], HOUR).state, 'open');                                   // list not read
  const repair = { stage: 'save-click', at: 0, target: 'mill 1', params: { route: 5, stopsBefore: 3 } };
  assert.strictEqual(PLAN.assessRoute(repair, row(['A', 'M', 'S']), HOUR).state, 'dropped');
  assert.strictEqual(PLAN.assessRoute(repair, row(['A', 'M', 'A2', 'M', 'S']), HOUR).state, 'done');
  const fresh = { stage: 'save-click', at: 0, target: 'Mill 2', params: { route: null, expected: ['Mill 2', 'Shop'], known: [1], vehicles: 1 } };
  assert.strictEqual(PLAN.assessRoute(fresh, [{ number: 1, stops: ['Mill 2', 'Shop'], vehicles: 1 }], HOUR).state, 'dropped');   // an old route is not the new one
  assert.strictEqual(PLAN.assessRoute(fresh, [{ number: 2, stops: ['Mill 2', 'Shop'], vehicles: 1 }], HOUR).state, 'done');
});

test('route deleted, building not relocated: held, and a missing route never counts as moved', async () => {
  const w = pc(), book = w.book(), routes = [{ number: 9 }], clicks = [];
  const io = {
    deleteRoute: async (r, hook) => { await hook('delete-click'); routes.length = 0; clicks.push('delete'); },
    move: async () => { w.dead = true; throw new Crash('move'); },
  };
  const spec = { building: 'mill 1', to: [7.0, 51.0], fee: 800, routes: [{ number: 9 }] };
  await assert.rejects(PLAN.guardedMove(book, spec, io), Crash);
  const after = w.restart(true); await w.sync();
  const [op] = after.open('move');
  assert.deepStrictEqual([op.stage, op.params.fee, op.params.routes[0].number], ['route-deleted', 800, 9]);
  assert.strictEqual(PLAN.assessMove(op, [6.0, 51.0]).state, 'open');
  assert.strictEqual(PLAN.assessMove(op, [7.0, 51.0]).state, 'done');
  await assert.rejects(PLAN.guardedMove(after, spec, io), /unresolved move/);
  assert.deepStrictEqual(clicks, ['delete']);
});

// the real runtime function, with the page stubbed
const fn = (name, next, env) => vm.runInContext(src.slice(src.indexOf('  async function ' + name + '('), src.indexOf(next)) + '; ' + name, vm.createContext(env));

test('startTrial: a route saved before the interruption is adopted and no second one is opened', async () => {
  const w = pc(), book = w.book(), store = { trial: { pending: true, from: 'Farm 1', to: 'Mill 1', num: 4, baseline: { x: 1 } } };
  await assert.rejects(PLAN.guarded(book, 'trial', 'Farm 1', { from: 'Farm 1', to: 'Mill 1', num: 4, id: 'v4', depot: 1, before: [1] }, 0, async hook => { await hook('save-click'); w.dead = true; throw new Crash('after save'); }), Crash);
  const after = w.restart(false); w.now += HOUR;
  const boom = () => { throw new Error('the editor must not be opened'); };
  const startTrial = fn('startTrial', '  async function judgeTrial()', {
    load: (k, d) => store[k] ?? d, save: (k, v) => { store[k] = v; }, openOps: k => after.open(k), opsLog: after, findTrialRoute: PLAN.findTrialRoute, SAFE: PLAN.SAFE, Date: { now: () => w.now },
    toRouteList: async () => {}, readRoutes: async () => [{ number: 1, stops: ['X', 'Y'] }, { number: 2, stops: ['Farm 1', 'Mill 1', 'Farm 1'] }], openEditor: boom, trialChecks: boom,
  });
  assert.strictEqual(await startTrial('Farm 1', 'Mill 1', 4), 'adopted route 2');
  assert.strictEqual(store.trial.route, 2);
  assert.strictEqual(after.open('trial').length, 0);
});

test('buyRig: every stage is recorded before its click, and a refused record stops the click', async () => {
  const run = async refuse => {
    const seen = [], shop = { models: [{ name: 'T', price: 2 }, { name: 'R', price: 2 }], slots: { places: 9, used: 0 }, spaces: { places: 9, used: 0 } };
    let kind = 'slots';
    // the model names are found by a leaf lookup: give it one
    const doc = { querySelector: () => null, body: { innerText: '' }, querySelectorAll: () => ['T', 'R'].map(n => ({ children: [], n })) };
    const ctx = { document: doc, RIGS: {}, Abort: Error, PARSE: { shop: () => structuredClone(shop) }, learnShop: () => [], log: () => {}, openPlace: async () => {}, openDepot: async () => {},
      need: (v, why) => { if (!v) throw new Error(why); return v; }, waitFor: async f => f(), nap: async () => {}, fire: () => {}, toMap: async () => {}, txt: e => (e && e.n) || '',
      buyClick: async (find, price) => { if (price !== 1) { seen.push('click ' + kind); shop[kind].used++; kind = 'spaces'; } return true; } };   // price 1 is the shop link
    const real = fn('buyRig', '  // every tractor without a trailer', ctx);
    await real({ tractor: 'T', tractorPrice: 2, trailer: 'R', trailerPrice: 2 }, 1, undefined, async s => { if (s === refuse) throw new Error('refused'); seen.push(s); }).catch(e => seen.push(e.message));
    return seen;
  };
  assert.deepStrictEqual(await run(null), ['buy-click', 'click slots', 'tractor', 'trailer-click', 'click spaces']);
  assert.deepStrictEqual(await run('buy-click'), ['refused']);
  assert.deepStrictEqual(await run('trailer-click'), ['buy-click', 'click slots', 'tractor', 'refused']);
});

test('deleteRoute: counted only when the row is gone', async () => {
  const run = async gone => {
    const stages = [], saved = [];
    let there = true;
    const del = fn('deleteRoute', '  // ---- accepting', { openRoute: async () => {}, rowByNumber: () => (there ? {} : undefined), buttonIn: () => ({}), click: async () => { if (gone && stages.length) there = false; return true; },
      need: (v, why) => { if (!v) throw new Error(why); return v; }, waitFor: async f => f(), nap: async () => {}, panelButton: () => ({}), actions: [], fleetCache: null, save: k => saved.push(k), load: () => ({}), routeCountSeen: 1, log: () => {} });
    await del({ number: 3 }, false, 'x', async s => stages.push(s)).catch(e => saved.push(e.message));
    return saved;
  };
  assert.deepStrictEqual(await run(true), ['goneRoutes']);
  assert.match((await run(false))[0], /still listed/);
});

test('a damaged or partial backup never overwrites good state', () => {
  const op = { id: 'buy-1', kind: 'buy', target: 't', stage: 'buy-click', state: 'open', at: 5, created: 5, params: {} };
  const local = { borrowedAt: 100, accepted: [1, 2], nightAccepts: [3], ops: { 'buy-1': op }, away: { 4: 10 }, capital: [[1, 100]], moving: { key: 'mill 1', since: 4, at: 4 } };
  for (const bad of [{}, { borrowedAt: 'soon', accepted: {}, ops: [1], moving: 7, away: 'x', capital: 3 }, { ops: { 'buy-1': { id: 'buy-1' } }, borrowedAt: 1e15, nightAccepts: ['a'] }, null]) {
    assert.deepStrictEqual(PLAN.mergeHistory(local, bad, 1000), local, JSON.stringify(bad));
  }
  const m = PLAN.mergeHistory({ accepted: [2], capital: [[2, 5]] }, local, 1000);
  assert.deepStrictEqual([m.borrowedAt, m.accepted, m.capital, m.ops['buy-1'].stage], [100, [1, 2], [[1, 100], [2, 5]], 'buy-click']);
  // a closed record does not reopen from an older backup
  const shut = { ...op, state: 'done', at: 6 };
  assert.strictEqual(PLAN.mergeHistory({ ops: { 'buy-1': shut } }, local, 1000).ops['buy-1'].state, 'done');
  assert.strictEqual(PLAN.mergeHistory(local, { moving: { done: true, at: 9 } }, 1000).moving.done, true);
  assert.strictEqual(PLAN.claimed('Mill 1', { done: true, at: 9 }, 10), false);
});

test('a lost loan time: the table gives the day only, so the hold uses the latest possible moment', () => {
  const day = Date.parse('Dec 21, 2026'), row = 'Loan 3\tDec 21, 2026\t€1\t€1\t1.5%\t€0\t€0\tRepay';
  assert.strictEqual(PLAN.latestBorrow(['Loan\tTaken', row], day + 20 * HOUR), day + 20 * HOUR);
  assert.strictEqual(PLAN.latestBorrow([row], day + 48 * HOUR), day + 864e5 - 1);
  assert.strictEqual(PLAN.latestBorrow(['nothing'], day), null);
});

// the whole script started in a stub browser: nothing runs, but storage and backup behave
function boot({ server, down, full } = {}) {
  const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'then' ? undefined : k === 'length' ? 0 : any(), apply: () => any(), construct: () => any(), set: () => true });
  const store = new Map(), posts = [], state = { server: server || { rev: 1, data: {} }, down, full, status: 200 };
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => { if (state.full) throw new Error('quota'); store.set(k, String(v)); }, removeItem: k => store.delete(k) };
  const fetch = async (url, o = {}) => {
    if (state.down) throw new Error('refused');
    if (o.method === 'POST') { posts.push(JSON.parse(o.body)); if (state.status === 200) state.server = { rev: state.server.rev + 1, data: JSON.parse(o.body).data }; return { ok: state.status === 200, status: state.status }; }
    return { ok: true, status: 200, json: async () => structuredClone(state.server) };
  };
  const document = new Proxy({ readyState: 'complete' }, { get: (t, k) => k === 'readyState' ? 'complete' : k === 'querySelectorAll' ? () => [] : k === 'querySelector' ? () => null : any() });
  const window = { localStorage, document, fetch, addEventListener: () => {}, innerWidth: 1000, innerHeight: 800 };
  const env = { window, document, localStorage, fetch, navigator: { locks: { request: () => {} } }, location: { pathname: '/play' }, Worker: function () { return { postMessage() {} }; }, Blob: function () {}, URL: { createObjectURL: () => '' },
    addEventListener: () => {}, innerWidth: 1000, innerHeight: 800, setInterval: () => 0, setTimeout: () => 0, clearTimeout: () => {}, AbortSignal: { timeout: () => undefined }, console, MutationObserver: function () { return { observe() {} }; }, getComputedStyle: () => ({}), XMLHttpRequest: any(), Event: function () {}, MouseEvent: function () {}, KeyboardEvent: function () {} };
  vm.runInContext(src, vm.createContext(env));
  return { api: window.__plaAdvisor, store, posts, state };
}
const tick = () => new Promise(r => setImmediate(r));

test('startup: the script loads stopped and restores the new safety state', async () => {
  const b = boot({ server: { rev: 3, data: { borrowedAt: Date.now() - HOUR, accepted: [Date.now()], ops: { 'buy-1': { id: 'buy-1', kind: 'buy', target: 'Mill 1', stage: 'buy-click', state: 'open', at: 5, created: 5, params: {} } } } } });
  await b.api.history(); await tick();
  assert.ok(b.store.has('plaAdvisor.borrowedAt') && b.store.has('plaAdvisor.accepted'));
  const s = b.api.state();
  assert.strictEqual(s.jobs || s.recurring || s.routes || s.bus, false);
  assert.match(s.safety.join(), /unfinished buy Mill 1/);
  await b.api.resolveOp('buy-1', 'checked'); await tick();
  assert.strictEqual(b.api.state().safety.length, 0);
  assert.strictEqual(b.state.server.data.ops['buy-1'].state, 'resolved');
});

test('history server down, refusing, or browser storage full: reported, not counted as saved', async () => {
  const down = boot({ down: true });
  assert.strictEqual(await down.api.history(), false);
  const refused = boot(); await refused.api.history();
  refused.state.status = 500; refused.store.set('plaAdvisor.accepted', '[1]');
  assert.strictEqual(await refused.api.history(), false);
  refused.state.status = 409;
  assert.strictEqual(await refused.api.history(), false);
  const full = boot({ server: { rev: 1, data: { borrowedAt: 5 } } });
  full.state.full = true; await full.api.history();
  assert.match(full.api.state().safety.join(), /cannot save borrowedAt/);
});

test('automatic relocation is off and the rig purchase goes through the record', () => {
  assert.match(src, /const PLACE = \{ auto: false,/);
  assert.match(src, /if \(!PLACE\.auto\) return;/);
  assert.strictEqual((src.match(/await buyRig\(/g) || []).length, 0, 'no purchase outside guardedBuy');
  assert.strictEqual((src.match(/await borrow\(n, hook\)/g) || []).length, 1);
  assert.strictEqual((src.match(/await saveForm\(\)/g) || []).length, 2, 'only the night routes save without a record: they are re-read and repaired every pass');
});
