// Deploys the script copy of this repository into the running in-app browser and brings back the switches that were on.
// Served by tools/history-server.js at /deploy; in the Imprint page run:
//   (0,eval)(await (await fetch('http://127.0.0.1:8765/deploy',{credentials:'omit'})).text()); then read window.deployResult (a string) a few seconds later.
// Order: (1) everything that can fail is checked BEFORE the Director is stopped (the copy can be fetched, parses, names its version; a frame exists),
// (2) stop, then wait for the running pass to end (never cut a pass; if it does not end in time nothing is removed, call again),
// (3) reload the script, (4) put back exactly the switches that were on before (v0.58.1: nothing ran = nothing is started) and verify them; a failed load is tried once more.
const TESTED = '670705-2d131173-1c420309';
function fingerprint(s) { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c === 13) continue; a = Math.imul(a ^ c, 16777619) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return s.replace(/\r/g, '').length + '-' + a.toString(16) + '-' + b.toString(16); }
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
  // only a script whose tests passed: tools/check.js writes its fingerprint after a run without a failure
  const ok = env.tested !== undefined ? env.tested : TESTED; if (ok !== null && fingerprint(src) !== ok) return 'ABORT before stopping: this script copy was not tested (run node tools/check.js)';
  if (!doc || !doc.body) return 'ABORT before stopping: no page to load the script into';
  const old = adv();
  if (old && !(old.state && old.stop && old.history)) return 'ABORT before stopping: the running copy lacks stop/state/history';
  const names = ['director', 'engine', 'jobs', 'recurring', 'bus', 'routes'];
  const read = x => { const s = x.state(); let dir = s.director; if (dir === undefined) try { dir = JSON.parse((env.storage || w.localStorage).getItem('plaAdvisor.runningDirector')); } catch (e) { dir = false; } return Object.fromEntries(names.map(k => [k, !!(k === 'director' ? dir : s[k])])); };
  const list = x => names.filter(k => x[k]).join(', ') || 'nothing';
  // a run that was stopped for this deployment and called again (WAITING) still knows what was on
  const was = old ? w.deployWas || read(old) : read({ state: () => ({ director: false }) });
  // (2) stop and wait for the pass
  if (old) {
    const t0 = now();
    w.deployWas = was;
    old.stop();
    while (old.state().busy && now() - t0 < limit) await sleep(1000);
    if (old.state().busy) return 'WAITING: a pass is still running; the old copy stops after it and everything stays STOPPED until you run this line again (nothing was removed)';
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
  if (!a) return 'FAILED: the new copy did not load after two tries; everything is STOPPED (was on: ' + list(was) + '), load it by hand';
  // (4) start and verify
  if (names.some(k => was[k])) a.switches(was);
  await sleep(2500);
  const st = adv() && adv().state();
  const v = adv() && adv().version;
  if (v !== want) return 'FAILED: running version ' + v + ', expected ' + want;
  const is = st ? read(adv()) : null;
  if (!is || names.some(k => is[k] !== was[k])) return 'FAILED: version ' + v + ' loaded, but on is ' + (is ? list(is) : 'unknown') + ' instead of ' + list(was);
  delete w.deployWas;
  return 'OK: version ' + v + ' running, on: ' + list(is) + ', ' + (a.queue ? a.queue().length : '?') + ' queued, at ' + new Date(now()).toLocaleTimeString('de-DE');
}
if (typeof module !== 'undefined') module.exports = { plaDeploy, fingerprint };
