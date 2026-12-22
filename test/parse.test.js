// Run with: npm test
// These tests pin the game's wording. If one fails after a game update, the game text changed:
// re-capture the fixture from the live page (see docs/game-knowledge.md) and fix PARSE in the script.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PARSE, PLAN, dur } = require('../polarlogix-dispatch-advisor.user.js');

const fx = name => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8').replace(/\s+/g, ' ').trim();

test('dur() reads game durations', () => {
  assert.strictEqual(dur('36 min 48 s'), 36.8);
  assert.strictEqual(dur('1 h 7 min'), 67);
  assert.strictEqual(dur('30 min'), 30);
  assert.strictEqual(dur('nothing'), null);
});

test('express offer row', () => {
  const o = PARSE.offer(fx('offer-row.txt'));
  assert.ok(o, 'row must parse');
  assert.strictEqual(o.units, 4);
  assert.strictEqual(o.pay, 221.76);
  assert.strictEqual(o.express, true);
  assert.strictEqual(o.route, 'Warehouse near Mündelheim → Aldi Süd');
  assert.strictEqual(o.km, 14.6);
  assert.strictEqual(o.deadline, 30);
  assert.strictEqual(o.cargo, 'General cargo');
  assert.strictEqual(o.trucks, 1);
});

test('standard offer row', () => {
  const o = PARSE.offer(fx('offer-row-standard.txt'));
  assert.ok(o);
  assert.strictEqual(o.pay, 370.19);
  assert.strictEqual(o.express, false);
  assert.strictEqual(o.km, 54);
  // pay = 100 + pallets * km (verified on all offers): 100 + 5 * 54 = 370
  assert.strictEqual(Math.round(100 + o.units * o.km), 370);
});

test('offer row with more than 15 pallets needs two trucks', () => {
  const o = PARSE.offer('18 pallets · General cargo €865.63 STANDARD Warehouse near Isenbügel → Aldi 42.5 km · deliver within 1 h 16 min €20.37/km Expires in 20 minutes');
  assert.strictEqual(o.trucks, 2);
});

test('calculation block (standard)', () => {
  const c = PARSE.calc(fx('offer-expanded-standard.txt'));
  assert.ok(c, 'calculation must parse');
  assert.strictEqual(c.totalKm, 138.6);
  assert.strictEqual(c.cost, 74.44);
  assert.strictEqual(c.profit, 759.7);
  assert.strictEqual(c.spare, 30 + 12 / 60);
  assert.strictEqual(c.delivery, 36 + 48 / 60);
});

test('calculation block (express)', () => {
  const c = PARSE.calc(fx('offer-expanded-express.txt'));
  assert.ok(c);
  assert.strictEqual(c.profit, 189.41);
  assert.strictEqual(c.delivery, 19 + 4 / 60);
});

test('collapsed offer has no calculation yet', () => {
  assert.strictEqual(PARSE.calc(fx('offer-row.txt')), null);
});

test('picker summary and condition', () => {
  const t = fx('picker.txt');
  assert.deepStrictEqual(PARSE.cover(t), { sent: 12, need: 12 });
  assert.strictEqual(PARSE.condition('Stoltra Cityliner #6 ROUTE 1 6 min 36 s Condition 50% · service due'), 50);
});

test('expiry and offer key', () => {
  assert.strictEqual(PARSE.expires('Expires in 12 minutes'), 12);
  assert.strictEqual(PARSE.expires('Expires in 30 seconds'), 0.5);
  assert.strictEqual(PARSE.expires('no expiry'), null);
  const o = PARSE.offer(fx('offer-row.txt'));
  assert.ok(o.expiresMin < 1);
  assert.strictEqual(o.key, '4|221.76|Warehouse near Mündelheim → Aldi Süd|14.6');
});

test('a contract is matched by route, pay and pallets', () => {
  const item = '12 pallets · General cargo €592.35 Warehouse near Gelsenkirchen → Lidl Under way · due in 36 minutes';
  const o = { route: 'Warehouse near Gelsenkirchen → Lidl', units: 12, unit: 'pallets', pay: 592.35 };
  assert.strictEqual(PARSE.sameJob(item, o), true);
  assert.strictEqual(PARSE.sameJob(item, { ...o, pay: 600 }), false);
  assert.strictEqual(PARSE.sameJob(item, { ...o, units: 11 }), false);
});

test('unparseable text returns null, never throws', () => {
  assert.strictEqual(PARSE.offer('something the game changed'), null);
  assert.strictEqual(PARSE.cover('nothing'), null);
});

test('panel version constant matches the @version header', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const header = src.match(/@version\s+(\S+)/)[1];
  const constant = src.match(/const VERSION = '([^']+)'/)[1];
  assert.strictEqual(constant, header);
  assert.ok(src.includes("Dispatch Advisor v' + VERSION"), 'panel title must show VERSION');
});

// ---------------- recurring contracts and night routes
const raw = name => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');
const running = () => PARSE.recurring(raw('recurring-running.txt'));
const offer = () => PARSE.recurring(raw('recurring-offer.txt'));

test('running recurring contract', () => {
  const c = running();
  assert.strictEqual(c.running, true);
  assert.deepStrictEqual([c.units, c.unitPay, c.from, c.to], [18, 30.15, 'Warehouse near Wekeln', 'Industrial site near Holz']);
  assert.deepStrictEqual([c.period, c.periods, c.endsMin, c.delivered, c.onway, c.required], [2, 7, 420, 18, 0, 18]);
});

test('recurring offer, collapsed and opened', () => {
  const o = offer();
  assert.strictEqual(o.running, false);
  assert.deepStrictEqual([o.units, o.periods, o.km, o.expiresMin], [75, 12, 26, 60]);
  const open = PARSE.recurring(raw('recurring-offer.txt') + 'PAY FOR 1 PALLET\n26.037 km × €1.00 × 1.25\n€32.55\nTERMS\n12 periods of 24 h, from acceptance\nPer period: 75 pallets = €2,441.25\nAccept');
  assert.strictEqual(open.key, o.key);
});

test('running contract with an unknown countdown is still read, as ending now', () => {
  const r = PARSE.recurring(raw('recurring-running.txt').replace('ends in 7 hours', 'ends now'));
  assert.strictEqual(r.running, true);
  assert.strictEqual(r.period, 2);
  assert.strictEqual(r.endsMin, 0);
});

test('a container offer is read, not an error', () => {
  const r = PARSE.recurring('9 TEU per 24 h · Container\n€117.57 for 1 TEU\nLOCAL\nIndustrial site near Schwelm → Warehouse near Wuppertal\n10 periods of 24 h · 17.0 km\nExpires in 4 hours');
  assert.deepStrictEqual([r.units, r.unit, r.cargo, r.periods], [9, 'TEU', 'Container', 10]);
});

test('broken recurring text is null, never a half result', () => {
  assert.strictEqual(PARSE.recurring('75 pallets per 24 h · General cargo\nsomething new'), null);
  assert.deepStrictEqual(PARSE.count('CONTRACT OFFERS 8 / 15'), { shown: 8, total: 15 });
  assert.deepStrictEqual(PARSE.count('RECURRING OFFERS 4'), { shown: 4, total: 4 });
});

test('route list entry', () => {
  const r = PARSE.route(raw('route-row.txt'));
  assert.deepStrictEqual([r.number, r.name, r.depot, r.vehicles, r.paused], [7, null, 1, 3, false]);
  assert.deepStrictEqual(r.stops, ['Warehouse near Oberhausen', 'Warehouse near Duisburg']);
  assert.deepStrictEqual(r.departures, [30, 40, 50]);
  assert.strictEqual(r.lap, 38 + 27 / 60);
  assert.strictEqual(PLAN.ours(r), false);
  const named = PARSE.route('PLA Duisburg\n' + raw('route-row.txt'));
  assert.strictEqual(PLAN.ours(named), true);
  assert.deepStrictEqual([named.name, named.number], ['PLA Duisburg', 7]);
});

test('one departure sends one truck: the old routes did not cover their contracts', () => {
  assert.strictEqual(PLAN.covers({ departures: [30], vehicles: 3, lap: 38 }, 38), false);
  assert.strictEqual(PLAN.covers({ departures: [30, 40, 50], vehicles: 3, lap: 38 }, 38), true);
  assert.strictEqual(PLAN.covers({ departures: [30, 40, 50], vehicles: 1, lap: 38 }, 38), false);
  assert.strictEqual(PLAN.covers({ departures: [30, 80], vehicles: 1, lap: 38 }, 30), true);
});

test('a plan fits the night, skips 02:00-03:00 and never repeats a time', () => {
  for (let units = 1; units <= 120; units++) for (const km of [5, 26, 60, 120]) for (const trucks of [1, 2, 3, 8]) {
    const lap = PLAN.lapEstimate(km), p = PLAN.plan(units, lap, trucks);
    if (!p) continue;
    assert.ok(p.trucks <= trucks);
    assert.strictEqual(p.departures.length, Math.ceil(units / 15));
    assert.strictEqual(new Set(p.departures).size, p.departures.length);
    assert.ok(p.departures.every(t => t >= 30 && t + lap <= 345 && !(t >= 120 && t < 180)), units + ' ' + km + ' ' + trucks);
    assert.strictEqual(PLAN.served(p.departures, p.trucks, lap), p.departures.length);
  }
  assert.strictEqual(PLAN.plan(600, 60, 3), null);
  assert.strictEqual(PLAN.plan(15, 60, 0), null);
});

test('which offers may be accepted', () => {
  const run = [running()];
  assert.strictEqual(PLAN.judge(offer(), run, 3).ok, true);
  assert.strictEqual(PLAN.judge(offer(), run, 0).ok, false);
  assert.strictEqual(PLAN.judge({ ...offer(), cargo: 'Refrigerated' }, run, 3).ok, false);
  assert.strictEqual(PLAN.judge({ ...offer(), unit: 't' }, run, 3).ok, false);
  assert.strictEqual(PLAN.judge({ ...offer(), to: 'Warehouse near Wekeln' }, run, 3).ok, false, 'same place name');
  assert.strictEqual(PLAN.judge({ ...offer(), pair: run[0].pair }, run, 3).ok, false, 'already running');
  assert.strictEqual(PLAN.judge({ ...offer(), expiresMin: 1 }, run, 3).ok, false);
  assert.strictEqual(PLAN.judge({ ...offer(), units: 1, unitPay: 5 }, run, 3).ok, false, 'pays too little');
});

