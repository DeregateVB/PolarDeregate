// The engine's plan record in action: the real carry/undo/truck code against a small game that can be interrupted at any click (P1, Dec 22 2026)
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { ENGINE, FACTS } = require('../polarlogix-dispatch-advisor.user.js');
const src = fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r/g, '');
const part = (from, to) => { const i = src.indexOf(from), j = src.indexOf(to, i); assert.ok(i > 0 && j > i, from); return src.slice(i, j); };
const CODE = part('  const canReplace = ', '  let pendAt = 0;') + part('  // carries a package out', '  // no truck without a trailer:') + part('  async function repairTractors() {', '  // the routes as the game\'s server has them now')
  + part('  // trucks a package held back from contracts', '  // a record whose outcome') + part('  function failed(p, why)', '  // forecast and what was started') + part('  const truckNow = n =>', '  const WORDS = ') + part('  function standIn(', '  async function routeDo(') + part('  const TRAILER = {', '  async function switchRecipes');
const truck = (num, body, o) => ({ num, id: 'v' + num, model: 'norrig_zugpferd', class: 'semi_tractor', tractor: true, trailer: body ? { num: num + 100, body, cap: 27 } : null, onJob: false, inService: false, reserved: false, ...o });
// store = the browser's storage: it is all that survives a reload
function game({ vehicles, routes = [], store = {}, breakAt = null, engineDo }) {
  const w = { depots: { at: Date.now(), data: { depots: [{ number: 1, mode: 'freight', vehicles }] } }, routes: { data: { routes } }, buildings: { data: { buildings: [] } } }, log = [], did = [];
  class Abort extends Error {} class Unsafe extends Error {} class Reload extends Error {}
  const step = name => { if (breakAt === name) { breakAt = null; throw new Reload(name); } did.push(name); }, find = n => vehicles.find(v => v.num === n);
  const env = { world: w, ENGINE, FACTS, Abort, Unsafe, RUN: { pendHours: 14 }, runEngine: true, opsLog: null, load: (k, d) => k in store ? JSON.parse(store[k]) : d, save: (k, v) => { store[k] = JSON.stringify(v); }, log: x => log.push(x),
    need: (x, why) => { if (!x) throw new Abort(why); return x; }, waitFor: async f => f(), click: async f => { const el = typeof f === 'function' ? f() : f; if (!el) return false; el.click(); return true; }, nap: async () => {}, toMap: async () => {}, asAbort: f => f(), money: () => 1, audit() {},
    guarded: (b, kind, target, p, cost, run) => run(async () => {}), fleetNow: () => vehicles, reserveVehicles: async (l, want = true) => { for (const [n] of l) { find(n).reserved = want; step((want ? 'reserve ' : 'free ') + n); } }, openDepot: async () => {},
    buttonIn: () => null, panel: () => ({ querySelectorAll: () => [] }), txt: () => '', location: { pathname: '' }, document: { querySelectorAll: () => env.links() }, links: () => [], engineDo: null };
  const api = new Function(...Object.keys(env), CODE + '\nconst real = { truckDo };\nsellHere = async what => sell(what);\nlet sell; return { carry, undoPlan, release, repairTractors, standIn, pending, savePending, truckDo, failed, atHand, set: o => { engineDo = o.engineDo || engineDo; sell = o.sell || sell; } };');
  const g = api(...Object.values(env)); g.set({ engineDo: async (o, p) => engineDo(o, p, { g, step, Abort, find, vehicles, w }), sell: async what => { step('sell ' + what); } });
  return { g, did, log, store, vehicles, w, Reload, Abort, find, step };
}
const plan = (ops, o) => ({ what: 'test', ops, i: 0, at: Date.now(), refs: {}, held: [], keys: [], netDay: 1, ...o });

