// Guards for the half-rendered route editor (v0.34.15), the diag formatter (v0.34.20) and version drift.
// tick() and setActions() live inside the browser-only part of the script, so the tests cut their real source
// out of the file and run it against a small fake of the editor's check boxes (no browser, no extra packages).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { PARSE } = require('../polarlogix-dispatch-advisor.user.js');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'polarlogix-dispatch-advisor.user.js'), 'utf8');

const cut = head => {
  const i = src.indexOf(head);
  assert.ok(i >= 0, 'script no longer contains: ' + head);
  const j = src.indexOf('\n  }\n', i);
  assert.ok(j > i, 'cannot find the end of: ' + head);
  return src.slice(i, j + 4);
};
const NEED = "const need = (v, why) => { if (!v) throw new Abort(why); return v; };";
assert.ok(src.includes(NEED) && src.includes('class Abort extends Error {}'), 'need()/Abort changed: update test/guards.test.js');

// a check box of the editor: label text, value, checked; `sticks: false` is a box that ignores clicks
const box = (label, { value = '', checked = false, sticks = true } = {}) => ({ label, value, checked, clicks: 0, click() { this.clicks++; if (sticks) this.checked = !this.checked; } });

// world.boxes() is what the editor shows right now; `appearAfter` calls of it return an empty (half-rendered) editor first
function load(world) {
  let clock = 0, calls = 0;
  const list = () => (calls++ < (world.appearAfter || 0) ? [] : world.all);
  const ctx = vm.createContext({
    Date: { now: () => (clock += 100) },   // a fake clock: a 4 s wait ends after 40 polls
    sleep: ms => new Promise(r => setTimeout(r, 1)), nap: async () => {}, S: { pollMs: 1 },
    form: () => (world.noForm ? null : { querySelectorAll: () => list() }),
    openStop: async () => () => ({ querySelectorAll: () => list() }),
    labelOf: b => b.label, touch: () => {},
  });
  const code = ['class Abort extends Error {}', NEED, cut('async function waitFor(fn, timeout = 20000) {'), cut('async function tick(ids) {'), cut('async function setActions(i, want) {'), '({ tick, setActions, Abort })'].join('\n');
  return vm.runInContext(code, ctx);
}

test('tick: an editor without the truck box ends in a clear Abort, not a TypeError', async () => {
  const { tick, Abort } = load({ all: [box('', { value: 'other-truck' })] });
  await assert.rejects(() => tick(['abcdef123456']), e => e instanceof Abort && /abcdef12 is not in the editor list/.test(e.message));
  const half = load({ all: [] });
  await assert.rejects(() => half.tick(['abcdef123456']), e => e instanceof half.Abort && !(e instanceof TypeError));
});

test('tick: waits for a half-rendered editor, then ticks the box once', async () => {
  const b = box('', { value: 'truck-1' });
  const { tick } = load({ all: [b], appearAfter: 6 });
  await tick(['truck-1']);
  assert.strictEqual(b.checked, true);
  assert.strictEqual(b.clicks, 1);
});

test('tick: a truck that is ticked already is left alone; a box that ignores the click is an Abort', async () => {
  const on = box('', { value: 't', checked: true });
  await load({ all: [on] }).tick(['t']);
  assert.strictEqual(on.clicks, 0);
  const dead = box('', { value: 't', sticks: false });
  const env = load({ all: [dead] });
  await assert.rejects(() => env.tick(['t']), e => e instanceof env.Abort && /could not be ticked/.test(e.message));
});

test('setActions: a stop without the wanted switch is an Abort and nothing gets clicked', async () => {
  const c = box('Collect', { checked: true }), s = box('Supply');
  const env = load({ all: [c, s] });
  await assert.rejects(() => env.setActions(2, ['Sell']), e => e instanceof env.Abort && /stop has no Sell switch/.test(e.message));
  assert.strictEqual(c.clicks + s.clicks, 0);
});

