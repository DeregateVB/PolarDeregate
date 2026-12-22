// Keeps the Director's history in a file on this PC, so a sign-out or cleared site data cannot erase it.
// Start: node tools/history-server.js  (listens on 127.0.0.1 only; only the game's page may read or write)
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = 8765, ORIGIN = 'https://polarlogix.de', MAX = 8 * 1024 * 1024, KEEP_DAYS = 30;

function makeServer(dir, { beat = null, root = path.join(__dirname, '..') } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const main = path.join(dir, 'history.json');
  const backups = () => fs.readdirSync(dir).filter(f => /^backup-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  const parse = f => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j && typeof j.rev === 'number' && j.data ? j : null; } catch (e) { return null; } };
  // a damaged or missing file is answered with the newest backup that reads
  const read = () => parse(main) || backups().reverse().map(f => parse(path.join(dir, f))).find(Boolean) || { rev: 0, data: {} };
  const write = doc => {
    const tmp = main + '.tmp', day = path.join(dir, 'backup-' + new Date().toISOString().slice(0, 10) + '.json');
    if (!fs.existsSync(day) && parse(main)) fs.copyFileSync(main, day);   // the state before today's first change
    fs.writeFileSync(tmp, JSON.stringify(doc)); fs.renameSync(tmp, main);
    for (const f of backups().slice(0, -KEEP_DAYS)) fs.unlinkSync(path.join(dir, f));
  };
  return http.createServer((req, res) => {
    const send = (code, body) => { res.writeHead(code, { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(body ? JSON.stringify(body) : ''); };
    if (req.headers.origin !== ORIGIN || !/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host || '')) return send(403);
    if (req.method === 'OPTIONS') return send(204);
    // /resume: run once in the in-app browser on the Imprint page to put the script (this repository's copy) and its frame back
    if (req.url === '/resume' && req.method === 'GET') {
      const src = fs.readFileSync(path.join(__dirname, '..', 'polarlogix-dispatch-advisor.user.js'), 'utf8'), harness = fs.readFileSync(path.join(__dirname, 'keep-running.js'), 'utf8');
      res.writeHead(200, { 'Access-Control-Allow-Origin': ORIGIN, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      return res.end('localStorage.setItem("plaAdvisor.src", ' + JSON.stringify(src) + ');\n' + harness);
    }
    // /deploy: the safe deployment routine (tools/deploy.js); it stores its answer in window.deployResult
    if (req.url === '/deploy' && req.method === 'GET') {
      res.writeHead(200, { 'Access-Control-Allow-Origin': ORIGIN, 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(fs.readFileSync(path.join(__dirname, 'deploy.js'), 'utf8') + "\nwindow.deployResult = 'running'; plaDeploy().then(r => { window.deployResult = r; }, e => { window.deployResult = 'ERROR ' + e.message; });\n");
    }
    // /script: the script for the Tampermonkey loader, only if exactly this copy passed the tests
    if (req.url === '/script' && req.method === 'GET') {
      try { const src = fs.readFileSync(path.join(root, 'polarlogix-dispatch-advisor.user.js'), 'utf8'), fp = require('./deploy.js').fingerprint(src), ok = (/const TESTED = '([^']*)'/.exec(fs.readFileSync(path.join(root, 'tools', 'deploy.js'), 'utf8')) || [])[1]; return fp === ok ? send(200, { src, fp }) : send(409, { why: 'this copy was not tested' }); } catch (e) { return send(500); }
    }
    // /beat: a running copy reports itself and learns whether it may act (tools/guard.js)
    if (req.url === '/beat' && req.method === 'POST' && beat) {
      let b = ''; req.on('data', c => { b += c; if (b.length > 5000) req.destroy(); });
      req.on('end', () => { let j; try { j = JSON.parse(b); } catch (e) { return send(400); } if (!j || typeof j.id !== 'string') return send(400); send(200, beat(j)); }); return;
    }
    if (req.url !== '/history') return send(404);
    if (req.method === 'GET') return send(200, read());
    if (req.method !== 'POST') return send(405);
    let body = '';
    req.on('data', c => { body += c; if (body.length > MAX) req.destroy(); });
    req.on('end', () => {
      let j; try { j = JSON.parse(body); } catch (e) { return send(400); }
      if (!j || !j.data || typeof j.data !== 'object') return send(400);
      const now = read();
      if (j.base !== now.rev) return send(409, { rev: now.rev });   // someone else wrote in between: read, merge, send again
      write({ rev: now.rev + 1, savedAt: Date.now(), data: j.data });
      send(200, { rev: now.rev + 1 });
    });
  });
}
module.exports = { makeServer };
if (require.main === module) makeServer(path.join(__dirname, '..', 'history')).listen(PORT, '127.0.0.1', () => console.log('history server on 127.0.0.1:' + PORT));