test('time rules', () => {
  assert.strictEqual(PLAN.mayAccept(6 * 60), false, 'period would end at night after the clock change');
  assert.strictEqual(PLAN.mayAccept(12 * 60), true);
  assert.strictEqual(PLAN.mayAccept(23 * 60), true, 'evening set-up before bed (v0.33.0)');
  assert.strictEqual(PLAN.mayAccept(24 * 60 - 1), false);
  assert.strictEqual(PLAN.mayAccept(10), false);
  assert.strictEqual(PLAN.blockOneOff(12 * 60, 60, true), false);
  assert.strictEqual(PLAN.blockOneOff(23 * 60, 60, true), true);
  assert.strictEqual(PLAN.blockOneOff(23 * 60, 20, true), false);
  assert.strictEqual(PLAN.blockOneOff(3 * 60, 10, true), true);
  assert.strictEqual(PLAN.blockOneOff(3 * 60, 10, false), false);
  assert.strictEqual(PLAN.berlinMinutes(new Date('2026-12-12T11:30:00Z')), 12 * 60 + 30);
  assert.strictEqual(PLAN.berlinMinutes(new Date('2027-06-12T22:05:00Z')), 5);
});

test('shortfall warning, grouping, names', () => {
  const c = running(), r = PARSE.route(raw('route-row.txt'));
  assert.strictEqual(PLAN.atRisk(c, r, 12 * 60), false, 'already delivered');
  assert.strictEqual(PLAN.atRisk({ ...c, delivered: 3, endsMin: 240 }, r, 12 * 60), true);
  assert.strictEqual(PLAN.atRisk({ ...c, delivered: 0, endsMin: 1440 }, r, 12 * 60), false);
  assert.strictEqual(PLAN.atRisk({ ...c, delivered: 0 }, undefined, 12 * 60), true);
  assert.strictEqual(PLAN.groups([c, c])[0].units, 36);
  assert.strictEqual(PLAN.routeName(c), 'PLA Holz');
  assert.ok(PLAN.routeName({ to: 'A very long "name" with * signs and more text here' }).length <= 32);
});

test('dangerous buttons are never clicked, place names are not blocked', () => {
  for (const t of ['Terminate …', 'Sell', 'Buy vehicle', 'Upgrade', 'Re-roll recurring offers', '5 Coins']) assert.strictEqual(PLAN.forbidden(t), true, t);
  for (const t of ['Accept', 'Save route', 'Delete route', '15 pallets · General cargo Sellner → Best Buy', 'Dispatch']) assert.strictEqual(PLAN.forbidden(t), false, t);
});

test('bus line row, statistics and buildings', () => {
  const l = PARSE.line('PLA\nLine 1\nKasernenstraße – Helmholtzstraße\nEdit\nStatistics\nPause line\nDelete');
  assert.deepStrictEqual(l, { name: 'PLA', number: 1, stops: ['Kasernenstraße', 'Helmholtzstraße'], paused: false });
  assert.strictEqual(PARSE.line('PLA\nLine 1\nA – B\nResume line').paused, true);
  assert.deepStrictEqual(PARSE.lineStats('Profit -€1.50 = revenue €3.00 + costs -€4.50'), { profit: -1.5, revenue: 3, costs: -4.5 });
  const b = PARSE.busBuildings('Bus depot 1 · level 2 · 1/7\n2 of 25 bus stops');
  assert.deepStrictEqual(b, { stops: 2, names: [], building: 0, depots: 1, buses: 1 });
  assert.strictEqual(PLAN.upkeepPerDay(b), 145);
});

test('bus service minutes only count 06:00-22:00', () => {
  assert.strictEqual(PLAN.serviceMinutes(12 * 60, 60), 60);
  assert.strictEqual(PLAN.serviceMinutes(21 * 60, 120), 60);
  assert.strictEqual(PLAN.serviceMinutes(0, 1440), 960);
});

test('idle vehicles are counted by what they carry; buses are not', () => {
  assert.deepStrictEqual(PLAN.idleByUnit(['Stoltra Cityliner #10', 'Stoltra Stadtbus #17', 'Stoltra Kiesel #16', 'Velmar Pendlerbus #18']), { pallets: 1, t: 1 });
  assert.deepStrictEqual(PLAN.idleByUnit(['Stoltra Stadtbus #17']), { pallets: 0, t: 0 });
  assert.deepStrictEqual(PLAN.idleByUnit(['Norrig Zugpferd #33 + Trailer #1', 'Stoltra Kiesel #16']), { pallets: 0, t: 4 });
});


test('bus interval: follows the fleet and the lap time (0.35.5)', () => {
  assert.strictEqual(PARSE.lapMinutes('A lap takes about 26 min 12 s.'), 26.2);
  assert.ok(Math.abs(PARSE.lapMinutes('x\nA lap takes about 1 h 8 min 59 s.\nSave line') - 68.983) < 0.01);
  assert.strictEqual(PARSE.lapMinutes('Save line'), null);
  assert.strictEqual(PLAN.busInterval(26.2, 12), 2);    // every 3 would leave 3 buses idle
  assert.strictEqual(PLAN.busInterval(68.98, 12), 5);
  assert.strictEqual(PLAN.busInterval(54.05, 5), 11);
  assert.strictEqual(PLAN.busInterval(33.63, 2), 17);
  assert.strictEqual(PLAN.busInterval(10, 20), 1);
  assert.strictEqual(PLAN.busInterval(200, 1), 60);
  assert.strictEqual(PLAN.busInterval(null, 5), null);
  assert.strictEqual(PLAN.busInterval(30, 0), null);
});

test('bus tuning: fleet interval, slower only on a loss', () => {
  const t = (interval, extra) => Object.assign({ interval }, extra);
  assert.deepStrictEqual(PLAN.tune(t(15), 0, 0, 2), { action: 'change', interval: 2, rate: undefined });
  assert.strictEqual(PLAN.tune(t(2), 2, -50, 2).action, 'wait');
  assert.strictEqual(PLAN.tune(t(2), 8, 80, 2).action, 'wait');
  assert.strictEqual(PLAN.tune(t(2), 16, 160, 2).action, 'keep');
  const slow = PLAN.tune(t(15), 3, -30, 15);
  assert.deepStrictEqual([slow.action, slow.interval, slow.slowed], ['change', 30, true]);
  assert.strictEqual(PLAN.tune(t(30, { slowed: true }), 16, 80, 15).action, 'keep', 'a slowed line stays slowed');
  assert.strictEqual(PLAN.tune(t(60), 16, -30, 15).action, 'pause');
  assert.strictEqual(PLAN.tune(t(15), 16, 160, null).action, 'keep', 'lap not readable: leave it');
});

test('bus stop names and satisfaction', () => {
  assert.deepStrictEqual(PARSE.busBuildings('Bus depot 1 · level 2 · 1/7\nHelmholtzstraße · home 383 · destination 142\n2 of 25 bus stops').names, ['Helmholtzstraße']);
  assert.strictEqual(PARSE.lineStats('Profit -€1.00 = revenue +€1.00 + costs -€2.00\nSatisfaction 58 of the trips').satisfaction, 58);
  assert.strictEqual(PARSE.lineStats('Profit +€3.50 = revenue +€5.50 + costs -€2.00').profit, 3.5);
});

test('bus line plan: all lines checked, surplus paused, every stop served', () => {
  const l = (number, stops, o) => Object.assign({ number, name: null, paused: false, stops }, o);
  assert.deepStrictEqual(PLAN.planLines([], ['A', 'B'], 1), { keep: [], pause: [], create: ['A', 'B'] });
  assert.strictEqual(PLAN.planLines([], ['A'], 1).create, null);
  // a stop on no line joins the main line
  assert.deepStrictEqual(PLAN.planLines([l(1, ['A', 'B'])], ['A', 'B', 'C'], 1).keep, [{ number: 1, stops: ['A', 'B', 'C'] }]);
  // one bus, two lines: merge into PLA, pause the other
  const one = PLAN.planLines([l(1, ['A', 'B']), l(2, ['C', 'D'], { name: 'PLA' })], ['A', 'B', 'C', 'D'], 1);
  assert.deepStrictEqual(one, { keep: [{ number: 2, stops: ['C', 'D', 'A', 'B'] }], pause: [1], create: null });
  // two buses keep two different lines, a repeat of one is paused
  const two = PLAN.planLines([l(1, ['A', 'B']), l(2, ['C', 'D']), l(3, ['B', 'A'])], ['A', 'B', 'C', 'D'], 2);
  assert.deepStrictEqual([two.keep.map(k => k.number), two.pause], [[1, 2], [3]]);
});

test('bus: with two depots a loose stop joins the nearest line (v0.32.3)', () => {
  const l = (number, stops) => ({ number, name: 'x', paused: false, stops });
  const near = (s, kept) => (s === 'C' ? 2 : null);
  const r = PLAN.planLines([l(1, ['A', 'B']), l(2, ['D', 'E'])], ['A', 'B', 'D', 'E', 'C', 'F'], 22, 2, near);
  assert.deepStrictEqual(r.keep.map(k => k.stops), [['A', 'B'], ['D', 'E', 'C']]);   // F is far from both: left for a new line
  assert.deepStrictEqual(PLAN.planLines([l(1, ['A', 'B']), l(2, ['D', 'E'])], ['A', 'B', 'D', 'E', 'C'], 22, 2).keep.map(k => k.stops), [['A', 'B'], ['D', 'E']]);
});

test('usage: a truck on two routes reads clean ("A and B")', () => {
  const routes = [{ number: 8, name: 'PLA Holz' }, { number: 31, name: 'PLA dadada GmbH' }];
  const u = PLAN.usage('PLA Holz and PLA dadada GmbH', routes);
  assert.deepStrictEqual([[...u.on].sort((a, b) => a - b), u.clean], [[8, 31], true]);
  assert.strictEqual(PLAN.usage('PLA Holz and Something else', routes).clean, false);
});

