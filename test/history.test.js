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

const HOUR = 36e5;
const entry = (h, sales, blocked) => ({ t: h * HOUR, b: [['Forestry 1', 0, 0, 0, sales, 0, blocked]] });

test('v0.49.0: the ledger gives a recent rate, and holds back a truck that would haul nothing', () => {
  const free = [entry(0, 0, 10), entry(10, 1000, 10)], full = [entry(0, 0, 10), entry(10, 1000, 14)];
  assert.strictEqual(PLAN.ledgerRates(free, 'forestry 1', { now: 10 * HOUR }).netPerDay, 2400);
  assert.strictEqual(PLAN.ledgerRates(free.slice(1), 'forestry 1', { now: 10 * HOUR }), null);
  const want = { name: 'Forestry 1', have: 1 }, at = ledger => PLAN.rigVeto(want, { ledger, actions: [], now: 10 * HOUR });
  assert.match(at(free), /haul nothing more/);
  assert.strictEqual(at(full), null);
  assert.strictEqual(at([]), null);                                                 // no evidence: the planner decides as before
  assert.strictEqual(PLAN.rigVeto({ name: 'Forestry 1', have: 0 }, { ledger: free, actions: [], now: 10 * HOUR }), null);
});

test('an action is judged from 12 hours of ledger, and a truck that added nothing is not bought again', () => {
  const ledger = [entry(1, 0, 0), entry(14, 1300, 8)], actions = [{ t: HOUR, kind: 'vehicle', target: 'Forestry 1', what: 'rig', before: 2400 }];
  assert.strictEqual(PLAN.judgeActions(actions, null, 14 * HOUR, ledger)[0].verdict, 'no gain');
  assert.strictEqual(PLAN.judgeActions([{ ...actions[0], before: 1000 }], null, 14 * HOUR, ledger)[0].verdict, 'paid');
  assert.strictEqual(PLAN.judgeActions(actions, null, 5 * HOUR, ledger)[0].verdict, 'too early');
  assert.match(PLAN.rigVeto({ name: 'Forestry 1', have: 1 }, { ledger, actions, now: 14 * HOUR }), /added nothing/);
});

test('the server hands out the script and the harness for a one-step resume', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pla-')), s = makeServer(dir);
  await new Promise(done => s.listen(0, '127.0.0.1', done));
  const text = await new Promise((done, fail) => http.get({ host: '127.0.0.1', port: s.address().port, path: '/resume', headers: { origin: 'https://polarlogix.de' } }, res => { let t = ''; res.setEncoding('utf8'); res.on('data', c => t += c); res.on('end', () => done(t)); }).on('error', fail));
  assert.ok(text.startsWith('localStorage.setItem("plaAdvisor.src", ') && text.includes("fr.id = 'game'"));
  assert.doesNotThrow(() => new Function(text));
  s.close(); fs.rmSync(dir, { recursive: true, force: true });
});

test('v0.50.0: a pass keeps the prices it has not read again, and buyer lookups survive a wipe', () => {
  assert.deepStrictEqual(PLAN.priceBook({ Flour: 20, Timber: 26 }, [[{ prices: { Flour: 22 } }, { prices: { Flour: 24 } }], []]), { Flour: 24, Timber: 26 });
  const probes = { 'Mill 1': { at: 5, list: [1] } };
  assert.deepStrictEqual(PLAN.mergeHistory({}, { probes }, 9).probes, probes);
  assert.strictEqual(PLAN.mergeHistory({ probes: { 'Mill 1': { at: 9, list: [] } } }, { probes }, 9).probes['Mill 1'].at, 9);
});

