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
  assert.match(R, /cashReserve: 20000/); assert.doesNotMatch(R, /paybackDays/); assert.match(R, /buyPerPass: 4\b/); assert.match(R, /buyPerDay: 12\b/); assert.match(R, /depotFirst: \[4, 6\]/);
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
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 100; }, S: { pollMs: 100 }, pace: async () => {}, log: () => {}, hits429: [], ROUTING: { calmMin: 5, calmWindowMs: 5000, listBurstHoldMs: 10000, listBurstCapMs: 16000 }, PARSE,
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
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 100; }, S: { pollMs: 100 }, pace: async () => {}, log: () => {}, hits429: [], ROUTING: { calmMin: 5, calmWindowMs: 5000, listBurstHoldMs: 10000, listBurstCapMs: 16000 }, PARSE,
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
  const code = [cut('async function waitFor(fn, timeout = 20000) {'), cut('async function priceWait(row, limit, want = [], settle = 0) {'), '({ priceWait })'].join('\n');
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
  assert.ok(fix.includes('priceWait(row, ROUTING.priceWaitMs,'), 'the first read uses ROUTING.priceWaitMs');
  assert.strictEqual((fix.match(/await closeEditor\(\); await nap\(800\); await calm\(\); await openEditor\(route\.number\)/g) || []).length, 1, 'one editor reopen for missing price lines');
  assert.ok(fix.includes('PARSE.waitDiag(firstWait, ROUTING.priceWaitMs, freshWait)'), 'the reopen line says how long the first read took');
  assert.ok(!/waitFor\(\(\) => Object\.keys\(PARSE\.sellPrices\(row\(\)\.innerText\)\)\.length, 3000\)/.test(fix), 'the 3 s first wait is gone');
});

// ---- v0.34.30: complete price read, present buyer by distance
const rowText = (...lines) => 'Construction site near Mettmann\nSell\n' + lines.map(([g, p]) => g + '\n\u20ac' + p + ' for 1 t \u00b7 demand today \u25bc 93.5%\ntakes 399 t of 400 t \u00b7 +40 t an hour').join('\n') + '\nSell\nSell for';
const site = (km, good, price) => PARSE.option('Construction site near Mettmann\u20ac' + price + 'for 1 t buys ' + good + ' \u00b7 ' + km + ' km \u00b7 Nordrhein-Westfalen 105% \u00b7 demand today \u25bc 93.5%');

test('priceWait with settle: the other goods get a moment after the first line, never longer than the settle time (v0.34.30)', async () => {
  const code = [cut('async function waitFor(fn, timeout = 20000) {'), cut('async function priceWait(row, limit, want = [], settle = 0) {'), '({ priceWait })'].join('\n');
  const run = async (arrive, settle, want = ['Gravel', 'Sand', 'Limestone']) => {
    let clock = 0;
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async () => { clock += 50; }, S: { pollMs: 50 }, PARSE });
    const row = () => ({ innerText: rowText(...arrive.filter(([, , at]) => clock >= at).map(([g, p]) => [g, p])) });
    const ms = await vm.runInContext(code, ctx).priceWait(row, 1500, want, settle);
    return { ms, clock };
  };
  const oneByOne = [['Limestone', '5.43', 100], ['Sand', '9.90', 250], ['Gravel', '11.55', 400]];
  const done = await run(oneByOne, 800);
  assert.ok(done.ms >= 100 && done.ms < 200, 'the result is still the time of the FIRST line: ' + done.ms);
  assert.ok(done.clock >= 400 && done.clock <= 500, 'waited until Gravel and Sand were in, not longer: ' + done.clock);
  const never = await run([['Limestone', '5.43', 100]], 800);
  assert.ok(never.clock >= 900 && never.clock <= 1000, 'a good that never comes costs at most the settle time: ' + never.clock);
  const off = await run(oneByOne, 0);
  assert.ok(off.clock <= 200, 'settle 0 returns with the first line: ' + off.clock);
  const none = await run([], 800);
  assert.strictEqual(none.ms, -1);
});