test('recurring v0.33.0: the fleet from the game, trucks of every kind, no shared trucks while spare ones exist', () => {
  const veh = (number, model, cat, extra = {}) => Object.assign({ number, model: { id: model }, cargoCategory: { id: cat }, conditionBp: 9000, reserved: false, inService: false, onJob: false, tractor: false, trailer: null }, extra);
  const j = { depots: [
    { number: 1, mode: 'freight', level: 4, slots: 13, position: [6, 51], recurringContracts: 5, recurringOffers: 3, vehicles: [
      veh(5, 'stoltra_cityliner', 'general'), veh(6, 'stoltra_cityliner_frost', 'refrigerated'), veh(7, 'stoltra_kiesel', 'bulk', { reserved: true }),
      veh(33, 'norrig_zugpferd', '', { tractor: true, trailer: { number: 1, capacity: 27, conditionBp: 8000, cargoCategory: { id: 'bulk' } } }),
      veh(34, 'norrig_zugpferd', '', { tractor: true })] },
    { number: 1, mode: 'passenger', vehicles: [veh(99, 'stoltra_stadtbus', '')] }] };
  const f = PARSE.depotsApi(j);
  assert.deepStrictEqual(f.vehicles.map(v => [v.num, v.cargo, v.unit, v.cap]), [[5, 'General cargo', 'pallets', 15], [6, 'Refrigerated', 'pallets', 12], [7, 'Bulk', 't', 10], [33, 'Bulk', 't', 27], [34, '', '', null]]);
  assert.strictEqual(PLAN.nightTruck(f.vehicles[0]), true);
  assert.strictEqual(PLAN.nightTruck(f.vehicles[2]), false, 'reserved');
  assert.strictEqual(PLAN.nightTruck(f.vehicles[3]), true, 'tractor with a tipper trailer');
  assert.strictEqual(PLAN.nightTruck(f.vehicles[4]), false, 'tractor without trailer');
  assert.strictEqual(f.vehicles[3].cond, 80, 'the worse of tractor and trailer');
  // a truck on another route is only used when no free truck is enough
  const pool = [{ num: 13, cap: 15, costKm: 0.45, free: false }, { num: 72, cap: 15, costKm: 0.45, free: true }, { num: 73, cap: 15, costKm: 0.45, free: true }];
  const p = PLAN.bestPlan(30, 40, pool, []);
  assert.deepStrictEqual([p.trucks.every(n => n !== 13), p.shared], [true, false]);
  const q = PLAN.bestPlan(30, 40, [pool[0]], []);
  assert.strictEqual(q.shared, true);
  // heavy loads: two classes, the class with fewer trucks wins
  const mixed = [{ num: 1, cap: 15, costKm: 0.45, free: true }, { num: 2, cap: 33, costKm: 0.95, free: true }];
  assert.strictEqual(PLAN.bestPlan(60, 80, mixed, []).cap, 33);
  assert.strictEqual(PLAN.judge({ unit: 'pallets', cargo: 'Refrigerated', from: 'A', to: 'B', pair: 'A → B', units: 24, unitPay: 50, km: 20, expiresMin: 100 }, [], { pool: [], routes: [] }).reason, 'no free Refrigerated truck');
  assert.strictEqual(PARSE.route('PLA X\nRoute 5\nDepot 1 → A → B → Depot 1\n2 vehicles · daily at 00:30 and 01:00 · lap 40 min\n2 departure conflicts\nResume route').conflicts, 2);
});

test('routes: each source is shared out once, and a semi counts as 27 t', () => {
  const plant = name => ({ name, recipe: { inputs: [{ good: 'gravel', perHour: 14.4 }, { good: 'sand', perHour: 9.6 }] } });
  const g = (gravel, sand) => [{ good: 'gravel', unit: 't', perHour: gravel }, ...(sand ? [{ good: 'sand', unit: 't', perHour: sand }] : [])];
  const got = {}, two = [plant('A'), plant('B')];
  assert.deepStrictEqual(PLAN.allot(two, g(20, 13.3), got).map(f => f.name), ['A', 'B']);   // A in full, B the rest
  assert.deepStrictEqual(PLAN.allot(two, g(32.6), got).map(f => f.name), ['B']);            // only B still lacks gravel
  assert.deepStrictEqual(PLAN.allot(two, g(32.6), got), []);
  assert.strictEqual(PLAN.vehiclesFor(g(33), 35), 2);
  assert.strictEqual(PLAN.vehiclesFor(g(33), 35, 27), 1);
});

test('second depot keeps loose stops; own routes count as handled', () => {
  const line = [{ number: 1, name: 'PLA', paused: false, stops: ['A', 'B'] }];
  assert.deepStrictEqual(PLAN.planLines(line, ['A', 'B', 'C'], 1, 2).keep, [{ number: 1, stops: ['A', 'B'] }]);
  assert.strictEqual(PLAN.byHand({ name: 'Heavy run', paused: false }), true);
  assert.strictEqual(PLAN.byHand({ name: 'PLA Moers', paused: false }), false);
});

test('bus stops are ordered along the street map, not by the game lap time', () => {
  const at = (name, lon, lat) => ({ name, lon, lat });
  // the order the old lap-time swapping produced on Dec 13: south, then back north (a zigzag)
  const points = [at('Kasernen', 6.775617, 51.224406), at('Helmholtz', 6.788088, 51.215438), at('Krupp', 6.802, 51.215), at('Nettelbeck', 6.7835, 51.2368), at('Ottweiler', 6.78, 51.2465)];
  const line = ['Krupp', 'Helmholtz', 'Kasernen', 'Nettelbeck', 'Ottweiler'];
  const got = PLAN.bestPath(points);
  assert.deepStrictEqual(got[0] === 'Krupp' ? got : got.reverse(), line);
  assert.deepStrictEqual(PLAN.bestPath([]), []);
});

