// ==UserScript==
// @name         Polarlogix Dispatch Advisor
// @namespace    calradia.polarlogix
// @version      0.2.1
// @description  Ranks contract offers by profit per truck-minute and does one-click accept + dispatch at human pace. Auto mode is OFF by default and hard rate-limited.
// @match        https://polarlogix.de/play*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
// Auto-update (only works while the repo is public; uncomment and fix the path):
// @updateURL    https://raw.githubusercontent.com/DeregateVB/PolarDeregate/main/polarlogix-dispatch-advisor.user.js
// @downloadURL  https://raw.githubusercontent.com/DeregateVB/PolarDeregate/main/polarlogix-dispatch-advisor.user.js

(function () {
  'use strict';
  const VERSION = '0.2.1'; // keep equal to @version above (test/parse.test.js checks this)

  // ================================================================== pure parsing (unit-tested in /test)
  // Everything that depends on the game's WORDING lives in this block. If the game changes its text,
  // fix it here, run `npm test`, and update the fixtures in /fixtures.
  const txt = el => (el && el.innerText ? el.innerText : '').replace(/\s+/g, ' ').trim();
  const money = s => { const m = String(s || '').match(/(-?)€\s*([\d,]+(?:\.\d+)?)/); return m ? (m[1] ? -1 : 1) * parseFloat(m[2].replace(/,/g, '')) : null; };
  function dur(s) {
    if (!s) return null;
    let m = 0, hit = false;
    const h = s.match(/(\d+)\s*h\b/), mi = s.match(/(\d+)\s*min/), se = s.match(/(\d+)\s*s\b/);
    if (h) { m += +h[1] * 60; hit = true; }
    if (mi) { m += +mi[1]; hit = true; }
    if (se) { m += +se[1] / 60; hit = true; }
    return hit ? m : null;
  }
  const PARSE = {
    // collapsed offer row, whitespace-collapsed:
    // "13 pallets · General cargo €187.61 STANDARD Industrial site near Schwelm → Aleppo 6.7 km · deliver within 52 min €27.84/km Expires in 12 minutes"
    offer(t) {
      const m = t.match(/(\d+)\s+(pallets|t)\b\s*·\s*(.+?)\s+€\s*([\d,]+(?:\.\d+)?)\s+(STANDARD|EXPRESS)\s+(.+?)\s+([\d.]+)\s*km\s*·\s*deliver within\s+(.+?)\s+€[\d.,]+\/km/i);
      if (!m) return null;
      const o = { units: +m[1], unit: m[2], cargo: m[3], pay: parseFloat(m[4].replace(/,/g, '')), express: /express/i.test(m[5]), route: m[6], km: parseFloat(m[7]), deadline: dur(m[8]) };
      o.trucks = Math.ceil(o.units / 15);
      // Quick estimate from the row alone: loading+unloading = 2*(5+pallets)*0.6 min (Depot 1), driving ~5 km/min,
      // ~25 km empty approach, running cost ~0.55 EUR/km incl. ~60 km of empty legs.
      const load = 2 * (5 + Math.min(o.units, 15)) * 0.6, drive = (o.km + 25) / 5;
      o.estProfit = o.pay - 0.55 * (o.km + 60) * o.trucks;
      o.estMin = load + drive;
      o.score = o.estProfit / (o.estMin * o.trucks);
      o.deep = false;
      return o;
    },
    // expanded "Calculation" block (after opening the Pay and Deadline toggles)
    calc(t) {
      const km = t.match(/Costs\s*·\s*([\d.]+)\s*km\s*(-?€\s*[\d,.]+)/i), pr = t.match(/Profit\s*(-?€\s*[\d,.]+)/i);
      const sp = t.match(/TIME\s*((?:\d+\s*(?:h|min|s)\s*)+)to spare/i), de = t.match(/Delivery\s*((?:\d+\s*(?:h|min|s)\s*)+)/i);
      if (!(km && pr && sp && de)) return null;
      return { totalKm: +km[1], cost: -money(km[2]), profit: money(pr[1]), spare: dur(sp[1]), delivery: dur(de[1]) };
    },
    // vehicle picker summary: "1 vehicle · 12 pallets of 12 pallets · first pickup in 4 min 52 s"
    cover(t) { const m = t.match(/(\d+)\s+pallets of (\d+)\s+pallets/i); return m ? { sent: +m[1], need: +m[2] } : null; },
    condition(t) { const m = t.match(/Condition\s+(\d+)%/); return m ? +m[1] : null; },
  };

  if (typeof document === 'undefined') { // Node (tests)
    module.exports = { PARSE, dur, money, txt };
    return;
  }
  if (window.__plaAdvisor) return;

  // ================================================================== settings
  const DEFAULTS = {
    minPerMin: 8,        // minimum profit per truck-minute (EUR)
    minProfit: 150,      // minimum profit per contract (EUR)
    minSpare: 8,         // minimum minutes of slack before the deadline
    maxTrucks: 2,        // never take jobs that need more trucks than this
    cargo: 'General cargo',
    minCondition: 30,    // refuse to dispatch a truck below this condition (%)
    minGapSec: 20,       // minimum seconds between two accepts
    autoEverySec: 90,    // auto mode: base interval (randomised +-30%)
    maxPerHour: 10,      // hard cap on accepts per hour
    maxPerDay: 60,       // hard cap on accepts per day
    deepTop: 4,          // how many top offers get a full "Calculation" read
  };
  const LS = 'plaAdvisor.';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  const S = Object.assign({}, DEFAULTS, load('settings', {}));
  let auto = false; // never starts on its own
  let busy = false;
  let ranked = [];
  let stats = { rows: 0, parsed: 0 };

  // ================================================================== helpers
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const jitter = (a, b) => a + Math.random() * (b - a);
  const human = (a = 700, b = 1700) => sleep(jitter(a, b));
  async function waitFor(fn, timeout = 8000, step = 250) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { const v = fn(); if (v) return v; await sleep(step); }
    return null;
  }
  const panel = () => [...document.querySelectorAll('[role=tabpanel]')].find(e => e.offsetParent !== null);
  const onContracts = () => { const p = panel(); return !!p && /CONTRACT OFFERS/i.test(p.innerText); };
  const freeVehicles = () => { const m = document.body.innerText.match(/(\d+)\s+vehicles?\s+free for a job/i); return m ? +m[1] : null; };

  // ================================================================== logging / limits
  const logLines = [];
  function log(msg) {
    logLines.unshift(new Date().toLocaleTimeString() + '  ' + msg); logLines.length = Math.min(logLines.length, 8);
    render();
  }
  const acceptsLog = () => load('accepts', []).filter(t => Date.now() - t < 864e5);
  function limitsOk() {
    const a = acceptsLog(), hour = a.filter(t => Date.now() - t < 36e5).length, last = a.length ? Math.max(...a) : 0;
    if (hour >= S.maxPerHour) return 'hourly cap reached (' + S.maxPerHour + ')';
    if (a.length >= S.maxPerDay) return 'daily cap reached (' + S.maxPerDay + ')';
    if (Date.now() - last < S.minGapSec * 1000) return 'wait ' + Math.ceil((S.minGapSec * 1000 - (Date.now() - last)) / 1000) + ' s between accepts';
    return null;
  }

  // ================================================================== reading offers
  const offerItems = () => {
    const p = panel(); if (!p) return [];
    return [...p.querySelectorAll('li')].filter(li => li.querySelector('button') && /deliver within/i.test(li.innerText) && !/Waiting for a vehicle|Under way/i.test(li.innerText));
  };
  const findOffer = route => offerItems().find(li => txt(li).includes(route));

  // Expand an offer and read the exact "Calculation" block (profit, total km, delivery time, time to spare).
  async function deepRead(o) {
    let li = findOffer(o.route); if (!li) return false;
    const opened = /CALCULATION/i.test(li.innerText);
    if (!opened) { li.querySelector('button').click(); await human(700, 1200); li = findOffer(o.route); }
    if (!li) return false;
    if (!/Profit/i.test(li.innerText)) { const b = [...li.querySelectorAll('button')].find(b => /^▸?\s*Pay\b/.test(txt(b))); if (b) { b.click(); await human(500, 900); li = findOffer(o.route); } }
    if (li && !/to spare/i.test(li.innerText)) { const b = [...li.querySelectorAll('button')].find(b => /^▸?\s*Deadline\b/.test(txt(b))); if (b) { b.click(); await human(500, 900); li = findOffer(o.route); } }
    if (!li) return false;
    const c = PARSE.calc(txt(li));
    if (c) { Object.assign(o, c); o.score = o.profit / (o.delivery * o.trucks); o.deep = true; }
    if (!opened) { const h = findOffer(o.route); if (h) { h.querySelector('button').click(); await human(300, 600); } }
    return o.deep;
  }

  function passes(o) {
    if (o.cargo.toLowerCase() !== S.cargo.toLowerCase()) return 'cargo';
    if (o.trucks > S.maxTrucks) return 'too many trucks';
    const profit = o.deep ? o.profit : o.estProfit;
    if (profit < S.minProfit) return 'profit';
    if (o.score < S.minPerMin) return 'EUR/min';
    if (o.deep && o.spare < S.minSpare) return 'too little spare time';
    return null;
  }

  function scan() {
    const items = offerItems(), parsed = items.map(li => PARSE.offer(txt(li.querySelector('button')))).filter(Boolean);
    stats = { rows: items.length, parsed: parsed.length };
    ranked = parsed.sort((a, b) => b.score - a.score);
    render();
    return ranked;
  }
  async function deepScan() {
    scan();
    const cands = ranked.filter(o => o.cargo.toLowerCase() === S.cargo.toLowerCase()).slice(0, S.deepTop);
    for (const o of cands) { await deepRead(o); await human(400, 900); }
    ranked.sort((a, b) => b.score - a.score); render();
    return ranked;
  }
  // Does the page still look the way the parsers expect? Run from the panel or after a game update.
  function selfCheck() {
    scan();
    const msg = stats.rows === 0 ? 'no offer rows found (Contracts tab open? no offers?)'
      : stats.parsed === stats.rows ? 'OK: all ' + stats.rows + ' offer rows parsed' : 'PROBLEM: only ' + stats.parsed + ' of ' + stats.rows + ' offer rows parsed - the game text probably changed';
    log('self-check: ' + msg);
    return stats;
  }

  // ================================================================== accept + dispatch
  async function runBest(opts = {}) {
    if (busy) return log('busy, ignored');
    if (!onContracts()) return log('open the Contracts tab first');
    const lim = limitsOk(); if (lim) return log('not now: ' + lim);
    busy = true; render();
    try {
      await deepScan();
      if (stats.parsed < stats.rows) { auto = false; return log('STOPPED: ' + (stats.rows - stats.parsed) + ' offer row(s) could not be read - game layout may have changed (auto mode turned off)'); }
      const best = ranked.find(o => o.deep && !passes(o));
      if (!best) return log('no offer passes your filters');
      const free = freeVehicles();
      if (free !== null && free < best.trucks) return log('best offer needs ' + best.trucks + ' truck(s), only ' + free + ' free');
      log('best: ' + best.units + 'p ' + best.km + 'km ' + best.route + ' = EUR ' + best.profit.toFixed(0) + ' profit, ' + best.score.toFixed(1) + ' EUR/min');
      if (opts.dryRun) return log('dry run: stopping before Accept');
      let li = findOffer(best.route); if (!li) return log('offer vanished');
      if (!/CALCULATION/i.test(li.innerText)) { li.querySelector('button').click(); await human(700, 1200); li = findOffer(best.route); }
      const acc = li && [...li.querySelectorAll('button')].find(b => txt(b) === 'Accept');
      if (!acc) return log('Accept button not found');
      await human(900, 1800); acc.click();
      const all = acceptsLog(); all.push(Date.now()); save('accepts', all);
      const mine = () => [...(panel() || document).querySelectorAll('li')].find(l => txt(l).includes(best.route) && /Waiting for a vehicle/i.test(l.innerText));
      const c = await waitFor(mine, 9000);
      if (!c) return log('accepted, but could not find it under Your contracts - dispatch by hand');
      await human(900, 1800);
      const send = [...c.querySelectorAll('button')].find(b => /Send vehicles/i.test(txt(b))); if (!send) return log('Send vehicles not found - dispatch by hand');
      send.click();
      // The picker re-renders while it computes the nearest trucks: always re-query it and wait until its
      // summary says "N pallets of N pallets" with at least one truck ticked.
      const getPicker = () => [...(panel() || document).querySelectorAll('li')].find(l => txt(l).includes(best.route) && /Which vehicles\?/i.test(l.innerText));
      if (!await waitFor(getPicker, 6000)) return log('picker did not open - dispatch by hand');
      const covered = await waitFor(() => {
        const p = getPicker(); if (!p) return null;
        const cv = PARSE.cover(txt(p));
        return cv && cv.sent === cv.need && p.querySelector('input[type=checkbox]:checked') ? p : null;
      }, 8000);
      if (!covered) { const p = getPicker(); if (p) cancel(p); return log('picker selection does not cover the load - dispatch by hand'); }
      await human(900, 1600);
      const picker = getPicker();
      if (!picker) return log('picker closed unexpectedly - check the contract');
      for (const cb of picker.querySelectorAll('input[type=checkbox]:checked')) {
        const row = cb.closest('li, div[class*=flex]') || cb.parentElement;
        const cond = PARSE.condition(txt(row.parentElement || row));
        if (cond !== null && cond < S.minCondition) { cancel(picker); return log('a ticked truck is below ' + S.minCondition + '% condition - dispatch by hand'); }
      }
      const go = [...picker.querySelectorAll('button')].find(b => txt(b) === 'Dispatch'); if (!go) return log('Dispatch button not found');
      go.click();
      const ok = await waitFor(() => [...(panel() || document).querySelectorAll('li')].find(l => txt(l).includes(best.route) && /Under way/i.test(l.innerText)), 8000);
      log(ok ? 'dispatched: ' + best.route + ' (predicted delivery ' + best.delivery.toFixed(0) + ' min)' : 'dispatch not confirmed - check the contract');
    } finally { busy = false; render(); }
  }
  function cancel(picker) { const b = [...picker.querySelectorAll('button')].find(b => txt(b) === 'Cancel'); if (b) b.click(); }

  // ================================================================== auto mode (OFF by default, slow, capped)
  let autoTimer = null;
  function scheduleAuto() {
    clearTimeout(autoTimer); if (!auto) return;
    autoTimer = setTimeout(async () => { if (auto && !busy && onContracts()) await runBest(); scheduleAuto(); }, S.autoEverySec * 1000 * jitter(0.7, 1.3));
  }
  function toggleAuto() { auto = !auto; log('auto mode ' + (auto ? 'ON (every ~' + S.autoEverySec + ' s, max ' + S.maxPerHour + '/h)' : 'OFF')); scheduleAuto(); render(); }

  // ================================================================== UI
  const box = document.createElement('div');
  box.id = 'pla-advisor';
  box.style.cssText = 'position:fixed;left:56px;top:52px;z-index:99999;width:340px;font:12px/1.35 ui-monospace,Consolas,monospace;background:#fff;color:#111;border:2px solid #111;box-shadow:3px 3px 0 #111;padding:6px 8px;';
  document.body.appendChild(box);
  let mini = load('mini', false);
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const btn = (a, t) => '<a href="#" data-a="' + a + '" style="color:#111;border:1px solid #111;padding:1px 5px;margin-right:3px;text-decoration:none;display:inline-block;margin-bottom:2px">' + t + '</a>';
  const cfgHtml = () => '<div style="border-top:1px solid #111;margin-top:4px;padding-top:4px">' + ['minPerMin', 'minProfit', 'minSpare', 'maxTrucks', 'minCondition', 'minGapSec', 'autoEverySec', 'maxPerHour', 'maxPerDay'].map(k => '<label style="display:inline-block;width:48%">' + k + '<br><input data-k="' + k + '" value="' + S[k] + '" style="width:80px"></label>').join('') + '</div>';
  function render() {
    const a = acceptsLog(), hour = a.filter(t => Date.now() - t < 36e5).length;
    let h = '<div style="display:flex;justify-content:space-between;font-weight:700"><span>Dispatch Advisor v' + VERSION + '</span><span><a href="#" data-a="mini" style="color:#111">' + (mini ? '+' : '–') + '</a></span></div>';
    if (!mini) {
      h += '<div style="margin:4px 0">free trucks: ' + (freeVehicles() ?? '?') + ' · accepts ' + hour + '/' + S.maxPerHour + ' h, ' + a.length + '/' + S.maxPerDay + ' d' + (busy ? ' · <b>working…</b>' : '') + '</div>';
      h += '<div style="margin-bottom:4px">' + btn('scan', 'Rescan') + btn('deep', 'Deep scan') + btn('best', 'Accept best') + btn('auto', 'Auto: ' + (auto ? 'ON' : 'off')) + btn('check', 'Self-check') + btn('cfg', 'Settings') + '</div>';
      h += ranked.slice(0, 6).map((o, i) => {
        const reason = passes(o), ok = !reason;
        return '<div style="border-top:1px solid #ccc;padding:2px 0;' + (ok ? '' : 'color:#777') + '">' + (i + 1) + '. <b>' + o.score.toFixed(1) + '/min</b> ' + (o.deep ? 'EUR ' + o.profit.toFixed(0) + ' · ' + o.spare.toFixed(0) + ' min spare' : '~EUR ' + o.estProfit.toFixed(0) + ' (est.)') + (o.express ? ' · EXPRESS' : '') + '<br>' + o.units + 'p · ' + o.km + ' km · ' + esc(o.route).slice(0, 48) + (ok ? '' : ' <i>[' + reason + ']</i>') + '</div>';
      }).join('') || '<div style="color:#777">no offers read yet (open the Contracts tab)</div>';
      h += '<div style="border-top:2px solid #111;margin-top:4px;padding-top:2px;color:#444">' + logLines.map(esc).join('<br>') + '</div>';
      if (window.__plaCfg) h += cfgHtml();
    }
    box.innerHTML = h;
  }
  box.addEventListener('click', e => {
    const a = e.target.closest('a[data-a]'); if (!a) return; e.preventDefault();
    const k = a.dataset.a;
    if (k === 'mini') { mini = !mini; save('mini', mini); render(); }
    else if (k === 'scan') scan();
    else if (k === 'deep') deepScan();
    else if (k === 'best') runBest();
    else if (k === 'auto') toggleAuto();
    else if (k === 'check') selfCheck();
    else if (k === 'cfg') { window.__plaCfg = !window.__plaCfg; render(); }
  });
  box.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; const v = parseFloat(e.target.value); if (!isNaN(v)) { S[k] = v; save('settings', S); log('saved ' + k + ' = ' + v); } });

  // passive refresh: re-read the list rows (no clicking) every 15 s while the Contracts tab is open
  setInterval(() => { if (!busy && onContracts()) scan(); else render(); }, 15000);
  window.__plaAdvisor = { version: VERSION, scan, deepScan, runBest, selfCheck, settings: S, passes, PARSE, get ranked() { return ranked; } };
  setTimeout(() => { if (onContracts()) scan(); else render(); }, 1500);
})();
