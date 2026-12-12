// ==UserScript==
// @name         Polarlogix Dispatch Advisor
// @namespace    calradia.polarlogix
// @version      0.5.1
// @description  Keeps idle trucks busy: one Start/Stop button, random 2-4.5 s between clicks that load the server.
// @match        https://polarlogix.de/play*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
// Auto-update (only works while the repo is public; uncomment and fix the path):
// @updateURL    https://raw.githubusercontent.com/DeregateVB/PolarDeregate/main/polarlogix-dispatch-advisor.user.js
// @downloadURL  https://raw.githubusercontent.com/DeregateVB/PolarDeregate/main/polarlogix-dispatch-advisor.user.js

(function () {
  'use strict';
  const VERSION = '0.5.1'; // keep equal to @version above (test/parse.test.js checks this)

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

  if (typeof document === 'undefined') { // Node (tests)
    module.exports = { PARSE, dur, money, txt };
    return;
  }

  if (window.__plaAdvisor) return;
  const S = { minSpare: 8, maxTrucks: 2, cargo: 'General cargo', minCondition: 30, clickMinSec: 2, clickMaxSec: 4.5, lookEverySec: 20, maxReads: 5, maxPerHour: 40, maxPerDay: 500 };
  const LS = 'plaAdvisor.';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} };

  // timers in a worker are not slowed down when the tab is in the background
  const clock = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'])));
  const timers = new Map(); let timerId = 0;
  clock.onmessage = e => { const r = timers.get(e.data); timers.delete(e.data); if (r) r(); };
  const sleep = ms => new Promise(r => { timers.set(++timerId, r); clock.postMessage([timerId, ms]); });
  const jitter = (a, b) => a + Math.random() * (b - a);
  async function waitFor(fn, timeout = 20000) {
    const t0 = Date.now();
    for (;;) { const v = fn(); if (v || Date.now() - t0 >= timeout) return v || null; await sleep(300); }
  }
  // Clicks that make the game ask its server (open offer, Accept, Send vehicles, tick, Dispatch) come a random
  // 2-4.5 s after the previous such click. Clicks that only change the screen (server = false) are not held back.
  // The element is looked up after the pause.
  let nextClick = 0;
  async function click(find, server = true) {
    const wait = nextClick - Date.now(); if (server && wait > 0) await sleep(wait);
    const el = find(); if (!el || el.disabled) return false;
    el.click();
    if (server) nextClick = Date.now() + jitter(S.clickMinSec, S.clickMaxSec) * 1000; else await sleep(300);
    return true;
  }

  // ---------------------------------------------------------------- reading the page
  const panel = () => [...document.querySelectorAll('[role=tabpanel]')].find(e => e.offsetParent !== null);
  const onContracts = () => { const p = panel(); return !!p && /CONTRACT OFFERS/i.test(p.innerText); };
  const freeVehicles = () => { const m = document.body.innerText.match(/(\d+)\s+vehicles?\s+free for a job/i); return m ? +m[1] : 0; };
  const offerItems = () => {
    const p = panel(); if (!p) return [];
    return [...p.querySelectorAll('li')].filter(li => li.querySelector('button') && /deliver within/i.test(li.innerText) && !/Waiting for a vehicle|Under way/i.test(li.innerText));
  };
  const rowOfOffer = li => PARSE.offer(txt(li.querySelector('button')));
  const findOffer = o => offerItems().find(li => { const r = rowOfOffer(li); return !!r && r.key === o.key; });
  const jobItems = () => [...(panel() || document).querySelectorAll('li')];
  const waitingJobs = () => jobItems().filter(l => /Waiting for a vehicle/i.test(l.innerText));
  const pickers = () => jobItems().filter(l => /Which vehicles\?/i.test(l.innerText));
  const jobItem = (o, re) => jobItems().find(l => re.test(l.innerText) && PARSE.sameJob(txt(l), o));
  const buttonIn = (el, re) => el && [...el.querySelectorAll('button')].find(b => re.test(txt(b)));
  const boxes = p => p ? [...p.querySelectorAll('input[type=checkbox]')] : [];
  const rowOf = cb => { let e = cb; while (!/Condition\s+\d+%/.test(txt(e)) && e.parentElement && e.parentElement.querySelectorAll('input[type=checkbox]').length === 1) e = e.parentElement; return e; };
  const worn = cb => { const c = PARSE.condition(txt(rowOf(cb))); return c !== null && c < S.minCondition; };

  // ---------------------------------------------------------------- choosing
  const book = new Map();
  let freed = 0, prevFree = 0, lastAccept = 0, stats = { rows: 0, parsed: 0 };
  const isOpen = li => !!li && /CALCULATION/i.test(li.innerText);
  async function closeOffer(o) { if (isOpen(findOffer(o))) await click(() => { const li = findOffer(o); return isOpen(li) && li.querySelector('button'); }, false); }
  async function deepRead(o) {
    await closeOffer(o);
    if (!await click(() => { const li = findOffer(o); return li && li.querySelector('button'); })) return false;
    if (!await waitFor(() => isOpen(findOffer(o)))) return false;
    await sleep(1000);
    for (const [need, label] of [[/Profit/i, /^▸?\s*Pay\b/], [/to spare/i, /^▸?\s*Deadline\b/]]) {
      const li = findOffer(o); if (!li) return false;
      if (!need.test(li.innerText)) { await click(() => buttonIn(findOffer(o), label), false); await sleep(800); }
    }
    const c = await waitFor(() => { const li = findOffer(o); return li && PARSE.calc(txt(li)); }, 6000);
    if (!findOffer(o)) return false;
    book.set(o.key, { c, at: Date.now(), freed });
    return true;
  }
  // any job that makes money and arrives on time is good enough: a parked truck earns nothing
  const good = o => !!o.deep && o.profit > 0 && o.spare >= S.minSpare;
  function worthOpening(o, free) {
    if (o.cargo.toLowerCase() !== S.cargo.toLowerCase() || o.trucks > S.maxTrucks || o.trucks > free) return false;
    if (o.expiresMin !== null && o.expiresMin <= 1) return false;
    const e = book.get(o.key);
    if (!e) return o.estProfit > -60;
    return good(o) || freed > e.freed;
  }
  function scan() {
    const items = offerItems(), parsed = items.map(li => { const o = rowOfOffer(li); if (o && o.expiresMin === null) o.expiresMin = PARSE.expires(txt(li)); return o; }).filter(Boolean);
    stats = { rows: items.length, parsed: parsed.length };
    if (parsed.length) for (const k of book.keys()) if (!parsed.some(o => o.key === k)) book.delete(k);
    for (const o of parsed) {
      const e = book.get(o.key);
      if (e && e.c) { Object.assign(o, e.c); o.score = o.profit / (o.delivery * o.trucks); o.deep = true; }
    }
    return parsed.sort((a, b) => b.score - a.score);
  }
  // open only the front-runner until the front-runner has fresh numbers
  async function pickBest(free) {
    for (let reads = 0; ; reads++) {
      const top = scan().find(o => worthOpening(o, free));
      if (!top) return null;
      const e = book.get(top.key);
      if (good(top) && e.at > lastAccept && Date.now() - e.at < 30000 && isOpen(findOffer(top))) return top;
      if (reads >= S.maxReads) return null;
      await deepRead(top);
      const first = scan().find(o => worthOpening(o, free));
      if (!first || first.key !== top.key || !good(first)) await closeOffer(top);
    }
  }

  // ---------------------------------------------------------------- accept + send
  // returns true, or the reason it did not work
  async function dispatchOnce(job) {
    for (const p of pickers()) await click(() => buttonIn(p, /^Cancel$/), false);
    const item = () => jobItem(job, /Waiting for a vehicle/i);
    if (!await waitFor(item)) return jobItem(job, /Under way/i) ? true : 'job not found under Your contracts';
    const getPicker = () => jobItem(job, /Which vehicles\?/i);
    if (!await click(() => buttonIn(item(), /Send vehicles/i))) return 'no Send vehicles button';
    if (!await waitFor(getPicker)) return 'picker did not open';
    const covered = () => { const p = getPicker(), cv = p && PARSE.cover(txt(p)); return cv && cv.sent === cv.need && boxes(p).some(c => c.checked) ? p : null; };
    if (!await waitFor(covered)) return 'ticked trucks do not cover the load';
    for (let n = 0; n < 6 && boxes(getPicker()).some(c => c.checked && worn(c)); n++) await click(() => boxes(getPicker()).find(c => c.checked && worn(c)));
    for (let n = 0; n < 6 && !covered(); n++) if (!await click(() => boxes(getPicker()).find(c => !c.checked && !c.disabled && !worn(c)))) break;
    await sleep(800);
    const p = covered();
    if (!p || boxes(p).some(c => c.checked && worn(c))) return 'no healthy trucks cover the load';
    if (!await click(() => buttonIn(getPicker(), /^Dispatch$/))) return 'Dispatch button not usable';
    if (!await waitFor(() => jobItem(job, /Under way/i))) return 'dispatch not confirmed';
    return true;
  }
  async function dispatch(job) {
    for (let i = 1; i <= 3; i++) {
      const res = await dispatchOnce(job);
      if (res === true) return true;
      log('Send attempt ' + i + ' failed: ' + res);
    }
    alarm('ACCEPTED BUT NO TRUCK SENT: ' + job.route + ' - send one by hand NOW');
    return false;
  }

  // ---------------------------------------------------------------- running
  let running = load('running', false), busy = false, status = 'Stopped', nextLook = 0;
  const logLines = [];
  const acceptsLog = () => load('accepts', []).filter(t => Date.now() - t < 864e5);
  function log(msg) { logLines.unshift(new Date().toLocaleTimeString() + '  ' + msg); logLines.length = Math.min(logLines.length, 12); render(); }
  function say(msg) { status = msg; render(); }
  function setRunning(v) { running = v; save('running', v); nextLook = 0; if (v) box.style.borderColor = '#111'; say(v ? 'Running' : busy ? 'Stopping after this job' : 'Stopped'); }
  function alarm(msg) { setRunning(false); box.style.borderColor = '#c00'; log('!! ' + msg); }

  // one job if possible; true when a truck was sent out
  async function step() {
    if (!onContracts()) return say('Paused: open the Contracts list');
    if (waitingJobs().length || pickers().length) return say('Paused: a job is waiting for a truck');
    scan();
    if (stats.parsed < stats.rows) return alarm((stats.rows - stats.parsed) + ' offer(s) could not be read - the game may have changed');
    const free = freeVehicles();
    if (free > prevFree) freed++;
    prevFree = free;
    if (!free) return say('All trucks are busy');
    const a = acceptsLog();
    if (a.length >= S.maxPerDay || a.filter(t => Date.now() - t < 36e5).length >= S.maxPerHour) return say('Safety limit reached, waiting');
    say(free + ' truck(s) free, choosing a job');
    const best = await pickBest(free);
    if (!best) return say(free + ' truck(s) free, no job right now that pays and arrives on time');
    if (!await click(() => running && buttonIn(findOffer(best), /^Accept$/))) return;
    lastAccept = Date.now();
    a.push(lastAccept); save('accepts', a);
    if (!await waitFor(() => jobItem(best, /Waiting for a vehicle|Under way/i))) return alarm('Accept clicked but the job did not show up - check Your contracts');
    if (!await dispatch(best)) return;
    prevFree = freeVehicles();
    log('Sent: ' + best.route + ' (+EUR ' + best.profit.toFixed(0) + ')');
    return true;
  }
  async function loop() {
    for (;;) {
      if (running && !busy && Date.now() >= nextLook) {
        busy = true;
        let sent = false;
        try { sent = await step(); } catch (e) { alarm('error: ' + e.message); }
        busy = false;
        nextLook = sent ? 0 : Date.now() + jitter(0.8, 1.2) * S.lookEverySec * 1000;
        if (!running) say('Stopped');
      }
      await sleep(1000);
    }
  }

  // ---------------------------------------------------------------- panel: one button, one status line, last jobs
  const box = document.createElement('div');
  box.id = 'pla-advisor';
  box.style.cssText = 'position:fixed;left:56px;top:52px;z-index:99999;width:270px;font:12px/1.35 ui-monospace,Consolas,monospace;background:#fff;color:#111;border:2px solid #111;box-shadow:3px 3px 0 #111;padding:6px 8px;';
  document.body.appendChild(box);
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let shown = '';
  function render() {
    let h = '<div style="font-weight:700">Dispatch Advisor v' + VERSION + '</div>';
    h += '<a href="#" style="display:block;text-align:center;border:2px solid #111;padding:4px;margin:6px 0;font-weight:700;text-decoration:none;color:' + (running ? '#111;background:#fff' : '#fff;background:#111') + '">' + (running ? 'Stop' : 'Start') + '</a>';
    h += '<div>' + esc(status) + '</div>';
    if (logLines.length) h += '<div style="border-top:1px solid #ccc;margin-top:4px;padding-top:2px;color:#444">' + logLines.slice(0, 4).map(esc).join('<br>') + '</div>';
    // only redraw on change, so a click on the button is never lost
    if (h !== shown) box.innerHTML = shown = h;
  }
  box.addEventListener('click', e => { if (!e.target.closest('a')) return; e.preventDefault(); setRunning(!running); });
  window.__plaAdvisor = {
    version: VERSION, PARSE,
    start: () => setRunning(true), stop: () => setRunning(false),
    state: () => ({ running, busy, status, free: freeVehicles(), waiting: waitingJobs().length, log: logLines.slice(0, 8) }),
    peek: async () => { if (busy) return null; busy = true; try { const b = await pickBest(freeVehicles()); if (b) await closeOffer(b); return b; } finally { busy = false; } },
  };
  render();
  loop();
})();