test('no function is declared twice (the later one would silently replace the earlier)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const names = [...src.matchAll(/^  (?:async )?function (\w+)/gm)].map(m => m[1]);
  assert.ok(names.length > 20);
  assert.deepStrictEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('bulk offer: tonnes, 10 t tippers, matched in Your contracts and in the picker', () => {
  const o = PARSE.offer(fx('offer-row-bulk.txt'));
  assert.deepStrictEqual([o.units, o.unit, o.cargo, o.pay, o.express, o.trucks], [9, 't', 'Bulk', 412.16, true, 1]);
  assert.strictEqual(PARSE.offer(fx('offer-row-bulk.txt').replace('9 t ·', '31 t ·')).trucks, 4);
  assert.strictEqual(PARSE.calc(fx('offer-expanded-bulk.txt')).profit, 341.41);
  assert.deepStrictEqual(PARSE.cover(fx('picker-bulk.txt')), { sent: 9, need: 9 });
  assert.strictEqual(PARSE.sameJob(fx('picker-bulk.txt'), o), true);
  assert.strictEqual(PARSE.sameJob(fx('picker-bulk.txt'), { ...o, unit: 'pallets' }), false);
});


test('route watch reads a production building', () => {
  assert.deepStrictEqual(PARSE.production('Bus depot 1 · level 2 · 1/7\nDepot 1 · level 3 · 10/11\nProduction\nQuarry 1 · level 1 · running\nQuarry\nMakes Gravel'), [{ name: 'Quarry 1', level: 1, state: 'running' }]);
  const b = PARSE.building(raw('building-quarry.txt'));
  assert.match(b.status, /^Running/);
  assert.deepStrictEqual(b.makes, { good: 'Gravel', unit: 't', perHour: 30 });
  assert.deepStrictEqual(b.stock, [{ good: 'Gravel', have: 150, room: 250, unit: 't' }]);
  assert.strictEqual(b.skillPoints, 3);
});

test('route watch reads the buyers and the price of the route buyer', () => {
  const buyers = PARSE.buyers(raw('buyers-gravel.txt'));
  assert.strictEqual(buyers.length, 6);
  assert.deepStrictEqual(buyers[0], { name: 'Construction site near Mülheim an der Ruhr', price: 12.43, km: 0.5, demand: 98.48, free: 396 });
  assert.deepStrictEqual(PARSE.sellPrice(raw('sell-stop.txt'), 'Gravel'), { price: 12.43, demand: 98.48 });
  assert.strictEqual(PARSE.sellPrice(raw('sell-stop.txt'), 'Logs'), null);
});

test('route watch names a better buyer only when it clearly pays', () => {
  const buyers = PARSE.buyers(raw('buyers-gravel.txt'));
  const at = o => PLAN.advise({ name: 'Construction site near Mülheim an der Ruhr', now: { price: 12.43, demand: 98.48 }, buyers, lap: 14.82, vehicles: 1, unit: 't', perHour: 30, ...o });
  const a = at();
  assert.strictEqual(a.current.km, 0.5);
  assert.strictEqual(a.better.km, 3);
  assert.ok(a.better.gain > 800 && a.better.gain < 1300, String(a.better.gain));
  // a lap already at the limit: the far buyer would leave gravel behind, so it is not worth it
  assert.strictEqual(at({ lap: 20 }).better, null);
  // the current buyer is not in the list
  assert.strictEqual(at({ now: { price: 9, demand: 80 } }), null);
});

test('route watch warnings and the clicks it must never make', () => {
  const info = PARSE.building(raw('building-quarry.txt'));
  assert.deepStrictEqual(PLAN.warnings({ paused: true, vehicles: 0 }), ['route paused', 'no vehicle on the route']);
  assert.deepStrictEqual(PLAN.warnings(null, 'Quarry 1', info), ['Quarry 1: 3 skill point(s) unspent']);
  assert.deepStrictEqual(PLAN.warnings(null, 'Q', { status: 'Stalled: the stock is full', stock: [{ good: 'Gravel', have: 250, room: 250, unit: 't' }], skillPoints: 0 }), ['Q: Stalled: the stock is full', 'Q: Gravel stock 250 of 250 t']);
  for (const label of ['Send 150 t of Gravel', 'Demolish', 'Relocate', 'Upgrade to level 2', 'Sell']) assert.ok(PLAN.forbidden(label), label);
  for (const label of ['Send vehicles', 'Ship Gravel', 'Construction site near Mülheim Sell']) assert.ok(!PLAN.forbidden(label), label);
});

test('advisor reads money pages and depots', () => {
  assert.deepStrictEqual(PARSE.header('CI\nBALANCE\n€8,761.68\nREPUTATION\n629\nLEVEL\n13'), { cash: 8761.68, level: 13 });
  assert.deepStrictEqual(PARSE.bank('Open loans\n-€92,306.00\nAvailable to borrow\n€5,041.84\nFrom €1,000.00 up to €5,041.84, at 1.5% a day'), { open: 92306, available: 5041.84, rate: 0.015 });
  const pnl = PARSE.pnl('LINE\n\tFRI, DEC 11\tSAT, DEC 12\nContract revenue\t+€80,151.25\t+€57,784.96\nFare\t–\t+€41.52\nOperating profit\t+€71,748.81\t+€54,122.99');
  assert.strictEqual(pnl.yesterday['Contract revenue'], 80151.25);
  assert.strictEqual(pnl.yesterday.Fare, 0);
  assert.strictEqual(pnl.today['Operating profit'], 54122.99);
  assert.deepStrictEqual(PARSE.depots('Depot 1 · level 3 · 10/11\nBus depot 1 · level 2 · 1/7'), { truck: [{ level: 3, used: 10, places: 11 }], bus: [{ level: 2, used: 1, places: 7 }] });
  assert.deepStrictEqual(PARSE.upgrade('Batch per cycle\t100%\t120%\t+20%\nUpkeep per day\t€80\t€140\t+€60\nCosts €100,000.00 and takes 36 h.'), { cost: 100000, takes: '36 h', batch: 0.19999999999999996, upkeep: 60 });
});

test('advisor ranks spending against the loan interest', () => {
  const quarry = { name: 'Quarry 1', level: 1, price: 12.43, info: { makes: { good: 'Gravel', unit: 't', perHour: 30 }, upgrade: { cost: 100000, batch: 0.2, upkeep: 60 } } };
  const facts = { cash: 9000, level: 13, loans: { open: 92306, rate: 0.015 }, incomePerHour: 2900, contractNet: 70000,
    depots: { truck: [{ level: 3, used: 10, places: 11 }, { level: 3, used: 4, places: 9 }], bus: [{ level: 2, used: 1, places: 7 }] },
    bus: { fareYesterday: 0, upkeep: 145 }, idle: { samples: 100, pallets: 0.6, t: 0.05, waiting: { pallets: 0, t: 9 } }, offers: { depots: [{ n: 1, open: 10, max: 10, more: 3 }], now: { pallets: 4, t: 13 }, perHour: null }, bulk: { pool: bulkPool, perHour: 12, tippers: 3 }, production: [quarry], findings: ['x'] };
  const r = PLAN.recommend(facts), of = name => r.options.find(o => o.name.startsWith(name));
  assert.strictEqual(of('Box truck').verdict, 'no');
  assert.strictEqual(of('Tipper').verdict, 'yes');
  assert.strictEqual(of('Quarry 1 level 2').verdict, 'no');
  assert.strictEqual(of('Depot level 4').verdict, 'wait');
  assert.strictEqual(of('Another bus stop').verdict, 'no');
  assert.ok(of('Another quarry + tipper').pct > 0.1);
  assert.match(r.next, /save about \d+ h|afford it now/);
  // too little idle data: trucks are not judged
  assert.strictEqual(PLAN.recommend({ ...facts, bulk: { pool: [], perHour: 0, tippers: 3 } }).options.find(o => o.name === 'Tipper').verdict, 'wait');
  assert.deepStrictEqual(PLAN.idleShare([[1000, 2, 0, 1, 8], [2000, 0, 0, 3, 10]], 3000), { samples: 2, pallets: 0.5, t: 0, waiting: { pallets: 3, t: 9 } });
});

test('advisor sees what limits the offers', () => {
  assert.deepStrictEqual(PARSE.depotOffers('ONE-OFF\nIn progress\n5\nOpen offers\n7/9\nRECURRING\nRunning\n3/4\nOpen offers\n2/2\nLEVEL 4 BRINGS\n\tNOW\tLEVEL 4\nOpen offers\t9\t12\t+3'), { open: 7, max: 9, more: 3 });
  assert.deepStrictEqual(PLAN.arrivalRate([[1000, 't'], [2000, 't'], [3000, 'pallets']], 1000, 1000 + 36e5), { pallets: 1, t: 2 });
  assert.strictEqual(PLAN.arrivalRate([], 1000, 2000), null);
  const base = { cash: 0, level: 13, incomePerHour: 0, contractNet: 70000, depots: { truck: [{ level: 3, used: 10, places: 11 }], bus: [] }, production: [], findings: [] };
  const offers = { depots: [{ n: 1, open: 10, max: 10, more: 3 }], now: { pallets: 4, t: 13 }, perHour: null };
  const r = PLAN.recommend({ ...base, offers, bulk: { pool: bulkPool, perHour: 12, tippers: 3 }, idle: { samples: 100, pallets: 0.6, t: 0, waiting: { pallets: 0, t: 9 } } });
  const of = n => r.options.find(o => o.name === n);
  assert.strictEqual(of('Box truck').verdict, 'no');
  assert.strictEqual(of('Tipper').verdict, 'yes');
  assert.strictEqual(of('Depot level 4').verdict, 'wait');
  assert.match(of('Depot level 4').why, /13 of 17 open offers are bulk/);
});

test('recipes: a quarry has no inputs, a factory has inputs and outputs', () => {
  const q = PARSE.recipe('Recipe\n10 t of Gravel every 20 min for €15.00 a cycle');
  assert.deepStrictEqual(q, { inputs: [], outputs: [{ good: 'Gravel', unit: 't', perHour: 30 }], cost: 45 });
  const c = PARSE.recipe('6 t of Gravel and 4 t of Sand → 10 t of Concrete every 25 min for €30.00 a cycle');
  assert.deepStrictEqual(c.inputs.map(x => [x.good, x.perHour]), [['Gravel', 14.4], ['Sand', 9.6]]);
  assert.deepStrictEqual(c.outputs.map(x => [x.good, x.perHour]), [['Concrete', 24]]);
  assert.strictEqual(c.cost, 72);
  assert.strictEqual(PARSE.recipe('Sand: locked.'), null);
  const mill = PARSE.recipe('10 t of Grain become 8 pallets of Flour every 20 min for €16.00 a cycle');
  assert.deepStrictEqual(mill.inputs.map(x => [x.good, x.perHour]), [['Grain', 30]]);
  assert.deepStrictEqual(mill.outputs.map(x => [x.good, x.unit, x.perHour]), [['Flour', 'pallets', 24]]);
});

test('buyers in the stop list, with every good they take', () => {
  const b = PARSE.option('Construction site near Mülheim an der Ruhr €14.32for 1 t of Gravel buys Gravel €14.32, Sand €11.58, Limestone €5.37 · 3 km · Nordrhein-Westfalen 105% · demand today: Gravel ▲ 112.34% · 60% buyer share');
  assert.deepStrictEqual(b, { name: 'Construction site near Mülheim an der Ruhr', km: 3, prices: { Gravel: 14.32, Sand: 11.58, Limestone: 5.37 } });
  assert.deepStrictEqual(PARSE.option('Neubau XXXL-Lutz €5.20for 1 t buys Limestone · 7.8 km · x').prices, { Limestone: 5.2 });
  assert.strictEqual(PARSE.option('Quarry 1'), null);
  assert.strictEqual(PARSE.option('Warehouse near Moers · drop-off'), null);
});

test('only simple goods routes are edited', () => {
  const stops = PARSE.stops('Route 4\nSTOPS\n1. Quarry 1\nCollect Gravel\n2. Construction site near X\nSell all goods\nVEHICLES\nStoltra Kiesel #16');
  assert.deepStrictEqual(stops.map(x => x.name), ['Quarry 1', 'Construction site near X']);
  assert.ok(PLAN.manageable(stops, ['Quarry 1']));
  assert.ok(!PLAN.manageable(stops, ['Farm 1']));
  assert.ok(!PLAN.manageable([stops[0], { name: 'Hall', action: 'Deliver to project' }], ['Quarry 1']));
});

test('a factory is fed only when all inputs are ours and the product pays more', () => {
  const r = t => PARSE.recipe(t);
  const quarry = (n, good) => ({ name: n, recipe: r('10 t of ' + good + ' every 20 min for €15.00 a cycle') });
  const plant = { name: 'Concrete plant 1', recipe: r('6 t of Gravel and 4 t of Sand → 10 t of Concrete every 25 min for €30.00 a cycle') };
  const price = p => g => p[g];
  const all = [quarry('Quarry 1', 'Gravel'), quarry('Quarry 2', 'Sand'), plant];
  const good = PLAN.chains(all, price({ Gravel: 14.32, Sand: 11.58, Concrete: 26.25 }))[0];
  assert.strictEqual(good.feed, true);
  assert.strictEqual(Math.round(good.gain), 5775);
  assert.strictEqual(PLAN.chains(all, price({ Gravel: 14.32, Sand: 11.58, Concrete: 16 }))[0].feed, false);
  assert.match(PLAN.chains([quarry('Quarry 1', 'Gravel'), plant], price({ Gravel: 14, Concrete: 26 }))[0].why, /no own source for Sand/);
});

test('buyer choice: a far buyer that stretches the lap past one truck loses', () => {
  const goods = [{ good: 'Gravel', unit: 't', perHour: 30 }];
  const near = { km: 0.5, prices: { Gravel: 12.43 } }, mid = { km: 3, prices: { Gravel: 14.32 } }, far = { km: 7.1, prices: { Gravel: 14.76 } };
  const now = PLAN.valueOf(near, goods, 14.8, 1), better = PLAN.valueOf(mid, goods, 17.1, 1);
  assert.ok(PLAN.worthSwitching(now, better));
  assert.ok(better > PLAN.valueOf(far, goods, 25, 1));
  assert.ok(!PLAN.worthSwitching(better, better + 100));
  assert.strictEqual(PLAN.vehiclesFor(goods, 17), 1);
  assert.strictEqual(PLAN.vehiclesFor(goods, 30), 2);
  assert.deepStrictEqual(PLAN.shortlist([near, far, mid], goods, 0.5, 14.8, 1)[0], mid);
});

test('depot vehicle list: condition per truck, buses left out', () => {
  const list = PARSE.fleet('Vehicles 10/11\nParks: Van\nStoltra Cityliner #6\nBox truck (7.5 t) · Box\nCondition 39%\nService due\nStoltra Stadtbus #17\nCondition 99%\nStoltra Kiesel #16\nRigid truck (18 t) · Tipper\nCondition 96%\nFree slot');
  assert.deepStrictEqual(list, [{ num: 6, model: 'Stoltra Cityliner', condition: 39 }, { num: 16, model: 'Stoltra Kiesel', condition: 96 }]);
});

test('a waiting one-off job is read, a recurring one is not', () => {
  const job = PARSE.job('13 pallets · General cargo\n€187.61\nIndustrial site near Schwelm → Aldi Süd\nWaiting for a vehicle\nSend vehicles');
  assert.deepStrictEqual(job, { units: 13, unit: 'pallets', route: 'Industrial site near Schwelm → Aldi Süd', pay: 187.61 });
  assert.ok(PARSE.sameJob('13 pallets · General cargo €187.61 Industrial site near Schwelm → Aldi Süd Waiting for a vehicle', job));
  assert.strictEqual(PARSE.job('13 pallets per 24 h · General cargo\n€6.70 for 1 pallet\nA → B\nWaiting for a vehicle'), null);
});

test('trucks due for service are not counted as free', () => {
  assert.deepStrictEqual(PLAN.idleByUnit(['Stoltra Cityliner #6', 'Stoltra Cityliner #7', 'Stoltra Kiesel #18'], [6]), { pallets: 1, t: 1 });
});

// ten bulk offers like the list of Dec 12: [t, pay, km]
const bulkPool = [[38, 2113, 34.5], [36, 3539, 64.7], [34, 566, 10.8], [39, 1981, 45.7], [12, 641, 36.8], [40, 890, 17.3], [9, 768, 38.7], [16, 638, 27.4], [26, 889, 26.5], [30, 384, 6.1]]
  .map(([units, pay, km]) => ({ units, pay, km, deadline: 60 }));

test('advisor: more tippers are judged from the bulk offers', () => {
  const v = PLAN.bulkValue(bulkPool, 12);
  assert.ok(v.each > 200 && v.each < 350, 'median load, not pulled up by the one very large offer: ' + v.each);
  assert.ok(v.busy > 5 && v.perDay > 2000 && v.perDay < 4000);
  assert.strictEqual(PLAN.bulkValue([], 12).perDay, 0);
  const base = { cash: 0, level: 13, incomePerHour: 0, contractNet: 0, depots: { truck: [{ level: 3, used: 10, places: 16 }], bus: [] }, production: [], findings: [], idle: { samples: 0, pallets: 0, t: 0 } };
  const tipper = bulk => PLAN.recommend({ ...base, bulk }).options.find(o => o.name === 'Tipper');
  const yes = tipper({ pool: bulkPool, perHour: 12, tippers: 2 });
  assert.strictEqual(yes.verdict, 'yes');
  assert.match(yes.why, /you have 2 for jobs: buy one.*7 offer\(s\) need more tippers/);
  assert.strictEqual(tipper({ pool: bulkPool, perHour: 12, tippers: 9 }).verdict, 'no');
  assert.match(tipper({ pool: bulkPool.slice(0, 3), perHour: 12, tippers: 2 }).why, /still collecting/);
  assert.match(tipper({ pool: bulkPool, perHour: 12, tippers: null }).why, /not counted/);
});

test('night timetable: free slots per truck and sharing a truck between routes', () => {
  const routes = [{ id: 8, trucks: [5], departures: [30, 115], lap: 44 }];
  const night = PLAN.simulate(routes);
  assert.deepStrictEqual(night.missed, []);
  assert.deepStrictEqual(PLAN.freeSlots(night.busy[5]), [[74, 115], [159, 345]]);
  // truck 5 is on a route already but free after 02:39: it can take another contract
  const p = PLAN.planNight(30, 40, [5], routes);
  assert.ok(p && p.trucks[0] === 5);
  const both = PLAN.simulate([...routes, { id: 99, trucks: p.trucks, departures: p.departures, lap: 46 }]);
  assert.deepStrictEqual(both.missed, []);
  assert.strictEqual(PLAN.planNight(150, 44, [5], routes), null, 'night full');
  // the lowest-numbered ready truck goes first, so a departure can lose its truck
  assert.deepStrictEqual(PLAN.simulate([{ id: 1, trucks: [5, 6], departures: [30], lap: 100 }, { id: 2, trucks: [5], departures: [40], lap: 30 }]).missed, ['2@40']);
});
test('night timetable: the routes beside a truck in the editor', () => {
  const routes = [{ number: 8, name: 'PLA Holz' }, { number: 1, name: null }, { number: 11, name: 'PLA Holz Nord' }];
  assert.deepStrictEqual(PLAN.usage('PLA Holz NordPLA Holz', routes), { on: [11, 8], clean: true });
  assert.deepStrictEqual(PLAN.usage('', routes), { on: [], clean: true });
  assert.strictEqual(PLAN.usage('In service', routes).clean, false);
});

test('fleet table: a reserved truck is recognised', () => {
  assert.deepStrictEqual(PARSE.fleetRow('Stoltra Cityliner #10\nRESERVED'), { num: 10, reserved: true });
  assert.deepStrictEqual(PARSE.fleetRow('Stoltra Cityliner #11\n'), { num: 11, reserved: false });
  assert.strictEqual(PARSE.fleetRow('Vehicle'), null);
});

test('paused route: only an icon says it', () => {
  const row = icon => ({ querySelector: q => (icon && q === '[aria-label="Paused"]' ? {} : null) });
  assert.equal(PARSE.pausedRow(row(true)), true);
  assert.equal(PARSE.pausedRow(row(false)), false);
});
test('recipe after skills: shorter cycle, decimal batch', () => {
  const r = PARSE.recipe('10 t of Gravel every 16 min 48 s for €15.00 a cycle');
  assert.equal(r.outputs[0].perHour.toFixed(2), '35.71');
  assert.equal(r.cost.toFixed(2), '53.57');
  assert.equal(PARSE.recipe('10.5 t of Gravel every 15 min for €15.00 a cycle').outputs[0].perHour, 42);
});
test('greyed-out Accept says why', () => {
  assert.equal(PARSE.blocked('Terms\nYour depot “Depot 1” already runs 4 of the 4 recurring contracts its level allows. Upgrade it.\nAccept'),
    'Your depot “Depot 1” already runs 4 of the 4 recurring contracts its level allows');
});

test('offer log: appears, is taken, runs out, vanishes, gap', () => {
  const offer = (key, expiresMin, cargo = 'Bulk', units = 25) => ({ key, cargo, unit: cargo === 'Bulk' ? 't' : 'pallets', units, pay: 100, km: 10, express: false, expiresMin });
  const t0 = 1e12, min = 60000;
  let log = PLAN.trackOffers(null, [offer('old', 40)], t0);
  assert.strictEqual(log.list[0].born, false);
  log = PLAN.trackOffers(log, [offer('old', 39), offer('a', 30), offer('b', 1), offer('c', 30, 'General cargo', 9)], t0 + min);
  assert.strictEqual(log.list.find(e => e.key === 'a').born, true);
  log = PLAN.takeOffer(log, 'a');
  log = PLAN.trackOffers(log, [offer('old', 38)], t0 + 2 * min);
  const end = k => log.list.find(e => e.key === k).end;
  assert.deepStrictEqual([end('a'), end('b'), end('c'), end('old')], ['taken', 'expired', 'gone', null]);
  log = PLAN.trackOffers(log, [offer('d', 20)], t0 + 40 * min);
  assert.strictEqual(end('old'), 'unseen');
  assert.strictEqual(log.list.find(e => e.key === 'd').born, false);
  assert.strictEqual(log.spans.length, 2);
  const s = PLAN.offerStats(log, t0 + 40 * min);
  assert.strictEqual(s.kinds.bulk.taken, 1);
  assert.deepStrictEqual(s.kinds.bulk.loads, [0, 0, 4, 0]);
  assert.deepStrictEqual(s.kinds.box.loads, [1, 0, 0, 0]);
  assert.match(PLAN.offerLines(s)[0], /still collecting/);
  assert.match(PLAN.offerLines({ watched: 2, kinds: s.kinds })[1], /box: |bulk: /);
});

// ---------------- follow-ups
const truck = (number, etaSeconds, over = {}) => Object.assign({ dispatchable: true, etaSeconds, returning: false, suggested: false, capacity: 10,
  handling: { seconds: 600, amount: 10 }, vehicle: { number, conditionBp: 9500, onJob: false, reserved: false, inService: false, mayBreakDown: false } }, over);
const busy = (number, etaSeconds, freeInSeconds, over = {}) => truck(number, etaSeconds, Object.assign({ followUp: { freeInSeconds }, vehicle: { number, conditionBp: 9700, onJob: true } }, over));
const answer = vehicles => ({ vehicles, estimate: { amount: 12, deadlineSeconds: 3600, driveSeconds: 480 } });

test('follow-up: the game\'s truck answer is reduced to what matters', () => {
  const info = PARSE.vehicles(answer([truck(20, 476), busy(24, 1300, 600), { dispatchable: false, reason: 'reserved', vehicle: { number: 9 } }]));
  assert.deepStrictEqual(info.trucks.map(t => [t.num, t.busy, t.freeIn, t.condition]), [[20, false, 0, 95], [24, true, 600, 97]]);
  assert.strictEqual(PARSE.vehicles({ vehicles: [] }), null);
  assert.strictEqual(PARSE.vehicles(null), null);
});

test('follow-up: free trucks first, then the busy one that gets there soonest', () => {
  const info = PARSE.vehicles(answer([busy(30, 1800, 1500), busy(24, 1300, 600), truck(20, 476)]));
  const plan = PLAN.followPlan(info, 4, 38.7);
  assert.deepStrictEqual(plan.trucks.map(t => t.num), [20, 24]);
  assert.strictEqual(plan.finish, 1300 + 2 * 600 + 480);
});

test('follow-up: a driving time of 0 (no truck free) is worked out from the distance', () => {
  const info = PARSE.vehicles({ vehicles: [busy(24, 1300, 600)], estimate: { amount: 10, deadlineSeconds: 3700, driveSeconds: 0 } });
  assert.strictEqual(PLAN.followPlan(info, 4, 40).finish, 1300 + 2 * 600 + 600);
  assert.strictEqual(PLAN.followPlan(info, 4, 40).drive, 600);
  assert.strictEqual(PLAN.followPlan(info, 4, 200), null);
  assert.strictEqual(PLAN.followPlan(info, 4, undefined), null);
});

test('follow-up: no plan when late, worn, reserved, too many trucks or not needed', () => {
  const none = (list, max = 4) => assert.strictEqual(PLAN.followPlan(PARSE.vehicles(answer(list)), max, 38.7), null);
  none([truck(20, 476), busy(24, 3600 - 600 - 1680 + 1, 0)]);                        // one second past the margin
  none([truck(20, 476), busy(24, 600, 300, { vehicle: { number: 24, conditionBp: 4400, onJob: true } })]);
  none([truck(20, 476), busy(24, 600, 300, { vehicle: { number: 24, conditionBp: 9000, onJob: true, reserved: true } })]);
  none([truck(20, 476), busy(24, 600, 300)], 1);
  none([truck(20, 476), truck(21, 500), busy(24, 600, 300)]);                        // free trucks suffice
  assert.ok(PLAN.followPlan(PARSE.vehicles(answer([truck(20, 476), busy(24, 3600 - 600 - 1680, 0)])), 4, 38.7));
});

test('follow-up: only offers that can fit and pay are opened', () => {
  const o = { unit: 't', units: 12, km: 38.7, deadline: 60, pay: 664.3 };
  assert.strictEqual(PLAN.followWorth(o, 10, 4, 1), true);
  assert.strictEqual(PLAN.followWorth(o, 10, 4, 2), false);             // the free trucks can do it
  assert.strictEqual(PLAN.followWorth({ ...o, deadline: 40 }, 10, 4, 1), false);
  assert.strictEqual(PLAN.followWorth({ ...o, pay: 200 }, 10, 4, 1), false);
  assert.strictEqual(PLAN.followWorth({ ...o, units: 45 }, 10, 4, 1), false);
});

test('follow-up: picker rows', () => {
  assert.deepStrictEqual(PARSE.pickRow('Stoltra Kiesel #24\nFOLLOW-UP\n21 min 40 s\nCondition 97%'), { num: 24, followUp: true, eta: 1300, condition: 97 });
  assert.deepStrictEqual(PARSE.pickRow('Stoltra Kiesel #20 7 min 56 s Condition 94% Loads in 8 min'), { num: 20, followUp: false, eta: 476, condition: 94 });
  assert.strictEqual(PARSE.pickRow('All depots'), null);
});

// ---------------- night routes, truck by truck (field names and values as the game sent them, Dec 12 22:14)
const NOW = Date.parse('2026-12-12T21:14:00Z');                       // 22:14 Berlin, departures at 00:30
const onRoute = (number, backInSeconds, over = {}) => truck(number, 500, Object.assign({ backInSeconds, nextDepartureAt: '2026-12-12T23:30:00Z',
  routes: [{ name: 'PLA Zons', number: 12, nextDepartureAt: '2026-12-12T23:30:00Z' }] }, over));
const fitOf = (vehicles, amount = 6, maxTrucks = 2, now = NOW, deadlineSeconds = 2760) =>
  PLAN.freeFit(PARSE.vehicles({ vehicles, estimate: { amount, deadlineSeconds, driveSeconds: 480 } }, now), maxTrucks, 33);
const box = (number, over = {}) => truck(number, 500, Object.assign({ capacity: 15 }, over));

test('night: a truck on no route is never held back', () => {
  for (const at of ['2026-12-12T21:14:00Z', '2026-12-12T23:25:00Z', '2026-12-13T01:00:00Z'])
    assert.deepStrictEqual(fitOf([box(12)], 6, 2, Date.parse(at)), { ok: true, route: false });
});

test('night: a route truck goes only if it is home 10 minutes before its departure', () => {
  const left = 8160;                                                     // 22:14 to 00:30
  const one = back => fitOf([onRoute(8, back, { capacity: 15 })]);
  assert.strictEqual(one(1949).ok, true);
  assert.strictEqual(one(left - 600).ok, true);
  assert.deepStrictEqual(one(left - 599), { ok: false, route: true });
  assert.deepStrictEqual(one(undefined), { ok: false, route: true });   // no figure: assume the worst
  assert.strictEqual(fitOf([onRoute(8, 1949, { capacity: 15, nextDepartureAt: 'soon', routes: [{}] })]).ok, false);
});

test('night: the earliest departure of any of its routes counts', () => {
  const info = PARSE.vehicles({ vehicles: [onRoute(8, 1949, { nextDepartureAt: undefined, routes: [{ nextDepartureAt: '2026-12-13T02:00:00Z' }, { nextDepartureAt: '2026-12-12T21:30:00Z' }] })], estimate: { amount: 6, deadlineSeconds: 2760, driveSeconds: 480 } }, NOW);
  assert.strictEqual(info.trucks[0].departIn, 960);
  assert.strictEqual(PLAN.missesRoute(info.trucks[0]), true);
  assert.strictEqual(info.routed, true);
});

test('night: a free truck off route is enough even if route trucks cannot; queued and worn ones do not count', () => {
  assert.strictEqual(fitOf([onRoute(8, 9000, { capacity: 15 }), box(12)]).ok, true);
  assert.strictEqual(fitOf([box(12, { followUp: { freeInSeconds: 60 } })]).ok, false);
  assert.strictEqual(fitOf([box(12, { followUp: { freeInSeconds: 0 } })]).ok, true);
  assert.strictEqual(fitOf([box(12, { vehicle: { number: 12, conditionBp: 3900 } })]).ok, false);
  assert.strictEqual(fitOf([box(12)], 6, 2, NOW, 1700).ok, false);      // would not arrive with 8 minutes to spare
  assert.strictEqual(fitOf([box(12), onRoute(8, 9000, { capacity: 15 })], 20).ok, false);
  assert.strictEqual(fitOf([box(12), box(11)], 20).ok, true);
});

test('night: follow-ups skip trucks that would miss their route', () => {
  const plan = vehicles => PLAN.followPlan(PARSE.vehicles({ vehicles, estimate: { amount: 10, deadlineSeconds: 3600, driveSeconds: 480 } }, NOW), 4, 30);
  const q = over => onRoute(24, 2000, Object.assign({ followUp: { freeInSeconds: 100 }, vehicle: { number: 24, conditionBp: 9700, onJob: true } }, over));
  assert.ok(plan([q()]));
  assert.strictEqual(plan([q({ backInSeconds: 9000 })]), null);
  assert.strictEqual(plan([q({ nextDepartureAt: undefined, routes: [{ name: 'loop' }] })]), null);
});

test('night planner: a truck still out at 00:30 is not put on a route', () => {
  const at = m => Date.parse('2026-12-12T23:00:00Z') + m * 60000;           // m minutes after 00:00 Berlin
  assert.strictEqual(PLAN.outTonight(at(20), at(-90), 22 * 60 + 30), false);   // back 00:20
  assert.strictEqual(PLAN.outTonight(at(40), at(-90), 22 * 60 + 30), true);    // back 00:40
  assert.strictEqual(PLAN.outTonight(at(5), at(10), 10), false);
  assert.strictEqual(PLAN.outTonight(at(125), at(120), 120), true);
  assert.strictEqual(PLAN.outTonight(0, at(120), 120), false);
  assert.strictEqual(PLAN.awaySec({ back: 1949 }, {}, 30), 1949);
  assert.strictEqual(PLAN.awaySec({ back: null, eta: 500, handling: 600 }, { drive: 480 }, 40), 500 + 1200 + 480 + 600 + 600);
});

// ---------------- unattended running
test('one pallet and four-figure distances are read', () => {
  const o = PARSE.offer('1 pallet · General cargo €187.61 STANDARD A → B 1,024 km · deliver within 9 h €0.18/km Expires in 1 hour');
  assert.deepStrictEqual([o.units, o.unit, o.km, o.trucks], [1, 'pallets', 1024, 1]);
  assert.strictEqual(PARSE.sameJob('1 pallet · General cargo | €187.61 | A → B | Waiting for a vehicle', o), true);
  assert.deepStrictEqual(PARSE.cover('1 vehicle · 1 pallet of 1 pallet · first pickup in 4 min'), { sent: 1, need: 1 });
  assert.deepStrictEqual(PARSE.cover('2 vehicles · 12 t of 12 t · first pickup in 4 min'), { sent: 12, need: 12 });
  assert.strictEqual(PARSE.job('1 pallet · General cargo\n€187.61\nA → B\nWaiting for a vehicle').unit, 'pallets');
});

test('follow-up order: offers a busy truck can still reach come first', () => {
  const o = (name, units, km, deadline, pay) => ({ name, units, km, deadline, pay });
  const list = [o('big far', 25, 48.6, 66, 1416), o('four trucks', 36, 29, 70, 1252), o('two trucks', 17, 29.4, 55, 700), o('one truck', 9, 5, 60, 300), o('one truck, pays more', 9, 5, 60, 400)];
  assert.deepStrictEqual(PLAN.followOrder(list, 10).map(x => x.name), ['one truck, pays more', 'one truck', 'two trucks', 'big far', 'four trucks']);
});

test('journal: repeats collapse, size is limited, the summary counts jobs, follow-ups and problems', () => {
  const now = 1e12;
  let list = PLAN.addEvent([], now - 13 * 36e5, 'Sent: old', { pay: 999 });
  list = PLAN.addEvent(list, now - 3000, 'Sent: A', { pay: 100, follow: false });
  list = PLAN.addEvent(list, now - 2000, 'Sent: A', { pay: 100, follow: true });
  list = PLAN.addEvent(list, now - 1000, '!! error: x');
  list = PLAN.addEvent(list, now - 900, '!! error: x');
  assert.strictEqual(list.length, 4);
  const s = PLAN.journalSummary(list, [[now - 5000, 'late'], [now - 4000, 'sent'], [now - 13 * 36e5, 'pay']], now);
  assert.deepStrictEqual([s.jobs, s.pay, s.follow, s.problems.length], [2, 200, 1, 1]);
  assert.deepStrictEqual(s.looks, { sent: 1, late: 1, pay: 0, unread: 0 });
  assert.match(PLAN.journalLines(s, () => '02:00')[2], /problems: 1, last 02:00 !! error: x/);
  let full = [];
  for (let i = 0; i < 510; i++) full = PLAN.addEvent(full, i, 'line ' + i);
  assert.strictEqual(full.length, PLAN.JOURNAL.max);
  for (const quiet of ['Jobs: checking X', 'Jobs: All trucks are busy', 'Jobs: 1 truck(s), 0 tipper(s) free, no job right now', 'Jobs: no follow-up for X']) assert.match(quiet, PLAN.JOURNAL.quiet);
  for (const kept of ['Sent: A', '!! x', 'Jobs: accepted X, sending', 'Jobs: on']) assert.doesNotMatch(kept, PLAN.JOURNAL.quiet);
});

test('a standstill is reported only after 10 minutes without the loop', () => {
  const t = 1e12;
  assert.strictEqual(PLAN.awayMinutes(0, t), 0);                 // nothing was on before
  assert.strictEqual(PLAN.awayMinutes(t - 9 * 60000, t), 0);     // a long step is not a standstill
  assert.strictEqual(PLAN.awayMinutes(t - 577 * 60000, t), 577);
});

test('a line with new stops is not judged on profit for a full service day', () => {
  const fresh = { interval: 20, profit: 0, fresh: true };
  assert.strictEqual(PLAN.tune(fresh, 4, -100, 20).action, 'wait');
  assert.strictEqual(PLAN.tune(fresh, 16, -100, 20).action, 'change');
  assert.strictEqual(PLAN.tune(Object.assign({}, fresh, { fresh: false }), 4, -100, 20).action, 'change');
});


test('building stock: a listing adds a "reserved" line that must not hide the next good', () => {
  const b = PARSE.building(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'building-quarry-reserved.txt'), 'utf8'));
  assert.deepStrictEqual(b.stock.map(s => [s.good, s.have, s.room, s.reserved || 0]), [['Gravel', 160, 250, 10], ['Sand', 40, 250, 0]]);
});

