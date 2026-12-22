// P3: one copy only, watchdog, update with rollback
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { lease, watch, KEEP } = require('../tools/guard.js'), { makeServer } = require('../tools/history-server.js'), M = 60000;
const on = { engine: true, jobs: true };
test('one copy: the first acts, a second rests, and takes over with the switches when the first is gone', () => {
  let r = lease(null, { id: 'a', place: 'app', on }, 0); assert.equal(r.go, true); let s = r.state;
  r = lease(s, { id: 'b', place: 'app', on: {} }, M); assert.equal(r.go, false); assert.equal(r.state.id, 'a');
  r = lease(s, { id: 'b', place: 'app', on: {} }, KEEP.goneMs + 1); assert.equal(r.go, true); assert.deepEqual(r.take, on);
});
test('one copy: the own browser goes first, but only after the other has finished its pass; never both', () => {
  let s = lease(null, { id: 'a', place: 'app', on }, 0).state, r = lease(s, { id: 'o', place: 'own', on: {} }, M); assert.equal(r.go, false); s = r.state;
  r = lease(s, { id: 'a', place: 'app', on, resting: false }, M + 1); assert.equal(r.go, false); s = r.state;
  r = lease(s, { id: 'o', place: 'own', on: {} }, M + 2); assert.equal(r.go, false, 'the other is still busy'); s = r.state;
  s = lease(s, { id: 'a', place: 'app', on, resting: true }, M + 3).state; r = lease(s, { id: 'o', place: 'own', on: {} }, M + 4); assert.equal(r.go, true); assert.deepEqual(r.take, on); s = r.state;
  assert.equal(lease(s, { id: 'a', place: 'app', on, resting: true }, M + 5).go, false);
});
test('watchdog: opens the browser at most three times, then calls; a sign-out calls at once and once', () => {
  const w = { startedAt: 0, beatAt: 0, tries: 0, alarmAt: {} }; assert.deepEqual(watch(w, M, { open: true }), {}); assert.equal(watch(w, KEEP.openEveryMs + 1, { open: true }).open, true); assert.deepEqual(watch({ ...w, openedAt: 7e6, tries: 1 }, 7e6 + M, { open: true }), {}, 'the browser gets time to start');
  assert.match(watch({ ...w, tries: 3 }, 9e6, { open: true }).alarm, /stopped/); assert.deepEqual(watch(w, 9e6, { open: false }), {}, 'not set up: silent');
  const out = { ...w, beatAt: 9e8, out: true }; assert.match(watch(out, 9e8, { open: true }).alarm, /sign in/); assert.equal(watch({ ...out, alarmAt: { out: 9e8 } }, 9e8 + M, { open: true }).alarm, undefined);
  assert.match(watch({ ...w, beatAt: 9e8, error: 'x', errorAt: 9e8 - KEEP.errorMs - 1 }, 9e8, { open: true }).alarm, /error/);
});
const loader = store => { const src = fs.readFileSync(path.join(__dirname, '../polarlogix-loader.user.js'), 'utf8'), window = { __plaLoaderTest: true, fetch() {} }, localStorage = { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = v; } }; new Function('window', 'localStorage', src)(window, localStorage); return { L: window.__plaLoader, window }; };
test('loader: a new version is tried and goes back to the last good one after three loads without life; the bad one is not taken again', () => {
  const st = {}, { L } = loader(st); assert.equal(L.offer({ src: 'one', fp: '1' }, 0), true); L.choose(1); st['plaLoader.trial'] = 'null'; assert.equal(L.offer({ src: 'one', fp: '1' }, 1), false);
  assert.equal(L.offer({ src: 'two', fp: '2' }, 10), true); for (let i = 0; i < 3; i++) assert.equal(L.choose(11).src, 'two'); assert.equal(L.choose(12).src, 'one'); assert.equal(L.offer({ src: 'two', fp: '2' }, 13), false); assert.equal(L.offer({ src: 'three', fp: '3' }, 14), true);
});
test('loader: alive means the wanted version with its data, not just a page', () => {
  const { L, window } = loader({}); assert.equal(L.healthy(), false); window.__plaAdvisor = { version: '2', state: () => ({}), world: () => ({ data: { depots: {}, buildings: {} } }) }; assert.equal(L.healthy('2'), true); assert.equal(L.healthy('3'), false); window.__plaAdvisor.world = () => { throw new Error('x'); }; assert.equal(L.healthy(), false);
});
test('server: hands out only a tested script, and answers a beat only for the game page', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pla-')), root = path.join(dir, 'r'); fs.mkdirSync(path.join(root, 'tools'), { recursive: true }); fs.writeFileSync(path.join(root, 'polarlogix-dispatch-advisor.user.js'), 'x()'); fs.writeFileSync(path.join(root, 'tools/deploy.js'), "const TESTED = 'no';");
  const s = makeServer(dir, { root, beat: b => ({ go: b.id === 'a' }) }); await new Promise(r => s.listen(0, '127.0.0.1', r)); const port = s.address().port;
  const ask = (url, method, body, origin = 'https://polarlogix.de') => new Promise((y, n) => { const q = http.request({ port, host: '127.0.0.1', path: url, method, headers: { origin } }, res => { let t = ''; res.on('data', d => { t += d; }); res.on('end', () => y([res.statusCode, t])); }); q.on('error', n); q.end(body); });
  assert.equal((await ask('/script', 'GET'))[0], 409); fs.writeFileSync(path.join(root, 'tools/deploy.js'), "const TESTED = '" + require('../tools/deploy.js').fingerprint('x()') + "';"); assert.equal(JSON.parse((await ask('/script', 'GET'))[1]).src, 'x()');
  assert.deepEqual(JSON.parse((await ask('/beat', 'POST', '{"id":"a"}'))[1]), { go: true }); assert.equal((await ask('/beat', 'POST', 'x'))[0], 400); assert.equal((await ask('/beat', 'POST', '{"id":"a"}', 'https://evil.example'))[0], 403); s.close(); fs.rmSync(dir, { recursive: true });
});
test('watchdog: a worker that ended is started again, until the watching ends', async () => {
  const { supervise } = require('../tools/watchdog.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pla-')), f = path.join(dir, 'n'), stop = supervise(['-e', 'require("fs").appendFileSync(' + JSON.stringify(f) + ', "x")'], { quick: 20 }), n = () => { try { return fs.readFileSync(f, 'utf8').length; } catch (e) { return 0; } };
  for (let i = 0; i < 100 && n() < 3; i++) await new Promise(r => setTimeout(r, 50)); stop(); assert.ok(n() >= 3, 'started ' + n() + ' times'); await new Promise(r => setTimeout(r, 300)); const m = n(); await new Promise(r => setTimeout(r, 300)); assert.equal(n(), m);
});