test('setActions: waits for a half-rendered stop, sets the wanted switch first, then clears the others', async () => {
  const order = [];
  const mk = (n, checked) => { const b = box(n, { checked }); const click = b.click; b.click = function () { order.push(n); click.call(this); }; return b; };
  const c = mk('Collect', true), s = mk('Supply', true), sell = mk('Sell', false);
  const env = load({ all: [c, s, sell], appearAfter: 5 });
  await env.setActions(2, ['Sell']);
  assert.deepStrictEqual([c.checked, s.checked, sell.checked], [false, false, true]);
  assert.strictEqual(order[0], 'Sell', 'the wanted switch comes first: a stop may never be left without an action');
  const both = [box('Supply'), box('Collect'), box('Sell')];
  await load({ all: both }).setActions(1, ['Supply', 'Collect']);
  assert.deepStrictEqual(both.map(b => b.checked), [true, true, false]);
});

test('setActions: a switch that ignores the click ends in "could not set the stop"', async () => {
  const env = load({ all: [box('Sell', { sticks: false }), box('Collect', { checked: true }), box('Supply')] });
  await assert.rejects(() => env.setActions(2, ['Sell']), e => e instanceof env.Abort && /could not set the stop/.test(e.message));
});

test('PARSE.diagRow edge cases', () => {
  assert.deepStrictEqual(PARSE.diagRow(), { text: '', html: '' });
  assert.strictEqual(PARSE.diagRow(null, 42).text, '42');
  assert.strictEqual(PARSE.diagRow('', 'x'.repeat(600)).text.length, 600, 'exactly the limit is not cut');
  const cutText = PARSE.diagRow('', 'a'.repeat(300) + 'b'.repeat(301)).text;
  assert.ok(cutText.startsWith('a'.repeat(300) + ' ... ') && cutText.endsWith('b'.repeat(300)), 'long text keeps head and end');
  assert.strictEqual(PARSE.diagRow('<p>abcdefgh</p>', '', 5).html, 'gh</p>'.slice(-5), 'htmlMax keeps the END');
  assert.ok(!/class=|data-state|id=|<path/.test(PARSE.diagRow('<a class="x" data-state="open" id="y"><svg viewBox="0 0 1 1"><path d="M0"></path></svg>t</a>', '').html));
  assert.ok(!/\n|\t|\s{2}/.test(PARSE.diagRow('<div>\n\t a\n\n b </div>', ' a \n\t b ').html + PARSE.diagRow('', ' a \n\t b ').text), 'whitespace is collapsed');
});

test('version references in package.json, README and docs/features.md match the script', () => {
  const v = src.match(/const VERSION = '([^']+)'/)[1];
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, v);
  assert.ok(fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('(current: **' + v + '**)'), 'README.md "current" version');
  assert.ok(fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8').includes('Current version: ' + v + '.'), 'docs/features.md "Current version"');
});

test('the limits written in README and docs match the code', () => {
  const R = src.match(/const ROUTING = \{[\s\S]*?\n  \};/)[0], S = src.match(/const S = \{[^}]*\}/)[0];
  assert.match(R, /cashReserve: 20000/); assert.match(R, /paybackDays: 5\b/); assert.match(R, /buyPerPass: 2\b/); assert.match(R, /buyPerDay: 4\b/);
  assert.match(S, /serviceMaxEur: 1500/);
});

test('PARSE.optionDiag says what the stop list held when a buyer is missing', () => {
  const list = ['Quarry 1', 'Construction site near Mettmann \u20ac14.10 for 1 t buys Gravel \u00b7 1.9 km', 'Construction site near Velbert \u20ac9.00 for 1 t buys Gravel \u00b7 7 km'];
  const d = PARSE.optionDiag(list, 'Construction site near Mettmann', { km: 1.9, prices: { Gravel: 14.32 } });
  assert.match(d, /^ \[list 3, same name 1: "Construction site near Mettmann \u20ac14\.10/);
  assert.match(d, /expected km 1\.9 prices \{"Gravel":14\.32\}\]$/);
  assert.match(PARSE.optionDiag([], 'X'), /list 0, same name 0\]$/);
  assert.match(PARSE.optionDiag(null, 'X', { plain: true }), /list 0, same name 0\]$/);
});