test('list goods form: free units and the highest price', () => {
  assert.deepStrictEqual(PARSE.listForm(fx('list-goods.txt')), { min: 10, free: 160, top: 18.9 });
  assert.strictEqual(PARSE.openListings('0 of 10 t €18.90 Open: 10 left until x 10 of 10 t €18.90 Sold out Withdrawn'), 1);
});

test('surplus: everything above the 30 cushion, in lots of 20 or more', () => {
  assert.strictEqual(PLAN.listAmount(160), 130);
  assert.strictEqual(PLAN.listAmount(50), 20);
  assert.strictEqual(PLAN.listAmount(49), 0);
  assert.strictEqual(PLAN.listAmount(0), 0);
});

test('skill points follow the plan and are kept for the next planned skill', () => {
  assert.strictEqual(PARSE.points('Bus depot skills 0 points to spend'), 0);
  assert.strictEqual(PARSE.points('3 skill points to spend'), 3);
  assert.strictEqual(PARSE.points('nothing'), null);
  assert.deepStrictEqual(PLAN.nextSkill('depot', ['Yard lease, can be learned', 'Night shift, can be learned', 'Fast lane, can be learned, picks a branch']), { learn: 'Yard lease' });
  assert.deepStrictEqual(PLAN.nextSkill('depot', ['Yard lease, learned', 'Night shift, short of points', 'Tidy yard, can be learned']), { save: 'Night shift' });
  assert.deepStrictEqual(PLAN.nextSkill('depot', ['Long bay row, can be learned, picks a branch']), { learn: 'Long bay row' });
  assert.strictEqual(PLAN.nextSkill('bus', ['Quick doors, can be learned, picks a branch']), null);   // a new bus depot: the user picks
  assert.deepStrictEqual(PLAN.nextSkill('hq', ['Customer desk, short of points', 'Shift planning, can be learned']), { save: 'Customer desk' });
  assert.strictEqual(PLAN.nextSkill('quarry', ['Loader fleet, can be learned, picks a branch', 'Contract crews, can be learned']), null);
  assert.strictEqual(PLAN.nextSkill('other', ['Anything, can be learned']), null);
});

