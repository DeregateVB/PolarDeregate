const test = require('node:test'), assert = require('node:assert');
const { plaDeploy } = require('../tools/deploy.js');
const SRC = "(function(){ const VERSION = '9.9.9'; })();";
const served = src => 'localStorage.setItem("plaAdvisor.src", ' + JSON.stringify(src) + ');\nHARNESS';
// a fake page: the running copy, the frame, and what loading the new copy does
function fake(o = {}) {
  const calls = [], t = { v: 0 };
  const sw = on => Object.fromEntries(['director', 'jobs', 'recurring', 'bus', 'routes'].map(k => [k, (on || []).includes(k)]));
  let adv = o.noOld ? null : { busyFor: o.busyFor ?? 0, stopped: false, state() { return { busy: this.stopped && this.busyFor > t.v, status: 'Running', ...sw(this.stopped ? [] : o.on || ['director', 'jobs', 'recurring', 'bus', 'routes']) }; }, stop() { this.stopped = true; calls.push('stop'); }, history: async () => calls.push('history'), world: () => ({ data: {} }) };
  const frame = { remove: () => calls.push('remove') };
  const env = { tested: o.tested === undefined ? null : o.tested, now: () => t.v, sleep: async ms => { t.v += ms; }, fetchText: o.fetchText || (async () => served(o.src || SRC)), document: { body: {}, getElementById: () => frame },
    G: () => adv, runCode: () => { calls.push('load'); if (o.loadFails) { adv = null; return; } adv = { version: o.version || '9.9.9', is: sw(), state() { return { busy: false, status: 'Running', ...this.is }; }, startDirector: () => calls.push('START DIRECTOR'), switches(x) { calls.push('on: ' + Object.keys(x).filter(k => x[k]).join()); if (!o.startsStopped) this.is = { ...x }; }, queue: () => [], world: () => ({ data: { depots: [1], routes: [1], buildings: [1] } }) }; }, passMs: 5000, readyMs: 3000 };
  return { env: { ...env, window: {}, storage: { getItem: () => 'false' } }, calls };
}
test('deploy: nothing is stopped when the script cannot be fetched, has no copy, does not parse or names no version', async () => {
  for (const [name, o] of [['fetch', { fetchText: async () => { throw new Error('refused'); } }], ['copy', { fetchText: async () => 'nothing' }], ['parse', { src: 'function (' }], ['version', { src: '(function(){})();' }]]) {
    const f = fake(o); const r = await plaDeploy(f.env);
    assert.match(r, /^ABORT before stopping/, name); assert.deepStrictEqual(f.calls, [], name + ': the Director was not touched');
  }
});
test('deploy: a pass that does not end in time leaves everything in place and says so', async () => {
  const f = fake({ busyFor: 10 ** 9 }); assert.match(await plaDeploy(f.env), /^WAITING/);
  assert.deepStrictEqual(f.calls, ['stop']);
});
test('deploy: happy path stops, waits, reloads, starts and verifies the version', async () => {
  const f = fake({ busyFor: 3000 }); assert.match(await plaDeploy(f.env), /^OK: version 9.9.9 running/);
  assert.deepStrictEqual(f.calls, ['stop', 'history', 'remove', 'load', 'on: director,jobs,recurring,bus,routes']);
});
test('deploy: failed loads and failed starts are reported, never silent', async () => {
  assert.match(await plaDeploy(fake({ loadFails: true }).env), /^FAILED: the new copy did not load after two tries; everything is STOPPED/);
  assert.match(await plaDeploy(fake({ version: '1.0.0' }).env), /^FAILED: running version 1.0.0, expected 9.9.9/);
  assert.match(await plaDeploy(fake({ startsStopped: true }).env), /^FAILED: version 9.9.9 loaded, but on is nothing instead of director, jobs/);
});
test('deploy: with no copy running there is nothing to stop', async () => {
  const f = fake({ noOld: true }); assert.match(await plaDeploy(f.env), /^OK: version 9.9.9 running, on: nothing/); assert.deepStrictEqual(f.calls, ['remove', 'load'], 'and nothing is started');
});
test('deploy: a script whose tests did not pass is refused before anything is stopped', async () => {
  const { fingerprint } = require('../tools/deploy.js'), bad = fake({ tested: 'other' }); assert.match(await plaDeploy(bad.env), /^ABORT before stopping: this script copy was not tested/); assert.deepStrictEqual(bad.calls, []);
  assert.match(await plaDeploy(fake({ tested: fingerprint(SRC) }).env), /^OK/); assert.equal(fingerprint('a\r\nb'), fingerprint('a\nb'));
});