// texts captured live on Dec 18 2026, 20:52 (route editor of Quarry 1 with Concrete plant 1 as supply stop; 9 sites are named Mettmann)
test('PARSE.sameBuyer finds a buyer again although the list shows other goods and another km', () => {
  const full = PARSE.option('Construction site near Mettmann \u20ac28.03for 1 t of Concrete buys Gravel \u20ac14.06, Sand \u20ac11.50, Limestone \u20ac4.95, Concrete \u20ac28.03 \u00b7 2.4 km \u00b7 Nordrhein-Westfalen 105% \u00b7 demand today: Gravel \u25b2 110.34%');
  const concreteOnly = PARSE.option('Construction site near Mettmann \u20ac28.03for 1 t buys Concrete \u00b7 1.5 km \u00b7 Nordrhein-Westfalen 105% \u00b7 demand today \u25b2 107.96%');
  const other = PARSE.option('Construction site near Mettmann \u20ac28.51for 1 t buys Concrete \u00b7 1.5 km \u00b7 Nordrhein-Westfalen 105% \u00b7 demand today \u25b2 107.96%');
  const expected = { name: 'Construction site near Mettmann', km: 2.4, prices: { Gravel: 14.06, Concrete: 28.03 } };
  assert.deepStrictEqual(Object.keys(full.prices), ['Gravel', 'Sand', 'Limestone', 'Concrete']);
  assert.ok(PARSE.sameBuyer(full, expected), 'the same site, more goods listed');
  assert.ok(PARSE.sameBuyer(concreteOnly, expected), 'the same site, only Concrete listed, other km');
  assert.ok(!PARSE.sameBuyer(other, expected), 'another site of the same name has another Concrete price');
  assert.ok(!PARSE.sameBuyer(PARSE.option('Aldi \u20ac28.03for 1 t buys Concrete \u00b7 1 km'), expected), 'another name');
  assert.ok(!PARSE.sameBuyer(PARSE.option('Construction site near Mettmann \u20ac3.00for 1 t buys Sand \u00b7 1 km'), { name: 'Construction site near Mettmann', prices: { Gravel: 14.06 } }), 'no good in common is no match');
  assert.ok(!PARSE.sameBuyer(null, expected) && !PARSE.sameBuyer(expected, undefined));
});

test('PARSE.lapDiag and the fuller PARSE.optionDiag', () => {
  assert.match(PARSE.lapDiag('Stops 1. Forestry 2 End: back at Depot 1 A lap takes about 6 min 53 s. How does this come about?'), /^ \[form "Stops 1\. Forestry 2 End: back at Depot 1 A lap takes about/);
  assert.match(PARSE.lapDiag('no such line here'), /has no End line, last "no such line here"\]$/);
  assert.match(PARSE.lapDiag(null), /has no End line, last ""\]$/);
  const d = PARSE.optionDiag(['Quarry 1', 'Warehouse near X \u00b7 pickup', 'Aldi \u20ac1.00for 1 t buys Gravel \u00b7 2 km'], 'Port near Sankt Peter', { km: 10.9, prices: { Logs: 7.65 } });
  assert.match(d, /same name 0, head \["Quarry 1","Warehouse near X \u00b7 pickup"\] tail \["Warehouse near X \u00b7 pickup","Aldi/);
  assert.match(d, /expected km 10\.9 prices \{"Logs":7\.65\}\]$/);
});

test('freshLap: waits out the stale lap figure after an edit, then returns the new one', async () => {
  const i = src.indexOf('  let lastEdit = '), j = src.indexOf('\n  };\n', src.indexOf('const freshLap = ')) + 6;
  assert.ok(i > 0 && j > i, 'lastEdit/touch/freshLap moved: update test/guards.test.js');
  const run = async (timeline, rowsAt = () => 2, wantRows) => {   // timeline(ms since the edit) -> lap shown by the editor
    let clock = 1e6, t = 0;
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async ms => { clock += 100; }, S: { pollMs: 100 }, stopRows: () => new Array(rowsAt(clock - 1e6)) });
    const code = 'let n = 0; const editorLap = () => TL(Date.now() - T0);\n' + src.slice(i, j) + '\n({ touch, freshLap })';
    ctx.TL = timeline; ctx.T0 = clock;
    const env = vm.runInContext(code, ctx);
    env.touch(wantRows);
    return env.freshLap();
  };
  assert.strictEqual(await run(ms => (ms < 550 ? 17.4 : 14.9)), 14.9, 'stale 17.4 is not returned, the new 14.9 is');
  assert.strictEqual(await run(ms => 14.9), 14.9, 'an unchanged lap is returned after 1.5 s');
  assert.strictEqual(await run(ms => (ms < 800 ? null : 12)), 12, 'a missing line is waited for');
  assert.strictEqual(await run(ms => null), null, 'a line that never appears gives null after the limit');
});