// ---- v0.30.0: production rigs
test('a depot panel gives places, trailer spaces and what it parks', () => {
  const d = PARSE.depotInfo(raw('depot-info.txt'));
  assert.deepStrictEqual(d, { used: 7, places: 11, free: 4, trailers: 1, parks: ['Van', 'Box truck', 'Rigid truck', 'Semi tractor'] });
  assert.strictEqual(PARSE.depotInfo('Quarry 1\nRecipe'), null);
});

test('the vehicle shop gives free places and the price of every model', () => {
  const s = PARSE.shop(raw('shop.txt'));
  assert.deepStrictEqual(s.slots, { used: 7, places: 11 });
  assert.deepStrictEqual(s.spaces, { used: 4, places: 4 });
  const price = n => (s.models.find(m => m.name === n) || {}).price;
  assert.strictEqual(price('Norrig Zugpferd'), 9000);
  assert.strictEqual(price('Grubner Schwerzug'), 12000);
  assert.strictEqual(price('Grubner Low-loader'), 9000);
  assert.strictEqual(s.models.some(m => m.name.includes('#')), false);
  assert.strictEqual(PARSE.shop('nothing'), null);
});

test('a route row lists its vehicles', () => {
  assert.deepStrictEqual(PARSE.routeVehicles('Route 34\nVEHICLES\nGrubner Schwerzug #50\nEdit'), [{ model: 'Grubner Schwerzug', num: 50 }]);
});

