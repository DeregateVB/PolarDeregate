// Takes data out of the game page into files, so it does not pass through a chat or die with the page storage.
// Start: node tools/receive.js <folder> [minutes=10]   In the page: fetch('http://127.0.0.1:8766/<name>.json', { method: 'POST', body: JSON.stringify(data) })
// Only the game's page may write, only plain .json names, only into the folder given. It ends by itself.
const http = require('http'), fs = require('fs'), path = require('path');
const ORIGIN = 'https://polarlogix.de', MAX = 8 * 1024 * 1024;
function makeReceiver(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return http.createServer((q, r) => {
    const send = (code, body = '') => { r.writeHead(code, { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Allow-Headers': 'content-type' }); r.end(body); };
    if (q.headers.origin !== ORIGIN) return send(403);
    if (q.method === 'OPTIONS') return send(204);
    const name = (q.url || '').slice(1);
    if (q.method !== 'POST' || !/^[a-z0-9-]+\.json$/.test(name)) return send(404);
    let body = '';
    q.on('data', d => { body += d; if (body.length > MAX) q.destroy(); });
    q.on('end', () => { try { JSON.parse(body); } catch (e) { return send(400); } fs.writeFileSync(path.join(dir, name), body); send(200, String(body.length)); });
  });
}
module.exports = { makeReceiver };
if (require.main === module) {
  const s = makeReceiver(path.resolve(process.argv[2] || '.'));
  s.listen(8766, '127.0.0.1', () => console.log('receiving on 127.0.0.1:8766'));
  setTimeout(() => process.exit(0), (+process.argv[3] || 10) * 60000);
}
