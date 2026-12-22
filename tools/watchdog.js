// The one local process: history and deploy server, lease ("one copy only"), watchdog, self-update, phone alarm.
// Start: node tools/watchdog.js   (tools/install-autostart.ps1 lets Windows start it hidden at sign-in). It listens on 127.0.0.1 only.
// Settings, never committed: history/keep.json { "openBrowser": true, "url": "https://polarlogix.de/play", "update": true, "phoneTopic": "..." }
const fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process');
const { makeServer } = require('./history-server.js'), { lease, watch } = require('./guard.js');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'history'), PORT = +process.env.PLA_PORT || 8765;
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { return d; } };
const line = t => { const s = new Date().toLocaleString('de-DE') + ' ' + t; console.log(s); try { fs.appendFileSync(path.join(DIR, 'watchdog.log'), s + '\n'); } catch (e) {} };
const run = (cmd, args) => new Promise(done => execFile(cmd, args, { cwd: ROOT, timeout: 120000, windowsHide: true }, (e, out, err) => done({ ok: !e, out: String(out || ''), err: String(err || (e && e.message) || '') })));

// keeps a worker alive: it starts again 1 s after it ended, 5 s when it ended at once. Returns a function that ends the watching
function supervise(args, { quick = 5000, normal = 1000, short = 10000 } = {}) {
  let over = false; const start = () => { if (over) return; const t = Date.now(), p = spawn(process.execPath, args, { cwd: ROOT, stdio: 'ignore', windowsHide: true }); p.on('exit', () => setTimeout(start, Date.now() - t < short ? quick : normal)); };
  start(); return () => { over = true; };
}
if (require.main !== module) module.exports = { supervise };
else if (process.argv[2] !== 'work') { fs.mkdirSync(DIR, { recursive: true }); supervise([__filename, 'work']); }   // the outer process only keeps the inner one alive, also when an update replaced its code
else {
  const w = { startedAt: Date.now(), tries: 0, alarmAt: {} }; let held = readJson('lease.json', null);
  const conf = () => readJson('keep.json', {});
  const beat = b => {
    const now = Date.now(); if (b.out) { w.out = true; w.beatAt = now; return { go: false }; }
    const r = lease(held, b, now); held = r.state; try { fs.writeFileSync(path.join(DIR, 'lease.json'), JSON.stringify(held)); } catch (e) {}
    if (r.go) { w.beatAt = now; w.out = false; w.tries = 0; if (!b.error) w.error = ''; else if (b.error !== w.error) { w.error = b.error; w.errorAt = now; } }
    return { go: r.go, holder: r.holder, take: r.take || null };
  };
  const server = makeServer(DIR, { beat });
  server.on('error', e => { line('port ' + PORT + ' is used by another server, trying again in 30 s (' + e.code + ')'); setTimeout(() => server.listen(PORT, '127.0.0.1'), 30000); });
  server.listen(PORT, '127.0.0.1', () => { w.startedAt = Date.now(); line('running on 127.0.0.1:' + PORT); });
  const alarm = async text => {
    line('ALARM ' + text); const t = conf().phoneTopic;
    // the message names neither the game nor the player
    if (/^[\w-]{12,64}$/.test(t || '')) try { const r = await fetch('https://ntfy.sh/' + t, { method: 'POST', body: text, headers: { Title: 'Helper', Priority: 'high' }, signal: AbortSignal.timeout(10000) }); line('phone: answer ' + r.status); } catch (e) { line('phone not reached: ' + e.message); }
  };
  setInterval(async () => {
    if (!server.listening) return; const c = conf(), now = Date.now(), d = watch(w, now, { open: !!c.openBrowser });
    if (d.open) { w.openedAt = now; w.tries++; line('no sign of life, opening the browser (try ' + w.tries + ')'); const url = /^https:\/\/polarlogix\.de\//.test(c.url || '') ? c.url : 'https://polarlogix.de/play'; spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref(); }
    if (d.alarm) { w.alarmAt[d.key] = now; await alarm(d.alarm); }
  }, 30000);
  // new versions: only forward, only when the tests pass on this PC; else back to what ran before
  const update = async () => {
    if (!conf().update || (await run('git', ['status', '--porcelain', '--untracked-files=no'])).out.trim() || (await run('git', ['branch', '--show-current'])).out.trim() !== 'main') return;
    if (!(await run('git', ['fetch', '-q', 'origin', 'main'])).ok) return;
    const old = (await run('git', ['rev-parse', 'HEAD'])).out.trim(), next = (await run('git', ['rev-parse', 'origin/main'])).out.trim(); if (!next || next === old || readJson('bad.json', []).includes(next)) return;
    if (!(await run('git', ['merge', '--ff-only', '-q', 'origin/main'])).ok) return;
    const t = await run(process.execPath, ['tools/check.js']), clean = !(await run('git', ['status', '--porcelain', '--untracked-files=no'])).out.trim();
    if (t.ok && clean) { line('updated to ' + next.slice(0, 7) + ', tests passed'); if ((await run('git', ['diff', '--name-only', old, next, '--', 'tools'])).out.trim()) { line('own tools changed, restarting'); process.exit(0); } return; }
    line('update ' + next.slice(0, 7) + ' refused, tests failed: back to ' + old.slice(0, 7)); fs.writeFileSync(path.join(DIR, 'bad.json'), JSON.stringify(readJson('bad.json', []).concat(next).slice(-20)));
    await run('git', ['checkout', '-q', '--', 'tools/deploy.js']); await run('git', ['reset', '--keep', '-q', old]);
  };
  setInterval(() => update().catch(e => line('update: ' + e.message)), 10 * 60000);
}
