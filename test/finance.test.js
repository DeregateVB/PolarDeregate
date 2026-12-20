'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const ups = gain => ({ cash: 30000, depots: [], buildings: [{ key: 'mill 1', type: 'mill', next: { level: 2, costEur: 100000 } }], gains: { 'mill 1': gain }, spent: 0, loan: 200000, rate: 0.015 });

test('borrowing: the hurdle follows the loan rate', () => {
  assert.strictEqual(Math.floor(PLAN.hurdleDays(0.015)), 44);
  assert.ok(PLAN.allowedBorrow('Borrow'));
  assert.ok(!PLAN.allowedBorrow('Repay'));
});
test('borrowing: only what the purchase is short, and only when it beats the loan', () => {
  const good = PLAN.capitalPlan(ups(4000)).actions[0];
  assert.strictEqual(good.borrow, 90000);
  const slow = PLAN.capitalPlan(ups(2000));
  assert.strictEqual(slow.actions.length, 0);
  assert.ok(/not worth borrowing/.test(slow.skipped[0].why));
  assert.strictEqual(PLAN.capitalPlan({ ...ups(2000), cash: 200000 }).actions[0].borrow, 0, 'own money may wait longer');
  assert.strictEqual(PLAN.capitalPlan({ ...ups(4000), loan: 10000 }).actions.length, 0, 'loan room too small');
});
test('night contracts: must pay per reserved truck', () => {
  const offer = { units: 30, unit: 'pallets', cargo: 'General cargo', from: 'A', to: 'B', pair: 'A → B', km: 5, expiresMin: 100, periods: 3 };
  const fleet = { pool: [{ num: 1, cap: 15, costKm: 0.45, free: true }], routes: [] };
  assert.ok(!PLAN.judge({ ...offer, unitPay: 50 }, [], fleet).ok, 'EUR 1,500 a night for a truck is not enough');
  assert.ok(PLAN.judge({ ...offer, unitPay: 120 }, [], fleet).ok);
});
test('night contracts: a lost truck is noticed', () => {
  const lost = PLAN.nightLosses({ 5: [1, 2], 6: [3] }, [{ number: 5 }, { number: 6 }], [{ num: 1 }, { num: 3, reserved: true }]);
  assert.deepStrictEqual(lost, [{ route: 5, lost: [2] }, { route: 6, lost: [3] }]);
});
test('fleet use: every freight vehicle counted once', () => {
  const v = (num, more) => ({ num, ...more });
  const depots = [{ mode: 'freight', vehicles: [v(1), v(2, { reserved: true }), v(3, { reserved: true }), v(4, { onJob: true }), v(5)] }, { mode: 'passenger', vehicles: [v(9)] }];
  const use = PLAN.fleetUse(depots, [{ name: 'PLA x', vehicles: [1] }, { name: '', vehicles: [2] }], 'PLA');
  assert.deepStrictEqual(use, { night: 1, goods: 1, reserved: 1, workshop: 0, onJob: 1, free: 1 });
});

test('borrowing: the button with the amount on it is the Borrow button', () => {
  assert.ok(PLAN.allowedBorrow('Borrow €6,616.00') && PLAN.allowedBorrow('Borrow'));
  assert.ok(!PLAN.allowedBorrow('Borrow more') && !PLAN.allowedBorrow('Repay €5,000.00'));
});