test('PARSE.presentBuyer: goods first, the single entry at the same distance only when no good is shared (v0.34.30)', () => {
  const sands = [site(1.8, 'Sand', '11.04'), site(1.9, 'Sand', '10.85'), site(2, 'Sand', '9.90'), site(2.4, 'Sand', '9.94'), site(2.8, 'Sand', '11.83')];
  // Dec 19 08:55: the row was read as {Limestone: 5.43}, the list shows 'buys Sand' for every site
  const cur = { name: 'Construction site near Mettmann', prices: { Limestone: 5.43 }, km: 2 };
  const r = PARSE.presentBuyer(cur, sands);
  assert.deepStrictEqual([r && r.how, r && r.buyer.prices], ['km', { Sand: 9.9 }]);
  assert.strictEqual(PARSE.presentBuyer({ ...cur, km: 2.03 }, sands).buyer.prices.Sand, 9.9, '0.05 km tolerance');
  assert.strictEqual(PARSE.presentBuyer({ ...cur, km: 2.2 }, sands), null, 'nothing at that distance');
  assert.strictEqual(PARSE.presentBuyer({ ...cur, km: undefined }, sands), null, 'no km, no guess');
  assert.strictEqual(PARSE.presentBuyer(cur, sands.concat(site(2, 'Sand', '10.40'))), null, 'two sites at that distance: none');
  assert.strictEqual(PARSE.presentBuyer(cur, [site(2, 'Limestone', '5.01'), site(2.1, 'Sand', '9.90')]), null, 'an entry that shares a good with another price is another site: no fallback');
  assert.strictEqual(PARSE.presentBuyer({ ...cur, name: 'Aldi' }, sands), null, 'other name');
  // with shared goods nothing changes: price equality, km is not looked at
  const full = [site(1.7, 'Limestone', '5.43'), site(2, 'Limestone', '5.01')];
  const g = PARSE.presentBuyer({ ...cur, km: 2 }, full);
  assert.deepStrictEqual([g.how, g.buyer.km], ['goods', 1.7]);
  assert.strictEqual(PARSE.presentBuyer(null, sands), null);
});

test('fixRoute uses the complete read and PARSE.presentBuyer; ROUTING.priceSettleMs is 800 (v0.34.30)', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  assert.strictEqual(PLAN.ROUTING.priceSettleMs, 800);
  const fix = src.slice(src.indexOf('async function fixRoute(job, dry) {'), src.indexOf('async function fixLoop'));
  assert.ok(fix.includes('priceWait(row, ROUTING.priceWaitMs, goods.map(g => g.good), ROUTING.priceSettleMs)'));
  assert.ok(fix.includes('priceWait(row, 4000, goods.map(g => g.good), ROUTING.priceSettleMs)'));
  assert.ok(fix.includes('PARSE.presentBuyer(current, list)'), 'the present buyer is found through presentBuyer');
  assert.ok(!fix.includes('list.find(paid)'), 'the old goods-only find is gone');
  assert.ok(/current = \{ name: job\.stops\[last\]\.name, prices, km:/.test(fix), 'the row buyer carries its Ship-panel km');
});

