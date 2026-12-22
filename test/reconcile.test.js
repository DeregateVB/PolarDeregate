// v0.56.0: startup reconciliation. The WHOLE script runs in a stub browser; the game's answers go through the page's own (wrapped) fetch.
// Every element of the stub counts clicks and events: observe-only means the count stays 0.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r\n/g, '\n');
const tick = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

function boot({ data = {}, rev = 1, down = false, postStatus = 200, contracts = null, store = new Map() } = {}) {
  const touched = [], intervals = [], posts = [], state = { server: { rev, data: structuredClone(data) }, down, postStatus, conflictOnce: false, full: false };
  const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'then' ? undefined : k === 'length' ? 0 : any(), apply: () => any(), construct: () => any(), set: () => true });
  const el = (text, kids = {}) => ({ innerText: text, textContent: text, offsetParent: {}, click: () => touched.push(text), dispatchEvent: () => touched.push(text), getAttribute: () => null, querySelector: () => null, querySelectorAll: q => kids[q] || [] });
  const panel = contracts && el('CONTRACT OFFERS RECURRING CONTRACTS', {
    li: contracts.map(c => el(`${c.units} pallets per 24 h · General cargo\n€30.15 for 1 pallet\n${c.from} → ${c.to}\nPeriod 2 of 7 · ends in 7 hours\n18 delivered · 0 on the way · 0 assigned · 18 required`)),
    h2: [el(`RECURRING CONTRACTS ${contracts.length} of ${contracts.length}`)], button: [el('Accept'), el('Terminate')] });
  const localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => { if (state.full) throw new Error('quota'); store.set(k, String(v)); }, removeItem: k => store.delete(k) };
  const answer = body => ({ ok: true, status: 200, json: async () => structuredClone(body), clone() { return this; } });
  const fetch = async (url, o = {}) => {
    if (!/8765/.test(url)) return answer(state.game[url] || {});
    if (state.down) throw new Error('refused');
    if (o.method !== 'POST') return answer(state.server);
    const body = JSON.parse(o.body);
    posts.push(body);
    if (state.conflictOnce) { state.conflictOnce = false; state.server = { rev: state.server.rev + 1, data: { ...state.server.data, routeCount: 9 } }; return { ok: false, status: 409 }; }
    if (state.postStatus !== 200) return { ok: false, status: state.postStatus };
    assert.strictEqual(body.base, state.server.rev);
    state.server = { rev: state.server.rev + 1, data: body.data };
    return { ok: true, status: 200 };
  };
  state.game = {};
  const document = new Proxy({}, { get: (t, k) => k === 'readyState' ? 'complete' : k === 'querySelectorAll' ? q => (q === '[role=tabpanel]' && panel ? [panel] : /button|role=tab/.test(q) ? [el('Accept'), el('Buy vehicle')] : []) : k === 'querySelector' ? () => null : any() });
  const window = { localStorage, document, fetch, addEventListener: () => {}, innerWidth: 1000, innerHeight: 800 };
  const env = { window, document, localStorage, fetch, navigator: { locks: { request: () => {} } }, location: { pathname: '/play' }, Worker: function () { return { postMessage() {} }; }, Blob: function () {}, URL: { createObjectURL: () => '' },
    addEventListener: () => {}, innerWidth: 1000, innerHeight: 800, setInterval: f => intervals.push(f), setTimeout: () => 0, clearTimeout: () => {}, AbortSignal: { timeout: () => undefined }, console, MutationObserver: function () { return { observe() {} }; }, getComputedStyle: () => ({}), XMLHttpRequest: any(), Event: function () {}, MouseEvent: function () {}, KeyboardEvent: function () {} };
  vm.runInContext(src, vm.createContext(env));
  const api = window.__plaAdvisor;
  const b = { api, store, posts, state, touched, intervals,
    // the page loads its data by itself
    async game({ depots, routes, buildings }) {
      const all = { '/api/depots': depots && { depots }, '/api/routes': routes && { routes }, '/api/production-buildings': buildings && { buildings, types: [] } };
      for (const [u, body] of Object.entries(all)) if (body) { state.game[u] = body; await window.fetch(u); }
      await tick();
    },
    async check() { await api.history(); await tick(); const r = api.reconcile(); await tick(); return r; },
  };
  return b;
}

