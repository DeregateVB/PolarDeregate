// Run with: npm test
// These tests pin the game's wording. If one fails after a game update, the game text changed:
// re-capture the fixture from the live page (see docs/game-knowledge.md) and fix PARSE in the script.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PARSE, LOGIC, dur } = require('../polarlogix-dispatch-advisor.user.js');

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
  const o = { route: 'Warehouse near Gelsenkirchen → Lidl', units: 12, pay: 592.35 };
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

test('floors drop only while enough trucks would stay free', () => {
  const S = { reserveTrucks: 2, minProfit: 150, minPerMin: 8, idleMinProfit: 80, idleMinPerMin: 4 };
  assert.strictEqual(LOGIC.floors(S, 7, 1).minProfit, 80);
  assert.strictEqual(LOGIC.floors(S, 3, 1).minProfit, 80);
  assert.strictEqual(LOGIC.floors(S, 2, 1).minProfit, 150);
  assert.strictEqual(LOGIC.floors(S, 3, 2).minPerMin, 8);
  assert.strictEqual(LOGIC.floors(S, null, 1).minProfit, 150);
});

test('a read goes stale after 20 s or after an accept', () => {
  assert.strictEqual(LOGIC.isFresh({ at: 1000 }, 5000, 0), true);
  assert.strictEqual(LOGIC.isFresh({ at: 1000 }, 30000, 0), false);
  assert.strictEqual(LOGIC.isFresh({ at: 1000 }, 5000, 2000), false);
  assert.strictEqual(LOGIC.isFresh(undefined, 5000, 0), false);
});

test('decide again only on a freed truck or a new offer', () => {
  assert.strictEqual(LOGIC.triggers(3, 3, 0), false);
  assert.strictEqual(LOGIC.triggers(3, 4, 0), true);
  assert.strictEqual(LOGIC.triggers(3, 3, 1), true);
  assert.strictEqual(LOGIC.triggers(0, 0, 2), false);
});
