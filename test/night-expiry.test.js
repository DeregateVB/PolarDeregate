// v0.56.3: a night route must be able to deliver before the contract ends. Fixture: Maple Ranch as read live on Dec 22, 07:46.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return src.slice(a, b); };

const maple = { units: 18, unit: 'pallets', cargo: 'Refrigerated', unitPay: 313.05, pair: 'Maple Ranch, Rodau → Lidl, Herne', from: 'Maple Ranch, Rodau', to: 'Lidl, Herne',
  period: 3, periods: 3, endsMin: 720, delivered: 0, onway: 0, assigned: 0, required: 18 };
const NOW = 7 * 60 + 46, DEPART = [30, 35];
const why = (over, departures = DEPART, lap = 60, now = NOW) => PLAN.nightExpiry({ ...maple, ...over }, departures, lap, 12, now);
const wait = d => (d - NOW + 1440) % 1440;

test('the live case: 12 h left, departures at 00:30 and 00:35 are too late', () => {
  assert.match(why({}), /ends in 12 h/);
  assert.match(why({}, null), /ends in 12 h/, 'no night timetable at all can do it');
});

test('departure and delivery before the end: allowed, on the minute too', () => {
  assert.strictEqual(why({ endsMin: wait(35) + 60 }), null);
  assert.strictEqual(why({ endsMin: 1440 }), null);
});

test('departure before the end but delivery after it, or the end falls inside the run: rejected', () => {
  assert.match(why({ endsMin: wait(35) + 59 }), /2 load/);
  assert.match(why({ endsMin: wait(30) + 1 }), /2 load/);
});

test('departure after the end: rejected', () => assert.ok(why({ endsMin: wait(30) - 1 })));

test('no night window left before the end (07:00, ends 19:00)', () => assert.ok(why({ endsMin: 720 }, null, 30, 420)));

test('inside the night: a departure already past counts as tomorrow', () => {
  assert.strictEqual(why({ endsMin: 200 }, null, 60, 60), null);
  assert.ok(why({ endsMin: 200 }, DEPART, 60, 60));
});

test('too few departures for the pallets: insufficient vehicle time', () => {
  assert.match(why({ endsMin: 1440 }, [30]), /2 load/);
  assert.strictEqual(why({ endsMin: 1440, delivered: 6 }, [30]), null, 'twelve left: one load is enough');
  const busy = [{ id: 1, trucks: [1], departures: [], lap: 60 }];
  assert.strictEqual(PLAN.planNight(18, 60, [1], busy, 12), null, 'and a truck booked all night gives no plan at all');
});

test('unknown duration or end is never taken as feasible', () => {
  for (const lap of [0, null, NaN]) assert.match(why({ endsMin: 1440 }, DEPART, lap), /duration is unknown/);
  for (const bad of [{ endsMin: undefined }, { required: undefined }, { delivered: NaN }]) assert.match(why(bad), /cannot be read/);
  assert.ok(why({ endsMin: 0 }), 'an unreadable countdown is parsed as 0');
});

test('further periods: planned as before, however little of this one is left', () => {
  assert.strictEqual(why({ period: 2, endsMin: 30 }), null);
});

test('nothing outstanding in the last period: no route', () => assert.match(why({ delivered: 6, onway: 12 }), /nothing is left/));

test('a group on one route: every member must make its own end; one with further periods keeps the route', () => {
  const g = list => PLAN.nightExpiry({ pair: maple.pair, units: 36, list }, DEPART, 60, 18, NOW);
  assert.strictEqual(g([{ ...maple, endsMin: 1440 }, { ...maple, endsMin: 1440 }]), null);
  assert.ok(g([maple, { ...maple, endsMin: 1440 }]));
  assert.strictEqual(g([maple, { ...maple, period: 1 }]), null);
});

async function make(contract, { lap = 60, km = 40 } = {}) {
  const saved = [], logs = [];
  const env = { nightExpiry: PLAN.nightExpiry, lapEstimate: () => 60, berlinMinutes: () => NOW, poolFor: () => [{ num: 56 }], bestPlan: () => ({ trucks: [56, 99], departures: DEPART, cap: 12 }),
    load: (k, d) => k === 'km' ? (km === null ? {} : { [maple.pair]: km }) : d, save() {}, openEditor: async () => {}, scheduleMode: async () => {}, setDepot: async () => {}, closeEditor: async () => {},
    form: () => ({ querySelectorAll: () => [{ type: 'text' }] }), need: v => v, setValue() {}, nap: async () => {}, routeName: () => 'PLA x', addStop: async () => {}, setTicks: async () => {}, editorLap: () => lap,
    setDepartures: async () => {}, saveForm: async () => saved.push(1), readRoutes: async () => [{ vehicles: 2, departures: DEPART, from: 1 }], serves: () => true, actions: [], log: m => logs.push(m), hhmm: String };
  const run = vm.runInContext(cut('  const nightLap = ', '  async function repairRoute') + '; makeRoute', vm.createContext(env));
  return { out: await run(contract, [1, 2], 60, false, [], []), saved: saved.length };
}

test('route creation: the planned timetable is checked before saving', async () => {
  const late = await make(maple);
  assert.strictEqual(late.saved, 0);
  assert.match(late.out, /ends in 12 h/);
  const fine = await make({ ...maple, endsMin: 1440 });
  assert.deepStrictEqual([fine.saved, fine.out], [1, true]);
});

test('route creation with no duration from anywhere saves nothing', async () => {
  const r = await make({ ...maple, endsMin: 1440 }, { lap: 0, km: null });
  assert.strictEqual(r.saved, 0);
  assert.match(r.out, /duration is unknown/);
});

test('the night pass judges before it opens the editor, and repair before it changes anything', () => {
  const pass = cut('  async function nightPass(dry) {', '  async function night(dry) {');
  assert.ok(pass.indexOf('const tooLate = ') < pass.indexOf('if (!r) done = await makeRoute'));
  assert.match(pass, /if \(typeof done === 'string'\) \{ cannot\(done\); continue; \}/);
  const repair = cut('  async function repairRoute', '  async function resumeRoute');
  assert.ok(repair.indexOf('if (late) return late;') < repair.indexOf('openEditor'));
});
