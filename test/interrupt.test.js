const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r/g, '');
const cut = (from, to) => { const i = src.indexOf(from), j = src.indexOf(to, i); assert.ok(i > 0 && j > i, from); return src.slice(i, j); };
const code = cut('  function stepDone(o, p) {', '  // no truck without a trailer:');
class Off extends Error {}   // the PC goes off: nothing after it runs, only what is on disk stays
// crash = { op number, 'before' | 'after' } the click; refuse = the game says no at that step
function company(disk, game, { crash = null, refuse = null } = {}) {
  const env = { runEngine: true, logs: [] }, make = new Function('env', 'disk', 'game', 'crash', 'refuse', 'Off', `
    class Abort extends Error {} class Unsafe extends Error {}
    const RUN = { pendHours: 14 }, ENGINE = { keysOf: () => [] }, toMap = async () => {}, log = x => env.logs.push(x), release = async () => {}, kmBetween = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 100;
    const pending = () => JSON.parse(disk.pending || '[]'), savePending = p => { if (!env.dead) disk.pending = JSON.stringify(p); }, later = w => Object.assign(new Abort(w), { wait: true });
    ${cut('  const owes = ', '\n')}
    const world = { get buildings() { return { data: { buildings: game.buildings } }; }, get routes() { return { data: { routes: game.routes } }; }, get depots() { return { data: { depots: [] } }; } }; let runEngine = true, n = 0;
    async function engineDo(o, p) {
      const k = n++; if (crash && crash[0] === k && crash[1] === 'before') { env.dead = true; throw new Off(); } if (refuse === k) throw new Abort('the game says no'); game.clicks.push(o.op + ' ' + (o.key || o.id || 'new'));
      const b = game.buildings.find(x => x.key === o.key), r = game.routes.find(x => x.number === o.id), cut = () => { if (crash && crash[0] === k && crash[1] === 'after') { env.dead = true; throw new Off(); } };
      if (o.op === 'recipe') { b.recipe = { id: o.to }; cut(); (p.undo = p.undo || []).push({ op: 'recipe', key: o.key, from: o.to, to: o.from }); }
      else if (o.op === 'dropRoute') { game.routes = game.routes.filter(x => x.number !== o.id); cut(); }
      else if (r) { r.vehicles = r.vehicles.filter(v => !o.remove.includes(v)).concat(o.add); r.stops = o.stops; cut(); (p.undo = p.undo || []).push({ op: 'route', id: o.id, was: o.stops, stops: o.was, add: o.remove, remove: o.add, changed: true }); }
      else { const number = 100 + game.routes.length; game.routes.push({ number, kind: 'freight', vehicles: o.add.slice(), stops: o.stops }); cut(); (p.undo = p.undo || []).push({ op: 'dropRoute', id: number }); }
    }
    ${code}
    return { carry, pending };`);
  return Object.assign(env, make(env, disk, game, crash, refuse, Off));
}
const fresh = () => ({ clicks: [], buildings: [{ key: 'quarry 1', recipe: { id: 'gravel' }, level: 2 }], routes: [{ number: 5, kind: 'freight', vehicles: [7], stops: [{ at: 'quarry 1' }, { label: 'X' }] }] });
const plan = () => ({ what: 'p', at: Date.now(), i: 0, refs: {}, held: [], ops: [{ op: 'recipe', key: 'quarry 1', from: 'gravel', to: 'limestone' }, { op: 'route', id: 5, was: [{ at: 'quarry 1' }, { label: 'X' }], stops: [{ at: 'quarry 1' }, { at: 'cement_works 3' }], add: [8], remove: [], changed: true }, { op: 'route', id: null, was: null, stops: [{ at: 'cement_works 3' }, { label: 'Y' }], add: [9], remove: [], changed: true }] });
const state = g => JSON.stringify([g.buildings, g.routes.map(r => [r.number, r.vehicles, r.stops])]);
const finish = async (disk, game) => { for (let k = 0; k < 5; k++) { const c = company(disk, game), l = c.pending(); if (!l.length) return; for (const p of l) try { await c.carry(p); } catch (e) { if (e instanceof Off) throw e; } } };
test('the PC goes off before or after the click of any step: the plan ends the same, nothing is done twice', async () => {
  const good = fresh(); await company({}, good).carry(plan()); const want = state(good); assert.equal(good.clicks.length, 3);
  for (const k of [0, 1, 2]) for (const when of ['before', 'after']) { const disk = {}, game = fresh(); await assert.rejects(company(disk, game, { crash: [k, when] }).carry(plan()), Off); assert.equal(JSON.parse(disk.pending).length, 1, 'the plan is on disk'); await finish(disk, game); assert.equal(state(game), want, k + ' ' + when); assert.equal(game.clicks.length, 3, 'no second click: ' + k + ' ' + when); assert.equal(disk.pending, '[]'); }
});
test('the game refuses a step: everything before it is taken back, also when the PC goes off during the undo', async () => {
  const was = state(fresh());
  for (const k of [1, 2]) { const disk = {}, game = fresh(); await assert.rejects(company(disk, game, { refuse: k }).carry(plan()), /says no/); assert.match(disk.pending, /undo: p/); await finish(disk, game); assert.equal(state(game), was, 'refused at ' + k); }
  for (const when of ['before', 'after']) for (const j of [0, 1]) { const disk = {}, game = fresh(); await assert.rejects(company(disk, game, { refuse: 2 }).carry(plan()), /says no/); const c = company(disk, game, { crash: [j, when] }); await assert.rejects(c.carry(c.pending()[0]), Off); await finish(disk, game); assert.equal(state(game), was, 'undo cut ' + when + ' ' + j); }
});
test('the 24 h check finds a loss: the whole step is taken back to where it started, wherever the PC goes off meanwhile; a gain stays', async () => {
  const E = require('../polarlogix-dispatch-advisor.user.js').ENGINE, H = 36e5, T = Date.now() - 48 * H, was = state(fresh());
  const book = after => [[-24, 0], [0, 10000], [24, 10000 + after]].map(([h, sales]) => ({ t: T + h * H, b: [['Quarry 1', sales, 0]], r: [] })), routes = [{ number: 5, stops: [{ at: 'quarry 1' }] }];
  for (const [after, back] of [[2000, true], [30000, false]]) for (const crash of [null, [0, 'before'], [0, 'after'], [1, 'after'], [2, 'before'], [2, 'after']]) {
    const game = fresh(), p = { ...plan(), what: 'x' }; await company({}, game).carry(p); assert.notEqual(state(game), was);
    const step = { at: T, what: 'x', netDay: 5000, ops: p.ops, undo: p.undo.slice().reverse() }, res = E.judge([step], book(after), routes, Date.now()); assert.equal(res.done.length, 1); assert.equal(res.undo.length, back ? 1 : 0, 'measured ' + res.done[0].measured);
    if (!back) continue; const disk = { pending: JSON.stringify([{ what: 'undo: x', ops: res.undo[0].undo, i: 0, at: Date.now(), refs: {}, held: [], keys: [], isUndo: true, netDay: 0 }]) };
    if (crash) { const c = company(disk, game, { crash }); await assert.rejects(c.carry(c.pending()[0]), Off); } await finish(disk, game); assert.equal(state(game), was, 'cut ' + crash); assert.equal(disk.pending, '[]');
  }
});
test('a planned sale never goes to a buyer another own route already fills, unless the plan names it', async () => {
  const PLACE = cut('  function placeGrade(name, stop) {', '\n  PARSE.sameBuyer') .split('\n  }')[0] + '\n  }', body = cut('  const buyerNames = (routes', '    await pickStop(t => sameBuyer');
  const pick = (list, s, routes, but) => new Function('list', 's', 'world', 'but', `const low = x => String(x || '').toLowerCase(), SITE_WORDS = {}, openOptions = async () => list, goodName = g => g, kmBetween = () => 1, need = (x, w) => { if (!x) throw new Error(w); return x; }; const pickStop = async () => {}, PARSE = {}, probes = {}, load = () => probes, save = (k, v) => Object.assign(probes, v), placeName = x => x, sameBuyer = () => true; ${PLACE}\n${body} return hit; }\n return pickBuyer(s, [0, 0], but);`)(list, s, { routes: { data: { routes } } }, but);
  const aldi = { name: 'ALDI Süd, Hilden', km: 1, prices: { flour: 24.4 } }, shop = { name: 'Tabak, Hilden', km: 1.2, prices: { flour: 24.2 } }, far = { name: 'Netto, Haan', km: 9, prices: { flour: 23.9 } }, plan = { label: 'Tabak, Hilden', pos: [0, 0], prices: { flour: 24.2 } };
  const sells = (number, site, label) => ({ number, kind: 'freight', goods: ['flour'], stops: [{ actions: ['sell'], site, label }] }), r72 = sells(72, 'ALDI Süd', 'Hilden');
  assert.equal((await pick([aldi, shop, far], plan, [r72])).name, 'Tabak, Hilden'); assert.equal((await pick([aldi, far], plan, [r72])).name, 'Netto, Haan', 'the planned one is not offered: another free one');
  await assert.rejects(pick([aldi], plan, [r72]), /no buyer of flour/); assert.equal((await pick([aldi, shop], { ...plan, label: 'Hilden', site: 'ALDI Süd' }, [r72])).name, 'ALDI Süd, Hilden', 'the plan may add a truck to the same buyer'); assert.equal((await pick([aldi], plan, [r72], 72)).name, 'ALDI Süd, Hilden', 'its own route does not count');
  // taking a changed sale back: older steps kept no price of the old stop
  assert.equal((await pick([shop, aldi], { label: 'Hilden', site: 'ALDI Süd', pos: [0, 0] }, [r72], 154)).name, 'ALDI Süd, Hilden'); await assert.rejects(pick([far], { label: 'Hilden', site: 'ALDI Süd', pos: [0, 0] }, []), /not offered any more/);
});
test('a sale that ends at the buyer it has is no change; another buyer, load or stop is', () => {
  const PLACE = cut('  function placeGrade(name, stop) {', '\n  PARSE.sameBuyer').split('\n  }')[0] + '\n  }', line = cut('  const noNews = ', '\n'), no = new Function("kmBetween", `const low = x => String(x || '').toLowerCase(), SITE_WORDS = {}; ${PLACE}\n${line}\n return noNews;`)((a, b) => Math.abs(a[0] - b[0]));
  const mill = { at: 'mill 2', load: ['flour'], unload: [] }, shop = site => ({ at: null, site, label: 'Hilden', sell: true, load: [], unload: [] }), penny = [{ name: 'Penny, Hilden' }];
  const here = { ...mill, pos: [0] }, site = { at: null, site: null, label: 'Mettmann', sell: true, load: [], unload: [], pos: [3.36] }, near = km => [{ name: 'Construction site near Mettmann', km }]; assert.equal(no([here, site], [here, shop('X')], near(3.4)), true); assert.equal(no([here, site], [here, shop('X')], near(4.9)), false, 'same name, another place');
  assert.equal(no([mill, shop('Penny')], [mill, shop('Mira Markt')], penny), true); assert.equal(no([mill, shop('Aldi')], [mill, shop('Mira Markt')], penny), false);
  assert.equal(no([mill, shop('Penny')], [{ ...mill, load: ['bran'] }, shop('X')], penny), false); assert.equal(no([mill, shop('Penny')], [mill, { ...mill, at: 'mill 3' }, shop('X')], penny), false);
});
test('the list seen while a buyer is picked replaces the older prices of those goods only', () => {
  const fresh = new Function(cut('  const freshList = ', '\n') + '\n return freshList;')(), old = [{ name: 'A', km: 1, prices: { Timber: 29, Logs: 8 } }, { name: 'B', km: 2, prices: { Timber: 25 } }];
  assert.deepEqual(fresh(old, [{ name: 'B', km: 2, prices: { Timber: 20 } }, { name: 'Mill 1', km: 3, prices: {} }]), [{ name: 'B', km: 2, prices: { Timber: 20 } }, { name: 'A', km: 1, prices: { Logs: 8 } }]);
  assert.equal(fresh(old, []), null); assert.equal(fresh(undefined, [{ name: 'B', km: 2, prices: { Timber: 20 } }]).length, 1);
});
test('a package in which a sale needs no change is recorded without it, or not at all', () => {
  const line = cut('  function recordStep(p) {', ' const worth = '), go = p => { const f = new Function('p', line.slice(line.indexOf('{') + 1) + ' return p;'); return f(p); }, sale = { op: 'route', id: 141 }, other = { op: 'route', id: 121 }, skill = { op: 'skill' };
  assert.deepEqual(go({ first: [sale, other], none: [141] }).first, [other]); assert.equal(go({ first: [sale, other], none: [141] }).partial, true);
  assert.equal(go({ first: [skill, sale], none: [141] }), undefined); assert.deepEqual(go({ first: [sale] }).first, [sale]);
});
test('one button: Start puts on the four that are needed, Stop puts off whatever is on', () => {
  const f = new Function(cut('  const ALL_ON = ', '\n  let details') + '\n return mainButton;')(), off = { director: false, engine: false, jobs: false, recurring: false, bus: false, routes: false }, on = { ...off, engine: true, jobs: true, recurring: true, bus: true };
  assert.deepEqual(f(off).press, { engine: true, jobs: true, recurring: true, bus: true }); assert.equal(f(off).on, false); assert.equal(f({}).on, false);
  assert.deepEqual(f(on).press, {}); assert.equal(f(on).text, 'Running'); assert.deepEqual(f({ ...off, routes: true }).press, {}); assert.equal(f({ ...off, jobs: true }).text, 'Only on: jobs');
});