// game answers in the page's own format
const truck = (number, model, trailer) => ({ number, model: { id: model }, tractor: true, trailer: trailer ? { number: 1, model: { id: 't' } } : null });
const depot = (vehicles, over = {}) => ({ number: 1, mode: 'freight', level: 2, slots: 9, vehicles, ...over });
const route = (number, labels, vehicles = [4], name = 'Goods') => ({ number, name, paused: false, stops: labels.map((l, i) => ({ seq: i, productionBuildingId: /\d$/.test(l) ? 'x' : null, productionType: l.split(' ')[0], productionNumber: +l.split(' ')[1], busStopName: /\d$/.test(l) ? null : l, actions: [] })), vehicles: vehicles.map(number => ({ number })) });
const building = (type, number, over = {}) => ({ type: { id: type }, number, position: [6, 51], level: 1, ...over });
const rec = (kind, stage, params, target) => ({ id: kind + '-1', kind, target, params, stage, state: 'open', at: 1000, created: 1000 });

const rig = { depot: 1, tractor: { model: 'Norrig Zugpferd' }, trailer: { model: 'Norrig Tipper trailer' }, before: [2] };
const old = truck(2, 'norrig_zugpferd', true);
const TYPES = {
  'borrow then buy': { rec: stage => rec('buy', stage, { ...rig, borrow: 5000 }, 'Forestry 1'), click: 'borrow-click', after: 'ambiguous', done: { depots: [depot([old, truck(7, 'norrig_zugpferd', true)])] }, doneStage: 'trailer-click', none: { depots: [depot([old])] }, gone: { depots: [depot([], { number: 3 })] } },
  'vehicle and trailer': { rec: stage => rec('buy', stage, rig, 'Forestry 1'), click: 'buy-click', after: 'ambiguous', done: { depots: [depot([old, truck(7, 'norrig_zugpferd', true)])] }, doneStage: 'trailer-click', none: { depots: [depot([old])] }, gone: { depots: [depot([], { number: 3 })] } },
  'relocation': { rec: stage => rec('move', stage, { building: 'mill 1', from: [6, 51], to: [7, 51], fee: 800, routes: [] }, 'mill 1'), click: 'delete-click', after: 'incomplete', done: { buildings: [building('mill', 1, { position: [7, 51] })] }, doneStage: 'move-click', none: { buildings: [building('mill', 1)] }, gone: { buildings: [building('farm', 1)] } },
  'trial route': { rec: stage => rec('trial', stage, { from: 'Farm 1', to: 'Mill 1', num: 4, before: [1] }, 'Farm 1'), click: 'save-click', after: 'incomplete', done: { routes: [route(2, ['farm 1', 'mill 1', 'farm 1'])] }, doneStage: 'save-click', none: { routes: [route(1, ['farm 2', 'mill 2'])] }, gone: { routes: [route(2, ['farm 1', 'mill 1'], [8])] }, goneOutcome: 'ambiguous' },
  'goods route': { rec: stage => rec('route', stage, { route: 5, vehicles: 2, vehiclesBefore: 1 }, 'Mill 1'), click: 'save-click', after: 'incomplete', done: { routes: [route(5, ['mill 1', 'Wekeln'], [4, 6])] }, doneStage: 'save-click', none: { routes: [route(5, ['mill 1', 'Wekeln'])] }, gone: { routes: [route(6, ['mill 1', 'Wekeln'])] } },
};

async function judge(record, world, opts = {}) {
  const b = boot({ data: { ops: { [record.id]: record } }, ...opts });
  await b.api.history(); await tick();
  if (world) await b.game(world);
  const r = await b.check();
  return { b, r, one: r.results[0] };
}
// observe only: nothing clicked, nothing switched, the record as it was
function untouched(b, record) {
  assert.deepStrictEqual(b.touched, [], 'no element was clicked');
  assert.strictEqual(b.api.clicks(9).length, 0, 'no script click');
  assert.ok(['running', 'runningNight', 'runningBus', 'runningGoods', 'runningDirector'].every(k => !b.store.has('plaAdvisor.' + k)), 'all switches off');
  const s = b.api.state();
  assert.strictEqual(s.status, 'Stopped');
  assert.strictEqual(s.jobs || s.recurring || s.bus || s.routes, false);
  assert.deepStrictEqual(JSON.parse(b.store.get('plaAdvisor.ops'))[record.id], record, 'the record is unchanged');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b.state.server.data.ops[record.id])), record);
}