// ---------------------------------------------------------------- v0.34.31: pacing after a burst of 429 answers
const CALM = { min: 5, windowMs: 5000, quietMs: 2000, maxMs: 8000 };
test('PARSE.calmWait: waits only inside a burst, until quiet, never past the cap (v0.34.31)', () => {
  const now = 100000, burst = (n, last) => Array.from({ length: n }, (_, i) => last - i * 100);
  assert.strictEqual(PARSE.calmWait([], now, CALM), 0);
  assert.strictEqual(PARSE.calmWait(undefined, now, CALM), 0);
  assert.strictEqual(PARSE.calmWait(burst(4, now - 100), now, CALM), 0, 'below the minimum');
  assert.strictEqual(PARSE.calmWait(burst(5, now - 500), now, CALM), 1500, 'burst, last answer 0.5 s ago: wait until 2 s of quiet');
  assert.strictEqual(PARSE.calmWait(burst(5, now - 2500), now, CALM), 0, 'already 2.5 s quiet');
  assert.strictEqual(PARSE.calmWait(burst(5, now - 6000), now, CALM), 0, 'all hits older than the window');
  assert.strictEqual(PARSE.calmWait(burst(50, now), now, { ...CALM, quietMs: 20000 }), 8000, 'capped');
  assert.strictEqual(PARSE.calmWait(burst(9, now + 5000), now, CALM), 0, 'hits from the future are ignored');
});
test('calm(): returns at once when quiet, holds back during a burst, stops at the cap (v0.34.31)', async () => {
  const run = async (hits, step = 100) => {
    let clock = 100000; const logs = [];
    const ctx = vm.createContext({ Date: { now: () => clock }, sleep: async ms => { clock += Math.max(ms, step); }, log: m => logs.push(m), PARSE, hits429: hits,
      ROUTING: { calmMin: 5, calmWindowMs: 5000, calmQuietMs: 2000, calmMaxMs: 8000 },
      GATE: { burst: CALM, nav: { windowMs: 60000, max: 30, maxMs: 8000 }, maxTotalMs: 8000 }, navs: [], reqs: [], budgetWait: () => 0, gateTotal: { ms: 0, waits: 0, burst: 0, budget: 0 } });   // v0.35.1: calm() is a wrapper around gate()
    const ms = await vm.runInContext(cut('async function gate(what) {') + '\n' + cut('async function calm() {') + '\ncalm()', ctx);
    return { ms, logs };
  };
  assert.deepStrictEqual(await run([]), { ms: 0, logs: [] });
  const r = await run([99800, 99850, 99900, 99950, 99990]);   // five answers just now
  assert.ok(r.ms >= 1500 && r.ms <= 2600, 'waits about 2 s, got ' + r.ms);
  assert.ok(r.logs.length === 1 && /waited \d+ ms/.test(r.logs[0]));
});
test('v0.34.31 source guards: 429 noted by the fetch wrapper, calm() before every editor open and reopen, buy guards untouched', () => {
  assert.ok(/answer\.then\(r => \{ if \(r && r\.status === 429\) \{ hits429\.push\(Date\.now\(\)\)/.test(src));
  assert.ok(cut('async function openEditor(number) {').includes('await calm();'));
  assert.ok(/await closeEditor\(\); await nap\(800\); await calm\(\); await openEditor\(route\.number\)/.test(src));
  assert.ok(/calmMin: 5, calmWindowMs: 5000, calmQuietMs: 2000, calmMaxMs: 8000/.test(src));
  assert.ok(!/retry-after|headers\.get/i.test(src.slice(src.indexOf('const hits429'), src.indexOf('const hits429') + 400)), 'no header is read');
});

// ---------------------------------------------------------------- v0.34.32: half-loaded 'Add a stop' list during a burst of 429 answers
const LO = { min: 5, windowMs: 5000, burstHoldMs: 10000, burstCapMs: 16000 };
test('PARSE.inBurst: five 429 answers within the window (v0.34.32)', () => {
  const now = 50000;
  assert.strictEqual(PARSE.inBurst([], now, LO), false);
  assert.strictEqual(PARSE.inBurst([now - 100, now - 200, now - 300, now - 400], now, LO), false);
  assert.strictEqual(PARSE.inBurst([now - 100, now - 200, now - 300, now - 400, now - 500], now, LO), true);
  assert.strictEqual(PARSE.inBurst([now - 6000, now - 6100, now - 6200, now - 6300, now - 6400], now, LO), false, 'older than the window');
});
test('PARSE.listEnd: quiet game as before, unpriced list waits longer during a burst (v0.34.32)', () => {
  const unpriced = Array.from({ length: 50 }, (_, i) => 'Tankport Bottrop ' + i + ' \u00b7 drop-off');   // Quarry 1, Dec 19 10:08: 50 unpriced entries
  const priced = unpriced.concat(['Construction site near Mettmann\u20ac11.04for 1 t buys Sand \u00b7 1.8 km']);
  // quiet: identical to PARSE.listDone and the 8 s cap
  assert.strictEqual(PARSE.listEnd(unpriced, 5999, 5999, false, LO), false);
  assert.strictEqual(PARSE.listEnd(unpriced, 6000, 6000, false, LO), true);
  assert.strictEqual(PARSE.listEnd(unpriced, 100, 8000, false, LO), true, '8 s cap');
  assert.strictEqual(PARSE.listEnd(priced, 1500, 1600, false, LO), true);
  // burst: an unpriced list keeps waiting
  assert.strictEqual(PARSE.listEnd(unpriced, 6000, 8000, true, LO), false, 'quiet-game verdict is not final during a burst');
  assert.strictEqual(PARSE.listEnd(unpriced, 9999, 12000, true, LO), false);
  assert.strictEqual(PARSE.listEnd(unpriced, 10000, 12000, true, LO), true, 'size held 10 s');
  assert.strictEqual(PARSE.listEnd(unpriced, 100, 16000, true, LO), true, '16 s cap');
  // a priced list is judged as in a quiet game even in a burst
  assert.strictEqual(PARSE.listEnd(priced, 1500, 1600, true, LO), true);
  assert.strictEqual(PARSE.listEnd(priced, 1400, 1600, true, LO), false);
  assert.strictEqual(PARSE.listEnd([], 1500, 100, false, LO), false);
});
test('v0.34.32 source guards: pickStop uses the burst-aware list end, limits and diag suffix', () => {
  const ps = cut('async function pickStop(match, what, expect) {');
  assert.ok(ps.includes('PARSE.inBurst(hits429, Date.now(), bo)') && ps.includes('PARSE.listEnd(optionEls().map(txt), Date.now() - since, Date.now() - t0, burst, bo)'));
  assert.ok(ps.includes("[list waited '") && ps.includes("429 burst '"));
  assert.ok(!/Date\.now\(\) - t0 >= 8000 \|\| PARSE\.listDone/.test(ps), 'the fixed 8 s cap is inside listEnd now');
  assert.ok(/listBurstHoldMs: 10000, listBurstCapMs: 16000/.test(src));
  assert.ok(ps.includes('bo = { min: ROUTING.calmMin, windowMs: ROUTING.calmWindowMs'));
});

// ---------------------------------------------------------------- v0.34.33: matchDiag, zero or missing prices
const site2 = (km, prices) => 'Construction site near Mettmann \u20ac26.14for 1 t of Concrete buys ' + Object.keys(prices).map(g => g + ' \u20ac' + prices[g].toFixed(2)).join(', ') + ' \u00b7 ' + km + ' km \u00b7 Nordrhein-Westfalen 105% \u00b7 demand today: Limestone \u25b2 104.51% \u00b7 ';
test('PARSE.matchDiag: expectation first, every candidate short, tagged, under the journal cut (v0.34.33)', () => {
  const list = ['toom Baumarkt & Gartencenter \u00b7 pickup', site2(1.5, { Limestone: 5.31, Concrete: 26.14 }), site2(1.6, { Limestone: 5.82, Concrete: 23.72 }), site2(1.7, { Limestone: 5.43, Concrete: 25.58 }), 'Construction site near Velbert \u20ac9.00for 1 t buys Gravel \u00b7 7 km'];
  const d = PARSE.matchDiag(list, 'Construction site near Mettmann', { km: 1.6, prices: { Limestone: 5.43 } });
  assert.ok(d.startsWith('Routes: wanted Construction site near Mettmann at 1.6 km, Limestone 5.43; 3 candidates'), d);
  assert.ok(d.includes('| 1.7 km Limestone 5.43/Concrete 25.58 =') && d.includes('| 1.5 km Limestone 5.31/Concrete 26.14 !=') && d.includes('| 1.6 km Limestone 5.82/Concrete 23.72 !='), d);
  assert.ok(d.length < 600);
  const apart = PARSE.matchDiag([site2(1.5, { Sand: 11.04 })], 'Construction site near Mettmann', { km: 2, prices: { Limestone: 5.43 } });
  assert.ok(apart.endsWith('| 1.5 km Sand 11.04 -'), apart);
  const many = Array.from({ length: 30 }, (_, i) => site2(1 + i / 10, { Limestone: 5 + i / 100, Concrete: 20 + i / 10 }));
  const long = PARSE.matchDiag(many, 'Construction site near Mettmann', { km: 1.6, prices: { Limestone: 5.43 } });
  assert.ok(long.length <= 560 && long.endsWith('| ...') && long.includes('30 candidates'), long.length + long);
  assert.strictEqual(PARSE.matchDiag([], 'X', { plain: true }), 'Routes: wanted X; 0 candidates');
  assert.strictEqual(PARSE.matchDiag(null, 'X'), 'Routes: wanted X; 0 candidates');
});
test('PARSE.priceIssue and PARSE.keepPrice: a missing or zero price is never EUR 0.00 (v0.34.33)', () => {
  assert.strictEqual(PARSE.priceIssue({ Gravel: 13.6, Limestone: 5.24 }, 'Gravel'), null);
  assert.strictEqual(PARSE.priceIssue({ Limestone: 5.24 }, 'Gravel'), 'no price for Gravel (row showed Limestone)');
  assert.strictEqual(PARSE.priceIssue({}, 'Gravel'), 'no price for Gravel (row showed nothing)');
  assert.strictEqual(PARSE.priceIssue({ Gravel: 0 }, 'Gravel'), 'no price for Gravel (row showed Gravel)');
  assert.strictEqual(PARSE.priceIssue(undefined, 'Gravel'), 'no price for Gravel (row showed nothing)');
  assert.strictEqual(PARSE.priceIssue({ Gravel: NaN }, 'Gravel'), 'no price for Gravel (row showed Gravel)');
  assert.strictEqual(PARSE.keepPrice({ Gravel: 13.6 }, 'Gravel', 13.6), '13.60');
  assert.strictEqual(PARSE.keepPrice({ Limestone: 5.24 }, 'Gravel', 0), '?', 'Route 37 at 10:23 printed 0.00');
  assert.strictEqual(PARSE.keepPrice({ Limestone: 5.24 }, 'Gravel', 4.2), '4.20 (mix, no own price)');
  assert.strictEqual(PARSE.keepPrice({ Gravel: 0 }, 'Gravel', NaN), '?');
});
test('v0.34.33 source guards: zero prices dropped, reopen and memory follow the carried good, keep line and pickStop use the new helpers', () => {
  const fix = src.slice(src.indexOf('async function fixRoute(job, dry) {'), src.indexOf('async function fixLoop'));
  assert.ok(fix.includes('if (!(prices[g] > 0)) delete prices[g]'), 'a price of 0 is no price');
  assert.ok(fix.includes('if (PARSE.priceIssue(prices, goods[0].good)) {   // v0.34.33'), 'reopen when the carried good has no price');
  assert.ok(fix.includes("if (!PARSE.priceIssue(prices, goods[0].good)) { seenPrices[key] = { t: Date.now(), prices }; save('seenPrices', seenPrices); }"), 'memory written only by a complete read');
  assert.ok(!fix.includes('need(Object.keys(prices).length'), 'no going on with a partial read');
  assert.ok(fix.includes('need(!PARSE.priceIssue(prices, goods[0].good)'));
  assert.ok(fix.includes('PARSE.keepPrice(current.prices, goods[0].good, mixPrice(current.prices, goods))') && !fix.includes('PARSE.eur(current.prices[goods[0].good] !== undefined'));
  assert.ok(cut('async function pickStop(match, what, expect) {').includes('if (!found) log(PARSE.matchDiag(optionEls().map(txt), what, expect));'));
});

// ---------------------------------------------------------------- v0.34.34: the folded bus stop list
test('PARSE.busBuildings: a folded stop list is not readable, an opened one is (v0.34.34)', () => {
  const folded = 'Your bus depots\nBus depot 1 · level 4 · 12/12\nBus depot 2 · level 4 · 12/12\nBus depot 3 · level 1 · 0/5\n\n3 of 3 bus depots\n\nYour bus stops\n79\nYour warehouses\nWarehouse 1 · level 1 · 0 of 60 pallets, 0 of 40 t';
  assert.strictEqual(PARSE.busBuildings(folded), null);
  const open = 'Your bus depots\nBus depot 1 · level 4 · 12/12\nBus depot 2 · level 4 · 12/12\nBus depot 3 · level 1 · 0/5\n\n3 of 3 bus depots\n\nYour bus stops\nAm Birkenhain · home 269 · destination 75\nAm Brückerbach · home 301 · destination 168\n\n2 of 170 bus stops\nYour warehouses';
  const b = PARSE.busBuildings(open);
  assert.deepStrictEqual([b.stops, b.names.length, b.depots, b.buses], [2, 2, 3, 24]);
});
test('v0.34.34 source guard: busBuildings opens the folded "Your bus stops" list', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const i = src.indexOf('async function busBuildings()'), body = src.slice(i, src.indexOf('const isPaused', i));
  assert.ok(body.includes("panelButton(/^Your bus stops\\b/)") && body.includes("'aria-expanded') === 'false'") && body.includes('the bus stop list did not open'));
});

test('bus: createLine picks the depot and busPass falls back depot by depot (0.34.37)', () => {
  const fs = require('node:fs'), src = fs.readFileSync(require('node:path').join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  assert.match(src, /async function createLine\(stops, interval, dry, depot, held\)/);
  assert.match(src, /runs another line\|no bus can be picked/);
});

// ---- v0.34.39: the bus stop picker is a combobox; new goods routes try depots 4 and 6 first
test('addStops operates the combobox, skips a stop that is not offered, still handles the old select (0.34.39)', async () => {
  const code = cut('async function addStops(wanted) {');
  const mk = (offered, legacySelect) => {
    const stops = [], logs = [];
    const mkOpt = n => ({ getAttribute: a => (a === 'aria-label' ? n : null), innerText: n, click() { stops.push(n); } });
    const listbox = { querySelectorAll: () => offered.map(mkOpt) };
    const trig = { expanded: 'false', innerText: 'Add a stop', getAttribute(a) { return a === 'aria-expanded' ? this.expanded : a === 'aria-controls' ? 'pnl' : null; }, click() { this.expanded = this.expanded === 'true' ? 'false' : 'true'; } };
    const select = { options: [{ text: 'Add a stop', value: '' }, ...offered.map(n => ({ text: n, value: 'v:' + n }))], set: null };
    const form = { querySelectorAll: sel => (sel === 'select' ? (legacySelect ? [select] : []) : sel === 'button[aria-expanded]' ? (legacySelect ? [] : [trig]) : []) };
    const ctx = { Abort: class extends Error {}, lineForm: () => form, lineStops: () => stops, txt: e => e.innerText, document: { getElementById: id => (id === 'pnl' && trig.expanded === 'true' ? listbox : null) },
      nap: async () => {}, waitFor: async f => f(), log: m => logs.push(m), setValue: (el, v) => stops.push(v.replace('v:', '')) };
    ctx.need = (v, why) => { if (!v) throw new ctx.Abort(why); return v; };
    vm.createContext(ctx);
    vm.runInContext(code, ctx);
    return { run: w => ctx.addStops(w), stops, logs, trig };
  };
  const a = mk(['A', 'B', 'C'], false);
  assert.strictEqual(await a.run(['A', 'C']), 2);
  assert.deepStrictEqual(a.stops, ['A', 'C']);
  assert.strictEqual(a.trig.expanded, 'false', 'dropdown closed again');
  const b = mk(['A', 'B'], false);
  assert.strictEqual(await b.run(['A', 'Zed', 'B']), 2);
  assert.ok(b.logs.some(l => /Zed/.test(l)), 'the skipped stop is logged');
  const c = mk(['A', 'B'], true);
  assert.strictEqual(await c.run(['B']), 1);
  assert.deepStrictEqual(c.stops, ['B']);
  assert.match(code, /need\(trigger\(\), 'line editor changed/);
  assert.match(src, /need\(lineStops\(\)\.length >= 2, 'fewer than 2 of the stops are offered'\)/);
});

test('goods routes try ROUTING.depotFirst first, the others in their own order (0.34.39)', () => {
  const ctx = vm.createContext({ ROUTING: { depotFirst: [4, 6] } });
  const line = src.split('\n').find(l => l.startsWith('  const goodsDepots = depots =>'));
  assert.ok(line, 'goodsDepots line missing');
  vm.runInContext(line, ctx);
  assert.deepStrictEqual([...vm.runInContext('goodsDepots([1,2,3,4,5,6,7])', ctx)], [4, 6, 1, 2, 3, 5, 7]);
  assert.deepStrictEqual([...vm.runInContext('goodsDepots([6,1,4])', ctx)], [4, 6, 1]);
  assert.deepStrictEqual([...vm.runInContext('goodsDepots([1,2])', ctx)], [1, 2]);
  assert.match(src, /rankDepots\([^\n]*\.matchAll\(\/\^Depot[^\n]*goodsDepots\);/);   // v0.35.3: the snapshot ranks first, goodsDepots is the fallback
});

test('bus: a bus on one line only (0.35.4)', () => {
  const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
  const box = (num, checked, disabled) => ({ num, checked: !!checked, disabled: !!disabled });
  const boxes = [box(1), box(2, true), box(3), box(4, false, true), box(5)];
  assert.deepStrictEqual(PLAN.busPicks(boxes, new Set([3]), true), [0, 4]);
  assert.deepStrictEqual(PLAN.busPicks(boxes, new Set(), false), [], 'a line with a bus gets no second one');
  assert.deepStrictEqual(PLAN.busPicks([box(1), box(2), box(3)], new Set([1]), false), [1]);
  assert.deepStrictEqual(PLAN.busPicks([box(1)], new Set([1]), true), []);
  const held = new Map([[1, [10, 11]], [2, [12]]]);
  assert.deepStrictEqual([...PLAN.busTaken(held, 1)], [12]);
  assert.deepStrictEqual([...PLAN.busTaken(held, 'new')], [10, 11, 12]);
  assert.doesNotMatch(src, /tickBuses\((all|only|true)\)/, 'every caller names the taken buses');
});
