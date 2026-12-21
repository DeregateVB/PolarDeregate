// Deploys the script copy of this repository into the running in-app browser without leaving the Director stopped.
// Served by tools/history-server.js at /deploy; in the Imprint page run:
//   (0,eval)(await (await fetch('http://127.0.0.1:8765/deploy',{credentials:'omit'})).text()); then read window.deployResult (a string) a few seconds later.
// Order: (1) everything that can fail is checked BEFORE the Director is stopped (the copy can be fetched, parses, names its version; a frame exists),
// (2) stop, then wait for the running pass to end (never cut a pass; if it does not end in time nothing is removed, call again),
// (3) reload the script, (4) verify the right version runs and the Director is on; a failed restart is reported, with one more attempt.
async function plaDeploy(env = {}) {
  const w = env.window || (typeof window !== 'undefined' ? window : {}), doc = env.document || w.document;
  const sleep = env.sleep || (ms => new Promise(r => setTimeout(r, ms))), now = env.now || Date.now;
  const fetchText = env.fetchText || (async () => { const r = await w.fetch('http://127.0.0.1:8765/resume', { credentials: 'omit' }); if (!r.ok) throw new Error('answer ' + r.status); return r.text(); });
  const runCode = env.runCode || (code => (0, eval)(code));
  const adv = () => { try { return (env.G || w.G)(); } catch (e) { return null; } };
  const limit = env.passMs || 240000, readyMs = env.readyMs || 40000;
  // (1) preflight
  let text;
  try { text = await fetchText(); } catch (e) { return 'ABORT before stopping: the script cannot be fetched (' + e.message + ')'; }
  const m = /localStorage\.setItem\("plaAdvisor\.src", ("(?:[^"\\]|\\.)*")\);/.exec(text || '');
  if (!m) return 'ABORT before stopping: the served text has no script copy';
  let src, want;
  try { src = JSON.parse(m[1]); new Function(src); want = (/const VERSION = '([^']+)'/.exec(src) || [])[1]; } catch (e) { return 'ABORT before stopping: the script copy does not parse (' + e.message + ')'; }
  if (!want) return 'ABORT before stopping: the script copy names no version';
  if (!doc || !doc.body) return 'ABORT before stopping: no page to load the script into';
  const old = adv();
  if (old && !(old.state && old.stop && old.history)) return 'ABORT before stopping: the running copy lacks stop/state/history';
  // (2) stop and wait for the pass
  if (old) {
    const t0 = now();
    old.stop();
    while (old.state().busy && now() - t0 < limit) await sleep(1000);
    if (old.state().busy) return 'WAITING: a pass is still running; the old copy stops after it and the Director stays STOPPED until you run this line again (nothing was removed)';
    try { await old.history(); } catch (e) {}
  }
  // (3) load the new copy (the harness replaces the page body and keeps the script alive across game reloads)
  const load = async () => {
    const f = doc.getElementById('game'); if (f) f.remove();
    runCode(text);
    const t1 = now();
    while (now() - t1 < readyMs) { const a = adv(); try { if (a && a.world(true).data.depots && a.world(true).data.routes && a.world(true).data.buildings) return a; } catch (e) {} await sleep(400); }
    return null;
  };
  let a = await load();
  if (!a) a = await load();
  if (!a) return 'FAILED: the new copy did not load after two tries; the Director is STOPPED, load it by hand';
  // (4) start and verify
  a.startDirector();
  await sleep(2500);
  const st = adv() && adv().state();
  const v = adv() && adv().version;
  if (v !== want) return 'FAILED: running version ' + v + ', expected ' + want + '; the Director may be stopped';
  if (!st || st.status === 'Stopped') return 'FAILED: version ' + v + ' loaded but the Director did not start (status ' + (st && st.status) + ')';
  return 'OK: version ' + v + ' running, status ' + st.status + ', ' + (a.queue ? a.queue().length : '?') + ' queued, at ' + new Date(now()).toLocaleTimeString('de-DE');
}
if (typeof module !== 'undefined') module.exports = { plaDeploy };