test('route shapes: sell, feed and chain', () => {
  const names = ['Forestry 1', 'Sawmill 1', 'Farm 2', 'Mill 2'], st = (...a) => a.map(([name, action]) => ({ name, action }));
  assert.strictEqual(PLAN.shapeOfStops(st(['Forestry 1', 'Collect Logs'], ['Sawmill 1', 'Supply Logs · Collect Timber'], ['Site near Haan', 'Sell Timber']), names), 'chain');
  assert.strictEqual(PLAN.shapeOfStops(st(['Farm 2', 'Collect Grain'], ['Mill 2', 'Supply Grain']), names), 'feed');
  assert.strictEqual(PLAN.shapeOfStops(st(['Mill 2', 'Collect Flour'], ['Edeka Kuhland', 'Sell Flour']), names), 'sell');
  assert.strictEqual(PLAN.shapeOfStops(st(['Forestry 1', 'Sell Logs'], ['Mill 2', 'Supply']), names), null);
  assert.strictEqual(PLAN.shapeOfStops(st(['Forestry 1', 'Collect Logs'], ['Sawmill 1', 'Supply Logs'], ['Sawmill 1', 'Sell']), names), null);
});

test('rigs: which vehicles haul which goods', () => {
  assert.strictEqual(PLAN.rigOf('Logs'), 'heavy');
  assert.strictEqual(PLAN.rigOf('Timber'), 'heavy');
  assert.strictEqual(PLAN.rigOf('Grain'), 'tipper');
  assert.strictEqual(PLAN.rigOf('Flour'), 'box');
  assert.strictEqual(PLAN.rigOf('Milk'), null);
  assert.strictEqual(PLAN.RIGS.heavy.cost, 21000);
  assert.strictEqual(PLAN.RIGS.tipper.cost, 15000);
});

test('a source that mostly feeds one factory gets a feed loop, a heavy log-to-timber pair a chain', () => {
  const r = t => PARSE.recipe(t), g = t => r(t).outputs;
  const mill = { name: 'Mill 2', recipe: r('10 t of Grain → 6 pallets of Flour every 20 min for €10.00 a cycle') };
  const farm = g('30 t of Grain every 60 min for €5.00 a cycle');
  assert.strictEqual(PLAN.shapeFor(farm, [mill]).shape, 'feed');
  assert.strictEqual(PLAN.shapeFor(g('60 t of Grain every 60 min for €5.00 a cycle'), [mill]).shape, 'sell');
  assert.strictEqual(PLAN.shapeFor(farm, []).shape, 'sell');
  const saw = { name: 'Sawmill 1', recipe: r('10 t of Logs → 8 t of Timber every 20 min for €10.00 a cycle') };
  assert.strictEqual(PLAN.shapeFor(g('30 t of Logs every 60 min for €5.00 a cycle'), [saw]).shape, 'chain');
  assert.strictEqual(PLAN.pairFirst({ name: 'Forestry 2' }, [{ name: 'Sawmill 1' }, { name: 'Sawmill 2' }])[0].name, 'Sawmill 2');
});

test('buying: only what would be used, with reserve and limits', () => {
  const ok = { cash: 400000, cost: 21000, perDay: 9000, boughtToday: 0, boughtPass: 0, used: 1 };
  assert.strictEqual(PLAN.mayBuy(ok), null);
  assert.ok(PLAN.mayBuy({ ...ok, cash: 30000 }), 'reserve');
  assert.strictEqual(PLAN.mayBuy({ ...ok, perDay: 600 }), null, 'a slow payback is allowed');
  assert.ok(PLAN.mayBuy({ ...ok, used: 0.3 }), 'mostly empty');
  assert.ok(PLAN.mayBuy({ ...ok, used: undefined }), 'use unknown');
  assert.strictEqual(PLAN.mayBuy({ ...ok, perDay: 3000 }), null, 'a week is fine');
  assert.strictEqual(PLAN.mayBuy({ ...ok, cash: 30000, loan: 50000 }), null, 'loan room counts');
  assert.ok(PLAN.mayBuy({ ...ok, perDay: 0 }), 'no gain');
  assert.ok(PLAN.mayBuy({ ...ok, boughtPass: 4 }), 'per pass');
  assert.ok(PLAN.mayBuy({ ...ok, boughtToday: 12 }), 'per day');
});

test('a rig goes to a depot that parks it and has room', () => {
  const d = (n, free, trailers, parks) => ({ n, free, trailers, parks });
  const all = ['Box truck', 'Semi tractor'];
  assert.strictEqual(PLAN.pickDepot([d(4, 3, 0, ['Box truck']), d(3, 1, 1, all), d(2, 2, 0, all)], PLAN.RIGS.heavy).n, 3);
  assert.strictEqual(PLAN.pickDepot([d(1, 0, 2, all), d(4, 3, 0, ['Box truck'])], PLAN.RIGS.heavy), null);
  assert.strictEqual(PLAN.pickDepot([d(4, 3, 0, ['Box truck'])], PLAN.RIGS.box).n, 4);
});

test('purchase button guard: shop link and a price near the listed one only', () => {
  assert.strictEqual(PLAN.allowedBuy('Buy vehicle', 0), true);
  assert.strictEqual(PLAN.allowedBuy('Buy for €12,000.00', 12000), true);
  assert.strictEqual(PLAN.allowedBuy('Buy for €12,000', 12000), true);
  assert.strictEqual(PLAN.allowedBuy('Buy for €13,300', 12000), false);
  assert.strictEqual(PLAN.allowedBuy('Buy for €9,000', 0), false);
  assert.strictEqual(PLAN.allowedBuy('Buy 5 Coins', 12000), false);
  assert.strictEqual(PLAN.allowedBuy('Sell vehicle', 12000), false);
  assert.strictEqual(PLAN.forbidden('Buy for €12,000'), true, 'the general click guard still refuses every Buy');
});

