'use strict';
const test = require('node:test'), assert = require('node:assert');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const o = { units: 31, deadline: 58 }, ok = (sent, at) => ({ sent, at, amount: 31, deadline: 3480 });

test('vehicle answer: a slow one is waited for and then taken', () => {
  assert.strictEqual(PLAN.offerReply([{ sent: 100 }], o, 100).state, 'pending');
  assert.strictEqual(PLAN.offerReply([ok(100, 9700)], o, 100).state, 'answered');
});
test('vehicle answer: a late answer of an earlier offer is never taken for a later one', () => {
  assert.strictEqual(PLAN.offerReply([ok(100, 9000)], o, 5000).state, 'none');
  assert.strictEqual(PLAN.offerReply([ok(100, 9000), { sent: 5001 }], o, 5000).state, 'pending');
});
test('vehicle answer: a failed request, another offer\'s answer and no request are three different things', () => {
  assert.strictEqual(PLAN.offerReply([{ sent: 100, failed: true }], o, 100).state, 'failed');
  assert.strictEqual(PLAN.offerReply([{ sent: 100, at: 200, amount: 6, deadline: 600 }], o, 100).state, 'failed');
  assert.strictEqual(PLAN.offerReply([], o, 100).state, 'none');
});
test('vehicle answer: the wait follows the measured times, bounded; retries back off', () => {
  assert.strictEqual(PLAN.answerTimeout([]), 25000);
  assert.strictEqual(PLAN.answerTimeout([2000, 2000, 2000, 2000, 2000]), 12000);
  assert.strictEqual(PLAN.answerTimeout([9000, 9500, 9600, 9700, 10000]), 15000);
  assert.strictEqual(PLAN.answerTimeout([60000, 60000, 60000, 60000, 60000]), 40000);
  assert.deepStrictEqual([1, 2, 3, 20].map(PLAN.retryMs), [60000, 120000, 240000, 600000]);
});