for (const [name, t] of Object.entries(TYPES)) {
  test(name + ': interrupted before the first click = incomplete', async () => {
    const record = t.rec('intent'), { b, one } = await judge(record, t.none);
    assert.strictEqual(one.outcome, 'incomplete'); untouched(b, record);
  });
  test(name + ': interrupted right after a click, no effect visible', async () => {
    const record = t.rec(t.click), { b, one } = await judge(record, t.none);
    assert.strictEqual(one.outcome, t.after, one.why); untouched(b, record);
  });
  test(name + ': the effect exists but completion was never saved', async () => {
    const record = t.rec(t.doneStage), { b, one } = await judge(record, t.done);
    // a loan taken for a rig that is there, or a moved building, is established by the game
    assert.strictEqual(one.outcome, 'completed', one.why); untouched(b, record);
  });
  test(name + ': the target is not there or not clear', async () => {
    const record = t.rec(t.doneStage), { b, one } = await judge(record, t.gone);
    assert.strictEqual(one.outcome, t.goneOutcome || 'missing', one.why); untouched(b, record);
  });
  test(name + ': a malformed record is invalid and blocks', async () => {
    const record = { ...t.rec(t.doneStage), stage: 'halfway' }, { b, one, r } = await judge(record, t.done);
    assert.strictEqual(one.outcome, 'invalid'); untouched(b, record);
    assert.match(r.line, /blocked for/);
  });
  test(name + ': no newer game data = ambiguous', async () => {
    const record = t.rec(t.doneStage), { one } = await judge(record, null);
    assert.strictEqual(one.outcome, 'ambiguous');
  });
}

test('upgrade: level or works show it; neither means not done', async () => {
  const up = stage => rec('buy', stage, { upgrade: { depot: 'Mill 1', level: 2 } }, 'Mill 1');
  assert.strictEqual((await judge(up('buy-click'), { buildings: [building('mill', 1, { level: 2 })] })).one.outcome, 'completed');
  assert.strictEqual((await judge(up('buy-click'), { buildings: [building('mill', 1, { construction: { toLevel: 2 } })] })).one.outcome, 'completed');
  assert.strictEqual((await judge(up('buy-click'), { buildings: [building('mill', 1)] })).one.outcome, 'incomplete');
});

test('tractor without trailer is incomplete; two new tractors are ambiguous; a changed buyer is never called done', async () => {
  const half = await judge(rec('buy', 'tractor', rig, 'F'), { depots: [depot([old, truck(7, 'norrig_zugpferd', false)])] });
  assert.match(half.one.why, /without a trailer/);
  const two = await judge(rec('buy', 'buy-click', rig, 'F'), { depots: [depot([old, truck(7, 'norrig_zugpferd', true), truck(8, 'norrig_zugpferd', true)])] });
  assert.strictEqual(two.one.outcome, 'ambiguous');
  const buyer = rec('route', 'save-click', { route: 5, expected: ['Mill 1', 'Warehouse near Wekeln'], before: ['Mill 1', 'Shop near X'], vehicles: 1, vehiclesBefore: 1, price: 30 }, 'Mill 1');
  assert.strictEqual((await judge(buyer, { routes: [route(5, ['mill 1', 'Wekeln'])] })).one.outcome, 'ambiguous');
  assert.strictEqual((await judge(buyer, { routes: [route(5, ['mill 1', 'X'])] })).one.outcome, 'incomplete');
});

test('repeated checks change nothing and journal each finding once; the timers act on nothing', async () => {
  const record = TYPES['goods route'].rec('save-click'), { b } = await judge(record, TYPES['goods route'].none);
  for (let i = 0; i < 5; i++) { for (const f of b.intervals) f(); await b.check(); }
  untouched(b, record);
  assert.strictEqual(b.api.journal(1).log.filter(x => /Startup check: route/.test(x.msg)).length, 1);
  assert.strictEqual(b.api.journal(1).log.filter(x => /history is backed up|already matches/.test(x.msg)).length, 1);
});

test('the summary says what is open and never that the Director runs', async () => {
  const { r } = await judge(TYPES['vehicle and trailer'].rec('intent'), TYPES['vehicle and trailer'].none);
  assert.match(r.line, /^Records: 1 open \(0 completed, 1 incomplete, 0 unclear\) · backup: read .* · night: not checked.* · buying\/rewiring blocked for: buying and repaying$/);
  assert.doesNotMatch(r.line, /running/i);
});

test('night coverage is only reported: a contract without a route is named, nothing is accepted or repaired', async () => {
  const contracts = [{ units: 18, from: 'Warehouse near Wekeln', to: 'Industrial site near Holz' }, { units: 4, from: 'Depot near Aa', to: 'Shop near Bb' }];
  const b = boot({ contracts });
  await b.api.history(); await b.game({ routes: [route(3, ['Aa', 'Bb'], [4], 'PLA · x')] });
  const r = await b.check();
  assert.deepStrictEqual([...r.night.without], ['Warehouse near Wekeln → Industrial site near Holz (ends in 7 hours)']);
  assert.match(r.line, /night: 2 contract\(s\): 0 matched, 1 by town only, 1 without a route/);
  assert.deepStrictEqual(b.touched, []);
});

test('backup unavailable: nothing is called done, buying and rewiring stay blocked', async () => {
  const record = TYPES['vehicle and trailer'].rec('trailer-click');
  const store = new Map([['plaAdvisor.ops', JSON.stringify({ [record.id]: record })]]);
  const b = boot({ down: true, store });
  await b.game(TYPES['vehicle and trailer'].done);
  const r = await b.check();
  assert.strictEqual(r.results[0].outcome, 'ambiguous');
  assert.match(r.line, /backup: PROBLEM, refused/);
  assert.match(r.line, /buying and rewiring \(no backup\)/);
  assert.deepStrictEqual(b.touched, []);
});

