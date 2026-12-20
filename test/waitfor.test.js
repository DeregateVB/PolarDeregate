const test = require('node:test'), assert = require('node:assert');
const { findEvents } = require('../tools/wait-for.js');
test('wait-for: only events after the start that match', () => {
  const j = [{ t: 1, msg: 'Routes: set Mill 5' }, { t: 5, msg: 'Routes: set Mill 5' }, { t: 6, msg: 'other' }];
  assert.deepStrictEqual(findEvents(j, /set Mill 5/i, 2).map(e => e.t), [5]);
  assert.deepStrictEqual(findEvents(null, /x/, 0), []);
});
