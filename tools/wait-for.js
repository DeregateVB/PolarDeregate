// Waits for the Director's journal (kept on this PC by tools/history-server.js, saved about once a minute) to show an event, instead of a fixed sleep.
// Usage: node tools/wait-for.js "<regex>" [timeoutSeconds=600] [file]   Exit 0 and the matching lines on a match, 1 on timeout.
const fs = require('fs'), path = require('path');
function findEvents(journal, re, since) { return (journal || []).filter(e => e.t > since && re.test(e.msg)); }
function readJournal(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')).data.journal || []; } catch (e) { return []; } }
if (require.main === module) {
  const re = new RegExp(process.argv[2] || '$^', 'i'), limit = (+process.argv[3] || 600) * 1000, file = process.argv[4] || path.join(__dirname, '..', 'history', 'history.json'), t0 = Date.now();
  const tick = () => {
    const hit = findEvents(readJournal(file), re, t0);
    if (hit.length) { for (const e of hit) console.log(new Date(e.t).toLocaleTimeString('de-DE') + ' ' + e.msg.slice(0, 300)); process.exit(0); }
    if (Date.now() - t0 > limit) { console.log('timeout after ' + Math.round(limit / 1000) + ' s'); process.exit(1); }
    setTimeout(tick, 5000);
  };
  tick();
}
module.exports = { findEvents };