test('freshLap: does not read while the editor still shows fewer stops than the edit led to', async () => {
  const i = src.indexOf('  let lastEdit = '), j = src.indexOf('\n  };\n', src.indexOf('const freshLap = ')) + 6;
  const run = async (lapAt, rowsAt, want) => {
    let clock = 1e6;
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 100; }, S: { pollMs: 100 }, stopRows: () => new Array(rowsAt(clock - 1e6)), TL: lapAt, T0: clock });
    const env = vm.runInContext('const editorLap = () => TL(Date.now() - T0);\n' + src.slice(i, j) + '\n({ touch, freshLap })', ctx);
    env.touch(want);
    const t0 = clock, v = await env.freshLap();
    return { v, waited: clock - t0 };
  };
  const late = await run(ms => 14.9, ms => (ms < 2500 ? 1 : 2), 2);
  assert.strictEqual(late.v, 14.9);
  assert.ok(late.waited >= 2500, 'waited for the second stop (' + late.waited + ' ms)');
  const never = await run(ms => 14.9, ms => 1, 2);
  assert.strictEqual(never.v, null, 'a one-stop editor never yields a lap');
  const free = await run(ms => 14.9, ms => 1, undefined);
  assert.strictEqual(free.v, 14.9, 'without a stop count the old rule applies');
});

test('PARSE.listDone: an unpriced 48-entry list is not complete after 1.5 s', () => {
  const unpriced = Array.from({ length: 48 }, (_, i) => 'Warehouse near X' + i + ' \u00b7 pickup');
  assert.strictEqual(PARSE.listDone(unpriced, 1500), false);
  assert.strictEqual(PARSE.listDone(unpriced, 5999), false);
  assert.strictEqual(PARSE.listDone(unpriced, 6000), true, 'nothing priced ever came: done after 6 s');
  const priced = unpriced.concat(['Port near Sankt Peter \u20ac7.65for 1 t buys Logs \u00b7 10.9 km']);
  assert.strictEqual(PARSE.listDone(priced, 1400), false);
  assert.strictEqual(PARSE.listDone(priced, 1500), true);
  assert.strictEqual(PARSE.listDone([], 1500), false);
});

test('pickStop: keeps polling past an unpriced intermediate list until the priced buyer shows up', async () => {
  const code = ['class Abort extends Error {}', NEED, cut('async function pickStop(match, what, expect) {'), '({ pickStop, Abort })'].join('\n');
  const run = async appearAt => {
    let clock = 1e6, clicked = null, rows = 1;
    const unpriced = Array.from({ length: 48 }, (_, i) => ({ t: 'Warehouse near X' + i + ' \u00b7 pickup' }));
    const buyer = { t: 'Port near Sankt Peter \u20ac7.65for 1 t buys Logs \u00b7 10.9 km' };
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 100; }, S: { pollMs: 100 }, PARSE,
      openOptions: async () => {}, stopRows: () => new Array(rows), touch: () => {}, nap: async () => {},
      optionEls: () => (clock - 1e6 >= appearAt ? unpriced.concat([buyer]) : unpriced), txt: o => o.t,
      click: async f => { clicked = f(); rows++; return true; },
      waitFor: async f => f() });
    const env = vm.runInContext(code, ctx);
    const r = await env.pickStop(t => /Port near Sankt Peter/.test(t), 'Port near Sankt Peter', { km: 10.9, prices: { Logs: 7.65 } }).then(() => 'ok', e => e.message);
    return { r, clicked: !!clicked && clicked.t };
  };
  const late = await run(1800);   // the priced entries arrive 1.8 s in: the old 1.5 s rule gave up at 1.5 s
  assert.strictEqual(late.r, 'ok');
  assert.match(late.clicked, /Port near Sankt Peter/);
  const absent = await run(1e9);
  assert.match(absent.r, /stop not offered: Port near Sankt Peter \[list 48/);
});