test('sequence: a plan whose second step fails takes the first one back, in the right order', async () => {
  const seen = [], G = game({ vehicles: [truck(1, 'box')], engineDo: async (o, p, x) => { seen.push(o.op + (o.id || '')); if (o.op === 'route' && o.id === 1) (p.undo = p.undo || []).push({ op: 'route', id: 101, stops: [], add: [], remove: [] }); if (o.op === 'recipe') (p.undo = p.undo || []).push({ op: 'recipe', key: 'a 1' }); if (o.id === 2) throw new x.Abort('refused'); } });
  await assert.rejects(G.g.carry(plan([{ op: 'route', id: 1 }, { op: 'recipe' }, { op: 'route', id: 2 }].map(o => ({ stops: [], add: [], remove: [], ...o })))), /refused/);
  const back = G.g.pending(); assert.equal(back.length, 1); assert.deepEqual(back[0].ops.map(o => o.op + (o.id || '')), ['recipe', 'route101']); assert.ok(back[0].isUndo);
  assert.equal(await G.g.carry(back[0]), true); assert.deepEqual(seen, ['route1', 'recipe', 'route2', 'recipe', 'route101']); assert.equal(G.g.pending().length, 0);
});
test('sequence: interrupted after the first of two steps, the plan goes on with the second after a reload and repeats nothing', async () => {
  const store = {}, seen = [], ops = [{ op: 'route', id: 1 }, { op: 'route', id: 2 }].map(o => ({ stops: [], add: [], remove: [], ...o })); let cut = true;
  const engineDo = async (o, p, x) => { if (o.id === 2 && cut) { cut = false; throw Object.assign(new x.Abort('#7 is still out'), { wait: true }); } seen.push(o.id); };
  assert.equal(await game({ vehicles: [], store, engineDo }).g.carry(plan(ops)), false);
  const G = game({ vehicles: [], store, engineDo }), p = G.g.pending(); assert.equal(p.length, 1); assert.equal(p[0].i, 1); assert.equal(await G.g.carry(p[0]), true); assert.deepEqual(seen, [1, 2]); assert.equal(G.g.pending().length, 0);
});
test('sequence: a page that was not ready is tried once more, not endlessly; a real refusal is not repeated', async () => {
  let n = 0; const G = game({ vehicles: [], engineDo: async (o, p, x) => { n++; throw new x.Abort('bank not readable'); } }); await assert.rejects(G.g.carry(plan([{ op: 'upgrade', key: 'a 1' }]))); assert.equal(n, 2);
  n = 0; const H = game({ vehicles: [], engineDo: async (o, p, x) => { n++; throw new x.Abort('refused'); } }); await assert.rejects(H.g.carry(plan([{ op: 'upgrade', key: 'a 1' }]))); assert.equal(n, 1);
});
test('sequence: a tractor without a trailer is found after any interruption and gets one; one that is part of a plan or away is left alone', async () => {
  const G = game({ vehicles: [truck(1, 'box'), truck(2, null), truck(3, null, { onJob: true })], engineDo: async () => {} }); await G.g.repairTractors();
  const p = G.g.pending(); assert.equal(p.length, 1); assert.equal(p[0].ops[0].replaces, 2); assert.equal(p[0].truck[0].gone, true, 'nothing is sold, only a trailer is bought'); await G.g.repairTractors(); assert.equal(G.g.pending().length, 1, 'only once');
});
test('sequence: a truck that is away is replaced by one of its kind at home, never by a busy, reserved or foreign one', () => {
  const list = [truck(1, 'tipper', { onJob: true }), truck(2, 'box'), truck(3, 'tipper', { onJob: true }), truck(4, 'tipper', { reserved: true }), truck(5, 'tipper'), truck(6, 'tipper')], G = game({ vehicles: list, routes: [{ number: 9, vehicles: [5] }] });
  assert.equal(G.g.standIn(1, { add: [1] }, plan([]), null), 6); assert.equal(G.g.standIn(6, { add: [6] }, plan([]), null), 6); list[5].onJob = true; assert.equal(G.g.standIn(1, { add: [1] }, plan([]), null), 1, 'nobody free: it waits');
});
test('sequence: trucks held for a plan that ended go back to the contracts, those on a route or in another plan do not', async () => {
  const G = game({ vehicles: [truck(1, 'box', { reserved: true }), truck(2, 'box', { reserved: true }), truck(3, 'box', { reserved: true })], routes: [{ number: 5, vehicles: [2] }] }); G.g.savePending([plan([], { at: 7, held: [3] })]);
  await G.g.release(plan([], { held: [1, 2, 3] })); assert.deepEqual(G.did, ['free 1']);
});
test('sequence: the same step fails three times under other words and then rests', () => {
  const G = game({ vehicles: [] }), op = { op: 'build', key: 'dairy 3', cost: 1 }; for (const what of ['a', 'b', 'c']) G.g.failed({ what, ops: [op] }, 'no place'); const f = JSON.parse(G.store.engineFails); assert.deepEqual(Object.keys(f), ['build dairy 3']); assert.equal(f['build dairy 3'].n, 3);
});
test('building: a spot is good when the game names its price, also while cash is short (seen Dec 22: it was taken for a rejected spot)', () => {
  const { PARSE } = require('../polarlogix-dispatch-advisor.user.js'), page = fs.readFileSync(path.join(__dirname, '../fixtures/build-page-short.txt'), 'utf8');
  assert.deepEqual(PARSE.buildOffer(page), { cost: 30987.5, short: 30987.5 - 27453.9 }); assert.equal(PARSE.buildOffer('Checking the spot …'), null); assert.equal(PARSE.buildOffer('Keep at least 5 km between two Cement works'), null);
});
test('sequence: moving a building: the old routes come back when the move is refused', async () => {
  const route = { op: 'route', id: null, stops: [], add: [1], remove: [] }, G = game({ vehicles: [truck(1, 'tipper')], engineDo: async (o, p, x) => { x.step(o.op); if (o.op === 'dropRoute') (p.undo = p.undo || []).push({ ...route, back: true }); if (o.op === 'move') throw new x.Abort('refused'); } });
  await assert.rejects(G.g.carry(plan([{ op: 'dropRoute', id: 5, stops: [], vehicles: [1] }, { op: 'move', key: 'mill 1' }, route])), /refused/); const p = G.g.pending(); assert.equal(p.length, 1); assert.equal(p[0].ops[0].back, true); assert.equal(await G.g.carry(p[0]), true); assert.deepEqual(G.did, ['dropRoute', 'move', 'route']);
});
test('sequence: what was sold is replaced: no money means waiting, not giving up; before a sale the cash must do', async () => {
  let rich = false, n = 0; const store = {}, engineDo = async (o, p, x) => { n++; (p.bus = p.bus || {}).gone = true; if (!rich) throw new x.Abort('loan limit: only EUR 1472 can be borrowed'); p.bus.bought = true; };
  const G = game({ vehicles: [], store, engineDo }); assert.equal(await G.g.carry(plan([{ op: 'bus', line: 9 }])), false); assert.equal(G.g.pending().length, 1); assert.equal(G.g.pending()[0].isUndo, undefined);
  rich = true; assert.equal(await G.g.carry(G.g.pending()[0]), true); assert.equal(n, 2); assert.equal(G.g.pending().length, 0);
  const can = new Function(part('  const canReplace = ', '\n') + '\n return canReplace;')(); assert.equal(can(90000, 13460, 22000, 47000), true); assert.equal(can(50000, 13460, 22000, 47000), false);
  const body = part('  async function busDo(', "\n  }\n"); assert.ok(body.indexOf('pay.check(') > 0 && body.indexOf('pay.check(') < body.indexOf('setBuses(') && body.indexOf('pay.check(') < body.indexOf('sellHere('));
});
