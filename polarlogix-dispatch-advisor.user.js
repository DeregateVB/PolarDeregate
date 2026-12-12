// ==UserScript==
// @name         Polarlogix Dispatch Advisor
// @namespace    calradia.polarlogix
// @version      0.4.0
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
  const VERSION = '0.4.0'; // keep equal to @version above (test/parse.test.js checks this)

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
      o.expiresMin = PARSE.expires(t);
      o.key = [o.units, o.pay, o.route, o.km].join('|');
      return o;
    },
    // expanded "Calculation" block (after opening the Pay and Deadline toggles)
    calc(t) {
      const km = t.match(/Costs\s*·\s*([\d.]+)\s*km\s*(-?€\s*[\d,.]+)/i), pr = t.match(/Profit\s*(-?€\s*[\d,.]+)/i);
      const sp = t.match(/TIME\s*((?:\d+\s*(?:h|min|s)\s*)+)to spare/i), de = t.match(/Delivery\s*((?:\d+\s*(?:h|min|s)\s*)+)/i);
      if (!(km && pr && sp && de)) return null;
      return { totalKm: +km[1], cost: -money(km[2]), profit: money(pr[1]), spare: dur(sp[1]), delivery: dur(de[1]) };
    },
    // "Expires in 56 seconds" / "Expires in 12 minutes" -> minutes
    expires(t) { const m = t.match(/Expires in\s+(\d+)\s*(second|minute|hour)/i); return m ? +m[1] * ({ second: 1 / 60, minute: 1, hour: 60 })[m[2].toLowerCase()] : null; },
    // is this contract list item (waiting / picker / under way) the job made from offer o? Routes repeat, so pay and pallets must match too.
    sameJob(t, o) { const u = t.match(/(\d+)\s+pallets\b/); return t.includes(o.route) && !!u && +u[1] === o.units && money(t) === o.pay; },
    // vehicle picker summary: "1 vehicle · 12 pallets of 12 pallets · first pickup in 4 min 52 s"
    cover(t) { const m = t.match(/(\d+)\s+pallets of (\d+)\s+pallets/i); return m ? { sent: +m[1], need: +m[2] } : null; },
    condition(t) { const m = t.match(/Condition\s+(\d+)%/); return m ? +m[1] : null; },
  };

  // decisions without the page (unit-tested)
  const LOGIC = {
    floors(S, free, trucks) {
      return free !== null && free - trucks >= S.reserveTrucks ? { minProfit: S.idleMinProfit, minPerMin: S.idleMinPerMin } : { minProfit: S.minProfit, minPerMin: S.minPerMin };
    },
    // a Calculation read is still good only if it is young and nothing was accepted since
    isFresh(e, now, lastAccept) { return !!e && e.at > lastAccept && now - e.at < 20000; },
    // is there a reason to decide again? a truck came free or a new offer appeared, and a truck is free
    triggers(prevFree, free, newOffers) { return free > 0 && (free > prevFree || newOffers > 0); },
  };

  if (typeof document === 'undefined') { // Node (tests)
    module.exports = { PARSE, LOGIC, dur, money, txt };
    return;
  }
  if (window.__plaAdvisor) return;

  // ================================================================== settings
  const DEFAULTS = {
    minPerMin: 8,        // normal floor: profit per truck-minute (EUR)
    minProfit: 150,      // normal floor: profit per contract (EUR)
    reserveTrucks: 2,    // the last free trucks are kept for offers above the normal floors
    idleMinPerMin: 4,    // lower floors while more than reserveTrucks would stay free
    idleMinProfit: 80,
    minSpare: 8,         // minimum minutes of slack before the deadline
    maxTrucks: 2,        // never take jobs that need more trucks than this
    cargo: 'General cargo',
    minCondition: 30,    // refuse to dispatch a truck below this condition (%)
    minGapSec: 20,       // minimum seconds between two accepts
    checkEverySec: 20,   // how often the visible list is looked at (no server requests)
    maxReads: 5,         // most offers opened per decision (each costs two server requests)
    maxPerHour: 10,      // hard cap on accepts per hour
    maxPerDay: 60,       // hard cap on accepts per day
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
    logLines.unshift(new Date().toLocaleTimeString() + '  ' + msg); logLines.length = Math.min(logLines.length, 12);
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
  const rowOfOffer = li => PARSE.offer(txt(li.querySelector('button')));
  // by key, not by route: the same route can be listed twice, and the list changes all the time
  const findOffer = o => offerItems().find(li => { const r = rowOfOffer(li); return !!r && r.key === o.key; });
  // What was read from an offer's Calculation is remembered for as long as the offer is listed.
  const book = new Map(); // key -> { c: calc or null (would be late), at, freed }
  let freed = 0, lastAccept = 0;
  const isOpen = li => !!li && /CALCULATION/i.test(li.innerText);
  async function closeOffer(o) { const li = findOffer(o); if (isOpen(li)) { li.querySelector('button').click(); await human(250, 500); } }
  // Opens an offer (two server requests), reads the Calculation and leaves it open.
  async function deepRead(o) {
    await closeOffer(o);
    let li = findOffer(o); if (!li) return false;
    li.querySelector('button').click(); await human(700, 1200);
    for (const [need, label] of [[/Profit/i, /^▸?\s*Pay\b/], [/to spare/i, /^▸?\s*Deadline\b/]]) {
      li = findOffer(o); if (!li) return false;
      if (!need.test(li.innerText)) { const b = buttonIn(li, label); if (b) { b.click(); await human(500, 900); } }
    }
    li = findOffer(o); if (!li) return false;
    book.set(o.key, { c: PARSE.calc(txt(li)), at: Date.now(), freed });
    return true;
  }

  function passes(o) {
    if (o.cargo.toLowerCase() !== S.cargo.toLowerCase()) return 'cargo';
    if (o.trucks > S.maxTrucks) return 'too many trucks';
    if (o.expiresMin !== null && o.expiresMin <= 1) return 'expiring';
    if (o.late) return 'would be late';
    const f = LOGIC.floors(S, freeVehicles(), o.trucks);
    if ((o.deep ? o.profit : o.estProfit) < f.minProfit) return 'profit';
    if (o.score < f.minPerMin) return 'EUR/min';
    if (o.deep && o.spare < S.minSpare) return 'too little spare time';
    return null;
  }
  // unread offers are worth opening unless hopeless; rejected ones only again after a truck came free
  function worthLooking(o) {
    if (['cargo', 'too many trucks', 'expiring'].includes(passes(o))) return false;
    const e = book.get(o.key);
    if (!e) return o.estProfit >= S.idleMinProfit / 2;
    return !passes(o) || freed > e.freed;
  }

  function scan() {
    const items = offerItems(), parsed = items.map(li => { const o = rowOfOffer(li); if (o && o.expiresMin === null) o.expiresMin = PARSE.expires(txt(li)); return o; }).filter(Boolean);
    stats = { rows: items.length, parsed: parsed.length };
    if (parsed.length) for (const k of book.keys()) if (!parsed.some(o => o.key === k)) book.delete(k);
    for (const o of parsed) {
      const e = book.get(o.key); if (!e) continue;
      if (e.c) { Object.assign(o, e.c); o.score = o.profit / (o.delivery * o.trucks); o.deep = true; } else o.late = true;
    }
    ranked = parsed.sort((a, b) => b.score - a.score);
    render();
    return ranked;
  }
  // manual button: open only offers not read yet
  async function deepScan() {
    scan();
    for (const o of ranked.filter(o => !book.has(o.key) && worthLooking(o)).slice(0, S.maxReads)) { if (await deepRead(o)) await closeOffer(o); await human(400, 900); }
    return scan();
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
  const jobItems = () => [...(panel() || document).querySelectorAll('li')];
  const waitingJobs = () => jobItems().filter(l => /Waiting for a vehicle/i.test(l.innerText));
  const jobItem = (o, re) => jobItems().find(l => re.test(l.innerText) && PARSE.sameJob(txt(l), o));
  const buttonIn = (el, re) => el && [...el.querySelectorAll('button')].find(b => re.test(txt(b)));
  const boxes = p => p ? [...p.querySelectorAll('input[type=checkbox]')] : [];
  const rowOf = cb => { let e = cb; while (!/Condition\s+\d+%/.test(txt(e)) && e.parentElement && e.parentElement.querySelectorAll('input[type=checkbox]').length === 1) e = e.parentElement; return e; };
  const worn = cb => { const c = PARSE.condition(txt(rowOf(cb))); return c !== null && c < S.minCondition; };
  function cancel(picker) { const b = buttonIn(picker, /^Cancel$/); if (b) b.click(); }
  // only one picker may be open, otherwise its ticks go stale
  const closePickers = () => jobItems().filter(l => /Which vehicles\?/i.test(l.innerText)).forEach(cancel);
  function alarm(msg) { auto = false; stopFill = true; box.style.borderColor = '#c00'; log('!! ' + msg); }

  // returns true, or the reason it did not work
  async function dispatchOnce(job) {
    closePickers(); await human(500, 900);
    const item = await waitFor(() => jobItem(job, /Waiting for a vehicle/i), 12000);
    if (!item) return jobItem(job, /Under way/i) ? true : 'job not found under Your contracts';
    const send = buttonIn(item, /Send vehicles/i); if (!send) return 'no Send vehicles button';
    send.click();
    const getPicker = () => jobItem(job, /Which vehicles\?/i);
    if (!await waitFor(getPicker, 12000)) return 'picker did not open';
    // the picker ticks the nearest trucks after a delay: wait for "N pallets of N pallets" plus a tick
    const covered = () => { const p = getPicker(), cv = p && PARSE.cover(txt(p)); return cv && cv.sent === cv.need && boxes(p).some(c => c.checked) ? p : null; };
    if (!await waitFor(covered, 12000)) return 'ticked trucks do not cover the load';
    await human(900, 1600);
    // swap worn trucks for healthy ones
    for (let n = 0; n < 6; n++) { const cb = boxes(getPicker()).find(c => c.checked && worn(c)); if (!cb) break; cb.click(); await human(500, 900); }
    for (let n = 0; n < 6 && !covered(); n++) { const cb = boxes(getPicker()).find(c => !c.checked && !c.disabled && !worn(c)); if (!cb) break; cb.click(); await human(600, 1000); }
    const p = covered();
    if (!p || boxes(p).some(c => c.checked && worn(c))) return 'no healthy trucks cover the load';
    const summary = (txt(p).match(/first pickup in ([\dhmins ]+)/i) || [])[1];
    const go = buttonIn(p, /^Dispatch$/); if (!go || go.disabled) return 'Dispatch button not usable';
    go.click();
    if (!await waitFor(() => jobItem(job, /Under way/i), 12000)) return 'dispatch not confirmed';
    if (summary) log('first pickup in ' + summary.trim());
    return true;
  }
  async function dispatch(job) {
    for (let i = 1; i <= 3; i++) {
      const res = await dispatchOnce(job);
      if (res === true) return true;
      log('dispatch try ' + i + ': ' + res);
      closePickers(); await human(1500, 2500);
    }
    alarm('ACCEPTED BUT NOT DISPATCHED: ' + job.route + ' - send a truck by hand NOW');
    return false;
  }

  // Lazy search: open only the current front-runner, until the front-runner has fresh numbers.
  async function pickBest() {
    for (let reads = 0; ; reads++) {
      scan();
      if (stats.parsed < stats.rows) { alarm((stats.rows - stats.parsed) + ' offer row(s) could not be read - game layout may have changed'); return null; }
      const top = ranked.find(worthLooking);
      if (!top) return null;
      if (LOGIC.isFresh(book.get(top.key), Date.now(), lastAccept) && !passes(top) && isOpen(findOffer(top))) return top;
      if (reads >= S.maxReads) return null;
      await deepRead(top);
      scan();
      const now = ranked.find(worthLooking);
      if (!now || now.key !== top.key || passes(now)) await closeOffer(top);
      await human(400, 900);
    }
  }

  // returns 'dispatched', 'none' (nothing to take), 'retry' (offer slipped away), 'dry' or 'stopped'
  async function runBest(opts = {}) {
    const stop = (msg, res = 'stopped') => { log(msg); return res; };
    if (busy) return stop('busy, ignored');
    if (!onContracts()) return stop('open the Contracts tab first');
    box.style.borderColor = '#111';
    if (!opts.dryRun && waitingJobs().length) { alarm('a contract is still waiting for a vehicle - send a truck first'); return 'stopped'; }
    const lim = opts.dryRun ? null : limitsOk(); if (lim) return stop('not now: ' + lim);
    busy = true; render();
    try {
      const best = await pickBest(); if (!best) return stop('nothing worth taking right now', 'none');
      const free = freeVehicles();
      if (free !== null && free < best.trucks) { await closeOffer(best); return stop('best offer needs ' + best.trucks + ' truck(s), only ' + free + ' free', 'none'); }
      log('best: ' + best.units + 'p ' + best.km + 'km ' + best.route + ' = EUR ' + best.profit.toFixed(0) + ' profit, ' + best.score.toFixed(1) + ' EUR/min, ' + best.spare.toFixed(0) + ' min spare');
      if (opts.dryRun) { await closeOffer(best); return stop('dry run: stopping before Accept', 'dry'); }
      await human(900, 1800);
      const acc = buttonIn(findOffer(best), /^Accept$/);
      if (!acc || acc.disabled) return stop('offer no longer acceptable', 'retry');
      acc.click(); lastAccept = Date.now();
      const all = acceptsLog(); all.push(lastAccept); save('accepts', all);
      if (!await waitFor(() => jobItem(best, /Waiting for a vehicle|Under way/i), 12000)) { alarm('Accept clicked but the job did not show up - check Your contracts'); return 'stopped'; }
      if (!await dispatch(best)) return 'stopped';
      prevFree = freeVehicles() ?? 0;
      return stop('dispatched: ' + best.route + ' (predicted delivery ' + best.delivery.toFixed(0) + ' min)', 'dispatched');
    } catch (e) {
      alarm('error: ' + e.message + (waitingJobs().length ? ' - a job is WAITING, send a truck' : ''));
      return 'stopped';
    } finally { busy = false; render(); }
  }

  // one accept after the other, at human pace, until no truck is free or nothing is worth taking
  let filling = false, stopFill = false;
  async function fill() {
    if (filling || busy) return;
    filling = true; stopFill = false; render();
    try {
      for (let retries = 0; !stopFill && retries < 3;) {
        if (!onContracts() || !(freeVehicles() > 0)) break;
        const wait = S.minGapSec * 1000 - (Date.now() - Math.max(0, ...acceptsLog()));
        if (wait > 0) await sleep(wait + jitter(500, 4000));
        if (stopFill) break;
        const res = await runBest();
        if (res === 'retry') retries++; else if (res !== 'dispatched') break;
        await human(2000, 5000);
      }
    } finally { filling = false; render(); }
  }

  // ================================================================== watching + auto mode (OFF by default, capped)
  // Looking at the list only reads the page. Offers are opened only when a truck came free or a new offer appeared.
  let prevFree = 0, seen = new Set();
  function watch() {
    if (!onContracts()) return render();
    if (busy) return;
    scan();
    const free = freeVehicles() ?? 0, fresh = ranked.filter(o => !seen.has(o.key)).length;
    if (free > prevFree) freed++;
    const go = LOGIC.triggers(prevFree, free, fresh);
    prevFree = free; seen = new Set(ranked.map(o => o.key));
    if (auto && go && !filling) fill();
  }
  function toggleAuto() { auto = !auto; if (!auto) stopFill = true; log('auto ' + (auto ? 'ON: fills idle trucks when one comes free or a new offer appears' : 'OFF')); render(); if (auto) fill(); }

  // ================================================================== UI
  const box = document.createElement('div');
  box.id = 'pla-advisor';
  box.style.cssText = 'position:fixed;left:56px;top:52px;z-index:99999;width:340px;font:12px/1.35 ui-monospace,Consolas,monospace;background:#fff;color:#111;border:2px solid #111;box-shadow:3px 3px 0 #111;padding:6px 8px;';
  document.body.appendChild(box);
  let mini = load('mini', false);
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const btn = (a, t) => '<a href="#" data-a="' + a + '" style="color:#111;border:1px solid #111;padding:1px 5px;margin-right:3px;text-decoration:none;display:inline-block;margin-bottom:2px">' + t + '</a>';
  const cfgHtml = () => '<div style="border-top:1px solid #111;margin-top:4px;padding-top:4px">' + ['minPerMin', 'minProfit', 'reserveTrucks', 'idleMinPerMin', 'idleMinProfit', 'minSpare', 'maxTrucks', 'minCondition', 'minGapSec', 'checkEverySec', 'maxReads', 'maxPerHour', 'maxPerDay'].map(k => '<label style="display:inline-block;width:48%">' + k + '<br><input data-k="' + k + '" value="' + S[k] + '" style="width:80px"></label>').join('') + '</div>';
  function render() {
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // don't wipe a setting being typed
    const a = acceptsLog(), hour = a.filter(t => Date.now() - t < 36e5).length;
    let h = '<div style="display:flex;justify-content:space-between;font-weight:700"><span>Dispatch Advisor v' + VERSION + '</span><span><a href="#" data-a="mini" style="color:#111">' + (mini ? '+' : '–') + '</a></span></div>';
    if (!mini) {
      h += '<div style="margin:4px 0">free trucks: ' + (freeVehicles() ?? '?') + ' · accepts ' + hour + '/' + S.maxPerHour + ' h, ' + a.length + '/' + S.maxPerDay + ' d' + (busy || filling ? ' · <b>working…</b>' : '') + '</div>';
      h += '<div style="margin-bottom:4px">' + btn('scan', 'Rescan') + btn('deep', 'Deep scan') + btn('best', 'Accept best') + btn('fill', filling ? 'Stop' : 'Fill idle trucks') + btn('auto', 'Auto: ' + (auto ? 'ON' : 'off')) + btn('check', 'Self-check') + btn('cfg', 'Settings') + '</div>';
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
    if (busy && ['scan', 'deep', 'best', 'check'].includes(k)) return; // never two click sequences at once
    if (k === 'mini') { mini = !mini; save('mini', mini); render(); }
    else if (k === 'scan') scan();
    else if (k === 'deep') deepScan();
    else if (k === 'best') runBest();
    else if (k === 'fill') { if (filling) { stopFill = true; log('stopping after this job'); } else fill(); }
    else if (k === 'auto') toggleAuto();
    else if (k === 'check') selfCheck();
    else if (k === 'cfg') { window.__plaCfg = !window.__plaCfg; render(); }
  });
  box.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; const v = parseFloat(e.target.value); if (!isNaN(v)) { S[k] = v; save('settings', S); log('saved ' + k + ' = ' + v); } });

  setInterval(watch, Math.max(10, S.checkEverySec) * 1000); // reads the page only
  window.__plaAdvisor = { version: VERSION, scan, deepScan, runBest, fill, stop: () => { stopFill = true; }, selfCheck, settings: S, passes, PARSE, get ranked() { return ranked; }, get filling() { return filling; } };
  setTimeout(() => { if (onContracts()) scan(); else render(); }, 1500);
})();