test('PARSE.skipNoLap: a candidate without a lap is skipped, the first try and the present buyer are not', () => {
  assert.strictEqual(PARSE.skipNoLap(null, 1, false), true);
  assert.strictEqual(PARSE.skipNoLap(null, 0, false), false, 'first try must read');
  assert.strictEqual(PARSE.skipNoLap(null, 2, true), false, 'present buyer must read');
  assert.strictEqual(PARSE.skipNoLap(14.9, 2, false), false);
  assert.ok(/PARSE\.skipNoLap\(lap1, seen\.length, b === now && !!route\)/.test(src), 'goods() uses PARSE.skipNoLap');
});

test('PARSE.sellPrices: every priced line of a multi-good quarry buyer row (Dec 18 22:50, Route 37)', () => {
  const row = ['2', 'Construction site near Delhoven', 'Sell', 'Sand', '\u20ac9.96 for 1 t \u00b7 demand today \u25bc 94.11% takes 400 t of 400 t \u00b7 +40 t an hour', 'Limestone', '\u20ac5.72 for 1 t \u00b7 demand today \u25b2 112.57% \u00b7 60% buyer share', 'takes 400 t of 400 t \u00b7 +40 t an hour', 'Sell', 'Sell for', 'All goods that apply here'].join('\n');
  assert.deepStrictEqual(PARSE.sellPrices(row), { Sand: 9.96, Limestone: 5.72 });
  assert.strictEqual(PARSE.sellPrice(row, 'Gravel'), null, 'the row has no Gravel line, which is why the Gravel-only lookup failed');
  assert.deepStrictEqual(PARSE.sellPrices('2\nAldi\nSell\nSell for\nAll goods that apply here'), {}, 'a block without lines has no prices');
  assert.deepStrictEqual(PARSE.sellPrices(null), {});
  assert.deepStrictEqual(PARSE.sellPrices('Gravel\n\u20ac1,234.50 for 1 t \u00b7 demand today 99%'), { Gravel: 1234.5 }, 'thousands separators');
});

test('a present buyer read as {Sand, Limestone} is found in a list that shows Sand and Limestone prices, whatever else it lists', () => {
  const present = { name: 'Construction site near Delhoven', prices: { Sand: 9.96, Limestone: 5.72 } };
  const listed = PARSE.option('Construction site near Delhoven \u20ac9.96for 1 t of Sand buys Sand \u20ac9.96, Limestone \u20ac5.72 \u00b7 2.2 km \u00b7 x');
  assert.ok(listed && PARSE.sameBuyer(present, listed), 'shared goods agree');
  assert.ok(!PARSE.sameBuyer({ name: present.name, prices: { Sand: 9.5 } }, listed), 'a different price is a different buyer');
  assert.ok(!PARSE.sameBuyer({ name: present.name, prices: { Gravel: 14.43 } }, listed), 'no shared good: not the same buyer (and not a TypeError)');
});

test('PARSE.eur never throws on a missing price (Quarry 1: reading toFixed of undefined)', () => {
  assert.strictEqual(PARSE.eur(14.5), '14.50');
  assert.strictEqual(PARSE.eur(undefined), '?');
  assert.strictEqual(PARSE.eur(NaN), '?');
  assert.strictEqual(PARSE.eur(null), '?');
  assert.ok(!/current\.prices\[goods\[0\]\.good\]\.toFixed|mixPrice\([^)]*\)\.toFixed/.test(src), 'no raw toFixed on a price lookup in goods()');
});