test('record written, browser wiped, restored and reconciled', async () => {
  let server = { rev: 1, data: {} }, local = {};
  const book = PLAN.opsBook({ read: () => ({ ok: true, value: local.ops || null }), write: t => (local.ops = t, true), now: () => 1000,
    sync: async () => { local = PLAN.mergeHistory(local, server.data, 2000); server = { rev: server.rev + 1, data: structuredClone(local) }; return true; } });
  const op = await book.begin('buy', 'Forestry 1', rig);
  await book.stage(op.id, 'buy-click');
  const b = boot({ data: server.data });           // an empty browser
  await b.api.history(); await b.game(TYPES['vehicle and trailer'].done);
  const r = await b.check();
  assert.strictEqual(r.results[0].outcome + ' ' + r.results[0].stage, 'completed buy-click');
});

test('a write is only counted when the server takes it; a record not confirmed is shown', async () => {
  const record = TYPES['goods route'].rec('save-click');
  const b = boot({ data: {}, postStatus: 500, store: new Map([['plaAdvisor.ops', JSON.stringify({ [record.id]: record })]]) });
  assert.strictEqual(await b.api.history(), false);
  let r = b.api.reconcile();
  assert.strictEqual(r.health.writeAt, 0);
  assert.strictEqual(r.health.unconfirmed, 1);
  assert.match(r.line, /PROBLEM, write refused 500.*1 record\(s\) not confirmed/);
  b.state.postStatus = 200;
  assert.strictEqual(await b.api.history(), true);
  r = b.api.reconcile();
  assert.ok(r.health.writeAt > 0);
  assert.deepStrictEqual([r.health.unconfirmed, r.health.error], [0, '']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b.state.server.data.ops[record.id])), record);
});

test('a revision conflict is read again, merged and sent again', async () => {
  const record = TYPES['goods route'].rec('save-click');
  const b = boot({ data: {}, store: new Map([['plaAdvisor.ops', JSON.stringify({ [record.id]: record })]]) });
  b.state.conflictOnce = true;
  assert.strictEqual(await b.api.history(), true);
  assert.strictEqual(b.api.reconcile().health.conflicts, 1);
  assert.strictEqual(b.state.server.data.routeCount, 9, "the other writer's value is kept");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(b.state.server.data.ops[record.id])), record);
});

test('a damaged record table is kept as an unreadable record that blocks', async () => {
  const b = boot({ store: new Map([['plaAdvisor.ops', '{broken']]) });
  const r = await b.check();
  assert.strictEqual(r.results[0].outcome, 'invalid');
  assert.match(Object.values(b.state.server.data.ops)[0].broken, /\{broken/);
  assert.match(r.line, /blocked for: everything/);
});

test('when the Director runs later, an unfinished record still stops purchases and rewiring', async () => {
  const record = TYPES['vehicle and trailer'].rec('tractor');
  const book = PLAN.opsBook({ read: () => ({ ok: true, value: { [record.id]: record, 'x-1': { id: 'x-1', broken: 'junk' } } }), write: () => true, sync: async () => true, now: () => 2000 });
  for (const kind of ['buy', 'route', 'trial', 'move']) await assert.rejects(book.begin(kind, 'Mill 1', {}), PLAN.Hold, kind);
  // the runtime's own rig purchase, with such a record present
  const code = src.slice(src.indexOf('  async function buyRigs('), src.indexOf('  // one building that cannot be served'));
  const notes = [], boom = () => { throw new Error('nothing may be bought'); };
  const buyRigs = vm.runInContext(code + '; buyRigs', vm.createContext({ need: v => v, PARSE: { header: () => ({ cash: 1e9 }) }, document: { querySelector: () => null }, load: (k, d) => d, save() {}, may: () => true, openOps: () => [record], borrow: boom, buyRig: boom, guardedBuy: boom, readDepotInfos: boom }));
  assert.strictEqual(await buyRigs([{ name: 'F', rig: 'tipper', perDay: 5000 }], notes), 0);
  assert.match(notes[0], /unfinished/);
});

test('the startup check has no way to click or to change a record (source guard)', () => {
  const code = src.slice(src.indexOf('  function contractsOnScreen() {'), src.indexOf('  // every economic action the Director takes'));
  assert.doesNotMatch(code, /click\(|\.click\b|fire\(|setValue|toMap|toRouteList|openEditor|opsLog\.(begin|stage|close|check)|setDay|setNight|setDirector|save\('(ops|running)/);
});