test('the hold on changed routes, own prices, the daily rig cap and skipped services come back after a wiped browser (live Dec 21: lost)', () => {
  const saved = { switched: { 137: 5, 142: 9 }, seenPrices: { '137|Dortmund': { t: 10, prices: { Grain: 5.6 } } }, rigsBought: [3, 4], svcSkip: { 38: 7 }, repaired: { 94: 100 }, reservedOk: [7, 9] };
  assert.deepStrictEqual(PLAN.mergeHistory({}, saved, now), saved);
  assert.deepStrictEqual(PLAN.mergeHistory({ repaired: { 94: 50, 107: 60 }, reservedOk: [9, 11] }, saved, now).repaired, { 94: 100, 107: 60 });
  assert.deepStrictEqual(PLAN.mergeHistory({ reservedOk: [9, 11] }, saved, now).reservedOk, [7, 9, 11]);
  const m = PLAN.mergeHistory({ switched: { 137: 8 }, seenPrices: { '137|Dortmund': { t: 20, prices: { Grain: 6 } } }, rigsBought: [4, 5], svcSkip: { 38: 3, 39: 4 } }, saved, now);
  assert.deepStrictEqual(m.switched, { 137: 8, 142: 9 });
  assert.strictEqual(m.seenPrices['137|Dortmund'].prices.Grain, 6, 'the newer reading wins');
  assert.deepStrictEqual(m.rigsBought, [3, 4, 5]);
  assert.deepStrictEqual(m.svcSkip, { 38: 7, 39: 4 });
  assert.deepStrictEqual(PLAN.mergeHistory(m, saved, now), m, 'a second merge adds nothing');
});

test('a damaged backup entry keeps the browser value and does not stop the other keys; restoring twice changes nothing', () => {
  const bad = { switched: 'x', seenPrices: 5, rigsBought: { a: 1 }, svcSkip: [1], repaired: null, reservedOk: 'no', journal: 7, moveGaveUp: 3, usage: { min: 300 } };
  const local = { switched: { 137: 8 }, seenPrices: { k: { t: 1, prices: {} } }, rigsBought: [4], svcSkip: { 38: 3 }, repaired: { 94: 5 }, reservedOk: [7], journal: [{ t: 1, msg: 'm' }], moveGaveUp: ['a'] };
  const m = PLAN.mergeHistory(local, bad, now);
  assert.deepStrictEqual([m.switched, m.rigsBought, m.svcSkip, m.repaired, m.reservedOk, m.moveGaveUp], [local.switched, local.rigsBought, local.svcSkip, local.repaired, local.reservedOk, local.moveGaveUp]);
  assert.strictEqual(m.usage.min, 300, 'a good entry next to damaged ones is still restored (missing locally)');
  assert.deepStrictEqual(PLAN.mergeHistory(m, bad, now), m);
  assert.deepStrictEqual(PLAN.mergeHistory(local, undefined, now), local, 'no backup at all');
  assert.deepStrictEqual(PLAN.mergeHistory(local, {}, now), local, 'an empty backup');
});
test('every key the Director reads on its first step is part of the backup (so it is restored before planning)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8');
  const keys = /HISTORY = \{[\s\S]*?keys: \[([^\]]+)\]/.exec(src)[1];
  for (const k of ['switched', 'seenPrices', 'rigsBought', 'svcSkip', 'repaired', 'reservedOk']) assert.ok(keys.includes("'" + k + "'"), k);
  // the restore runs before the first step does anything: step() awaits syncHistory while histReady is false
  assert.ok(/if \(!histReady\) await syncHistory\(\);\s*\n\s*if \(runDirector\) directorTick\(\)/.test(src));
});

test('routeSeen (the planner memo) is restored per building, the newer entry wins', () => {
  const saved = { routeSeen: { 'mill 1': { at: 5, k: 'x' }, 'mill 2': { at: 9, k: 'y' } } };
  const m = PLAN.mergeHistory({ routeSeen: { 'mill 1': { at: 7, k: 'z' } } }, saved, now);
  assert.deepStrictEqual(m.routeSeen, { 'mill 1': { at: 7, k: 'z' }, 'mill 2': { at: 9, k: 'y' } });
  assert.deepStrictEqual(PLAN.mergeHistory({}, saved, now).routeSeen, saved.routeSeen);
});