test('pickStop: a 52-entry unpriced list is waited on for up to 6 s; a priced buyer at 4.5 s is found, one that comes after 6 s or never fails', async () => {
  const code = ['class Abort extends Error {}', NEED, cut('async function pickStop(match, what, expect) {'), '({ pickStop, Abort })'].join('\n');
  const run = async appearAt => {
    let clock = 1e6, clicked = null, rows = 1;
    const unpriced = Array.from({ length: 50 }, (_, i) => ({ t: 'Warehouse near X' + i + ' \u00b7 pickup' })).concat([{ t: 'Sawmill 1' }, { t: 'Sawmill 2' }]);
    const buyer = { t: 'Construction site near Mettmann \u20ac11.76for 1 t of Sand buys Sand \u20ac11.76, Limestone \u20ac5.09 \u00b7 1.9 km' };
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 100; }, S: { pollMs: 100 }, PARSE,
      openOptions: async () => {}, stopRows: () => new Array(rows), touch: () => {}, nap: async () => {},
      optionEls: () => (clock - 1e6 >= appearAt ? unpriced.concat([buyer]) : unpriced), txt: o => o.t,
      click: async f => { clicked = f(); rows++; return true; }, waitFor: async f => f() });
    const env = vm.runInContext(code, ctx);
    const r = await env.pickStop(t => /^Construction site near Mettmann/.test(t), 'Construction site near Mettmann', { km: 1.9, prices: { Sand: 11.76, Limestone: 5.09 } }).then(() => 'ok', e => e.message);
    return { r, clicked: !!clicked && clicked.t, waited: clock - 1e6 };
  };
  const at45 = await run(4500);
  assert.strictEqual(at45.r, 'ok');
  assert.match(at45.clicked, /Mettmann/);
  assert.ok(at45.waited >= 4500 && at45.waited < 5200, 'found right after it arrived, not at the end of the window (' + at45.waited + ' ms)');
  const at75 = await run(7500);
  assert.match(at75.r, /stop not offered/, 'after 6 s without any priced entry the list counts as finished');
  const never = await run(1e9);
  assert.match(never.r, /stop not offered: Construction site near Mettmann \[list 52/);
  assert.ok(never.waited >= 5900 && never.waited <= 8200, 'gave up after the 6 s window (' + never.waited + ' ms)');
});

test('priceWait: ms until the price lines show, -1 when they never do, and never longer than the limit (v0.34.29)', async () => {
  const code = [cut('async function waitFor(fn, timeout = 20000) {'), cut('async function priceWait(row, limit) {'), '({ priceWait })'].join('\n');
  const run = async (appearAt, limit) => {
    let clock = 0;
    const text = fs.readFileSync(path.join(root, 'fixtures', 'sell-stop.txt'), 'utf8');
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 50; }, S: { pollMs: 50 }, PARSE,
    });
    const env = vm.runInContext(code, ctx), row = () => ({ innerText: clock >= appearAt ? text : 'Construction site near Velbert Sell' });
    const ms = await env.priceWait(row, limit);
    return { ms, clock };
  };
  assert.strictEqual((await run(0, 1500)).ms, 0, 'lines there at once');
  const late = await run(300, 1500);
  assert.ok(late.ms >= 300 && late.ms < 400, 'lines at 300 ms are reported at about 300 ms, got ' + late.ms);
  const never = await run(1e9, 1500);
  assert.strictEqual(never.ms, -1);
  assert.ok(never.clock >= 1500 && never.clock <= 1600, 'a missing row ends at the limit, not later: ' + never.clock);
  const missingRow = await (async () => {
    let clock = 0;
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 50; }, S: { pollMs: 50 }, PARSE });
    return vm.runInContext(code, ctx).priceWait(() => undefined, 1500);
  })();
  assert.strictEqual(missingRow, -1, 'a stop row that is not there yet is a miss, not a TypeError');
});

test('PARSE.waitDiag and the first-read limit of fixRoute (v0.34.29)', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  assert.strictEqual(PLAN.ROUTING.priceWaitMs, 1500);
  assert.strictEqual(PARSE.waitDiag(-1, 1500, 180), ' [first read no lines in 1500 ms, fresh editor 180 ms]');
  assert.strictEqual(PARSE.waitDiag(900, 1500, -1), ' [first read 900 ms, fresh editor no lines]');
  const fix = src.slice(src.indexOf('async function fixRoute(job, dry) {'), src.indexOf('async function fixLoop'));
  assert.ok(fix.includes('priceWait(row, ROUTING.priceWaitMs)'), 'the first read uses ROUTING.priceWaitMs');
  assert.strictEqual((fix.match(/await closeEditor\(\); await nap\(800\); await openEditor\(route\.number\)/g) || []).length, 1, 'one editor reopen for missing price lines');
  assert.ok(fix.includes('PARSE.waitDiag(firstWait, ROUTING.priceWaitMs, freshWait)'), 'the reopen line says how long the first read took');
  assert.ok(!/waitFor\(\(\) => Object\.keys\(PARSE\.sellPrices\(row\(\)\.innerText\)\)\.length, 3000\)/.test(fix), 'the 3 s first wait is gone');
});
