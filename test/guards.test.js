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
    labelOf: b => b.label,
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
