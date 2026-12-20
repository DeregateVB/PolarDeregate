// v0.48.0: the history survives a cleared browser and a restart.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const { makeServer } = require('../tools/history-server.js');
const now = 100 * 864e5;
const full = { trial: { route: 121, touched: 5 }, actions: [{ t: 1, what: 'a' }], journal: [{ t: 1, msg: 'm' }], econSeen: { 'mill 1': 50 }, usage: { min: 300 }, moveGaveUp: ['farm 5'] };

test('a wiped browser gets everything back; a second merge adds nothing', () => {
  const back = PLAN.mergeHistory({}, full, now);
  assert.deepStrictEqual(back, full);
  assert.deepStrictEqual(PLAN.mergeHistory(back, full, now), full);
});

test('a fresh browser state does not overwrite the longer history', () => {
  const local = { trial: null, actions: [{ t: 2, what: 'b' }], journal: [{ t: 1, msg: 'm' }, { t: 2, msg: 'n' }], econSeen: { 'mill 1': 90, 'mill 2': 90 }, usage: { min: 2 }, moveGaveUp: [] };
  const m = PLAN.mergeHistory(local, full, now);
  assert.strictEqual(m.trial.route, 121);
  assert.deepStrictEqual(m.actions.map(a => a.what), ['a', 'b']);
  assert.strictEqual(m.journal.length, 2);
  assert.deepStrictEqual(m.econSeen, { 'mill 1': 50, 'mill 2': 90 });
  assert.strictEqual(m.usage.min, 300);
  assert.deepStrictEqual(m.moveGaveUp, ['farm 5']);
  assert.strictEqual(PLAN.mergeHistory({ trial: { route: null, touched: 9 } }, full, now).trial.route, null);   // a later decision wins
});

test('old ledger records are thinned to one a day', () => {
  const l = [0, 1, 2].map(i => ({ t: 10 * 864e5 + i })).concat([{ t: now - 1 }, { t: now }]);
  assert.strictEqual(PLAN.thinLedger(l, now).length, 3);
});

test('the server keeps the file, refuses a stale write and other pages, and falls back to a backup', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pla-'));
  const call = (server, method, body, origin = 'https://polarlogix.de') => new Promise((done, fail) => {
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: '/history', method, headers: { origin } }, res => { let t = ''; res.on('data', c => t += c); res.on('end', () => done({ status: res.statusCode, body: t ? JSON.parse(t) : null })); });
    req.on('error', fail); req.end(body ? JSON.stringify(body) : undefined);
  });
  const start = () => new Promise(done => { const s = makeServer(dir); s.listen(0, '127.0.0.1', () => done(s)); });
  let s = await start();
  assert.strictEqual((await call(s, 'GET')).body.rev, 0);
  assert.strictEqual((await call(s, 'POST', { base: 0, data: full })).status, 200);
  assert.strictEqual((await call(s, 'POST', { base: 0, data: {} })).status, 409);
  assert.strictEqual((await call(s, 'GET', null, 'https://example.com')).status, 403);
  s.close(); s = await start();   // restart
  assert.strictEqual((await call(s, 'GET')).body.data.trial.route, 121);
  assert.strictEqual((await call(s, 'POST', { base: 1, data: { ...full, routeCount: 4 } })).status, 200);   // makes today's backup
  fs.writeFileSync(path.join(dir, 'history.json'), '{ broken');
  assert.strictEqual((await call(s, 'GET')).body.data.trial.route, 121);
  s.close(); fs.rmSync(dir, { recursive: true, force: true });
});
