'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const H = 3600000, now = 100 * H;
const base = { cash: 113000, open: 1000000, rate: 0.015, opCostPerDay: 120000, depots: [], now };
const depot = dueH => ({ mode: 'freight', number: 7, slots: 9, next: { slots: 11 }, construction: { dueAt: now + dueH * H } });

test('repayment: everything above the reserve, rounded down', () => {
  const p = PLAN.repayPlan(base);
  assert.strictEqual(p.reserve, 30000 + 15000);
  assert.strictEqual(p.amount, 68000);
});
test('repayment: vehicles for works ending within a day and money a better use waits for are kept', () => {
  assert.strictEqual(PLAN.repayPlan({ ...base, depots: [depot(11)] }).amount, 53000);
  assert.strictEqual(PLAN.repayPlan({ ...base, depots: [depot(30)] }).amount, 68000);
  assert.strictEqual(PLAN.repayPlan({ ...base, waiting: [{ what: 'x', cost: 66000 }] }).amount, 0);
});
test('repayment: not without measured costs, a loan, a margin, or right after borrowing; never more than is owed', () => {
  assert.strictEqual(PLAN.repayPlan({ ...base, opCostPerDay: 0 }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, open: 0 }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, cash: 48000 }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, lastBorrow: now - H }).amount, 0);
  assert.strictEqual(PLAN.repayPlan({ ...base, open: 20000 }).amount, 20000);
});
