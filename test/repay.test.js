'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PARSE, PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const H = 3600000, now = 100 * H;
const base = { cash: 113000, open: 1000000, rate: 0.015, opCostPerDay: 120000, depots: [], now, evidence: { unknown: [], since: now - 7 * H, last: now } };
const depot = dueH => ({ mode: 'freight', number: 7, slots: 9, next: { slots: 11 }, construction: { dueAt: now + dueH * H } });

test('repayment: everything above the reserve, rounded down', () => {
  const p = PLAN.repayPlan(base);
  assert.strictEqual(p.reserve, 30000 + 3750);
  assert.strictEqual(p.amount, 79000);
});
test('repayment: vehicles for works ending soon and money a better use waits for are kept', () => {
  assert.strictEqual(PLAN.repayPlan({ ...base, depots: [depot(4)] }).amount, 37000);
  assert.strictEqual(PLAN.repayPlan({ ...base, depots: [depot(11)] }).amount, 79000);
  assert.strictEqual(PLAN.repayPlan({ ...base, waiting: [{ what: 'x', cost: 77000 }] }).amount, 0);
});
test('repayment: not without measured costs, a loan, a margin, or right after borrowing; never more than is owed', () => {
  assert.strictEqual(PLAN.repayPlan({ ...base, opCostPerDay: 0 }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, open: 0 }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, cash: 36000 }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, lastBorrow: now - H }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, open: 20000 }).amount, 20000);
});

test('repayment: the loan table is read and the biggest loans go first', () => {
  const l = PARSE.loan('Loan 6\tDec 10, 2026\t€3,000.00\t€1,256.00\t1.5%\t€18.84\t€172.67\tRepay');
  assert.deepStrictEqual(l, { n: 6, remaining: 1256, rate: 0.015, perDay: 18.84, paid: 172.67 });
  assert.strictEqual(PARSE.loan('LOAN\tTAKEN'), null);
  const loans = [{ n: 1, remaining: 5000, rate: 0.015 }, { n: 2, remaining: 147000, rate: 0.015 }, { n: 3, remaining: 87000, rate: 0.015 }];
  assert.deepStrictEqual(PLAN.repayOrder(loans, 200000), [{ n: 2, pay: 147000, all: true }, { n: 3, pay: 53000, all: false }]);
});
test('repayment: only the Repay buttons; a new building finishing soon holds the price of its truck', () => {
  assert.ok(PLAN.allowedRepay('Repay') && PLAN.allowedRepay('Repay €5,000.00'));
  assert.ok(!PLAN.allowedRepay('Borrow') && !PLAN.allowedRepay('Repay everything now'));
  const mill = { key: 'mill 5', level: 0, construction: { dueAt: now + H }, recipe: { outputs: [{ good: 'Flour' }] } };
  assert.deepStrictEqual(PLAN.buildWaits([mill, { ...mill, level: 1 }], now), [{ what: 'truck for mill 5', cost: 7500 }]);
});
