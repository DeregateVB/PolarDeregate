// the engine: operations, money for midnight, what starts now, and the limits written into the code
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { ENGINE: E, FACTS } = require('../polarlogix-dispatch-advisor.user.js'), src = fs.readFileSync(path.join(__dirname, '../polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r/g, '');
const at = h => new Date(2026, 11, 22, h).getTime(), pnl = { yesterday: { Upkeep: -10000, Alliance: -12000, Service: -8000, 'Operating profit': 240000 }, today: { Upkeep: -11000 } };
const plan = (list, extra) => ({ plan: list, packages: extra || [], ctx: { rate: 0.015, daily: () => null } }), pack = (what, ops, cost, netDay) => ({ steps: [what], ops, cost, netDay, worth: netDay / 0.015 - cost, waitH: 0, better: [], displaced: [], assumptions: [] });
const S = (cash, loan, o) => ({ now: at(12), money: { cash, loan }, reserve: { keep: 5000 }, facts: FACTS, world: { depots: [], routes: [] }, ...o }), up = (key, cost) => ({ op: 'upgrade', key, level: 2, cost });
// two readings: goods 10,000 an hour less 2,000 costs all day, buses 10,000 an hour while they drive
const book = (list) => { let g = 0, c = 0, b = 0; return list.map(([t, goods, bus], i) => { const h = i ? (t - list[i - 1][0]) / 36e5 : 0; let drive = 0; if (i) for (let x = list[i - 1][0]; x < t; x += 36e5) { const k = new Date(x).getHours(); if (k >= 6 && k < 22) drive++; } g += goods * h; c += 1000 * h; b += bus * drive; return { t, b: [['Mill 1', g, c]], r: [[7, 1, b, 0], [60, 0, 0, c]] }; }); };
test('midnight: only what comes in with the PC off counts, learned from the books; buses only while they drive; the lowest of three stretches', () => {
  const l = book([[at(0), 0, 0], [at(8), 10000, 10000], [at(12), 12000, 10000], [at(18), 10000, 15000]]), near = (a, b) => assert.ok(Math.abs(a - b) < 2, a + ' is not ' + b);
  near(E.offlineRates(l).goods, 8000); near(E.offlineRates(l).bus, 10000); near(E.offlineIncome(l, at(20), at(24)), 4 * 8000 + 2 * 10000); near(E.offlineIncome(l, at(23), at(24)), 8000);
  const m = E.midnightNeed({ pnl, debt: 1e6, rate: 0.015, now: at(23), ledger: l }); assert.equal(m.bills, 46000); near(m.income, 8000); near(m.keep, 38000);
  assert.equal(E.midnightNeed({ pnl, debt: 1e6, rate: 0.015, now: at(1), ledger: l }).keep, 5000);
  assert.equal(E.midnightNeed({ pnl, debt: 1e6, rate: 0.015, now: at(12) }).income, 0, 'nothing learned: nothing counted, day jobs least of all');
  assert.equal(E.midnightNeed({ pnl: null, debt: 1e6, rate: 0.015, now: at(12) }).keep, 15000);
});
test('midnight: the alliance share follows the profit of the day that ends', () => {
  const p = { yesterday: { 'Operating profit': 865216.2, Alliance: -11822.7 }, today: { 'Operating profit': 700000, Alliance: -17304.32 } }, m = E.midnightNeed({ pnl: p, debt: 0, rate: 0.015, now: at(20), at: at(20) });
  assert.equal(m.parts.alliance, 14000, '2 % of today, not the largest share so far');
});
test('works of a package start first, its routes follow; what cannot be done, paid or touched waits and says why', () => {
  const route = { op: 'route', id: 5, stops: [{ at: 'a 1' }], was: null, add: [7], remove: [], goods: [] }, a = E.agenda(S(100000, 0), plan([pack('A', [up('a 1', 50000), route], 50000, 900), pack('B', [route], 0, 500), pack('C', [up('c 1', 80000)], 80000, 600), pack('D', [up('d 1', 1000)], 1000, 10)]), { can: E.WORKS, holds: { 'd 1': at(20) } });
  assert.deepEqual(a.start.map(x => [x.what, x.first.map(o => o.op), x.later.map(o => o.op)]), [['A', ['upgrade'], ['route']]]);
  const why = Object.fromEntries(a.wait.map(x => [x.what, x.wait])); assert.match(why.B, /cannot do this yet: route/); assert.match(why.C, /EUR 45000 may be used/); assert.match(why.D, /on hold.*d 1/);
});
test('works outside the plan are not started: they were judged as if the plan did not exist', () => {
  const a = E.agenda(S(1e6, 0), plan([pack('in', [up('a 1', 100)], 100, 1)], [pack('beside', [up('b 1', 100)], 100, 900)]), { can: E.WORKS }); assert.deepEqual(a.start.map(x => x.what), ['in']);
});
test('a step that costs nothing starts also when the midnight money is not together yet', () => {
  const a = E.agenda(S(1000, 0, { reserve: { keep: 40000 } }), plan([pack('free', [up('a 1', 0)], 0, 5), pack('paid', [up('b 1', 10)], 10, 9)]), { can: E.WORKS }); assert.deepEqual(a.start.map(x => x.what), ['free']); assert.match(a.wait[0].wait, /EUR 0 may be used/);
  const u = w => E.agenda(S(100, 0, { reserve: { keep: 0 } }), plan([pack('strong', [up('a 1', 90)], 90, 90), pack('weak', [up('b 1', 50)], 50, 5)]), { can: E.WORKS, holds: { 'a 1': at(20) + 864e5 }, under: w }).start.map(x => x.what); assert.deepEqual(u(['a 1']), [], 'the money of a step that waits for a running one is kept'); assert.deepEqual(u([]), ['weak'], 'a long hold keeps no money');
  const go = n => E.agenda(S(100, 0, { recent: [{ op: 'recipe', key: 'a 1' }] }), plan([pack('again', [up('a 1', 0)], 0, n)]), { can: E.WORKS }).start.length; assert.equal(go(300), 0); assert.equal(go(1500), 1);
  const nr = E.engineInput({ buildings: { buildings: [], types: [], cargo: {} }, depots: { depots: [] }, routes: { routes: [] }, company: { cash: 0 } }, { steps: [{ at: 1.8e12 - 6e4, ops: [{ op: 'route', id: null, was: null }], undo: [{ op: 'dropRoute', id: 157 }] }] }, 1.8e12, {}); assert.deepEqual(nr.recent, [{ op: 'new', id: 157 }]);
});
test('a better step that waits for its truck keeps it; a worse one does not take it', () => {
  const t = n => ({ op: 'route', id: n, stops: [{ at: 'a ' + n }], was: null, add: [7], remove: [], goods: [] }), old = { op: 'truck', replaces: 7, model: 'x', cost: 0 }, s = S(1e6, 0, { world: { depots: [{ vehicles: [{ num: 7, onJob: true }] }], routes: [], buildings: [] } });
  const a = E.agenda(s, plan([pack('better', [old, t(1)], 0, 900), pack('worse', [t(2)], 0, 100)]), { can: ['truck', 'route'] }); assert.equal(a.start.length, 0); assert.match(a.wait.find(x => x.what === 'worse').wait, /better step/);
});
test('a step that failed three times rests for a day, then it is tried again', () => {
  const p = plan([pack('A', [up('a 1', 1)], 1, 9)]), run = age => E.agenda(S(1e6, 0), p, { can: E.WORKS, fails: { 'upgrade a 1': { n: 3, at: at(12) - age, why: 'x' } } }).start.length; assert.equal(run(36e5), 0); assert.equal(run(25 * 36e5), 1);
});
test('empty depot places and the next depot level are judged with the trucks they are for', () => {
  const v = n => ({ num: n, model: 'stoltra_cityliner', class: 'box_truck', boughtAt: at(12) - 9 * 864e5, trailer: null }), d = { number: 1, mode: 'freight', used: 4, slots: 4, free: 0, parks: ['van', 'box_truck'], trailerRoom: 0, vehicles: [1, 2, 3, 4].map(v), construction: null }, e = { number: 2, mode: 'freight', used: 0, slots: 6, free: 6, parks: ['van'], trailerRoom: 0, vehicles: [], next: { level: 2, slots: 8, costEur: 7500, minutes: 360, parks: ['van', 'box_truck'] }, construction: null };
  const src = S(1e6, 0, { world: { depots: [d, e], routes: [] }, earnings: { at: at(12), vehicles: [1, 2, 3, 4].map(n => ({ num: n, profit: 7000 * n })) } }), l = E.fleetPackages(src, { rate: 0.015, daily: () => null });
  assert.equal(l.length, 1); assert.match(l[0].what, /^Depot 2 to level 2, then 8 Cityliner/); assert.equal(l[0].cost, 7500 + 8 * 7500); assert.equal(l[0].netDay, Math.round([...Array(8)].reduce((n, _, i) => n + 1000 * 4 / (5 + i) - 7500 * 0.015, 0) - 7500 * 0.015), 'each further one shares the contracts');
  const half = E.fleetPackages({ ...src, takeOver: { cityliner: 0.5 } }, { rate: 0.015, daily: () => null })[0]; assert.ok(half.netDay < l[0].netDay / 1.8, 'idle half of the time: one more brings half');
  const open = { ...e, slots: 2, free: 2, parks: ['van', 'box_truck'], next: null }, two = E.fleetPackages({ ...src, world: { depots: [d, open], routes: [] } }, { rate: 0.015, daily: () => null }); assert.deepEqual(two.map(p => [p.cost, p.ops.length]), [[7500, 1], [7500, 1]]); assert.ok(two[0].netDay > two[1].netDay);
});
test('source guards: only "Build here" builds, coins and demolition stay out of reach, the engine asks the game for nothing itself', () => {
  const i = src.indexOf('  const ENGINE = engineModel(PLAN), RUN'), live = src.slice(i, src.indexOf('  async function switchRecipes() {')).replace(/\/\/[^\n]*/g, ''); assert.ok(i > 0 && live.length > 5000);
  assert.match(live, /allowedBuild = t => \/\^Build here\$\//); assert.doesNotMatch(live, /coins?['")]|Demolish|Finish now['"/]|fetch\(|\/api\//i);
  assert.match(src, /switches: o => \{ if \(!o\) return/, 'reading the switches must never change them');
});
test('a weak truck gives way only to a kind that clearly earns more than its own kind, and every further one counts less', () => {
  const v = (n, model, body) => ({ num: n, model, class: model === 'norrig_zugpferd' ? 'semi_tractor' : 'box_truck', tractor: model === 'norrig_zugpferd', boughtAt: at(12) - 9 * 864e5, trailer: body ? { num: n + 100, body, cap: 33 } : null });
  const list = [v(1, 'norrig_zugpferd', 'box'), v(2, 'norrig_zugpferd', 'box'), v(3, 'norrig_zugpferd', 'box'), v(4, 'norrig_zugpferd', 'tipper'), v(5, 'norrig_zugpferd', 'tipper')], parks = [...new Set(FACTS.vehicles.map(x => x.class))];
  const src = (tip, o) => S(1e6, 0, { world: { depots: [{ number: 1, mode: 'freight', used: 5, slots: 5, free: 0, parks, trailerRoom: 0, vehicles: list.map(x => ({ ...x, ...o })) }], routes: [] }, earnings: { at: at(12), vehicles: list.map(x => ({ num: x.num, profit: 7 * (x.trailer.body === 'tipper' ? tip : 3000) })) } }), ctx = { rate: 0.015, daily: n => 3000 };
  const l = E.fleetPackages(src(15000), ctx).filter(p => /^replace #[123] /.test(p.what)); assert.ok(l.length >= 2, 'found ' + l.length); assert.ok(l.every(p => p.ops[0].cost === FACTS.vehicles.find(x => x.trailer && x.trailer.body === 'tipper').trailerPrice), 'only the trailer is bought');
  assert.ok(l[1].netDay < l[0].netDay); assert.equal(E.fleetPackages(src(3300), ctx).length, 0); assert.equal(E.fleetPackages(src(15000, { boughtAt: at(12) - 864e5 }), ctx).length, 0, 'too young to judge');
});
test('source guards: a vehicle is sold only as the first half of a replacement, and never with the money unknown', () => {
  const calls = src.split('\n').filter(l => /await sellHere\(/.test(l)); assert.equal(calls.length, 3); assert.ok(src.indexOf("await sellHere('#' + v.num + ' (' + v.model + ')', hook); }));\n        st.gone") > src.indexOf('async function busDo'), 'a bus only on the way to a bigger one'); const i = src.indexOf('async function truckDo'), j = src.indexOf('async function sellHere'); assert.ok(j > 0 && i > j);
  assert.ok(calls.filter(c => !/p\.undo = \[\]; keepIt\(\); await sellHere/.test(c)).every(c => src.indexOf(c) > src.indexOf('if (o.replaces && !st.gone) {')), 'only inside the replacement'); assert.match(src, /allowedSell = t => \/\^Sell\( for €/); assert.match(src, /Math\.min\(shown\(\), spent\.left\)/);
});
test('production first: the plan names the trucks it uses or replaces, and only plans that are worth something claim any', () => {
  const route = (id, add) => ({ op: 'route', id, stops: [{ at: 'a 1' }], was: null, add, remove: [], goods: [] }), a = E.agenda(S(1e5, 0), plan([pack('A', [route(5, [7, -1])], 0, 900), pack('B', [route(6, [8])], 0, -5), pack('C', [{ op: 'truck', replaces: 9, cost: 10, name: 'x', depot: 1 }], 10, 50)]), { can: ['route', 'truck'] });
  assert.deepEqual(a.wanted.slice().sort(), [7, 9]); assert.equal(typeof a.marginal, 'object');
});
test('no swapping back and forth: a truck changed lately or away is not replaced, and what is under way is not planned twice', () => {
  const op = { op: 'truck', replaces: 9, cost: 10, name: 'x', depot: 1 }, w = o => ({ world: { depots: [{ vehicles: [{ num: 9, onJob: true, ...o }] }], routes: [] } }), a = E.agenda(S(1e5, 0, w()), plan([pack('A', [op], 10, 900)]), { can: ['truck'] }); assert.equal(a.start.length, 0); assert.match(a.wait[0].wait, /#9 is on a job/);
  const b = E.agenda(S(1e5, 0, w({ onJob: false })), plan([pack('A', [op], 10, 900)]), { can: ['truck'], holds: { 'truck 9': at(20) }, under: ['truck 9'] }); assert.match(b.wait[0].wait, /part of a step under way/);
});
test('forecast against measured: a day before against a day after, shared among the steps there, wrong ones taken back, the model corrected', () => {
  const H = 36e5, day = 24 * H, T = 1e12, R = [{ number: 5, stops: [{ at: 'sawmill 1' }, { label: 'X' }] }], rd = (h, sales, cost) => ({ t: T + h * H, b: [['Sawmill 1', sales, 0], ['Farm 1', h * 1000, 0]], r: [[5, 0, 0, cost]] });
  const L = [rd(-24, 0, 0), rd(0, 10000, 1000), rd(24, 25000, 2000)], step = o => ({ at: T, what: 'x', ops: [{ op: 'route', id: 5, stops: [{ at: 'sawmill 1' }], add: [], remove: [] }], netDay: 5000, undo: [{ op: 'route', id: 5, stops: [], add: [], remove: [] }], ...o });
  const a = E.judge([step()], L, R, T + 2 * day); assert.equal(a.done[0].measured, 5000); assert.equal(a.factor.route, 1); assert.equal(a.undo.length, 0);
  const b = E.judge([step({ netDay: 7500 }), step({ netDay: 2500 })], L, R, T + 2 * day); assert.deepEqual(b.done.map(d => d.measured), [3750, 1250]);
  const c = E.judge([step({ taken: 7000 })], L, R, T + 2 * day); assert.equal(c.done[0].measured, -2000); assert.equal(c.undo.length, 1); assert.ok(c.factor.route < 1);
  assert.equal(E.judge([step({ ready: T + 2 * H })], L, R, T + 2 * day).done.length, 0, 'works not finished a day ago: later'); assert.equal(E.judge([step({ verdict: { measured: 1 } })], L, R, T).done.length, 0, 'judged once');
  assert.equal(E.judge([{ at: T - 3 * day, what: 't', ops: [{ op: 'truck', replaces: 1 }], truck: 9, fresh: true, before: 1000, netDay: 3000 }], [{ t: T, v: { 9: 6000 } }], [], T).done[0].measured, 1000);
});
test('workshop: worn buses and route trucks, the worst first; not those on contracts, in the workshop or fresh', () => {
  const v = (num, cond, o) => ({ num, id: 'v' + num, model: 'stoltra_stadtbus', class: 'solo_bus', cond, onJob: false, inService: false, ...o }), depots = [{ number: 1, mode: 'passenger', vehicles: [v(1, 25), v(2, 10), v(3, 90), v(4, 5, { inService: true })] }, { number: 1, mode: 'freight', vehicles: [v(5, 20, { model: 'norrig_zugpferd', class: 'semi' }), v(6, 20, { model: 'norrig_zugpferd', class: 'semi', onJob: true })] }], routes = [{ number: 7, kind: 'passenger', mode: 'interval', vehicles: [1, 2, 3, 4] }, { number: 60, kind: 'freight', mode: 'loop', vehicles: [6] }];
  const l = E.serviceList(depots, routes); assert.deepEqual(l.map(x => x.num), [2, 6, 1], 'truck 5 is on no route: the jobs button looks after it'); assert.equal(l[0].cost, 1800); assert.equal(l[1].home, false); assert.ok(l[0].netDay > 0);
  const m = E.midnightNeed({ pnl, debt: 1e6, rate: 0.015, now: at(23), services: 30000 }); assert.equal(m.parts.service, 30000); assert.equal(m.keep - m.bare, 30000);
});
// two lines, one full and one empty, in the same or another bus depot; the ledger holds [number, isBus, profit, costs]
const busSrc = (depotFull = 1, o = {}) => {
  const v = (num, cond = 80) => ({ num, id: 'v' + num, model: 'stoltra_stadtbus', class: 'solo_bus', cond, onJob: false, inService: false }), day = (d, h) => new Date(2026, 11, d, h).getTime();
  const nums = depotFull === 1 ? [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]] : [[21, 22, 23, 24, 25], [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]];
  const depots = [{ number: 1, mode: 'passenger', vehicles: (depotFull === 1 ? nums.flat() : nums[1]).map(n => v(n)) }].concat(depotFull === 1 ? [] : [{ number: 2, mode: 'passenger', vehicles: nums[0].map(n => v(n)) }]);
  const line = (number, depot, vehicles, stops) => ({ number, kind: 'passenger', mode: 'interval', depot, vehicles, stops: stops.map(label => ({ label })) });
  return { now: day(22, 20), world: { depots, routes: [line(10, depotFull, nums[0], ['a', 'b', 'c']), line(8, 1, nums[1], ['x', 'y', 'z'])] }, earnings: { routes: [{ number: 10, bus: true, fill: 63 }, { number: 8, bus: true, fill: 21 }] }, ledger: [{ t: day(22, 7), r: [[10, 1, 0, 0], [8, 1, 0, 0]] }, { t: day(22, 19), r: [[10, 1, 36000, 6000], [8, 1, 36000, 24000]] }], ...o };
};
test('buses: go from the empty line to the full one, inside a depot by a move, from another depot as a second line on the same stops', () => {
  const moves = s => E.busPackages(s).filter(p => /^(buses|line)$/.test(p.ops[0].op)), same = moves(busSrc(1)); assert.equal(same.length, 1, 'never from the full line to the empty one'); const op = same[0].ops[0]; assert.equal(op.op, 'buses'); assert.equal(op.from, 8); assert.equal(op.to, 10); assert.ok(op.nums.length >= 1 && op.nums.length <= 4, 'at most 40 % at once'); assert.ok(same[0].netDay > 0 && same[0].cost === 0);
  const other = moves(busSrc(2)); assert.equal(other.length, 1); assert.equal(other[0].ops[0].op, 'line'); assert.equal(other[0].ops[0].depot, 1); assert.deepEqual(other[0].ops[0].stops, ['a', 'b', 'c']); assert.ok(other[0].netDay < same[0].netDay, 'a second line counts less than buses on the line itself');
  assert.deepEqual(E.keysOf(same[0].ops).sort(), ['line 10', 'line 8']);
});
test('buses: a line without books or one still being measured is left alone', () => {
  assert.equal(E.busPackages(busSrc(1, { ledger: [] })).length, 0);
  const at = new Date(2026, 11, 21, 21).getTime(); assert.equal(E.lineResting(at, new Date(2026, 11, 22, 5).getTime()), true); assert.equal(E.lineResting(at, new Date(2026, 11, 22, 20).getTime()), true); assert.equal(E.lineResting(at, new Date(2026, 11, 23, 9).getTime()), false);
  assert.equal(E.busPackages(busSrc(1, { lineChanged: { 10: at } })).filter(p => p.ops[0].line !== 8).length, 0);
});
test('buses: a change is judged on the first whole day, less what the buses cost more, and taken back when it lost money', () => {
  const day = (d, h) => new Date(2026, 11, d, h).getTime(), step = { at: day(22, 21), what: 'move', netDay: 9000, undo: [{ op: 'buses', from: 10, to: 8, nums: [6] }], ops: [{ op: 'buses', from: 8, to: 10, nums: [6], costDay: 500 }] };
  const book = (gain, last = day(23, 23)) => [{ t: day(22, 7), r: [[10, 1, 0, 0], [8, 1, 0, 0]] }, { t: day(22, 20), r: [[10, 1, 13000, 0], [8, 1, 13000, 0]] }, { t: day(22, 23), r: [[10, 1, 15000, 0], [8, 1, 15000, 0]] }, { t: last, r: [[10, 1, 15000 + 16000 + gain, 0], [8, 1, 15000 + 16000, 0]] }];
  assert.equal(E.judge([{ ...step }], book(5000, day(23, 12)), [], day(23, 13)).done.length, 0, 'half a day is no verdict');
  const good = E.judge([{ ...step }], book(5000), [], day(24, 1)); assert.equal(good.done.length, 1); assert.equal(good.done[0].measured, 4500); assert.equal(good.undo.length, 0);
  const bad = E.judge([{ ...step }], book(-5000), [], day(24, 1)); assert.equal(bad.done[0].measured, -5500); assert.equal(bad.undo.length, 1);
});
test('buses: a bigger bus and one more stop are ranked with their price; a full line gains more than an empty one', () => {
  const l = E.busPackages({ ...busSrc(1), money: { rate: 0.015 } }), swap = n => l.find(p => p.ops[0].op === 'bus' && p.ops[0].line === n), stop = n => l.find(p => p.ops[0].op === 'stop' && p.ops[0].line === n);
  assert.equal(swap(10).ops[0].price, 22000); assert.ok(swap(10).cost > 7000 && swap(10).cost < 22000, 'less the sale of the old bus'); assert.ok(swap(10).netDay > (swap(8) ? swap(8).netDay : 0)); assert.equal(stop(10).cost, 15000); assert.deepEqual(E.keysOf(stop(10).ops), ['line 10']);
});
test('idle trucks: every offer left has one reason, lateness in minutes', () => {
  const x = require('../polarlogix-dispatch-advisor.user.js').PLAN.whyIdle([{ cargo: 'Bulk', read: true, nobody: true }, { cargo: 'Bulk', read: true, spare: -4, profit: 100 }, { cargo: 'General cargo', read: true, spare: 20, profit: -5 }, { cargo: 'General cargo', read: false }], 8);
  assert.equal(x.offers, 4); assert.equal(x.by.Bulk['too late'], 1); assert.equal(x.lateMin, 12); assert.equal(x.sum['loses money'], 1); assert.equal(x.sum['no free truck of this type or size'], 1); assert.match(x.text, /not looked at/);
});
test('the truck to replace is out: one of its kind at home in the same depot goes in its place, never one that works, is reserved or taken', () => {
  const rig = (num, o = {}) => ({ num, model: 'norrig_zugpferd', tractor: true, trailer: { body: 'box', cap: 33 }, onJob: false, ...o }), run = (others, routes = []) => E.agenda(S(1e5, 0, { world: { depots: [{ number: 7, vehicles: [rig(157, { onJob: true })].concat(others) }, { number: 8, vehicles: [rig(9)] }], routes } }), plan([pack('new one in the place of #157', [{ op: 'truck', replaces: 157, cost: 10, name: 'x', depot: 7 }], 10, 900)]), { can: ['truck'] });
  const a = run([rig(156)]); assert.equal(a.start[0].first[0].replaces, 156); assert.equal(a.start[0].what, 'new one in the place of #156'); assert.equal(a.ranking[0].state, 'starts now');
  for (const bad of [rig(156, { onJob: true }), rig(156, { reserved: true }), rig(156, { inService: true }), rig(156, { trailer: { body: 'tipper', cap: 27 } })]) assert.match(run([bad]).wait[0].wait, /#157 is on a job/); assert.match(run([rig(156)], [{ vehicles: [156] }]).wait[0].wait, /#157/); assert.equal(run([]).start.length, 0);
});
test('a buyer in a list is the one a route drives to by name and distance; its own price counts, two shops of a chain are two', () => {
  const NOW = 1.8e12;
  const at = (x, y = 0) => [7 + x / 69.96, 51 + y / 111.2], sell = (site, label, x) => ({ pos: at(x), label, site, siteType: site ? 'retail' : 'construction', actions: ['sell'], takes: [], gives: [] });
  const w = { buildings: { buildings: [{ id: 'm', key: 'mill 4', type: 'mill', pos: at(0), level: 1 }], types: [], cargo: {} }, depots: { depots: [] }, routes: { routes: [{ number: 64, goods: ['flour'], vehicles: [], stops: [sell('Netto', 'Erkrath', 4)] }, { number: 65, goods: ['flour'], vehicles: [], stops: [sell(null, 'Mettmann', 6)] }] }, company: { cash: 0 } };
  const list = [{ name: 'Netto, Erkrath', km: 4, prices: { Flour: 24 } }, { name: 'Netto, Erkrath', km: 7.5, prices: { Flour: 26 } }, { name: 'Construction site near Mettmann', km: 6.1, prices: { Flour: 20 } }, { name: 'Construction site near Mettmann', km: 7, prices: { Flour: 21 } }];
  const go = st => E.engineInput(w, { probes: { 'Mill 4': { at: NOW, list } }, ...st }, NOW, {}), s = go({}), key = i => require('../polarlogix-dispatch-advisor.user.js').PLAN.sellKey(w.routes.routes[i].stops[0]);
  assert.deepEqual(s.sites.flour.map(x => !!x.inUse), [true, false, true, false]); assert.equal(s.sitePrices[key(0)].flour, 24); assert.equal(s.sitePrices[key(1)].flour, 20);
  assert.equal(go({ soldAt: { [key(0)]: { at: NOW, prices: { flour: 23.5 } } } }).sitePrices[key(0)].flour, 23.5, 'the price seen when the route was set comes first');
});
test('collect at a farm lists all it could make; the route carries only what is taken, and a fresh change is not taken back before its verdict', () => {
  const NOW = 1.8e12, at = x => [7 + x / 69.96, 51], recipe = (id, out, inp) => ({ id, locked: false, unlockedBy: null, outputs: [{ good: out, amount: 10 }], inputs: inp ? [{ good: inp, amount: 10 }] : [] });
  const farm = { id: 'f', key: 'farm 1', type: 'farm', pos: at(0), level: 1, recipe: recipe('milk', 'milk') }, dairy = { id: 'd', key: 'dairy 1', type: 'dairy', pos: at(3), level: 1, recipe: recipe('dairy_products', 'dairy_products', 'milk') };
  const src = { world: { buildings: [farm, dairy].map(b => ({ ...b, terms: { batch: 10, everyMin: 60 } })), types: [], depots: [], vehicles: [], routes: [{ number: 156, kind: 'freight', mode: 'loop', paused: false, depot: 7, lapSec: 1200, goods: ['grain', 'milk'], vehicles: [156], stops: [{ pos: at(0), label: 'farm 1', actions: ['collect'], takes: ['grain', 'milk'], gives: [] }, { pos: at(3), label: 'dairy 1', actions: ['supply'], takes: [], gives: ['milk'] }] }] } };
  const b = E.baseline(src); assert.deepEqual(b.routes[0].goods, ['milk']); assert.deepEqual(b.routes[0].stops[0].load, ['milk']);
  const back = { ...b, buildings: b.buildings.map(x => x.key === 'farm 1' ? { ...x, recipe: recipe('grain', 'grain') } : x) }, op = { op: 'recipe', key: 'farm 1', from: 'grain', to: 'milk' };
  assert.equal(E.takesBack(back, b, [op]), true); assert.equal(E.takesBack(back, b, []), false); assert.equal(E.takesBack({ ...b }, b, [op]), false);
  const longer = { ...b, routes: [{ ...b.routes[0], stops: b.routes[0].stops.concat({ at: 'dairy 2', label: 'dairy 2', load: [], unload: ['milk'] }) }] }, route = { op: 'route', id: 156, was: b.routes[0].stops };
  assert.equal(E.takesBack(b, longer, [route]), true, 'the stop added today stays'); assert.equal(E.takesBack(longer, b, [route]), false);
  const two = { ...longer, routes: [{ ...longer.routes[0], stops: longer.routes[0].stops.concat({ at: 'dairy 3', label: 'dairy 3', load: [], unload: ['milk'] }) }] }; assert.equal(E.takesBack(longer, two, [{ op: 'route', id: 156, was: b.routes[0].stops, stops: two.routes[0].stops }]), true, 'one of two added stops'); assert.equal(E.takesBack(two, longer, [{ op: 'route', id: 156, was: b.routes[0].stops, stops: longer.routes[0].stops }]), false, 'one more is fine');
});
test('every truck model that can be bought has a load size once it is owned', () => {
  const P = require('../polarlogix-dispatch-advisor.user.js').PLAN; for (const [m, n] of Object.entries({ stoltra_cityliner: 15, stoltra_cityliner_frost: 12, velmar_pendler: 5, velmar_pendler_frost: 4, stoltra_kiesel: 10, grubner_schwerzug: 35, norrig_zugpferd: 27 })) assert.equal(P.sizeOf({ model: m }), n, m);
});