test('trailer coupling picks the trailer of the tractor size', () => {
  const list = ['Trailer #10 · 27 t', 'Trailer #16 · 35 t'];
  assert.strictEqual(PLAN.trailerOption(list, 35), 1);
  assert.strictEqual(PLAN.trailerOption(list, 27), 0);
  assert.strictEqual(PLAN.trailerOption(list, 40), -1);
});

test('a rig earns less when the source cannot fill it', () => {
  const base = { rate: 45, lap: 60, size: 30, value: 20, km: 5, unit: 't' };
  assert.ok(PLAN.rigGain({ ...base, have: 0 }) > PLAN.rigGain({ ...base, have: 1 }));
  assert.ok(PLAN.rigGain({ ...base, have: 2 }) < 1);
});

test('the shop teaches class and load of every model', () => {
  const s = PARSE.shop(raw('shop.txt')), by = n => s.models.find(m => m.name === n);
  assert.deepStrictEqual([by('Stoltra Cityliner').kind, by('Stoltra Cityliner').body, by('Stoltra Cityliner').load, by('Stoltra Cityliner').unit], ['Box truck', 'Box', 15, 'pallets']);
  assert.deepStrictEqual([by('Grubner Low-loader').kind, by('Grubner Low-loader').body, by('Grubner Low-loader').load, by('Grubner Low-loader').tier], ['Trailers', 'Low-loader', 35, 3]);
  assert.deepStrictEqual([by('Norrig Zugpferd').kind, by('Norrig Zugpferd').pulls, by('Norrig Zugpferd').tier], ['Semi tractor', true, 2]);
  assert.strictEqual(by('Container chassis'), undefined);
  assert.strictEqual(by('Norrig Container trailer').unit, 'TEU');
});

test('a good no table knows is carried by its unit; an unknown unit is not guessed', () => {
  assert.strictEqual(PLAN.rigOf('Logs'), 'heavy');
  assert.strictEqual(PLAN.rigOf('Milk'), null);
  PLAN.GOODS.Chalk = 't';
  assert.strictEqual(PLAN.rigOf('Chalk'), 'tipper');
  delete PLAN.GOODS.Chalk;
});

test('no pause between clicks is configured any more', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  assert.ok(!/clickMinSec|clickMaxSec|nextClick/.test(src));
});

// ---- 0.32.0: the jobs button reads the game's own vehicle answer; any truck, any cargo kind
test('vehicle answer: calculation, categories and reasons come from the game', () => {
  const veh = (number, cat, extra = {}) => ({ vehicle: { number, model: { id: 'm' + number }, cargoCategory: { id: cat }, conditionBp: 9000, reserved: false, trailer: null }, dispatchable: true, etaSeconds: 100, handling: { seconds: 300 }, capacity: 10, ...extra });
  const semi = (number, cat) => ({ ...veh(number, '', {}), vehicle: { number, model: { id: 'zug' }, cargoCategory: { id: '' }, conditionBp: 9000, trailer: { cargoCategory: { id: cat }, capacity: 27 } }, capacity: 27 });
  const j = { vehicles: [veh(1, 'bulk'), semi(2, 'bulk'), veh(3, 'bulk', { dispatchable: false, reason: 'reserved', capacity: 0, etaSeconds: null }), semi(4, 'heavy', { }) ].map((x, i) => i === 3 ? { ...x, dispatchable: false, reason: 'wrong_cargo', needsBody: { id: 'tipper' }, capacity: 0, etaSeconds: null } : x),
    estimate: { verdict: 'on_time', amount: 28, deadlineSeconds: 4020, driveSeconds: 733, totalSeconds: 2888, carries: 28, costs: { totalCents: 21043, metres: 264016, profitCents: 120043, vehicles: [{}, {}] } } };
  const r = PARSE.vehicles(j);
  assert.strictEqual(r.calc.profit, 1200.43);
  assert.strictEqual(r.calc.cost, 210.43);
  assert.strictEqual(Math.round(r.calc.spare * 60), 1132);
  assert.strictEqual(Math.round(r.calc.delivery * 60), 2888);
  assert.strictEqual(r.calc.vehicles, 2);
  assert.deepStrictEqual(r.trucks.map(t => [t.num, t.cat]), [[1, 'bulk'], [2, 'bulk']]);
  assert.deepStrictEqual(r.all.map(x => [x.num, x.ok, x.reason, x.needs]), [[1, true, '', ''], [2, true, '', ''], [3, false, 'reserved', ''], [4, false, 'wrong_cargo', 'tipper']]);
});
test('offers of any cargo kind and unit are read', () => {
  const o = PARSE.offer('6 TEU · Container €900.00 STANDARD Hafen A → Lager B 40.0 km · deliver within 2 h €22.50/km Expires in 8 minutes');
  assert.strictEqual(o.unit, 'teu'); assert.strictEqual(o.cargo, 'Container'); assert.strictEqual(o.units, 6);
  const r = PARSE.offer('8 pallets · Refrigerated €500.00 STANDARD A → B 20.0 km · deliver within 1 h €10.00/km Expires in 8 minutes');
  assert.strictEqual(r.unit, 'pallets'); assert.strictEqual(r.cargo, 'Refrigerated');
  assert.strictEqual(PARSE.cover('2 vehicles · 6 TEU of 6 TEU · first pickup in 4 min').need, 6);
});
test('free trucks: any model the shop taught, buses never', () => {
  const unit = n => ({ 'Velmar Pendler': 'pallets', 'Grubner Schwerzug': 't' })[n] || (n === 'Stoltra Kiesel' ? 't' : null);
  const names = ['Velmar Pendler #70', 'Grubner Schwerzug #61 + Trailer #17', 'Stoltra Stadtbus #17', 'Stoltra Kiesel #5'];
  assert.deepStrictEqual(PLAN.idleByUnit(names, [], unit, n => n === 'Grubner Schwerzug' ? 3 : 1), { pallets: 1, t: 4 });
  assert.deepStrictEqual(PLAN.idleNums(names, [5]), [70, 61]);
});
test('the jobs button reads the calculation from the game answer first', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  assert.ok(/info\.calc|info && info\.calc/.test(src));
  assert.ok(!/VEHICLES\[m\[1\]\]\) continue/.test(src), 'the service list must not be limited to three models');
});

test('bus stops still being built are counted, not named', () => {
  const b = PARSE.busBuildings('Bus depot 1 · level 2 · 1/7\nA · home 1 · destination 2\nB · being built, ready Dec 18, 2026, 7:32 PM\nConcrete plant 2 · being built, ready on Dec 19, 2026, 7:14 AM\n2 of 25 bus stops');
  assert.strictEqual(b.building, 1);
  assert.strictEqual(b.names.length + b.building, b.stops);
});

// texts captured live on Dec 18 2026 (the pass once failed on them)
test('buyer price block with a buyer share and a takes line', () => {
  const t = '2\nWSVD / Wasser-Sport-Verein Düsseldorf Rudergesellschaft von 1893 e.V.\nSell\nLogs\n€8.05 for 1 t · demand today ▲ 109.7% · 60% buyer share\ntakes 475 t of 480 t · +48 t an hour\nSell\nSell for\nAll goods that apply here';
  assert.deepStrictEqual(PARSE.sellPrice(t, 'Logs'), { price: 8.05, demand: 109.7 });
  assert.strictEqual(PARSE.sellPrice(t, 'Gravel'), null);
  assert.strictEqual(PARSE.sellPrice('2\nAldi\nSell\nSell\nSell for\nAll goods that apply here', 'Flour'), null, 'a block without lines is "not there yet", not a price');
});

test('stop list entry of a timber buyer', () => {
  const o = PARSE.option('Construction site near Hilden€27.05for 1 tbuys Timber · 0.9 km · Nordrhein-Westfalen 105% · demand today ▲ 106.96%');
  assert.deepStrictEqual(o, { name: 'Construction site near Hilden', km: 0.9, prices: { Timber: 27.05 } });
});

test('a warehouse panel has no recipe', () => {
  const b = PARSE.building('Warehouse 1\nWarehouse level 1\n0 of 60 pallets\n0 of 40 t\nUpkeep €60.00/day');
  assert.ok(!b || !b.recipe || !b.recipe.outputs.length);
});

test('diag row formatter keeps the end of the HTML and the text of a stop row without price lines', () => {
  const html = '<div class="a" id="x"><span aria-hidden="true">2</span><svg viewBox="0 0 1 1"><path d="M0"></path></svg><button aria-expanded="true">WSVD</button></div>' + '<p>filler</p>'.repeat(200) + '<label>Sell for</label><select><option>All goods that apply here</option></select>';
  const d = PARSE.diagRow(html, '2\nWSVD\nSell\nSell for\nAll goods that apply here');
  assert.strictEqual(d.text, '2 WSVD Sell Sell for All goods that apply here');
  assert.ok(d.html.length <= 700 && d.html.endsWith('</select>'), 'the HTML kept is the END of the row');
  assert.ok(!/class=|id=|<svg|<path/.test(d.html), 'noise attributes and icons are dropped');
  const long = PARSE.diagRow('', 'word '.repeat(400));
  assert.ok(long.text.length <= 610 && long.text.includes(' ... '), 'long text keeps head and end');
  assert.deepStrictEqual(PARSE.diagRow(null, null), { text: '', html: '' });
  assert.strictEqual(PARSE.sellPrice(d.text.replace(/ /g, '\n'), 'Logs'), null, 'the logged text of a row without lines gives no price');
});

test('planLines (0.34.35): with two depots, 4+ stops on no line get a new line, 3 stay loose', () => {
  const l = (number, stops) => ({ number, name: 'PLA', paused: false, stops });
  const four = PLAN.planLines([l(1, ['A', 'B'])], ['A', 'B', 'C', 'D', 'E', 'F'], 5, 2);
  assert.deepStrictEqual(four.create, ['C', 'D', 'E', 'F']);
  const three = PLAN.planLines([l(1, ['A', 'B'])], ['A', 'B', 'C', 'D', 'E'], 5, 2);
  assert.strictEqual(three.create, null);
});
