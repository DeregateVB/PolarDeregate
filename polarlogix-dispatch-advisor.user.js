// ==UserScript==
// @name         Polarlogix Dispatch Advisor
// @namespace    calradia.polarlogix
// @version      0.83.2
// @description  Keeps idle trucks busy by day and runs recurring contracts on night routes. Separate Start/Stop buttons for one-off and recurring contracts.
// @match        https://polarlogix.de/*
// @grant        none
// @run-at       document-start
// ==/UserScript==
// Auto-update (only works while the repo is public; uncomment and fix the path):
// @updateURL    https://raw.githubusercontent.com/DeregateVB/PolarDeregate/main/polarlogix-dispatch-advisor.user.js
// @downloadURL  https://raw.githubusercontent.com/DeregateVB/PolarDeregate/main/polarlogix-dispatch-advisor.user.js

(function plaMain() {
  'use strict';
  const VERSION = '0.83.2'; // keep equal to @version above (test/parse.test.js checks this)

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
  // one-off jobs: which cargo each unit is, and which of our vehicles carry it
  // what a cargo unit means; a unit or cargo kind the game adds later falls back to a plain default (the real numbers come from the game's own vehicle answers)
  const CARGO = new Proxy({ pallets: { name: 'General cargo', size: 15, maxTrucks: 2 }, t: { name: 'Bulk', size: 10, maxTrucks: 4 }, teu: { name: 'Container', size: 2, maxTrucks: 2 } }, { get: (t, k) => t[k] || { name: '', size: 10, maxTrucks: 4 } });
  const VEHICLES = { 'Stoltra Cityliner': 'pallets', 'Stoltra Kiesel': 't', 'Norrig Zugpferd': 't' };   // the semis pull tipper trailers (user, Dec 14)
  const WEIGHT = { 'Norrig Zugpferd': 3 };                // a 27 t semi counts as three free 10 t tippers; the picker's own figures decide
  const unitOf = u => { const w = String(u || '').toLowerCase(); return w === 't' ? 't' : /^pallets?$/.test(w) ? 'pallets' : w === 'teu' ? 'teu' : w || 'pallets'; };   // the game writes "1 pallet"
  const kmOf = s => parseFloat(String(s).replace(/,/g, ''));
  const PARSE = {
    // collapsed offer row, whitespace-collapsed:
    // "13 pallets · General cargo €187.61 STANDARD Industrial site near Schwelm → Aleppo 6.7 km · deliver within 52 min €27.84/km Expires in 12 minutes"
    offer(t) {
      const m = t.match(/(\d+)\s+([A-Za-z]+)\s*·\s*(.+?)\s+€\s*([\d,]+(?:\.\d+)?)\s+(STANDARD|EXPRESS)\s+(.+?)\s+([\d,.]+)\s*km\s*·\s*deliver within\s+(.+?)\s+€[\d.,]+\/km/i);
      if (!m) return null;
      const o = { units: +m[1], unit: unitOf(m[2]), cargo: m[3], pay: parseFloat(m[4].replace(/,/g, '')), express: /express/i.test(m[5]), route: m[6], km: kmOf(m[7]), deadline: dur(m[8]) };
      const size = CARGO[o.unit].size;
      o.trucks = Math.ceil(o.units / size);
      // Quick estimate from the row alone: loading+unloading = 2*(5+pallets)*0.6 min (Depot 1), driving ~5 km/min,
      // ~25 km empty approach, running cost ~0.55 EUR/km incl. ~60 km of empty legs.
      const load = 2 * (5 + Math.min(o.units, size)) * 0.6, drive = (o.km + 25) / 5;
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
      const km = t.match(/Costs\s*·\s*([\d,.]+)\s*km\s*(-?€\s*[\d,.]+)/i), pr = t.match(/Profit\s*(-?€\s*[\d,.]+)/i);
      const sp = t.match(/TIME\s*((?:\d+\s*(?:h|min|s)\s*)+)to spare/i), de = t.match(/Delivery\s*((?:\d+\s*(?:h|min|s)\s*)+)/i);
      if (!(km && pr && sp && de)) return null;
      return { totalKm: kmOf(km[1]), cost: -money(km[2]), profit: money(pr[1]), spare: dur(sp[1]), delivery: dur(de[1]) };
    },
    // "Expires in 56 seconds" / "Expires in 12 minutes" -> minutes
    expires(t) { const m = t.match(/Expires in\s+(\d+)\s*(second|minute|hour)/i); return m ? +m[1] * ({ second: 1 / 60, minute: 1, hour: 60 })[m[2].toLowerCase()] : null; },
    // is this contract list item (waiting / picker / under way) the job made from offer o? Routes repeat, so pay and pallets must match too.
    sameJob(t, o) { const u = t.match(/(\d+)\s+(pallets?|t|TEU)\b/i); return t.includes(o.route) && !!u && +u[1] === o.units && unitOf(u[2]) === o.unit && money(t) === o.pay; },
    // vehicle picker summary: "1 vehicle · 12 pallets of 12 pallets · first pickup in 4 min 52 s"
    cover(t) { const m = t.match(/(\d+)\s+(?:pallets?|t|TEU) of (\d+)\s+(?:pallets?|t|TEU)\b/i); return m ? { sent: +m[1], need: +m[2] } : null; },
    condition(t) { const m = t.match(/Condition\s+(\d+)%/); return m ? +m[1] : null; },
    // the vehicle list of an opened depot, with line breaks: "Stoltra Cityliner #6 / Box truck ... / Condition 39% / Service due"
    fleet(t) {
      const L = String(t || '').split('\n').map(x => x.trim()).filter(Boolean), found = [];
      for (let i = 0; i < L.length; i++) {
        const m = L[i].match(/^(.+?) #(\d+)$/); if (!m || /^Trailer$|bus/i.test(m[1])) continue;
        for (let k = i + 1; k < Math.min(L.length, i + 4) && !/ #\d+$/.test(L[k]); k++) { const c = PARSE.condition(L[k]); if (c !== null) { found.push({ num: +m[2], model: m[1], condition: c }); break; } }
      }
      return found;
    },
    // a one-off job in "Your contracts" (with line breaks), so that a waiting one can be sent; recurring ones are not ours to send
    job(t) {
      const L = String(t || '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean), all = L.join(' ');
      const u = all.match(/(\d+)\s+(pallets?|t|TEU)\b/i), route = L.find(l => l.includes(' → ')), pay = money(all);
      return u && route && pay !== null && !/per 24 h/.test(all) ? { units: +u[1], unit: unitOf(u[2]), route, pay } : null;
    },
  };

  // ---------------- v0.55.0: interruption safety. An operation record says what was INTENDED; the game says what happened.
  // Nothing here clicks: the executors are handed in, and each calls hook(stage) before its click. A stage is saved in the browser AND confirmed by the backup first.
  const SAFE = { keepClosedMs: 30 * 864e5, settleMs: 2 * 60000 };
  class Hold extends Error {}
  const timeOk = (t, now) => Number.isFinite(t) && t > 0 && t <= now + 36e5 ? t : undefined;
  // saved only if it reads back the same
  function safeWrite(storage, key, v) { try { const text = JSON.stringify(v); storage.setItem(key, text); return storage.getItem(key) === text; } catch (e) { return false; } }
  // damaged is not the same as empty
  function safeRead(storage, key) { try { const raw = storage.getItem(key); return { ok: true, value: raw === null || raw === undefined ? null : JSON.parse(raw) }; } catch (e) { return { ok: false, value: null }; } }
  const OP_STAGES = { buy: ['intent', 'borrow-click', 'borrowed', 'buy-click', 'tractor', 'trailer-click'], route: ['intent', 'save-click'], trial: ['intent', 'save-click'], move: ['intent', 'delete-click', 'route-deleted', 'move-click'], sell: ['intent', 'uncouple-click', 'sell-click'], recipe: ['intent', 'recipe-click'], skill: ['intent', 'learn-click'] };
  const CLOSED = ['done', 'dropped', 'resolved'];
  const isShut = o => CLOSED.includes(o && o.state);
  // why a record cannot be trusted, or null
  function opProblem(o) {
    if (!o || typeof o !== 'object') return 'not a record';
    if (typeof o.id !== 'string' || !OP_STAGES[o.kind]) return 'unknown kind or no id';
    if (!OP_STAGES[o.kind].includes(o.stage)) return 'unknown stage ' + o.stage;
    if (!Number.isFinite(o.at) || !o.params || typeof o.params !== 'object') return 'no time or parameters';
    if (o.state !== 'open' && !isShut(o)) return 'unknown state ' + o.state;
    const p = o.params;
    if (o.kind === 'buy' && !p.upgrade && !p.trailerFor && !(p.tractor && p.tractor.model)) return 'no vehicle or upgrade named';
    if (o.kind === 'trial' && !(p.from && p.to && p.num)) return 'no trial route or truck named';
    if (o.kind === 'move' && !o.target) return 'no building named';
    if (o.kind === 'route' && !(p.route || p.expected)) return 'no route named';
    return null;
  }
  const asRecord = (id, o) => o && typeof o === 'object' && !Array.isArray(o) ? (typeof o.id === 'string' ? o : { ...o, id }) : { id, broken: o };
  // a sound record beats a damaged one, a closed one beats an open one (it never reopens), else the later one
  function mergeOps(a, b, now) {
    const out = {};
    for (const [key, raw] of Object.entries(b || {}).concat(Object.entries(a || {}))) {
      const o = asRecord(key, raw), x = out[key];
      const rank = r => (opProblem(r) ? 0 : 2) + (isShut(r) ? 1 : 0);
      if (!x || rank(o) > rank(x) || (rank(o) === rank(x) && (o.at || 0) >= (x.at || 0))) out[key] = o;
    }
    for (const [id, o] of Object.entries(out)) if (isShut(o) && now - o.at > SAFE.keepClosedMs) delete out[id];
    return out;
  }
  function opsBook({ read, write, sync, now, note = () => {} }) {
    const table = () => {
      const r = read();
      if (!r.ok || (r.value !== null && (typeof r.value !== 'object' || Array.isArray(r.value)))) throw new Hold('operation records are damaged or unreadable');
      return r.value || {};
    };
    const put = async op => {
      const t = table();
      op.at = Math.max(now(), ((t[op.id] || {}).at || 0) + 1);
      if (!write({ ...t, [op.id]: op })) throw new Hold('cannot save the operation record');
      if (!await sync()) throw new Hold('the backup did not confirm the operation record');
      return { ...op };
    };
    const all = () => Object.entries(table()).map(([k, o]) => asRecord(k, o)).sort((x, y) => (x.created || 0) - (y.created || 0));
    // a damaged record of unknown kind blocks every kind
    const open = kind => all().filter(o => !isShut(o) && (!kind || o.kind === kind || !OP_STAGES[o.kind])).map(o => ({ ...o, params: o.params || {}, problem: opProblem(o) }));
    const get = id => { const o = table()[id]; if (!o) throw new Hold('operation record ' + id + ' is gone'); return { ...o }; };
    const blocker = (kind, ...targets) => open(kind).find(o => o.problem || !targets.length || targets.some(t => t !== null && t !== undefined && (o.target === t || o.params.route === t))) || null;
    return {
      all, open, blocker,
      async begin(kind, target, params, cost = 0) {
        if (!await sync()) throw new Hold('the backup is not reachable: nothing is bought, moved or rewired without it');
        const held = kind === 'buy' || kind === 'move' || kind === 'trial' ? blocker(kind) : blocker(kind, target, params.route);
        if (held) throw new Hold('unresolved ' + kind + ' operation ' + held.id + ' (' + held.stage + ')');
        const t = now();
        return put({ id: kind + '-' + t + '-' + Math.random().toString(36).slice(2, 7), kind, target, params, cost, created: t, at: t, stage: 'intent', state: 'open', check: null });
      },
      stage: (id, stage, extra) => put({ ...get(id), ...extra, stage }),
      // a failed close or note leaves the record open, which is the safe side
      async close(id, state, why) { try { await put({ ...get(id), state, check: { t: now(), why } }); note('Safety: ' + id + ' ' + state + ', ' + why); } catch (e) { note('!! Safety: ' + id + ' stays open (' + e.message + ')'); } },
      async check(id, why) { try { const o = get(id); if (o.check && o.check.why === why) return; await put({ ...o, check: { t: now(), why } }); note('!! Safety: ' + o.kind + ' ' + o.target + ' unresolved at ' + o.stage + ', ' + why); } catch (e) { note('!! Safety: ' + id + ' stays open (' + e.message + ')'); } },
    };
  }
  // run(hook) does the clicks. hook('x-click') is awaited right before a click. An error with noClick means that click did not happen
  async function guarded(book, kind, target, params, cost, run) {
    const op = await book.begin(kind, target, params, cost);
    let clicks = 0, stage = 'intent', before = 'intent';
    const hook = async next => { await book.stage(op.id, next); before = stage; stage = next; if (/-click$/.test(next)) clicks++; };
    try { await run(hook, op); }
    catch (e) {
      if (e.noClick && /-click$/.test(stage)) { clicks--; try { await book.stage(op.id, before); stage = before; } catch (x) { clicks++; } }
      if (!clicks) await book.close(op.id, 'dropped', 'nothing was clicked: ' + e.message);
      else await book.check(op.id, 'stopped: ' + e.message);
      throw e;
    }
    await book.close(op.id, clicks ? 'done' : 'dropped', clicks ? 'confirmed by the game' : 'nothing was clicked');
    return op.id;
  }
  // borrow and purchase (one record): game.borrow(amount, hook), game.upgrade(hook), game.buy(hook) with stages buy-click, tractor, trailer-click
  const guardedBuy = (book, spec, game) => guarded(book, 'buy', spec.target, spec, spec.cost, async hook => {
    if (spec.borrow) { await game.borrow(spec.borrow, hook); await hook('borrowed'); }
    if (spec.upgrade) await game.upgrade(hook); else await game.buy(hook);
  });
  const chainOfStops = stops => (stops.length > 1 && stops[stops.length - 1] === stops[0] ? stops.slice(0, -1) : stops).join('|');
  // the trial route that was saved but never written down
  function findTrialRoute(routes, p) {
    const hit = (routes || []).filter(r => !(p.before || []).includes(r.number) && chainOfStops(r.stops) === [p.from, p.to].join('|'));
    return hit.length === 1 ? hit[0] : null;
  }
  // relocation: a missing route never proves a move; only the building's own position does
  const guardedMove = (book, spec, game) => guarded(book, 'move', spec.building, spec, spec.fee, async hook => {
    for (const r of spec.routes) await game.deleteRoute(r, hook);
    if (spec.routes.length) await hook('route-deleted');
    await game.move(hook);
  });
  // ---------------- v0.56.0: startup reconciliation, observe only. It reads; it never clicks, closes or changes a record.
  // evidence = the data the game page loaded by itself: { depots, routes, buildings } as { at, data }, plus reliable (backup read, records readable)
  // outcomes: completed | incomplete | ambiguous | missing | invalid. Each says what it rests on
  const low = v => String(v || '').toLowerCase().replace(/_/g, ' ').trim();
  const modelOf = id => low(id).replace(/^stoltra kiesel$/, 'kiesel');
  // A contract or editor name is "Business, Town" or "Type near Town"; a route stop's label is only the town (production: "mill 1").
  // 'yes' = the same label or the same business name; 'maybe' = the town agrees but nothing says which site; 'no' = something differs
  // the game's words for an unnamed site, seen live Dec 21; a type not listed here rejects nothing
  const SITE_WORDS = { warehouse: 'warehouse', industrial: 'industrial site', farm: 'farm', tank_farm: 'tank farm', retail: 'retailer' };
  function placeGrade(name, stop) {
    if (!stop || !stop.label) return 'no';
    if (low(name) === low(stop.label)) return 'yes';
    const named = String(name).match(/^(.*), ([^,]+)$/), near = !named && String(name).match(/^(.*) near (.+)$/i);
    if (!(named || near) || low((named || near)[2]) !== low(stop.label)) return 'no';
    if (!stop.site) return near && SITE_WORDS[stop.siteType] && SITE_WORDS[stop.siteType] !== low(near[1]) ? 'no' : 'maybe';
    return named && low(stop.site) === low(named[1]) ? 'yes' : 'no';
  }
  const bare = r => { const l = r.stops || []; return l.length > 1 && low(l[l.length - 1].label) === low(l[0].label) ? l.slice(0, -1) : l; };
  const chainGrade = (names, r) => {
    const l = bare(r), g = l.length === names.length ? names.map((n, i) => placeGrade(n, l[i])) : ['no'];
    return g.includes('no') ? 'no' : g.includes('maybe') ? 'maybe' : 'yes';
  };
  const depotLabel = d => (d.mode === 'freight' ? 'Depot ' : 'Bus depot ') + d.number;   // freight and bus depots share numbers
  function classify(op, ev) {
    const is = (outcome, why) => ({ outcome, why });
    const bad = opProblem(op);
    if (bad) return is('invalid', bad);
    if (!ev.reliable) return is('ambiguous', 'the backup was not read, so the record may be out of date');
    const p = op.params;
    if (op.stage === 'intent') return is('incomplete', 'no click was recorded (a record is written before each click)');
    if (op.kind === 'buy') {
      if (op.stage === 'borrowed') return is('incomplete', 'the loan was confirmed, the purchase was never clicked');
      if (op.stage === 'borrow-click') return is('ambiguous', 'the purchase was never clicked; whether the loan was taken needs the bank page, which is not opened');
    }
    const fresh = kind => ev[kind] && ev[kind].data && ev[kind].at > op.at ? ev[kind].data : null;
    const unseen = what => is('ambiguous', 'no ' + what + ' data newer than the record yet');
    if (op.kind === 'skill') return is('incomplete', 'a skill cannot be learned twice; the tree is read again before the next try');
    if (op.kind === 'recipe') { const data = fresh('buildings'), b = data && data.buildings.find(x => x.key === op.target); return !data ? unseen('building') : !b ? is('missing', op.target + ' is not in the game data') : b.recipe && b.recipe.outputs.some(x => x.good === p.to) ? is('completed', op.target + ' makes ' + p.to) : is('incomplete', op.target + ' does not make ' + p.to); }
    if (op.kind === 'sell') { const data = fresh('depots'); return !data ? unseen('depot') : data.depots.some(d => (d.vehicles || []).some(v => v.num === p.num)) ? is('incomplete', '#' + p.num + ' is still there') : is('completed', '#' + p.num + ' is sold'); }
    if (op.kind === 'buy' && p.trailerFor) { const data = fresh('depots'), v = data && data.depots.flatMap(d => d.vehicles || []).find(x => x.num === p.trailerFor); return !data ? unseen('depot') : v && v.trailer ? is('completed', '#' + v.num + ' pulls a trailer') : is('ambiguous', '#' + p.trailerFor + ' has no trailer yet'); }
    if (op.kind === 'buy') {
      if (p.upgrade) {
        const depot = /depot/i.test(p.upgrade.depot), data = fresh(depot ? 'depots' : 'buildings');
        if (!data) return unseen(depot ? 'depot' : 'building');
        const it = depot ? data.depots.find(x => low(depotLabel(x)) === low(p.upgrade.depot)) : data.buildings.find(x => low(x.key) === low(p.upgrade.depot));
        if (!it) return p.upgrade.isNew ? is('incomplete', p.upgrade.depot + ' does not stand') : is('missing', p.upgrade.depot + ' is not in the game data');
        if (p.upgrade.isNew) return is('completed', p.upgrade.depot + ' stands');
        if (it.level >= p.upgrade.level) return is('completed', p.upgrade.depot + ' is level ' + it.level);
        if (it.construction && it.construction.toLevel === p.upgrade.level) return is('completed', 'works to level ' + p.upgrade.level + ' are under way');
        return is('incomplete', p.upgrade.depot + ' is level ' + it.level + ' with no works to level ' + p.upgrade.level);
      }
      const data = fresh('depots');
      if (!data) return unseen('depot');
      const n = p.depot || +(String(op.target).match(/^(?:Bus d|D)epot (\d+)$/) || [])[1];
      const want = (/^Bus depot/i.test(op.target) ? 'Bus depot ' : 'Depot ') + n, at = want.toLowerCase();
      const depot = data.depots.find(x => low(depotLabel(x)) === at);
      if (!depot) return is('missing', want + ' is not in the game data');
      if (!(p.before && p.before.length)) return is('ambiguous', 'the record does not say which vehicles existed before');
      const made = depot.vehicles.filter(v => modelOf(v.model) === modelOf(p.tractor.model) && !p.before.includes(v.num));
      if (!made.length) return is('ambiguous', 'no new ' + p.tractor.model + ' at ' + at + ' (not bought, or since sold or moved)');
      if (made.length > 1) return is('ambiguous', made.length + ' new ' + p.tractor.model + ' at ' + at + ': which one belongs to the record is unknown');
      if (p.trailer && !made[0].trailer) return is('incomplete', p.tractor.model + ' #' + made[0].num + ' is there without a trailer');
      return is('completed', 'one new ' + p.tractor.model + ' #' + made[0].num + (p.trailer ? ' with a trailer' : '') + ' at ' + at);
    }
    if (op.kind === 'move') {
      const data = fresh('buildings');
      if (!data) return unseen('building');
      const b = data.buildings.find(x => low(x.key) === low(op.target));
      if (!b || !b.pos) return is('missing', op.target + ' is not in the game data');
      const near = q => !!q && Math.hypot((b.pos[0] - q[0]) * Math.cos(b.pos[1] * Math.PI / 180), b.pos[1] - q[1]) * 111 < 0.3;
      if (near(p.to)) return is('completed', op.target + ' stands at the recorded spot');
      if (near(p.from)) return is('incomplete', op.target + ' still stands where it was');
      return is('ambiguous', op.target + ' is neither at the recorded spot nor known to be unmoved');
    }
    const data = fresh('routes');
    if (!data) return unseen('route');
    const routes = data.routes;
    if (op.kind === 'trial') {
      const made = routes.filter(r => !(p.before || []).includes(r.number) && chainGrade([p.from, p.to], r) === 'yes');
      if (!p.before) return is('ambiguous', 'the record does not say which routes existed before');
      if (made.length > 1) return is('ambiguous', made.length + ' new routes from ' + p.from + ' to ' + p.to);
      if (!made.length) return is('incomplete', 'no new route from ' + p.from + ' to ' + p.to + ' exists');
      return (made[0].vehicles || []).includes(p.num) ? is('completed', 'route ' + made[0].number + ' runs ' + p.from + ' to ' + p.to + ' with #' + p.num) : is('ambiguous', 'route ' + made[0].number + ' matches but truck #' + p.num + ' is not on it');
    }
    let r = null;
    if (p.route) {
      r = routes.find(x => x.number === p.route);
      if (!r) return is('missing', 'route ' + p.route + ' is not in the game data');
    } else {
      const fromHere = routes.filter(x => !(p.known || []).includes(x.number) && x.stops.length && placeGrade(op.target, x.stops[0]) === 'yes');
      if (!p.known || !p.known.length) return is('ambiguous', 'the record does not say which routes existed before');
      if (!fromHere.length) return is('incomplete', 'no new route starts at ' + op.target);
      r = fromHere.find(x => chainGrade(p.expected, x) === 'yes');
      // the game names a buyer by its town only: one single new route from here to the planned towns, with as many stops, is the one that was saved
      if (!r && fromHere.length === 1 && p.expected && chainGrade(p.expected, fromHere[0]) === 'maybe' && fromHere[0].stops.length === p.expected.length && (fromHere[0].vehicles || []).length === p.vehicles) return is('completed', 'route ' + fromHere[0].number + ' is the only new one from here and goes to the planned towns');
      if (!r) return is('ambiguous', 'a new route from ' + op.target + ' exists but its stops cannot be matched to the plan');
    }
    const count = bare(r).length, trucks = (r.vehicles || []).length;
    if (p.expected) {
      const planned = chainGrade(p.expected, r), old = p.before ? chainGrade(p.before, r) : 'no';
      if (planned !== 'yes') {
        if (trucks === p.vehiclesBefore && (old === 'yes' || (old === 'maybe' && planned === 'no'))) return is('incomplete', 'route ' + r.number + ' is as before the change');
        return is('ambiguous', planned === 'maybe' ? 'route ' + r.number + ' goes to the planned towns, but not to a site that can be identified' : 'route ' + r.number + ' is neither as before nor as planned');
      }
      if (p.vehicles && p.vehicles < p.vehiclesBefore && trucks === p.vehiclesBefore) return is('incomplete', 'route ' + r.number + ' still has ' + trucks + ' vehicles');
      if (p.vehicles && trucks < p.vehicles) return is('ambiguous', 'route ' + r.number + ' has the planned stops but ' + trucks + ' of ' + p.vehicles + ' vehicles');
      if (p.price !== undefined) return is('ambiguous', 'route ' + r.number + ' has the planned places, but which buyer it sells to cannot be read without opening it');
      return is('completed', 'route ' + r.number + ' has the planned stops');
    }
    if (p.stopsBefore) return count >= p.stopsBefore + 2 ? is('completed', 'route ' + r.number + ' has the two added stops') : count === p.stopsBefore ? is('incomplete', 'route ' + r.number + ' has no added stops') : is('ambiguous', 'route ' + r.number + ' has ' + count + ' stops');
    if (p.vehicles) return trucks >= p.vehicles ? is('completed', 'route ' + r.number + ' has ' + trucks + ' vehicles') : trucks === p.vehiclesBefore ? is('incomplete', 'route ' + r.number + ' still has ' + trucks + ' vehicles') : is('ambiguous', 'route ' + r.number + ' has ' + trucks + ' vehicles');
    return is('ambiguous', 'the record does not say what the change was');
  }
  // contracts against the PLA routes. Departure times are not in this data, so "matched" means a route with a vehicle exists
  function nightCheck(contracts, routes) {
    if (!contracts || !routes) return { checked: false, why: !contracts ? 'the contract list is not on screen' : 'no route data yet' };
    const pla = routes.filter(r => /^PLA /.test(r.name || '') && !r.paused && (r.vehicles || []).length);
    const matched = [], unsure = [], without = [];
    for (const c of contracts) {
      const grades = pla.map(r => chainGrade([c.from, c.to], r));
      (grades.includes('yes') ? matched : grades.includes('maybe') ? unsure : without).push(c.pair + (c.ends ? ' (ends in ' + c.ends + ')' : ''));
    }
    return { checked: true, contracts: contracts.length, matched, unsure, without };
  }
  function reconSummary(results, night, health, blocked) {
    const n = k => results.filter(r => k.includes(r.outcome)).length, hhmm = t => t ? new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : 'none since load';
    return 'Records: ' + results.length + ' open (' + n(['completed']) + ' completed, ' + n(['incomplete']) + ' incomplete, ' + n(['ambiguous', 'missing', 'invalid']) + ' unclear) · backup: '
      + (health.error ? 'PROBLEM, ' + health.error : health.readAt ? 'read ' + hhmm(health.readAt) + ', last write ' + hhmm(health.writeAt) : 'not read yet')
      + (health.unconfirmed ? ', ' + health.unconfirmed + ' record(s) not confirmed' : '')
      + ' · night: ' + (night.checked ? night.contracts + ' contract(s)' + (night.stale ? ' (as last seen)' : '') + ': ' + night.matched.length + ' matched, ' + night.unsure.length + ' by town only, ' + night.without.length + ' without a route' : 'not checked, ' + night.why)
      + ' · buying/rewiring ' + (blocked.length ? 'blocked for: ' + blocked.join(', ') : 'not blocked by a record');
  }
  // the loan table only shows days: the latest moment a loan of that day can have been taken (an upper bound, not the real time)
  function latestBorrow(rows, now) {
    let best = null;
    for (const row of rows || []) {
      const c = String(row).split('\t');
      if (!/^\s*Loan \d+\s*$/.test(c[0])) continue;
      const day = Date.parse(String(c[1] || '').trim());
      if (Number.isFinite(day) && day <= now) best = Math.max(best || 0, Math.min(now, day + 864e5 - 1));
    }
    return best;
  }
  // ---------------- recurring contracts and night routes (pure, unit-tested). See docs/failure-cases.md.
  // button texts that must never be pressed (start of the text only: place names may contain these words)
  // a service is worth what the vehicle earns until the next one is due (about 10 days); a vehicle without figures counts like the average of its model
  function serviceLimit(stats, fleet, num, days = 10, floor = 1500) {
    const E = (stats && stats.vehicles) || [], of = n => { const e = E.find(q => q.num === n); return e && Number.isFinite(e.profit) ? e.profit / 7 : null; }, me = (fleet || []).find(v => v.num === num), kin = me ? fleet.filter(v => v.model === me.model).map(v => of(v.num)).filter(x => x !== null) : [];
    const day = of(num) > 0 ? of(num) : kin.length ? kin.reduce((n, x) => n + x, 0) / kin.length : 0;
    return Math.max(floor, day * days);
  }
  const forbidden = t => /^\s*(Terminate|Sell|Buy|Upgrade|Re-?roll|Demolish|Relocate)\b|^\s*Send [\d,]+ (t|pallets|TEU)\b|^\s*\d+\s*Coins?\s*$/i.test(String(t || ''));
  const NIGHT = {
    first: 30, gap: 5, end: 360, lastHome: 345,        // minutes after midnight, Europe/Berlin
    hole: [120, 180],                                  // 02:00-03:00 does not exist on the spring DST night
    acceptFrom: 7 * 60, acceptTo: 23 * 60 + 55,        // accepted by evening the period ends the next evening: the night in between is in period 1
    capacity: { 'Stoltra Cityliner': 15 },             // trucks the night routes may use
    cargo: 'General cargo', minProfit: 600, minPerHour: 450, minPerTruck: 2500, maxPerDay: 16, perPass: 4, minCondition: 45, maxTrucks: 5, prefix: 'PLA',
  };
  const lines = s => String(s || '').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const toMin = s => { const m = String(s || '').match(/(\d\d):(\d\d)/); return m ? +m[1] * 60 + +m[2] : null; };
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const berlinMinutes = d => toMin(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d));

  // one vehicle row of the Fleet table (first cell): "Stoltra Cityliner #10" and, on the next line, RESERVED
  // the build page once a spot is chosen: what it costs there, and what cash is short
  PARSE.buildOffer = text => { const eur = s => parseFloat(s.replace(/,/g, '')), t = String(text || ''), m = t.match(/Building here costs €([\d,]+(?:\.\d+)?)/), l = t.match(/You need €([\d,]+(?:\.\d+)?) and have €([\d,]+(?:\.\d+)?)/); return m ? { cost: eur(m[1]), short: l ? Math.max(0, eur(l[1]) - eur(l[2])) : 0 } : null; };
  PARSE.fleetRow = text => { const m = String(text || '').match(/#(\d+)/); return m ? { num: +m[1], reserved: /^\s*reserved\s*$/im.test(text) } : null; };

  // the game marks a paused route with an icon only (aria-label "Paused"): the row's text does not say it
  PARSE.pausedRow = li => !!li.querySelector('[aria-label="Paused"]');
  // why the game greys out Accept, e.g. "Your depot “Depot 1” already runs 4 of the 4 recurring contracts its level allows"
  PARSE.blocked = t => { const m = String(t || '').match(/Your (?:depot|company)[^\n.]*/i); return m ? m[0].trim() : null; };
  // a recurring offer or running contract, from the list item's text WITH line breaks
  PARSE.recurring = function (text) {
    const L = lines(text), all = L.join(' \n ');
    const head = L.map(l => l.match(/^(\d+) (\S+) per 24 h · (.+)$/)).find(Boolean);   // any unit: containers count in TEU
    const pay = all.match(/€\s*([\d,]+(?:\.\d+)?) for 1 /);
    const route = L.find(l => l.includes(' → '));
    if (!head || !pay || !route || route.split(' → ').length !== 2) return null;
    const [from, to] = route.split(' → ');
    const r = { units: +head[1], unit: head[2].startsWith('pallet') ? 'pallets' : head[2], cargo: head[3], unitPay: parseFloat(pay[1].replace(/,/g, '')), from, to, pair: from + ' → ' + to };
    const run = all.match(/Period (\d+) of (\d+)/);
    // the countdown may be worded differently around a period change: unknown counts as "ending now"
    const left = all.match(/ends in (\d+) (second|minute|hour|day)/);
    const got = all.match(/(\d+) delivered · (\d+) on the way · (\d+) assigned · (\d+) required/);
    const off = all.match(/(\d+) periods? of 24 h · ([\d.,]+) km/);
    if (run && got) {
      r.running = true; r.period = +run[1]; r.periods = +run[2];
      r.endsMin = left ? +left[1] * ({ second: 1 / 60, minute: 1, hour: 60, day: 1440 })[left[2]] : 0;
      [r.delivered, r.onway, r.assigned, r.required] = got.slice(1).map(Number);
    } else if (off) {
      r.running = false; r.periods = +off[1]; r.km = parseFloat(off[2].replace(/,/g, '')); r.expiresMin = PARSE.expires(all);
    } else return null;
    r.key = [r.units, r.unitPay, r.pair, r.periods].join('|');
    return r;
  };
  // "RECURRING OFFERS 4" or, with a filter on, "CONTRACT OFFERS 8 / 15"
  PARSE.count = h => { const m = String(h || '').replace(/\s+/g, ' ').trim().match(/(\d+)(?:\s*\/\s*(\d+))?$/); return m ? { shown: +m[1], total: +(m[2] || m[1]) } : null; };
  // one route in the Routes tab, text with line breaks
  PARSE.route = function (text) {
    const L = lines(text), at0 = /^Route \d+$/.test(L[1] || '') ? 1 : 0, num = L[at0] && L[at0].match(/Route (\d+)$/), chain = L.find(l => /^Depot \d+ → /.test(l));
    if (!num || !chain) return null;
    const parts = chain.split(' → '), sum = L.find(l => /daily at|one leaves|\bvehicles?\b/i.test(l) && l !== chain) || '';
    const v = sum.match(/(\d+) vehicles?/), at = sum.match(/daily at (.+?)(?: · |$)/), lap = sum.match(/lap ((?:\d+ (?:h|min|s)\b ?)+)/);
    const name = at0 ? L[0] : null;          // a route's own name stands on the line above "Route N"
    return {
      number: +num[1], name, depot: +parts[0].match(/\d+/)[0],
      stops: /^Depot \d+$/.test(parts[parts.length - 1]) ? parts.slice(1, -1) : parts.slice(1),
      vehicles: v ? +v[1] : 0, departures: at ? (at[1].match(/\d\d:\d\d/g) || []).map(toMin) : [],
      lap: lap ? dur(lap[1]) : null, paused: L.some(l => /^Paused\b/.test(l)),
      conflicts: +((L.join('\n').match(/(\d+) departure conflicts?/) || [])[1] || 0),   // the game's own "departures that meet" count
    };
  };
  const serves = (route, c) => route.stops.length === 2 && route.stops[0] === c.from && route.stops[1] === c.to;
  const ours = route => !!route.name && route.name.startsWith(NIGHT.prefix + ' ');
  const byHand = r => !!r && !ours(r) && !r.paused;   // the user's own route, in use: theirs to size
  const routeName = c => (NIGHT.prefix + ' ' + c.to.replace(/^.* near /, '').replace(/[^\p{L}\p{N} .,&\-'()_]/gu, '')).slice(0, 32).trim();
  const loadsFor = (units, cap = 15) => Math.ceil(units / (cap || 15));
  // full-load lap of one truck in minutes, on the safe side: empty legs ~50 km, 4.4 km/min, slowest depot's handling
  const lapEstimate = km => (2 * km + 50) / 4.4 + 2 * 20 * 0.81;
  // how many of these departures can actually leave and finish within the night
  function served(departures, trucks, lap) {
    const free = Array(trucks).fill(0);
    let n = 0;
    for (const d of [...departures].sort((a, b) => a - b)) {
      const i = free.findIndex(f => f <= d);
      if (i < 0 || d + lap > NIGHT.end) continue;
      free[i] = d + lap + 5; n++;
    }
    return n;
  }
  const covers = (route, units, lap, cap = 15) => served(route.departures, route.vehicles, route.lap || lap || 60) >= loadsFor(units, cap);
  // fewest trucks (and their departure times) that move `units` in one night, or null
  function plan(units, lap, maxTrucks, cap = 15) {
    const loads = loadsFor(units, cap), slow = lap * 1.15, cycle = Math.ceil((slow + 10) / 5) * 5;
    for (let trucks = 1; trucks <= Math.min(maxTrucks, loads); trucks++) {
      const ready = Array(trucks).fill(NIGHT.first), departures = [];
      let prev = NIGHT.first - NIGHT.gap;
      while (departures.length < loads) {
        const i = ready.indexOf(Math.min(...ready));
        let t = Math.max(ready[i], prev + NIGHT.gap);
        if (t >= NIGHT.hole[0] && t < NIGHT.hole[1]) t = NIGHT.hole[1];
        if (t + slow > NIGHT.lastHome) break;
        departures.push(t); ready[i] = t + cycle; prev = t;
      }
      if (departures.length === loads) return { trucks, departures };
    }
    return null;
  }
  // ---- who drives when: the night's timetable per truck, from the routes and the trucks ticked on them
  // which routes a truck is on, from the text beside it in the route editor; clean = nothing else stands there
  function usage(text, routes) {
    let rest = String(text || '');
    const on = [], labels = routes.flatMap(r => [r.name, 'Route ' + r.number].filter(Boolean).map(l => ({ l, n: r.number })));
    for (const { l, n } of labels.sort((a, b) => b.l.length - a.l.length)) {
      const re = new RegExp(l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\d)');
      if (re.test(rest)) { if (!on.includes(n)) on.push(n); rest = rest.replace(re, ' '); }
    }
    return { on, clean: !rest.replace(/\band\b/g, ' ').replace(/[·,;\s]+/g, '') };   // the editor joins several routes with "and"
  }
  // the game's rule: a departure takes the lowest-numbered ticked truck that is ready, otherwise it is missed
  function simulate(routes) {
    const ready = {}, busy = {}, missed = [], events = [];
    for (const r of routes.filter(x => !x.paused)) {
      if (!r.departures.length) { for (const n of r.trucks) { ready[n] = Infinity; busy[n] = [[NIGHT.first, NIGHT.lastHome]]; } continue; }   // a loop: taken all night
      for (const d of r.departures) if (d < NIGHT.end) events.push({ r, d });
    }
    for (const { r, d } of events.sort((a, b) => a.d - b.d || a.r.id - b.r.id)) {
      const n = [...r.trucks].sort((a, b) => a - b).find(x => (ready[x] || 0) <= d), lap = r.lap || 60;
      if (n === undefined) { missed.push(r.id + '@' + d); continue; }
      ready[n] = d + (r.cycle || Math.ceil(lap * 1.1 + 5));
      (busy[n] = busy[n] || []).push([d, d + Math.ceil(lap)]);
    }
    return { missed, busy };
  }
  // the gaps of 30 minutes or more between 00:30 and 05:45
  function freeSlots(busy) {
    const out = [];
    let at = NIGHT.first;
    for (const [from, to] of [...(busy || [])].sort((a, b) => a[0] - b[0]).concat([[NIGHT.lastHome, NIGHT.lastHome]])) {
      if (from - at >= 30) out.push([at, from]);
      at = Math.max(at, to);
    }
    return out;
  }
  const slotText = slots => !slots.length ? 'full' : slots.map(([a, b]) => hhmm(a) + '-' + hhmm(b)).join(', ');
  const combos = (list, k) => k === 0 ? [[]] : list.length < k ? [] : combos(list.slice(1), k - 1).map(c => [list[0], ...c]).concat(combos(list.slice(1), k));
  // fewest of these trucks, and departure times, that move `units` without any other departure losing its truck
  function planNight(units, lap, candidates, others, cap = 15) {
    const loads = loadsFor(units, cap), slow = lap * 1.15, cycle = Math.ceil((slow + 10) / 5) * 5;
    const already = new Set(simulate(others).missed), list = [...candidates].sort((a, b) => a - b);
    for (let k = 1; k <= Math.min(list.length, loads); k++) {
      let best = null;
      for (const trucks of combos(list, k)) {
        const departures = [];
        for (let t = NIGHT.first; departures.length < loads && t + slow <= NIGHT.lastHome; t += NIGHT.gap) {
          if (t >= NIGHT.hole[0] && t < NIGHT.hole[1]) continue;
          const night = simulate([...others, { id: 1e9, trucks, departures: [...departures, t], lap: slow, cycle }]);
          if (night.missed.every(m => already.has(m))) departures.push(t);
        }
        if (departures.length === loads && (!best || departures[loads - 1] < best.departures[loads - 1])) best = { trucks, departures };
      }
      if (best) return best;
    }
    return null;
  }
  // v0.56.3, pure: why a night route cannot deliver what the contract (or a group of them) still needs, or null.
  // Only a last period can run out; earlier periods come round again. A load counts when its whole lap is over before the period ends
  // (the loaded leg alone is not known). departures = null: the most favourable timetable a night allows.
  const NOTHING_LEFT = 'nothing is left to deliver';
  function nightExpiry(c, departures, lap, cap, now) {
    const list = c.list || [c];
    if (list.some(m => m.period < m.periods)) return null;
    if (!list.every(m => [m.endsMin, m.required, m.delivered, m.onway].every(Number.isFinite))) return 'when it ends cannot be read';
    const left = list.map(m => ({ end: m.endsMin, units: Math.max(0, m.required - m.delivered - m.onway) })).filter(m => m.units > 0).sort((a, b) => a.end - b.end);
    if (!left.length) return NOTHING_LEFT;
    if (!(lap > 0)) return 'the route duration is unknown';
    let times = departures;
    if (!times) { times = []; for (let t = NIGHT.first; t + lap <= NIGHT.lastHome; t += NIGHT.gap) if (t < NIGHT.hole[0] || t >= NIGHT.hole[1]) times.push(t); }
    const arrivals = times.map(d => (d - now + 1440) % 1440 + lap);
    let units = 0;
    for (const m of left) {
      units += m.units;
      const loads = loadsFor(units, cap);
      if (arrivals.filter(t => t <= m.end).length < loads) return 'it ends in ' + +(m.end / 60).toFixed(1) + ' h, before ' + loads + ' load(s) can be delivered by night';
    }
    return null;
  }
  // ---- the fleet as the game itself describes it (v0.33.0): the page loads /api/depots; the script only reads that answer as it passes
  // cargoCategory ids of vehicles and trailers -> the words of the offers; the unit an offer counts in
  const KIND = { general: ['General cargo', 'pallets'], refrigerated: ['Refrigerated', 'pallets'], bulk: ['Bulk', 't'], liquid: ['Liquid', 't'], container: ['Container', 'TEU'], heavy: ['Heavy / oversize', 't'] };
  // load of a truck without trailer (catalogue page /play/vehicles); models learned from the game's vehicle answers are added at run time
  const CAPACITY = { stoltra_cityliner: 15, stoltra_cityliner_frost: 12, velmar_pendler: 5, velmar_pendler_frost: 4, stoltra_kiesel: 10 };
  const RUNKM = { stoltra_cityliner: 0.45, stoltra_cityliner_frost: 0.51, velmar_pendler: 0.3, velmar_pendler_frost: 0.34, stoltra_kiesel: 0.65, norrig_zugpferd: 0.85, grubner_schwerzug: 1 };
  PARSE.depotsApi = function (j) {
    if (!j || !Array.isArray(j.depots)) return null;
    // loads of truck models learned from the game's vehicle answers (by display name) are turned into model ids: "Stoltra Kiesel" -> stoltra_kiesel
    const caps = Object.assign({}, CAPACITY), learned = (() => { try { return learnedModels(); } catch (e) { return {}; } })();
    for (const [name, m] of Object.entries(learned)) if (m && m.load > 0 && !/tractor/i.test(m.kind || '')) caps[name.toLowerCase().replace(/[^a-z0-9]+/g, '_')] = caps[name.toLowerCase().replace(/[^a-z0-9]+/g, '_')] || m.load;
    const depots = [], vehicles = [];
    for (const d of j.depots) {
      depots.push({ number: d.number, mode: d.mode, level: d.level, slots: d.slots, recurringLimit: d.recurringContracts, offerLimit: d.recurringOffers, pos: d.position });
      if (d.mode !== 'freight') continue;
      for (const v of d.vehicles || []) {
        const t = v.tractor ? v.trailer : null, src = v.tractor ? t : v;
        const id = src && src.cargoCategory && src.cargoCategory.id, kind = KIND[id];
        const cap = v.tractor ? (t ? t.capacity : null) : (caps[v.model.id] || null);
        const cond = Math.min(v.conditionBp, t ? t.conditionBp : 1e9) / 100;
        vehicles.push({ num: v.number, depot: d.number, model: v.model.id, cargo: kind ? kind[0] : id || '', unit: kind ? kind[1] : '', cap, tractor: !!v.tractor, trailer: t ? t.number : null,
          cond, reserved: !!v.reserved, inService: !!v.inService || !!(t && t.inService), serviceDue: !!v.serviceDue, onJob: !!v.onJob, costKm: (RUNKM[v.model.id] || 0.9) + (t ? 0.1 : 0) });
      }
    }
    return { depots, vehicles };
  };
  // a truck the night may use: not reserved, not in the workshop, worn trucks stay out, load and kind known
  const nightTruck = v => !!v && !v.reserved && !v.inService && v.cond >= NIGHT.minCondition && !!v.cap && !!v.unit;
  // Trucks for one contract. pool = [{ num, cap, costKm, free }]: free = on no other route (or only on this one).
  // Fewest trucks first. Trucks that belong to no other route are tried first, so no truck is asked to be on two routes
  // at the same time (the game's "departures that meet"); only if that is not enough are trucks shared.
  function bestPlan(units, lap, pool, others) {
    const classes = [...new Set(pool.map(t => t.cap))];
    for (const exclusive of [true, false]) {
      let best = null;
      for (const cap of classes) {
        const trucks = pool.filter(t => t.cap === cap && (!exclusive || t.free)).map(t => t.num);
        if (!trucks.length) continue;
        const p = planNight(units, lap, trucks, others, cap);
        if (!p || p.trucks.length > NIGHT.maxTrucks) continue;
        const cost = Math.max(...pool.filter(t => t.cap === cap).map(t => t.costKm)) * p.trucks.length;
        if (!best || p.trucks.length < best.trucks.length || (p.trucks.length === best.trucks.length && cost < best.cost)) best = { ...p, cap, cost, shared: !exclusive };
      }
      if (best) return best;
    }
    return null;
  }
  // may this offer be accepted? fleet = {trucks, routes}: the depot's usable trucks and tonight's routes (a number: that many idle trucks)
  function judge(o, running, fleet) {
    const no = reason => ({ ok: false, reason });
    const pooled = fleet && typeof fleet === 'object' && Array.isArray(fleet.pool);
    if (!pooled && (o.unit !== 'pallets' || o.cargo !== NIGHT.cargo)) return no('cargo we cannot carry: ' + o.cargo);
    if (pooled && !fleet.pool.length) return no('no free ' + o.cargo + ' truck');
    if (o.from === o.to) return no('same place twice');
    if (running.some(c => c.pair === o.pair)) return no('that run is already active');
    if (running.some(c => [c.from, c.to].some(x => x === o.from || x === o.to))) return no('shares a place name with a running contract');
    if (o.expiresMin !== null && o.expiresMin <= 2) return no('about to expire');
    if (pooled) {
      const p = bestPlan(o.units, lapEstimate(o.km), fleet.pool, fleet.routes);
      if (!p) return no('no truck time left tonight');
      const profit = o.units * o.unitPay - loadsFor(o.units, p.cap) * (2 * o.km + 50) * (p.cost / p.trucks.length + 0.1);
      const hours = loadsFor(o.units, p.cap) * lapEstimate(o.km) / 60;      // truck hours the night work takes
      if (profit < NIGHT.minProfit || profit / Math.max(hours, 0.5) < NIGHT.minPerHour) return no('pays too little (EUR ' + profit.toFixed(0) + ' for ' + hours.toFixed(1) + ' truck hours)');
      // v0.52.0: a contract locks its trucks every night, so it must be worth it per truck reserved
      // v0.83.2: the night hours must bring more than the truck's best other use brings in them (its day stays the same with or without the contract)
      const floor = Math.max(NIGHT.minPerTruck, (fleet.best || 0) * (NIGHT.end - NIGHT.first) / 1440);
      return profit / p.trucks.length < floor ? no('only EUR ' + (profit / p.trucks.length).toFixed(0) + ' a night per truck reserved, its other use brings ' + floor.toFixed(0)) : { ok: true, profit, ...p };
    }
    const profit = o.units * o.unitPay - loadsFor(o.units) * (2 * o.km + 50) * 0.55;
    if (profit < NIGHT.minProfit || profit / Math.max(loadsFor(o.units) * lapEstimate(o.km) / 60, 0.5) < NIGHT.minPerHour) return no('pays too little');
    const p = typeof fleet === 'number' ? plan(o.units, lapEstimate(o.km), fleet) : planNight(o.units, lapEstimate(o.km), fleet.trucks, fleet.routes);
    if (!p) return no('no truck time left tonight');
    return { ok: true, profit, ...p };
  }
  // v0.52.0, pure: night routes that lost a truck they had (sold, gone or reserved for something else). saved = { route number: [truck numbers] }
  function nightLosses(saved, routes, fleet) {
    const free = new Set((fleet || []).filter(f => !f.reserved).map(f => f.num));
    return (routes || []).map(r => ({ route: r.number, lost: ((saved || {})[r.number] || []).filter(n => !free.has(n)) })).filter(x => x.lost.length);
  }
  // v0.52.0, pure: what every freight vehicle is tied to; each is counted once
  function fleetUse(depots, routes, prefix) {
    const night = new Set(), goods = new Set();
    for (const r of routes || []) if (r.kind !== 'passenger') for (const n of r.vehicles || []) (String(r.name || '').startsWith(prefix + ' ') ? night : goods).add(n);
    const use = { night: 0, goods: 0, reserved: 0, workshop: 0, onJob: 0, free: 0 };
    for (const d of depots || []) if (d.mode === 'freight') for (const v of d.vehicles || []) use[goods.has(v.number || v.num) ? 'goods' : night.has(v.number || v.num) ? 'night' : v.inService ? 'workshop' : v.reserved ? 'reserved' : v.onJob ? 'onJob' : 'free']++;
    return use;
  }
  const mayAccept = now => now >= NIGHT.acceptFrom && now <= NIGHT.acceptTo;
  // by day: a one-off job must have its truck home before the first night departure
  const blockOneOff = (now, delivery, hasNight) => !!hasNight && (now < NIGHT.end || now + 2 * delivery + 20 > 1440 + NIGHT.first);
  // contracts grouped by run: one route serves every contract of the same pickup and drop-off
  function groups(running) {
    const g = new Map();
    for (const c of running) { const e = g.get(c.pair); if (e) { e.units += c.units; e.list.push(c); } else g.set(c.pair, { pair: c.pair, from: c.from, to: c.to, units: c.units, cargo: c.cargo, unit: c.unit, list: [c] }); }
    return [...g.values()];
  }
  // will a period end short before the night routes can help?
  function atRisk(c, route, now) {
    if (c.delivered + c.onway >= c.required) return false;
    if (!route || route.paused || !route.departures.length) return c.endsMin < 1440;
    const last = (Math.max(...route.departures) - now + 1440) % 1440;
    return c.endsMin < last + (route.lap || 60) + 30;
  }
  // ---------------- bus lines (pure, unit-tested). Every line runs "Every N minutes", both ways; new ones are named PLA.
  const BUS = {
    name: 'PLA', from: '06:00', to: '22:00', slowest: 60, start: 15,               // start: only until the lap time is read
    everyMin: 30,                        // how often the line is looked at
    maxStops: 20,                        // the game takes at most 20 stops on a line (21: no lap time, save refused)
    joinKm: 2.5,                         // a stop on no line joins the nearest line if one of its stops is this close (km)
    lossHours: 3, dayHours: 16,          // service hours before reacting to a loss / before judging new stops
    upkeep: { depot: 70, stop: 20, bus: 35 },   // EUR a day
  };
  // one line in the Routes tab: "PLA / Line 1 / A – B / Edit ..."
  PARSE.line = function (text) {
    const L = lines(text), i = L.findIndex(l => /^Line \d+$/.test(l));
    if (i < 0 || !L[i + 1]) return null;
    return { name: i > 0 ? L[i - 1] : null, number: +L[i].match(/\d+/)[0], stops: L[i + 1].replace(/ · round trip$/, '').split(' – '), paused: L.some(l => /^(Resume line|Paused\b)/.test(l)) };
  };
  // statistics page of the line: "Profit €1.00 = revenue €3.00 + costs -€2.00"
  PARSE.lineStats = function (text) {
    const m = String(text || '').replace(/\s+/g, ' ').match(/Profit ([+-]?€[\d,.]+) = revenue ([+-]?€[\d,.]+) \+ costs ([+-]?€[\d,.]+)/);
    const sat = String(text || '').match(/Satisfaction\s+(\d+)\b/);
    if (!m) return null;
    const v = t => money(t.replace('+', ''));
    return Object.assign({ profit: v(m[1]), revenue: v(m[2]), costs: v(m[3]) }, sat ? { satisfaction: +sat[1] } : {});
  };
  // Buildings tab: "Bus depot 1 · level 2 · 1/7" (buses parked) and "2 of 25 bus stops"
  PARSE.busBuildings = function (text, types) {
    // v0.58.0: production buildings are told from bus stops by the type names the game sends, or by their number ("Mill 4")
    const factory = l => { const n = l.split(' · ')[0]; return / \d+$/.test(n) && (!types || !types.length || types.some(t => n.toLowerCase().startsWith(String(t).replace(/_/g, ' ')))); };
    const stops = String(text || '').match(/(\d+) of \d+ bus stops/), depots = [...String(text || '').matchAll(/Bus depot \d+ · level \d+ · (\d+)\/\d+/g)];
    const names = lines(text).map(l => l.match(/^(.+?) · home [\d,]+ · destination [\d,]+$/)).filter(Boolean).map(m => m[1]);
    const building = lines(text).filter(l => /^.+ · being built, ready /.test(l) && !/^(Bus depot|Depot) /.test(l) && !factory(l)).length;
    return stops && depots.length ? { stops: +stops[1], names, building, depots: depots.length, buses: depots.reduce((n, d) => n + +d[1], 0) } : null;
  };
  const upkeepPerDay = b => b.depots * BUS.upkeep.depot + b.stops * BUS.upkeep.stop + b.buses * BUS.upkeep.bus;
  // minutes the line was in service between two times (m0 = Berlin minutes after midnight at the start)
  function serviceMinutes(m0, minutes) {
    const a = toMin(BUS.from), b = toMin(BUS.to);
    let n = 0;
    for (let i = 0; i < Math.floor(minutes); i++) { const m = (m0 + i) % 1440; if (m >= a && m < b) n++; }
    return n;
  }
  // "A lap takes about 1 h 8 min 59 s." in the line editor, in minutes
  PARSE.lapMinutes = text => { const m = String(text || '').match(/A lap takes about ([^.]+)/); return m ? dur(m[1]) : null; };
  // v0.35.5: the interval follows the fleet (Dec 19: every line ran every 15 min, so 12 buses on a 26 min lap stood idle).
  // Of the two whole minutes around lap / buses, the one with the shorter real gap: a bus back late waits for the next departure.
  function busInterval(lapMin, buses) {
    if (!(lapMin > 0) || !(buses > 0)) return null;
    const gap = m => Math.max(m, Math.ceil(lapMin / m) * m / buses);
    const low = Math.max(1, Math.floor(lapMin / buses)), high = Math.max(1, Math.ceil(lapMin / buses));
    return Math.min(BUS.slowest, gap(low) < gap(high) ? low : high);
  }
  // trial = { interval, profit, fresh, slowed } from when this interval was set; hours and gained = service hours and line
  // profit since then; fleet = busInterval(). A line that loses money runs half as often, and is paused when it still
  // loses at the slowest; it stays slowed until its stops or buses change.
  function tune(trial, hours, gained, fleet) {
    // new stops draw few riders until their satisfaction has settled: a full day before judging their profit
    const early = hours < (trial.fresh ? BUS.dayHours : BUS.lossHours), rate = early ? undefined : gained / hours;
    if (rate < 0) {
      if (trial.interval < BUS.slowest) return { action: 'change', interval: Math.min(BUS.slowest, trial.interval * 2), rate, slowed: true };
      return { action: hours >= BUS.dayHours ? 'pause' : 'wait', rate };
    }
    if (fleet && !trial.slowed && trial.interval !== fleet) return { action: 'change', interval: fleet, rate };
    return { action: !early && hours >= BUS.dayHours ? 'keep' : 'wait', rate };
  }

  // Which lines run, with which stops. list = [{ number, name, paused, stops }] as read from the line editors,
  // stops = all own bus stops. A line that only repeats another's stops, or that has no bus to run on, is paused
  // and its stops move to the main line; stops on no line join the main line. No lines: one new line.
  function planLines(list, stops, buses, depots, near) {
    const order = [...list].sort((a, b) => (b.name === BUS.name) - (a.name === BUS.name) || a.paused - b.paused || b.stops.length - a.stops.length || a.number - b.number);
    const keep = [], pause = [], covered = new Set(), spare = [];
    for (const l of order) {
      const fresh = l.stops.filter(s => !covered.has(s));
      if (keep.length && !fresh.length && !(depots > 1)) pause.push(l.number);   // with several depots two lines may share their stops: buses of another depot on a full line
      else if (keep.length >= Math.max(1, buses)) { pause.push(l.number); spare.push(...fresh); }
      else keep.push({ number: l.number, stops: [...l.stops] });
      for (const s of l.stops) covered.add(s);
    }
    // with a second bus depot, a stop on no line is being collected for another line: leave it
    const loose = [...spare, ...(depots > 1 && keep.length ? [] : stops.filter(s => !covered.has(s)))];
    // with several lines, a new stop joins the line it lies next to (near says which, or null if none is close): the network grows by itself
    if (depots > 1 && keep.length && near) for (const s of stops.filter(x => !covered.has(x))) {
      const n = near(s, keep), k = keep.find(x => x.number === n);
      if (k && !k.stops.includes(s) && k.stops.length < BUS.maxStops) k.stops.push(s);
    }
    if (!keep.length) return { keep, pause, create: loose.length >= 2 ? loose : null };
    // Dec 19 2026: with a second depot, stops no line could take (none within joinKm, or the line is full) stayed on no line for ever
    // and earned nothing (24 of 79). Four or more of them now get a line of their own.
    if (depots > 1) {
      const rest = stops.filter(x => !keep.some(k => k.stops.includes(x)));
      if (rest.length >= 4 && keep.length < Math.max(1, buses)) return { keep, pause, create: rest.slice(0, BUS.maxStops) };
    }
    for (const s of loose) if (!keep[0].stops.includes(s) && keep[0].stops.length < BUS.maxStops) keep[0].stops.push(s);
    return { keep, pause, create: null };
  }

  // v0.35.4: a bus serves one line only. boxes = the editor's bus boxes [{ num, checked, disabled }], taken = numbers
  // ticked on other lines, all = a single line gets every bus. Returns the indexes to click: never a taken bus.
  function busPicks(boxes, taken, all) {
    const free = boxes.map((b, i) => Object.assign({ i }, b)).filter(b => !b.checked && !b.disabled && !(b.num !== null && taken.has(b.num)));
    if (all) return free.map(b => b.i);
    return boxes.some(b => b.checked) ? [] : free.slice(0, 1).map(b => b.i);
  }
  // held = Map(line number -> bus numbers ticked on it); the buses of every line except this one
  const busTaken = (held, number) => new Set([...held].filter(([n]) => n !== number).flatMap(([, buses]) => buses));

  // stops as one open path with the shortest total length (the bus drives it there and back). Not the game's lap
  // time: that includes the depot legs, so a zigzag past the depot can look shorter than a straight line.
  function bestPath(points) {
    const d = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180), a.lat - b.lat);
    const len = p => p.reduce((sum, x, i) => i ? sum + d(p[i - 1], x) : 0, 0);
    let best = null;
    for (const start of points) {
      // nearest neighbour from this end, then turn pieces around while the path gets shorter
      const p = [start], rest = points.filter(x => x !== start);
      while (rest.length) {
        const last = p[p.length - 1];
        let k = 0;
        for (let i = 1; i < rest.length; i++) if (d(last, rest[i]) < d(last, rest[k])) k = i;
        p.push(...rest.splice(k, 1));
      }
      for (let better = true; better;) {
        better = false;
        for (let i = 0; i < p.length - 1; i++) for (let j = i + 1; j < p.length; j++) {
          const q = p.slice(0, i).concat(p.slice(i, j + 1).reverse(), p.slice(j + 1));
          if (len(q) < len(p) - 1e-9) { p.splice(0, p.length, ...q); better = true; }
        }
      }
      if (!best || len(p) < len(best)) best = p;
    }
    return (best || []).map(x => x.name);
  }

  // entries of the game's "vehicles free for a job" list, counted by what they carry; buses are not counted
  // skip = numbers of trucks that are due for service: they get no job
  // free trucks per unit; weight = how many of a standard truck one counts for. unitOfModel lets the runtime add models learned from the shop.
  const idleByUnit = (names, skip = [], unitOfModel = n => VEHICLES[n], weightOf = n => WEIGHT[n] || 1) => names.reduce((c, n) => { const m = String(n || '').replace(/\s+/g, ' ').trim().replace(/ \+ Trailer #\d+$/, '').match(/^(.+?) #(\d+)$/), u = m && unitOfModel(m[1]); if (u && !skip.includes(+m[2])) c[u] = (c[u] || 0) + weightOf(m[1]); return c; }, { pallets: 0, t: 0 });
  // the numbers of the free trucks, every model (the game's own answer says per offer which of them fit)
  const idleNums = (names, skip = []) => names.map(n => String(n || '').replace(/\s+/g, ' ').trim().replace(/ \+ Trailer #\d+$/, '').match(/^(.+?) #(\d+)$/)).filter(m => m && !/bus/i.test(m[1]) && !skip.includes(+m[2])).map(m => +m[2]);
  // ---------------- route watch (pure, unit-tested): is a production route still the best it can be? It only reports.
  // drive minutes = 0.5 + 1 per km (measured: 0.5 km takes about 55 s); road km = 1.3 x the shown distance; EUR per road km
  const WATCH = { everyMin: 30, baseMin: 0.5, minPerKm: 1, detour: 1.3, costPerKm: { t: 0.65, pallets: 0.45 }, minGain: 200, minShare: 0.05, fullAt: 0.9 };
  // the Production block of the Buildings list: "Quarry 1 · level 1 · running"
  PARSE.production = text => lines(text).map(l => l.match(/^(.+?) · level (\d+) · (.+)$/)).filter(m => m && !/^(Bus depot|Depot) \d+$/.test(m[1])).map(m => ({ name: m[1], level: +m[2], state: m[3] }));
  // one opened production building: status line, what it makes per hour, outgoing stock, unspent skill points
  PARSE.building = function (text) {
    const L = lines(text), head = L.findIndex(l => / level \d+$/.test(l)), out = L.indexOf('Out');
    if (head < 0 || !L[head + 1]) return null;
    const recipe = PARSE.recipe(text), stock = [];
    for (let i = out + 1; out >= 0 && i < L.length; i++) {
      const m = L[i].match(/^(.+?): ([\d,]+(?:\.\d+)?) of ([\d,]+(?:\.\d+)?) (t|pallets)$/);
      if (m) stock.push({ good: m[1], have: num(m[2]), room: num(m[3]), unit: m[4] });
      else if (stock.length && /^[\d,]+ reserved /.test(L[i])) stock[stock.length - 1].reserved = num(L[i].split(' ')[0]);
      else if (!/^Ship /.test(L[i])) break;
    }
    const points = String(text).match(/(\d+) skill points? to spend/);
    return { status: L[head + 1], makes: recipe && recipe.outputs[0] || null, recipe, stock, skillPoints: points ? +points[1] : 0, upgrade: PARSE.upgrade(text) };
  };
  // the "Ship ..." panel: name, price, "0.5 km · ... demand today ▼ 98.48%", "396 t of 400 t free"
  PARSE.buyers = function (text) {
    const L = lines(text), found = [];
    for (let i = 1; i + 2 < L.length; i++) {
      const price = L[i].match(/^€([\d,]+(?:\.\d+)?) ?for 1 (?:t|pallet)$/), where = L[i + 1].match(/^([\d.,]+) km · .*demand today \D*([\d.]+)%/), free = L[i + 2].match(/^([\d,]+) (?:t|pallets) of [\d,]+ (?:t|pallets) free$/);
      if (price && where && free) found.push({ name: L[i - 1], price: +price[1].replace(/,/g, ''), km: +where[1].replace(/,/g, ''), demand: +where[2], free: +free[1].replace(/,/g, '') });
    }
    return found;
  };
  // an opened sell stop in the route editor: what this buyer pays for one good today
  // v0.34.27: every priced line of a buyer row, whatever the route carries: { Sand: 9.96, Limestone: 5.72 } (Dec 18 22:50: Routes 29/37 showed Sand and Limestone while the script looked for Gravel only)
  PARSE.sellPrices = function (text) {
    const L = lines(text), out = {};
    for (let i = 0; i + 1 < L.length; i++) { const m = String(L[i + 1]).match(/^€([\d,]+(?:\.\d+)?) for 1 .*demand today/); if (m && !/^€/.test(L[i])) out[L[i]] = +m[1].replace(/,/g, ''); }
    return out;
  };
  // v0.57.1: "takes 292 pallets of 300 pallets · +30 pallets an hour" under each good of an opened sell stop
  PARSE.buyerRoom = function (text) {
    const L = lines(text), out = {}, n = x => +x.replace(/,/g, '');
    for (let i = 2; i < L.length; i++) {
      const m = L[i].match(/^takes ([\d,.]+) (?:t|pallets?) of ([\d,.]+) (?:t|pallets?) · \+([\d,.]+) (?:t|pallets?) an hour$/);
      if (m && /^€[\d,.]+ for 1 /.test(L[i - 1])) out[L[i - 2].toLowerCase().replace(/ /g, '_')] = { free: n(m[1]), cap: n(m[2]), perHour: n(m[3]) };
    }
    return out;
  };
  // a price for a message: never throws on a missing price
  PARSE.eur = n => (typeof n === 'number' && isFinite(n) ? n.toFixed(2) : '?');
  PARSE.sellPrice = function (text, good) {
    const L = lines(text), i = L.indexOf(good), m = i >= 0 && String(L[i + 1]).match(/^€([\d,]+(?:\.\d+)?) for 1 .*demand today \D*([\d.]+)%/);
    return m ? { price: +m[1].replace(/,/g, ''), demand: +m[2] } : null;
  };
  // the same buyer in two reads of the stop list (v0.34.22). Several sites carry one name (9 'Construction site near Mettmann'), so the prices tell them apart;
  // the list shows only the goods the route carries at that moment (seen Dec 18 20:52: expected Gravel + Concrete, list 'buys Concrete'), and the km depends on the stop before.
  // So: same name, at least one good in both, and every good in both at the same price.
  PARSE.sameBuyer = function (a, b) {
    if (!a || !b || a.name !== b.name) return false;
    const shared = Object.keys(a.prices || {}).filter(g => b.prices && g in b.prices);
    return shared.length > 0 && shared.every(g => Math.abs(a.prices[g] - b.prices[g]) < 0.005);
  };
  // v0.34.30: the buyer a route has now, found in the stop list. By goods and prices as PARSE.sameBuyer does; only when no entry of that name shares a good with the row
  // (Dec 19 08:56 Quarry 1: the row had read {Limestone}, the list showed 'buys Sand' for every site) the one entry of that name at the same distance (0.05 km) stands in. Two such entries: none.
  PARSE.presentBuyer = function (current, list) {
    if (!current || !Array.isArray(list)) return null;
    const hit = list.find(b => PARSE.sameBuyer({ name: current.name, prices: current.prices }, b));
    if (hit) return { buyer: hit, how: 'goods' };
    if (!Number.isFinite(current.km)) return null;
    const apart = list.filter(b => b && b.name === current.name && !Object.keys(b.prices || {}).some(g => g in (current.prices || {})));
    const near = apart.filter(b => Number.isFinite(b.km) && Math.abs(b.km - current.km) <= 0.05);
    return near.length === 1 && apart.length === list.filter(b => b && b.name === current.name).length ? { buyer: near[0], how: 'km' } : null;
  };
  // v0.34.26: is the buyer list complete? It fills in steps: first ~48 unpriced pickup/drop-off entries, then the priced buyers (Dec 18 21:20: list 48, no Port near Sankt Peter).
  // Done when a priced buyer is in and the size held 1.5 s, or nothing priced came and it held 6 s.
  PARSE.listDone = function (texts, heldMs) {
    const priced = (texts || []).some(t => /\u20ac\s?\d.*buys /.test(String(t)));
    return heldMs >= (priced ? 1500 : 6000);   // v0.34.28: an unpriced list (Dec 18 22:58: 52 entries, Quarry 1) waits up to 6 s; pickStop's 8 s cap still ends it
  };
  // v0.34.32: is the 'Add a stop' list finished? Quiet game: as PARSE.listDone and the 8 s cap of pickStop (priced buyer in and size held 1.5 s; nothing priced and size held 6 s; 8 s at most).
  // While the game is rate-limiting (burst = true, see PARSE.inBurst) the priced buyers arrive late or not at all (Dec 19 10:08, Quarry 1: list 50 unpriced entries, same name 0), so an unpriced list waits for
  // o.burstHoldMs and at most o.burstCapMs instead. A list with a priced buyer is judged as before.
  PARSE.listEnd = function (texts, heldMs, elapsedMs, burst, o) {
    const priced = (texts || []).some(t => /\u20ac\s?\d.*buys /.test(String(t)));
    if (priced || !burst) return elapsedMs >= 8000 || PARSE.listDone(texts, heldMs);
    return elapsedMs >= o.burstCapMs || heldMs >= o.burstHoldMs;
  };
  // v0.34.32: a burst of 429 answers is on: at least o.min within o.windowMs before now
  PARSE.inBurst = (hits, now, o) => (hits || []).filter(t => now - t >= 0 && now - t <= o.windowMs).length >= o.min;
  // v0.34.25/26: a candidate buyer whose lap the game does not show is skipped, but never the first try and never the present buyer of an existing route
  PARSE.skipNoLap = (lap, seenCount, isPresentBuyer) => lap === null && seenCount > 0 && !isPresentBuyer;
  // v0.34.29: how long the price lines took, for the 'came back only after reopening' journal line: ms until they showed, -1 = not within the limit
  PARSE.waitDiag = (first, firstLimit, fresh) => ' [first read ' + (first < 0 ? 'no lines in ' + firstLimit + ' ms' : first + ' ms') + ', fresh editor ' + (fresh < 0 ? 'no lines' : fresh + ' ms') + ']';
  // v0.34.31: pacing after a burst of HTTP 429 answers (the game rate-limits: Dec 19 09:43 and 10:04 passes, 100-300 answers a minute, the missed price reads fall in those minutes).
  // hits = times of the 429 answers the page got; returns how many ms to hold back before the next editor open: 0 while fewer than min answers came within windowMs, else until quietMs have passed since the last one, never more than maxMs
  PARSE.calmWait = function (hits, now, o) {
    const recent = (hits || []).filter(t => now - t >= 0 && now - t <= o.windowMs);
    if (recent.length < o.min) return 0;
    return Math.min(o.maxMs, Math.max(0, o.quietMs - (now - Math.max.apply(null, recent))));
  };
  // what the route editor says around its lap line when the lap cannot be read (v0.34.23)
  PARSE.lapDiag = function (text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), i = t.indexOf('End:');
    return ' [form ' + (i >= 0 ? JSON.stringify(t.slice(Math.max(0, i - 60), i + 200)) : 'has no End line, last ' + JSON.stringify(t.slice(-200))) + ']';
  };
  // why a wanted buyer was not found in the stop list (v0.34.21): list size, the entries with the same name as the game shows them, and what was expected
  // v0.37.2: the entry may carry more after the kind (seen Dec 19: "... · pickup General cargo · 33.4 km as the crow flies")
  PARSE.isStop = (text, label) => (String(text || '').replace(/\s+/g, ' ').trim() + ' ').startsWith(label + ' ');
  PARSE.optionDiag = function (texts, name, expect) {
    const list = (texts || []).map(t => String(t || '').replace(/\s+/g, ' ').trim()), same = list.filter(t => t.includes(name));
    return ' [list ' + list.length + ', same name ' + same.length + (same.length ? ': ' + same.slice(0, 3).map(t => JSON.stringify(t.slice(0, 170))).join(' / ') : list.length ? ', head ' + JSON.stringify(list.slice(0, 2).map(t => t.slice(0, 70))) + ' tail ' + JSON.stringify(list.slice(-2).map(t => t.slice(0, 70))) : '') + (expect && !expect.plain ? '; expected km ' + expect.km + ' prices ' + JSON.stringify(expect.prices) : '') + ']';
  };
  // v0.34.33: the stop list's same-name candidates next to what was expected, in a line of its own that stays under the journal's 600 characters (PARSE.optionDiag put the expectation last and lost it
  // behind three 170-character entries: Dec 19 10:23 Quarry 1). Each candidate: km, its prices, and = same buyer by PARSE.sameBuyer, != shares a good at another price, - shares no good.
  PARSE.matchDiag = function (texts, name, expect, max = 560) {
    const money = pr => Object.keys(pr || {}).map(g => g + ' ' + pr[g]).join('/') || 'no price';
    const head = 'Routes: wanted ' + name + (expect && !expect.plain ? ' at ' + expect.km + ' km, ' + money(expect.prices) : '');
    const cands = (texts || []).map(t => PARSE.option(String(t || '').replace(/\s+/g, ' ').trim())).filter(o => o && o.name === name);
    const tag = o => !expect || expect.plain || !expect.prices ? '' : PARSE.sameBuyer({ name, prices: expect.prices }, o) ? '=' : Object.keys(o.prices || {}).some(g => g in expect.prices) ? '!=' : '-';
    let out = head + '; ' + cands.length + ' candidate' + (cands.length === 1 ? '' : 's');
    for (const o of cands) { const one = ' | ' + o.km + ' km ' + money(o.prices) + ' ' + tag(o); if ((out + one).length > max - 12) { out += ' | ...'; break; } out += one; }
    return out;
  };
  // v0.34.33: why the price of the carried good is missing from a stop row (null = it is there and above zero). The row can show some lines and not others (one buyers request per good, Dec 19),
  // and a missing price must never be read as EUR 0.00 (Dec 19 10:23 Route 37).
  PARSE.priceIssue = function (prices, good) {
    const p = prices && prices[good];
    if (typeof p === 'number' && isFinite(p) && p > 0) return null;
    const shown = Object.keys(prices || {});
    return 'no price for ' + good + ' (row showed ' + (shown.length ? shown.join(', ') : 'nothing') + ')';
  };
  // v0.34.33: the price in 'keeps its buyer': the carried good's own price, else the mix; '?' (never 0.00) when neither is above zero
  PARSE.keepPrice = function (prices, good, mix) {
    const own = prices && prices[good];
    if (typeof own === 'number' && isFinite(own) && own > 0) return PARSE.eur(own);
    return typeof mix === 'number' && isFinite(mix) && mix > 0 ? PARSE.eur(mix) + ' (mix, no own price)' : '?';
  };
  // journal text for a stop row without price lines (v0.34.20): the row's text (head and end if long) and the END of its cleaned HTML, where the price lines would be
  PARSE.diagRow = function (html, text, htmlMax = 700, textMax = 600) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), half = Math.floor(textMax / 2);
    return {
      text: t.length > textMax ? t.slice(0, half) + ' ... ' + t.slice(-half) : t,
      html: String(html || '').replace(/ (class|style|id|data-[a-z-]+)="[^"]*"/g, '').replace(/<(svg|path)[^>]*>[^<]*(<\/\1>)?/g, '').replace(/\s+/g, ' ').slice(-htmlMax),
    };
  };
  // EUR a day this route earns with a buyer: what it can move (production or vehicles, the smaller) minus driving
  function worth(buyer, lap, vehicles, unit, perHour, size = CARGO[unit].size) {
    const moved = Math.min(perHour, vehicles * size * 60 / lap) * 24;
    return { eur: moved * buyer.price - moved / size * 2 * buyer.km * WATCH.detour * WATCH.costPerKm[unit], moved: moved / 24 };
  }
  // the buyer the route uses now (matched on name, price and demand) against the others in the list
  function advise({ name, now, buyers, lap, vehicles, unit, perHour }) {
    const current = buyers.filter(b => b.name === name && b.price === now.price && b.demand === now.demand).sort((a, b) => a.km - b.km)[0];
    if (!current || !lap || !vehicles) return null;
    const mine = worth(current, lap, vehicles, unit, perHour), size = CARGO[unit].size;
    const others = buyers.filter(b => b !== current && b.free >= size).map(b => {
      const l = lap + 2 * (b.km - current.km) * WATCH.minPerKm;
      return { ...b, lap: l, ...worth(b, l, vehicles, unit, perHour) };
    }).sort((a, b) => b.eur - a.eur);
    const top = others[0], gain = top ? top.eur - mine.eur : 0;
    return { current, moved: mine.moved, better: top && gain >= Math.max(WATCH.minGain, mine.eur * WATCH.minShare) ? { ...top, gain } : null };
  }
  // what is wrong with a route or its building, from what is on screen anyway
  function warnings(route, building, info) {
    const w = [];
    if (route && route.paused) w.push('route paused');
    if (route && !route.vehicles) w.push('no vehicle on the route');
    if (info && !/^Running\b/i.test(info.status)) w.push(building + ': ' + info.status.slice(0, 60));
    for (const s of (info && info.stock) || []) if (s.have >= s.room * WATCH.fullAt) w.push(building + ': ' + s.good + ' stock ' + s.have + ' of ' + s.room + ' ' + s.unit);
    if (info && info.skillPoints) w.push(building + ': ' + info.skillPoints + ' skill point(s) unspent');
    return w;
  }
  // the active recipe of a production building: what goes in and comes out per hour, and what a hour of it costs
  PARSE.recipe = function (text) {
    const line = lines(text).find(l => /\d (t|pallets) of .+ every .*\d+ (min|h)\b/.test(l));
    if (!line) return null;
    const [head, tail] = line.split(/ every /), minutes = dur(tail.split(/ for /)[0]), cost = tail.match(/€([\d,]+(?:\.\d+)?)/);
    const amounts = s => [...s.matchAll(/([\d,]+(?:\.\d+)?) (t|pallets) of ([A-Z][a-z]+(?: [a-z]+)?)/g)].map(m => ({ good: m[3].replace(/ and$/, ''), unit: m[2], perHour: num(m[1]) * 60 / minutes }));
    const parts = head.split(/ ?(?:→|->) ?| becomes? /);
    return minutes ? { inputs: parts.length > 1 ? amounts(parts[0]) : [], outputs: amounts(parts[parts.length - 1]), cost: cost ? num(cost[1]) * 60 / minutes : 0 } : null;
  };
  // one entry of the route editor's "Add a stop" list that is a buyer: its name, distance and price per good
  PARSE.option = function (text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), m = t.match(/^(.+?) ?€([\d,.]+) ?for 1 (?:t|pallet)( of .+?)? ?buys (.+?) · ([\d.]+) km/);
    if (!m) return null;
    const prices = {};
    if (m[3]) for (const p of m[4].matchAll(/([A-Z][^,€]*?) €([\d,]+\.\d\d)/g)) prices[p[1].trim()] = num(p[2]); else prices[m[4].trim()] = num(m[2]);
    return { name: m[1], km: +m[5], prices };
  };
  // the stop list of an opened route, with what happens at each stop
  PARSE.stops = function (text) {
    const L = lines(text), i = L.findIndex(l => /^stops$/i.test(l)), found = [];
    for (let k = i + 1; i >= 0 && k < L.length && !/^vehicles$/i.test(L[k]); k++) { const m = L[k].match(/^\d+\. (.+)$/); if (m) found.push({ name: m[1], action: L[k + 1] || '' }); }
    return found;
  };
  // the vehicles of an opened route row: "Norrig Zugpferd #57" under VEHICLES
  PARSE.routeVehicles = function (text) {
    const L = lines(text), i = L.findIndex(l => /^vehicles$/i.test(l)), found = [];
    for (let k = i + 1; i >= 0 && k < L.length && !/^(Edit|Statistics)$/.test(L[k]); k++) { const m = L[k].match(/^(.+?) #(\d+)$/); if (m) found.push({ model: m[1], num: +m[2] }); }
    return found;
  };
  // an opened depot: vehicle places, trailer spaces, what it parks, and the link to its vehicle shop is read from the page
  PARSE.depotInfo = function (text) {
    const L = lines(text), v = L.map(l => l.match(/^Vehicles (\d+)\/(\d+)$/)).find(Boolean), t = L.map(l => l.match(/^Trailers (\d+)\/(\d+)$/)).find(Boolean), p = L.find(l => /^Parks: /.test(l));
    if (!v || !p) return null;
    return { used: +v[1], places: +v[2], free: +v[2] - +v[1], trailers: t ? +t[2] - +t[1] : 0, parks: p.replace(/^Parks: /, '').split(', ').map(x => x.replace(/ \(.*\)$/, '')) };
  };
  // the vehicle shop of one depot: free places and trailer spaces, and what each model costs
  PARSE.shop = function (text) {
    const L = lines(text), count = re => { const i = L.findIndex(l => re.test(l)), m = i >= 0 && String(L[i + 1]).match(/^(\d+) of (\d+)$/); return m ? { used: +m[1], places: +m[2] } : null; };
    const slots = count(/^VEHICLE SLOTS$/i), spaces = count(/^TRAILER SPACES$/i), models = [], make = /^(Velmar|Stoltra|Norrig|Grubner|[A-Z][a-z]+) [^#]+$/;
    let kind = '';
    for (let i = 0; i < L.length; i++) {
      if (L[i + 1] === 'LOAD' && i + 1 < L.length) { kind = L[i].replace(/ \(.*\)$/, ''); continue; }   // a class heading: "Box truck (7.5 t)", "Trailers"
      if (!kind || !make.test(L[i]) || /^(Parks|Depot|Vehicle|What|Back|Details|Buy)\b/.test(L[i])) continue;
      for (let k = 1; k <= 6 && i + k < L.length; k++) {
        const m = L[i + k].match(/^€([\d,]+\.\d\d)$/);
        if (!m) continue;
        const near = L.slice(i + 1, i + k), ld = near.map(x => x.match(/^(\d[\d,.]*) (t|pallets|TEU)$/)).find(Boolean), tier = near.map(x => x.match(/^(?:Pulls tier|Tier) (\d+)$/)).find(Boolean);
        models.push({ name: L[i], price: parseFloat(m[1].replace(/,/g, '')), kind, body: near[0] && !/^(\d|Pulls|Tier)/.test(near[0]) ? near[0] : '', load: ld ? parseFloat(ld[1].replace(/,/g, '')) : 0, unit: ld ? ld[2] : '', tier: tier ? +tier[1] : 0, pulls: near.some(x => /^Pulls tier/.test(x)) });
        i += k; break;
      }
    }
    return slots ? { slots, spaces, models } : null;
  };
  // ---------------- route manager (pure, unit-tested): where should each building's goods go?
  const GOODS = { Gravel: 't', Sand: 't', Limestone: 't', Concrete: 't', Grain: 't', Cement: 't', Flour: 'pallets', Logs: 't', Timber: 't' };
  // A rig is the set of vehicles that hauls one kind of goods (prices read in the vehicle shop, Dec 16). models: what may drive the route, best first.
  const RIGS = {
    tipper: { tractor: 'Norrig Zugpferd', trailer: 'Norrig Tipper trailer', tractorPrice: 9000, trailerPrice: 6000, parks: 'Semi tractor', size: 27, cost: 15000, models: ['Norrig Zugpferd', 'Stoltra Kiesel'], goods: ['Gravel', 'Sand', 'Limestone', 'Concrete', 'Grain', 'Cement'] },
    box: { tractor: 'Stoltra Cityliner', trailer: null, tractorPrice: 7500, trailerPrice: 0, parks: 'Box truck', size: 15, cost: 7500, models: ['Stoltra Cityliner'], goods: ['Flour'] },
    heavy: { tractor: 'Grubner Schwerzug', trailer: 'Grubner Low-loader', tractorPrice: 12000, trailerPrice: 9000, parks: 'Semi tractor', size: 35, cost: 21000, models: ['Grubner Schwerzug'], goods: ['Logs', 'Timber'] },
  };
  // a good the table does not know is carried like its unit says (t: tipper rig, pallets: box rig) once a recipe has shown the unit
  const UNIT_RIG = { t: 'tipper', pallets: 'box' };
  // v0.58.0: the game names the cargo of every good; one we have no rig for (liquid, refrigerated) is not carried, whatever its unit
  const CARGO_RIG = { bulk: 'tipper', general: 'box', heavy: 'heavy' }, CARGO_OF = {};
  const goodName = id => String(id).charAt(0).toUpperCase() + String(id).slice(1).replace(/_/g, ' ');
  const learnCargo = goods => { for (const [g, c] of Object.entries(goods || {})) if (c) CARGO_OF[goodName(g)] = c; };
  const rigOf = good => Object.keys(RIGS).find(k => RIGS[k].goods.includes(good)) || (good in CARGO_OF ? CARGO_RIG[CARGO_OF[good]] || null : (GOODS[good] && UNIT_RIG[GOODS[good]]) || null);
  const LOAD = { 'Stoltra Kiesel': 10, 'Norrig Zugpferd': 27, 'Stoltra Cityliner': 15, 'Grubner Schwerzug': 35 };
  const ROUTING = {
    everyMin: 60, minGain: 200, minShare: 0.05, minPerKm: 0.45, maxVehicles: 6, tries: 3, holdHours: 6, spareMin: 2000,
    feedShare: 0.74,                                   // a source that mostly feeds one factory gets a loop without a buyer
    loadMin: 5, perUnitSec: 20,                        // loading takes 5 min plus 20 s per unit (game text)
    depotFirst: [4, 6], cashReserve: 20000, buyPerPass: 4, buyPerDay: 12, soonMin: 2,   // rigs the button may buy itself (user, Dec 16)
    priceSettleMs: 800,                                // v0.34.30: after the first price line, how long to wait for the lines of the other goods (one buyers request per good: Dec 19 08:55 Quarry 1 read only Limestone of four)
    calmMin: 5, calmWindowMs: 5000, calmQuietMs: 2000, calmMaxMs: 8000,   // v0.34.31: 5 answers of 429 within 5 s = burst; an editor is opened (or reopened) only after 2 s without one, waiting at most 8 s
    listBurstHoldMs: 10000, listBurstCapMs: 16000,     // v0.34.32: an unpriced 'Add a stop' list during a burst of 429 answers waits until its size held 10 s, at most 16 s (quiet game: 6 s / 8 s as before)
    priceWaitMs: 1500,                                 // v0.34.29: how long the first read of a buyer's price lines waits before the editor is reopened (by hand they show within 0.2 s)
  };
  // Factories worth feeding: every input comes from our own buildings and the product sells for more than
  // the inputs and the recipe cost. price(good) = best price a buyer pays today.
  // v0.54.0: a good no buyer list names (grain at Farm 5) was valued at nothing, so processing it looked free; the prices our own routes are paid fill the gap
  function fillPrices(best, seen, now) {
    const out = { ...best };
    const paid = {};
    for (const e of Object.values(seen || {})) if (now - e.t < 864e5) for (const g in e.prices) paid[g] = Math.max(paid[g] || 0, e.prices[g]);
    for (const g in paid) if (!Object.keys(out).some(k => k.toLowerCase() === g.toLowerCase())) out[g] = paid[g];
    return out;
  }
  function chains(buildings, price) {
    const made = {};
    for (const b of buildings) for (const o of b.recipe.outputs) made[o.good] = (made[o.good] || 0) + o.perHour;
    const value = list => list.reduce((n, x) => n + x.perHour * (price(x.good) || 0), 0);
    return buildings.filter(b => b.recipe.inputs.length).map(b => {
      const { inputs, outputs, cost } = b.recipe, missing = inputs.filter(i => !made[i.good]).map(i => i.good);
      if (missing.length) return { name: b.name, feed: false, why: 'no own source for ' + missing.join(', ') };
      if (!outputs.every(o => price(o.good))) return { name: b.name, feed: false, why: 'no buyer price for what it makes' };
      const share = Math.min(1, ...inputs.map(i => made[i.good] / i.perHour)), gain = 24 * share * (value(outputs) - cost - value(inputs));
      return { name: b.name, feed: gain >= ROUTING.minGain, gain, why: gain >= ROUTING.minGain ? 'processing earns about EUR ' + gain.toFixed(0) + '/day more than selling the inputs' : 'selling the inputs directly is as good or better' };
    });
  }
  // the best price seen for each good: what this pass read replaces the saved figure, goods not read keep it
  function priceBook(saved, lists) {
    const seen = {};
    for (const list of lists) for (const buyer of list) for (const g in buyer.prices) seen[g] = Math.max(seen[g] || 0, buyer.prices[g]);
    return { ...saved, ...seen };
  }
  // share one source's hourly goods among the factories that still lack them; returns the ones it supplies
  // v0.58.2: source = its name. What an earlier route of the same source already brings away is remembered in got ('<source|good'), so a second route shares only the rest
  function allot(factories, goods, got, source) {
    const left = {}, gone = g => '<' + source + '|' + g;
    for (const g of goods) left[g.good] = (left[g.good] || 0) + g.perHour;
    if (source) for (const g in left) left[g] = Math.max(0, left[g] - (got[gone(g)] || 0));
    return factories.filter(f => {
      let takes = false;
      for (const i of f.recipe.inputs) {
        const k = f.name + i.good, q = Math.min(left[i.good] || 0, i.perHour - (got[k] || 0));
        if (q > 0.05) { got[k] = (got[k] || 0) + q; left[i.good] -= q; if (source) got[gone(i.good)] = (got[gone(i.good)] || 0) + q; takes = true; }
      }
      return takes;
    });
  }
  // what a buyer pays on average for a load of these goods (a good it does not buy counts as nothing)
  const mixPrice = (prices, goods) => goods.reduce((n, g) => n + g.perHour * (prices[g.good] || 0), 0) / goods.reduce((n, g) => n + g.perHour, 0);
  const rateOf = goods => goods.reduce((n, g) => n + g.perHour, 0);
  const valueOf = (buyer, goods, lap, vehicles, size) => worth({ price: mixPrice(buyer.prices, goods), km: buyer.km }, lap, vehicles, goods[0].unit, rateOf(goods), size).eur;
  const vehiclesFor = (goods, lap, size = CARGO[goods[0].unit].size) => Math.min(ROUTING.maxVehicles, Math.ceil(rateOf(goods) * lap / (60 * size) - 0.05));
  // most promising buyers first, with the lap guessed from the distance (the editor then gives the real one)
  function shortlist(buyers, goods, from, lap, vehicles) {
    const est = b => valueOf(b, goods, Math.max(10, lap + 2 * (b.km - from) * ROUTING.minPerKm), vehicles);
    return buyers.filter(b => mixPrice(b.prices, goods) > 0).map(b => ({ b, v: est(b) })).sort((a, b) => b.v - a.v).slice(0, ROUTING.tries).map(x => x.b);
  }
  // change an existing route only for a real gain
  const worthSwitching = (now, next) => next - now >= Math.max(ROUTING.minGain, now * ROUTING.minShare);
  // routes this feature may edit: collect at one of our buildings, maybe supply factories, sell at one buyer
  function manageable(stops, names) {
    return stops.length >= 2 && names.includes(stops[0].name) && /^Collect\b/.test(stops[0].action) && !/Supply|Sell/.test(stops[0].action)
      && stops.slice(1, -1).every(s => names.includes(s.name) && /^Supply\b/.test(s.action) && !/Collect|Sell/.test(s.action))
      && !names.includes(stops[stops.length - 1].name) && /^Sell\b/.test(stops[stops.length - 1].action);
  }
  // ---------------- v0.30.0: route shapes, rigs, buying (pure, unit-tested)
  // sell: source -> factories it feeds -> one buyer; feed: source -> factory, no buyer (the rest stays aboard);
  // chain: source -> factory that supplies and collects -> buyer of the product (logs -> sawmill -> timber)
  function shapeOfStops(stops, names) {
    if (manageable(stops, names)) return 'sell';
    if (stops.length < 2 || !names.includes(stops[0].name) || !/^Collect\b/.test(stops[0].action) || /Supply|Sell/.test(stops[0].action)) return null;
    const last = stops[stops.length - 1], at = n => names.includes(n);
    if (stops.slice(1).every(x => at(x.name) && /^Supply\b/.test(x.action) && !/Collect|Sell/.test(x.action))) return 'feed';
    if (stops.length === 3 && at(stops[1].name) && /Supply/.test(stops[1].action) && /Collect/.test(stops[1].action) && !/Sell/.test(stops[1].action)
      && !at(last.name) && /^Sell\b/.test(last.action) && !/Collect|Supply/.test(last.action)) return 'chain';
    return null;
  }
  const numberOf = name => { const m = String(name).match(/(\d+)$/); return m ? +m[1] : 0; };
  // factories with the source's own number first: the player builds them in pairs (Forestry 2 + Sawmill 2)
  // v0.53.0: the factory paired with this source (feedPairs: nearest) first; without positions, the same number first
  const pairFirst = (source, list, pairs) => {
    const rank = f => pairs && pairs[nameKey(f.name)] === nameKey(source.name) ? 2 : numberOf(f.name) === numberOf(source.name) ? 1 : 0;
    return list.slice().sort((a, b) => rank(b) - rank(a));
  };
  // a factory whose goods and product ride the same heavy rig is served by its source's chain route
  const chainable = f => f.recipe.inputs.length > 0 && f.recipe.inputs.every(i => rigOf(i.good) === 'heavy') && f.recipe.outputs.length === 1 && rigOf(f.recipe.outputs[0].good) === 'heavy';
  // which shape a source's route should have, given the factories the source feeds
  function shapeFor(goods, factories) {
    if (!factories.length) return { shape: 'sell' };
    const f = factories[0], rate = goods.reduce((n, g) => n + g.perHour, 0);
    const taken = f.recipe.inputs.filter(i => goods.some(g => g.good === i.good)).reduce((n, i) => n + i.perHour, 0);
    if (factories.length === 1 && chainable(f) && rigOf(goods[0].good) === 'heavy') return { shape: 'chain', factory: f };
    if (factories.length === 1 && taken >= ROUTING.feedShare * rate) return { shape: 'feed', factory: f };
    return { shape: 'sell' };
  }
  // EUR per unit of input the source hauls into this factory: its product, less the recipe, per unit that goes in
  function unitValue(f, price, goodsIn) {
    const inRate = f.recipe.inputs.filter(i => goodsIn.some(g => g.good === i.good)).reduce((n, i) => n + i.perHour, 0);
    const out = f.recipe.outputs.reduce((n, o) => n + o.perHour * (price(o.good) || 0), 0);
    return inRate > 0 ? (out - f.recipe.cost) / inRate : 0;
  }
  // a guess of one lap before the editor shows the real one: every stop loads or unloads, plus the driving
  const lapGuess = (size, ops, km) => ops * (ROUTING.loadMin + size * ROUTING.perUnitSec / 60) + 2 * km * ROUTING.minPerKm;
  // v0.52.0: maintenance and service add half again to the running cost (Profit and loss, Dec 19); a rig also costs about EUR 65 a day upkeep
  const WEAR = 1.5, RIG_UPKEEP = 65;
  // EUR a day one more vehicle of the rig earns: what it adds to the goods moved, times the value per unit, less driving
  function rigGain({ rate, lap, size, have, value, km, unit }) {
    const moved = n => Math.min(rate, n * size * 60 / lap) * 24, extra = moved(have + 1) - moved(have);
    return extra * value - extra / size * 2 * km * WATCH.detour * WATCH.costPerKm[unit] * WEAR;
  }
  // v0.57.0, growth first (user, Dec 22): an investment is judged by whether it can be used, not by how fast it pays back.
  // usable = the least share of what is paid for (added output, a rig's capacity) that must have somewhere to go
  const GROWTH = { usable: 0.5 };
  // share of one more rig's capacity that would be in use
  const rigUse = ({ rate, lap, size, have }) => { const one = size * 60 / lap, moved = n => Math.min(rate, n * one); return (moved(have + 1) - moved(have)) / one; };
  const rigWant = a => ({ perDay: rigGain(a), used: rigUse(a) });
  // may money be borrowed: only while the measured operating profit of a day covers a day's interest on everything then owed
  const borrowCovered = (profit, debt, borrow, rate) => profit > 0 && profit > ((debt || 0) + borrow) * (rate > 0 ? rate : FINANCE.rate);
  // null = the button may buy one more rig; otherwise why not
  function mayBuy({ cash, cost, perDay, used, boughtToday, boughtPass, loan = 0 }) {
    if (boughtPass >= ROUTING.buyPerPass) return 'at most ' + ROUTING.buyPerPass + ' rigs per check';
    if (boughtToday >= ROUTING.buyPerDay) return 'at most ' + ROUTING.buyPerDay + ' rigs a day';
    if (!(cash + loan - cost >= ROUTING.cashReserve)) return 'cash and loan room would leave less than EUR ' + ROUTING.cashReserve.toLocaleString('en-US');
    if (!(perDay > 0)) return 'it would not cover its own running costs';
    if (!(used >= GROWTH.usable)) return 'more than half of it would stand empty';
    return null;
  }
  // the depot that gets a new rig: parks the class, has a slot (and a trailer space), most free slots first
  // the ONLY purchase the script may click: the shop link, and "Buy for EUR x" when x is at most 10 % over the price the shop listed
  const allowedBuy = (text, price) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t === 'Buy vehicle') return true;
    const m = t.match(/^Buy for €([\d,]+(?:\.\d\d)?)$/);
    return !!m && price > 0 && parseFloat(m[1].replace(/,/g, '')) <= price * 1.1;
  };
  // v0.39.0 (user, Dec 19 2026): the only two upgrade buttons the script may press; the confirm only at about the planned price
  const allowedCapital = (text, cost) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (/^Upgrade to level [2-6]$/.test(t)) return true;
    const m = t.match(/^Build for €([\d,]+(?:\.\d\d)?)$/);
    return !!m && cost > 0 && parseFloat(m[1].replace(/,/g, '')) <= cost * 1.1;
  };
  // which free trailer in the coupling list carries this much ("Trailer #14 · 27 t")
  const trailerOption = (texts, size) => texts.findIndex(t => { const m = String(t).replace(/\s+/g, ' ').match(/^Trailer #\d+ · (\d+) t\b/); return m && +m[1] === size; });
  // v0.34.39: depots to try for a new goods route: those holding the bought rigs (ROUTING.depotFirst) first, the others after them in their own order. fixLoop/fixRoute still skip a depot with no free hauler of the chain's rig.
  const goodsDepots = depots => [...depots].sort((a, b) => (ROUTING.depotFirst.includes(b) - ROUTING.depotFirst.includes(a)) || (ROUTING.depotFirst.includes(a) && ROUTING.depotFirst.includes(b) ? ROUTING.depotFirst.indexOf(a) - ROUTING.depotFirst.indexOf(b) : 0));
  // v0.35.3 (pure, unit-tested): rank the freight depots a goods route may use by what the snapshot says: idle rigs (tractor or box truck, not on a job, not reserved) first, then free slots, then free trailer room, then the old order (goodsDepots). Depots under construction or not in the list are left out; with no usable snapshot the old order is returned unchanged.
  const rankDepots = (depotsData, numbers, fallback) => {
    const old = fallback(numbers), d = depotsData && depotsData.depots;
    if (!Array.isArray(d)) return old;
    const info = {};
    for (const x of d) if (x.mode === 'freight' && !x.construction) info[x.number] = { idle: x.vehicles.filter(v => !v.onJob && !v.reserved && !v.inService && (v.tractor ? v.trailer : true)).length, free: x.free, room: x.trailerRoom };
    const ok = old.filter(n => info[n]);
    if (!ok.length) return old;
    return ok.sort((a, b) => info[b].idle - info[a].idle || info[b].free - info[a].free || info[b].room - info[a].room || old.indexOf(a) - old.indexOf(b)).concat(old.filter(n => !info[n]));
  };
  const pickDepot = (depots, rig) => depots.filter(d => d.parks.includes(rig.parks) && d.free >= 1 && (!rig.trailer || d.trailers >= 1)).sort((a, b) => b.free - a.free || a.n - b.n)[0] || null;

  // ---------------- advisor (pure, unit-tested): where should the money go next? Spending money stays a recommendation.
  const num = s => parseFloat(String(s).replace(/,/g, ''));
  // the level-2 table of a building: cost, batch and upkeep now and after
  PARSE.upgrade = function (text) {
    const t = String(text || ''), cost = t.match(/Costs €([\d,.]+) and takes (\d+ h)/), batch = t.match(/Batch per cycle\s+(\d+)%\s+(\d+)%/), up = t.match(/Upkeep per day\s+€([\d,]+)\s+€([\d,]+)/);
    return cost && batch && up ? { cost: num(cost[1]), takes: cost[2], batch: num(batch[2]) / num(batch[1]) - 1, upkeep: num(up[2]) - num(up[1]) } : null;
  };
  // ---------------- advisor actions (user, Dec 13): learn free skill points, sell a nearly full stock (pure, unit-tested)
  // v0.58.0: only the depot, bus depot and HQ trees; production buildings are judged from the game's own tree data (skillLook).
  // Orders follow docs/game-plan.md and docs/skills.md. Skills whose drawback cancels the gain are left out.
  const SKILL_ORDER = {
    depot: ['Crew briefing', 'Pallet jacks', 'Loading lanes', 'Dispatch desk', 'Long bay row', 'Diesel contract', 'Yard lease', 'Night shift', 'Mega yard', 'Tidy yard', 'Eco driving', 'Fleet tuning', 'Tyre service', 'Quick checks', 'Kerb markings', 'Trailer yard', 'Bulk supplies', 'Grease pit', 'Spare parts shelf', 'Workshop crew', 'Coupling drill'],
    bus: ['Depot routine', 'Quick doors', 'All-door boarding', 'Fuel cards', 'Lean overheads', 'Workshop shifts', 'Wide yard', 'Dense network', 'Rush-hour timetable'],
    hq: ['Customer desk', 'Franchise network', 'Treasury', 'Shift planning'],
  };
  // only a truck depot has its branch fixed by the plan (Heavy haul); elsewhere picking one is left to the user
  const PICKS_BRANCH = { depot: true };
  // labels: the tree's nodes, "Night shift, short of points" / "Long bay row, can be learned, picks a branch"
  function nextSkill(kind, labels) {
    const nodes = labels.map(l => String(l).match(/^(.+?), (learned|can be learned|locked|closed|short of points)(, picks a branch)?$/)).filter(Boolean);
    for (const name of SKILL_ORDER[kind] || []) {
      const n = nodes.find(m => m[1] === name);
      if (!n || !/^(can be learned|short of points)$/.test(n[2]) || (n[3] && !PICKS_BRANCH[kind])) continue;
      return n[2] === 'can be learned' ? { learn: name } : { save: name };   // save: do not spend on something further down
    }
    return null;
  }
  // v0.54.0: a fingerprint per kind, so that only the trees whose plan changed are opened again
  const planPrints = order => Object.fromEntries(Object.entries(order).map(([k, v]) => [k, v.join('|')]));
  const kindOfName = name => /^Bus depot/i.test(name) ? 'bus' : /^Depot/i.test(name) ? 'depot' : name === 'HQ' ? 'hq' : 'production';
  function keptAfter(kept, before, now) {
    return Object.fromEntries(Object.entries(kept).filter(([name]) => { const k = kindOfName(name); return k in now && (!before || before[k] === now[k]); }));
  }
  PARSE.points = function (text) { const m = String(text || '').match(/(\d+) (?:skill )?points? to spend/); return m ? +m[1] : null; };
  // market (user, Dec 13): the route lives off new production, so all above a small cushion is listed at the top price.
  // Listed units are locked until sold; buyers may take any part; a lot under minLot would waste one of the 5 places.
  const SELL = { cushion: 30, minLot: 20, maxListings: 5 };
  function listAmount(free, min = 10) {
    const amount = Math.floor(free - SELL.cushion);
    return amount >= Math.max(min, SELL.minLot) ? amount : 0;
  }
  // the "List goods" form: how much is free and the highest price the game allows
  PARSE.listForm = function (text) {
    const t = String(text || '').replace(/\s+/g, ' '), units = t.match(/At least ([\d,]+), at most ([\d,]+) units/), price = t.match(/between €([\d,]+\.\d\d) and €([\d,]+\.\d\d)/);
    return units && price ? { min: num(units[1]), free: num(units[2]), top: num(price[2]) } : null;
  };
  PARSE.openListings = text => (String(text || '').match(/Open: [\d,]+ left/g) || []).length;
  // "Depot 1 · level 3 · 10/11" (trucks / places) and the same for bus depots
  PARSE.depots = function (text) {
    const list = re => lines(text).map(l => l.match(re)).filter(Boolean).map(m => ({ level: +m[1], used: +m[2], places: +m[3] }));
    return { truck: list(/^Depot \d+ · level (\d+) · (\d+)\/(\d+)$/), bus: list(/^Bus depot \d+ · level (\d+) · (\d+)\/(\d+)$/) };
  };
  // the page header: "BALANCE €8,761.68 ... LEVEL 13"
  PARSE.header = function (text) {
    const t = String(text || ''), b = t.match(/BALANCE\s+(-?€[\d,.]+)/i), l = t.match(/LEVEL\s+(\d+)/i);
    return b ? { cash: money(b[1]), level: l ? +l[1] : 0 } : null;
  };
  PARSE.bank = function (text) {
    const t = String(text || ''), open = t.match(/Open loans\s+-?€([\d,.]+)/), free = t.match(/Available to borrow\s+€([\d,.]+)/), rate = t.match(/at ([\d.]+)% a day/);
    return open ? { open: num(open[1]), available: free ? num(free[1]) : 0, rate: (rate ? +rate[1] : 1.5) / 100 } : null;
  };
  // one row of the Bank page's loan table: Loan N, date, borrowed, remaining, rate, interest a day, interest paid
  PARSE.loan = function (row) {
    const c = String(row || '').split('\t').map(x => x.trim()), n = c[0] && c[0].match(/^Loan (\d+)$/);
    return n && c.length >= 7 ? { n: +n[1], remaining: num(c[3].replace('€', '')), rate: parseFloat(c[4]) / 100, perDay: num(c[5].replace('€', '')), paid: num(c[6].replace('€', '')) } : null;
  };
  // Profit and loss as a table (tab separated), last column = today, the one before = yesterday
  // v0.43.0: the Vehicles table of /play/fleet, one entry per vehicle: what it earned, cost and drove in the chosen period
  PARSE.fleetStats = function (text) {
    const t = String(text || '').replace(/\s+/g, ' '), out = [];
    const num = s => s === '–' ? 0 : parseFloat(s.replace(/[^\d.-]/g, '')), cash = '([+-]?€[\\d,.]+|–)', km = '([\\d,.]+ km|–)';
    const parts = t.split(/(?=(?:Stoltra|Norrig|Grubner|Velmar|Kiesel)[^#€%]{0,30}#\d+)/);
    const row = new RegExp('^(.+?) #(\\d+) (RESERVED )?.*?(\\d+)% .*?' + [cash, cash, cash, cash, cash, km, km, '([\\d.]+%|–)'].join(' '));
    for (const p of parts) {
      const m = p.match(row);
      if (m) out.push({ model: m[1], num: +m[2], reserved: !!m[3], condition: +m[4], revenue: num(m[5]), penalties: num(m[6]), costs: num(m[7]), profit: num(m[8]), loadedKm: num(m[10]), emptyKm: num(m[11]), used: num(m[12]) });
    }
    return out.length ? out : null;
  };
  PARSE.pnl = function (text) {
    const day = () => ({}), out = { yesterday: day(), today: day() };
    for (const line of String(text || '').split('\n')) {
      const c = line.split('\t').map(x => x.trim()); if (c.length < 3 || !c[0]) continue;
      const v = x => x === '–' ? 0 : money(x.replace('+', ''));
      const y = v(c[c.length - 2]), t = v(c[c.length - 1]);
      if (y !== null && t !== null) { out.yesterday[c[0]] = y; out.today[c[0]] = t; }
    }
    return 'Operating profit' in out.today ? out : null;
  };
  // v0.45.0: the Routes statistics table. Row: name line, mode line, then the cells revenue, goods sales, costs, profit, per km, loaded, empty, utilization, fill, fulfilment, interval
  const cashNum = x => { const m = String(x || '').match(/([+-]?)€([\d,]+(?:\.\d+)?)/); return m ? (m[1] === '-' ? -1 : 1) * parseFloat(m[2].replace(/,/g, '')) : 0; };
  PARSE.routeStats = function (text) {
    const out = [];
    for (const m of String(text || '').replace(/\r/g, '').matchAll(/^([^\t\n]+)\n[^\t\n]+\n\t([^\n]*)$/gm)) {
      const c = m[2].split('\t'); if (c.length < 11 || !/€|–/.test(c[0])) continue;
      const n = m[1].match(/(?:Route|Line) (\d+)/);
      out.push({ name: m[1].trim(), bus: / Line \d+$/.test(m[1]), number: n ? +n[1] : null, revenue: cashNum(c[0]), sales: cashNum(c[1]), costs: -cashNum(c[2]), profit: cashNum(c[3]), fill: parseFloat(c[8]) || 0, missed: +(c[10].match(/^(\d+) of \d+ missed/) || [])[1] || 0 });
    }
    return out.length ? out : null;
  };
  // v0.45.0: the Production statistics table, one row per building. Costs are positive numbers; hours out of the period
  const spanHours = x => !x ? 0 : [['h', 1], ['min', 1 / 60], ['s', 1 / 3600]].reduce((n, [u, f]) => n + (+(x.match(new RegExp('(\\d+) ' + u + '\\b')) || [])[1] || 0) * f, 0);
  PARSE.productionStats = function (text) {
    const t = String(text || '').replace(/\r/g, ''), at = t.indexOf('BUILDING\tSALES'); if (at < 0) return null;
    const out = [];
    for (const row of t.slice(t.indexOf('\n', at) + 1).split(/\n(?=[^\n\t]+ \d+\t)/)) {
      const c = row.split('\t'); if (c.length < 9 || !/^\s*[^\n]+ \d+\s*$/.test(c[0])) continue;
      const between = c.slice(8).join(' '), worth = re => [...between.matchAll(re)].reduce((n, m) => n + parseFloat(m[1].replace(/,/g, '')), 0);
      out.push({ name: c[0].trim(), sales: cashNum(c[1]), costs: -cashNum(c[2]), investments: -cashNum(c[4]), made: !/Nothing made/.test(c[5]), used: parseFloat(c[6]) || 0,
        starvedH: +spanHours((c[7].match(/Waiting for inputs ([^\n]*)/) || [])[1]).toFixed(1), blockedH: +spanHours((c[7].match(/Output full ([^\n]*)/) || [])[1]).toFixed(1),
        received: worth(/received · worth €([\d,.]+)/g), passed: worth(/passed on · worth €([\d,.]+)/g) });
    }
    return out.length ? out : null;
  };
  // an opened depot: one-off offer slots used/limit, and what the next level brings
  PARSE.depotOffers = function (text) {
    const t = String(text || ''), now = t.match(/ONE-OFF[\s\S]*?Open offers\s+(\d+)\/(\d+)/i), next = t.match(/Open offers\s+\d+\s+\d+\s+\+(\d+)/);
    return now ? { open: +now[1], max: +now[2], more: next ? +next[1] : 0 } : null;
  };
  // samples are [time, idle box trucks, idle tippers, open box offers, open bulk offers]
  function idleShare(samples, now) {
    const s = (samples || []).filter(x => now - x[0] < 864e5);
    const share = i => s.length ? s.filter(x => x[i] > 0).length / s.length : 0;
    // offers left over while every truck of that kind was busy: the work an extra truck would have had
    const left = (i, o) => { const busy = s.filter(x => x[i] === 0 && x.length > o); return busy.length ? busy.reduce((n, x) => n + x[o], 0) / busy.length : 0; };
    return { samples: s.length, pallets: share(1), t: share(2), waiting: { pallets: left(1, 3), t: left(2, 4) } };
  }
  // list prices read Dec 12 2026 (docs/economy.md); land is what a quarry spot cost
  const PRICE = { boxTruck: 7500, boxUpkeep: 25, tipper: 12000, tipperUpkeep: 40, busStop: 15000, bus: 15000, depot: 30000 };
  // a quarry as it comes, without level or skills: skill points belong to the building that earned them
  const ADVISE = { minSamples: 45, idleNo: 0.3, idleYes: 0.1, marginalTruck: 0.5, clearly: 1.5 };
  // Would more tippers earn? From the bulk offers seen: typical profit of one tipper load x loads a day, and how
  // many tippers the offers coming in could keep busy. costPerKm = running 0.65 + maintenance 0.18 + wear 0.16;
  // counted = share of offers and earnings believed (approach, waiting, offers that do not fit).
  const BULK = { hours: 12, lifeMin: 45, approachKm: 25, costPerKm: 1, kmPerMin: 5, spareMin: 8, counted: 0.5, minOffers: 10 };
  const tippersFor = o => Math.ceil(o.units / CARGO.t.size);
  const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };
  function bulkValue(pool, perHour) {
    const good = pool.map(o => {
      const trucks = tippersFor(o), km = o.km + BULK.approachKm, min = 2 * (5 + Math.min(o.units, CARGO.t.size)) * 0.6 + km / BULK.kmPerMin;
      return { trucks, min, each: (o.pay - trucks * km * BULK.costPerKm) / trucks, ok: trucks <= CARGO.t.maxTrucks && min + BULK.spareMin <= o.deadline };
    }).filter(j => j.ok && j.each > 0);
    const each = median(good.map(j => j.each)), min = median(good.map(j => j.min));
    return {
      each, min,
      perDay: min ? each * BULK.hours * 60 / min * BULK.counted : 0,                                  // one tipper
      busy: pool.length ? Math.max(0, perHour) * good.reduce((n, j) => n + j.trucks * j.min / 60, 0) / pool.length * BULK.counted : 0,   // tippers the offers feed
    };
  }
  function recommend(f) {
    const eur = n => 'EUR ' + Math.round(n).toLocaleString('en-US');
    const rate = f.loans ? f.loans.rate : 0.015, perHour = Math.max(0, f.incomePerHour || 0), options = [];
    // verdict: yes = worth it, no = not worth it, wait = cannot tell or something is missing
    const add = (name, verdict, why, cost, perDay, sure) => options.push({ name, verdict, why, cost: cost || 0, perDay: perDay || 0, pct: cost && perDay > 0 ? perDay / cost : 0, sure: sure || '' });

    const trucks = f.depots.truck.reduce((n, d) => n + d.used, 0), places = f.depots.truck.reduce((n, d) => n + d.places - d.used, 0);
    const truckDay = trucks && f.contractNet > 0 ? f.contractNet / trucks * ADVISE.marginalTruck : 0;
    for (const [name, unit, price, upkeep] of [['Box truck', 'pallets', PRICE.boxTruck, PRICE.boxUpkeep]]) {
      const i = f.idle, gain = truckDay - upkeep, pct = Math.round(i[unit] * 100) + ' %';
      if (places <= 0) add(name, 'wait', 'no free depot place', price);
      else if (i.samples < ADVISE.minSamples) add(name, 'wait', 'still watching how often your trucks stand idle (' + i.samples + ' of ' + ADVISE.minSamples + ' checks; keep jobs on)', price);
      else if (i[unit] > ADVISE.idleNo) add(name, 'no', 'you already have one idle with no job ' + pct + ' of the time: you lack offers, not trucks', price);
      else if (((i.waiting || {})[unit] || 0) < 1) add(name, 'wait', 'your trucks are busy, but hardly any offer is left over for another one', price);
      else if (!truckDay) add(name, 'wait', 'no full day of contract income yet', price);
      else add(name, i[unit] < ADVISE.idleYes ? 'yes' : 'wait', 'about ' + Math.round(i.waiting[unit]) + ' offer(s) left over while all were busy, idle only ' + pct + '; counted at half of your average truck yesterday', price, gain, 'rough');
    }

    // tippers are judged on the bulk offers themselves: they pay far more than an average truck, and big loads need several at once
    const b2 = f.bulk, have = b2 ? b2.tippers : null;
    if (places <= 0) add('Tipper', 'wait', 'no free depot place', PRICE.tipper);
    else if (have === null || have === undefined) add('Tipper', 'wait', 'your tippers are not counted yet (keep jobs on)', PRICE.tipper);
    else if (b2.pool.length < BULK.minOffers || !(b2.perHour > 0)) add('Tipper', 'wait', 'still collecting bulk offers (' + b2.pool.length + ' of ' + BULK.minOffers + '; keep jobs on)', PRICE.tipper);
    else {
      const v = bulkValue(b2.pool, b2.perHour), room = Math.max(0, Math.min(places, Math.floor(v.busy - have))), now = f.offers && f.offers.now;
      const gain = v.perDay * Math.min(1, Math.max(0, v.busy - have)) - PRICE.tipperUpkeep;
      const big = b2.pool.filter(o => tippersFor(o) > have && tippersFor(o) <= CARGO.t.maxTrucks).length;
      let why = 'a tipper load brings about ' + eur(v.each) + ' in ' + Math.round(v.min) + ' min (' + b2.pool.length + ' bulk offers seen, ' + Math.round(b2.perHour) + ' new/h); the offers could keep about ' + Math.floor(v.busy) + ' busy, you have ' + have + ' for jobs';
      if (room > 1) why += ': buy one, then watch (room for ' + room + ')';
      if (big) why += '; ' + big + ' offer(s) need more tippers at once than you have';
      if (now && now.t > now.pallets) why += '; bulk fills ' + now.t + ' of ' + (now.t + now.pallets) + ' open offers, taking more makes room for box jobs';
      const mostlyIdle = f.idle.samples >= ADVISE.minSamples && f.idle.t > 0.5, pays = gain / PRICE.tipper > rate * ADVISE.clearly;
      add('Tipper', mostlyIdle || !pays ? 'no' : 'yes', mostlyIdle ? 'a tipper already waits more than half the time' : !pays ? 'the bulk offers would not keep another one busy enough' : why, PRICE.tipper, gain, 'estimate');
    }

    for (const p of f.production) {
      const u = p.info.upgrade; if (!u || !p.price || !p.info.makes) continue;
      const running = (p.info.recipe && p.info.recipe.cost) || 0;   // EUR an hour, as the building shows it now
      const gain = (p.info.makes.perHour * p.price - running) * 24 * u.batch - u.upkeep;
      add(p.name + ' level 2', gain / u.cost > rate * ADVISE.clearly ? 'yes' : 'no', gain / u.cost > rate * ADVISE.clearly ? 'clearly beats the loan interest' : 'about ' + (gain / u.cost * 100).toFixed(1) + ' % a day, too close to the loan interest', u.cost, gain, 'estimate');
    }

    // offers: each depot has its own slots, all cargo types share them, untaken ones block a slot until they expire
    const o = f.offers || { depots: [], now: { pallets: 0, t: 0 }, perHour: null }, more = o.depots.reduce((n, d) => n + d.more, 0);
    const starved = f.idle.samples >= ADVISE.minSamples && f.idle.pallets > ADVISE.idleNo, clogged = o.now.t >= 5 && o.now.t > 2 * o.now.pallets;
    const slotWhy = clogged ? 'first clear the list: ' + o.now.t + ' of ' + (o.now.t + o.now.pallets) + ' open offers are bulk, which more tippers would take' : 'your box trucks wait for work';
    add('Depot level 4', places <= 0 ? 'yes' : starved ? 'wait' : 'no', (places <= 0 ? 'all truck places are used; ' : places + ' truck place(s) still free; ') + 'adds 2 places and ' + (more && o.depots.length ? more / o.depots.length : 3) + ' offer slots per depot' + (starved ? '; ' + slotWhy : ''), PRICE.depot);
    add('New depot', starved ? 'wait' : 'no', 'brings its own offer list (size at level 1 not seen yet)' + (starved ? '; ' + slotWhy : (f.idle.samples < ADVISE.minSamples ? '; judged once idle times are known' : '; not needed while offers are left over')));

    const b = f.bus, pays = b && b.fareYesterday > b.upkeep * 2;
    if (b) {
      const why = b.fareYesterday ? 'yesterday: fares ' + eur(b.fareYesterday) + ' against ' + eur(b.upkeep) + '/day upkeep' : 'no full day of fares yet; upkeep is ' + eur(b.upkeep) + '/day';
      add('Another bus stop', pays ? 'wait' : 'no', why + (pays ? '; check the line first' : ''), PRICE.busStop);
      add('Another bus', pays ? 'wait' : 'no', why, PRICE.bus);
      const free = f.depots.bus.reduce((n, d) => n + d.places - d.used, 0);
      if (free > 0) add('Bus depot level up', 'no', free + ' bus place(s) still free');
    }

    const worthIt = o => o.verdict === 'yes' && o.pct > rate * ADVISE.clearly;
    const rank = { yes: 0, wait: 1, no: 2 };
    options.sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.pct - a.pct);
    for (const o of options) {
      o.days = o.pct ? o.cost / o.perDay : null;
      o.hours = o.cost > f.cash ? (perHour ? (o.cost - f.cash) / perHour : null) : 0;
    }
    const best = options.find(worthIt), free = f.findings;
    const next = best ? best.name + (best.hours === 0 ? ': you can afford it now' : best.hours === null ? ': save for it' : ': save about ' + Math.ceil(best.hours) + ' h') + ' (pays back in ~' + Math.max(1, Math.round(best.days)) + ' day(s))'
      : 'Nothing clearly pays right now';
    const facts = ['cash ' + eur(f.cash), 'company level ' + f.level, 'earning about ' + eur(perHour) + '/h (yesterday)',
      f.loans ? 'loans ' + eur(f.loans.open) : 'loans not read', trucks + ' trucks, ' + places + ' free place(s)',
      o.depots.length ? 'offer slots: ' + o.depots.map(d => 'depot ' + d.n + ' has ' + d.max).join(', ') : 'offer slots not read',
      'open now: ' + o.now.pallets + ' box, ' + o.now.t + ' bulk offers',
      o.perHour ? 'new per hour: ' + o.perHour.pallets.toFixed(0) + ' box, ' + o.perHour.t.toFixed(0) + ' bulk' : 'new offers per hour: still counting',
      ...(f.bulk && f.bulk.pool.length ? [f.bulk.pool.length + ' bulk offers seen: ' + [1, 2, 3, 4].map(n => f.bulk.pool.filter(x => tippersFor(x) === n).length).join('/') + ' need 1/2/3/4 tippers; ' + (f.bulk.tippers === null || f.bulk.tippers === undefined ? '?' : f.bulk.tippers) + ' tippers free for jobs'] : []),
      'more slots come from: depot level 4 (+3), a new depot, offer skills (depot Dispatch/Courier desk, HQ Customer desk, +1 each)',
      'idle with no job: box ' + Math.round(f.idle.pallets * 100) + ' %, tipper ' + Math.round(f.idle.t * 100) + ' % (' + f.idle.samples + ' checks)',
      ...f.production.map(p => p.name + ' L' + p.level + (p.price ? ', sells at ' + p.price.toFixed(2) : ''))];
    return { next, doNow: free, options, facts };
  }
  // new offers per hour from [time, unit] arrivals; needs half an hour of watching
  function arrivalRate(list, since, now) {
    const from = Math.max(since || now, now - 864e5), hours = (now - from) / 36e5;
    if (hours < 0.5) return null;
    const n = unit => (list || []).filter(x => x[0] >= from && x[1] === unit).length / hours;
    return { pallets: n('pallets'), t: n('t') };
  }
  // ---------------- follow-ups (pure, unit-tested): a busy truck takes the next job straight from its drop-off
  // The page's own answer to "which vehicles" for one offer (read when the game loads it, never requested by us)
  PARSE.vehicles = function (j, now = Date.now()) {
    const e = j && j.estimate, list = j && j.vehicles;
    if (!e || !Array.isArray(list) || !(e.amount > 0 && e.deadlineSeconds > 0 && e.driveSeconds >= 0)) return null;
    const trucks = [], routed = list.some(x => x && Array.isArray(x.routes) && x.routes.length > 0);
    for (const x of list) {
      const v = x && x.vehicle;
      if (!v || x.dispatchable !== true || !(x.etaSeconds >= 0) || !(x.capacity > 0) || !x.handling || !(x.handling.seconds >= 0)) continue;
      // a truck on a route says when that route next leaves and how long until the truck would be home after this job
      const routes = Array.isArray(x.routes) ? x.routes : [];
      const leaves = [x.nextDepartureAt, ...routes.map(r => r && r.nextDepartureAt)].filter(Boolean).map(t => Date.parse(t) || 0);   // unreadable = now
      trucks.push({ num: v.number, capacity: x.capacity, eta: x.etaSeconds, handling: x.handling.seconds, busy: !!(v.onJob || x.returning),
        queued: !!(x.followUp && x.followUp.freeInSeconds > 0), onRoute: routes.length > 0, departIn: leaves.length ? (Math.min(...leaves) - now) / 1000 : null,
        back: x.backInSeconds >= 0 ? x.backInSeconds : null,
        freeIn: (x.followUp && x.followUp.freeInSeconds) || 0, condition: v.conditionBp / 100, blocked: !!(v.reserved || v.inService || v.mayBreakDown),
        model: v.model && v.model.id, cat: (v.cargoCategory && v.cargoCategory.id) || (v.trailer && v.trailer.cargoCategory && v.trailer.cargoCategory.id) || '' });
    }
    // every vehicle the game listed for this offer, fitting or not, with its reason: the game's own word on what may carry this cargo
    const all = list.filter(x => x && x.vehicle).map(x => ({ num: x.vehicle.number, ok: x.dispatchable === true, reason: x.reason || '', needs: (x.needsBody && x.needsBody.id) || '', cap: x.capacity || 0 }));
    // the game's own calculation of the offer (what the Calculation block shows): no need to open its Pay and Deadline toggles
    const c = e.costs, calc = c && c.profitCents !== undefined && e.totalSeconds > 0 ? { totalKm: c.metres / 1000, cost: c.totalCents / 100, profit: c.profitCents / 100, spare: (e.deadlineSeconds - e.totalSeconds) / 60, delivery: e.totalSeconds / 60, vehicles: (c.vehicles || []).length || 1, verdict: e.verdict || '' } : null;
    return { amount: e.amount, deadline: e.deadlineSeconds, drive: e.driveSeconds, routed, trucks, all, calc };
  };
  // one truck row of the "Which vehicles?" list: "Stoltra Kiesel #24 / FOLLOW-UP / 21 min 40 s / Condition 97%"
  PARSE.pickRow = function (text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), m = t.match(/#(\d+)\b/);
    if (!m) return null;
    const after = t.slice(m.index + m[0].length).split(/Condition/i)[0];
    return { num: +m[1], followUp: /follow-up\b/i.test(t), eta: dur(after) === null ? null : Math.round(dur(after) * 60), condition: PARSE.condition(t) };
  };
  const FOLLOW = { marginSec: 600, lateMarginSec: 120, minCondition: 45, minProfit: 100, costPerKm: { t: 0.75 }, kmPerMin: 5, slowKmPerMin: 4, everySec: 60, againMin: 5, offMin: 60 };
  const finishOf = (t, drive) => t.eta + 2 * t.handling + drive;
  // with no truck free at all the game reports a driving time of 0: then work it out from the distance, on slow roads
  const driveOf = (info, km) => info.drive > 0 ? info.drive : Math.round(km / FOLLOW.slowKmPerMin * 60);
  // ---- night routes, truck by truck: may it take a job and still make its route's next departure?
  const ROUTE = { marginSec: 600, spareSec: 480, minCondition: 40, unknownAwaySec: 7200 };
  const missesRoute = t => t.departIn !== null && (t.back === null || t.back + ROUTE.marginSec > t.departIn);
  // the trucks free now that can take the job. ok: they cover it. route: only route departures stand in the way
  function freeFit(info, maxTrucks, km) {
    const drive = driveOf(info, km), room = list => [...list].sort((a, b) => b.capacity - a.capacity).slice(0, maxTrucks).reduce((n, t) => n + t.capacity, 0);
    const able = info.trucks.filter(t => !t.queued && !t.blocked && t.condition >= ROUTE.minCondition && finishOf(t, drive) + ROUTE.spareSec <= info.deadline);
    const ok = room(able.filter(t => !missesRoute(t))) >= info.amount;
    return { ok, route: !ok && room(able) >= info.amount };
  }
  // until when a truck sent now is out, for the night planner (route trucks: the game's own figure)
  const awaySec = (t, info, km) => t.back !== null ? t.back : finishOf(t, driveOf(info, km)) + Math.round(km / FOLLOW.slowKmPerMin * 60) + ROUTE.marginSec;
  // is it still out when tonight's first departure is due (or now, during the night)?
  const outTonight = (until, now, minutes) => until > now + (minutes >= NIGHT.first && minutes < NIGHT.end ? 0 : (NIGHT.first - minutes + 1440) % 1440) * 60000;
  // trucks that would be there in time: free ones first, then the busy ones that get there soonest
  function followReady(info, km) {
    const drive = driveOf(info, km);
    return info.trucks.filter(t => !t.blocked && t.condition >= FOLLOW.minCondition && finishOf(t, drive) + FOLLOW.marginSec <= info.deadline
      && !missesRoute(t) && !(t.onRoute && t.departIn === null))
      .sort((a, b) => (a.busy - b.busy) || (a.eta - b.eta));
  }
  // which offer is worth a look: minutes left for a busy truck to get there, 12 less for every truck needed
  const followRoom = (o, size) => o.deadline - 2 * (5 + Math.min(o.units, size)) * 0.6 - o.km / FOLLOW.kmPerMin - FOLLOW.marginSec / 60 - 12 * Math.ceil(o.units / size);
  // hopeful ones first (by pay per truck), the rest by how little is missing
  function followOrder(list, size) {
    const each = o => o.pay / Math.ceil(o.units / size);
    return [...list].sort((a, b) => {
      const x = followRoom(a, size), y = followRoom(b, size);
      return (y > 0) - (x > 0) || (x > 0 ? each(b) - each(a) : y - x);
    });
  }
  // ---------------- journal (pure): what happened while nobody was looking. Kept in the browser, the panel only holds 12 lines
  const JOURNAL = { max: 500, looks: 1000, quiet: /^(Jobs: (checking|follow-up\?|no follow-up|All trucks|\d+ truck)|Going to|Paused|Recurring: checking|Advisor: checking|Gate:)/ };
  function addEvent(list, t, msg, extra) {
    const last = list[list.length - 1];
    if (!extra && last && last.msg === msg) return list;
    return list.concat(Object.assign({ t, msg }, extra)).slice(-JOURNAL.max);
  }
  // the loop notes the time while a button is on; minutes it stood still (0 = none worth telling)
  const BEAT = { everyMs: 30000, gapMs: 10 * 60000 };
  const awayMinutes = (last, now) => last && now - last > BEAT.gapMs ? Math.round((now - last) / 60000) : 0;
  // looks: [time, why no follow-up came of it: 'late', 'pay', 'unread', or 'sent']
  function journalSummary(list, looks, now, hours = 12) {
    const from = now - hours * 36e5, mine = list.filter(e => e.t >= from), sent = mine.filter(e => e.pay !== undefined);
    const tally = { sent: 0, late: 0, pay: 0, unread: 0 };
    for (const [t, why] of looks) if (t >= from && why in tally) tally[why]++;
    return { hours, jobs: sent.length, pay: sent.reduce((n, e) => n + e.pay, 0), follow: sent.filter(e => e.follow).length,
      problems: mine.filter(e => /^(!!|Jobs: skipping|Used a )/.test(e.msg)), looks: tally };
  }
  function journalLines(s, clock) {
    const n = s.looks.sent + s.looks.late + s.looks.pay + s.looks.unread, last = s.problems[s.problems.length - 1];
    return ['jobs sent, last ' + s.hours + ' h: ' + s.jobs + ' for EUR ' + Math.round(s.pay) + ', ' + s.follow + ' with follow-ups',
      'follow-up looks: ' + n + ' (sent ' + s.looks.sent + ', not in time ' + s.looks.late + ', paid too little ' + s.looks.pay + ', unreadable ' + s.looks.unread + ')',
      last ? 'problems: ' + s.problems.length + ', last ' + clock(last.t) + ' ' + last.msg : 'problems: none'];
  }
  // Who takes the job: free trucks first, then the busy ones that get there soonest. null if the load cannot be
  // covered in time with 10 minutes to spare, or if free trucks alone would do (the normal way handles that).
  function followPlan(info, maxTrucks, km) {
    const drive = driveOf(info, km), ready = followReady(info, km);
    const trucks = []; let carried = 0;
    for (const t of ready) { if (carried >= info.amount || trucks.length >= maxTrucks) break; trucks.push(t); carried += t.capacity; }
    if (carried < info.amount || !trucks.some(t => t.busy)) return null;
    return { trucks, drive, finish: Math.max(...trucks.map(t => finishOf(t, drive))), approachKm: trucks.reduce((s, t) => s + Math.max(0, t.eta - t.freeIn) / 60 * FOLLOW.kmPerMin, 0) };
  }
  // cautious: approach, loaded leg and a full leg home for every truck
  const followProfit = (pay, km, plan, unit) => pay - FOLLOW.costPerKm[unit] * (plan.approachKm + 2 * km * plan.trucks.length);
  // worth a look at all? (the row alone: loading, driving, 5 minutes approach and the margin must fit the deadline)
  function followWorth(o, size, maxTrucks, free) {
    const trucks = Math.ceil(o.units / size);
    if (trucks > maxTrucks || trucks <= free) return false;
    const least = 2 * (5 + Math.min(o.units, size)) * 0.6 * 60 + o.km / FOLLOW.kmPerMin * 60 + 300 + FOLLOW.marginSec;
    return o.deadline * 60 >= least && o.pay - FOLLOW.costPerKm[o.unit] * (2 * o.km + 10) * trucks >= FOLLOW.minProfit * trucks;
  }

  // ---------------- offer log (pure): what appears on the offer list, what it pays, what becomes of it. Reading the page costs no request.
  // log: { seen: last look, spans: [[from, to]] watched, list: [{key, cargo, unit, units, pay, km, express, first, last, born, expires, end}] }
  // end: 'taken' (by us), 'expired', 'gone' (vanished early), 'unseen' (vanished while nobody was looking), null = still open
  const OFFERS = { gapMs: 120000, keepMs: 3 * 864e5, max: 2000, slackMs: 90000 };
  function trackOffers(log, offers, now) {
    const prev = log && log.list ? log : { seen: 0, spans: [], list: [] };
    const watching = now - prev.seen <= OFFERS.gapMs;
    const spans = prev.spans.filter(s => now - s[1] < OFFERS.keepMs).map(s => s.slice());
    if (watching && spans.length) spans[spans.length - 1][1] = now; else spans.push([now, now]);
    const here = new Map(offers.map(o => [o.key, o]));
    const list = prev.list.filter(e => now - e.first < OFFERS.keepMs).map(e => Object.assign({}, e));
    for (const e of list) {
      if (e.end) continue;
      if (here.has(e.key)) { e.last = now; here.delete(e.key); }
      else e.end = !watching ? 'unseen' : e.expires && now >= e.expires - OFFERS.slackMs ? 'expired' : 'gone';
    }
    for (const o of here.values()) list.push({ key: o.key, cargo: o.cargo, unit: o.unit, units: o.units, pay: o.pay, km: o.km, express: o.express, first: now, last: now, born: watching,
      expires: o.expiresMin === null || o.expiresMin === undefined ? null : now + o.expiresMin * 60000, end: null });
    return { seen: now, spans, list: list.slice(-OFFERS.max) };
  }
  function takeOffer(log, key) {
    for (const e of (log && log.list) || []) if (e.key === key && (!e.end || e.end === 'gone')) e.end = 'taken';
    return log;
  }
  // per kind: new per hour (only offers seen appearing), usual size and pay, and what became of them; loads = by trucks needed 1/2/3/4+
  function offerStats(log, now, hours = 24) {
    const from = now - hours * 36e5;
    const watched = ((log && log.spans) || []).reduce((sum, s) => sum + Math.max(0, s[1] - Math.max(s[0], from)), 0) / 36e5;
    const groups = {};
    for (const e of (log && log.list) || []) {
      if (e.last < from) continue;
      const kind = /^bulk$/i.test(e.cargo) ? 'bulk' : /^general/i.test(e.cargo) ? 'box' : 'other';
      (groups[kind] = groups[kind] || []).push(e);
    }
    const kinds = {};
    for (const kind in groups) {
      const all = groups[kind], size = kind === 'bulk' ? 10 : 15;
      const count = end => all.filter(e => e.end === end).length;
      const k = kinds[kind] = {
        seen: all.length, perHour: watched >= 0.5 ? all.filter(e => e.born && e.first >= from).length / watched : null,
        units: median(all.map(e => e.units)), pay: median(all.map(e => e.pay)),
        taken: count('taken'), expired: count('expired'), gone: count('gone'), unseen: count('unseen'), open: all.filter(e => !e.end).length,
        loads: [0, 0, 0, 0],
      };
      k.expiredPay = all.filter(e => e.end === 'expired').reduce((s, e) => s + e.pay, 0);
      for (const e of all) k.loads[Math.min(4, Math.ceil(e.units / size)) - 1]++;
    }
    return { watched, kinds };
  }
  function offerLines(stats) {
    if (stats.watched < 0.5) return ['offer log: still collecting (' + Math.round(stats.watched * 60) + ' min watched)'];
    return ['offer log, ' + stats.watched.toFixed(1) + ' h watched:'].concat(Object.keys(stats.kinds).sort().map(kind => {
      const k = stats.kinds[kind], ended = k.taken + k.expired + k.gone;
      const share = n => ended ? Math.round(n / ended * 100) + ' %' : '?';
      return kind + ': ' + (k.perHour === null ? '?' : k.perHour.toFixed(0)) + ' new/h, usually ' + k.units + (kind === 'bulk' ? ' t' : ' pallets') + ' for ' + Math.round(k.pay) + ' EUR; taken ' + share(k.taken) + ', ran out ' + share(k.expired) + ', vanished ' + share(k.gone) + '; 1/2/3/4+ trucks: ' + k.loads.join('/');
    }));
  }
  // ---------------- global gate (v0.35.1, pure and unit-tested): one place that says how long to hold back before the script changes the page
  // GATE describes every pacing limit: the 429 burst (what calm() used since v0.34.31), the burst-aware end of a stop list (v0.34.32, used by pickStop) and a budget of own page changes per minute.
  // The numbers of the first two stay in ROUTING (pinned by tests); `nav.max` is a first guess (30 a minute: a pass that is not rate-limited never reaches it) to be tuned from the journal's 'Gate:' lines.
  const GATE = {
    burst: { min: ROUTING.calmMin, windowMs: ROUTING.calmWindowMs, quietMs: ROUTING.calmQuietMs, maxMs: ROUTING.calmMaxMs },
    list: { min: ROUTING.calmMin, windowMs: ROUTING.calmWindowMs, burstHoldMs: ROUTING.listBurstHoldMs, burstCapMs: ROUTING.listBurstCapMs },
    nav: { windowMs: 60000, max: 30, maxMs: 8000 },
    flood: { min: 15, windowMs: 60000, quietMs: 15000, maxMs: 60000 },   // v0.38.0: live Dec 19: 684 answers of 429 an hour, 200 in one minute
    maxTotalMs: 8000,      // one gate() never holds back longer than this, whatever the reason
    reportMin: 15,         // a 'Gate:' line in the journal this often while a button is on
    loadLookMs: 6000,      // own clicks this long before a /api/depots or /api/routes load are named in the journal
  };
  // how long to hold back before the next page change: { ms, why }. why = 'burst' (the game answers 429), 'budget' (too many own page changes in the last minute) or '' (go ahead).
  // hits = times of the 429 answers, navs = times of the script's own page changes; the longer of the two waits wins; the budget wait ends when the oldest change leaves the window
  PARSE.gateWait = function (hits, navs, now, o) {
    // v0.38.0: a flood (many 429 answers within a minute) waits until the game has been quiet for a while
    if (o.flood) {
      const f = (hits || []).filter(t => now - t >= 0 && now - t < o.flood.windowMs);
      const ms = f.length >= o.flood.min ? o.flood.quietMs - (now - Math.max.apply(null, f)) : 0;
      if (ms > 0) return { ms: Math.min(ms, o.flood.maxMs), why: 'flood' };
    }
    const burst = PARSE.calmWait(hits, now, o.burst);
    const recent = (navs || []).filter(t => now - t >= 0 && now - t < o.nav.windowMs);
    const budget = recent.length >= o.nav.max ? Math.min(o.nav.maxMs, Math.max(0, Math.min.apply(null, recent) + o.nav.windowMs - now)) : 0;
    return budget > burst ? { ms: budget, why: 'budget' } : { ms: burst, why: burst > 0 ? 'burst' : '' };
  };
  // counts for the journal: 429 answers and own page changes and clicks in the last minute and hour
  PARSE.gateStats = function (hits, navs, clicks, now) {
    const within = (list, ms) => (list || []).filter(t => now - t >= 0 && now - t <= ms).length;
    return { hits429Hour: within(hits, 36e5), hits429Min: within(hits, 6e4), navsHour: within(navs, 36e5), navsMin: within(navs, 6e4), clicksHour: within(clicks, 36e5) };
  };
  // the periodic journal line; t = { ms, waits, burst, budget, sinceMin }, ages = PLAN.worldAges (depots and routes: when the page last loaded them and how often)
  PARSE.gateLine = function (st, t, ages) {
    const age = k => !ages || !ages[k] ? k + ' not loaded yet' : k + ' loaded ' + ages[k].ageSec + ' s ago' + (ages[k].everySec !== null ? ' (every ' + ages[k].everySec + ' s)' : '');
    return 'Gate: 429 answers ' + st.hits429Hour + '/h (' + st.hits429Min + ' last minute), own page changes ' + st.navsHour + '/h (' + st.navsMin + ' last minute), own clicks ' + st.clicksHour + '/h; held back ' + (t.ms / 1000).toFixed(1) + ' s in ' + t.waits + ' waits (burst ' + t.burst + ', budget ' + t.budget + ') in ' + t.sinceMin + ' min; ' + age('depots') + ', ' + age('routes');
  };
  // what to write when the page loaded /api/depots or /api/routes by itself or because of us: how long after the last load, and which own clicks came just before
  PARSE.loadLine = (kind, gapSec, own, navs) => 'Gate: /api/' + kind + ' loaded' + (gapSec === null ? ' (first load seen)' : ', ' + gapSec + ' s after the last') + (own.length ? '; own clicks just before: ' + own.join(' | ') : '; no own click in the last seconds') + ' (' + navs + ' own page change' + (navs === 1 ? '' : 's') + ')';

  // ---------------- world snapshot (v0.35.0, pure and unit-tested; read only): what the page itself loads from /api/, kept with its age
  // Measured passively on the map page, Dec 19 2026 (docs/director.md): company every 2-20 s, production-buildings and skill-points together every 1-105 s, stops every 60 s;
  // depots rarely (one reload in 292 s), routes only when the page itself loads. Nothing here makes a request: the fetch hook only reads answers the page asked for.
  const WORLD = {
    kinds: { company: /\/api\/company(\?|$)/, depots: /\/api\/depots(\?|$)/, routes: /\/api\/routes(\?|$)/, buildings: /\/api\/production-buildings(\?|$)/, skills: /\/api\/skill-points(\?|$)/, stops: /\/api\/stops(\?|$)/ },
    staleSec: { company: 60, buildings: 180, skills: 180, stops: 150, depots: 600, routes: 3600 },   // older than this the data may no longer be true
    passive: { company: true, buildings: true, skills: true, stops: true, depots: false, routes: false },   // false: the page loads it on a visit or after a change, not on a timer: a fresh read needs the UI
    keepLoads: 20,
  };
  // v0.58.0: one skill tree of one production building, as the game sends it when its page opens. The same shape for every building type.
  // Whatever cannot be read safely is marked with a problem instead of being dropped; null = not a skill tree at all
  PARSE.treeUrl = url => { const m = String(url || '').match(/\/api\/production-buildings\/([^/?]+)\/skills(\?|$)/); return m ? m[1] : null; };
  PARSE.skillTree = function (j) {
    if (!j || typeof j !== 'object' || !j.productionBuildingId) return null;
    const out = { building: j.productionBuildingId, tree: j.tree || null }, whole = n => Number.isInteger(n) && n >= 0, words = l => l === undefined || l === null || (Array.isArray(l) && l.every(x => typeof x === 'string'));
    const effect = e => e && typeof e.type === 'string' && Number.isFinite(e.perRank) && e.perRank > 0 ? { type: e.type, bp: e.perRank } : null;
    if (!Array.isArray(j.nodes)) return { ...out, problem: 'the game sent no list of skills' };
    if (!j.points || !whole(j.points.available)) return { ...out, problem: 'the game did not say how many points are free' };
    const nodes = j.nodes.map(n => {
      if (!n || typeof n.id !== 'string') return { id: null, problem: 'a skill without a name' };
      const ok = whole(n.cost) && n.cost > 0 && whole(n.maxRank) && n.maxRank > 0 && whole(n.rank) && n.rank <= n.maxRank && effect(n.effect) && (!n.drawback || effect(n.drawback)) && words(n.links) && words(n.requires);
      if (!ok) return { id: n.id, rank: whole(n.rank) ? n.rank : 0, problem: 'its data is incomplete' };
      return { id: n.id, x: n.x, y: n.y, cost: n.cost, rank: n.rank, max: n.maxRank, effect: effect(n.effect), drawback: effect(n.drawback), links: n.links || [], requires: n.requires || [], entry: !!n.entry, branch: n.branch || null, reason: n.reason || null };
    });
    const mods = Object.fromEntries((Array.isArray(j.modifiers) ? j.modifiers : []).filter(m => m && Number.isFinite(m.uncapped) && Number.isFinite(m.cap)).map(m => [m.effect, { value: m.uncapped, cap: m.cap }]));
    return { ...out, graph: !!j.graph, free: j.points.available, nodes, mods, forks: (Array.isArray(j.specializations) ? j.specializations : []).map(f => ({ id: f.id, branches: (f.branches || []).map(b => b.id), taken: f.taken || null })) };
  };
  PARSE.worldKind = url => { const u = String(url || ''); return Object.keys(WORLD.kinds).find(k => WORLD.kinds[k].test(u)) || null; };
  // compact, normalised copies of the game's answers (EUR instead of cents, ms instead of ISO times); null when the answer does not look as expected
  PARSE.world = function (kind, j) {
    if (!j || typeof j !== 'object') return null;
    const eur = c => Math.round(+c || 0) / 100, ms = s => { const t = Date.parse(s); return Number.isFinite(t) ? t : null; }, id = o => (o && o.id) || null;
    const due = c => c ? { toLevel: c.toLevel, dueAt: ms(c.dueAt), costEur: eur(c.priceCents), finishing: !!c.finishing } : null;
    const next = n => n ? { level: n.level, costEur: eur(n.upgradeCents), minutes: n.constructionMinutes, slots: n.slots === undefined ? null : n.slots } : null;
    const goods = list => (list || []).map(x => ({ good: id(x.good), units: x.units }));
    // v0.57.1: units a cycle with batch and skills, unrounded (the game's own "units" is the rounded amount of one cycle), and what the next level brings
    const terms = t => {
      if (!t || !(t.batchBp > 0) || !t.cycleTime || !(t.cycleTime.value > 0)) return null;
      const side = (list, sign) => (list || []).map(x => ({ good: id(x.good), units: x.base * t.batchBp / 1e4 * (1 + sign * ((x.modifier && x.modifier.value) || 0) / 1e4) }));
      const mod = x => (x && x.modifier && x.modifier.value) || 0, first = l => (l || [])[0];
      // mods: what skills change now, as far as the building itself shows it - a stored skill tree must agree with it
      return { batch: t.batchBp / 1e4, sec: t.cycleTime.value, inputs: side(t.inputs, -1), outputs: side(t.outputs, 1), cost: t.cost && Number.isFinite(t.cost.value) ? eur(t.cost.value) : null,
        mods: { cycle_time: mod(t.cycleTime), operating_cost: mod(t.cost), yield: mod(first(t.outputs)), input_saving: mod(first(t.inputs)) } };
    };
    const nextOf = n => n ? { ...next(n), batch: n.batchBp > 0 ? n.batchBp / 1e4 : null, upkeepEur: Number.isFinite(n.upkeepCentsPerDay) ? eur(n.upkeepCentsPerDay) : null } : null;
    switch (kind) {
      case 'company':
        return typeof j.balanceCents === 'number' ? { cash: eur(j.balanceCents), coins: j.coins, level: j.level && j.level.level, xp: j.xp, reputation: j.reputation } : null;
      case 'depots': {
        if (!Array.isArray(j.depots)) return null;
        const depots = j.depots.map(d => {
          const vehicles = (d.vehicles || []).map(v => ({ num: v.number, id: v.id || null, boughtAt: ms(v.purchasedAt), model: id(v.model), class: id(v.class), tractor: !!v.tractor, onJob: !!v.onJob, reserved: !!v.reserved, inService: !!v.inService, cond: v.conditionBp / 100,
            trailer: v.tractor && v.trailer ? { num: v.trailer.number, model: id(v.trailer.model), body: id(v.trailer.body), cap: v.trailer.capacity } : null }));
          const trailers = d.trailers || [];
          return { number: d.number, id: d.id || null, landEur: Number.isFinite(d.landPriceCents) ? eur(d.landPriceCents) : null, pos: d.position || null, mode: d.mode, level: d.level, slots: d.slots, used: vehicles.length, free: d.slots - vehicles.length, parks: (d.parkingClasses || []).map(id),
            trailerSpaces: d.trailerSpaces || 0, trailerRoom: (d.trailerSpaces || 0) - trailers.length, idleTrailers: trailers.filter(t => !t.coupledTo).map(t => ({ num: t.number, model: id(t.model), cap: t.capacity })),
            upkeepEur: eur(d.upkeepCentsPerDay), construction: due(d.construction), next: d.nextLevel ? { ...next(d.nextLevel), parks: d.nextLevel.parkingClasses ? d.nextLevel.parkingClasses.map(id) : null } : null, vehicles };
        });
        return { depots, maxDepots: j.maxDepots, maxBusDepots: j.maxBusDepots, nextDepotLevel: j.nextDepotLevel, nextBusDepotLevel: j.nextBusDepotLevel };
      }
      case 'buildings': {
        if (!Array.isArray(j.buildings)) return null;
        const land = Object.fromEntries((j.types || []).map(t => [id(t.type), t.landuse || null])), cargo = {};
        for (const t of j.types || []) for (const r of t.recipes || []) for (const x of (r.inputs || []).concat(r.outputs || [])) if (x.good && x.good.cargo) cargo[id(x.good)] = id(x.good.cargo);
        return { cargo, buildings: j.buildings.map(b => ({ id: b.id || null, landEur: Number.isFinite(b.landPriceCents) ? eur(b.landPriceCents) : null, land: land[id(b.type)] || null, movableUntil: ms(b.relocatableUntil), number: b.number, pos: b.position || null, placedAt: ms(b.placedAt), type: id(b.type), key: id(b.type) + ' ' + b.number, level: b.level, state: b.state, stall: b.stall ? { reason: b.stall.reason, good: b.stall.good } : null,
            construction: due(b.construction), next: nextOf(b.nextLevel), terms: terms(b.cycleTerms), stockCap: b.stockCapacity, skillPoints: b.skillPoints || 0, upkeepEur: eur(b.upkeepCentsPerDay),
            stock: (b.stock || []).map(s => ({ good: id(s.good), side: s.side, amount: s.amount, reserved: s.reserved, capacity: s.capacity })),
            recipe: b.recipe ? { id: b.recipe.id, inputs: goods(b.recipe.inputs), outputs: goods(b.recipe.outputs), cycleSec: b.recipe.cycleSeconds } : null })),
          types: (j.types || []).map(t => ({ type: id(t.type), land: t.landuse || null, upkeepEur: Number.isFinite(t.upkeepCentsPerDay) ? eur(t.upkeepCentsPerDay) : null, max: t.maxBuildings, nextLevel: t.nextBuildingLevel, recipes: (t.recipes || []).map(r => ({ id: r.id, inputs: goods(r.inputs), outputs: goods(r.outputs), cycleSec: r.cycleSeconds, costEur: Number.isFinite(r.costCents) ? eur(r.costCents) : null, locked: r.locked === undefined ? null : !!r.locked, unlockedBy: (r.unlockedBy || {}).id || null })) })) };
      }
      case 'routes': {
        if (!Array.isArray(j.routes)) return null;
        const served = (s, kind) => [...new Set((s.actions || []).filter(a => a.kind === kind).flatMap(a => (a.goodsServed || []).map(g => g.id)))];
        return { routes: j.routes.map(r => ({ number: r.number, name: r.name, kind: r.kind, mode: r.mode, every: r.every || null, depot: r.depotNumber, paused: !!r.paused, lapSec: r.lapSeconds, conflicts: (r.conflicts || []).length,
          goods: [...new Set((r.stops || []).flatMap(s => (s.actions || []).filter(a => a.kind === 'collect').flatMap(a => (a.goodsServed || []).map(g => g.id))))], vehicles: (r.vehicles || []).map(v => v.number), held: (r.vehicles || []).filter(v => v.held).map(v => v.number),
          stops: (r.stops || []).map(s => ({ seq: s.seq, pos: s.position || null, label: s.productionBuildingId ? s.productionType + ' ' + s.productionNumber : s.busStopName || (s.site && (s.site.nearestPlace || s.siteId)) || s.siteId || null, site: (s.site && s.site.name) || null, siteType: (s.site && s.site.siteType && s.site.siteType.id) || null, actions: (s.actions || []).map(a => a.kind), takes: served(s, 'collect'), gives: served(s, 'supply') })) })) };
      }
      case 'skills':
        return j.depots && j.production ? { hq: j.hq || 0, depots: Object.values(j.depots).reduce((n, x) => n + x, 0), production: Object.values(j.production).reduce((n, x) => n + x, 0) } : null;
      case 'stops':
        return Array.isArray(j.stops) ? { max: j.maxStops, count: j.stops.length, waiting: j.stops.reduce((n, s) => n + (s.waiting || 0), 0), loose: j.stops.filter(s => !(s.lines || []).length && !s.construction).length, building: j.stops.filter(s => s.construction).length } : null;
    }
    return null;
  };
  // the store: kind -> { at, loads: [times of the last loads], data }. A load is noted when the page's answer arrived (client clock).
  // the game answers a saved route with the whole route as it is now: it takes its place in the list, no page and no request needed. null = not such an answer
  PARSE.routeSaved = j => { const d = j && j.number > 0 && Array.isArray(j.stops) && Array.isArray(j.vehicles) ? PARSE.world('routes', { routes: [j] }) : null; return d && d.routes[0] || null; };
  const routeInto = (w, route, now) => !w || !w.data || !route ? w : { ...w, at: now, data: { ...w.data, routes: w.data.routes.some(x => x.number === route.number) ? w.data.routes.map(x => x.number === route.number ? route : x) : w.data.routes.concat(route) } };
  const worldNote = (store, kind, data, now) => { const old = store[kind]; store[kind] = { at: now, loads: ((old && old.loads) || []).concat([now]).slice(-WORLD.keepLoads), data }; return store[kind]; };
  // how old each kind is: { kind: { ageSec, stale, passive, loads, everySec } | null for a kind never seen }; everySec = median gap between the last loads
  const worldAges = (store, now) => {
    const out = {};
    for (const k of Object.keys(WORLD.kinds)) {
      const w = store[k];
      if (!w) { out[k] = null; continue; }
      const ageSec = Math.round((now - w.at) / 1000), gaps = w.loads.slice(1).map((t, i) => (t - w.loads[i]) / 1000);
      out[k] = { ageSec, stale: ageSec > WORLD.staleSec[k], passive: WORLD.passive[k], loads: w.loads.length, everySec: gaps.length ? Math.round(median(gaps)) : null };
    }
    return out;
  };
  // what __plaAdvisor.world() shows: the ages, and with full = true the data of every kind
  const worldView = (store, now, full) => {
    const ages = worldAges(store, now);
    if (!full) return ages;
    const data = {};
    for (const k of Object.keys(ages)) if (store[k]) data[k] = store[k].data;
    return { ages, data };
  };
  // ---------------- v0.42.0, pure: is the Routes list on screen complete? It must match a route list the page
  // loaded after the script's last route change; anything else means: reload
  function routeListComplete(snap, clicks, shown) {
    const changed = (clicks || []).reduce((n, c) => /^(Save route|Delete route|Resume route)$/.test(c.text) && c.t > n ? c.t : n, 0);
    if (!snap || snap.at <= changed) return false;
    const want = snap.data.routes.filter(r => r.kind !== 'passenger').map(r => r.number).sort((a, b) => a - b);
    return want.length > 0 && want.join() === (shown || []).slice().sort((a, b) => a - b).join();
  }

  // ---------------- v0.44.0: one request budget for every own function (pure)
  // All of the page's requests of the last minute are counted (the game alone makes about 100 a minute). Job dispatch never waits;
  // night routes wait above `run`, background planning above `plan` and after a fresh refusal (429).
  // v0.54.4: plan 210 -> 300, run 280 -> 340. Measured Dec 21 after a jobs burst: 260-330 requests a minute (the game's own lessons/tutorial/tile calls are 40 % of them), median answer 59 ms, p95 1.4 s, 0 refusals (429); the old limit held the planner 38-39 s twice in 3 minutes and the starvation guard then idled the jobs 50 s. A 429 still holds the planner 20 s (quietMs) and the Gate holds page changes.
  // v0.83.2: measured Dec 22: 232-267 a minute went through with 0-3 refusals (21:03, 21:07, 21:08); 73-107 refusals came with about 80 requests within 10 s (20:43). step = every own page change, read = going on reading offers without a pause
  // what the game's limit counts: its own answers, not the map tiles, program files or the history server on this computer
  const countsForLimit = url => !/\/tiles\/|\/_next\//.test(url) && (!/^https?:/.test(url) || /^https?:\/\/([\w-]+\.)*polarlogix\.de\//.test(url));
  // which lines a bus pass still checks: it may have made way for the engine after line `done`
  const linesLeft = (lines, done) => { const l = lines.filter(x => x.number > done); return l.length ? l : lines; };
  const BUDGET = { windowMs: 60000, job: Infinity, run: 270, plan: 240, step: 250, read: 190, quietMs: 20000, maxWaitMs: 90000 };
  function budgetWait(reqs, hits, now, cls, o = BUDGET) {
    if (!(o[cls] < Infinity)) return 0;
    const recent = (reqs || []).filter(t => now - t >= 0 && now - t < o.windowMs);
    const over = recent.length - o[cls];
    const full = over >= 0 ? recent[over] + o.windowMs - now : 0;
    const last = (hits || []).reduce((n, t) => t <= now && t > n ? t : n, 0);
    const calm = (cls === 'plan' || cls === 'read') && last ? last + o.quietMs - now : 0;
    return Math.max(0, full, calm);
  }
  // routes the game's own sent list knows but the screen does not show (the script's own deletions left out): the screen is behind
  const missingRoutes = (snap, gone, shown) => !snap ? [] : snap.data.routes.filter(r => r.kind !== 'passenger' && !(gone || {})[r.number] && !(shown || []).includes(r.number)).map(r => r.number);

  // ---------------- rig signature and wrong-rig detection (v0.35.2, pure and unit-tested; reads the snapshot, makes no request)
  // A rig is the tractor plus its coupled trailer: the signature names both game model ids, so a Zugpferd with a box trailer differs from one with a tipper trailer.
  // kind = which RIGS entry the vehicle belongs to; null when the model is not known (never reported as wrong: an unknown model is no proof of a wrong rig).
  const RIG_IDS = { tipper: { tractors: ['norrig_zugpferd'], bodies: ['tipper'], solo: ['stoltra_kiesel'] }, box: { solo: ['stoltra_cityliner'] }, heavy: { tractors: ['grubner_schwerzug'] } };
  const rigSig = v => {
    if (!v) return null;
    if (!v.tractor) return { sig: v.model, kind: Object.keys(RIG_IDS).find(k => (RIG_IDS[k].solo || []).includes(v.model)) || null, problem: null };
    if (!v.trailer) return { sig: v.model + ' + no trailer', kind: null, problem: 'no_trailer' };
    const kind = Object.keys(RIG_IDS).find(k => (RIG_IDS[k].tractors || []).includes(v.model) && (!RIG_IDS[k].bodies || RIG_IDS[k].bodies.includes(v.trailer.body)));
    // a trailer body the table does not know (a box trailer, a low-loader) with a known tractor still names the rig, but no kind: tipper bodies are the only ones read from the game so far
    return { sig: v.model + ' + ' + v.trailer.model, kind: kind || (v.model === 'norrig_zugpferd' && v.trailer.body !== 'tipper' ? 'other' : null), problem: null };
  };
  // v0.45.1: the model alone is not enough (a tractor with a box trailer was put on a grain route, live Dec 19): the coupled rig must be of the needed kind.
  // A vehicle the snapshot does not know is left to the editor's own list
  const canHaul = (v, kind) => !v || rigSig(v).kind === kind;
  // what each route hauls: the kind of rig its collected goods need (rigOf), null when the goods are unknown or mixed
  const routeNeed = r => {
    const kinds = new Set((r.goods || []).map(g => rigOf(g.charAt(0).toUpperCase() + g.slice(1))));
    return kinds.size === 1 && !kinds.has(null) ? [...kinds][0] : null;
  };
  // every vehicle on a freight goods route whose rig cannot haul the route's goods (route number, vehicle number, what it has, what is needed, why)
  const wrongRigs = (depots, routes) => {
    const byNum = {};
    for (const d of (depots && depots.depots) || []) for (const v of d.vehicles) byNum[v.num] = v;
    const out = [];
    for (const r of (routes && routes.routes) || []) {
      if (r.kind !== 'freight') continue;
      const need = routeNeed(r);
      if (!need) continue;
      for (const n of r.vehicles) {
        const v = byNum[n];
        if (!v) { out.push({ route: r.number, vehicle: n, need, sig: null, problem: 'not_in_depots' }); continue; }
        const g = rigSig(v);
        if (g.problem) out.push({ route: r.number, vehicle: n, need, sig: g.sig, problem: g.problem });
        else if (g.kind === 'other' || (g.kind && g.kind !== need)) out.push({ route: r.number, vehicle: n, need, sig: g.sig, problem: 'wrong_rig' });
      }
    }
    return out;
  };
  // v0.35.2: which idle rig could replace each wrong rig (pure planning: the result is only a list, no game action).
  // Candidate = same kind as the route needs, not on a job, not reserved, on no route; the route's own depot first, then the most free trailer room is not needed: any depot, lowest vehicle number.
  const planSwaps = (depots, routes, wrong) => {
    const onRoute = new Set(), all = [];
    for (const r of (routes && routes.routes) || []) for (const n of r.vehicles) onRoute.add(n);
    for (const d of (depots && depots.depots) || []) for (const v of d.vehicles) all.push({ v, depot: d.number });
    const taken = new Set(), out = [];
    for (const w of wrong) {
      const route = routes.routes.find(r => r.number === w.route);
      const pool = all.filter(x => !taken.has(x.v.num) && !x.v.onJob && !x.v.reserved && !x.v.inService && !onRoute.has(x.v.num) && (rigSig(x.v) || {}).kind === w.need)
        .sort((p, q) => ((p.depot === route.depot ? 0 : 1) - (q.depot === route.depot ? 0 : 1)) || p.v.num - q.v.num);
      const pick = pool[0];
      if (pick) taken.add(pick.v.num);
      out.push({ route: w.route, out: w.vehicle, in: pick ? pick.v.num : null, inDepot: pick ? pick.depot : null, sig: pick ? rigSig(pick.v).sig : null, why: pick ? (pick.depot === route.depot ? 'idle rig in the route depot' : 'idle rig in depot ' + pick.depot) : 'no idle ' + w.need + ' rig: buy one (slot + trailer room) or free one' });
    }
    return out;
  };
  const rigLines = list => list.length ? list.map(w => 'Route ' + w.route + ' / vehicle #' + w.vehicle + ': ' + (w.problem === 'not_in_depots' ? 'not found in the depot data (stale snapshot?)' : w.problem === 'no_trailer' ? w.sig + ' cannot be dispatched, route needs a ' + w.need + ' rig' : w.sig + ' cannot haul what this route needs (' + w.need + ' rig)')) : ['No wrong rigs on goods routes in the snapshot'];
  // ---------------- planner, observe mode (v0.36.0, pure and unit-tested): what the Director would do, from the snapshot alone.
  // It returns text. Nothing is requested, bought or changed. Order: lost production, idle buses, wrong rigs,
  // free points, what gets ready soon, money. costEur is null where the price is not known; no payback is guessed.
  // only goods a rig lists: a good merely learned by its unit (milk in t) is not one a tipper can carry
  // ---------------- v0.38.3, pure: pacing inside the editors, and what a purchase is worth
  // ms to hold back before the next step that makes the game ask its server: a minimum gap, longer while it refuses
  const PACE = { gapMs: 700, burstMin: 3, burstWindowMs: 10000, backoffMs: 6000 };
  function paceWait(lastAt, hits, now, o = PACE) {
    const gap = Math.max(0, o.gapMs - (now - (lastAt || 0)));
    const recent = (hits || []).filter(t => now - t >= 0 && now - t < o.burstWindowMs);
    return recent.length >= o.burstMin ? Math.max(gap, o.backoffMs - (now - Math.max.apply(null, recent))) : gap;
  }
  // options: { what, gross, salvage, perHour, waitHours, slots }. net = gross - salvage (what a swapped-out vehicle brings);
  // value = what it earns within the horizon (waiting for a timer loses those hours) minus net. Best first, within cash.
  function rankBuys(options, cash, reserve, horizonH = 72) {
    let left = cash - reserve;
    return (options || []).map(o => { const net = o.gross - (o.salvage || 0); return { ...o, net, value: o.perHour * Math.max(0, horizonH - (o.waitHours || 0)) - net, paybackH: o.perHour > 0 ? Math.max(0, net) / o.perHour : null }; })
      .filter(o => o.value > 0).sort((a, b) => b.value - a.value)
      .map(o => { const now = !o.waitHours && o.net <= left; if (now) left -= o.net; return { ...o, now }; });
  }
  // ---------------- v0.38.4, pure: the route editor is read once, and one contract needs one route
  const FLEET_MS = 30 * 60000;
  const fleetKey = (routes, vehicles) => JSON.stringify([routes.map(r => [r.number, r.vehicles, !!r.paused, r.departures]), (vehicles || []).map(v => [v.num, v.depot || 0, !!v.reserved]).sort((a, b) => a[0] - b[0])]);
  const reuseFleet = (cache, key, now) => cache && cache.key === key && now - cache.at < FLEET_MS ? cache.rows : null;
  // routes of one pickup and drop-off: keep the one that moves everything alone (fewest conflicts first), the rest are duplicates
  function extraRoutes(same, units, capOf, coversFn) {
    if (same.length < 2) return [];
    const keep = same.filter(r => coversFn(r, units, r.lap || 60, capOf(r))).sort((a, b) => (a.conflicts || 0) - (b.conflicts || 0) || a.number - b.number)[0];
    return keep ? same.filter(r => r !== keep) : [];
  }

  // ---------------- v0.38.2, pure: open only what needs it (live Dec 19: a fifth of all requests were refused)
  const REUSE = { pageMs: 3 * 36e5, routeMs: 3 * 36e5, retryMs: 36e5 };
  const buildingKey = name => String(name).toLowerCase().replace(/ (?=\D)/g, '_');   // "Cement works 1" -> "cement_works 1"
  // what changes a building's page or its route: level, recipe, free points, whether it stands still and why
  const buildingSig = b => b ? [b.level, b.recipe && b.recipe.id, b.skillPoints, b.state, b.stall && ((b.stall.good && b.stall.good.id) || b.stall.good)].join('|') : null;
  const pageSig = b => b ? [b.level, b.recipe && b.recipe.id, b.skillPoints, b.state === 'building'].join('|') : null;
  // a page read earlier, with the stock of now; null = open it
  function reusePage(entry, b, now, needNear) {
    if (!entry || !b || entry.sig !== pageSig(b) || now - entry.at >= REUSE.pageMs || (needNear && !entry.near)) return null;
    const stock = ((entry.info && entry.info.stock) || []).map(s => { const live = (b.stock || []).find(x => goodName(x.good) === s.good); return live ? { ...s, have: live.amount, room: live.capacity, reserved: live.reserved || 0 } : s; });
    return { info: { ...entry.info, stock }, buyers: entry.near || [] };
  }
  // true = this building's route was looked at, nothing it depends on has changed, and it is not yet time to look again
  // v0.54.2: a remembered planning decision stays valid only while what it was decided from is unchanged.
  //   k: exact facts (levels, recipes, skill points, states, the measured production rate, the route and its trucks' capacity, idle rigs and trailer room per depot);
  //   p: prices (outputs, inputs, what the present buyer pays), valid within MEMO.tol of the value the decision was made with (not of the last look, so small steps add up);
  //   a memo of an older format, or older than the expiry, is never valid (the expiry stays as the fallback for what cannot be watched: buyer capacity, prices between buyer lookups).
  const MEMO = { v: 2, tol: 0.02 };
  const idleHaulers = (depots, routes, kind) => {
    const onRoute = new Set((routes || []).flatMap(r => r.vehicles || []));
    // v0.54.4: counted only up to the most trucks one route can take (ROUTING.maxVehicles): a plan cannot depend on the 7th idle rig, and every job the Director sends changes this number (7 of 13 re-looks of one pass were 'idle rigs')
    return Math.min(ROUTING.maxVehicles, (depots || []).flatMap(d => d.vehicles || []).filter(v => !v.onJob && !onRoute.has(v.num) && rigSig(v) && rigSig(v).kind === kind).length);
  };
  // the buildings among a decision's stops (the first, the one being planned, must exist); null = nothing can be remembered
  const memoBuildings = (names, live) => { const all = (names || []).map(live); return all[0] ? all.filter(Boolean) : null; };
  // pure: gathers the inputs of one planning look from the snapshots (everything it needs is passed in, so a test can run it)
  function memoInputs({ b, own, supply, shape, kind, best, taken, live, depots, routes, buildings, rates, seen }) {
    const bs = memoBuildings([b.name].concat((own && own.stops.map(x => x.name)) || supply), live);   // the buyer at the end of a route is no building: no state to watch, its price is in the key instead
    if (!bs || !depots || !routes || !buildings) return null;
    const flows = routeFlows(routes, buildings, depots.flatMap(d => d.vehicles || [])), prices = {}, route = own && routes.find(r => r.number === own.r.number);
    for (const x of bs) for (const g of [...x.recipe.outputs, ...x.recipe.inputs].map(y => y.good)) { const k = Object.keys(best || {}).find(q => q.toLowerCase() === g.toLowerCase()); if (k) prices['best:' + g] = best[k]; }
    if (own) { const last = own.stops[own.stops.length - 1], e = (seen || {})[own.r.number + '|' + last.name]; if (e) for (const g in e.prices) prices['paid:' + g] = e.prices[g]; }
    return memoDeps({ buildings: bs, rates, route: route || (own && { number: own.r.number, vehicles: [own.r.vehicles], paused: own.r.paused }), need: transportNeed(bs[0], flows), depots, routes, kind, shape, prices, supply, taken: (taken || []).map(t => (t && t.name) || t) });
  }
  function memoDeps({ buildings, rates, route, need, depots, routes, kind, shape, prices, supply, taken }) {
    const k = JSON.stringify([(buildings || []).map(buildingSig), (buildings || []).map(b => { const r = (rates || {})[b.key]; return r && r.perHour ? +r.perHour.toFixed(2) : null; }),
      route ? [route.number, (route.vehicles || []).slice().sort((a, b) => a - b), !!route.paused, route.lapSec || null] : null, need ? [need.known, need.haul, need.made] : null, shape || null, (supply || []).slice(), (taken || []).map(String).sort(),
      (depots || []).map(d => [d.free, d.trailerRoom, (d.idleTrailers || []).length]), idleHaulers(depots, routes, kind)]);
    return { v: MEMO.v, k, p: prices || {} };
  }
  // v0.54.2: why a remembered decision cannot be reused (null = it can). The names match the parts of the key built by memoDeps.
  const memoUsable = m => !!m && Array.isArray(m.taken) && Array.isArray(m.reserve);
  const MEMO_PARTS = ['building', 'rate', 'route', 'haul', 'shape', 'supply', 'taken', 'depots', 'idle rigs'];
  function memoWhy(seen, cur, now) {
    if (!seen) return 'none';
    if (!cur) return 'unreadable';
    if (seen.v !== MEMO.v) return 'format';
    if (seen.k !== cur.k) { let a = [], b = []; try { a = JSON.parse(seen.k); b = JSON.parse(cur.k); } catch (e) { return 'key'; } const i = b.findIndex((x, n) => JSON.stringify(x) !== JSON.stringify(a[n])); return i < 0 ? 'key' : MEMO_PARTS[i] || 'key'; }
    if (now - seen.at >= (seen.served ? REUSE.routeMs : REUSE.retryMs)) return 'expired';
    const a = seen.p || {}, b = cur.p || {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[key], y = b[key];
      if (!(x > 0 && y > 0)) { if (x !== y) return 'price'; } else if (Math.abs(y / x - 1) > MEMO.tol) return 'price';
    }
    return null;
  }
  const memoValid = (seen, cur, now) => memoWhy(seen, cur, now) === null;
  // one line for the journal: how many decisions were reused, written, and why the others were looked at again
  const memoLine = st => 'Routes: memo - ' + st.reused + ' reused, ' + st.saved + ' written, looked at again: ' + (Object.entries(st.why).map(([k, n]) => n + ' ' + k).join(', ') || 'none');
  // which skill pages to open: owned = [{name, kind}], points = snapshot skills (or null),
  // kept = name -> points left there the last time because nothing in the plan could take them
  // wanted = keys of the production buildings whose tree is unread or has something worth learning
  function skillTargets(owned, wanted, points, kept) {
    const k = kept || {}, isDepot = o => o.kind === 'depot' || o.kind === 'bus';
    const keptDepots = owned.filter(isDepot).reduce((n, o) => n + (k[o.name] || 0), 0);
    const list = owned.filter(o => isDepot(o) ? !points || points.depots > keptDepots : wanted.has(buildingKey(o.name)));
    return { list, hq: !points || (points.hq > 0 && points.hq !== k.HQ) };
  }
  const rigOfId = id => !!rigOf(goodName(id));
  // v0.38.0, pure: which buildings should make something else. Only for a good that stalls a building AND is made too little
  // (supply < demand per hour; enough made = a transport problem, not a recipe one). A switch must not create a shortage of
  // what the building made before, its new inputs must be spare, and a truck type must be able to haul the good.
  function recipeSwitch(data, canHaul) {
    const active = ((data || {}).buildings || []).filter(b => b.state !== 'building' && b.recipe && b.recipe.cycleSec);
    const recipes = Object.fromEntries(((data || {}).types || []).map(t => [t.type, t.recipes || []]));
    const gid = g => (g && g.id) || g, per = (r, side, g) => r[side].filter(x => x.good === g).reduce((n, x) => n + x.units * 3600 / r.cycleSec, 0);
    const made = Object.fromEntries(active.map(b => [b.key, b.recipe])), total = (side, g) => Object.values(made).reduce((n, r) => n + per(r, side, g), 0);
    // v0.58.2: a switch leaves the inputs that factories under construction and upgrades under way will take
    const grows = b => b.construction && b.level !== 0 ? (b.next && b.next.batch) / (b.terms && b.terms.batch) - 1 : 0;
    const coming = g => ((data || {}).buildings || []).filter(b => b.state === 'building' && b.recipe && b.recipe.cycleSec).reduce((n, b) => n + per(b.recipe, 'inputs', g), 0) + active.reduce((n, b) => n + (per(made[b.key], 'inputs', g) ? grows(b) * per(made[b.key], 'inputs', g) : 0), 0);
    const switches = [], blocked = {};
    const wanted = [...new Set(active.filter(b => b.stall && b.stall.reason === 'missing_inputs').map(b => gid(b.stall.good)))];
    for (const good of wanted) {
      for (let i = 0; i < active.length && total('outputs', good) < total('inputs', good) - 0.01; i++) {
        if (canHaul && !canHaul(good)) { blocked[good] = 'no truck type here hauls it'; break; }
        const options = [];
        for (const b of active) for (const r of recipes[b.type] || []) {
          const cur = made[b.key], gain = per(r, 'outputs', good) - per(cur, 'outputs', good);
          if (r.id === cur.id || gain <= 0) continue;
          const keeps = cur.outputs.every(o => { const before = total('outputs', o.good), after = before - per(cur, 'outputs', o.good) + per(r, 'outputs', o.good); return after >= Math.min(total('inputs', o.good) + coming(o.good), before) - 0.01; });
          const fed = r.inputs.every(x => total('outputs', x.good) - total('inputs', x.good) - coming(x.good) >= per(r, 'inputs', x.good) - per(cur, 'inputs', x.good) - 0.01);
          if (!keeps || !fed) continue;
          const stock = (b.stock || []).filter(s => cur.outputs.some(o => o.good === s.good)).reduce((n, s) => n + s.amount, 0);
          options.push({ b, r, gain, stock });
        }
        options.sort((a, c) => c.gain - a.gain || c.stock - a.stock || a.b.key.localeCompare(c.b.key));
        if (!options.length) { blocked[good] = 'no building can switch to it without starving something else'; break; }
        const { b, r } = options[0];
        made[b.key] = r; switches.push({ key: b.key, to: r.id, good });
      }
    }
    return { switches, blocked };
  }
  // "Make Aggregate mix instead": the game's button for a recipe id
  const recipeButton = id => new RegExp('^Make ' + String(id).replace(/_/g, ' ') + '( mix)? instead$', 'i');
  // ---------------- v0.39.0, pure: where spare cash goes (depot slots and the vehicles for them)
  // perSlot: a cautious EUR a day one more vehicle earns (ledger Dec 18, lower end); waiting: passengers before a bus is worth buying
  // upgradeDay: a cautious extra EUR a day from level 2 (a fifth of a level-1 building's day, docs/economy.md)
  // v0.52.0: loans cost their daily rate for as long as they run (1.5 % on the Bank page); borrowed money must earn that back with a margin
  // v0.54.0: a blocked step is remembered with its condition and done when that holds - nobody sits and polls for it
  const WAITS = { hours: 24, tries: 3 };
  function chainWaits(notes, waits, now) {
    const out = waits.slice();
    for (const n of notes) {
      const m = String(n).match(/^(.+?): no free (.+?) for a chain route$/);
      if (m && !out.some(w => w.building === m[1])) out.push({ building: m[1], model: m[2], since: now, tries: 0 });
    }
    return out;
  }
  // vehicles: {num, model, onJob, inService, cond}; routes: [{vehicles}]. Condition: a truck of the model is home and on no route
  function dueWaits(waits, vehicles, routes, now) {
    const bound = new Set((routes || []).flatMap(r => r.vehicles || []));
    const free = model => vehicles.some(v => v.model === model && !v.onJob && !v.inService && !(v.cond < 30) && !bound.has(v.num));
    const run = [], keep = [], dropped = [];
    for (const w of waits) {
      if (now - w.since > WAITS.hours * 3600000 || w.tries >= WAITS.tries) dropped.push(w);
      else if (free(w.model)) { run.push(w.building); keep.push({ ...w, tries: w.tries + 1 }); }
      else keep.push(w);
    }
    return { run, keep, dropped };
  }
  // the buildings a focused pass has to look at: the named ones, their paired producer or factory, and what shares a route with them
  function focusKeys(names, near, routes) {
    const key = n => String(n).toLowerCase().replace(/_(?=\w)/g, ' '), keys = new Set(names.map(key));
    for (const [f, p] of Object.entries(near || {})) if (keys.has(key(f)) || keys.has(key(p))) { keys.add(key(f)); keys.add(key(p)); }
    for (const r of routes || []) if (r.stops.some(x => names.map(key).includes(key(x)))) r.stops.forEach(x => keys.add(key(x)));
    return keys;
  }
  // v0.54.0: the game's vehicle answer. Measured 9.6 s with 43 vehicles; the wait follows what was measured
  const ANSWER = { minMs: 12000, maxMs: 40000, firstMs: 25000, factor: 1.5, samples: 5, noRequestMs: 6000, retryMs: 60000, retryMaxMs: 600000 };
  function answerTimeout(samples) {
    if (!samples || samples.length < ANSWER.samples) return ANSWER.firstMs;
    const sorted = samples.slice().sort((a, b) => a - b), p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
    return Math.min(ANSWER.maxMs, Math.max(ANSWER.minMs, Math.round(p95 * ANSWER.factor)));
  }
  const retryMs = n => Math.min(ANSWER.retryMaxMs, ANSWER.retryMs * Math.pow(2, Math.max(0, n - 1)));
  // only a request asked at or after `since` can be this offer's: answered, failed, still pending, or none asked
  function offerReply(replies, o, since) {
    const mine = replies.filter(r => r.sent >= since);
    const hit = mine.find(r => r.at && r.amount === o.units && Math.abs(r.deadline / 60 - o.deadline) <= 1);
    if (hit) return { state: 'answered', info: hit };
    if (!mine.length) return { state: 'none' };
    return { state: mine.some(r => !r.at && !r.failed) ? 'pending' : 'failed' };
  }
  const queueAdd = (q, names) => q.concat([...new Set(names)].filter(n => !q.some(x => x.name === n)).map(name => ({ name, tries: 0 })));
  const queueAfter = (q, done, ok) => q.flatMap(x => !done.includes(x.name) ? [x] : ok || x.tries >= 2 ? [] : [{ name: x.name, tries: x.tries + 1 }]);
  const FINANCE = { rate: 0.015, minLoan: 1000 };
  // the button reads "Borrow" while empty (grey) and "Borrow €6,616.00" once an amount is typed (seen Dec 20)
  const allowedBorrow = text => /^Borrow( €[\d,.]+)?$/.test(String(text || '').trim());
  // v0.58.1: what is not known yet about the investments. Anything in this list means "not evaluated", never "nothing worth doing"
  function capitalUnknown({ look, idle, depots, profit, bank }) {
    const out = [], n = l => l.slice(0, 3).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
    if (!look) return ['the buildings and routes'];
    const trees = Object.keys(look.skills || {}).filter(k => look.skills[k].state === 'unread'), levels = Object.keys(look.states || {}).filter(k => look.states[k].state === 'unknown');
    if (trees.length) out.push('the skill trees of ' + n(trees.map(placeName)));
    if ((look.ask || []).length) out.push('the buyers of routes ' + n(look.ask));
    if (levels.length) out.push('the next level of ' + n(levels.map(placeName)));
    if (!Number.isInteger(idle)) out.push('the idle trucks');
    if (!depots || depots.some(d => CAPITAL[d.mode] && parksClass(d, CAPITAL[d.mode].cls) === null)) out.push('what each depot parks');
    if (!(profit > 0)) out.push('the profit of a day');
    if (!bank) out.push('the bank');
    return out;
  }
  const CAPITAL = { jumpEur: 60000, jumpMin: 15, reserve: 20000, perDay: 150000, everyMin: 10, waiting: 500, idleBox: 2,
    freight: { model: 'Stoltra Cityliner', cls: 'box_truck', price: 7500, perSlot: 2500 }, passenger: { model: 'Stoltra Stadtbus', cls: 'solo_bus', price: 15000, perSlot: 3400 } };
  // v0.58.1: does this depot (or its next level) park that class? null = the game did not say, which never approves a purchase
  const parksClass = (d, cls) => d && Array.isArray(d.parks) && d.parks.length ? d.parks.includes(cls) : null;
  // v0.56.2: free box trucks from the jobs pass's samples [time, box, bulk, ...], or null = unknown. Unknown is never zero.
  // Usable: whole numbers, not from the future, no older than fleet data may be (WORLD.staleSec.depots), and newer than the last purchase (it changed the count)
  function idleCount(samples, now, boughtAt) {
    const last = Array.isArray(samples) ? samples[samples.length - 1] : null;
    if (!Array.isArray(last)) return null;
    const at = last[0], box = last[1];
    if (!Number.isFinite(at) || !Number.isInteger(box) || box < 0) return null;
    return at > now || now - at > WORLD.staleSec.depots * 1000 || at <= (boughtAt || 0) ? null : box;
  }
  // v0.57.1: a day's operating profit, 0 when it was not measured within a day: an old or missing figure never carries a loan
  const profitOf = (stats, now) => { const p = stats && stats.at <= now && now - stats.at < 864e5 && stats.pnl && stats.pnl.yesterday && stats.pnl.yesterday['Operating profit']; return Number.isFinite(p) ? p : 0; };
  function capitalPlan({ cash, depots, waiting, idle, spent, buildings, gains, queue, states = {}, perSlot = {}, dayLimit, loan = 0, rate, debt = 0 }) {
    const actions = [], skipped = [], items = [];
    let own = Math.max(0, (cash || 0) - CAPITAL.reserve), owed = debt || 0;
    let funds = (cash || 0) - CAPITAL.reserve + (loan || 0), day = Math.max(CAPITAL.perDay, dayLimit || 0) - (spent || 0);   // v0.51.0: up to a day's operating profit is reinvested
    const name = d => (d.mode === 'freight' ? 'Depot ' : 'Bus depot ') + d.number;
    const counted = Number.isInteger(idle) && idle >= 0;
    const wanted = d => d.mode === 'freight' ? counted && idle <= CAPITAL.idleBox : (waiting || 0) >= CAPITAL.waiting;
    const whyNot = d => d.mode !== 'freight' ? 'few passengers waiting' : counted ? 'trucks are idle' : 'the idle truck count is unknown';
    // buildings: they keep producing while the works run (36 h to level 2, 72 h to level 3), so starting early costs no output
    const byKey = new Map((buildings || []).filter(b => b.next && !b.construction).map(b => [b.key, b]));
    const wantedUps = queue || Object.entries(gains || {}).filter(([k, g]) => g > 0 && byKey.has(k)).map(([k, gain]) => ({ keys: [k], gain, cost: byKey.get(k).next.costEur })).sort((a, b) => b.gain / b.cost - a.gain / a.cost);
    const queued = new Set(wantedUps.flatMap(u => u.keys));
    let before = Infinity;
    for (const u of wantedUps) {
      const list = u.keys.map(k => { const b = byKey.get(k), perDay = u.gain * b.next.costEur / u.cost; return { kind: 'upgrade', depot: placeName(k), level: b.next.level, cost: b.next.costEur, days: Math.round(b.next.costEur / perDay), perDay: Math.round(perDay) }; });
      const rank = u.gain / u.cost;
      // one that builds on an upgrade before it never moves ahead of it
      items.push({ list, what: u.keys.map(k => placeName(k) + ' to level ' + byKey.get(k).next.level).join(' with '), rank: u.needsEarlier ? Math.min(rank, before) : rank, up: true, needsEarlier: u.needsEarlier });
      before = Math.min(before, rank);
    }
    for (const [k, b] of byKey) if (!queued.has(k)) skipped.push({ what: placeName(k) + ' to level ' + b.next.level, why: (states[k] && states[k].why) || 'the extra output would have nowhere to go' });
    // vehicles for free slots. Few idle trucks say that more are wanted, not how many: at most what would still pass the test if all of them stood idle; the next pass counts again
    const slots = { freight: 0, passenger: 0 };
    let trucks = counted ? CAPITAL.idleBox + 1 - idle : 0;
    for (const d of depots || []) {
      const k = CAPITAL[d.mode], free = d.slots - d.used;
      if (!k) continue;
      const fits = parksClass(d, k.cls);
      if (fits !== true) { if (free > 0) skipped.push({ what: k.model + ' for ' + name(d), why: fits === null ? 'which vehicles it parks is unknown' : 'it does not park this vehicle at level ' + d.level }); continue; }   // its empty places are of no use yet
      if (free > 0 && !wanted(d)) skipped.push({ what: k.model + ' for ' + name(d), why: whyNot(d) });
      for (let i = 0; i < free; i++) {
        if (wanted(d) && (d.mode !== 'freight' || trucks-- > 0)) items.push({ list: [{ kind: 'vehicle', depot: name(d), model: k.model, cost: k.price }], what: k.model + ' for ' + name(d), rank: Math.max(k.perSlot, perSlot[d.mode] || 0) / k.price });
        else slots[d.mode]++;
      }
    }
    // one depot level a pass, only while what it would park is wanted and no slot stays empty; judged with the vehicles it is for
    for (const d of depots || []) {
      const k = CAPITAL[d.mode];
      if (!k || !d.next || d.construction) continue;
      const then = parksClass(d.next, k.cls), gain = d.next.slots - (parksClass(d, k.cls) ? d.slots : d.used), what = name(d) + ' to level ' + d.next.level, worth = gain * Math.max(k.perSlot, perSlot[d.mode] || 0), whole = d.next.costEur + gain * k.price;
      if (then !== true) skipped.push({ what, why: then === null ? 'which vehicles its next level parks is unknown' : 'its next level does not park a ' + k.model });
      else if (!(worth > 0)) skipped.push({ what, why: 'it parks no more vehicles' });
      else if (!wanted(d)) skipped.push({ what, why: whyNot(d) });
      else if (slots[d.mode] > 0) skipped.push({ what, why: slots[d.mode] + ' slots are still empty' });
      else { items.push({ list: [{ kind: 'upgrade', depot: name(d), level: d.next.level, cost: d.next.costEur, days: Math.round(whole / worth) }], what, rank: worth / whole }); break; }
    }
    // best return per euro first. What cannot start is listed with its cost, 
    let missed = false, first = null;
    for (const { list, what, up, needsEarlier } of items.sort((a, b) => b.rank - a.rank)) {
      const cost = list.reduce((n, a) => n + a.cost, 0), short = Math.max(0, Math.ceil(cost - own));
      const no = why => { skipped.push({ what, why, cost }); if (up) missed = true; };
      if (needsEarlier && missed) { skipped.push({ what, why: 'waits for an upgrade before it' }); continue; }
      if (first) { no(first + ' earns more and can be paid within the hour'); continue; }
      if (cost > day) { no('over the limit of a day'); continue; }
      if (cost > funds) { no('not enough cash and loan room today'); if (dayLimit > 0 && cost - funds <= dayLimit / 24) first = what; continue; }
      if (short && !borrowCovered(dayLimit, owed, short, rate)) { no(dayLimit > 0 ? 'a loan would cost more interest a day than the company earns' : 'the profit of a day is unknown: own money only'); continue; }
      for (const a of list) { a.borrow = Math.max(0, Math.ceil(a.cost - own)); owed += a.borrow; funds -= a.cost; day -= a.cost; own = Math.max(0, own - a.cost); actions.push(a); }
    }
    return { actions, skipped };
  }

  // v0.51.0, pure: what one upgrade (+20 % batch) would add per day, only as far as the goods can really go on: a factory needs unused input, a producer a taker with room or a route that sells
  const UPGRADE = { afterCosts: 0.85, buyerDays: 3, asksPerPass: 2, dataMin: 60, retryMin: 30 };
  const sellKey = x => x.pos ? x.pos.map(n => (+n).toFixed(4)).join(',') : String(x.label);
  const placeName = k => k[0].toUpperCase() + k.slice(1).replace(/_/g, ' ');
  // ---------------- v0.58.1, pure: what the script may spend. Off unless the user switched exactly this on; not in the backup, so a new browser starts with everything off.
  // skills: false, true (every production building) or a list of names. Depots, bus depots and HQ follow a fixed list and are not judged by earnings: only by name
  const PERMITS = ['skills', 'invest'];
  function permitsOf(saved) {
    const p = saved && typeof saved === 'object' ? saved : {}, names = Array.isArray(p.skills) ? p.skills.filter(x => typeof x === 'string' && x.trim()).map(nameKey) : null;
    return { skills: names ? (names.length ? names : false) : p.skills === true, invest: p.invest === true };
  }
  const permitted = (p, what, name, judged = true) => !PERMITS.includes(what) ? false : Array.isArray(p[what]) ? p[what].includes(nameKey(name)) : p[what] === true && (what !== 'skills' || judged);
  const permitLine = p => 'Allowed: skills ' + (Array.isArray(p.skills) ? p.skills.map(placeName).join(', ') : p.skills ? 'all production' : 'no') + ' · investments ' + (p.invest ? 'yes' : 'no');
  // ---------------- v0.58.0, pure: skills of any production building, from its tree data alone (no list per building type)
  // What an effect type changes in the building record: factor = 1 + sign * points / 10,000, a drawback counts against it. Checked on Dec 22 against all 30 buildings.
  // No "on": the game says what it does, but its worth in EUR cannot be told from the building's figures. A type missing here is unknown: reported, never bought.
  const EFFECTS = { cycle_time: { on: 'sec', sign: -1 }, yield: { on: 'outputs', sign: 1 }, input_saving: { on: 'inputs', sign: -1 }, operating_cost: { on: 'cost', sign: -1 }, upkeep: { on: 'upkeep', sign: -1 }, handling_time: {}, stock_capacity: {}, recipe_unlock: {} };
  const modOf = (mods, type) => { const m = (mods || {})[type]; return m ? Math.min(m.cap, m.value) : 0; };
  // the building as it would be with these skills learned
  function withSkills(b, steps) {
    const tree = b.tree, mods = { ...tree.mods }, spent = steps.reduce((n, x) => n + x.cost, 0), t = b.terms;
    for (const n of steps) for (const [e, dir] of [[n.effect, 1], [n.drawback, -1]]) if (e && mods[e.type]) mods[e.type] = { ...mods[e.type], value: mods[e.type].value + dir * e.bp };
    const f = type => { const s = EFFECTS[type].sign; return (1 + s * modOf(mods, type) / 1e4) / (1 + s * modOf(tree.mods, type) / 1e4); }, side = (list, k) => list.map(x => ({ ...x, units: x.units * k }));
    const ids = new Set(steps.map(n => n.id)), took = new Set(steps.map(n => n.branch).filter(Boolean));
    return { ...b, skillPoints: b.skillPoints - spent, terms: t && { ...t, sec: t.sec * f('cycle_time'), inputs: side(t.inputs, f('input_saving')), outputs: side(t.outputs, f('yield')), cost: t.cost === null || t.cost === undefined ? t.cost : t.cost * f('operating_cost') },
      tree: { ...tree, mods, assumed: true, nodes: tree.nodes.map(n => ids.has(n.id) ? { ...n, rank: n.rank + 1 } : n), forks: tree.forks.map(k => k.taken ? k : { ...k, taken: k.branches.find(x => took.has(x)) || null }) } };
  }
  // every skill still open: the cheapest way to it (steps in learning order), or why it is put off. tilt: which of two equally cheap ways is the better one
  const LOCKS = [null, 'insufficient_points', 'prerequisite_missing', 'max_rank', 'specialization_taken'];
  function skillPaths(tree, tilt = () => 0) {
    const by = new Map(tree.nodes.filter(n => n.id).map(n => [n.id, n])), deferred = [], open = new Set(), choice = new Set(), learned = new Set(tree.nodes.filter(n => n.rank > 0).map(n => n.id));
    for (const n of tree.nodes) {
      if (!n.problem && n.rank >= n.max) continue;
      const no = why => deferred.push({ node: n.id, why });
      if (n.problem) { no(n.problem); continue; }
      const fork = n.branch && tree.forks.find(f => f.branches.includes(n.branch)), types = [n.effect, n.drawback].filter(Boolean).map(e => e.type), odd = types.find(t => !EFFECTS[t]), blind = types.find(t => EFFECTS[t] && EFFECTS[t].on && !tree.mods[t]);
      if (n.branch && !fork) { no('its branch ' + n.branch + ' is unknown'); continue; }
      if (fork && fork.taken && fork.taken !== n.branch) continue;   // closed for good
      if (odd) { no('unknown effect ' + odd); continue; }
      if (blind) { no('the game does not show its limit for ' + blind); continue; }
      if (!LOCKS.includes(n.reason)) { no('locked for an unknown reason: ' + n.reason); continue; }
      if (n.requires.some(r => !by.has(r))) { no('it needs a skill the game does not list'); continue; }
      if (fork && !fork.taken) choice.add(n.id);
      open.add(n.id);
    }
    const near = id => by.get(id).links.concat(tree.nodes.filter(n => (n.links || []).includes(id)).map(n => n.id));
    // the cheapest chain from what is learned (or an entry) to a skill; a tree without a graph has only its requirements
    const chain = (id, have) => {
      if (!tree.graph) return [id];
      const dist = new Map(), prev = new Map(), todo = new Set(open), w = x => by.get(x).cost - tilt(by.get(x)) / 1000;
      for (const x of open) if (by.get(x).entry || near(x).some(y => have.has(y))) dist.set(x, w(x));
      for (;;) {
        const x = [...todo].filter(y => dist.has(y)).sort((p, q) => dist.get(p) - dist.get(q))[0];
        if (x === undefined) return null;
        if (x === id) break;
        todo.delete(x);
        for (const y of near(x)) if (todo.has(y) && !(dist.get(y) <= dist.get(x) + w(y))) { dist.set(y, dist.get(x) + w(y)); prev.set(y, x); }
      }
      const out = [id]; while (prev.has(out[0])) out.unshift(prev.get(out[0]));
      return out;
    };
    const reach = (id, have, busy) => {
      if (have.has(id)) return [];
      const way = busy.has(id) || !open.has(id) ? null : chain(id, have), got = new Set(have), out = [];
      if (!way) return null;
      for (const c of way) {
        for (const r of by.get(c).requires) { const x = reach(r, got, new Set([...busy, id, c])); if (!x) return null; for (const y of x) { got.add(y); out.push(y); } }
        if (!got.has(c)) { got.add(c); out.push(c); }
      }
      return out;
    };
    const paths = [];
    for (const id of open) {
      const ids = learned.has(id) ? [id] : reach(id, learned, new Set());
      if (!ids) { deferred.push({ node: id, why: 'no known way leads to it' }); continue; }
      const steps = ids.map(x => by.get(x));
      // the game itself must agree that the first step can be learned now
      if (!tree.assumed && steps[0].reason && steps[0].reason !== 'insufficient_points') { deferred.push({ node: id, why: 'the game locks ' + steps[0].id + ', although its way looks open' }); continue; }
      paths.push({ node: id, steps, cost: steps.reduce((n, x) => n + x.cost, 0), choice: ids.some(x => choice.has(x)) });
    }
    return { paths, deferred };
  }
  // does the stored tree still belong to the building as it is now?
  const treeStale = b => !b.tree.assumed && (b.skillPoints < b.tree.free || (b.terms && b.terms.mods && Object.keys(b.terms.mods).some(k => b.tree.mods[k] && ((b.terms.inputs || []).length || k !== 'input_saving') && b.terms.mods[k] !== modOf(b.tree.mods, k))));
  // what the free points of a building are best used for. judge(after) = the same evaluation an upgrade gets
  // states: ready (learn steps now) / save (the best one needs more points) / choice (only a branch is left, the user picks) / blocked / unknown / unread / none
  function skillLook(b, judge) {
    const t = b.tree, say = (state, why, more) => ({ state, why, deferred: [], ...more });
    if (!t) return b.skillPoints > 0 ? say('unread', 'its skill tree was not read yet') : say('none', 'no free points');
    if (t.problem) return say('unknown', t.problem);
    if (treeStale(b)) return b.skillPoints > 0 ? say('unread', 'its skill tree changed since it was read') : say('none', 'no free points');
    if (!t.nodes.length) return say('none', 'it has no skills');
    const solo = new Map(), first = skillPaths(t);
    if (!(b.skillPoints > 0)) return say('none', first.paths.length ? 'no free points' : 'nothing left to learn', { deferred: first.deferred });
    for (const p of first.paths) { const n = p.steps[p.steps.length - 1]; solo.set(n.id, Math.max(0, judge(withSkills(b, [n])).gain || 0)); }
    const top = Math.max(1, ...solo.values()), { paths, deferred } = skillPaths(t, n => (solo.get(n.id) || 0) / top);
    const all = paths.map(p => ({ ...p, look: judge(withSkills(b, p.steps)) })), rate = p => p.look.gain / p.cost, good = all.filter(p => p.look.state === 'ready').sort((x, y) => rate(y) - rate(x) || x.cost - y.cost);
    const fork = good.find(p => p.choice), extra = { deferred, ...(fork ? { choice: { node: fork.node, gain: fork.look.gain, points: fork.cost } } : {}) }, best = good.find(p => !p.choice);
    // v0.58.1: more output of unknown worth may be the best use of these points: nothing smaller is learned before it is known
    const blind = all.find(p => !p.choice && p.look.state === 'unknown' && p.look.want > 0) || (best ? null : all.find(p => !p.choice && p.look.state === 'unknown'));
    if (blind) return say('unknown', blind.look.why, { ...extra, ask: blind.look.ask });
    // a branch that earns more a point and could not be paid any more afterwards: the points are kept for the user's pick
    if (best && fork && rate(fork) > rate(best) && b.skillPoints - best.cost < fork.cost) return say('choice', 'its branch would earn more than what is open without it', extra);
    if (best) {
      const it = { node: best.node, steps: best.steps, points: best.cost, gain: best.look.gain, raises: best.look.want > 0, evidence: best.look.evidence, ...extra };
      return best.cost <= b.skillPoints ? say('ready', '', it) : say('save', 'keeps ' + b.skillPoints + ' of ' + best.cost + ' points for ' + placeName(best.node), it);
    }
    const full = all.find(p => !p.choice && p.look.want > 0);
    if (fork) return say('choice', 'only its branch is left to pick', extra);
    if (!all.length) return say(deferred.length ? 'unknown' : 'none', deferred.length ? 'none of its open skills can be judged' : 'nothing left to learn', extra);
    return say('blocked', full ? full.look.why : 'none of its open skills would earn anything now', extra);
  }
  // the affordable skills that raise a building's output most: its half of a complementary investment
  function pushSkills(b) {
    if (!b.tree || b.tree.problem || !(b.skillPoints > 0) || !b.terms || treeStale(b)) return null;
    const speed = x => x.terms.outputs.length ? x.terms.outputs[0].units / x.terms.sec : 0;
    const list = skillPaths(b.tree).paths.filter(p => !p.choice && p.cost <= b.skillPoints).map(p => ({ ...p, after: withSkills(b, p.steps) })).filter(p => speed(p.after) > speed(b) * 1.0001);
    return list.sort((x, y) => speed(y.after) - speed(x.after) || x.cost - y.cost)[0] || null;
  }
  // v0.57.1, pure: every upgradable building, sorted into ready / complement (needs something else first) / blocked / unknown.
  // Effect and upkeep of the next level, yields and input savings are the game's own; a buyer takes what its page says an hour. What is not known never approves anything.
  // Works under way (and upgrades already planned) count with their new batch on both sides, so inputs, trucks and buyers are never given out twice.
  // evidence: confirmed = read in the game or seen in the stock; probable = calculated from the game's lap times and rates
  // v0.58.0: an investment is "the same building afterwards": a level higher, or with skills learned. Both are judged here, by the same figures, for every building type.
  const upgraded = b => ({ ...b, construction: { toLevel: b.next.level } });
  function upgradeLook({ buildings, routes, vehicles, prices, buyers = {}, skip = [], now = Date.now(), asOf = now }) {
    const all = inOrder(buildings, b => b.key), base = new Map(all.map(b => [b.key, b])), allFlows = inOrder(routeFlows(routes, all, vehicles), f => f.number), flows = allFlows.filter(f => f.operational);
    // v0.58.2: rates and routes read too long ago prove nothing (a route may have been changed in another browser)
    const old = clash(all) || now - asOf <= UPGRADE.dataMin * 60000 ? clash(all) : 'the buildings or routes were not read within the last ' + UPGRADE.dataMin + ' minutes';
    const left = new Set(skip.map(nameKey)), stops = new Map((routes || []).map(r => [r.number, r.stops.filter(x => x.actions.includes('sell'))]));
    const price = good => Math.max(0, ...Object.keys(prices || {}).filter(x => x.toLowerCase().replace(/ /g, '_') === String(good).toLowerCase().replace(/ /g, '_')).map(k => prices[k] || 0));
    // names come as "Cement works 1" or as the key "cement_works 1"
    const skipped = b => left.has(nameKey(b.key));
    // z = the building afterwards; others = changes assumed elsewhere
    function assess(z, others = []) {
      const key = z.key, byKey = new Map(base);
      for (const o of others) byKey.set(o.key, o);
      const b = byKey.get(key), outs = x => ((x.recipe || {}).outputs || []).map(o => o.good), out = x => outs(x)[0], inputs = x => ((x.recipe || {}).inputs || []).map(i => i.good);
      // the game shows upkeep before skills
      const upkeep = x => (x.construction && x.level !== 0 && x.next && Number.isFinite(x.next.upkeepEur) ? x.next.upkeepEur : x.upkeepEur) * (1 - modOf((x.tree || {}).mods, 'upkeep') / 1e4);
      const boost = boostOf, made = makesOf, takes = takesOf, ledger = (map, good, want) => materials({ buildings: [...map.values()], routes, flows: allFlows }, good, want);
      const sum = (keys, f) => [...new Set(keys)].reduce((n, k) => n + (byKey.has(k) ? f(byKey.get(k)) : 0), 0);
      const carrying = (x, good = out(x)) => flows.filter(f => f.sources.includes(x.key) && f.goods.includes(good));
      const trucks = list => { const rigs = new Map(); for (const f of list) for (const n of f.suitable) rigs.set(n, Math.max(rigs.get(n) || 0, f.capPerRig || 0)); return list.every(f => f.capPerRig > 0) ? [...rigs.values()].reduce((n, c) => n + c, 0) : null; };
      // spare truck capacity for what leaves a building; everything that rides on the same leg counts
      const haulSpare = (x, goods) => {
        const list = [...new Set(goods.flatMap(g => carrying(x, g)))], cap = trucks(list);
        if (cap === null) return null;
        const load = new Set(list.flatMap(f => (f.takers.includes(x.key) ? [x.key] : f.sources.filter(k => !f.takers.includes(k))).flatMap(k => f.goods.map(g => k + '|' + g))));
        return cap - [...load].reduce((n, e) => { const [k, g] = e.split('|'); return n + made(byKey.get(k), g); }, 0);
      };
      const feedsOf = x => flows.filter(f => f.takers.includes(x.key) && f.goods.some(g => inputs(x).includes(g)));
      const feedSpare = x => {
        const list = feedsOf(x), cap = trucks(list);
        if (cap === null) return null;
        const load = new Set(list.flatMap(f => f.takers.flatMap(k => f.goods.filter(g => inputs(byKey.get(k)).includes(g)).map(g => k + '|' + g))));
        return cap - [...load].reduce((n, e) => { const [k, g] = e.split('|'); return n + takes(byKey.get(k), g); }, 0);
      };
      const ask = new Set();
      // extra units an hour of a building's product that can leave and be used, and what one of them is worth in the end
      const exitOf = (x, good, seen) => {
        const list = carrying(x, good);
        if (!list.length || seen.includes(x.key)) return { room: 0, why: 'no working route carries its ' + good, more: true };
        const haul = haulSpare(x, [good]), takers = [...new Set(list.flatMap(f => f.takers))].filter(k => k !== x.key && inputs(byKey.get(k)).includes(good)).map(k => byKey.get(k));
        let room, why, each = 0, missing = haul === null ? 'the lap time or load of its trucks is unknown' : '', goodSold = good;
        if (takers.length) {
          const feeding = flows.filter(f => f.goods.includes(good) && f.takers.some(k => takers.some(t => t.key === k)));
          const intake = sum(takers.map(t => t.key), t => takes(t, good)) - sum(feeding.flatMap(f => f.sources), t => made(t, good));
          const next = takers.map(t => ({ t, e: exit(t, seen.concat(x.key)), per: takes(t, good) > 0 ? made(t, out(t)) / takes(t, good) : 0 }));
          const onward = next.reduce((n, y) => n + (y.per > 0 ? Math.max(0, y.e.room) / y.per : 0), 0);
          room = Math.min(intake, onward);
          why = onward < intake ? 'what ' + takers.map(t => placeName(t.key)).join(' and ') + ' makes of it cannot leave: ' + next[0].e.why : 'the factories taking its ' + good + ' are full';
          missing = missing || (next.find(y => y.e.missing) || { e: {} }).e.missing || '';
          each = Math.min(...next.map(y => y.e.each * y.per)); goodSold = next[0].e.good;
        } else {
          const sites = r => (stops.get(r.number) || []), keys = new Map(list.flatMap(f => sites(f).map(st => [sellKey(st), f.number])));
          const known = k => { const r = buyers[k]; return r && now - r.at < UPGRADE.buyerDays * 864e5 && r.goods && r.goods[good] && r.goods[good].perHour >= 0 ? r.goods[good].perHour : null; };
          const sellers = flows.filter(f => f.goods.includes(good) && sites(f).some(st => keys.has(sellKey(st)))).flatMap(f => f.sources);
          for (const [k, n] of keys) if (known(k) === null) ask.add(n);
          if (!keys.size) { room = 0; why = 'nobody buys its ' + good + ' on its routes'; }
          else { room = [...keys.keys()].reduce((n, k) => n + (known(k) || 0), 0) - sum(sellers, t => made(t, good)); why = 'its buyer takes no more ' + good + ' an hour'; }
          if ([...keys.keys()].some(k => known(k) === null)) { room = Infinity; missing = missing || 'what its buyer takes an hour was not read yet'; }
          each = price(good);
          if (!each) missing = missing || 'no price seen for ' + good;
        }
        if (haul !== null && haul < room) { room = haul; why = 'its trucks cannot carry more'; }
        return { room: Math.max(0, room), why, missing, each, good: goodSold, more: why === 'its trucks cannot carry more' };
      };
      // a building with several products runs only while all of them can leave: counted in units of the first one
      const exit = (x, seen = []) => {
        const goods = outs(x), main = made(x, goods[0]);
        if (goods.length < 2 || !(main > 0)) return exitOf(x, goods[0], seen);
        const parts = goods.map(g => ({ e: exitOf(x, g, seen), k: made(x, g) / main })), tight = parts.slice().sort((p, q) => p.e.room / p.k - q.e.room / q.k)[0], haul = haulSpare(x, goods), room = haul === null ? Infinity : haul / parts.reduce((n, p) => n + p.k, 0);
        return { ...tight.e, room: Math.max(0, Math.min(tight.e.room / tight.k, room)), missing: (parts.find(p => p.e.missing) || { e: {} }).e.missing || '', each: parts.reduce((n, p) => n + p.e.each * p.k, 0), good: goods[0] };
      };
      const put = (state, why, extra) => ({ state, why, ...extra });
      if (!b.terms || !z.terms || !(made(b, out(b)) > 0) || !Number.isFinite(boost(z)) || !Number.isFinite(upkeep(z)) || !Number.isFinite(upkeep(b)) || !Number.isFinite(b.terms.cost)) return put('unknown', 'the game does not say what this building makes, costs or would gain');
      const was = made(b, out(b)), full = made(z, out(z)), want = full - was > was * 1e-6 ? full - was : 0, saved = upkeep(b) - upkeep(z), lacks = b.stall && b.stall.reason === 'missing_inputs', per = (x, g) => takes(x, g) / made(x, out(x));
      const stop = skipped(b) ? put('blocked', 'it is in a running test, or its last upgrade added nothing')
        : lacks && !inputs(b).some(g => (!b.stall.good || g === b.stall.good) && per(z, g) < per(b, g) * 0.999999) ? put('blocked', 'it lacks ' + (b.stall.good || inputs(b).join(' or ')))
        : b.stall && b.stall.reason === 'output_full' ? put('complement', 'it stands with full output: trucks or a taker first')
        : outs(b).some(g => !carrying(b, g).length) ? put('complement', 'no working route carries its ' + outs(b).find(g => !carrying(b, g).length)) : null;
      // a building that cannot use more output still pays its upkeep: only that saving is certain
      if (stop) return want || !(saved > 0) ? { ...stop, want } : put('ready', '', { gain: Math.round(saved), want: 0, side: saved, evidence: { effect: 'confirmed' } });
      const leaves = exit(b), supply = new Map(inputs(b).map(g => [g, ledger(byKey, g).to(key)])), limits = x => {
        const list = [{ max: was + leaves.room, why: leaves.why, more: leaves.more, unknown: leaves.missing }], top = made(x, out(x));
        if (old) list.push({ max: Infinity, unknown: old });
        if (!inputs(b).length) return list;
        for (const g of inputs(b)) {
          const has = supply.get(g);   // every other factory is served first, whichever route it hangs on
          list.push(has.unknown ? { max: Infinity, unknown: has.unknown } : { max: takes(x, g) > 0 ? top * has.units / takes(x, g) : Infinity, why: 'too little spare ' + g });
        }
        const room = feedSpare(b), load = y => inputs(b).reduce((n, g) => n + takes(y, g), 0);
        list.push(room === null ? { max: Infinity, unknown: 'the lap time or load of the trucks feeding it is unknown' } : { max: top * Math.max(0, load(b) + room) / load(x), why: 'the trucks feeding it cannot bring more', more: true });
        return list;
      };
      // what really leaves before and after: the building's own speed, or whatever holds it back
      const bound = limits(z), runs = Math.min(was, ...limits(b).map(x => x.max)), will = Math.min(full, ...bound.map(x => x.max)), extra = will - runs;
      const tight = bound.slice().sort((x, y) => x.max - y.max)[0], share = want ? Math.max(0, Math.min(1, extra / want)) : 1, miss = want || Math.abs(extra) > was * 1e-6 ? bound.find(x => x.unknown) : null;
      if (share < GROWTH.usable) return put(tight.more ? 'complement' : 'blocked', tight.why + ' (only ' + Math.round(share * 100) + ' % of the extra output could be used)', { share, want });
      if (miss) return put('unknown', miss.unknown, { share, want, ask: [...ask] });
      // v0.58.2: raw goods sold today that would go into this building instead are no longer sold
      let lost = 0;
      for (const g of extra > 0 ? inputs(b) : []) {
        const today = ledger(base, g, { [key]: takes(b, g) * runs / was }).sold, then = ledger(new Map(byKey).set(key, z), g, { [key]: takes(z, g) * will / full }).sold, units = Object.keys(today).reduce((n, k) => n + Math.max(0, today[k] - (then[k] || 0)), 0);
        if (units > 1e-6 && !(price(g) > 0)) return put('unknown', 'what the raw ' + g + ' it would use is sold for was not seen', { share, want, ask: [...ask] });
        lost += units * price(g) * 24 * UPGRADE.afterCosts;
      }
      const spend = (x, units) => x.terms.cost * boost(x) * 3600 / x.terms.sec * units / made(x, out(x)), side = (spend(b, runs) - spend(z, will)) * 24 + saved;
      const gain = Math.round((extra ? extra * leaves.each * 24 * (extra > 0 ? UPGRADE.afterCosts : 1) : 0) + side - lost);
      if (!(gain > 0)) return put('blocked', want ? 'it would not cover its added upkeep and running costs' : 'it would earn nothing', { share, want });
      const stock = side => (b.stock || []).filter(x => x.side === side && x.capacity).map(x => x.amount / x.capacity), ins = stock('input'), left_ = stock('output');
      const evidence = { effect: 'confirmed', inputs: !inputs(b).length || (ins.length && ins.every(x => x >= 0.9)) ? 'confirmed' : 'probable', transport: left_.length && left_.every(x => x <= 0.5) ? 'confirmed' : 'probable', buyer: leaves.good === out(b) ? 'confirmed' : 'probable' };
      return put('ready', '', { share, gain, want, side, more: +extra.toFixed(2), evidence });
    }
    const looks = {}, open = b => b && b.next && !b.construction && out0(b), out0 = b => (((b.recipe || {}).outputs || [])[0] || {}).good;
    // every building with a skill tree or free points, then every level: free points that add output come first, they cost nothing
    const skills = {};
    for (const b of all) if (b.level !== 0 && (b.tree || b.skillPoints > 0)) skills[b.key] = skillLook(b, z => assess(z));
    for (const b of all) if (open(b)) {
      const s = skills[b.key] || {}, r = b.next.batch > (b.terms || {}).batch && Number.isFinite(b.next.upkeepEur) ? assess(upgraded(b)) : { state: 'unknown', why: 'the game does not say what the next level brings' };
      looks[b.key] = r.state !== 'ready' ? r : s.state === 'unread' ? { state: 'complement', why: s.why + ' (' + b.skillPoints + ' free points)', held: true }
        : s.state === 'ready' && s.raises ? { state: 'complement', why: 'free skill points first: ' + s.steps.map(n => placeName(n.id)).join(', ') + ' add output at no cost', held: true } : r;
    }
    // a producer and its factory, each useless alone: judged as one investment (levels or skills), each with the other's change in place
    const pairs = [], seen = new Set(), ways = new Map(), idle = r => r && r.state !== 'ready';
    const waysOf = b => {
      if (!ways.has(b.key)) { const p = pushSkills(b), s = skills[b.key]; ways.set(b.key, [open(b) && idle(looks[b.key]) && !looks[b.key].held && b.next.batch > (b.terms || {}).batch && { up: b.key, after: upgraded(b) }, p && idle(s) && { skill: { key: b.key, node: p.node, steps: p.steps, points: p.cost }, after: p.after }].filter(Boolean)); }
      return ways.get(b.key);
    };
    for (const f of flows) for (const a of f.sources) for (const c of f.takers) {
      const src = base.get(a), t = base.get(c), id = a + '+' + c;
      if (a === c || seen.has(id) || !src || !t || !((t.recipe || {}).inputs || []).some(i => ((src.recipe || {}).outputs || []).some(o => o.good === i.good))) continue;
      seen.add(id);
      for (const p of waysOf(src)) for (const q of waysOf(t)) {
        const x = assess(p.after, [q.after]), y = assess(q.after, [p.after]);
        if (x.state !== 'ready' || y.state !== 'ready') continue;
        const gain = Math.round(y.gain + x.side);
        if (gain > 0) pairs.push({ keys: [p.up, q.up].filter(Boolean), skills: [p.skill, q.skill].filter(Boolean), gain, share: Math.min(x.share, y.share), evidence: y.evidence });
      }
    }
    return { looks, skills, pairs };
  }
  const upgradeGains = input => Object.fromEntries(Object.entries(upgradeLook(input).looks).filter(([, x]) => x.state === 'ready').map(([k, x]) => [k, x.gain]));
  // pure: everything worth doing with buildings, best return first; each step is assumed done before the next is judged, so nothing is given out twice.
  // Skills cost points, not money: they come before anything paid, best EUR a day per point first. learn = skills to learn now, queue = levels to buy
  function upgradeQueue(input) {
    let list = inOrder(input.buildings, b => b.key), first = null, now0 = null, held = new Set();
    const queue = [], learn = [], id = i => i.keys.concat(i.skills.map(s => s.key + '*')).join('+');
    for (let n = 0; ; n++) {
      const seen = upgradeLook({ ...input, buildings: list }), { looks, skills, pairs } = seen, by = k => list.find(b => b.key === k);
      if (!n) now0 = seen;
      const items = Object.entries(looks).filter(([, x]) => x.state === 'ready').map(([k, x]) => ({ keys: [k], skills: [], gain: x.gain, evidence: x.evidence }))
        .concat(Object.entries(skills).filter(([, x]) => x.state === 'ready').map(([k, x]) => ({ keys: [], skills: [{ key: k, node: x.node, steps: x.steps, points: x.points }], gain: x.gain, evidence: x.evidence })), pairs);
      for (const i of items) { i.cost = i.keys.reduce((m, k) => m + by(k).next.costEur, 0); i.points = i.skills.reduce((m, s) => m + s.points, 0); }
      const free = items.filter(i => !i.cost).sort((a, b) => b.gain / b.points - a.gain / a.points || (id(a) < id(b) ? -1 : 1))[0];
      let best = free;
      if (!free) {
        const paid = items.filter(i => !held.has(id(i)));
        if (!first) {
          // a level that only pays once a skill is really learned waits for it: judged again when it is
          const today = new Set(Object.entries(now0.looks).filter(([, x]) => x.state === 'ready').map(([k]) => k).concat(now0.pairs.map(id)));
          held = new Set(paid.map(id).filter(x => learn.length && !today.has(x)));
          first = new Set(paid.map(id));
        }
        best = paid.filter(i => !held.has(id(i))).sort((a, b) => b.gain / b.cost - a.gain / a.cost || (id(a) < id(b) ? -1 : 1))[0];
      }
      if (!best) {
        const states = { ...looks };
        for (const k of Object.keys(states)) if (states[k].state === 'ready') states[k] = now0.looks[k].held ? now0.looks[k] : { state: 'complement', why: 'waits until the planned skills are learned' };
        return { queue, learn, states, skills: now0.skills, ask: [...new Set(Object.values(looks).concat(Object.values(skills)).flatMap(x => x.ask || []))] };
      }
      if (best.cost) queue.push({ ...best, needsEarlier: !first.has(id(best)) }); else learn.push(...best.skills.map(s => ({ ...s, gain: best.gain, evidence: best.evidence })));
      const steps = new Map(best.skills.map(s => [s.key, s.steps]));
      list = list.map(b => best.keys.includes(b.key) ? upgraded(b) : steps.has(b.key) ? withSkills(b, steps.get(b.key)) : b);
    }
  }
  // pure: a line for each building whose points are used, kept or cannot be judged - nothing is passed over silently
  function skillNotes({ learn = [], skills = {} }) {
    const nodes = l => l.map(placeName).join(', '), out = learn.map(x => placeName(x.key) + ': worth learning ' + nodes(x.steps.map(n => n.id)) + ' (' + x.points + ' points, +EUR ' + x.gain + '/day)');
    for (const [k, x] of Object.entries(skills)) {
      if (['save', 'unread', 'unknown', 'blocked', 'choice'].includes(x.state)) out.push(placeName(k) + ': skill points kept, ' + x.why + (x.choice ? ' - your choice: ' + placeName(x.choice.node) + ' +EUR ' + x.choice.gain + '/day' : ''));
      if ((x.deferred || []).length) out.push(placeName(k) + ': not judged ' + x.deferred.map(d => placeName(d.node || '(unnamed)') + ' (' + d.why + ')').join(', '));
    }
    return out;
  }
  // skill pages opened back to back were refused by the server (429): a few unread trees a pass, those that hold a level back first
  const TREES_PER_PASS = 6;
  const treesToRead = ({ skills, states }, first) => { const wait = k => first && first.has(k) ? -1 : (states[k] || {}).held ? 0 : 1; return Object.keys(skills).filter(k => skills[k].state === 'unread').sort((a, b) => wait(a) - wait(b)).slice(0, TREES_PER_PASS); };
  // v0.58.1: everything a building shares goods, trucks or a buyer with. Its points are only spent once all of that can be compared
  function chainOf(key, { buildings, routes, vehicles }) {
    const flows = routeFlows(routes, buildings, vehicles), sold = new Map((routes || []).map(r => [r.number, r.stops.filter(x => x.actions.includes('sell')).map(sellKey)])), keys = new Set([key]), nums = new Set();
    for (let more = true; more;) {
      more = false;
      const rigs = new Set(flows.filter(f => nums.has(f.number)).flatMap(f => f.vehicles)), shops = new Set([...nums].flatMap(n => sold.get(n) || []));
      for (const f of flows) if (!nums.has(f.number) && (f.sources.concat(f.takers).some(k => keys.has(k)) || f.vehicles.some(v => rigs.has(v)) || (sold.get(f.number) || []).some(x => shops.has(x)))) { nums.add(f.number); f.sources.concat(f.takers).forEach(k => keys.add(k)); more = true; }
    }
    return { keys, routes: nums };
  }
  // pure: what the next skill step opens: trees to read, and buildings that may learn now, best use of points first. waits = why the others do not
  function skillWork(look, input, permits, points = {}) {
    const mine = Object.keys(look.skills).filter(k => permitted(permits, 'skills', k)), chains = new Map(mine.map(k => [k, chainOf(k, input)])), first = new Set([...chains.values()].flatMap(c => [...c.keys]));
    // money needs every tree known (a level waits for free points); skills alone need only the chains of the buildings that may learn
    const all = permits.invest, skills = all ? look.skills : Object.fromEntries(Object.entries(look.skills).filter(([k]) => first.has(k)));
    const read = treesToRead({ ...look, skills }, first), learn = [], waits = {};
    for (const key of new Set(look.learn.map(x => x.key))) {
      if (!chains.has(key)) { waits[key] = 'learning is not allowed for it'; continue; }
      const c = chains.get(key), tree = [...c.keys].find(k => (look.skills[k] || {}).state === 'unread'), buyer = (look.ask || []).find(n => c.routes.has(n));
      if (tree) waits[key] = 'the skill tree of ' + placeName(tree) + ' in its chain was not read yet';
      else if (buyer !== undefined) waits[key] = 'what the buyer of route ' + buyer + ' in its chain takes was not read yet';
      else learn.push(key);
    }
    return { read, learn, waits };
  }
  // v0.58.1, measured Dec 22: a skill page asks for its tree about 43 times (48 requests); the 6th page within 7 s was refused at 232 requests in 10 s, and the page's own retries then doubled the calls.
  // A page is opened only when the shared budget has room for all of it, in the minute and in the last 10 seconds, and not while the server refuses
  const SKILL_PAGE = { reqs: 50, burstMs: 10000, burst: 150, reuseMs: 2000 };
  const skillPageWait = (reqs, hits, now, o = BUDGET) => Math.max(budgetWait(reqs, hits, now, 'plan', { ...o, plan: o.plan - SKILL_PAGE.reqs }), budgetWait(reqs, hits, now, 'plan', { ...o, windowMs: SKILL_PAGE.burstMs, plan: SKILL_PAGE.burst - SKILL_PAGE.reqs }));
  // identical reads of one skill tree share one answer (also a refusal) while it is on its way and shortly after. Any write clears it. send = the page's own request
  function sharedReads(clock = Date.now, ttl = SKILL_PAGE.reuseMs) {
    const open = new Map();
    const get = (key, send) => {
      let h = open.get(key), first = false;
      if (!h || (h.at !== null && clock() - h.at >= ttl)) {
        first = true; h = { at: null, answer: send() }; open.set(key, h);
        const mine = h; h.answer.then(() => { mine.at = clock(); }, () => { if (open.get(key) === mine) open.delete(key); });
      }
      return { first, answer: h.answer.then(r => r.clone(), e => { if (first) throw e; return get(key, send).answer; }) };   // the first asker gave up (page left): the next one asks itself
    };
    return { get, clear: () => open.clear() };
  }
  // the game draws each skill at its own x/y times one scale: found by place, checked by state, so no table of names is needed. drawn = [{ label, x, y }]
  function skillOnPage(tree, id, drawn, branch = false) {   // branch: may open a branch (it closes the other one); only for a caller that judged both
    const n = tree.nodes.find(x => x.id === id), far = l => Math.max(0, ...l.flatMap(p => [Math.abs(p.x), Math.abs(p.y)])), at = tree.nodes.filter(x => Number.isFinite(x.x) && Number.isFinite(x.y));
    if (!n || !Number.isFinite(n.x) || !Number.isFinite(n.y) || drawn.length !== tree.nodes.length || !(far(at) > 0)) return -1;
    const scale = far(drawn) / far(at), hits = drawn.map((p, i) => Math.abs(p.x - n.x * scale) < 1 && Math.abs(p.y - n.y * scale) < 1 ? i : -1).filter(i => i >= 0);
    return hits.length === 1 && (branch ? /, can be learned(, picks a branch)?$/ : /, can be learned$/).test(drawn[hits[0]].label) ? hits[0] : -1;
  }
  // goods that stand unused: what the producers of a good make beyond what all its factories take. A line for each good that would fill one more factory
  const typeCaps = data => Object.fromEntries(((data || {}).types || []).map(t => [t.type, [data.buildings.filter(b => b.type === t.type).length, t.max]]));
  function surplusNotes(buildings, caps = {}) {
    const out = [], all = buildings || [], goods = new Set(all.flatMap(b => ((b.recipe || {}).inputs || []).map(i => i.good)));
    for (const g of goods) {
      const takers = all.filter(b => perHour(b, 'inputs', g)), makers = all.filter(b => b.level !== 0 && perHour(b, 'outputs', g));
      if (!makers.length || !takers.length) continue;
      const spare = makers.reduce((n, b) => n + perHour(b, 'outputs', g), 0) - takers.reduce((n, b) => n + perHour(b, 'inputs', g), 0), one = perHour(takers[0], 'inputs', g);
      const type = takers[0].type, cap = caps[type], full = cap && cap[0] >= cap[1];
      if (spare >= one) out.push(Math.round(spare) + ' ' + g + ' an hour more than the factories take: ' + (full ? type.replace('_', ' ') + 's are at their limit (' + cap[0] + '/' + cap[1] + ')' : 'another ' + type.replace('_', ' ') + ' would use it, if one is allowed'));
    }
    return out;
  }

  // ---------------- v0.39.1, pure: a bus on no line earns nothing - which line of its depot gets it (the least frequent one)
  function spareBuses(depots, routes) {
    const lines = (routes || []).filter(r => r.kind === 'passenger' && !r.paused), on = new Set((routes || []).filter(r => r.kind === 'passenger').flatMap(r => r.vehicles));
    return (depots || []).filter(d => d.mode === 'passenger').flatMap(d => (d.vehicles || []).filter(v => !on.has(v.num)).map(v => {
      const line = lines.filter(r => r.depot === d.number).sort((a, b) => (b.every || 0) - (a.every || 0) || a.number - b.number)[0];
      return line ? { bus: v.num, line: line.number } : null;
    })).filter(Boolean);
  }

  // ---------------- v0.40.0, pure: is a building that can still be moved in the right place?
  // partners: the other stops of the routes that call there; without a route, the own buildings it trades goods with
  // the move window runs from when construction finishes (seen live: placedAt + build time + 48 h)
  const PLACE = { auto: false, windowH: 48, minSaveKm: 4, minRatio: 0.25, maxCostEur: 10000, waitMin: 40, };
  const movableUntil = b => b.movableUntil || b.placedAt + PLACE.windowH * 3600000;
  // moved on the script's own only when its wiring is simple enough to be rebuilt by the goods planner
  const simpleWiring = (key, routes) => { const at = (routes || []).filter(r => r.stops.some(s => s.label === key)); return at.length <= 1 && at.every(r => r.stops.length <= 3) ? at : null; };
  const kmBetween = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(a[1] * Math.PI / 180), a[1] - b[1]) * 111;
  function middle(points) {
    let p = [0, 1].map(i => points.reduce((n, q) => n + q[i], 0) / points.length);
    for (let k = 0; k < 40; k++) {
      const w = points.map(q => 1 / Math.max(0.2, kmBetween(p, q))), all = w.reduce((a, b) => a + b, 0);
      p = [0, 1].map(i => points.reduce((n, q, j) => n + q[i] * w[j], 0) / all);
    }
    return p;
  }
  // v0.53.0, pure: which raw producer should feed which unfed factory, nearest pairs first. A producer that already supplies a factory is taken
  function feedPairs(buildings, routes) {
    const all = (buildings || []).filter(b => b.pos && b.recipe), out = b => (b.recipe.outputs || []).map(g => g.good), inp = b => (b.recipe.inputs || []).map(g => g.good);
    const feeds = (p, f) => (routes || []).some(r => r.stops.some(x => x.label === p.key) && r.stops.some(x => x.label === f.key));
    const raws = all.filter(p => !inp(p).length), factories = all.filter(f => inp(f).length);
    const free = raws.filter(p => !factories.some(f => inp(f).some(g => out(p).includes(g)) && feeds(p, f)));
    const open = factories.filter(f => !raws.some(p => out(p).some(g => inp(f).includes(g)) && feeds(p, f)));
    const pairs = {}, used = new Set();
    for (const c of open.flatMap(f => free.filter(p => out(p).some(g => inp(f).includes(g))).map(p => ({ f: f.key, p: p.key, km: kmBetween(f.pos, p.pos) }))).sort((a, b) => a.km - b.km))
      if (!pairs[c.f] && !used.has(c.p)) { pairs[c.f] = c.p; used.add(c.p); }
    return pairs;
  }
  // v0.53.0, pure: producers that sell raw although an empty factory stands next door and processing pays clearly more
  const CONVERT = { maxKm: 2, gain: 1.3 };
  function rawToChain(buildings, routes, prices, skip = []) {
    const by = new Map((buildings || []).map(b => [b.key, b])), price = good => { const k = Object.keys(prices || {}).find(x => x.toLowerCase() === String(good).toLowerCase()); return k ? prices[k] : 0; };
    const out = [];
    for (const [f, p] of Object.entries(feedPairs(buildings, routes))) {
      const fac = by.get(f), src = by.get(p), i = fac.recipe.inputs[0], o = fac.recipe.outputs[0];
      // only where one truck can run the chain (both goods on the heavy rig): else the raw route is all there is
      if (![i.good, o.good].every(g => RIGS.heavy.goods.some(x => x.toLowerCase() === String(g).toLowerCase()))) continue;
      if (skip.includes(f) || skip.includes(p) || kmBetween(fac.pos, src.pos) > CONVERT.maxKm || !price(i.good) || !price(o.good)) continue;
      const value = (price(o.good) * o.units - (fac.recipe.costEur || 0)) / i.units;
      const raw = (routes || []).find(r => r.stops.filter(x => by.has(x.label)).length === 1 && r.stops.some(x => x.label === p));
      if (raw && value > price(i.good) * CONVERT.gain) out.push({ route: raw.number, source: p, factory: f, value: Math.round(value * 100) / 100, raw: price(i.good) });
    }
    return out;
  }
  function placement(b, routes, buildings, now) {
    if (!b.pos || !b.placedAt) return null;
    const movable = now < movableUntil(b);
    let routed = false;
    let pts = (routes || []).filter(r => r.stops.some(s => s.label === b.key)).flatMap(r => { routed = true; return r.stops.filter(s => s.label !== b.key && s.pos).map(s => s.pos); });
    if (!pts.length && b.recipe) {
      // v0.53.0: a factory without a route belongs beside the producer that will feed it, not in the middle of everyone
      const mate = (buildings || []).find(o => o.key === feedPairs(buildings, routes)[b.key]);
      const ins = b.recipe.inputs.map(g => g.good), outs = b.recipe.outputs.map(g => g.good);
      pts = mate ? [mate.pos] : (buildings || []).filter(o => o.key !== b.key && o.pos && o.recipe && (o.recipe.outputs.some(g => ins.includes(g.good)) || o.recipe.inputs.some(g => outs.includes(g.good)))).map(o => o.pos);
    }
    if (!pts.length) return { key: b.key, movable, routed, partners: 0, move: false };
    const mean = p => pts.reduce((n, q) => n + kmBetween(p, q), 0) / pts.length, best = middle(pts), km = mean(b.pos), bestKm = mean(best);
    const worth = p => km - mean(p) >= PLACE.minSaveKm && (km - mean(p)) / km >= PLACE.minRatio;
    return { key: b.key, movable, routed, pts, partners: pts.length, km: Math.round(km), bestKm: Math.round(bestKm), best, mean, worth, move: worth(best) };
  }

  // ---------------- v0.41.0, pure: memory that survives reloads
  // a saved due time counts only while it is still ahead and plausible
  // v0.54.2: a script copy stopped while a pass ran still finishes it; the next-pass time it sets is kept unless a newer copy has set a later one (Dec 20 21:38: the time was dropped, the new copy ran a needless full pass at once)
  const dueToKeep = (stored, mine, now, gone) => !gone ? mine : mine.goods > now && !((stored || {}).goods > now) ? { ...(stored || {}), goods: mine.goods } : null;
  // v0.54.2, pure: why a planner pass that is due or queued is not running (null = it runs, or nothing is waiting). Logged at most every 5 min: the delay was measured (4-5 min) but its cause was not
  const plannerHold = ({ runGoods, queued, due, onContracts, budgetMs }) => !runGoods || !(queued || due) ? null : !onContracts ? 'the game is not on the contracts page' : budgetMs > 0 ? 'the request budget is full for ' + Math.ceil(budgetMs / 1000) + ' s (or a 429 was just seen)' : null;
  const backupHold = (ok, empty, since, now) => !ok && !!empty && now - since < 10 * 60000;   // pure: see HISTORY.holdMs
  const plannerStarved = (since, now, limit = 120000) => !!since && now - since >= limit;
  // v0.54.3: a jobs turn inside a planner pass sent ONE job and then waited 30 s (live Dec 21: 6-12 jobs in a 3-7 min pass); it now goes on while every step sends a job, up to this long
  // v0.54.6: the bus check (about a minute, 100+ requests) ran before a full goods pass that had waited 7 minutes, refilled the request window, and the pass was held again (live Dec 21 12:36-12:38). A starved full pass goes first; the bus check follows in the next step.
  const busFirst = ({ runGoods, goodsDue, starved }) => !(runGoods && goodsDue && starved);
  const burstMore = (startedAt, now, sent, limitMs = 60000) => !!sent && now - startedAt < limitMs;
  const restoreDue = (saved, now) => saved > now && saved - now < 864e5 ? saved : 0;
  const addAction = (list, a, max = 400) => (list || []).concat([a]).slice(-max);

  // ---------------- v0.42.1, pure: a building being moved belongs to the mover; other planners leave only that one alone
  const claimed = (name, moving, now) => !!moving && !moving.done && now - moving.since < PLACE.waitMin * 60000 && String(name).toLowerCase().replace(/ (?=[a-z])/g, '_') === moving.key;

  // ---------------- v0.43.0, pure: measured results. Per model: how many, what one earns in the middle, the weakest
  const MEASURE = { everyMin: 180, weakest: 5 };
  function earningsReport(vehicles) {
    const by = {};
    for (const v of vehicles || []) (by[v.model] = by[v.model] || []).push(v);
    const models = Object.keys(by).map(model => {
      const list = by[model].slice().sort((a, b) => a.profit - b.profit);
      return { model, count: list.length, median: list[Math.floor(list.length / 2)].profit, total: Math.round(list.reduce((n, v) => n + v.profit, 0)), idle: list.filter(v => !v.profit).map(v => v.num) };
    }).sort((a, b) => b.median - a.median);
    return { models, weakest: (vehicles || []).slice().sort((a, b) => a.profit - b.profit).slice(0, MEASURE.weakest).map(v => ({ num: v.num, model: v.model, profit: v.profit, used: v.used })) };
  }

  // ---------------- v0.45.0, pure: what things earn, counted by chain. Report only: nothing is bought, sold or moved on these figures.
  // A building's own figure prices what it passes on and receives at the game's base price; a chain's figure needs no price at all.
  // An asset is judged ('ok') only after it has existed unchanged for the whole period; before that it is 'early'.
  const ECON = { days: 7, staleMin: 360, blockedH: 24, starvedH: 24, weakShare: 0.5 };
  const nameKey = s => String(s || '').toLowerCase().replace(/_/g, ' ');
  function econReport({ routes = [], buildings = [], vehicles = [], world = [], seen = {}, actions = [], at, now }) {
    const day = v => Math.round(v / ECON.days), since = now - ECON.days * 864e5;
    const changed = k => actions.some(a => a.target && nameKey(a.target) === k && a.t > since);
    const sure = k => seen[k] !== undefined && seen[k] <= since && !changed(k) ? 'ok' : 'early';
    const byName = new Map(buildings.map(b => [nameKey(b.name), b]));
    // chains: buildings joined by a route
    const root = new Map([...byName.keys()].map(k => [k, k])), find = k => root.get(k) === k ? k : find(root.get(k));
    const stat = new Map(routes.filter(r => r.number && !r.bus).map(r => [r.number, r]));
    const goods = world.filter(r => r.kind !== 'passenger').map(r => ({ number: r.number, vehicles: r.vehicles || [], own: [...new Set((r.stops || []).map(x => nameKey(x.label)).filter(k => byName.has(k)))] })).filter(r => r.own.length);
    for (const r of goods) for (const k of r.own.slice(1)) root.set(find(k), find(r.own[0]));
    const chains = new Map();
    for (const [k, b] of byName) {
      const c = chains.get(find(k)) || { buildings: [], routes: [], sales: 0, costs: 0, routeCosts: 0, confidence: 'ok' };
      c.buildings.push(b.name); c.sales += b.sales; c.costs += b.costs; if (sure(k) !== 'ok') c.confidence = 'early';
      chains.set(find(k), c);
    }
    for (const r of goods) { const c = chains.get(find(r.own[0])), st = stat.get(r.number); c.routes.push(r.number); c.routeCosts += st ? st.costs : 0; if (sure('route ' + r.number) !== 'ok') c.confidence = 'early'; }
    const chainList = [...chains.values()].map(c => ({ ...c, netPerDay: day(c.sales - c.costs - c.routeCosts) })).sort((a, b) => b.netPerDay - a.netPerDay);
    const list = buildings.map(b => ({ name: b.name, salesPerDay: day(b.sales), costsPerDay: day(b.costs), transferPerDay: day(b.passed - b.received), netPerDay: day(b.sales + b.passed - b.received - b.costs), investments: b.investments, used: b.used, starvedH: b.starvedH, blockedH: b.blockedH, confidence: sure(nameKey(b.name)) }));
    const onGoods = new Set(goods.flatMap(r => r.vehicles));
    const routeList = goods.map(r => {
      const st = stat.get(r.number) || { sales: 0, costs: 0, profit: 0, fill: 0 }, rigs = r.vehicles.length;
      const kind = st.sales > 0 ? 'sale' : r.own.length > 1 ? 'internal' : 'no sales';
      return { number: r.number, kind, rigs, vehicles: r.vehicles, profitPerDay: day(st.profit), perRigPerDay: rigs ? day(st.profit / rigs) : 0, fill: st.fill, confidence: sure('route ' + r.number) };
    });
    // the alternative use of a truck: what the middle one of its model earns on contracts
    const free = vehicles.filter(v => !onGoods.has(v.num)), bench = {};
    for (const model of new Set(free.map(v => v.model))) {
      const l = free.filter(v => v.model === model && (v.revenue || v.costs)).map(v => v.profit).sort((a, b) => a - b);
      if (l.length >= 3) bench[model] = day(l[Math.floor(l.length / 2)]);
    }
    const findings = [], add = (kind, what, why, confidence, weight) => findings.push({ kind, what, why, confidence, weight: Math.round(weight) });
    for (const b of list) {
      if (b.blockedH >= ECON.blockedH) add('output full', b.name, 'stood full ' + Math.round(b.blockedH) + ' h of ' + ECON.days * 24 + ': more haulage or a buyer', b.confidence, b.blockedH * Math.max(1, b.salesPerDay + b.transferPerDay) / 24);
      if (b.starvedH >= ECON.starvedH && b.used < 50) add('no supply', b.name, 'waited for inputs ' + Math.round(b.starvedH) + ' h of ' + ECON.days * 24, b.confidence, b.starvedH * Math.max(1, b.salesPerDay) / 24);
    }
    for (const r of routeList) {
      if (r.kind === 'no sales' && r.profitPerDay < 0) add('route sells nothing', 'route ' + r.number, 'costs EUR ' + -r.profitPerDay + ' a day', r.confidence, -r.profitPerDay);
      if (r.kind !== 'sale') continue;
      for (const model of new Set(vehicles.filter(v => r.vehicles.includes(v.num)).map(v => v.model)))
        if (bench[model] !== undefined && r.perRigPerDay < bench[model] * ECON.weakShare) add('truck earns more elsewhere', 'route ' + r.number, model + ' makes EUR ' + r.perRigPerDay + ' a day here, EUR ' + bench[model] + ' on contracts', r.confidence, bench[model] - r.perRigPerDay);
    }
    const idle = free.filter(v => !v.revenue && !v.costs).map(v => v.num);
    if (idle.length) add('unused vehicles', '#' + idle.join(' #'), 'nothing driven in ' + ECON.days + ' days (new ones included)', 'early', idle.length);
    findings.sort((a, b) => (a.confidence === 'ok' ? 0 : 1) - (b.confidence === 'ok' ? 0 : 1) || b.weight - a.weight);
    return { at, days: ECON.days, stale: now - at > ECON.staleMin * 60000, chains: chainList, buildings: list, routes: routeList, bench, findings, vehicles: vehicles.map(v => ({ num: v.num, model: v.model, profit: v.profit })) };
  }
  // when each asset was first measured; one that disappears is forgotten
  const firstSeen = (seen, keys, now) => Object.fromEntries(keys.map(k => [k, seen && seen[k] !== undefined ? seen[k] : now]));
  // v0.49.0: the ledger as evidence. Its entries are the game's "All time" totals (counted on its server), so two of them give the exact flow in between, browser open or not
  const LEDGER = { minHours: 8, windowHours: 48, judgeHours: 12, blockedShare: 0.05, gain: 1.05, forgetDays: 7 };
  // what a building really did per day between the first entry inside the window (or at/after `from`) and the newest. null = not enough evidence yet
  function ledgerRates(ledger, name, { now, from, minHours = LEDGER.minHours }) {
    const rows = (ledger || []).map(e => ({ t: e.t, v: (e.b || []).find(x => nameKey(x[0]) === nameKey(name)) })).filter(e => e.v && e.t >= (from || now - LEDGER.windowHours * 36e5) && e.t <= now);
    if (rows.length < 2) return null;
    const first = rows[0], last = rows[rows.length - 1], hours = (last.t - first.t) / 36e5;
    if (hours < minHours) return null;
    const d = i => last.v[i] - first.v[i];
    if (d(1) < 0 || d(2) < 0 || d(3) < 0 || d(4) < 0) return null;   // totals that fell: the building was replaced
    return { hours: +hours.toFixed(1), netPerDay: Math.round((d(1) - d(2) - d(3) + d(4)) / hours * 24), starvedShare: +(d(5) / hours).toFixed(2), blockedShare: +(d(6) / hours).toFixed(2) };
  }
  // v0.53.0: a building work only counts from when it was finished
  const WORKS_H = { upgrade: 36, build: 10 };
  // v0.53.0, pure: how much of the promised gain earlier building works delivered (middle value); 1 until one is judged
  function calibration(judged) {
    const r = (judged || []).filter(j => (j.kind === 'upgrade' || j.kind === 'build') && j.predictedPerDay > 0 && j.beforePerDay !== null && j.nowPerDay !== undefined)
      .map(j => Math.max(0.25, Math.min(1.25, (j.nowPerDay - j.beforePerDay) / j.predictedPerDay))).sort((a, b) => a - b);
    return r.length ? r[Math.floor(r.length / 2)] : 1;
  }
  // what an earlier action led to: from the ledger as soon as 12 hours of it lie after the action, else from the 7-day report once the whole period does
  function judgeActions(actions, report, now, ledger) {
    return (actions || []).map(a => {
      const out = { what: a.what, kind: a.kind, predictedPerDay: a.predicted || null, beforePerDay: a.before === undefined ? null : a.before };
      const age = (now - a.t) / 864e5, hit = a.target && report && report.buildings.find(b => nameKey(b.name) === nameKey(a.target));
      const since = a.target && a.before !== undefined ? ledgerRates(ledger, a.target, { now, from: a.t + (WORKS_H[a.kind] || 0) * 3600000, minHours: LEDGER.judgeHours }) : null;
      if (since) return { ...out, verdict: since.netPerDay > a.before + Math.abs(a.before) * (LEDGER.gain - 1) ? 'paid' : 'no gain', nowPerDay: since.netPerDay, hours: since.hours, basis: 'ledger' };
      if (age < ECON.days) return { ...out, verdict: 'too early', daysLeft: Math.ceil(ECON.days - age) };
      if (!hit || report.stale) return { ...out, verdict: 'no measurement' };
      return { ...out, verdict: 'measured', nowPerDay: hit.netPerDay, basis: 'report' };
    });
  }
  // a reason from measured history not to buy the rig a route asks for, or null. The first truck of a route is never held back
  function rigVeto(want, { ledger, actions, now }) {
    if (!(want.have > 0)) return null;
    const recent = ledgerRates(ledger, want.name, { now });
    if (recent && recent.blockedShare < LEDGER.blockedShare) return 'it stood full only ' + Math.round(recent.blockedShare * 100) + ' % of the last ' + recent.hours + ' h, another truck would haul nothing more';
    const past = judgeActions((actions || []).filter(a => a.kind === 'vehicle' && a.target && nameKey(a.target) === nameKey(want.name) && now - a.t < LEDGER.forgetDays * 864e5), null, now, ledger);
    if (past.length && past[past.length - 1].verdict === 'no gain') return 'the last truck bought for it added nothing (measured over ' + past[past.length - 1].hours + ' h)';
    return null;
  }

  // ---------------- v0.46.0, pure: what each vehicle is doing, sampled from the snapshot the page loads anyway (no request).
  // Minutes per activity: 'route:N', 'bus', 'job', 'held' (reserved, parked) or 'idle'. A gap longer than gapMin is not counted.
  const USAGE = { everyMs: 60000, gapMin: 5, okHours: 24, halveHours: 336, spareShare: 0.5 };
  function usageSample(usage, vehicles, routes, now) {
    const u = usage && usage.v ? usage : { last: 0, min: 0, v: {} };
    if (now - u.last < USAGE.everyMs) return usage;
    const dt = u.last ? (now - u.last) / 60000 : 0;
    if (!dt || dt > USAGE.gapMin) return { ...u, last: now };
    const on = {};
    for (const r of routes || []) if (r.kind !== 'passenger' && !r.paused) for (const n of r.vehicles || []) on[n] = 'route:' + r.number;
    const k = u.min + dt > USAGE.halveHours * 60 ? 0.5 : 1, v = {};
    for (const [n, a] of Object.entries(u.v)) v[n] = Object.fromEntries(Object.entries(a).map(([x, m]) => [x, m * k]));
    for (const x of vehicles || []) {
      const act = on[x.num] || (x.class === 'bus' ? 'bus' : x.onJob ? 'job' : x.reserved ? 'held' : 'idle');
      v[x.num] = v[x.num] || {}; v[x.num][act] = +((v[x.num][act] || 0) + dt).toFixed(2);
    }
    return { last: now, min: +((u.min + dt) * k).toFixed(2), v };
  }
  // tonnes (or pallets) an hour a building makes and takes, from the game's own recipe
  // v0.54.0: the game's data carries a recipe's base time; a building's page shows its real one (skills: Mill 1 14 min 24 s, not 20)
  function skilledBuildings(data, rates) {
    if (!data) return data;
    for (const b of data.buildings || []) {
      const r = (rates || {})[b.key], o = b.recipe && b.recipe.outputs && b.recipe.outputs[0];
      if (r && o && r.good === String(o.good).toLowerCase().replace(/ /g, '_') && r.perHour > 0) b.recipe.cycleSec = Math.round(o.units * 3600 / r.perHour);
    }
    return data;
  }
  const perHour = (b, side, good) => !b.recipe || !b.recipe.cycleSec ? 0 : (b.recipe[side] || []).filter(x => !good || x.good === good).reduce((n, x) => n + x.units * 3600 / b.recipe.cycleSec, 0);
  const stockShare = (b, good) => { const x = (b.stock || []).find(y => y.good === good); return x && x.capacity ? x.amount / x.capacity : null; };
  const sizeOf = v => v.trailer && v.trailer.cap ? v.trailer.cap : CAPACITY[v.model] || (v.model === 'grubner_schwerzug' ? 35 : v.model === 'norrig_zugpferd' ? 27 : null);
  // each goods route: which of its trucks can carry the goods, what it can move an hour and how many trucks the flow needs
  function routeFlows(routes, buildings, vehicles) {
    const byKey = new Map((buildings || []).map(b => [nameKey(b.key), b])), byNum = new Map((vehicles || []).map(v => [v.num, v]));
    return (routes || []).filter(r => r.kind !== 'passenger').map(r => {
      const sources = r.stops.filter(x => x.actions.includes('collect') && byKey.has(nameKey(x.label))).map(x => byKey.get(nameKey(x.label)));
      if (!sources.length) return null;
      const takers = r.stops.filter(x => x.actions.includes('supply') && byKey.has(nameKey(x.label))).map(x => byKey.get(nameKey(x.label)));
      const need = routeNeed(r), suitable = r.vehicles.filter(n => !need || canHaul(byNum.get(n), need)), sizes = suitable.map(n => sizeOf(byNum.get(n) || {})), size = sizes.length && sizes.every(x => x > 0) ? sizes.reduce((n, x) => n + x, 0) / sizes.length : null;
      const capPerRig = size && r.lapSec ? size * 3600 / r.lapSec : null;
      const made = sources.length === 1 ? (r.goods || []).reduce((n, g) => n + perHour(sources[0], 'outputs', g), 0) : 0;
      const taken = sources.length === 1 && takers.length === 1 ? (r.goods || []).reduce((n, g) => n + perHour(takers[0], 'inputs', g), 0) : 0;
      const flow = taken ? Math.min(made, taken) : made;
      return { number: r.number, lapSec: r.lapSec || null, sources: sources.map(b => b.key), takers: takers.map(b => b.key), goods: r.goods || [], paused: !!r.paused, vehicles: r.vehicles, suitable, unsuitable: r.vehicles.filter(n => !suitable.includes(n)),
        operational: !r.paused && suitable.length > 0, made, taken, capPerRig: capPerRig && +capPerRig.toFixed(1), needed: flow && capPerRig ? Math.max(1, Math.ceil(flow / capPerRig)) : null };
    }).filter(Boolean);
  }
  // ---------------- v0.58.2, pure: ONE ledger for a good. Every planner that asks "is there any left?" asks here, so a unit is given out once: over all routes, all factories,
  // works under way and steps already planned (they are in the list of buildings it gets). Stock is never supply.
  const boostOf = x => x.construction && x.level !== 0 && x.terms && x.next && x.next.batch ? x.next.batch / x.terms.batch : 1;
  const termRate = (x, side, good) => x.terms && x.terms.sec ? x.terms[side].filter(i => i.good === good).reduce((n, i) => n + i.units, 0) * 3600 / x.terms.sec * boostOf(x) : 0;
  const makesOf = (x, good) => x.terms && x.level !== 0 ? termRate(x, 'outputs', good) : 0;                                 // a building not finished yet supplies nothing
  const takesOf = (x, good) => x.terms ? termRate(x, 'inputs', good) : perHour(x, 'inputs', good);                          // but it will want its inputs
  const sane = n => Number.isFinite(n) && n > 0 ? n : 0;
  const usesGood = (x, side, good) => !x.recipe || !x.recipe[side] ? null : x.recipe[side].some(i => i.good === good);      // null = the game named no recipe
  // what is not known about a rate: a building that works has terms (with its skills), and an upgrade under way names its new batch
  const rateUnknown = (x, side, good) => {
    const uses = usesGood(x, side, good);
    if (uses === false) return false;
    return uses === null || (x.level !== 0 && (!x.terms || (!!x.construction && !(x.next && x.next.batch > 0)))) || !(sane(side === 'inputs' ? takesOf(x, good) : makesOf(x, good)) > 0 || x.level === 0 && side === 'outputs');
  };
  const inOrder = (list, id) => (list || []).slice().sort((a, b) => { const x = id(a), y = id(b); return x < y ? -1 : x > y ? 1 : 0; });
  // one building in two different records (list sorted by key): neither is believed
  const clash = all => { const say = b => JSON.stringify([b.level, b.recipe, b.terms, b.construction]), x = all.find((b, i) => i && all[i - 1].key === b.key && say(all[i - 1]) !== say(b)); return x ? placeName(x.key) + ' was read twice with different figures' : ''; };
  // give each factory its need from the sources its routes reach. One already served may move to another of its sources, but never gets less
  function shareOut(left, takers) {
    const EPS = 1e-9, use = new Map(takers.map(t => [t.key, new Map()])), by = new Map(takers.map(t => [t.key, t])), unmet = {};
    const add = (k, s, n) => use.get(k).set(s, (use.get(k).get(s) || 0) + n);
    for (const t of takers) {
      let need = t.need;
      while (need > EPS) {
        const back = new Map([[t.key, null]]), line = [t.key];
        let end = null;
        for (const k of line) {
          for (const s of by.get(k).from) {
            if (left.get(s) > EPS) { end = { k, s }; break; }
            for (const [u, m] of use) if (!back.has(u) && m.get(s) > EPS) { back.set(u, { k, s }); line.push(u); }
          }
          if (end) break;
        }
        if (!end) break;
        let n = Math.min(need, left.get(end.s));
        for (let u = end.k; back.get(u); u = back.get(u).k) n = Math.min(n, use.get(u).get(back.get(u).s));
        left.set(end.s, left.get(end.s) - n); add(end.k, end.s, n);
        for (let u = end.k; back.get(u); u = back.get(u).k) { const { k, s } = back.get(u); add(u, s, -n); add(k, s, n); }
        need -= n;
      }
      unmet[t.key] = need;
    }
    return { use, unmet };
  }
  // want: units an hour a building really takes, where that is not its full speed. to(key).units = all that building may count on, every other factory served first
  function materials({ buildings, routes, vehicles, flows }, good, want = {}) {
    const all = inOrder(buildings, b => b.key), byKey = new Map(all.map(b => [b.key, b])), known = new Set(all.map(b => nameKey(b.key))), list = inOrder(flows || routeFlows(routes, all, vehicles), f => f.number), raw = new Map((routes || []).map(r => [r.number, r]));
    // a commitment is any route that would bring it, also a paused one or one without a fitting truck; a supply needs a route that runs
    const at = (f, key, what, side) => ((raw.get(f.number) || {}).stops || []).some(x => nameKey(x.label) === nameKey(key) && x.actions.includes(what) && carries(x[side], good));
    const brings = f => f.goods.includes(good) || !f.goods.length, runs = f => f.operational && f.goods.includes(good);
    // strict = what its stops really do: the good is loaded at the source and unloaded here (Dec 22: Route 67 carries sand past Concrete plant 2, but unloads only gravel there)
    const sourcesOf = (key, ok, strict) => [...new Set(list.filter(f => ok(f) && f.takers.includes(key) && (!strict || at(f, key, 'supply', 'gives'))).flatMap(f => f.sources.filter(k => !strict || at(f, k, 'collect', 'takes'))))].filter(k => k !== key && usesGood(byKey.get(k), 'outputs', good) !== false).sort();
    const base = all.map(b => [b.key, b.stall && b.stall.reason === 'missing_inputs' ? 0 : sane(makesOf(b, good))]), supply = () => new Map(base);   // a source that stands for its own inputs makes nothing
    const need = b => { const n = want[b.key] !== undefined ? want[b.key] : takesOf(b, good); return sane(n); };
    const takers = [...byKey.values()].filter(b => usesGood(b, 'inputs', good) !== false).map(b => ({ key: b.key, need: need(b), from: sourcesOf(b.key, brings) })).sort((a, b) => a.from.length - b.from.length || (a.key < b.key ? -1 : 1));
    // anything not known about somebody who shares these sources makes the rest unknown, never free
    const doubt = (key, from) => {
      const near = new Set(from);
      for (let n = -1; n !== near.size;) { n = near.size; for (const t of takers) if (t.key !== key && t.from.some(k => near.has(k))) t.from.forEach(k => near.add(k)); }
      if (clash(all)) return clash(all);
      const odd = takers.find(t => t.key !== key && t.from.some(k => near.has(k)) && rateUnknown(byKey.get(t.key), 'inputs', good));
      if (odd) return 'how much ' + good + ' ' + placeName(odd.key) + ' takes is not known';
      const dark = [...near].find(k => rateUnknown(byKey.get(k), 'outputs', good));
      if (dark) return 'how much ' + good + ' ' + placeName(dark) + ' makes is not known';
      const lost = list.find(f => brings(f) && f.sources.some(k => near.has(k)) && ((raw.get(f.number) || {}).stops || []).some(x => x.actions.includes('supply') && !known.has(nameKey(x.label))));
      return lost ? 'route ' + lost.number + ' supplies ' + good + ' to a place that was not read' : '';
    };
    // from: sources a planned route would add
    const to = (key, from = []) => {
      const reach = [...new Set(sourcesOf(key, runs, true).concat(from))].sort(), left = supply(), { use } = shareOut(left, takers.filter(t => t.key !== key).concat({ key, need: Infinity, from: reach }));
      return { units: [...use.get(key).values()].reduce((n, x) => n + x, 0), unknown: doubt(key, reach) };
    };
    // who gets what today: worked out only when somebody asks for it
    let split = null;
    const today = () => split || (split = divide());
    const divide = () => {
      const left = supply(), { use, unmet } = shareOut(left, takers), users = {}, sold = {};
      for (const [who, m] of use) for (const [k, n] of m) if (n > 1e-9) (users[k] = users[k] || []).push({ who, perHour: n });
      // the rest is sold raw as far as the trucks of a selling route carry it
      for (const f of list) if (runs(f) && ((raw.get(f.number) || {}).stops || []).some(x => x.actions.includes('sell'))) for (const k of f.sources) {
        const n = Math.min(left.get(k), f.capPerRig ? f.capPerRig * f.suitable.length : Infinity);
        if (n > 1e-9) { left.set(k, left.get(k) - n); sold[k] = (sold[k] || 0) + n; }
      }
      return { left: Object.fromEntries([...left].filter(([k]) => makesOf(byKey.get(k), good) > 0)), users, unmet, sold };
    };
    return { to, get left() { return today().left; }, get users() { return today().users; }, get unmet() { return today().unmet; }, get sold() { return today().sold; } };
  }
  // Existing production comes first in the ledger: a rule of protection, not of value. This says where it costs money: factories sharing a source, and what a unit of the good earns in each
  // (sales less 15 % for costs, less the cycle's cost, less what its other inputs would bring raw). Report only: moving a unit needs a route change and is never done here
  function rivals({ buildings, routes, vehicles, prices }, good) {
    const l = materials({ buildings, routes, vehicles }, good), eur = g => Math.max(0, ...Object.keys(prices || {}).filter(x => nameKey(x) === nameKey(g)).map(k => prices[k] || 0)), all = inOrder(buildings, b => b.key), rows = [];
    for (const b of all.filter(x => usesGood(x, 'inputs', good))) {
      const t = b.terms, units = t && t.inputs.filter(i => i.good === good).reduce((n, i) => n + i.units, 0), outs = t ? t.outputs : [], known = units > 0 && Number.isFinite(t.cost) && outs.length > 0 && outs.every(o => eur(o.good) > 0) && t.inputs.every(i => i.good === good || eur(i.good) > 0);
      rows.push({ key: b.key, perHour: takesOf(b, good), unmet: l.unmet[b.key] || 0, worth: known ? (outs.reduce((n, o) => n + o.units * eur(o.good), 0) * UPGRADE.afterCosts - t.cost - t.inputs.filter(i => i.good !== good).reduce((n, i) => n + i.units * eur(i.good) * UPGRADE.afterCosts, 0)) / units : null });
    }
    return { good, raw: eur(good) * UPGRADE.afterCosts || null, users: rows.sort((a, b) => (b.worth === null ? -Infinity : b.worth) - (a.worth === null ? -Infinity : a.worth) || (a.key < b.key ? -1 : 1)) };
  }
  // an upgrade that was bought but is not in the building list yet takes its inputs already (a record of a purchase, still open or newer than the list)
  function withBought(buildings, ops, at) {
    const due = new Map((ops || []).filter(o => o.kind === 'buy' && o.params && o.params.upgrade && o.params.upgrade.depot && (o.state === 'open' || o.state === 'done' && o.at > at)).map(o => [nameKey(o.params.upgrade.depot), o.params.upgrade.level]));
    return (buildings || []).map(b => due.has(nameKey(b.key)) && !b.construction && b.level < due.get(nameKey(b.key)) ? { ...b, construction: { toLevel: due.get(nameKey(b.key)) } } : b);
  }
  // when the figures the ledger works with were read: the oldest of buildings and routes. A route list from before our own last change of a route shows routes that no longer exist
  const dataAt = ({ buildingsAt, routesAt, changedAt = 0 }) => routesAt <= changedAt ? 0 : Math.min(buildingsAt, routesAt);
  // may the route list be read again now? '' = go. Background planning: it takes what the shared request budget leaves (wait = budgetWait 'plan'), and one try is enough for a while
  const routeRefresh = ({ asOf, tried = 0, now, wait = 0 }, o = UPGRADE) => now - asOf <= o.dataMin * 60000 ? 'fresh' : now - tried < o.retryMin * 60000 ? 'tried' : wait > 0 ? 'busy' : '';
  // v0.54.1, pure: can the routes that collect from a building carry what it makes? ONE answer for the stall advice, the planner's top-up, the full-output cause and the upgrade cap.
  // Only routes with a Collect stop at the building count, only for goods they carry, only their suitable trucks, each truck once (at its best lap), so nothing is added twice.
  const TRANSPORT = { slack: 0.95 };
  function transportNeed(b, flows, changed, now) {
    const outs = (b.recipe && b.recipe.outputs) || [];
    const mine = (flows || []).filter(f => f.operational && f.sources.includes(b.key) && outs.some(o => f.goods.includes(o.good)));
    const carried = outs.filter(o => mine.some(f => f.goods.includes(o.good))), made = carried.reduce((n, o) => n + perHour(b, 'outputs', o.good), 0), rigs = new Map();
    for (const f of mine) for (const n of f.suitable) rigs.set(n, Math.max(rigs.get(n) || 0, f.capPerRig || 0));
    const known = mine.length > 0 && mine.every(f => f.capPerRig), haul = [...rigs.values()].reduce((n, x) => n + x, 0), best = Math.max(0, ...mine.map(f => f.capPerRig || 0));
    const short = known && haul < made * TRANSPORT.slack;
    const settling = mine.some(f => (changed || {})[f.number] && now - changed[f.number] < SUPPLY.laps * (f.lapSec || 3600) * 1000);
    return { routes: mine.map(f => f.number), made: Math.round(made), haul: Math.round(haul), rigs: rigs.size, known, short, extra: short && best ? Math.ceil((made * TRANSPORT.slack - haul) / best) : 0, settling };
  }
  // why a building stands (or stood) full: no route, too few trucks, or the next building cannot take more
  function fullOutput(report, buildings, flows) {
    const out = [];
    for (const b of buildings || []) {
      const stat = report && report.buildings.find(x => nameKey(x.name) === nameKey(b.key)), now = !!b.stall && b.stall.reason === 'output_full', past = stat ? stat.blockedH : 0;
      if (!now && past < ECON.blockedH) continue;
      const mine = flows.filter(f => f.sources.includes(b.key) && f.operational), goods = (b.recipe.outputs || []).map(o => o.good), made = perHour(b, 'outputs');
      const full = goods.map(g => stockShare(b, g)).filter(x => x !== null), stock = full.length ? Math.max(...full) : null;
      const haul = transportNeed(b, flows).haul;
      const takers = (buildings || []).filter(t => mine.some(f => f.takers.includes(t.key))), sells = mine.some(f => !f.takers.length);
      const intake = takers.reduce((n, t) => n + goods.reduce((m, g) => m + perHour(t, 'inputs', g), 0), 0);
      const takersFull = takers.length > 0 && takers.every(t => goods.some(g => (stockShare(t, g) || 0) >= 0.9));
      const cause = !mine.length ? 'no working route' : haul < made * TRANSPORT.slack ? 'too few trucks' : !sells && (takersFull || intake < made) ? 'next building cannot take more' : stock !== null && stock < 0.8 && !now ? 'cleared' : 'unclear';
      out.push({ building: b.key, cause, blockedHours: Math.round(past), stalledNow: now, stockShare: stock === null ? null : +stock.toFixed(2), madePerHour: made, haulPerHour: Math.round(haul), intakePerHour: sells ? null : intake });
    }
    return out;
  }
  // what each goods truck is worth where it is, against what it would earn on contracts. A report: nothing is moved.
  //  share: the chain's net split over its working trucks (adds up to the chain, nothing counted twice)
  //  atStake: what would be lost if it left (the sales it makes possible; not additive). 0 for a truck the flow does not need
  function allocate({ report, routes, buildings, vehicles, usage, now }) {
    const flows = routeFlows(routes, buildings, vehicles), u = usage && usage.v ? usage : { min: 0, v: {} }, hours = u.min / 60;
    const byNum = new Map((vehicles || []).map(v => [v.num, v])), rep = k => report.buildings.find(x => nameKey(x.name) === nameKey(k));
    const chainOf = k => report.chains.find(c => c.buildings.some(n => nameKey(n) === nameKey(k)));
    const trucks = new Map();
    for (const f of flows) { const c = chainOf(f.sources[0]); if (c) trucks.set(c, (trucks.get(c) || 0) + f.suitable.length); }
    // contracts have work for another truck of a model only if, on average, none of that model stands idle
    const spare = model => { if (!u.min) return true; const idle = [...byNum.values()].filter(v => v.model === model).reduce((n, v) => n + ((u.v[v.num] || {}).idle || 0), 0); return idle / u.min >= USAGE.spareShare; };
    const rows = [], moves = [];
    for (const f of flows) {
      const chain = chainOf(f.sources[0]), route = report.routes.find(r => r.number === f.number);
      const sure = chain && chain.confidence === 'ok' && hours >= USAGE.okHours ? 'ok' : 'early';
      const surplus = f.needed === null ? 0 : Math.max(0, f.suitable.length - f.needed);
      const taker = f.takers.length === 1 ? rep(f.takers[0]) : null;
      const rivals = taker ? flows.filter(g => g.operational && g.takers.includes(f.takers[0]) && g.goods.join() === f.goods.join()).length || 1 : 1;
      const needed = f.needed || f.suitable.length || 1;
      const stake = !f.takers.length ? (route ? route.profitPerDay / Math.max(1, Math.min(needed, f.suitable.length)) : null) : taker ? Math.max(0, taker.salesPerDay - taker.costsPerDay) / needed / rivals : null;
      f.vehicles.forEach(n => {
        const v = byNum.get(n) || { num: n, model: '?' }, ok = f.suitable.includes(n), extra = ok && f.suitable.indexOf(n) >= f.suitable.length - surplus;
        const share = ok && chain ? Math.round(chain.netPerDay / Math.max(1, trucks.get(chain))) : 0;
        const atStake = !ok || extra ? 0 : stake === null ? null : Math.round(stake);
        const contracts = report.bench[modelName(v.model)], other = contracts === undefined ? null : spare(v.model) ? 0 : contracts;
        const verdict = !ok ? 'cannot carry the goods' : extra ? (other > 0 ? 'not needed here, contracts would pay more' : 'not needed here, but contracts have no work for it either') : atStake === null || other === null ? 'unknown' : other > atStake * 2 ? 'may earn more on contracts' : 'keep';
        rows.push({ num: n, model: v.model, activity: 'route:' + f.number, suitable: ok, hoursPerDay: 24, sharePerDay: share, sharePerHour: Math.round(share / 24), atStakePerDay: atStake, contractsPerDay: other, verdict, confidence: sure });
        if (verdict !== 'keep' && verdict !== 'unknown') moves.push({ num: n, from: 'route ' + f.number, why: verdict, gainPerDay: Math.max(0, (other || 0) - (atStake || 0)), confidence: sure });
      });
    }
    const onRoute = new Set(rows.map(r => r.num));
    for (const v of vehicles || []) {
      if (onRoute.has(v.num) || v.class === 'bus') continue;
      const a = u.v[v.num] || {}, total = Object.values(a).reduce((n, m) => n + m, 0), busy = total ? (a.job || 0) / total : null;
      const m = report.vehicles.find(x => x.num === v.num), day = m ? Math.round(m.profit / ECON.days) : null;
      rows.push({ num: v.num, model: v.model, activity: 'contracts', suitable: true, hoursPerDay: busy === null ? null : +(busy * 24).toFixed(1), sharePerDay: day, sharePerHour: day !== null && busy > 0.05 ? Math.round(day / (busy * 24)) : null,
        atStakePerDay: day, contractsPerDay: day, verdict: 'on contracts', confidence: total / 60 >= USAGE.okHours ? 'ok' : 'early' });
    }
    return { at: now, observedHours: +hours.toFixed(1), vehicles: rows, routes: flows, full: fullOutput(report, buildings, flows), moves: moves.sort((a, b) => b.gainPerDay - a.gainPerDay) };
  }
  const modelName = id => String(id).split('_').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' ').replace(/^Stoltra Kiesel$/, 'Kiesel');

  // ---------------- v0.47.0, pure: a controlled trial of one truck on one supply route. Checked before, measured after, undone if it does not pay.
  const TRIAL = { minHours: 8, minLaps: 8, finalHours: 48, takerFull: 0.8, outputFull: 0.9, prefix: 'Trial' };
  // reasons not to start (empty list = go): the truck must carry the good and be on no route, the taker must have room for more and somewhere to put what it makes
  function trialChecks({ buildings, routes, vehicles, from, to, num }) {
    const why = [], src = (buildings || []).find(b => nameKey(b.key) === nameKey(from)), dst = (buildings || []).find(b => nameKey(b.key) === nameKey(to)), v = (vehicles || []).find(x => x.num === num);
    if (!src || !dst) return ['building not found'];
    const good = ((src.recipe.outputs || [])[0] || {}).good, need = good && rigOf(good.charAt(0).toUpperCase() + good.slice(1));
    if (!v) why.push('truck #' + num + ' not found');
    else {
      if (!need || rigSig(v).kind !== need) why.push('truck #' + num + ' cannot carry ' + good);
      if ((routes || []).some(r => (r.vehicles || []).includes(num))) why.push('truck #' + num + ' is already on a route');
    }
    const flows = routeFlows(routes, buildings, vehicles).filter(f => f.operational && f.takers.includes(dst.key) && f.goods.includes(good));
    const haul = flows.reduce((n, f) => n + (f.capPerRig || 0) * f.suitable.length, 0), intake = perHour(dst, 'inputs', good);
    if (!intake) why.push(to + ' does not take ' + good);
    else if (haul >= intake) why.push(to + ' is already supplied (' + Math.round(haul) + ' of ' + Math.round(intake) + ' an hour)');
    // v0.58.2: only what no other factory gets may be tried here
    const has = intake ? materials({ buildings, routes, vehicles }, good).to(dst.key, [src.key]) : null;
    if (has && has.unknown) why.push(has.unknown);
    else if (has && has.units <= haul + 0.05) why.push(from + ' has no ' + good + ' to spare: ' + to + ' may count on ' + Math.round(has.units) + ' an hour, its routes already carry ' + Math.round(haul));
    if ((stockShare(dst, good) || 0) >= TRIAL.takerFull) why.push(to + ' already holds enough ' + good);
    for (const o of dst.recipe.outputs || []) if ((stockShare(dst, o.good) || 0) >= TRIAL.outputFull) why.push(to + ' cannot get rid of its ' + o.good);
    return why;
  }
  // the figures a later result is held against. Per day, over the days the building has really existed within the period
  function trialBaseline({ report, buildings, stats, from, to, num, now }) {
    const days = key => { const b = (buildings || []).find(x => nameKey(x.key) === nameKey(key)); return b && b.placedAt ? Math.min(ECON.days, Math.max(1, (now - b.placedAt) / 864e5)) : ECON.days; };
    const stat = k => (stats || []).find(x => nameKey(x.name) === nameKey(k)) || {};
    const chain = report.chains.find(c => c.buildings.some(n => nameKey(n) === nameKey(to))), truck = report.vehicles.find(v => v.num === num);
    const src = stat(from), dst = stat(to);
    return { at: now, chainPerDay: chain ? chain.netPerDay : null, truckPerDay: truck ? Math.round(truck.profit / ECON.days) : null,
      sourcePassedPerDay: Math.round((src.passed || 0) / days(from)), sourceBlockedH: src.blockedH, takerReceivedPerDay: Math.round((dst.received || 0) / days(to)), takerStarvedH: dst.starvedH, takerSalesPerDay: Math.round((dst.sales || 0) / days(to)) };
  }
  // v0.48.0: one reading of the game's "All time" totals. The game counts them on its server, so the difference of two readings is everything that happened between them, browser open or not
  function trialReading({ stats, routeStats, routes, from, to, at }) {
    const b = k => (stats || []).find(x => nameKey(x.name) === nameKey(k));
    const src = b(from), dst = b(to); if (!src || !dst) return null;
    const onChain = (routes || []).filter(r => (r.stops || []).some(x => nameKey(x.label) === nameKey(from) || nameKey(x.label) === nameKey(to))).map(r => r.number);
    const costs = {}; for (const r of routeStats || []) if (r.number && !r.bus && onChain.includes(r.number)) costs[r.number] = r.costs;
    return { at, sales: src.sales + dst.sales, costs: src.costs + dst.costs, routeCosts: costs, received: dst.received, passed: src.passed, sourceBlockedH: src.blockedH, takerStarvedH: dst.starvedH };
  }
  // what happened between two readings. Route costs are compared route by route; a route that is new since the first reading counts in full
  function trialEvidence(trial, reading) {
    const z = trial.zero; if (!z || !reading) return null;
    const hours = (reading.at - z.at) / 36e5; if (!(hours > 0)) return null;
    const perDay = v => Math.round(v / hours * 24), routeCost = Object.entries(reading.routeCosts).reduce((n, [k, v]) => n + Math.max(0, v - (z.routeCosts[k] || 0)), 0);
    const b = trial.baseline, chainPerDay = perDay(reading.sales - z.sales - (reading.costs - z.costs) - routeCost), receivedPerDay = perDay(reading.received - z.received);
    const costPerDay = Math.max(0, b.truckPerDay || 0), gainPerDay = chainPerDay - b.chainPerDay;
    return { hours: +hours.toFixed(1), chainPerDay, receivedPerDay, gainPerDay, costPerDay, netPerDay: gainPerDay - costPerDay, moreDelivered: receivedPerDay > b.takerReceivedPerDay * 1.05,
      takerStarvedShare: +((reading.takerStarvedH - z.takerStarvedH) / hours).toFixed(2), sourceBlockedShare: +((reading.sourceBlockedH - z.sourceBlockedH) / hours).toFixed(2) };
  }
  // decided as soon as the evidence is clear, not after a fixed wait: enough laps for sales to even out, then keep or remove once the difference is larger than the noise.
  // An unclear result keeps collecting up to finalHours. A change to either building or the route's trucks spoils the comparison
  function trialVerdict(trial, { reading, routes, actions }) {
    const route = (routes || []).find(r => r.number === trial.route);
    if (!route) return { verdict: 'route gone' };
    if ((route.vehicles || []).join() !== String(trial.num)) return { verdict: 'confounded', why: 'the trucks on the route were changed' };
    const touched = (actions || []).filter(a => a.t > trial.start && a.kind !== 'trial' && a.target && [trial.from, trial.to].some(k => nameKey(k) === nameKey(a.target)));
    if (touched.length) return { verdict: 'confounded', why: touched.map(a => a.what).join('; ') };
    const e = trialEvidence(trial, reading);
    if (!e) return { verdict: 'waiting for figures' };
    const laps = Math.max(0, ...(routes || []).filter(r => (r.stops || []).some(x => [trial.from, trial.to].some(k => nameKey(k) === nameKey(x.label)))).map(r => r.lapSec || 0));
    const minHours = Math.max(TRIAL.minHours, TRIAL.minLaps * laps / 3600);
    if (e.hours < minHours) return { ...e, verdict: 'collecting', hoursLeft: +(minHours - e.hours).toFixed(1) };
    const margin = Math.max(e.costPerDay, Math.round(Math.abs(trial.baseline.chainPerDay) * 0.1)), final = e.hours >= TRIAL.finalHours;
    let verdict = 'collecting';
    if (!e.moreDelivered || e.netPerDay <= -margin) verdict = 'remove';
    else if (e.netPerDay >= margin) verdict = 'keep';
    else if (final) verdict = e.netPerDay > 0 ? 'keep' : 'remove';
    return { ...e, verdict, preliminary: !final };
  }

  // ---------------- v0.48.0, pure: history that survives a sign-out. What is backed up, and how a backup and the browser's copy are put together
  const HISTORY = { url: 'http://127.0.0.1:8765/history', everyMs: 60000, holdMs: 10 * 60000, ledger: 200,
    keys: ['trial', 'actions', 'journal', 'econSeen', 'usage', 'earnings', 'totals', 'ledger', 'moveGaveUp', 'keptPoints', 'keptPlan', 'answerMs', 'rates', 'goneRoutes', 'routeCount', 'models', 'cats', 'capital', 'probes', 'prices', 'laps', 'km', 'nightAssign', 'waits', 'switched', 'seenPrices', 'rigsBought', 'svcSkip', 'repaired', 'reservedOk', 'routeSeen', 'borrowedAt', 'accepted', 'nightAccepts', 'moving', 'away', 'ops', 'buyers', 'trees', 'engineSteps', 'engineHolds', 'engineFails', 'engineFactor', 'engineAgenda', 'buildFacts', 'enginePending', 'engineHeld', 'swapped', 'spacingKm'] };   // v0.54.7: routeSeen = the planner memo; a browser restart lost it and the next full pass ran cold (live Dec 21 12:38: 0 of 12 reused, 7.5 min)
  //   // v0.54.2: the last six were lost with a cleared browser (Dec 21): the 6 h hold on changed routes, the prices own routes are paid, the daily rig cap, skipped services, and the 3 h pause between repairs of a night route (without it every night route was repaired again, each followed by a game reload that filled the request budget: live Dec 21 07:22)
  const unionBy = (a, b, id, max) => [...new Map((a || []).concat(b || []).map(x => [id(x), x])).values()].sort((x, y) => x.t - y.t).slice(-max);
  // newest entries of the last 3 days all stay; older ones are thinned to one a day
  function thinLedger(list, now, max = HISTORY.ledger) {
    const day = new Map(), recent = [];
    for (const x of list || []) if (now - x.t < 3 * 864e5) recent.push(x); else day.set(Math.floor(x.t / 864e5), x);
    return [...day.values()].concat(recent).sort((a, b) => a.t - b.t).slice(-max);
  }
  // local = this browser, saved = the backup. Lists are joined without doubles; of two states the later or fuller one wins; the browser's copy wins a tie
  // v0.54.2: which keys hold a list and which a table; a value of the other kind (a damaged backup, or a damaged browser value) counts as missing
  const HIST_LISTS = ['journal', 'actions', 'ledger', 'moveGaveUp', 'rigsBought', 'reservedOk', 'accepted', 'nightAccepts', 'capital'], HIST_TABLES = ['moving', 'away', 'ops', 'econSeen', 'goneRoutes', 'probes', 'prices', 'switched', 'seenPrices', 'svcSkip', 'repaired', 'nightAssign', 'routeSeen', 'buyers'];
  const histKind = (k, v) => v === undefined || v === null ? v : HIST_LISTS.includes(k) ? (Array.isArray(v) ? v : undefined) : HIST_TABLES.includes(k) ? (typeof v === 'object' && !Array.isArray(v) ? v : undefined) : v;
  function mergeHistory(local, saved, now) {
    const out = {};
    for (const k of HISTORY.keys) {
      let a = histKind(k, local[k]), b = histKind(k, (saved || {})[k]);
      if (k === 'borrowedAt') { a = timeOk(a, now); b = timeOk(b, now); }
      if (a === undefined || a === null) { if (b !== undefined && b !== null) out[k] = b; continue; }
      if (b === undefined || b === null) { out[k] = a; continue; }
      const later = f => (f(b) || 0) > (f(a) || 0) ? b : a;
      try {   // v0.54.2: a damaged entry of the backup must not stop the others (or the sync): the browser's own value stays
      if (k === 'journal') out[k] = unionBy(b, a, x => x.t + ' ' + x.msg, 500);
      else if (k === 'actions') out[k] = unionBy(b, a, x => x.t + ' ' + x.what, 400);
      else if (k === 'ledger') out[k] = thinLedger(unionBy(b, a, x => x.t, 1e4), now);
      else if (k === 'econSeen') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, Math.min(a[n] ?? Infinity, b[n] ?? Infinity)]));
      else if (k === 'goneRoutes') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, Math.max(a[n] || 0, b[n] || 0)]));
      else if (k === 'moveGaveUp') out[k] = [...new Set(b.concat(a))];
      else if (k === 'trial') out[k] = later(x => x.touched);
      else if (k === 'usage') out[k] = later(x => x.min);
      else if (k === 'earnings' || k === 'totals') out[k] = later(x => x.error ? 0 : x.at);
      else if (k === 'routeCount') out[k] = Math.max(+a || 0, +b || 0);
      else if (k === 'probes') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, (b[n] && b[n].at) > ((a[n] && a[n].at) || 0) ? b[n] : a[n]]));
      else if (k === 'prices') out[k] = { ...b, ...a };
      else if (k === 'switched' || k === 'svcSkip' || k === 'repaired') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, Math.max(a[n] || 0, b[n] || 0)]));
      else if (k === 'seenPrices') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, ((b[n] && b[n].t) || 0) > ((a[n] && a[n].t) || 0) ? b[n] : a[n]]));
      else if (k === 'routeSeen') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, ((b[n] && b[n].at) || 0) > ((a[n] && a[n].at) || 0) ? b[n] : a[n]]));
      else if (k === 'reservedOk') out[k] = [...new Set(b.concat(a))].sort((x, y) => x - y);
      else if (k === 'rigsBought' || k === 'accepted' || k === 'nightAccepts') out[k] = [...new Set(b.concat(a).filter(Number.isFinite))].sort((x, y) => x - y);
      else if (k === 'capital') out[k] = unionBy(b.filter(Array.isArray).map(x => ({ t: x[0], x })), a.filter(Array.isArray).map(x => ({ t: x[0], x })), y => y.x.join(' '), 400).map(y => y.x);
      else if (k === 'borrowedAt') out[k] = Math.max(a, b);
      else if (k === 'away') out[k] = Object.fromEntries([...new Set(Object.keys(a).concat(Object.keys(b)))].map(n => [n, Math.max(+a[n] || 0, +b[n] || 0)]));
      else if (k === 'moving') out[k] = later(x => x.at || x.since);
      else if (k === 'ops') out[k] = mergeOps(a, b, now);
      else out[k] = a;
      } catch (e) { out[k] = a; }
    }
    return out;
  }

  // v0.47.3: out of inputs and nothing in store: a truck on a route from here would carry nothing (live Dec 20: Sawmill 4 took a heavy rig)
  const makesNothing = b => !!b && !!b.stall && b.stall.reason === 'missing_inputs' && !(b.recipe.outputs || []).some(o => (b.stock || []).some(x => x.good === o.good && x.amount > 0));

  // ---------------- v0.38.6, pure: give a starved good its own pickup, and measure whether a route keeps up
  const REPAIR = { lapFactor: 1.7, lapMaxMin: 180 };
  // where to put "collect only the good, then supply it": right before the mixed pickup. null = nothing to improve
  function repairPlan(stops, key, good) {
    const supply = stops.findIndex(s => s.label === key && s.actions.includes('supply'));
    const picks = stops.map((s, i) => ({ s, i })).filter(p => p.i < supply && p.s.actions.includes('collect') && carries(p.s.takes, good));
    if (supply < 0 || !picks.length || picks.some(p => (p.s.takes || []).length === 1)) return null;   // already has its own pickup
    const at = picks[0].i, source = picks[0].s.label;
    return source === key || (at > 0 && stops[at - 1].label === source) ? null : { at, source, good };
  }
  const lapOk = (before, after) => after <= before * REPAIR.lapFactor && after <= REPAIR.lapMaxMin;
  // ---------------- v0.38.5, pure: why a building gets no supply, and whether a delivery ever arrived (reads the snapshot only)
  const SUPPLY = { load: 27, laps: 1.5 };   // a semi's load; a route that has not delivered after this many laps has failed
  // first time each building was seen stalled: { key: ms }; a building that runs again drops out
  const stallSince = (prev, buildings, now) => Object.fromEntries((buildings || []).filter(b => b.state === 'stalled' && b.stall).map(b => [b.key, (prev || {})[b.key] || now]));
  const carries = (list, good) => !list || !list.length || list.includes(good);
  // state: 'no_source' | 'no_route' | 'no_pickup' | 'crowded' | 'overdue' | 'waiting'. fix as in observe(): 'routes', null (nothing can yet), false (on its way)
  function supplyCheck(key, good, B, R, since, now, changed) {
    const outStock = (x, g) => (x.stock || []).filter(s => s.good === g && s.side !== 'input').reduce((n, s) => n + s.amount, 0);
    const makers = B.filter(x => x.recipe && x.recipe.outputs.some(o => o.good === good)).map(x => x.key);
    if (!makers.length && !B.some(x => x.key !== key && outStock(x, good) >= 1)) return { state: 'no_source', fix: null, action: 'no building makes it: build one' };
    if (!R) return { state: 'no_route', fix: 'routes', action: 'supply it from ' + makers.join(' or ') + ' (routes not seen)' };
    const feeds = R.filter(r => r.kind === 'freight' && !r.paused && r.stops.some(s => s.label === key && s.actions.includes('supply') && carries(s.gives, good)));
    if (!feeds.length) return { state: 'no_route', fix: 'routes', action: 'add a supply route from ' + makers.join(' or ') };
    const checked = feeds.map(r => {
      const picks = r.stops.filter(s => s.actions.includes('collect') && carries(s.takes, good)).map(s => ({ s, b: B.find(x => x.key === s.label) })).filter(p => p.b);
      if (!picks.length) return { state: 'no_pickup', fix: null, action: 'Route ' + r.number + ' collects no ' + good + ' anywhere' };
      // a mixed pickup fills the truck with whatever else lies there
      const full = picks.map(p => (p.b.stock || []).find(s => s.good !== good && s.side !== 'input' && s.amount >= SUPPLY.load && (p.s.takes || []).includes(s.good)));
      if (full.every(Boolean)) return { state: 'crowded', fix: null, action: 'Route ' + r.number + ': collect ' + good + ' at ' + picks[0].b.key + ' in its own stop first (' + full[0].good + ' fills the truck)' };
      const lapMin = Math.round((r.lapSec || 3600) / 60);
      // v0.54.0: a route changed a moment ago gets its own laps first (Route 137 got a second pickup 19 min after Mill 5 joined it)
      const from = Math.max(since || 0, (changed || {})[r.number] || 0);
      if (since && now - from > SUPPLY.laps * lapMin * 60000) return { state: 'overdue', fix: null, action: 'Route ' + r.number + ' has not delivered in ' + Math.round((now - since) / 60000) + ' min (lap ' + lapMin + '): check its source stock and vehicles' };
      return { state: 'waiting', fix: false, action: 'Route ' + r.number + ' is bringing it (lap ' + lapMin + ' min)' };
    });
    const pick = checked.find(c => c.state === 'waiting') || checked[0];
    if (pick.state !== 'crowded' && pick.state !== 'overdue') return pick;
    for (const r of feeds) { const plan = repairPlan(r.stops, key, good); if (plan) return { ...pick, fix: 'supply', repair: { route: r.number, key, ...plan } }; }
    return pick;
  }

  const observe = (store, now, since, changed) => {
    const ages = worldAges(store, now), use = k => store[k] && store[k].data, todo = [];
    const add = (id, fix, what, action, costEur = 0) => todo.push({ id, fix, what, action, costEur });
    const B = (use('buildings') || {}).buildings || [], R = (use('routes') || {}).routes || null, D = use('depots');
    const gid = g => (g && g.id) || g || null;
    const routesAt = (key, kind) => (R || []).filter(r => r.kind === 'freight' && !r.paused && r.stops.some(s => s.label === key && s.actions.includes(kind))).map(r => r.number);
    const swap = recipeSwitch(use('buildings'), rigOfId);
    for (const s of swap.switches) add('recipe:' + s.key, 'recipe', s.key + ' should make ' + s.to + ': too little ' + s.good, 'switch its recipe');
    for (const b of B.filter(x => x.state === 'stalled' && x.stall)) {
      const good = gid(b.stall.good), on = list => 'Route ' + list.join(', ');
      if (b.stall.reason === 'output_full') {
        const r = routesAt(b.key, 'collect');
        const c = r.length && D ? transportNeed(b, routeFlows(R, B, D.depots.flatMap(d => d.vehicles || [])), changed, now) : null;
        if (c && c.settling) { add('stall:' + b.key, false, b.key + ' stands still: its ' + good + ' stock is full', on(c.routes) + ' was changed a moment ago: judged after its laps'); continue; }
        add('stall:' + b.key, 'routes', b.key + ' stands still: its ' + good + ' stock is full', !R ? 'haul it away (routes not seen)' : !r.length ? 'no route collects it: add one' : !c || !c.known ? on(r) + ' cannot be judged (no lap time or no suitable truck): check it by hand' : c.short ? on(c.routes) + ' carry ' + c.haul + '/h of the ' + c.made + '/h made with ' + c.rigs + ' truck(s): add ' + c.extra + ' like the ones on it' : on(c.routes) + ' can carry it (' + c.haul + '/h for ' + c.made + '/h): check the buyers');
      } else if (b.stall.reason === 'missing_inputs') {
        const short = swap.switches.some(s => s.good === good), why = swap.blocked[good];
        // old buildings data proves nothing about a delivery: no time limit is applied to it
        const at = ages.buildings && !ages.buildings.stale ? (since || {})[b.key] : 0, d = supplyCheck(b.key, good, B, R, at, now, changed);
        add('stall:' + b.key, short ? false : why ? null : d.fix, b.key + ' stands still: no ' + good + (ages.buildings && ages.buildings.stale ? ' (unverified, old data)' : ''), short ? 'fixed by the recipe switch above' : why ? why : d.action);
        if (d.repair && !short && !why) todo[todo.length - 1].repair = d.repair;
      }
    }
    for (const r of R || []) {
      if (r.kind !== 'passenger' || r.mode !== 'interval' || r.paused) continue;
      const want = busInterval(r.lapSec / 60, r.vehicles.length);
      if (want && r.every && r.every !== want) add('line:' + r.number, 'bus', 'bus line ' + r.number + ': every ' + r.every + ' min with ' + r.vehicles.length + ' buses on a ' + Math.round(r.lapSec / 60) + ' min lap', 'set it to every ' + want + ' min');
    }
    if (D && R) {
      const wrong = wrongRigs(D, { routes: R });
      for (const s of planSwaps(D, { routes: R }, wrong)) {
        const w = wrong.find(x => x.route === s.route && x.vehicle === s.out), rig = w && RIGS[w.need];
        add('rig:' + s.route + ':' + s.out, null, 'Route ' + s.route + ': vehicle #' + s.out + ' cannot haul its goods', s.in ? 'swap in #' + s.in + ' (' + s.why + ')' : s.why, s.in ? 0 : rig ? rig.tractorPrice + rig.trailerPrice : null);
      }
    }
    // a reserved truck gets no jobs: on no route and parked, it earns nothing
    for (const d of (D && R ? D.depots : [])) for (const v of d.vehicles || []) if (d.mode === 'freight' && v.reserved && !v.onJob && !R.some(r => (r.vehicles || []).includes(v.num))) add('idle_reserved:' + v.num, null, 'vehicle #' + v.num + ' is reserved but on no route', 'release it for jobs or put it on a route');
    const k = use('skills');
    if (k && k.hq + k.depots + k.production > 0) add('skills', 'advisor', 'unused skill points: ' + k.production + ' production, ' + k.depots + ' depot, ' + k.hq + ' HQ', 'spend them');
    const due = B.map(b => [b.key, b.construction]).concat(((D || {}).depots || []).map(d => [(d.mode === 'freight' ? 'depot ' : 'bus depot ') + d.number, d.construction]))
      .filter(([, c]) => c && c.dueAt).sort((a, b) => a[1].dueAt - b[1].dueAt);
    for (const [key, c] of due) add('ready:' + key, false, key + ' is ready in ' + Math.max(0, Math.round((c.dueAt - now) / 60000)) + ' min', /depot/.test(key) ? 'plan what to buy for its new slots' : 'have its route, vehicle and recipe prepared');
    const c = use('company');
    if (c && c.cash > ROUTING.cashReserve) add('money', false, 'EUR ' + Math.round(c.cash - ROUTING.cashReserve) + ' above the EUR ' + ROUTING.cashReserve + ' floor', 'put it into the best purchase', null);
    const missing = Object.keys(ages).filter(n => !ages[n] || ages[n].stale).map(n => n + (ages[n] ? ' (' + Math.round(ages[n].ageSec / 60) + ' min old)' : ' (not seen)'));
    return { todo, missing };
  };
  // ---------------- Director (v0.37.0, pure and unit-tested): closes the loop. Each finding of observe() names its fixer
  // (fix: 'routes' | 'bus' | 'advisor'; null = no fixer can do it yet; false = information). The Director starts the fixer
  // at once instead of waiting for its timer, looks again later, and after DIRECT.tries says what it cannot fix.
  const DIRECT = { retryMs: 45 * 60000, tries: 2 };
  function direct(todo, memory, now) {
    const next = {}, wake = new Set(), stuck = [], solved = [], routed = [];
    for (const t of todo) {
      if (t.fix === false) { next[t.id] = (memory || {})[t.id] || { tries: 0, at: now }; continue; }
      const m = Object.assign({ tries: 0, at: -Infinity, told: false }, (memory || {})[t.id]);
      if (t.fix && m.tries < DIRECT.tries && now - m.at >= DIRECT.retryMs) { wake.add(t.fix); if (t.fix === 'routes') routed.push(t.id); m.tries++; m.at = now; }
      else if (!m.told && (!t.fix || (m.tries >= DIRECT.tries && now - m.at >= DIRECT.retryMs))) { stuck.push(t); m.told = true; }
      next[t.id] = m;
    }
    for (const id of Object.keys(memory || {})) if (!next[id]) {
      // a construction that is no longer listed is finished: the new building needs its route now
      if (id.startsWith('ready:')) { wake.add('routes'); routed.push(id); } else solved.push(id);
    }
    // the buildings behind a routes wake; one item without a building = null = a full pass
    const names = routed.map(id => (id.match(/^(?:stall|ready):(.+ \d+)$/) || [])[1]);
    return { wake: [...wake], stuck, solved, memory: next, focus: wake.has('routes') && names.every(Boolean) ? [...new Set(names)] : null };
  }
  // offers -> how many are left for which reason, by cargo
  function whyIdle(offers, minSpare) {
    const by = {}, late = [], why = o => !o.read ? o.why || 'not looked at' : o.nobody ? 'no free truck of this type or size' : o.profit !== null && o.profit <= 0 ? 'loses money' : o.spare !== null && o.spare < minSpare ? 'too late' : o.route ? 'would miss a night route' : 'can be taken';
    for (const o of offers) { const w = why(o), x = by[o.cargo] = by[o.cargo] || {}; x[w] = (x[w] || 0) + 1; if (w === 'too late') late.push(minSpare - o.spare); }
    const sum = {}; for (const x of Object.values(by)) for (const [k, n] of Object.entries(x)) sum[k] = (sum[k] || 0) + n; late.sort((a, b) => a - b); const mid = late.length ? Math.round(late[Math.floor(late.length / 2)]) : null;
    return { offers: offers.length, by, sum, lateMin: mid, text: Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, n]) => n + ' ' + k + (k === 'too late' ? ' (middle one by ' + mid + ' min)' : '')).join(', ') };
  }
  const PLAN = { placeGrade, routeInto, countsForLimit, linesLeft, whyIdle, serviceLimit, PERMITS, permitsOf, permitted, permitLine, parksClass, capitalUnknown, chainOf, skillWork, SKILL_PAGE, skillPageWait, sharedReads, profitOf, sellKey, EFFECTS, skillPaths, withSkills, skillLook, skillNotes, skillOnPage, treesToRead, typeCaps, learnCargo, rigOfId, planPrints, rigUse, borrowCovered, materials, rivals, withBought, dataAt, routeRefresh, makesOf, takesOf, boostOf, upgradeLook, upgradeQueue, GROWTH, nightExpiry, idleCount, classify, nightCheck, reconSummary, opProblem, Hold, SAFE, safeWrite, safeRead, mergeOps, opsBook, guarded, guardedBuy, guardedMove, findTrialRoute, claimed, backupHold, plannerStarved, burstMore, busFirst, memoUsable, memoWhy, memoLine, plannerHold, memoInputs, memoBuildings, dueToKeep, sizeOf, memoDeps, memoValid, MEMO, idleHaulers, transportNeed, routeFlows, fillPrices, skilledBuildings, ANSWER, offerReply, answerTimeout, retryMs, queueAdd, queueAfter, planPrints, keptAfter, WAITS, dueWaits, chainWaits, focusKeys, feedPairs, rawToChain, calibration, pairFirstBy: pairFirst, FINANCE, allowedBorrow, nightLosses, fleetUse, NIGHT, upgradeGains, surplusNotes, priceBook, LEDGER, ledgerRates, rigVeto, makesNothing, trialReading, trialEvidence, HISTORY, mergeHistory, thinLedger, TRIAL, trialChecks, trialBaseline, trialVerdict, USAGE, usageSample, routeFlows, fullOutput, allocate, canHaul, ECON, econReport, firstSeen, judgeActions, BUDGET, budgetWait, missingRoutes, MEASURE, earningsReport, claimed, routeListComplete, restoreDue, addAction, PLACE, movableUntil, simpleWiring, placement, spareBuses, CAPITAL, capitalPlan, REPAIR, repairPlan, lapOk, SUPPLY, supplyCheck, stallSince, FLEET_MS, fleetKey, reuseFleet, extraRoutes, PACE, paceWait, rankBuys, REUSE, buildingKey, pageSig, buildingSig, reusePage, skillTargets, recipeSwitch, recipeButton, direct, DIRECT, observe, rankDepots, goodsDepots, planSwaps, rigSig, routeNeed, wrongRigs, rigLines, RIG_IDS, GATE, WORLD, worldNote, worldAges, worldView, bestPlan, nightTruck, KIND, CAPACITY, nextSkill, listAmount, SKILL_ORDER, followReady, followRoom, followOrder, BEAT, awayMinutes, JOURNAL, addEvent, journalSummary, journalLines, ROUTE, missesRoute, freeFit, awaySec, outTonight, FOLLOW, followPlan, followProfit, followWorth, finishOf, trackOffers, takeOffer, offerStats, offerLines, OFFERS, BULK, bulkValue, GOODS, ROUTING, chains, mixPrice, valueOf, vehiclesFor, allot, shortlist, worthSwitching, manageable, RIGS, rigOf, shapeOfStops, shapeFor, chainable, pairFirst, numberOf, unitValue, lapGuess, rigGain, mayBuy, pickDepot, goodsDepots, allowedBuy, trailerOption, arrivalRate, PRICE, ADVISE, recommend, idleShare, WATCH, advise, worth, warnings, planLines, busPicks, busTaken, busInterval, bestPath, idleByUnit, idleNums, BUS, tune, serviceMinutes, upkeepPerDay, NIGHT, forbidden, hhmm, berlinMinutes, serves, ours, routeName, loadsFor, lapEstimate, served, byHand, covers, plan, usage, simulate, freeSlots, planNight, judge, mayAccept, blockOneOff, groups, atRisk };

  // ================================================================== THE ENGINE: the model of the whole company (docs/engine-design.md, docs/company-model.md)
  // Pure: works on data only, runs in a worker of the page and in Node. Nothing in here clicks, sends or stores.
  // figures the game's lists do not carry. A new building costs about this much and takes this long, whatever its kind (seen: 17,500 to 27,500 and 8 to 12 h); what a build page showed (buildFacts) replaces it
  // buyersTake: what a buyer takes an hour (13 readings, the same at every site of a good); the reading of the buyer itself replaces it
  const FACTS = { buyersTake: { concrete: 36, flour: 30, timber: 60, cement: 24 }, anyBuild: { costEur: 27500, hours: 12 }, spacingKm: 5.05, vehicles: [{"model":"stoltra_kiesel","name":"Kiesel","kind":"tipper","class":"rigid","size":10,"price":12000,"perKm":0.65,"upkeepEur":40,"trailer":null},{"model":"norrig_zugpferd","name":"Zugpferd with tipper trailer","kind":"tipper","class":"semi","size":27,"price":15000,"perKm":0.85,"upkeepEur":57,"trailer":{"model":"norrig_kippauflieger","body":"tipper","cap":27},"tractorPrice":9000,"trailerPrice":6000},{"model":"stoltra_cityliner","name":"Cityliner","kind":"box","class":"box_truck","size":15,"price":7500,"perKm":0.45,"upkeepEur":25,"trailer":null},{"model":"grubner_schwerzug","name":"Schwerzug with low-loader","kind":"heavy","class":"semi","size":35,"price":21000,"perKm":1,"upkeepEur":80,"trailer":{"model":"grubner_tieflader","body":"low_loader","cap":35},"tractorPrice":12000,"trailerPrice":9000}] };
  function engineModel(PLAN) {
const freightKind = m => m.replace(/^\w+?_/, ''), kindName = v => v ? freightKind(v.model) + (v.trailer ? '+' + v.trailer.body : '') : '';
const OPT = { again: 1000, rounds: 60, tol: 1e-4, depth: 4, beam: 3, detour: 1.3, maxPerType: 1, minGain: 50, kindEdge: 1.25, moveEur: 3000, moveKm: 2, moveLeadH: 1, moveHours: 48, anew: 2000, hoursStale: 24, busyShare: 0.95 };
const ok = Number.isFinite, sum = (l, f) => l.reduce((n, x) => n + f(x), 0), by = f => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0), uniq = l => [...new Set(l)].sort();
const km = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(a[1] * Math.PI / 180), a[1] - b[1]) * 111, isLoop = r => r.kind !== 'passenger' && r.mode === 'loop' && !r.paused && r.goods.length > 0;
const label = k => k[0].toUpperCase() + k.slice(1).replace(/_/g, ' ');

// ---------------------------------------------------------------- A. the model of the company
// the figures a building works with; another recipe or level is worked out from the type's base figures and the skills the building has
function termsOf(b, recipe, batch) {
  const m = (b.terms && b.terms.mods) || {}, f = (k, s) => 1 + s * (m[k] || 0) / 1e4;
  return { batch, sec: recipe.cycleSec * f('cycle_time', -1), inputs: recipe.inputs.map(x => ({ good: x.good, units: x.units * batch * f('input_saving', -1) })), outputs: recipe.outputs.map(x => ({ good: x.good, units: x.units * batch * f('yield', 1) })),
    cost: ok(recipe.costEur) ? recipe.costEur * batch * f('operating_cost', -1) : null, mods: m };
}
const atLevel = (b, n) => { const k = n.batch / b.terms.batch; return { ...b, level: n.level, upkeepEur: ok(n.upkeepEur) ? n.upkeepEur : b.upkeepEur, next: null, construction: null, terms: { ...b.terms, batch: n.batch, inputs: b.terms.inputs.map(x => ({ ...x, units: x.units * k })), outputs: b.terms.outputs.map(x => ({ ...x, units: x.units * k })), cost: b.terms.cost === null ? null : b.terms.cost * k } }; };
const perHour = (b, side) => Object.fromEntries(((b.terms || {})[side] || []).map(x => [x.good, x.units * 3600 / b.terms.sec]));
const stopKey = s => s.at || PLAN.sellKey(s);

// the start: works under way are finished (they are paid for), buildings get plain links to their stops
// "collect" is saved by the game as everything the building could ever make (a farm: grain and milk). A route carries only what a stop of it takes; a sale takes all
function carried(stops) { const takes = new Set(stops.flatMap(s => s.unload)); if (stops.some(s => s.sell)) return stops; return stops.map(s => s.load.every(g => takes.has(g)) ? s : { ...s, load: s.load.filter(g => takes.has(g)) }); }
function baseline(src) {
  const w = src.world, trucks = new Map(), at = s => { const b = w.buildings.find(x => x.key === s.label); return b ? b.key : null; };
  for (const v of w.vehicles || w.depots.flatMap(d => d.vehicles.map(v => ({ ...v, depot: d.number })))) trucks.set(v.num, v);
  const notes = [];
  const fresh = b => { const t = w.types.find(x => x.type === b.type), r = (b.recipe && t && t.recipes.find(x => x.id === b.recipe.id)) || (t && t.recipes.find(x => !x.unlockedBy)); if (!r) return b; notes.push(label(b.key) + ' counted as finished at level 1'); return { ...b, level: 1, construction: null, next: null, movableUntil: b.movableUntil || (b.construction.dueAt ? b.construction.dueAt + OPT.moveHours * 36e5 : null), young: true, recipe: b.recipe || r, terms: b.terms || termsOf({}, r, 1) }; };
  const buildings = w.buildings.map(b => b.construction && !(b.level > 0) && b.pos ? fresh(b) : b).filter(b => b.terms && b.pos).map(b => { if (!b.construction) return b; if (b.next && ok(b.next.batch)) { notes.push(label(b.key) + ' counted as finished at level ' + b.next.level); return atLevel(b, b.next); } notes.push(label(b.key) + ': works under way with unknown result, counted as it is today'); return { ...b, next: null }; }).sort(by(b => b.key));
  const routes = w.routes.filter(isLoop).map(r => ({ id: r.number, depot: r.depot, goods: r.goods.slice().sort(), vehicles: r.vehicles.slice().sort((a, b) => a - b), lapSec: r.lapSec, stops: r.stops.map(s => ({ at: at(s), pos: s.pos, label: s.label, site: s.site, siteType: s.siteType, load: s.actions.includes('collect') ? s.takes.slice().sort() : [], unload: s.actions.includes('supply') ? s.gives.slice().sort() : [], sell: s.actions.includes('sell') })) })).map(r => { const stops = carried(r.stops), kept = new Set(stops.flatMap(s => s.load)), goods = r.goods.filter(g => kept.has(g) || !r.stops.some(s => s.load.includes(g))); return { ...r, stops, goods: goods.length ? goods : r.goods }; }).sort(by(r => r.id));
  return { buildings, routes, trucks, notes, routes0: new Map(routes.map(r => [r.id, r])), idle0: uniq(routes.flatMap(r => r.vehicles)).map(Number), spent: 0, delayH: 0, steps: [], points: {}, extraDay: 0 };
}

// ---------------------------------------------------------------- steady flow of a whole set of routes and buildings
// what each of several takers gets of a limited amount: equal shares, what one cannot use goes to the others. No order in it
function share(total, asks) {
  if (!ok(total)) return asks.slice();
  const out = asks.map(() => 0); let left = total, open = asks.map((a, i) => i).filter(i => asks[i] > 1e-9);
  while (open.length && left > 1e-9) { const each = left / open.length, small = open.filter(i => asks[i] - out[i] <= each); if (!small.length) { for (const i of open) out[i] += each; break; } for (const i of small) { left -= asks[i] - out[i]; out[i] = asks[i]; } open = open.filter(i => !small.includes(i)); }
  return out;
}
// a full load is taken on and put off once per loading stop that is really used
const shape = l => JSON.stringify(l.map(s => [stopKey(s), s.load, s.unload, s.sell])), same = (a, b) => shape(a) === shape(b);
const modelLap = (stops, size, ctx, dead) => { const on = stops.filter((s, i) => !(dead && dead[i])); return ctx.laps.handling * (300 * on.length + 40 * size * Math.max(1, on.filter(s => s.load.length).length)) + ctx.laps.secPerKm * roundKm({ stops }); };
const sizeOn = (r, ctx) => Math.max(...r.vehicles.map(n => ctx.sizeOf(n) || 0), 1);
const lapOf = (r, ctx) => r.lapSec || (ctx.laps ? modelLap(r.stops, sizeOn(r, ctx), ctx) : null);
// a changed route: its real lap, changed in the proportion the model says
const lapAfter = (r, stops, dead, ctx) => !ctx.laps ? null : r.lapSec ? r.lapSec * modelLap(stops, sizeOn(r, ctx), ctx) / modelLap(r.stops, sizeOn(r, ctx), ctx, dead) : null;
const roundKm = r => OPT.detour * r.stops.reduce((d, s, i) => d + km(s.pos, r.stops[(i + 1) % r.stops.length].pos), 0);

// one lap after another until the load repeats itself. avail/need/room: what this route may take, bring and sell an hour, per stop and good
function drive(r, cap, lim) {
  let load = {}, res = null, last = null;
  const plan = r.stops.map(s => { const k = stopKey(s) + '|'; return { unload: s.unload.map(g => [g, k + g]), load: s.load.map(g => [g, k + g]), sell: s.sell ? uniq(r.goods.concat(r.stops.flatMap(q => q.load))).map(g => [g, k + g]) : [] }; });
  const total = () => sum(Object.values(load), x => x);
  for (let n = 0; n < 40; n++) {
    res = r.stops.map(() => ({ load: {}, unload: {}, sold: {} }));
    const left = { load: { ...lim.load }, unload: { ...lim.unload }, sell: { ...lim.sell } }, L = plan;
    r.stops.forEach((s, i) => {
      for (const [g, k] of L[i].unload) { const q = Math.min(load[g] || 0, k in left.unload ? left.unload[k] : 0); if (q > 0) { load[g] -= q; left.unload[k] -= q; res[i].unload[g] = q; } }
      for (const [g, k] of L[i].sell) { const q = Math.min(load[g] || 0, k in left.sell ? left.sell[k] : Infinity); if (q > 0) { load[g] -= q; if (k in left.sell) left.sell[k] -= q; res[i].sold[g] = q; } }
      const room = Math.max(0, cap - total()), want = L[i].load.map(([, k]) => Math.max(0, left.load[k] || 0)), all = sum(want, x => x);
      L[i].load.forEach(([g, k], j) => { const q = all > room ? want[j] * room / all : want[j]; if (q > 0) { load[g] = (load[g] || 0) + q; left.load[k] -= q; res[i].load[g] = q; } });
    });
    if (last && Object.keys(load).every(g => Math.abs(load[g] - (last[g] || 0)) < 1e-5)) break; last = { ...load };
  }
  return res;
}

// Chains that share no building, buyer or route cannot influence each other: each is worked out alone, and only once
function simulate(cfg, ctx) {
  const up = new Map(), root = k => { while (up.get(k) !== k) k = up.get(k); return k; }, join = (a, b) => { const x = root(a), y = root(b); if (x !== y) up.set(x > y ? x : y, x > y ? y : x); };
  for (const b of cfg.buildings) up.set(b.key, b.key);
  for (const r of cfg.routes) { const l = r.stops.map(stopKey); for (const k of l) if (!up.has(k)) up.set(k, k); for (const k of l) join(l[0], k); }
  const parts = new Map(), part = k => { const x = root(k); if (!parts.has(x)) parts.set(x, { buildings: [], routes: [] }); return parts.get(x); };
  for (const b of cfg.buildings) part(b.key).buildings.push(b); for (const r of cfg.routes) part(stopKey(r.stops[0])).routes.push(r);
  const memo = ctx.memo || (ctx.memo = new Map()), out = { money: { sales: 0, production: 0, driving: 0, upkeep: cfg.extraDay }, runs: {}, routes: {}, sales: [], missing: [], rounds: 0, settled: true };
  for (const p of [...parts.keys()].sort().map(k => parts.get(k))) {
    const id = JSON.stringify([p.buildings.map(b => [b.key, b.terms, b.upkeepEur]), p.routes.map(r => [r.id, r.vehicles, r.lapSec, r.goods, r.stops])]); let x = memo.get(id);
    if (!x) memo.set(id, x = simulatePart({ ...p, extraDay: 0 }, ctx));
    for (const k of Object.keys(out.money)) out.money[k] += x.money[k]; Object.assign(out.runs, x.runs); Object.assign(out.routes, x.routes); out.sales.push(...x.sales); out.missing.push(...x.missing); out.rounds = Math.max(out.rounds, x.rounds); out.settled = out.settled && x.settled;
  }
  out.money.net = out.money.sales - out.money.production - out.money.driving - out.money.upkeep; out.missing = uniq(out.missing); return out;
}
function simulatePart(cfg, ctx) {
  const B = new Map(cfg.buildings.map(b => [b.key, { b, made: perHour(b, 'outputs'), takes: perHour(b, 'inputs'), run: 1, out: 1, pot: {} }])), missing = new Set();
  const R = cfg.routes.filter(r => r.vehicles.length).map(r => {
    const fits = r.vehicles.filter(n => ctx.sizeOf(n) > 0 && r.goods.every(g => ctx.hauls(n, g))), lap = lapOf(r, ctx), size = sum(fits, n => ctx.sizeOf(n));
    if (!lap) missing.add('lap time of route ' + r.id);
    return { r, cap: lap ? size * 3600 / lap : 0, laps: lap ? fits.length * 3600 / lap : 0, lap, fits, bad: r.vehicles.filter(n => !fits.includes(n)) };
  });
  const keys = side => { const m = new Map(); R.forEach((x, i) => x.r.stops.forEach(s => (side === 'sell' ? (s.sell ? x.r.goods : []) : s[side]).forEach(g => { const k = stopKey(s) + '|' + g; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(i); }))); return new Map([...m].map(([k, v]) => [k, [...v]])); };
  const K = { load: keys('load'), unload: keys('unload'), sell: keys('sell') };
  const got = (x, res, side, k) => { const [at, g] = k.split('|'); return res.reduce((n, y, i) => n + (stopKey(x.r.stops[i]) === at ? y[side][g] || 0 : 0), 0); };
  const buyerCap = k => { const [at, g] = k.split('|'), q = ctx.buyers[at] && ctx.buyers[at].goods[g]; return q && ok(q.perHour) ? q.perHour : ctx.usual[g] || Infinity; }, unread = k => { const [at, g] = k.split('|'), q = ctx.buyers[at] && ctx.buyers[at].goods[g]; return !(q && ok(q.perHour)); };
  let lims = R.map(() => ({ load: {}, unload: {}, sell: {} })), res = null, runs = null;
  const full = (side, k) => { const [at, g] = k.split('|'); if (side === 'sell') return buyerCap(k); const x = B.get(at); if (!x) return 0; return side === 'load' ? (x.made[g] || 0) * x.run : (x.takes[g] || 0) * Math.min(x.out, ...Object.keys(x.takes).filter(h => h !== g).map(h => x.pot[h] === undefined ? 1 : x.pot[h])); };
  // the most a route could load or bring at one place if this one good were not limited there; a store that is full of the other input takes nothing more
  const most = (i, side, at, g) => { const x = B.get(at), l = lims[i], k = at + '|' + g, open = side === 'load' ? { ...l, load: { ...l.load, [k]: 1e9 }, unload: { ...l.unload, ...Object.fromEntries(Object.entries(x.takes).filter(([h]) => (at + '|' + h) in l.unload).map(([h, q]) => [at + '|' + h, q])) } } : { ...l, unload: { ...l.unload, [k]: x.takes[g] } }; return got(R[i], drive(R[i].r, R[i].cap, open), side, k); };
  for (const [side, m] of Object.entries(K)) for (const [k, list] of m) { const t = full(side, k), each = ok(t) ? t / list.length : t; for (const i of list) lims[i][side][k] = each; }
  let round = 0, flat = 0;
  for (; round < OPT.rounds; round++) {
    // what each route could use of every limited thing if only that one were not limited, then equal shares of it
    const next = R.map(() => ({ load: {}, unload: {}, sell: {} }));
    for (const [side, m] of Object.entries(K)) for (const [k, list] of m) {
      const t = full(side, k); if (list.length === 1) { next[list[0]][side][k] = t; continue; }
      const asks = list.map(i => got(R[i], drive(R[i].r, R[i].cap, { ...lims[i], [side]: { ...lims[i][side], [k]: ok(t) ? t : 1e9 } }), side === 'sell' ? 'sold' : side, k));
      const gets = share(t, asks), spare = ok(t) ? Math.max(0, t - sum(gets, x => x)) / list.length : Infinity;
      list.forEach((i, j) => { next[i][side][k] = gets[j] + spare; });
    }
    const mix = round < 3 ? 1 : 0.6;
    lims = lims.map((l, i) => Object.fromEntries(Object.entries(next[i]).map(([side, m]) => [side, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, ok(v) && ok(l[side][k]) ? l[side][k] + mix * (v - l[side][k]) : v]))])));
    res = R.map((x, i) => drive(x.r, x.cap, lims[i]));
    let moved = 0;
    for (const [key, x] of B) {
      const flow = (side, g) => sum(R, y => got(y, res[R.indexOf(y)], side, key + '|' + g));
      // output nobody fetches fills the store: the building then stands. What a route could fetch at most decides, not what it finds today
      const room = Object.keys(x.made).map(g => { const l = K.load.get(key + '|' + g); if (!l) return 0; return sum(l, i => most(i, 'load', key, g)) / x.made[g]; });
      for (const g of Object.keys(x.takes)) { const p = Math.min(1, sum(K.unload.get(key + '|' + g) || [], i => most(i, 'unload', key, g)) / x.takes[g]), was = x.pot[g] === undefined ? 1 : x.pot[g]; moved = Math.max(moved, Math.abs(p - was)); x.pot[g] = was + mix * (p - was); }
      const out = Math.min(1, ...room), inp = Math.min(1, ...Object.keys(x.takes).map(g => flow('unload', g) / x.takes[g])), run = Math.max(0, Math.min(out, inp));
      moved = Math.max(moved, Math.abs(run - x.run), Math.abs(out - x.out)); x.run += mix * (run - x.run); x.out += mix * (out - x.out); x.inp = inp;
    }
    flat = moved < OPT.tol ? flat + 1 : 0; if (flat > 1 && round > 5) break;
  }
  runs = Object.fromEntries([...B].map(([k, x]) => [k, { run: x.run, input: x.inp, output: x.out }]));
  const sales = []; R.forEach((x, i) => x.r.stops.forEach((s, j) => { for (const [g, q] of Object.entries(res[i][j].sold)) if (q > 1e-6) sales.push({ route: x.r.id, at: stopKey(s), good: g, perHour: q, price: ctx.price(s, g), open: unread(stopKey(s) + '|' + g) }); }));
  for (const s of sales) if (!ok(s.price)) missing.add('price of ' + s.good + ' at the buyer of route ' + s.route);
  for (const x of B.values()) if (x.b.terms.cost === null) missing.add('cost of a cycle at ' + label(x.b.key));
  const money = { sales: 24 * sum(sales, s => s.perHour * (s.price || 0)), production: 24 * sum([...B.values()], x => x.run * (x.b.terms.cost || 0) * 3600 / x.b.terms.sec), driving: 24 * sum(R, x => sum(x.fits, n => (3600 / (x.lap || Infinity)) * roundKm(x.r) * ctx.perKm(n))), upkeep: sum([...B.values()], x => x.b.upkeepEur || 0) + cfg.extraDay };
  money.net = money.sales - money.production - money.driving - money.upkeep;
  const routes = Object.fromEntries(R.map((x, i) => [x.r.id, { laps: x.laps, cap: x.cap, bad: x.bad, dead: x.r.stops.map((s, j) => !Object.values(res[i][j]).some(o => Object.values(o).some(q => q > 0.01 * Math.max(1, x.cap)))), carries: sum(res[i], y => sum(Object.values(y.load), q => q)), sold: sales.filter(s => s.route === x.r.id) }]));
  return { money, runs, routes, sales, missing: [...missing].sort(), rounds: round, settled: round < OPT.rounds };
}

// ---------------------------------------------------------------- B. single changes. Each returns a new company, never edits the old one
const edit = (cfg, what, o) => ({ ...cfg, ...o, spent: cfg.spent + (o.cost || 0), delayH: Math.max(cfg.delayH, o.hours || 0), extraDay: cfg.extraDay + (o.day || 0), steps: cfg.steps.concat({ what, kind: o.kind, cost: o.cost || 0, needs: o.needs || null, learn: o.learn || null }), learn: undefined, cost: undefined, hours: undefined, day: undefined, kind: undefined, needs: undefined, sim: undefined });
const withRoute = (cfg, id, f) => ({ routes: cfg.routes.map(r => r.id === id ? f(r) : r) });
const onRoute = cfg => new Set(cfg.routes.flatMap(r => r.vehicles));

// a change that puts back what the engine itself changed less than a day ago: that step is first measured (judge takes it back if it lost money)
const stopName = s => String(s.at || (s.site && s.site !== s.label ? s.site + ', ' : '') + s.label).toLowerCase(), wayOf = stops => JSON.stringify(stops.map(s => [stopName(s), s.load.slice().sort(), s.unload.slice().sort()]));
function takesBack(n, cfg, recent) {
  return recent.some(o => {
    if (o.op === 'new') return false;
    if (o.op === 'recipe') { const a = cfg.buildings.find(b => b.key === o.key), b = n.buildings.find(x => x.key === o.key); return !!a && !!b && a !== b && a.recipe && b.recipe && a.recipe.id === o.to && b.recipe.id === o.from; }
    const a = cfg.routes.find(x => x.id === o.id), b = n.routes.find(x => x.id === o.id); if (!a || !b || a.stops === b.stops) return false;
    // a building the route got today is not dropped again either
    const at = l => l.map(s => s.at).filter(Boolean), had = at(o.was), will = at(b.stops); if (at(o.stops || []).some(k => !had.includes(k) && at(a.stops).includes(k) && !will.includes(k))) return true;
    return wayOf(b.stops) === wayOf(carried(o.was)) && wayOf(a.stops) !== wayOf(b.stops);
  });
}
function changes(cfg, sim, ctx, focus) {
  const out = [], B = new Map(cfg.buildings.map(b => [b.key, b])), hit = k => !focus || focus.has(k), used = onRoute(cfg), add = (what, o) => out.push(edit(cfg, what, o));
  // recipes and levels
  for (const b of cfg.buildings) if (hit(b.key)) {
    const type = ctx.types.find(t => t.type === b.type);
    for (const r of type ? type.recipes : []) {
      if (b.recipe && r.id === b.recipe.id || cfg.steps.some(s => s.what.startsWith(label(b.key) + ': make '))) continue;
      const have = (cfg.points[b.key] === undefined ? b.skillPoints || 0 : cfg.points[b.key]), path = r.unlockedBy && r.locked !== false ? ctx.unlock(b, r.unlockedBy) : { cost: 0, steps: [] };
      if (!path || path.cost > have) continue;
      const nb = { ...(path.steps.length ? PLAN.withSkills(b, path.steps) : b) }, terms = termsOf(b, r, b.terms.batch);
      add(label(b.key) + ': make ' + r.id + ' instead of ' + b.recipe.id + (path.steps.length ? ' (learn ' + path.steps.map(s => s.id).join(', ') + ', ' + path.cost + ' free points)' : ''), { kind: path.steps.length ? 'skill+recipe' : 'recipe', buildings: cfg.buildings.map(x => x === b ? { ...nb, recipe: r, terms } : x), points: { ...cfg.points, [b.key]: have - path.cost }, learn: path.steps.length ? { key: b.key, steps: path.steps.map(s => s.id) } : null });
    }
    // free skill points: every path they pay for
    const free = cfg.points[b.key] === undefined ? b.skillPoints || 0 : cfg.points[b.key];
    if (free > 0 && b.tree && !b.tree.problem && !cfg.steps.some(s => s.learn && s.learn.key === b.key)) for (const p of PLAN.skillPaths(b.tree).paths) { const cost = sum(p.steps, s => s.cost); if (cost > 0 && cost <= free) add(label(b.key) + ': learn ' + p.steps.map(s => s.id).join(', ') + ' (' + cost + ' free points)', { kind: 'skill', buildings: cfg.buildings.map(x => x === b ? PLAN.withSkills(b, p.steps) : x), points: { ...cfg.points, [b.key]: free - cost }, learn: { key: b.key, steps: p.steps.map(s => s.id) } }); }
    if (b.next && ok(b.next.batch) && ok(b.next.costEur)) add('upgrade ' + label(b.key) + ' to level ' + b.next.level, { kind: 'upgrade', buildings: cfg.buildings.map(x => x === b ? atLevel(b, b.next) : x), cost: b.next.costEur, hours: (b.next.minutes || 0) / 60 });
  }
  const made = k => B.get(k) ? Object.keys(perHour(B.get(k), 'outputs')) : [], takes = k => B.get(k) ? Object.keys(perHour(B.get(k), 'inputs')) : [];
  for (const r of cfg.routes) {
    const near = r.stops.filter(s => s.at).map(s => s.at), x = sim.routes[r.id]; if (focus && !near.some(hit)) continue;
    // 1. what a stop loads and unloads follows what stands there and what the lap can bring
    const fit = r.stops.map((s, i) => {
      if (!s.at) return s;
      const before = uniq(r.stops.filter(q => q.at !== s.at && q.load.length).flatMap(q => made(q.at))), after = uniq(r.stops.flatMap(q => q.at !== s.at ? takes(q.at) : [])), sells = r.stops.some(q => q.sell), kind = g => r.vehicles.every(n => ctx.hauls(n, g));
      return { ...s, load: s.load.length ? made(s.at).filter(g => (sells || after.includes(g)) && kind(g)).sort() : [], unload: s.unload.length || takes(s.at).some(g => before.includes(g)) ? takes(s.at).filter(g => before.includes(g) && kind(g)).sort() : [] };
    });
    const goodsOf = st => uniq(st.flatMap(s => s.load));
    const save = (st, what) => { if (st.length > 1 && goodsOf(st).length && !same(st, r.stops)) add('route ' + r.id + ': ' + what, { kind: 'route', ...withRoute(cfg, r.id, q => ({ ...q, stops: st, goods: goodsOf(st), lapSec: (cfg.routes0.get(r.id) || { stops: [] }).lapSec && same(cfg.routes0.get(r.id).stops, st) ? cfg.routes0.get(r.id).lapSec : lapAfter(r, st, x && x.dead, ctx) })) }); };
    save(fit, 'load and unload what its buildings make and need');
    // its product is made at a stop but nobody takes it along: the truck that brings the input can
    for (const [i, s] of r.stops.entries()) if (s.at && !s.load.length && r.stops.slice(i + 1).some(q => q.sell)) { const g = made(s.at).filter(q => r.vehicles.every(n => ctx.hauls(n, q)) && !cfg.routes.some(z => z.stops.some(y => y.at === s.at && y.load.includes(q)))); if (g.length) { const last = r.stops.reduce((m, q, j) => q.at === s.at ? j : m, i); if (i === last) save(r.stops.map((q, j) => j === i ? { ...q, load: g } : q), 'also take ' + g.join('+') + ' along from ' + label(s.at)); } }
    // 2. stops at which nothing changes hands
    if (x && x.dead.some(Boolean)) { save(r.stops.filter((s, i) => !x.dead[i]), 'leave out ' + x.dead.filter(Boolean).length + ' stops where nothing is loaded or unloaded'); }
    // 3. one more factory on the way: its input is on board, or its output has no truck
    for (const b of cfg.buildings) if (hit(b.key) && !near.includes(b.key)) {
      const brings = takes(b.key).filter(g => r.goods.includes(g)), fetches = made(b.key).filter(g => r.stops.some(q => q.sell) && r.vehicles.every(n => ctx.hauls(n, g)) && !cfg.routes.some(q => q.stops.some(s => s.at === b.key && s.load.includes(g))));
      if (!brings.length && !fetches.length) continue;
      const s = { at: b.key, pos: b.pos, label: b.key, load: fetches, unload: brings, sell: false }, first = r.stops.findIndex(q => q.load.length); if (Math.min(...r.stops.map(q => km(q.pos, b.pos))) > ctx.reachKm) continue;
      const spots = r.stops.map((q, i) => i + 1).filter(i => i > first).map(i => ({ i, d: km(r.stops[i - 1].pos, b.pos) + km(b.pos, r.stops[i % r.stops.length].pos) - km(r.stops[i - 1].pos, r.stops[i % r.stops.length].pos) })).filter(q => !fetches.length || q.i <= r.stops.findIndex(z => z.sell)).sort((a, c) => a.d - c.d || a.i - c.i)[0];
      if (spots) save(r.stops.slice(0, spots.i).concat(s, r.stops.slice(spots.i)), 'also serve ' + label(b.key) + (brings.length ? ', bring ' + brings.join('+') : '') + (fetches.length ? ', fetch ' + fetches.join('+') : ''));
    }
  }
  // 3b. the same goods to another buyer: a buyer takes a fixed amount an hour, so a second route to it sells little or nothing, however many trucks drive
  for (const r of cfg.routes) {
    const i = r.stops.findIndex(s => s.sell), from = r.stops.find(s => s.at && s.load.length); if (i < 0 || !from || (focus && !r.stops.some(s => s.at && hit(s.at)))) continue;
    const sold = r.goods.filter(g => !r.stops.some(s => s.unload.includes(g))), g = sold[0], maker = B.get((r.stops.find(s => s.at && s.load.includes(g)) || from).at); if (sold.length !== 1 || !maker || r.stops.filter(s => s.sell).length > 1) continue;
    const taken = new Set(cfg.routes.filter(q => q.id !== r.id && q.goods.includes(g)).flatMap(q => q.stops.filter(s => s.sell).map(stopKey))); if (!taken.has(stopKey(r.stops[i])) && sim.runs[maker.key].output >= 0.98) continue;
    for (const t of ctx.sellAt(maker, g, cfg).filter(q => !taken.has(stopKey(q)) && stopKey(q) !== stopKey(r.stops[i]) && km(q.pos, maker.pos) <= ctx.reachKm).slice(0, 2)) { const st = r.stops.map((s, j) => j === i ? t : s); add('route ' + r.id + ': sell at ' + t.label + ' instead of ' + r.stops[i].label, { kind: 'route', ...withRoute(cfg, r.id, q => ({ ...q, stops: st, lapSec: lapAfter(r, st, null, ctx) })) }); }
  }
  // 4. a new direct route: from a maker to a factory that lacks the good, or to the best known buyer
  const lacks = [...B.values()].filter(b => hit(b.key)).flatMap(b => takes(b.key).map(g => ({ b, g, lack: sim.runs[b.key].input < 0.98 })).filter(x => x.lack)), nr = 1 + Math.max(1000, ...cfg.routes.map(r => r.id));
  const legs = lacks.flatMap(x => cfg.buildings.filter(s => made(s.key).includes(x.g)).map(s => ({ s, g: x.g, stop: { at: x.b.key, pos: x.b.pos, label: x.b.key, load: [], unload: [x.g], sell: false }, name: label(x.b.key), d: km(s.pos, x.b.pos) })).filter(q => q.d <= ctx.reachKm).sort((a, b) => a.d - b.d || (a.s.key < b.s.key ? -1 : 1)).slice(0, 2));
  for (const b of cfg.buildings) if (hit(b.key)) for (const g of made(b.key)) if (sim.runs[b.key].output < 0.98) for (const t of ctx.sellAt(b, g, cfg).slice(0, 2)) legs.push({ s: b, g, stop: t, name: t.label, d: km(b.pos, t.pos) });
  for (const l of legs) for (const t of ctx.pool(cfg, l.g, used)) add('new route ' + label(l.s.key) + ' -> ' + l.name + ' (' + l.g + ') with ' + t.how, { kind: 'route', cost: t.cost, day: t.day, needs: t.needs, trucks: t.trucks || cfg.trucks, routes: cfg.routes.concat({ id: nr, goods: [l.g], vehicles: [t.num], lapSec: null, stops: [{ at: l.s.key, pos: l.s.pos, label: l.s.key, load: [l.g], unload: [], sell: false }, l.stop] }) });
  // 4b. a building that stands because it is not connected: everything it needs to run at once, since each road alone earns nothing
  for (const b of cfg.buildings) if (focus && hit(b.key) && sim.runs[b.key].run < 0.02) for (const single of [true, false]) { const c = connect(cfg, b, ctx, single); if (c) out.push(c); }
  // 5. trucks: one more, or one less. A truck taken off is worth nothing until another route in the package uses it: its own route profit says nothing about contracts
  for (const r of cfg.routes) {
    if (focus && !r.stops.some(s => s.at && hit(s.at))) continue;
    for (const t of ctx.pool(cfg, r.goods, used, r.depot)) add('route ' + r.id + ': add ' + t.how, { kind: 'truck', cost: t.cost, day: t.day, trucks: t.trucks || cfg.trucks, ...withRoute(cfg, r.id, q => ({ ...q, vehicles: q.vehicles.concat(t.num).sort((a, b) => a - b) })) });
    if (r.vehicles.length > 1 && !cfg.steps.some(s => s.what.startsWith('route ' + r.id + ': add '))) { const n = r.vehicles[r.vehicles.length - 1]; if (n > 0) add('route ' + r.id + ': take #' + n + ' off', { kind: 'truck', ...withRoute(cfg, r.id, q => ({ ...q, vehicles: q.vehicles.filter(v => v !== n) })) }); }
  }
  // 5b. a building that can still be moved: to the middle of what it trades with, or beside one of them. Its routes drive the new way, the land price differs a little
  for (const b of cfg.buildings) if (hit(b.key) && !b.planned && !b.construction && b.pos && b.movableUntil > ctx.now + OPT.moveLeadH * 36e5 && !cfg.steps.some(s => s.what.startsWith('move ' + label(b.key) + ' '))) {
    const mates = uniq(cfg.routes.filter(r => r.stops.some(s => s.at === b.key)).flatMap(r => r.stops.filter(s => s.at !== b.key).map(s => JSON.stringify(s.pos)))).map(s => JSON.parse(s)); if (!mates.length) continue;
    const mid = [0, 1].map(i => sum(mates, q => q[i]) / mates.length), way = p => sum(mates, q => km(p, q)), now = way(b.pos), type = ctx.types.find(t => t.type === b.type) || { type: b.type };
    for (const target of [mid].concat(mates.slice(0, 4))) { const spot = siteFor(type, { buildings: cfg.buildings.filter(q => q !== b) }, target, { spacingKm: ctx.spacingKm }); if (!spot || now - way(spot.pos) < OPT.moveKm || out.some(c => { const s = c.steps[c.steps.length - 1]; return s.kind === 'move ' + b.key && km(c.buildings.find(q => q.key === b.key).pos, spot.pos) < 0.5; })) continue;
      add('move ' + label(b.key) + ' ' + km(b.pos, spot.pos).toFixed(1) + ' km, nearer to what it trades with', { kind: 'move ' + b.key, cost: OPT.moveEur, buildings: cfg.buildings.map(q => q === b ? { ...b, pos: spot.pos } : q), routes: cfg.routes.map(q => { if (!q.stops.some(s => s.at === b.key)) return q; const st = q.stops.map(s => s.at === b.key ? { ...s, pos: spot.pos } : s); return { ...q, stops: st, lapSec: lapAfter(q, st, null, ctx) }; }) }); }
  }
  // what a maker could give a good for: it makes it already, or another of its recipes does (with free points)
  const could = (b, r) => { const type = ctx.types.find(q => q.type === b.type), alt = r.inputs.length === 1 && type && type.recipes.find(q => q.id !== b.recipe.id && !q.inputs.length && q.outputs.some(o => o.good === r.inputs[0].good)), have = cfg.points[b.key] === undefined ? b.skillPoints || 0 : cfg.points[b.key], path = alt && (alt.unlockedBy ? ctx.unlock(b, alt.unlockedBy) : { cost: 0, steps: [] }); return path && path.cost <= have ? { alt, path, have } : null; };
  const hosts = r => r.inputs.length ? cfg.buildings.filter(b => made(b.key).includes(r.inputs[0].good) || could(b, r)).slice(0, 12) : cfg.buildings.filter(b => takes(b.key).some(g => r.outputs.some(o => o.good === g)) && sim.runs[b.key].input < 0.98).slice(0, 8);
  const hosted = (n, r) => { const c = r.inputs.length && !made(n.key).includes(r.inputs[0].good) ? could(n, r) : null; return { c, text: c ? ', which makes ' + c.alt.id + ' instead of ' + n.recipe.id + (c.path.steps.length ? ' (learn ' + c.path.steps.map(s => s.id).join(', ') + ')' : '') : '', points: c ? { ...cfg.points, [n.key]: c.have - c.path.cost } : cfg.points, learn: c && c.path.steps.length ? { key: n.key, steps: c.path.steps.map(s => s.id) } : null, buildings: cfg.buildings.map(x => c && x === n ? { ...(c.path.steps.length ? PLAN.withSkills(x, c.path.steps) : x), recipe: c.alt, terms: termsOf(x, c.alt, x.terms.batch) } : x) }; };
  // 5c. a building that stands without work and can still be moved: beside a place that makes, or could make, what it needs. Without a road it has nothing to be near to, so step 5b does not see it
  for (const b of cfg.buildings) if (hit(b.key) && !b.planned && !b.construction && b.pos && b.movableUntil > ctx.now + OPT.moveLeadH * 36e5 && sim.runs[b.key].run < 0.02 && !cfg.routes.some(r => r.stops.some(s => s.at === b.key)) && !cfg.steps.some(s => s.what.startsWith('move ' + label(b.key) + ' ')))
    for (const n of hosts(b.recipe)) { if (n === b || km(n.pos, b.pos) < OPT.moveKm) continue; const type = ctx.types.find(t => t.type === b.type) || { type: b.type }, spot = siteFor(type, { buildings: cfg.buildings.filter(q => q !== b) }, n.pos, { spacingKm: ctx.spacingKm }); if (!spot || km(b.pos, n.pos) - spot.km < OPT.moveKm) continue; const h = hosted(n, b.recipe); add('move ' + label(b.key) + ' ' + km(b.pos, spot.pos).toFixed(1) + ' km, beside ' + label(n.key) + h.text, { kind: 'move ' + b.key, cost: OPT.moveEur, points: h.points, learn: h.learn, buildings: h.buildings.map(q => q.key === b.key ? { ...q, pos: spot.pos } : q) }); }
  // 6. a new building, where the game still allows one, next to a maker of its input
  if (!focus) for (const t of ctx.types) {
    const count = cfg.buildings.filter(b => b.type === t.type).length, all = ctx.countOf(t.type), f = ctx.build[t.type] || ctx.anyBuild; if (!f || !ok(t.max) || Math.max(all, count) >= t.max || cfg.steps.slice(cfg.mark || 0).some(s => s.kind === 'new ' + t.type)) continue;
    for (const r of t.recipes.filter(q => !q.unlockedBy)) {
      // a building that waits for the same input without a road to it will need it as soon as it is connected: first that one, then another. Without this each new one was judged as if the input were free
      const waits = cfg.buildings.find(b => takes(b.key).some(g => r.inputs.some(i => i.good === g) && !cfg.routes.some(q => q.stops.some(s => s.at === b.key && s.unload.includes(g))))); if (waits) continue;
      const near = hosts(r);
      for (const n of near) { const nr = 1 + Math.max(all, count), key = t.type + ' ' + nr, spot = siteFor(t, { buildings: cfg.buildings }, n.pos, { spacingKm: ctx.spacingKm }); if (!spot) continue; const b = { key, type: t.type, level: 1, pos: spot.pos, recipe: r, skillPoints: 0, upkeepEur: t.upkeepEur || 0, next: null, planned: true, stall: null, stock: [], terms: termsOf({}, r, 1) }; const h = hosted(n, r); add('build ' + label(key) + ' (' + r.id + ') beside ' + label(n.key) + h.text, { kind: 'new ' + t.type, points: h.points, learn: h.learn, buildings: h.buildings.concat(b).sort(by(x => x.key)), cost: f.costEur, hours: f.hours, needs: 'the exact place and land price' }); }
    }
  }
  return (ctx.recent || []).length ? out.filter(n => !takesBack(n, cfg, ctx.recent)) : out;
}

// all roads a building lacks: from the nearest maker of each input, to the nearest factory or best buyer of each output, and on through that factory
function connect(cfg, b, ctx, single) {
  let c = cfg, id = 1000 + cfg.routes.filter(r => r.id > 1000).length; const did = [], brought = (k, g) => c.routes.some(r => r.vehicles.some(n => ctx.hauls(n, g)) && r.stops.some(s => s.at === k && s.unload.includes(g)) && r.stops.some(s => s.load.includes(g))), fetched = (k, g) => c.routes.some(r => r.vehicles.some(n => ctx.hauls(n, g)) && r.stops.some(s => s.at === k && s.load.includes(g))), stop = (x, load, unload) => ({ at: x.key, pos: x.pos, label: x.key, load, unload, sell: false });
  const road = (stops, goods, perH) => {
    const lap = t => { const size = ctx.sizeOf(t.num); return ctx.laps && size ? size * 3600 / modelLap(stops, size, ctx) : 0; }, all = ctx.pool(c, goods, onRoute(c)).map(t => ({ t, does: Math.min(1, lap(t) / perH), a: t.day + t.cost * ctx.rate })).filter(x => x.does > 0).sort((x, y) => (y.does >= 0.8) - (x.does >= 0.8) || x.a - y.a || (x.t.how < y.t.how ? -1 : 1))[0];
    if (!all) return false; id++; c = { ...c, routes: c.routes.concat({ id, goods: uniq(goods), vehicles: [all.t.num], lapSec: null, stops }), steps: c.steps.concat({ what: 'x in ' + all.t.how, kind: 'x' }) };
    did.push({ text: stops.map(s => label(s.label)).join(' -> ') + ' (' + uniq(goods).join(', ') + ') with ' + all.t.how, t: all.t }); return true;
  };
  const link = (x, deep) => {
    const ins = Object.entries(perHour(x, 'inputs')).filter(([g]) => !brought(x.key, g)), outs = Object.entries(perHour(x, 'outputs')).filter(([g]) => !fetched(x.key, g)), src = g => c.buildings.filter(m => perHour(m, 'outputs')[g] > 0 && km(m.pos, x.pos) <= ctx.reachKm).sort((p, q) => km(p.pos, x.pos) - km(q.pos, x.pos) || (p.key < q.key ? -1 : 1))[0];
    if (ins.some(([g]) => !src(g))) return false;
    const to = g => { const f = c.buildings.filter(m => m.key !== x.key && perHour(m, 'inputs')[g] > 0 && !brought(m.key, g) && km(m.pos, x.pos) <= ctx.reachKm).sort((p, q) => km(p.pos, x.pos) - km(q.pos, x.pos) || (p.key < q.key ? -1 : 1))[0], sell = ctx.sellAt(x, g, c).filter(t => km(t.pos, x.pos) <= ctx.reachKm)[0]; return f ? { stop: stop(f, [], [g]), f } : sell ? { stop: sell } : null; };
    const goals = outs.map(([g, q]) => ({ g, q, to: to(g) })); if (goals.some(o => !o.to)) return false;
    if (single && ins.length === 1 && goals.length === 1 && road([stop(src(ins[0][0]), [ins[0][0]], []), stop(x, [goals[0].g], [ins[0][0]]), goals[0].to.stop], [ins[0][0], goals[0].g], ins[0][1])) { /* one truck for both ways */ }
    else { for (const [g, q] of ins) if (!road([stop(src(g), [g], []), stop(x, [], [g])], [g], q)) return false; for (const o of goals) if (!road([stop(x, [o.g], []), o.to.stop], [o.g], o.q)) return false; }
    return goals.every(o => !o.to.f || deep > 2 || link(c.buildings.find(m => m.key === o.to.f.key), deep + 1));
  };
  if (!link(b, 0) || !did.length) return null;
  return edit(cfg, 'connect ' + label(b.key) + ': ' + did.map(d => d.text).join('; '), { kind: 'connect', routes: c.routes, cost: sum(did, d => d.t.cost), day: sum(did, d => d.t.day) });
}

// ---------------------------------------------------------------- C+D. value, and the search for complete packages
// Everything is compared with the same baseline, so whatever a change takes from another use is in the figure already.
// Money that is spent or comes later is weighed with the loan rate, the only price of time that is known: no payback limit
function value(cfg, base, ctx) {
  const sim = cfg.sim || (cfg.sim = simulate(cfg, ctx)), gain = sim.money.net - base.sim.money.net, interest = (cfg.spent - base.spent) * ctx.rate;
  return { gain, interest, net: gain - interest, worth: gain / ctx.rate * Math.pow(1 + ctx.rate, -cfg.delayH / 24) - (cfg.spent - base.spent) };
}
const idOf = c => c.steps.map(s => s.what).sort().join(' + ');
const touched = (a, b) => { const k = new Set(), old = new Map(a.buildings.map(x => [x.key, x])), or = new Map(a.routes.map(r => [r.id, JSON.stringify(r)])); for (const x of b.buildings) if (old.get(x.key) !== x) k.add(x.key); for (const r of b.routes) if (or.get(r.id) !== JSON.stringify(r)) for (const s of r.stops) if (s.at) k.add(s.at); return k; };
// buildings joined by goods or by a route with the ones that were touched: only there can a next step help
function around(cfg, keys) { const out = new Set(keys); for (const r of cfg.routes) { const l = r.stops.map(s => s.at).filter(Boolean); if (l.some(k => keys.has(k))) l.forEach(k => out.add(k)); } const goods = new Set([...keys].flatMap(k => { const b = cfg.buildings.find(x => x.key === k); return b ? Object.keys(perHour(b, 'inputs')).concat(Object.keys(perHour(b, 'outputs'))) : []; })); for (const b of cfg.buildings) if (Object.keys(perHour(b, 'inputs')).concat(Object.keys(perHour(b, 'outputs'))).some(g => goods.has(g))) out.add(b.key); return out; }

// where the next step can help: at what was changed, and at buildings beside it that now run worse, lack input or cannot get rid of output
function trouble(c, base) { const t = touched(base, c); return new Set([...around(c, t)].filter(k => { const x = c.sim.runs[k], y = base.sim.runs[k]; return t.has(k) || (x && (!y || x.run < y.run - 0.02)); })); }

function complete(seed, base, ctx) {
  let beam = [seed], best = seed; const seen = new Set([idOf(seed)]);
  for (let d = 1; d < OPT.depth; d++) {
    const next = [];
    for (const c of beam) { value(c, base, ctx); for (const n of changes(c, c.sim, ctx, trouble(c, base))) { const id = idOf(n); if (seen.has(id) || n.spent - base.spent > ctx.capital) continue; seen.add(id); next.push({ n, v: value(n, base, ctx).worth, id }); } }
    beam = next.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).slice(0, OPT.beam).map(x => x.n);
    if (!beam.length) break;
    if (value(beam[0], base, ctx).worth > value(best, base, ctx).worth + OPT.minGain) best = beam[0]; else if (d > 1) break;
  }
  return best;
}

function describe(cfg, base, ctx) {
  const v = value(cfg, base, ctx), a = base.sim, b = cfg.sim, lost = [];
  for (const [k, x] of Object.entries(a.runs)) { const y = b.runs[k]; if (y && y.run < x.run - 0.02) lost.push(label(k) + ' runs ' + Math.round(x.run * 100) + ' % -> ' + Math.round(y.run * 100) + ' %'); }
  const gained = Object.entries(b.runs).filter(([k, y]) => y.run > ((a.runs[k] || {}).run || 0) + 0.02).map(([k, y]) => label(k) + ' runs ' + Math.round(((a.runs[k] || {}).run || 0) * 100) + ' % -> ' + Math.round(y.run * 100) + ' %');
  const per = s => { const o = {}; for (const x of s.sales) { const k = x.good + ' of route ' + x.route; o[k] = (o[k] || 0) + x.perHour; } return o; }, pa = per(a), pb = per(b);
  for (const k of uniq(Object.keys(pa))) if ((pb[k] || 0) < pa[k] - 0.5) lost.push('sells ' + (pa[k] - (pb[k] || 0)).toFixed(1) + ' less ' + k + ' an hour');
  const assume = uniq(b.sales.filter(s => s.open && s.perHour > (sum(a.sales.filter(q => q.route === s.route && q.good === s.good && q.at === s.at), q => q.perHour) + 0.5)).map(s => 'buyer of route ' + s.route + ' takes ' + s.perHour.toFixed(1) + ' ' + s.good + ' an hour (not read' + (ctx.usual[s.good] ? ', others take ' + ctx.usual[s.good] : '') + ')').concat(b.missing.filter(m => !a.missing.includes(m)), cfg.steps.slice(base.steps.length).map(s => s.needs).filter(Boolean), b.settled ? [] : ['the flows did not settle'], ctx.stale));
  const m = k => Math.round(b.money[k] - a.money[k]);
  // a route that ends as it began was not changed
  const undone = new Set(cfg.routes.filter(r => { const o = base.routes.find(q => q.id === r.id); return o && o.stops !== r.stops && same(o.stops, r.stops) && String(o.vehicles) === String(r.vehicles); }).map(r => r.id));
  return { ops: opsOf(base, cfg, ctx), steps: cfg.steps.slice(base.steps.length).map(s => s.what).filter(t => { const m = t.match(/^route (\d+):/); return !(m && undone.has(+m[1])); }), cost: Math.round(cfg.spent - base.spent), waitH: cfg.delayH, gainDay: Math.round(v.gain), interestDay: Math.round(v.interest), netDay: Math.round(v.net), worth: Math.round(v.worth), money: { sales: m('sales'), production: -m('production'), driving: -m('driving'), upkeepAndDisplaced: -m('upkeep') }, better: gained, displaced: lost, assumptions: assume, state: v.worth <= 0 ? 'worse' : assume.length ? 'unresolved' : 'better' };
}

// the search from all starts can be split over several processes (part 1 of 3 ...): each answers with the steps it found, and the main one repeats just those steps
function startsOf(base, ctx) {
  const seeds = changes(base, base.sim, ctx, null).filter(c => c.spent <= ctx.capital), alone = seeds.map(c => ({ c, v: value(c, base, ctx).worth, id: idOf(c) }));
  // every kind of start gets its chance: the best few of each building and kind, also when they lose money alone
  const groups = new Map(); for (const s of alone) { const kind = s.c.steps[0].kind, k = kind + '|' + (/^new route/.test(s.id) ? s.id.replace(/^.* -> (.*\)) with .*$/, 'to $1') : s.id.split(':')[0].split(' beside')[0]); if (kind === 'truck' && s.v <= 0) continue;   // a truck that brings nothing alone is no start; it comes in as a follow-up
    if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
  const starts = [...groups.values()].flatMap(l => l.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).slice(0, l[0].c.steps[0].kind.includes('recipe') ? 3 : 1)).sort((a, b) => (a.id < b.id ? -1 : 1));
  return { starts, alone };
}
const open1 = (src, from) => { if (from) return { ctx: from.ctx, base: from.base }; const ctx = contextOf(src), base = baseline(src); base.sim = simulate(base, ctx); return { ctx, base }; };
function searchPart(src, k, of) { const { ctx, base } = open1(src); return startsOf(base, ctx).starts.filter((s, i) => i % of === k).map(s => complete(s.c, base, ctx).steps.map(x => x.what)); }
function walk(start, texts, base, ctx) { let c = start; for (const t of texts.slice(1)) { value(c, base, ctx); c = changes(c, c.sim, ctx, trouble(c, base)).find(n => n.steps[n.steps.length - 1].what === t); if (!c) return null; } return c; }
function planCompany(src, found = null, from = null) {
  const { ctx, base } = open1(src, from), { starts, alone } = startsOf(base, ctx), known = found && new Map(found.map(l => [l[0], l]));
  const packs = starts.map(s => ({ start: s, best: (known && known.has(s.id) && walk(s.c, known.get(s.id), base, ctx)) || complete(s.c, base, ctx) })), seen = new Set(), all = [];
  for (const p of packs.sort((a, b) => value(b.best, base, ctx).worth - value(a.best, base, ctx).worth || (idOf(a.best) < idOf(b.best) ? -1 : 1))) { const id = JSON.stringify([p.best.buildings.filter(b => !base.buildings.includes(b)).map(b => [b.key, b.level, b.recipe.id]), p.best.routes.filter(r => { const o = base.routes0.get(r.id); return !o || !same(o.stops, r.stops) || String(o.vehicles) !== String(r.vehicles); }).map(r => [r.id, r.stops.map(s => [stopKey(s), s.load, s.unload]), r.vehicles])]); if (seen.has(id)) continue; seen.add(id); all.push({ ...describe(p.best, base, ctx), seed: p.start.id, seedAloneDay: Math.round(value(p.start.c, base, ctx).net), cfg: p.best }); }
  // one plan out of several packages: each is judged again in the company as the ones before leave it, so nothing is given out twice
  let now = base; const plan = [], isNew = c => c.steps.slice(base.steps.length).some(s => /^new /.test(s.kind)), isUp = c => c.steps.slice(base.steps.length).some(s => s.kind === 'upgrade'), good = all.filter(p => p.worth > 0 && !isNew(p.cfg) && !isUp(p.cfg)), rate = l => l.filter(c => c && c.spent <= ctx.capital).map(c => ({ c, v: value(c, now, ctx), id: idOf(c) })).filter(x => x.v.worth > ctx.rate * 1e4 && x.v.net > OPT.minGain).sort((a, b) => b.v.worth - a.v.worth || (a.id < b.id ? -1 : 1))[0];
  for (let n = 0; n < 12; n++) {
    let redo = rate(good.map(p => replay(p.cfg, base, now)));
    // what no longer fits as it was (its truck or slot is taken) is worked out anew from where the company is now
    if (!redo || redo.v.net < OPT.anew) { const left = good.filter(p => p.netDay > OPT.anew && !replay(p.cfg, base, now) && !p.cfg.buildings.some(b => !base.buildings.includes(b) && plan.length && now.buildings.find(q => q.key === b.key) !== base.buildings.find(q => q.key === b.key)) && !p.cfg.routes.some(r => base.routes0.has(r.id) && base.routes0.get(r.id) !== r && now.routes.find(q => q.id === r.id) !== base.routes0.get(r.id))).map(p => p.seed), fresh = left.length ? changes(now, now.sim, ctx, null) : [], again = rate(left.map(t => fresh.find(c => c.steps[c.steps.length - 1].what === t)).filter(Boolean).slice(0, 5).map(c => complete(c, now, ctx))); if (again && (!redo || again.v.worth > redo.v.worth)) redo = again; }
    if (!redo) break; value(redo.c, base, ctx); plan.push(describe(redo.c, now, ctx)); now = redo.c;
  }
  // Works: every building that stands or is being built has its place in the company by now, with its inputs, buyers and trucks. An upgrade, then a new building, is worth what it adds to THAT; judged beside the plan it would be given goods, buyers and trucks a second time (Dec 22: three cement works for one quarry)
  const works = [];
  for (const fits of [isUp, isNew]) { const seeds = all.filter(p => fits(p.cfg) && (fits === isNew || !isNew(p.cfg)) && (p.netDay > 0 || p.seedAloneDay > 0)).map(p => p.seed);
    for (let n = 0; n < 6 && seeds.length; n++) { const fresh = changes(now, now.sim || (now.sim = simulate(now, ctx)), ctx, null), last = c => c.steps[c.steps.length - 1], pick = seeds.map(t => fresh.find(c => last(c).what === t)).concat(n || fits !== isNew ? [] : fresh.filter(c => /^new /.test(last(c).kind))).filter((c, i, l) => c && l.indexOf(c) === i).map(c => ({ c, v: value(c, now, ctx).worth })).sort((a, b) => b.v - a.v).slice(0, 8), x = rate(pick.map(q => complete(q.c, now, ctx))); if (!x) break; const p = describe(x.c, now, ctx); works.push(p); plan.push(p); now = x.c; } }
  // a building that would stand still in the finished company, and what it lacks
  const still = Object.entries((now.sim || (now.sim = simulate(now, ctx))).runs).filter(([, y]) => y.run < 0.02).map(([k, y]) => { const b = now.buildings.find(q => q.key === k); return { key: k, planned: !!b.planned, lacks: Object.keys(perHour(b, 'inputs')).filter(g => !now.routes.some(q => q.stops.some(s => s.at === k && s.unload.includes(g)))), input: y.input, output: y.output }; });
  return { at: src.now, baseline: base, end: now, notes: base.notes, packages: all, works, still, plan, planTotal: describe(now, base, ctx), alone: alone.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).map(x => ({ what: x.id, netDay: Math.round(value(x.c, base, ctx).net) })), ctx };
}
// the difference of a package laid onto another company; null when both touch the same thing
function replay(pkg, base, now) {
  const oldB = new Map(base.buildings.map(b => [b.key, b])), nowB = new Map(now.buildings.map(b => [b.key, b])), oldR = new Map(base.routes.map(r => [r.id, r])), nowR = new Map(now.routes.map(r => [r.id, r]));
  const cb = pkg.buildings.filter(b => oldB.get(b.key) !== b), cr = pkg.routes.filter(r => oldR.get(r.id) !== r), used = new Set(now.routes.filter(r => !oldR.has(r.id) || oldR.get(r.id) !== r).flatMap(r => r.vehicles.filter(v => !((oldR.get(r.id) || {}).vehicles || []).includes(v))));
  if (cb.some(b => nowB.get(b.key) !== oldB.get(b.key)) || cr.some(r => oldR.has(r.id) && nowR.get(r.id) !== oldR.get(r.id))) return null;
  const brought = cr.flatMap(r => r.vehicles.filter(v => !((oldR.get(r.id) || {}).vehicles || []).includes(v))); if (brought.some(v => used.has(v))) return null;
  // one slot or one old truck gives way once
  const slots = c => c.steps.slice(base.steps.length).flatMap(s => s.what.match(/in (the place of #|depot )\d+/g) || []), gone = new Set(slots(now)); if (slots(pkg).some(x => gone.has(x)) || pkg.steps.slice(base.steps.length).some(s => /^new /.test(s.kind) && now.steps.slice(now.mark || 0).some(q => q.kind === s.kind))) return null;
  let top = Math.max(1000, ...now.routes.map(r => r.id)); const add = cr.filter(r => !oldR.has(r.id)).map(r => ({ ...r, id: ++top }));
  const c = { ...now, buildings: now.buildings.map(b => cb.find(x => x.key === b.key) || b).concat(cb.filter(b => !nowB.has(b.key))).sort(by(b => b.key)), routes: now.routes.map(r => cr.find(x => x.id === r.id) || r).concat(add), trucks: new Map([...now.trucks, ...pkg.trucks]), spent: now.spent + pkg.spent - base.spent, extraDay: now.extraDay + pkg.extraDay - base.extraDay, delayH: pkg.delayH, steps: now.steps.concat(pkg.steps.slice(base.steps.length)), points: { ...now.points, ...pkg.points } };
  delete c.sim; return c;
}

// ---------------------------------------------------------------- everything the evaluation asks about: trucks, prices, buyers, skills
function contextOf(src) {
  PLAN.learnCargo(src.world.cargo);
  const w = src.world, vehicles = w.vehicles || w.depots.flatMap(d => d.vehicles.map(v => ({ ...v, depot: d.number }))), V = new Map(vehicles.map(v => [v.num, v])), facts = src.facts || {}, cargo = w.cargo || {}, models = facts.vehicles || [], fresh = [];
  const e = src.earnings, pnl = ((e || {}).pnl || {}).yesterday || {}, run = -pnl['Running cost'], wear = run > 0 ? 1 + (-(pnl.Maintenance || 0) - (pnl.Service || 0) - (pnl['Breakdown repair'] || 0)) / run : 1.5;
  const find = n => V.get(n) || fresh[-n - 1], sizeOf = n => { const v = find(n); return v ? (v.trailer && ok(v.trailer.cap) ? v.trailer.cap : v.size || PLAN.sizeOf(v)) || 0 : 0; };
  const body = { bulk: 'tipper', liquid: 'tanker', refrigerated: 'reefer', heavy: 'low_loader', general: 'box' }, model = v => models.find(m => m.model === v.model && !!m.trailer === !!v.trailer) || models.find(m => m.model === v.model);
  const hauls = (n, g) => { const v = find(n), c = cargo[g]; if (!v || !c) return false; if (v.trailer) return v.trailer.body === body[c]; const m = v.kind || (model(v) || {}).kind; return !v.tractor && (c === 'bulk' ? m === 'tipper' : c === 'general' ? m === 'box' : c === 'refrigerated' ? /frost/.test(v.model) : false); };
  // a truck too new for figures of its own counts like the mean of its kind; of a kind without any figures nothing is known
  const own1 = v => { const x = v && !v.changedAt && e && e.vehicles && e.vehicles.find(q => q.num === v.num), days = v && v.boughtAt ? Math.min(7, (e.at - v.boughtAt) / 864e5) : null; return x && days >= 0.25 ? Math.max(0, x.profit / days) : null; }, kinds = {}, turn = {};
  if (e) for (const v of vehicles) { const d = own1(v); if (d !== null && !w.routes.some(r => r.vehicles.includes(v.num))) (kinds[kindName(v)] = kinds[kindName(v)] || []).push(d); }
  const daily = n => { const v = V.get(n); if (!v || !e) return null; const k = kindName(v), took = (src.takeOver || {})[k] || 0, l = kinds[k] || [], d = own1(v); const nth = turn[n] || 0, size = (kinds[k] || []).length, still = size - nth > 1 ? Math.max(0, 1 - (1 - took) * size / (size - nth)) : 0; return d !== null ? d * (1 - still) : l.length ? sum(l, x => x) / l.length * (1 - still) : null; };
  { const by = {}; for (const v of vehicles) if (!w.routes.some(r => r.vehicles.includes(v.num))) (by[kindName(v)] = by[kindName(v)] || []).push({ n: v.num, d: own1(v) }); for (const l of Object.values(by)) { l.sort((a, b) => (a.d === null) - (b.d === null) || a.d - b.d || a.n - b.n); l.forEach((x, i) => { turn[x.n] = i; }); } }
  const busy = new Set(w.routes.flatMap(r => r.vehicles)), free = vehicles.filter(v => !busy.has(v.num) && !v.reserved && v.class !== 'bus' && !/bus/.test(v.model)), worst = free.map(v => ({ v, d: daily(v.num) })).filter(x => x.d !== null).sort((a, b) => a.d - b.d || a.v.num - b.v.num);
  const kindVehicle = g => (cargo[g] === 'liquid' ? [{ name: 'Zugpferd with tank trailer', model: 'norrig_zugpferd', size: 25, price: 16000, tractorPrice: 9000, trailerPrice: 7000, perKm: 0.85, upkeepEur: 62, class: 'semi', trailer: { body: 'tanker', cap: 25 } }] : cargo[g] === 'refrigerated' ? [{ name: 'Cityliner Frost', model: 'stoltra_cityliner_frost', size: 12, price: 8700, perKm: 0.5, upkeepEur: 28, class: 'box_truck', trailer: null }] : models.filter(m => (m.trailer ? m.trailer.body === body[cargo[g]] : m.kind === (cargo[g] === 'bulk' ? 'tipper' : cargo[g] === 'general' ? 'box' : 'x')))), memo = new Map();
  // one unit of each choice: the matching truck that earns least on contracts, and a new one in the place of the truck that earns least of all
  const pool = (cfg, goods, used, home) => {
    const list = [].concat(goods), out = [], at = v => home === undefined || !v || v.depot === home, own = free.filter(v => !used.has(v.num) && at(v) && !(cfg.sold || []).includes(v.num) && list.every(g => hauls(v.num, g))).map(v => ({ v, d: daily(v.num) })).filter(x => x.d !== null).sort((a, b) => a.d + (a.v.onJob ? 300 : 0) - b.d - (b.v.onJob ? 300 : 0) || a.v.num - b.v.num), sizes = new Set();
    for (const x of own) { const z = sizeOf(x.v.num); if (sizes.has(z)) continue; sizes.add(z); out.push({ num: x.v.num, how: '#' + x.v.num + ' (' + z + ', earns ' + Math.round(x.d) + '/day on contracts)', cost: 0, day: x.d }); }
    for (const n of (cfg.idle0 || []).filter(n => !used.has(n) && at(V.get(n)) && list.every(g => hauls(n, g)))) out.push({ num: n, how: '#' + n + ' (taken off its route)', cost: 0, day: 0 });
    const gone = cfg.steps.flatMap(s => (s.what.match(/in the place of #\d+/g) || []).map(x => +x.slice(17)));
    for (const m of kindVehicle(list[0]).filter(m => list.every(g => kindVehicle(g).some(q => q.name === m.name)))) {
      const slot = w.depots.find(d => d.mode === 'freight' && (home === undefined || d.number === home) && d.free > gone.filter(() => false).length && d.parks.includes(m.class) && (!m.trailer || d.trailerRoom > 0) && !cfg.steps.some(s => s.what.includes('in depot ' + d.number))), old = slot ? null : worst.find(x => at(x.v) && !used.has(x.v.num) && !gone.includes(x.v.num) && !(own.length && x.v.num === own[0].v.num) && (!m.trailer || x.v.trailer) && w.depots.some(d => d.number === x.v.depot && d.parks.includes(m.class)));
      if (!slot && !old) continue;
      const k = m.name + (slot ? 's' + slot.number : 'o' + old.v.num); if (!memo.has(k)) { fresh.push({ num: -fresh.length - 1, name: m.name, price: swapPrice(m, old && old.v), depot: slot ? slot.number : old.v.depot, replaces: slot ? null : old.v.num, model: m.model, class: m.class, tractor: !!m.trailer, trailer: m.trailer ? { ...m.trailer } : null, kind: m.kind, size: m.size, perKm: m.perKm }); memo.set(k, -fresh.length); }
      out.push({ num: memo.get(k), how: 'new ' + m.name + (slot ? ' in depot ' + slot.number : ' in the place of #' + old.v.num), cost: swapPrice(m, old && old.v), day: m.upkeepEur + (slot ? PLAN.CAPITAL.freight.perSlot : old.d) });
    }
    return out;
  };
  const PR = src.sitePrices || {}, name = g => g[0].toUpperCase() + g.slice(1).replace(/_/g, ' '), sellers = w.routes.flatMap(r => r.stops.filter(s => s.actions.includes('sell')).map(s => ({ s, r })));
  const price = (s, g) => { const p = s.offer && s.offer[g] ? s.offer[g] : PR[stopKey(s)] && PR[stopKey(s)][g]; return ok(p) ? p : ok((src.prices || {})[name(g)]) ? src.prices[name(g)] : null; };
  // buyers we already drive to: their place is known, what they pay for a good they did not buy so far is not
  const sellAt = (b, g) => { const c = new Map(); for (const { s, r } of sellers) if (r.goods.includes(g) || (PR[stopKey(s)] || {})[g]) c.set(stopKey(s), { pos: s.pos, label: s.label, site: s.site, siteType: s.siteType, load: [], unload: [], sell: true });  const at = w.buildings.filter(q => q.pos && km(q.pos, b.pos) < 1).map(q => label(q.key)), seen = ((src.sites || {})[g] || []).filter(x => at.includes(x.from) && !x.inUse && (src.now - x.at) < 864e5 * 2).sort((x, y) => (y.price - y.km * 0.12) - (x.price - x.km * 0.12) || (x.name < y.name ? -1 : 1)).slice(0, 2);
  // a buyer seen in the game's list but never driven to: how far it is is known, not in which direction
  for (const x of seen) { const t = { pos: [b.pos[0] + x.km / (111 * Math.cos(b.pos[1] * Math.PI / 180)), b.pos[1]], label: x.name, site: x.name, siteType: 'seen', load: [], unload: [], sell: true, offer: { [g]: x.price } }; c.set(stopKey(t), t); }
  const all = ((src.sites || {})[g] || []).filter(x => x.price > 0), mid = f => { const l = all.map(f).sort((x, y) => x - y); return l[l.length >> 1]; };
  if (all.length >= 5 && ![...c.values()].some(t => km(t.pos, b.pos) < 12)) { const t = { pos: [b.pos[0] + mid(x => x.km) / (111 * Math.cos(b.pos[1] * Math.PI / 180)), b.pos[1]], label: 'a buyer to be found near ' + label(b.key), site: 'any near ' + b.key, siteType: 'seen', load: [], unload: [], sell: true, offer: { [g]: mid(x => x.price) } }; c.set(stopKey(t), t); }
  return [...c.values()].map(t => ({ t, v: (price(t, g) || 0) - km(b.pos, t.pos) * 0.12 })).sort((x, y) => y.v - x.v || (stopKey(x.t) < stopKey(y.t) ? -1 : 1)).map(x => x.t); };
  const unlock = (b, node) => { if (!b.tree || b.tree.problem) return null; const got = b.tree.nodes.find(n => n.id === node); if (!got) return null; if (got.rank > 0) return { cost: 0, steps: [] }; const p = PLAN.skillPaths(b.tree).paths.find(q => q.steps[q.steps.length - 1].id === node); return p ? { cost: sum(p.steps, s => s.cost), steps: p.steps } : null; };
  // what the buyers read so far take of a good: used for a buyer that was not read, and named as an assumption
  const usual = { ...(facts.buyersTake || {}) }, readAny = new Set(); for (const q of Object.values(src.buyers || {})) for (const [g, x] of Object.entries(q.goods)) if (x.perHour > 0) { usual[g] = readAny.has(g) ? Math.min(usual[g], x.perHour) : x.perHour; readAny.add(g); }
  // a good no buyer was read for: the least any buyer of that kind of cargo takes, never without a limit
  const least = {}; for (const [g, x] of Object.entries(usual)) { const c = cargo[g]; least[c] = Math.min(least[c] || Infinity, x); } const any = Math.min(...Object.values(least)); for (const g of Object.keys(cargo)) if (!usual[g] && ok(least[cargo[g]] || any)) usual[g] = least[cargo[g]] || any;
  const ages = Object.entries(src.ages || {}).filter(([, h]) => !(ok(h) && h <= OPT.hoursStale)).map(([k, h]) => k + (ok(h) ? ' are ' + Math.round(h) + ' h old' : ': age unknown'));
  return { recent: src.recent || [], now: src.now, find, daily, types: w.types, buyers: { ...(src.buyers || {}), ...Object.fromEntries(Object.entries(src.sites || {}).flatMap(([g, l]) => l.filter(x => ok(x.perHour)).map(x => [PLAN.sellKey({ site: x.name, label: x.name, siteType: 'seen', pos: null }), { at: x.at, goods: { [g]: { perHour: x.perHour } } }]))) }, usual, sizeOf: n => sizeOf(n), hauls, price, pool, sellAt, unlock, laps: src.laps !== undefined ? src.laps : lapModel({ routes: w.routes, buildings: w.buildings, vehicles }), perKm: n => { const v = find(n), m = v && (v.perKm ? v : model(v)); return (m ? m.perKm : 0.85) * wear; }, rate: src.money && src.money.rate > 0 ? src.money.rate : PLAN.FINANCE.rate, capital: src.capital === undefined ? Math.max(0, (src.money || {}).cash || 0) + Math.max(0, (src.money || {}).loan || 0) : src.capital, reachKm: 25, build: facts.build || {}, anyBuild: facts.anyBuild || null, countOf: t => w.buildings.filter(b => b.type === t).length, stale: ages, wear, spacingKm: facts.spacingKm || 5.67 };
}
function lapModel({ routes, buildings, vehicles }) {
  const byNum = new Map(vehicles.map(v => [v.num, v])), rows = [];
  for (const r of routes) {
    if (r.kind === 'passenger' || r.mode !== 'loop' || r.stops.length !== 2 || !r.lapSec || r.stops.some(s => !s.pos) || !r.vehicles.length) continue;
    const size = PLAN.sizeOf(byNum.get(r.vehicles[0]) || {}); if (!size) continue;
    rows.push({ h: 2 * (300 + 20 * size), d: 2 * km(r.stops[0].pos, r.stops[1].pos) * OPT.detour, lap: r.lapSec });
  }
  if (rows.length < 4) return null;
  const s = (f) => sum(rows, f), hh = s(x => x.h * x.h), dd = s(x => x.d * x.d), hd = s(x => x.h * x.d), hl = s(x => x.h * x.lap), dl = s(x => x.d * x.lap), det = hh * dd - hd * hd;
  if (!(Math.abs(det) > 1e-9)) return null;
  const a = (hl * dd - dl * hd) / det, b = (dl * hh - hl * hd) / det;
  if (!(a > 0) || !(b > 0)) return null;
  return { handling: a, secPerKm: b, routes: rows.length, error: sum(rows, x => Math.abs(a * x.h + b * x.d - x.lap) / x.lap) / rows.length, lap: (kmOneWay, size, empty = 0) => a * 2 * (300 + 20 * size) + b * 2 * (kmOneWay + empty) * OPT.detour };
}
function siteFor(type, w, target, facts) {
  if (!target) return null;
  const same = w.buildings.filter(b => b.type === type.type && b.pos).map(b => b.pos), gap = facts.spacingKm, fits = p => same.every(q => km(p, q) >= gap);
  let best = null;
  for (let r = 0.2; r <= 15; r += 0.2) { for (let a = 0; a < 24; a++) { const t = a * Math.PI / 12, p = [target[0] + r * Math.cos(t) / (111 * Math.cos(target[1] * Math.PI / 180)), target[1] + r * Math.sin(t) / 111]; if (fits(p)) { best = { pos: p, km: r }; break; } } if (best) break; }
  return best;
}
// ---------------------------------------------------------------- E. from a package to operations, and what starts now
// the difference between two companies as plain operations; one executor per kind carries them out
function opsOf(a, b, ctx) {
  const A = new Map(a.buildings.map(x => [x.key, x])), R = new Map(a.routes.map(x => [x.id, x])), out = [], steps = b.steps.slice(a.steps.length), moved = new Set();
  for (const s of steps) if (s.learn) out.push({ op: 'skill', key: s.learn.key, steps: s.learn.steps });
  for (const x of b.buildings) {
    const o = A.get(x.key); if (o === x) continue;
    if (!o) { out.push({ op: 'build', key: x.key, type: x.type, pos: x.pos, recipe: x.recipe.id, cost: (ctx.build[x.type] || ctx.anyBuild || {}).costEur || 0 }); if (x.level > 1) out.push({ op: 'upgrade', key: x.key, level: x.level, cost: null }); continue; }
    if (x.level !== o.level) out.push({ op: 'upgrade', key: x.key, level: x.level, cost: o.next ? o.next.costEur : null });
    if (x.pos && String(x.pos) !== String(o.pos)) moved.add(x.key);
    if (x.recipe.id !== o.recipe.id) out.push({ op: 'recipe', key: x.key, from: o.recipe.id, to: x.recipe.id });
  }
  const bought = n => { const v = ctx.find(n); return { op: 'truck', name: v.name, model: v.model, trailer: v.trailer ? v.trailer.body : null, depot: v.depot, replaces: v.replaces, cost: v.price, ref: n }; };
  // the game moves a building only when no route serves it: its routes are taken away, it moves, they are set up again as they shall be
  // the good that brings the most money comes first: the editor looks for its buyer by that one, not by leftovers on the same truck
  const main = (x, cfg) => { const v = g => sum(((cfg.sim || {}).sales || []).filter(q => q.route === x.id && q.good === g), q => q.perHour * q.price); return x.goods.slice().sort((p, q) => v(q) - v(p)); };
  const stopsOut = (x, st, cfg = a) => st.map(s => s.sell ? { ...s, prices: Object.fromEntries(main(x, cfg).map(g => [g, ctx.price(s, g)]).filter(([, p]) => p > 0)) } : s), again = new Set(a.routes.filter(r => r.stops.some(s => moved.has(s.at))).map(r => r.id));
  for (const id of again) { const o = R.get(id); out.push({ op: 'dropRoute', id, depot: o.depot, goods: o.goods, stops: stopsOut(o, o.stops), vehicles: o.vehicles }); }
  for (const k of moved) out.push({ op: 'move', key: k, from: A.get(k).pos, to: b.buildings.find(x => x.key === k).pos, cost: OPT.moveEur });
  for (const x of b.routes) {
    if (again.has(x.id)) { for (const n of x.vehicles) if (n < 0) out.push(bought(n)); out.push({ op: 'route', id: null, depot: R.get(x.id).depot, goods: x.goods, lapMin: Math.round((lapOf(x, ctx) || 0) / 60), was: null, stops: stopsOut(x, x.stops, b), add: x.vehicles, remove: R.get(x.id).vehicles.filter(n => !x.vehicles.includes(n)), changed: true }); continue; }
    const o = R.get(x.id), was = o ? o.vehicles : []; if (o === x || (o && same(o.stops, x.stops) && String(was) === String(x.vehicles))) continue;
    const add = x.vehicles.filter(n => !was.includes(n)); for (const n of add) if (n < 0) out.push(bought(n));
    out.push({ op: 'route', id: o ? x.id : null, depot: o ? o.depot : null, goods: x.goods, lapMin: Math.round((lapOf(x, ctx) || 0) / 60), was: o ? stopsOut(o, o.stops) : null, stops: stopsOut(x, x.stops, b), add, remove: was.filter(n => !x.vehicles.includes(n)), changed: !o || !same(o.stops, x.stops) });
  }
  return out;
}
// what an operation touches: while one of them is on hold (an experiment is being measured), it waits
// what identifies a step, whatever words describe it
const failKey = ops => ops.map(o => o.op + ' ' + (o.key || (/^(buses|line|dropLine|bus|stop)$/.test(o.op) ? (o.from || '') + '>' + (o.to || o.like || o.number || o.line || '') : '') || (o.op === 'route' ? o.id || 'new ' + o.stops.map(s => s.at || s.label).join('>') : o.replaces ? '#' + o.replaces : 'D' + o.depot))).sort().join(' + ');
const keysOf = ops => uniq(ops.flatMap(o => /^(buses|line|dropLine|bus|stop)$/.test(o.op) ? [o.from, o.to, o.like, o.number, o.line].filter(n => n > 0).map(n => 'line ' + n) : o.op === 'dropRoute' && o.stops ? ['route ' + o.id].concat(o.stops.map(s => s.at), o.vehicles.map(n => 'truck ' + n)) : o.op === 'route' ? [o.id ? 'route ' + o.id : ''].concat(o.stops.map(s => s.at), (o.was || []).map(s => s.at), o.add.concat(o.remove).filter(n => n > 0).map(n => 'truck ' + n)) : o.op === 'truck' ? [o.replaces ? 'truck ' + o.replaces : ''] : [o.key || '']).filter(Boolean));

// the planner's input from what the page has loaded and what the script remembers. st = { probes, prices, buyers, earnings, usage, trees, bank }
function engineInput(w, st, now, facts) {
  const cat = w.buildings, raw = w.depots.depots, trees = st.trees || {}, sites = {}, sitePrices = {};
  const depots = raw.map(d => ({ ...d, vehicles: (d.vehicles || []).map(v => { const at = (st.swapped || {})[v.num]; return at && now - at < 7 * 864e5 ? { ...v, changedAt: at } : v; }) })), buildings = cat.buildings.map(b => ({ ...b, tree: trees[b.id] || null })), routes = w.routes.routes;
  // a buyer in a list is the one a route drives to when the name fits and it lies as far from the building as listed (the list shows the straight distance, to 0.1 km): two shops of a chain in one town are two buyers
  const where = new Map(buildings.map(b => [label(b.key), b.pos])), ours = routes.flatMap(r => r.stops.filter(s => s.actions.includes('sell') && s.pos)), isIt = (x, from, s) => { const p = where.get(from), near = p && Math.abs(km(p, s.pos) - x.km) <= 0.15; return s.site ? x.name.toLowerCase() === (s.site + ', ' + s.label).toLowerCase() && (!p || near) : !!near && PLAN.placeGrade(x.name, s) !== 'no'; };
  for (const [from, p] of Object.entries(st.probes || {})) for (const s of p.list || []) for (const [g, price] of Object.entries(s.prices || {})) { const id = g.toLowerCase().replace(/ /g, '_'); (sites[id] = sites[id] || []).push({ label: s.name + ' (' + s.km + ' km from ' + from + ')', km: s.km, price, at: p.at, name: s.name, from, inUse: ours.some(q => isIt(s, from, q)) || undefined }); }
  for (const s of ours) { const k = PLAN.sellKey(s), sold = (st.soldAt || {})[k]; if (sold) sitePrices[k] = { ...sold.prices }; }
  for (const s of ours) for (const [g, l] of Object.entries(sites)) { const x = l.filter(q => isIt(q, q.from, s)).sort((p, q) => q.at - p.at)[0], k = PLAN.sellKey(s); if (x && !(sitePrices[k] || {})[g]) sitePrices[k] = { ...sitePrices[k], [g]: x.price }; }
  // how much of a truck's contract work others of its kind would do: the share of time they stand idle
  const takeOver = {}, share = {}; for (const v of depots.flatMap(d => d.vehicles)) { const u = ((st.usage || {}).v || {})[v.num]; if (!u) continue; const k = kindName(v), x = share[k] = share[k] || { idle: 0, job: 0 }; x.idle += u.idle || 0; x.job += u.job || 0; } for (const [k, x] of Object.entries(share)) if (x.idle + x.job > 600) takeOver[k] = x.idle / (x.idle + x.job);
  const bank = st.bank || {}, day = ((st.earnings || {}).pnl || {}).yesterday || {};
  return { world: { buildings, types: cat.types, cargo: cat.cargo, routes, depots, company: w.company, stops: w.stops || null }, facts, now, prices: st.prices || {}, buyers: st.buyers || {}, sites, sitePrices, recent: (st.steps || []).filter(s => now - s.at < 864e5).flatMap(s => (s.ops || []).filter(o => o.op === 'recipe' || (o.op === 'route' && o.id && o.was)).concat((s.undo || []).filter(o => o.op === 'dropRoute' && o.id).map(o => ({ op: 'new', id: o.id })))), earnings: st.earnings || null, takeOver, ledger: st.ledger || [], lineChanged: st.lineChanged || {}, reserve: midnightNeed({ pnl: (st.earnings || {}).pnl, debt: bank.open || 0, rate: bank.rate || PLAN.FINANCE.rate, now, services: sum(serviceList(raw, routes, SERVICE.auto).filter(x => x.bus || x.cond < SERVICE.below), x => x.cost), ledger: st.ledger, at: (st.earnings || {}).at }),
    money: { cash: w.company.cash, loan: bank.available || 0, debt: bank.open || 0, rate: bank.rate > 0 ? bank.rate : PLAN.FINANCE.rate, profit: day['Operating profit'] || 0 } };
}
// What comes in by itself, with the PC off: goods routes and buses run in the game. Learned from the books: between two readings the sales of the buildings less their and the goods routes' costs (all hours), and the profit of the lines (only the hours they drive).
// The lowest of the last three stretches counts, so a good day does not raise it. Contracts are left out: day jobs stop with the PC, night contracts pay after midnight.
const LINES = { from: 6, to: 22 };
function driveHours(a, b) { let h = 0; for (let t = a; t < b;) { const d = new Date(t), next = Math.min(b, new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime()); if (d.getHours() >= LINES.from && d.getHours() < LINES.to) h += (next - t) / 36e5; t = next; } return h; }
function offlineRates(ledger) {
  const l = (ledger || []).filter(x => x && x.r && x.b).slice(-6), out = [], grew = (a, z, f, keep) => z.filter(keep || (() => true)).reduce((n, x) => { const y = a.find(q => q[0] === x[0]); return y ? n + f(x) - f(y) : n; }, 0);
  for (let i = 1; i < l.length; i++) { const a = l[i - 1], z = l[i], all = (z.t - a.t) / 36e5, drive = driveHours(a.t, z.t); if (all < 2 || all > 40) continue;
    out.push({ goods: (grew(a.b, z.b, x => (x[1] || 0) - (x[2] || 0)) - grew(a.r, z.r, x => x[3] || 0, x => !x[1])) / all, bus: drive >= 1 ? grew(a.r, z.r, x => x[2] || 0, x => x[1]) / drive : null }); }
  const last = out.slice(-3), low = k => { const v = last.map(x => x[k]).filter(Number.isFinite); return v.length ? Math.max(0, Math.min(...v)) : 0; };
  return { goods: low('goods'), bus: low('bus'), n: last.length };
}
const offlineIncome = (ledger, from, to) => { const x = offlineRates(ledger); return x.goods * (to - from) / 36e5 + x.bus * driveHours(from, to); };
// What must be in the account at midnight, when the game books a day's interest (on the day's average debt), upkeep, the alliance share (a fixed share of the day's operating profit) and the automatic services ("when your balance covers it": without money they are left out and vehicles break down later), less what surely comes in until then with the PC off
// Vehicles that run by themselves (buses on lines, trucks on goods routes) wear out: below about 30 % they break down again and again. A repair brings one back to about 30 % only (63 repairs on Dec 22, the same bus up to five times), a service to 100 %.
// EUR a point by vehicle, read in the game's ledger (articulated: 25 is worked out from its repair price)
const SERVICE = { below: 40, auto: 50, risk: 30, point: { stoltra_stadtbus: 20, stoltra_gelenkbus: 25, stoltra_cityliner: 12.5, stoltra_cityliner_frost: 12.5, norrig_zugpferd: 30, grubner_schwerzug: 30, stoltra_kiesel: 20 }, repair: { solo_bus: 700, articulated_bus: 850 }, repairPerDay: 1.5, wearPerDay: 35 };
const serviceCost = v => Math.max(0, 100 - v.cond) * (SERVICE.point[v.model] || 25);
function serviceList(depots, routes, below = SERVICE.below) {
  const on = new Map(); for (const r of routes) if (!r.paused) for (const n of r.vehicles) if (r.kind === 'passenger' || r.mode === 'loop') on.set(n, r.number);
  return depots.flatMap(d => (d.vehicles || []).filter(v => (on.has(v.num) || d.mode === 'passenger') && v.cond < below && !v.inService).map(v => { const cost = serviceCost(v), rate = SERVICE.point[v.model] || 25, repair = SERVICE.repair[v.class] || rate * 34; return { num: v.num, id: v.id, model: v.model, cond: v.cond, home: !v.onJob, depot: d.number, bus: d.mode === 'passenger', route: on.get(v.num) || null, cost: Math.round(cost), netDay: Math.round(v.cond < SERVICE.risk + 5 ? repair * SERVICE.repairPerDay - rate * SERVICE.wearPerDay * 0.5 : 0) }; })).sort((a, b) => a.cond - b.cond);
}
function midnightNeed({ pnl, debt, rate, now, ledger, at, services = 0 }) {
  const p = pnl || {}, y = p.yesterday || {}, t = p.today || {}, most = k => Math.max(0, -(y[k] || 0), -(t[k] || 0)), d = new Date(now), end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(), income = Math.max(0, offlineIncome(ledger, now, end));
  const fresh = at && new Date(at).toDateString() === d.toDateString(), share = y['Operating profit'] > 0 && t.Alliance < 0 ? -t.Alliance / y['Operating profit'] : 0, earned = fresh && share ? share * (Math.max(0, t['Operating profit'] || 0) * Math.min(3, Math.max(1, (now - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / Math.max(36e5, at - new Date(d.getFullYear(), d.getMonth(), d.getDate())))) + income) : 0;
  const parts = { interest: debt * rate, upkeep: most('Upkeep'), alliance: Math.max(most('Alliance') * (fresh && share ? 0 : 1), earned), service: Math.max(services, services ? 0 : most('Service')) }, bills = Object.values(parts).reduce((a, b) => a + b, 0), round = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  return { bills: Math.round(bills), income: Math.round(income), keep: Math.round(Math.max(5000, bills - income)), bare: Math.round(Math.max(5000, bills - parts.service - income)), parts: round(parts) };
}
// what one more truck of a kind earns: the weakest quarter of its kind today, since the best offers are taken already
function marginal(src, ctx) {
  const by = {}, pool = {}; for (const d of src.world.depots) if (d.mode === 'freight') for (const v of d.vehicles) { if (!src.world.routes.some(r => r.vehicles.includes(v.num))) pool[kindName(v)] = (pool[kindName(v)] || 0) + 1; if (v.reserved || v.changedAt || src.world.routes.some(r => r.vehicles.includes(v.num))) continue; const e = src.earnings && src.earnings.vehicles && src.earnings.vehicles.find(q => q.num === v.num), days = v.boughtAt && e ? Math.min(7, (src.earnings.at - v.boughtAt) / 864e5) : 0; if (e && days >= 2) (by[kindName(v)] = by[kindName(v)] || []).push(e.profit / days); }
  return Object.fromEntries(Object.entries(by).filter(([, l]) => l.length >= 2).map(([k, l]) => { l.sort((a, b) => a - b); const n = Math.max(1, Math.ceil(l.length / 4)); return [k, sum(l.slice(0, n), x => x) / n * Math.min(1, l.length / (pool[k] || l.length)) * (1 - ((src.takeOver || {})[k] || 0))]; }));   // a kind that stands idle half of the time gains only half from one more, as it loses only half with one less
}
const MODEL_CLASS = m => m.class;
function swapPrice(m, old) { return old && old.tractor && m.trailer && old.model === m.model && ok(m.trailerPrice) ? m.trailerPrice : m.price; }
// depot levels and trucks: places that stand empty, levels that park something better, weak trucks that give way to better ones
function fleetPackages(src, ctx) {
  const m = marginal(src, ctx), rate = ctx.rate, out = [], models = (src.facts.vehicles || []).map(x => ({ ...x, kind: freightKind(x.model) + (x.trailer ? '+' + x.trailer.body : '') })).filter(x => m[x.kind] > 0);
  const add = (what, ops, cost, net, hours, why) => { if (net > OPT.minGain) out.push({ what, ops, cost, netDay: Math.round(net), worth: Math.round((net + cost * rate) / rate * Math.pow(1 + rate, -hours / 24) - cost), waitH: hours, why }); };
  const truck = (x, depot, replaces) => ({ op: 'truck', name: x.name, model: x.model, trailer: x.trailer ? x.trailer.body : null, depot, replaces: replaces || null, cost: x.price });
  // every further truck of a kind shares the contracts with the ones there are; each is a step of its own, so that what the money allows is bought
  const free = k => src.world.depots.flatMap(d => d.vehicles || []).filter(v => kindName(v) === k && !src.world.routes.some(r => r.vehicles.includes(v.num))).length, nth = {};
  const next1 = (parks, room) => models.filter(x => parks.includes(MODEL_CLASS(x)) && (!x.trailer || room > 0)).map(x => ({ x, day: m[x.kind] * free(x.kind) / (free(x.kind) + (nth[x.kind] || 0) + 1) - x.price * rate })).sort((a, b) => b.day - a.day)[0];
  for (const d of src.world.depots.filter(q => q.mode === 'freight')) {
    const name = 'Depot ' + d.number; let room = d.trailerRoom, now = 0;
    for (let n = 1; n <= d.free; n++) { const b = next1(d.parks || [], room); if (!b || b.day <= OPT.minGain) break; nth[b.x.kind] = (nth[b.x.kind] || 0) + 1; if (b.x.trailer) room--; now += b.day; add('buy a ' + b.x.name + ' for free place ' + n + ' of ' + name, [truck(b.x, d.number)], b.x.price, b.day, 0, 'the weakest quarter of this kind earns ' + Math.round(m[b.x.kind]) + ' a day each, counted lower for every further one'); }
    if (d.next && !d.construction) { const places = d.next.slots - d.used, list = [], was = { ...nth }; let left = d.trailerRoom; for (let n = 0; n < places; n++) { const b = next1(d.next.parks || d.parks || [], left); if (!b || b.day <= 0) break; nth[b.x.kind] = (nth[b.x.kind] || 0) + 1; if (b.x.trailer) left--; list.push(b); } for (const k of Object.keys(nth)) nth[k] = was[k] || 0;
      if (list.length) { const price = sum(list, b => b.x.price), gain = sum(list, b => b.day) - now - (d.next.costEur || 0) * rate; add(name + ' to level ' + d.next.level + ', then ' + list.length + ' ' + uniq(list.map(b => b.x.name)).join(' and '), [{ op: 'depot', key: name, level: d.next.level, cost: d.next.costEur }].concat(list.map(b => truck(b.x, d.number))), d.next.costEur + price, gain, (d.next.minutes || 0) / 60, 'level ' + d.next.level + ' has ' + d.next.slots + ' places and parks ' + (d.next.parks || []).join(', ')); } }
  }
  // a weak truck gives way to a kind that earns more, in the same place
  const onRoute = new Set(src.world.routes.flatMap(r => r.vehicles)), weak = src.world.depots.filter(q => q.mode === 'freight').flatMap(d => d.vehicles.filter(v => !onRoute.has(v.num) && !v.reserved && !v.changedAt && v.boughtAt && src.now - v.boughtAt > 2 * 864e5).map(v => ({ v, d, day: ctx.daily(v.num) }))).filter(x => x.day !== null).sort((a, b) => a.day - b.day);
  const more = {}, have = k => src.world.depots.flatMap(d => d.vehicles || []).filter(v => kindName(v) === k && !onRoute.has(v.num)).length;
  for (const x of weak.slice(0, 12)) { const b0 = models.filter(q => (x.d.parks || []).includes(q.class) && (!q.trailer || x.d.trailerRoom + (x.v.trailer ? 1 : 0) > 0) && q.kind !== kindName(x.v)).map(q => ({ x: q, day: m[q.kind] * have(q.kind) / (have(q.kind) + (more[q.kind] || 0) + 1) - swapPrice(q, x.v) * rate })).sort((a, c) => c.day - a.day)[0], own = m[kindName(x.v)] || 0, b = b0 && b0.day > x.day + OPT.minGain && b0.day > own * OPT.kindEdge ? b0 : null; if (b) more[b.x.kind] = (more[b.x.kind] || 0) + 1; if (b) add('replace #' + x.v.num + ' (' + kindName(x.v) + ') with ' + b.x.name, [{ ...truck(b.x, x.d.number, x.v.num), was: kindName(x.v), cost: swapPrice(b.x, x.v) }], swapPrice(b.x, x.v), b.day - x.day, 0, '#' + x.v.num + ' adds ' + Math.round(x.day) + ' a day; the weakest quarter of ' + b.x.name + ' earns ' + Math.round(m[b.x.kind]) + ', counted lower for every further one'); }
  return out;
}
// ---- buses, on the same scale. A line's fares an hour come from the books (driving hours only). More places bring more fares in the measure the line is full: fares grow with (places after / places before) ^ fill.
// A line that is 63 % full gains most of what a bus carries, one that is 21 % full nearly nothing. Lines with the same stops are one corridor. Costs of a bus hour: the lowest stretch, so repairs do not count.
const BUSES = { places: { stoltra_stadtbus: 92, stoltra_gelenkbus: 145 }, dayH: 16, give: 0.4, twin: 0.8, twinFill: 0.5, same: 0.8, minH: 3, maxStops: 20, stopEur: 15000, bigger: { model: 'stoltra_gelenkbus', name: 'Gelenkbus', price: 22000, upkeepMore: 15 }, price: { stoltra_stadtbus: 15000, stoltra_gelenkbus: 22000 } };
const busPlaces = m => BUSES.places[m] || 92, firstRun = at => { const d = new Date(at); if (d.getHours() >= LINES.from) d.setDate(d.getDate() + 1); d.setHours(LINES.from, 0, 0, 0); return d.getTime(); };
// a changed line drives one whole day before it is changed again: until then its books say nothing about its new buses
const lineResting = (at, now) => !!at && now < firstRun(at) + 26 * 36e5;
// what a bus still brings (seen Dec 22: 3 days and 9,292 km old = 80.5 %, never below 15 %)
const busResale = (price, boughtAt, now) => price * (boughtAt ? Math.max(0.15, 1 - 0.065 * (now - boughtAt) / 864e5) : 0.15);
function lineRates(ledger, number) {
  const l = (ledger || []).filter(x => x && x.r), out = []; for (let i = 1; i < l.length; i++) { const a = l[i - 1].r.find(x => x[0] === number && x[1]), z = l[i].r.find(x => x[0] === number && x[1]), h = driveHours(l[i - 1].t, l[i].t); if (a && z && h >= BUSES.minH) out.push({ fares: (z[2] + z[3] - a[2] - a[3]) / h, cost: (z[3] - a[3]) / h, h }); }
  const last = out.slice(-2), H = sum(last, x => x.h); return out.length ? { fares: sum(last, x => x.fares * x.h) / H, cost: Math.min(...out.map(x => x.cost)) } : null;
}
function busPackages(src) {
  const depots = src.world.depots.filter(d => d.mode === 'passenger'), bus = new Map(depots.flatMap(d => d.vehicles.map(v => [v.num, { ...v, depot: d.number }]))), fills = new Map(((src.earnings || {}).routes || []).filter(x => x.bus).map(x => [x.number, x.fill / 100])), out = [];
  const lines = src.world.routes.filter(x => x.kind === 'passenger' && !x.paused && x.vehicles.length).map(x => { const q = lineRates(src.ledger, x.number); return { n: x.number, depot: x.depot, nums: x.vehicles.filter(n => bus.has(n)), stops: x.stops.map(s => s.label), fill: Math.min(0.9, Math.max(0.1, fills.get(x.number) || 0)), known: !!q && fills.get(x.number) > 0, fares: q ? q.fares : 0, busH: q ? q.cost / x.vehicles.length : 0, rest: lineResting((src.lineChanged || {})[x.number], src.now) }; });
  const cap = nums => sum(nums, n => busPlaces(bus.get(n).model)), alike = (a, b) => a.stops.filter(s => b.stops.includes(s)).length >= BUSES.same * Math.max(a.stops.length, b.stops.length), group = l => lines.filter(x => x === l || alike(x, l));
  const change = (l, nums, sign) => { const g = group(l).filter(x => x.known); if (!g.length) return 0; const F = sum(g, x => x.fares), C = sum(g, x => cap(x.nums)), e = sum(g, x => x.fill * x.fares) / F, k = (C + sign * cap(nums)) / C; return k > 0 ? F * (Math.pow(k, e) - 1) : -F; };
  // the buses that go: those in the best state first, they drive the fuller line
  const pick = (l, k) => l.nums.slice().sort((a, b) => bus.get(b).cond - bus.get(a).cond || a - b).slice(0, k), most = l => Math.min(l.nums.length - 1, Math.max(1, Math.floor(l.nums.length * BUSES.give)));
  const put = (what, op, day, why) => { if (day > OPT.minGain * 4) out.push({ what, ops: [op], cost: 0, netDay: Math.round(day), worth: Math.round(day / 0.015), waitH: 0, why }); }, pct = l => Math.round(l.fill * 100) + ' % full, EUR ' + Math.round(l.fares / l.nums.length) + ' fares a bus hour';
  for (const to of lines) for (const from of lines) if (to !== from && to.known && from.known && !to.rest && !from.rest && !alike(to, from)) {
    let best = null; const own = to.depot === from.depot; if (!own && (to.fill < BUSES.twinFill || lines.some(x => x !== to && x.depot === from.depot && alike(x, to)))) continue;
    for (let k = own ? 1 : 2; k <= most(from); k++) { const nums = pick(from, k), day = BUSES.dayH * (change(to, nums, 1) * (own ? 1 : BUSES.twin) + change(from, nums, -1) + k * (from.busH - to.busH)); if (!best || day > best.day) best = { k, nums, day }; }
    if (!best) continue; const cost = Math.round(BUSES.dayH * best.k * (to.busH - from.busH)), why = 'line ' + to.n + ' is ' + pct(to) + '; line ' + from.n + ' ' + pct(from);
    if (own) put('move ' + best.k + ' buses from line ' + from.n + ' to line ' + to.n + ' (' + best.nums.map(n => '#' + n).join(', ') + ')', { op: 'buses', from: from.n, to: to.n, nums: best.nums, costDay: cost }, best.day, why);
    else put('new line on the stops of line ' + to.n + ' from bus depot ' + from.depot + ' with ' + best.k + ' buses of line ' + from.n + ' (' + best.nums.map(n => '#' + n).join(', ') + ')', { op: 'line', like: to.n, from: from.n, depot: from.depot, stops: to.stops, nums: best.nums, costDay: cost }, best.day, why);
  }
  // the bus depots are full and at their last level: more places only come with a bigger bus in the place of a small one, the most worn first (its service is saved)
  const big = BUSES.bigger, rate = src.money ? src.money.rate || 0.015 : 0.015;
  for (const l of lines) if (l.known && !l.rest) {
    const old = l.nums.map(n => bus.get(n)).filter(v => busPlaces(v.model) < BUSES.places[big.model]).map(v => ({ ...v, net: Math.round(big.price - busResale(BUSES.price[v.model] || 0, v.boughtAt, src.now)) })).sort((a, b) => (a.net - serviceCost(a)) - (b.net - serviceCost(b)) || a.num - b.num)[0];
    if (old) { const more = BUSES.places[big.model] - busPlaces(old.model), g = group(l).filter(x => x.known), F = sum(g, x => x.fares), C = sum(g, x => cap(x.nums)), e = sum(g, x => x.fill * x.fares) / F, day = BUSES.dayH * F * (Math.pow((C + more) / C, e) - 1) - big.upkeepMore - old.net * rate; if (day > OPT.minGain) out.push({ what: 'line ' + l.n + ': ' + big.name + ' in the place of #' + old.num + ' (' + Math.round(old.cond) + ' %)', ops: [{ op: 'bus', line: l.n, depot: l.depot, replaces: old.num, was: old.model, model: big.model, name: big.name, price: big.price, cost: old.net }], cost: old.net, netDay: Math.round(day), worth: Math.round(day / rate), waitH: 0, why: '+' + more + ' places on a line that is ' + pct(l) + '; EUR ' + big.price + ' less the sale of the old bus; its service of EUR ' + Math.round(serviceCost(old)) + ' is saved too' }); }
    // one more stop: the average stop of the line, as far as its buses still have room, half for the riders it takes from its neighbours
    if (l.stops.length < BUSES.maxStops && l.stops.length) { const day = BUSES.dayH * l.fares / l.stops.length * (1 - l.fill) * 0.5 - 20 - BUSES.stopEur * rate; if (day > OPT.minGain) out.push({ what: 'line ' + l.n + ': stop ' + (l.stops.length + 1) + ' of ' + BUSES.maxStops, ops: [{ op: 'stop', line: l.n, cost: BUSES.stopEur }], cost: BUSES.stopEur, netDay: Math.round(day), worth: Math.round(day / rate), waitH: 0, why: 'an average stop of the line brings EUR ' + Math.round(BUSES.dayH * l.fares / l.stops.length) + ' fares a day; half is counted, and only the room its buses have' }); }
  }
  return out;
}
const isBusOp = o => /^(buses|line|dropLine)$/.test(o.op), linesOf = ops => [...new Set(ops.flatMap(o => [o.from, o.to, o.like, o.number]).filter(n => n > 0))];
// Forecast against measured. A reading of the ledger holds the game's all-time totals, so two readings give exactly what happened between them, browser open or not.
// A step is judged on the buildings and routes it belongs to: a day before it against a day after its works are finished. Several steps on the same buildings share the result by their forecasts
const JUDGE = { beforeH: 12, afterH: 23, prior: 10000, min: 0.3, max: 1.3, loss: 500 };
function chainOf(keys, routes) {
  const out = new Set(keys); for (let n = -1; n !== out.size;) { n = out.size; for (const r of routes) { const l = r.stops.map(s => s.at || s.label).filter(k => /^[a-z_]+ \d+$/.test(k || '')); if (out.has('route ' + r.number) || l.some(k => out.has(k))) { out.add('route ' + r.number); l.forEach(k => out.add(k)); } } } return out;
}
function netBetween(a, z, keys) {
  const key = n => String(n).toLowerCase().replace(/ (?=.* )/g, '_'), days = (z.t - a.t) / 864e5, of = (l, id) => new Map((l || []).map(x => [id(x), x])), b0 = of(a.b, x => key(x[0])), r0 = of(a.r, x => 'route ' + x[0]); let net = 0;
  for (const x of z.b || []) if (keys.has(key(x[0]))) { const o = b0.get(key(x[0])) || [0, 0, 0]; net += x[1] - o[1] - (x[2] - o[2]); }
  for (const x of z.r || []) if (!x[1] && keys.has('route ' + x[0])) { const o = r0.get('route ' + x[0]) || [0, 0, 0, 0]; net -= Math.max(0, x[3] - o[3]); }
  return net / days;
}
// steps = what was done with its forecast; returns the judged ones and the correction per kind of step
function judge(steps, ledger, routes, now) {
  const L = (ledger || []).filter(x => (x.b || []).length).sort((a, b) => a.t - b.t), done = [];
  for (const s of steps) {
    if (s.verdict || !s.at || s.undone) continue; const ready = Math.max(s.at, s.ready || 0), only = s.ops.every(o => o.op === 'truck');
    if (only) { const last = (ledger || []).filter(x => x.v).pop(), n = s.truck, age = last ? (last.t - s.at) / 864e5 : 0; if (!n || s.before === undefined || age < (s.fresh ? 2 : 7) || last.v[n] === undefined) continue; const gain = Math.round(last.v[n] / Math.min(7, age) - s.before); done.push({ step: s, measured: gain, forecast: s.netDay, others: 0 }); continue; }
    if (s.ops.every(isBusOp)) {
      const R = (ledger || []).filter(x => x && x.r), nums = new Set(linesOf(s.ops).concat(s.made || [])), run = firstRun(s.at), z = R.find(x => x.t >= run - 9 * 36e5 && x.t <= run + 36e5) || R.find(x => x.t > s.at), e = z && R.find(x => driveHours(z.t, x.t) >= 14), pre = R.filter(x => x.t <= s.at), b = pre[pre.length - 1], a = b && pre.filter(x => driveHours(x.t, b.t) >= 8).pop(); if (!e || !a) continue;
      const fares = (p, q) => { let n = 0; for (const x of q.r) if (x[1] && nums.has(x[0])) { const o = p.r.find(y => y[0] === x[0]) || [0, 1, 0, 0]; n += x[2] + x[3] - o[2] - o[3]; } return n / driveHours(p.t, q.t) * BUSES.dayH; };
      const mates = steps.filter(q => q !== s && !q.undone && q.ops.every(isBusOp) && Math.abs(q.at - s.at) < 12 * 36e5 && linesOf(q.ops).some(n => nums.has(n))); for (const q of mates) for (const n of linesOf(q.ops).concat(q.made || [])) nums.add(n);
      const all = [s].concat(mates), got = fares(z, e) - fares(a, b) - sum(all, q => sum(q.ops, o => o.costDay || 0)); done.push({ step: s, measured: Math.round(got * s.netDay / sum(all, q => q.netDay)), forecast: s.netDay, others: mates.length }); continue; }
    const z = L.find(x => x.t >= ready), e = z && L.find(x => x.t - z.t >= JUDGE.afterH * 36e5), pre = L.filter(x => x.t <= s.at), b = pre[pre.length - 1], a = b && pre.filter(x => b.t - x.t >= JUDGE.beforeH * 36e5).pop(); if (!e || !a) continue;
    const keys = chainOf(keysOf(s.ops).filter(k => !/^truck /.test(k)), routes), mates = steps.filter(q => q.at >= b.t && Math.max(q.at, q.ready || 0) <= z.t && !q.undone && keysOf(q.ops).some(k => keys.has(k)));
    const hope = q => q.netDay + (q.taken || 0), want = sum(mates.concat(mates.includes(s) ? [] : s), hope), got = netBetween(z, e, keys) - netBetween(a, b, keys);
    done.push({ step: s, measured: Math.round((want > 0 ? got * hope(s) / want : got) - (s.taken || 0)), forecast: s.netDay, others: mates.length - 1 });
  }
  const all = steps.filter(s => s.verdict && !s.partial && s.verdict.measured !== undefined && now - s.at < 30 * 864e5).map(s => ({ op: s.ops[0].op, m: s.verdict.measured, f: s.netDay })).concat(done.filter(d => !d.step.partial).map(d => ({ op: d.step.ops[0].op, m: d.measured, f: d.forecast }))), factor = {};
  for (const op of uniq(all.map(x => x.op))) { const l = all.filter(x => x.op === op); factor[op] = +Math.min(JUDGE.max, Math.max(JUDGE.min, (JUDGE.prior + sum(l, x => x.m)) / (JUDGE.prior + sum(l, x => x.f)))).toFixed(2); }
  // taken back is only what can be: route and recipe changes that lose money, untouched since
  const undo = done.filter(d => d.measured < -JUDGE.loss && (d.step.undo || []).length && d.step.ops.every(o => o.op === 'route' || o.op === 'recipe' || o.op === 'skill' || isBusOp(o)) && !steps.some(q => q.at > d.step.at && keysOf(q.ops).some(k => keysOf(d.step.undo).includes(k)))).map(d => d.step);
  return { done, factor, undo };
}
// the list of what to do, best first, and what of it can start now. can = kinds of operations the script can carry out; holds = { key: until }; fails = { what: { n, at } }
// Works run beside each other and take hours, so of a package that is worth it the works start first, its routes follow
const WORKS = ['build', 'upgrade', 'depot'];
function agenda(src, plan, { can, holds = {}, fails = {}, factor = {}, under = [] }) {
  const ctx = plan.ctx, seen = new Set(), all = [];
  const put = (p, why) => { const id = p.what || p.steps.join(' + '); if (seen.has(id)) return; seen.add(id); all.push({ what: id, ops: p.ops, cost: p.cost, netDay: Math.round(p.netDay * (factor[(p.ops[0] || {}).op] || 1)), worth: p.worth, waitH: p.waitH || 0, why: why || p.why || [].concat(p.better.length ? 'better: ' + p.better.join('; ') : [], p.displaced.length ? 'worse: ' + p.displaced.join('; ') : [], p.assumptions.length ? 'assumed: ' + p.assumptions.slice(0, 3).join('; ') : []).join(' | ') }); };
  for (const p of plan.plan) put(p);
  // what the plan needs a truck for is not swapped for something else meanwhile
  const mine = new Set(plan.plan.flatMap(p => keysOf(p.ops)).filter(k => /^truck /.test(k)));
  for (const p of busPackages(src)) put(p);
  for (const p of fleetPackages(src, ctx)) if (!keysOf(p.ops).some(k => mine.has(k))) put(p);
  const rank = p => p.cost > 0 ? p.netDay / p.cost : Infinity; all.sort((a, b) => (b.netDay > 0) - (a.netDay > 0) || rank(b) - rank(a) || b.netDay - a.netDay);
  const today = new Set((src.recent || []).map(o => o.id ? 'route ' + o.id : o.key));
  let money = src.money.cash + src.money.loan - src.reserve.keep; const start = [], wait = [], taken = new Set(), held = k => holds[k] > src.now, failed = p => { const f = fails[failKey(p)]; return !f || src.now - f.at > 864e5 ? '' : f.n >= 3 ? 'failed three times, again tomorrow (' + f.why + ')' : src.now - f.at < 30 * 60000 ? 'failed, tried again after 30 min (' + f.why + ')' : ''; }, all1 = src.world.depots.flatMap(d => d.vehicles || []);
  // the truck that shall be replaced is out: one of the same kind that stands at home in the same depot goes in its place
  const onRoad = new Set(src.world.routes.flatMap(r => r.vehicles || [])), homeOf = n => src.world.depots.find(d => (d.vehicles || []).some(v => v.num === n)), standFor = (p, used) => {
    let q = p; for (const o of p.ops.filter(o => o.op === 'truck' && o.replaces)) { const v = all1.find(x => x.num === o.replaces); if (!v || !(v.onJob || v.inService)) continue; const hit = homeOf(v.num).vehicles.find(x => x.num !== v.num && kindName(x) === kindName(v) && !x.onJob && !x.inService && !x.reserved && !onRoad.has(x.num) && !used.has('truck ' + x.num) && !p.ops.some(z => z.replaces === x.num || (z.add || []).includes(x.num))); if (hit) q = { ...q, what: q.what.split('#' + v.num).join('#' + hit.num), ops: q.ops.map(z => z.op === 'truck' && z.replaces === v.num ? { ...z, replaces: hit.num } : z) }; } return q; };
  for (const p0 of all) {
    const p = Object.assign(p0, standFor(p0, new Set([...taken, ...mine])));
    const now = p.ops.filter(o => WORKS.includes(o.op)), rest = p.ops.filter(o => !WORKS.includes(o.op)), first = now.length ? now.filter(o => o.cost !== null) : rest, cost = sum(first, o => o.cost || 0), keys = keysOf(first), no = keys.filter(held), young = first.filter(o => o.op === 'route' || o.op === 'move').flatMap(o => o.op === 'move' ? [o.key] : o.stops.map(s => s.at)).map(k => src.world.buildings && src.world.buildings.find(b => b.key === k && b.construction && !(b.level > 0) && b.construction.dueAt > src.now + 5 * 60000)).filter(Boolean), away = first.filter(o => o.op === 'truck' && o.replaces).map(o => all1.find(v => v.num === o.replaces)).filter(v => v && (v.onJob || v.inService)), cannot = uniq(first.map(o => o.op).filter(k => !can.includes(k)));
    const fresh = p.netDay < OPT.again && keys.some(k => today.has(k));
    const why = !p.ops.length ? 'nothing to do' : no.length ? (no.some(k => under.includes(k)) ? 'part of a step under way: ' : 'on hold while an experiment is measured: ') + no.join(', ') : young.length ? 'waits until ' + label(young[0].key) + ' stands (' + new Date(young[0].construction.dueAt).toTimeString().slice(0, 5) + ')' : fresh ? 'changed today and measured first; a further change must bring EUR ' + OPT.again + ' a day' : away.length ? '#' + away[0].num + ' is ' + (away[0].inService ? 'in the workshop' : 'on a job') + ', starts when it is home' : failed(first) ? failed(first) : keys.some(k => taken.has(k)) ? 'a better step uses the same thing' : cannot.length ? 'the engine cannot do this yet: ' + cannot.join(', ') : cost > Math.max(0, money) ? 'needs EUR ' + Math.round(cost) + ', EUR ' + Math.round(Math.max(0, money)) + ' may be used' : null;
    // a better step that only waits for a truck to come home or a building to stand keeps its trucks and routes
    if (why && (young.length || away.length) && !no.length) keys.filter(k => /^(truck|route) /.test(k)).forEach(k => taken.add(k));
    // one that waits only for a step under way (minutes) keeps its money too, weaker purchases do not take it
    if (no.length && no.every(k => under.includes(k)) && p.netDay > 0 && cost <= money && !cannot.length && !young.length && !failed(first)) money -= cost;
    if (why) { wait.push({ ...p, wait: why }); continue; }
    money -= cost; keys.forEach(k => taken.add(k)); start.push({ ...p, first, later: now.length ? rest : [] });
  }
  const wanted = uniq(all.filter(p => p.netDay > 0).flatMap(p => p.ops).flatMap(o => o.op === 'route' ? (o.add || []).filter(n => n > 0) : o.op === 'truck' && o.replaces ? [o.replaces] : []));
  return { at: src.now, wanted, marginal: marginal(src, ctx), start, wait, ranking: all.slice(0, 15).map(p => ({ what: p.what, netDay: p.netDay, cost: p.cost, why: p.why, state: start.some(s => s.what === p.what) ? 'starts now' : (wait.find(x => x.what === p.what) || {}).wait })), money: { usable: Math.round(src.money.cash + src.money.loan - src.reserve.keep), reserve: src.reserve } };
}
return { takesBack, busPackages, lineRates, lineResting, firstRun, serviceList, SERVICE, judge, netBetween, chainOf, engineInput, midnightNeed, offlineRates, offlineIncome, marginal, fleetPackages, agenda, opsOf, keysOf, failKey, WORKS, OPT, baseline, simulate, changes, planCompany, searchPart, contextOf, share, termsOf, value, describe, replay, complete, lapModel, siteFor, kindName };
  }

  if (typeof document === 'undefined') { // Node (tests)
    module.exports = { PARSE, PLAN, ENGINE: engineModel(PLAN), FACTS, dur, money, txt, allowedCapital };
    return;
  }

  const early = [];
  const runtime = () => {

  if (window.__plaAdvisor) return;
  const S = { minSpare: 8, minCondition: 30, serviceBelow: 40, serviceEveryMin: 10, serviceMaxEur: 1500, serviceDays: 10, waitingSec: 60, settle: 0.25, pollMs: 60, lookEverySec: 15, maxReads: 8, plannerReads: 3, maxPerHour: 200, maxPerDay: 1e9 };
  const LS = 'plaAdvisor.';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch (e) { return d; } };
  const SAFETY_KEYS = ['accepted', 'nightAccepts', 'borrowedAt', 'moving', 'ops', 'away', 'capital', 'rigsBought', 'switched', 'trial', 'repaired'], faults = new Set();
  const save = (k, v) => {
    if (k === 'trial' && v) v.touched = Date.now();
    const ok = safeWrite(localStorage, LS + k, v);
    if (SAFETY_KEYS.includes(k)) {
      if (ok) faults.delete(k);
      else if (!faults.has(k)) { faults.add(k); log('!! Safety: cannot save "' + k + '" in this browser - no accepting, buying or route changes until it works'); }
    }
    return ok;
  };
  const storageOk = () => !faults.size && safeWrite(localStorage, LS + 'probe', Date.now());
  // v0.55.0: the operation records (see guarded()). Written and confirmed before a consequential click
  const opsLog = opsBook({ read: () => safeRead(localStorage, LS + 'ops'), write: t => save('ops', t), sync: () => syncHistory(), now: () => Date.now(), note: log });
  const asAbort = async run => { try { return await run(); } catch (e) { if (e instanceof Hold) throw new Abort(e.message); throw e; } };
  const openOps = kind => { try { return opsLog.open(kind); } catch (e) { return [{ kind: kind || 'buy', target: '?', stage: '?', id: 'damaged', params: {}, at: 0, check: { why: e.message } }]; } };
  const safetyNotes = () => [...faults].map(k => 'cannot save ' + k).concat(openOps().map(o => 'unfinished ' + o.kind + ' ' + o.target + ' (' + o.stage + (o.check ? ': ' + o.check.why : '') + ')'));

  // timers in a worker are not slowed down when the tab is in the background
  const clock = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'])));
  const timers = new Map(); let timerId = 0;
  clock.onmessage = e => { const r = timers.get(e.data); timers.delete(e.data); if (r) r(); };
  const sleep = ms => new Promise(r => { timers.set(++timerId, r); clock.postMessage([timerId, ms]); });
  const jitter = (a, b) => a + Math.random() * (b - a);
  async function waitFor(fn, timeout = 20000) {
    const t0 = Date.now();
    for (;;) { const v = fn(); if (v || Date.now() - t0 >= timeout) return v || null; await sleep(S.pollMs); }
  }
  // a fixed settle time after an action, short on purpose: whatever matters is then verified by waitFor/need (user, Dec 16: no waiting between clicks)
  const nap = ms => sleep(Math.max(30, Math.round(ms * S.settle)));
  // No pause between clicks any more (user, Dec 16 2026): every click waits for the game's own answer (waitFor/need after it), nothing else.
  // Every click is written to an audit trail (what it clicked, when) so the run can be checked afterwards: __plaAdvisor.clicks()
  Object.assign(GOODS, ...Object.entries(load('goods', {})).map(([g, u]) => GOODS[g] ? {} : { [g]: u }));   // goods learned from earlier recipes
  const learnedModels = () => load('models', {});
  const loadOf = model => LOAD[model] || ((learnedModels()[model] || {}).kind && !/tractor/i.test(learnedModels()[model].kind) ? learnedModels()[model].load : 0) || 0;
  // which cargo unit a truck model carries: the table, else what the shop taught (vans, reefers, new tractors with their trailers)
  function unitOfModel(name) {
    if (VEHICLES[name]) return VEHICLES[name];
    const m = learnedModels()[name];
    if (!m || /bus/i.test(name)) return null;
    if (m.unit === 't' || m.unit === 'pallets') return m.unit;
    return /tractor/i.test(m.kind || '') || /Schwerzug|Zugpferd/.test(name) ? 't' : null;
  }
  const weightOfModel = name => WEIGHT[name] || (/tractor/i.test((learnedModels()[name] || {}).kind || '') ? 3 : Math.max(1, Math.round(loadOf(name) / (CARGO[unitOfModel(name)] || { size: 10 }).size)));
  // what the game said about each cargo kind it has offered: which vehicles may carry it, how much each takes (learned from the game's own vehicle answers)
  const catsOf = () => load('cats', {});
  function learnCat(o, info) {
    if (!info || !info.all || !info.all.length) return;
    const cats = catsOf(), fresh = !cats[o.cargo];
    cats[o.cargo] = { unit: o.unit, able: info.all.filter(x => x.ok).map(x => x.num), cap: Object.fromEntries(info.all.filter(x => x.ok).map(x => [x.num, x.cap])), seen: info.all.map(x => x.num), at: Date.now() };
    save('cats', cats);
    if (fresh) log('Jobs: new cargo kind ' + o.cargo + ' (' + o.unit + '): ' + cats[o.cargo].able.length + ' vehicle(s) may carry it');
  }
  // can the free trucks carry this offer at all? From the game's last answer for this cargo kind; unknown or stale: yes, look (the look teaches it)
  function freeCarry(o, free) {
    const c = catsOf()[o.cargo];
    if (!c || !free.nums || Date.now() - c.at > 20 * 60000 || free.nums.some(n => !c.seen.includes(n))) return true;
    const caps = free.nums.filter(n => c.able.includes(n)).map(n => c.cap[n] || 0).sort((a, b) => b - a);
    return caps.slice(0, CARGO[o.unit].maxTrucks).reduce((n, x) => n + x, 0) >= o.units;
  }
  // every shop visit teaches the script the models, classes, loads and prices that exist now (new trucks show up here first)
  function learnShop(shop) {
    const known = learnedModels(), fresh = [];
    for (const m of shop.models) { if (!known[m.name]) fresh.push(m.name); known[m.name] = { kind: m.kind, load: m.load, unit: m.unit, price: m.price, seen: Date.now() }; }
    save('models', known);
    refreshRigs(known);
    return fresh;
  }
  // rig prices and sizes follow the shop (a price change or a better model shows up here first)
  function refreshRigs(known) {
    for (const r of Object.values(RIGS)) {
      const t = known[r.tractor], tr = r.trailer && known[r.trailer];
      if (t && t.price) r.tractorPrice = t.price;
      if (tr && tr.price) r.trailerPrice = tr.price;
      if (r.trailer ? tr && tr.load : t && t.load) r.size = r.trailer ? tr.load : t.load;
      r.cost = r.tractorPrice + (r.trailer ? r.trailerPrice : 0);
    }
  }
  refreshRigs(learnedModels());
  const clickLog = [];
  const audit = (kind, el) => { clickLog.push({ t: Date.now(), kind, text: String(el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) }); if (clickLog.length > 300) clickLog.shift(); };
  async function click(find, server = true) {
    const el = find(); if (!el || el.disabled) return false;
    // never, whatever went wrong above: ending contracts, spending coins, selling, buying, upgrading
    if (forbidden(el.textContent)) return false;
    audit('click', el);
    el.click();
    if (!server) await nap(300);
    return true;
  }

  // ---------------------------------------------------------------- reading the page
  const panel = () => [...document.querySelectorAll('[role=tabpanel]')].find(e => e.offsetParent !== null);
  const onContracts = () => { const p = panel(); return !!p && /CONTRACT OFFERS/i.test(p.innerText); };
  // The footer number includes buses, so open its list (screen only, no server request) and count the trucks.
  let idle = { pallets: 0, t: 0, nums: [] };
  async function idleTrucks() {
    const button = () => [...document.querySelectorAll('button')].find(b => /\d+\s+vehicles?\s+free for a job/i.test(txt(b)));
    const b = button();
    if (!b || /^0\s/.test(txt(b))) return idle = Object.assign(idleByUnit([]), { nums: [], known: !!b });
    const due = load('due', []);
    // the game shows the free vehicles in a floating card (not inside the footer button's parent since Dec 17): read that card first, the old place as a fallback
    const names = () => {
      const card = [...document.querySelectorAll('li')].filter(li => /#\d+/.test(txt(li)) && li.closest('[class*="animate-print"]'));
      const at = button(), old = at && at.parentElement ? [...at.parentElement.querySelectorAll('li')] : [];   // the page may be redrawing: no button for a moment
      return (card.length ? card : old).map(txt);
    };
    const opened = b.getAttribute('aria-expanded') !== 'true';
    if (opened) b.click();
    const list = await waitFor(() => names().length && names(), 3000);
    if (opened && button().getAttribute('aria-expanded') === 'true') button().click();
    return idle = Object.assign(idleByUnit(list || [], due, unitOfModel, weightOfModel), { nums: idleNums(list || [], due), known: !!(list && list.length) });
  }
  const offerItems = () => {
    const p = panel(); if (!p) return [];
    return [...p.querySelectorAll('li')].filter(li => li.querySelector('button') && /deliver within/i.test(li.innerText) && !/Waiting for a vehicle|Under way/i.test(li.innerText));
  };
  const rowOfOffer = li => PARSE.offer(txt(li.querySelector('button')));
  const findOffer = o => offerItems().find(li => { const r = rowOfOffer(li); return !!r && r.key === o.key; });
  // a cargo filter left on would hide jobs: every cargo chip (General cargo, Refrigerated, Bulk, Liquid, Container, Heavy / oversize)
  // in the offers, your contracts and the recurring lists is switched off, so nothing is filtered out
  const cargoChips = title => { const p = panel(); return !p ? [] : [...p.querySelectorAll('button[aria-pressed]')].filter(b => {
    if (!/^(General cargo|Refrigerated|Bulk|Liquid|Container|Heavy \/ oversize)\s*\d+$/.test(txt(b))) return false;
    let e = b; while (e && !e.querySelector('h2')) e = e.parentElement;
    return !!e && title.test(txt(e.querySelector('h2')));
  }); };
  async function showCargo() {
    for (const title of [/^CONTRACT OFFERS/i, /^YOUR CONTRACTS/i, /^RECURRING OFFERS/i, /^RECURRING CONTRACTS/i]) {
      const pressed = () => cargoChips(title).find(b => b.getAttribute('aria-pressed') === 'true') || null;
      for (let n = 0; n < 8 && pressed(); n++) await click(pressed, false);
    }
  }
  const jobItems = () => [...(panel() || document).querySelectorAll('li')];
  const waitingJobs = () => jobItems().filter(l => /Waiting for a vehicle/i.test(l.innerText) && !/Follow-up, after/i.test(l.innerText));
  const pickers = () => jobItems().filter(l => /Which vehicles\?/i.test(l.innerText));
  const jobItem = (o, re) => jobItems().find(l => re.test(l.innerText) && PARSE.sameJob(txt(l), o));
  const buttonIn = (el, re) => el && [...el.querySelectorAll('button')].find(b => re.test(txt(b)));
  const boxes = p => p ? [...p.querySelectorAll('input[type=checkbox]')] : [];
  const rowOf = cb => { let e = cb; while (!/Condition\s+\d+%/.test(txt(e)) && e.parentElement && e.parentElement.querySelectorAll('input[type=checkbox]').length === 1) e = e.parentElement; return e; };
  const below = (cb, limit) => { const c = PARSE.condition(txt(rowOf(cb))); return c !== null && c < limit; };
  const worn = cb => below(cb, S.minCondition);      // may break down: never sent
  const due = cb => below(cb, S.serviceBelow);       // kept off jobs so it gets home and can be serviced
  // the game itself marks a truck that would be back after its route's next departure
  const late = cb => { const li = cb.closest('li'); return /Back after its next departure/i.test(txt(li && li.querySelectorAll('input[type=checkbox]').length === 1 ? li : rowOf(cb))); };
  const hasNight = () => load('hasNight', true);
  // the row of a truck in the picker: the smallest block around its checkbox that names the truck and its condition
  const pickRow = cb => { let e = cb; while (!(/#\d+/.test(txt(e)) && /Condition\s+\d+%/.test(txt(e))) && e.parentElement && e.parentElement.querySelectorAll('input[type=checkbox]').length === 1) e = e.parentElement; return PARSE.pickRow(e.innerText || e.textContent); };
  const busyRow = cb => { const r = pickRow(cb); return !!(r && r.followUp); };

  // ---------------------------------------------------------------- what the page itself learns about trucks
  // Opening an offer makes the game ask its server which vehicles can take it. That answer is read as it passes:
  // no request of our own, nothing of the request is looked at.
  const replies = [];
  // v0.35.1: when the page loads /api/depots or /api/routes: how long after the last load and which own clicks came just before (the journal's 'Gate:' lines show what triggers a refresh)
  function loadWatch(kind) {
    const w = world[kind], n = w.loads.length, now = w.at;
    const own = clickLog.filter(c => now - c.t >= -500 && now - c.t <= GATE.loadLookMs).map(c => c.text.slice(0, 28));
    log(PARSE.loadLine(kind, n > 1 ? Math.round((w.loads[n - 1] - w.loads[n - 2]) / 1000) : null, own, navs.filter(t => now - t >= -500 && now - t <= GATE.loadLookMs).length));
  }
  const world = {};   // v0.35.0: the world snapshot, kind -> { at, loads, data } (read only; see WORLD)
  // v0.37.0: answers that arrived before the script's runtime started
  const takeEarly = () => { for (const [kind, j, at] of early.splice(0)) { const d = PARSE.world(kind, j); if (d) worldNote(world, kind, kind === 'buildings' ? skilledBuildings(d, load('rates', {})) : d, at); } };
  // what another version of the script could not do says nothing about this one
  if (load('engineFailsBy', '') !== VERSION) { save('engineFails', {}); save('engineFailsBy', VERSION); }
  const trees = load('trees', {});   // v0.58.0: building id -> its skill tree as last seen
  let depotSnap = null;   // the game's own depot and vehicle list (/api/depots) as the page last loaded it
  const nativeFetch = window.fetch;
  const hits429 = [];   // v0.34.31: when the game answered 429 (only the status is looked at, nothing of the request or the answer)
  const reqs = [];   // v0.44.0: when the page made a request (only the time), for the shared request budget
  const treeReads = sharedReads();
  const writes = [];
  window.fetch = function (...args) {
    const send = () => { const a = nativeFetch.apply(window, args); if (countsForLimit(String((args[0] && args[0].url) || args[0]))) reqs.push(Date.now()); if (reqs.length > 1000) reqs.splice(0, reqs.length - 600); return a; };
    let answer;
    const get = ((args[1] && args[1].method) || (args[0] && args[0].method) || 'GET').toUpperCase() === 'GET', tree = get && PARSE.treeUrl(String((args[0] && args[0].url) || args[0]));
    if (tree) { const r = treeReads.get(tree, send); if (!r.first) return r.answer; answer = r.answer; }
    else { answer = send(); if (!get) { const at = Date.now(), path = String((args[0] && args[0].url) || args[0]).replace(/^https?:\/\/[^/]+/, '').split('?')[0]; if (/^\/api\//.test(path)) answer.then(r => { writes.push({ at, done: Date.now(), path, status: r.status }); writes.splice(0, writes.length - 100); if (r.status === 200 || r.status === 201) if (/^\/api\/routes(\/[\w-]+)?$/.test(path)) r.clone().json().then(j => { const x = PARSE.routeSaved(j); if (x && world.routes) world.routes = routeInto(world.routes, x, Date.now()); }).catch(() => {}); }, () => {}); treeReads.clear(); answer.then(() => treeReads.clear(), () => {}); } }
    try {
      answer.then(r => { if (r && r.status === 429) { hits429.push(Date.now()); hits429.splice(0, hits429.length - 2000); } }).catch(() => {});
      if (/\/api\/depots(\?|$)/.test(String((args[0] && args[0].url) || args[0])))
        answer.then(r => r.clone().json()).then(j => { const d = PARSE.depotsApi(j); if (d) depotSnap = Object.assign(d, { at: Date.now() }); }).catch(() => {});
      // v0.35.0: every answer the page loads for the world snapshot is read as it passes (status 200 only); nothing is requested
      const tid = PARSE.treeUrl(String((args[0] && args[0].url) || args[0]));
      if (tid) answer.then(r => (r && r.status === 200 ? r.clone().json() : null)).then(j => { const t = j && PARSE.skillTree(j); if (t && t.building === tid) { trees[tid] = { ...t, at: Date.now() }; save('trees', trees); } }).catch(() => {});
      const wk = PARSE.worldKind(String((args[0] && args[0].url) || args[0]));
      if (wk) answer.then(r => (r && r.status === 200 ? r.clone().json() : null)).then(j => { const d = j && PARSE.world(wk, j); if (d) { if (wk === 'buildings') { skilledBuildings(d, load('rates', {})); learnCargo(d.cargo); } worldNote(world, wk, d, Date.now()); if (wk === 'depots' || wk === 'routes') loadWatch(wk); } }).catch(() => {});
      if (/\/contracts\/[^/]+\/vehicles(\?|$)/.test(String((args[0] && args[0].url) || args[0]))) {
        // v0.54.0: remembered from the moment it is asked, so a late answer is never taken for a later offer's
        const rec = { sent: Date.now() };
        replies.push(rec); replies.splice(0, replies.length - 20);
        answer.then(r => (r && r.status === 200 ? r.clone().json() : null)).then(j => {
          const info = j && PARSE.vehicles(j);
          if (!info) { rec.failed = true; return; }
          Object.assign(rec, info, { at: Date.now() });
          save('answerMs', load('answerMs', []).concat(rec.at - rec.sent).slice(-100));
        }).catch(() => { rec.failed = true; });
      }
    } catch (e) {}
    return answer;
  };

  // ---------------------------------------------------------------- choosing
  const book = new Map();
  const noFree = {};   // per cargo kind: the smallest load (and longest deadline) the game said no free vehicle can take, since the last freed truck
  let seen = null;
  let freed = 0, prevFree = 0, lastAccept = 0, stats = { rows: 0, parsed: 0 };
  const isOpen = li => !!li && /CALCULATION/i.test(li.innerText);
  async function closeOffer(o) { if (isOpen(findOffer(o))) await click(() => { const li = findOffer(o); return isOpen(li) && li.querySelector('button'); }, false); }
  async function deepRead(o) {
    await closeOffer(o);
    log('Jobs: checking ' + dest(o.route));
    const since = Date.now(), shut = () => { unanswered.set(o.key, { n: ((unanswered.get(o.key) || {}).n || 0) + 1, until: Date.now() + 60000 }); return false; };   // cannot be opened: left alone for a minute, else the reading would go round it
    if (!await click(() => { const li = findOffer(o); return li && li.querySelector('button'); })) return shut();
    if (!await waitFor(() => isOpen(findOffer(o)))) return shut();
    // the game answers the page's own vehicle request when the offer opens; that answer holds the whole calculation (pay, costs, profit, delivery time)
    // v0.33.1: "No free vehicle can take this cargo now" comes with no vehicle answer: do not wait 10 s for one (reads took 9 s each, the good offers expired unread)
    const nofree = () => { const li = findOffer(o); return !!li && /No free vehicle can take this cargo now/i.test(li.innerText); };
    const limit = answerTimeout(load('answerMs', []));
    const got = await waitFor(() => {
      if (nofree()) return { state: 'nofree' };
      const r = offerReply(replies, o, since);
      return r.state === 'answered' || r.state === 'failed' || (r.state === 'none' && Date.now() - since > ANSWER.noRequestMs) ? r : null;
    }, limit) || { state: 'timeout' };
    let info = got.state === 'nofree' ? { none: true } : got.state === 'answered' ? got.info : null;
    if (info) unanswered.delete(o.key);
    // no vehicle answer and no calculation after 3 s (the card shows only "Costs ..."): no truck of this kind can take it now, the game does not even calculate
    if (info && info.none) {
      const was = noFree[o.cargo] && noFree[o.cargo].freed === freed ? noFree[o.cargo] : { units: Infinity, deadline: 0 };
      noFree[o.cargo] = { units: Math.min(o.units, was.units), deadline: Math.max(o.deadline, was.deadline), freed, at: Date.now() };
      book.set(o.key, { c: null, at: Date.now(), freed, fit: { ok: false, route: false }, info: null });
      return true;
    }
    let c = info && info.calc;
    if (!info) {   // no verdict without an answer: it is looked at again later, never booked as "no job"
      const n = ((unanswered.get(o.key) || {}).n || 0) + 1, later = retryMs(n);
      unanswered.set(o.key, { n, until: Date.now() + later });
      log('Jobs: ' + dest(o.route) + ' not answered (' + got.state + ' after ' + Math.round((Date.now() - since) / 1000) + ' s), looked at again in ' + Math.round(later / 1000) + ' s');
      await closeOffer(o);
      return false;
    }
    log('Jobs: ' + dest(o.route) + ' answered in ' + Math.round((Date.now() - since) / 1000) + ' s');
    if (!c) {   // no answer read: fall back to the Calculation block on screen
      for (const [need, label] of [[/Profit/i, /^▸?\s*Pay\b/], [/to spare/i, /^▸?\s*Deadline\b/]]) {
        const li = findOffer(o); if (!li) return false;
        if (!need.test(li.innerText)) { await click(() => buttonIn(findOffer(o), label), false); await nap(800); }
      }
      c = await waitFor(() => { const li = findOffer(o); return li && PARSE.calc(txt(li)); }, 3000);   // v0.33.1: was 6000
      info = await waitFor(() => answerFor(o, since), 3000);
    }
    if (!findOffer(o)) return false;
    if (info) learnCat(o, info);
    // box trucks: an answer naming no route at all, although night routes exist, is not trusted
    const fit = info && (o.unit !== 'pallets' || info.routed || !hasNight()) ? freeFit(info, CARGO[o.unit].maxTrucks, o.km) : null;
    if (fit && fit.route) log('Jobs: ' + dest(o.route) + ' left, the free trucks would miss their route departure');
    book.set(o.key, { c: c && { totalKm: c.totalKm, cost: c.cost, profit: c.profit, spare: c.spare, delivery: c.delivery, trucks: c.vehicles || o.trucks }, at: Date.now(), freed, fit, info });
    return true;
  }
  // any job that makes money and arrives on time is good enough: a parked truck earns nothing
  // Night routes: decided truck by truck from the game's answer. Only if that cannot be read, the blunt clock rule.
  const answerFor = (o, since) => { const r = offerReply(replies, o, since); return r.state === 'answered' ? r.info : null; };
  const unanswered = new Map();   // offer -> { until, n }: not asked again before then
  const nightBlocks = (o, delivery) => o.unit === 'pallets' && blockOneOff(berlinMinutes(new Date()), delivery, hasNight());
  const blocked = o => o.fit ? !o.fit.ok : nightBlocks(o, o.delivery);
  const good = o => !!o.deep && o.profit > 0 && o.spare >= S.minSpare && !blocked(o);
  function worthOpening(o, free) {
    const kind = CARGO[o.unit];   // the game's answer for this cargo kind decides who can carry it (freeCarry); the table only sizes unknown kinds
    if (o.trucks > kind.maxTrucks) return false;
    if (!freeCarry(o, free)) return false;
    if (!catsOf()[o.cargo] && !free.nums.length) return false;
    if (o.expiresMin !== null && o.expiresMin <= 1) return false;
    if (Date.now() < ((unanswered.get(o.key) || {}).until || 0)) return false;
    const e = book.get(o.key);
    // the game already said no to a smaller (or equal) load of this kind with at least as long a deadline, and no truck has come home since
    const nf = noFree[o.cargo];
    if (!e && nf && nf.freed === freed && Date.now() - nf.at < 150000 && o.units >= nf.units && o.deadline <= nf.deadline) return false;
    if (!e) return o.estProfit > -60;
    return good(o) || (freed > e.freed && Date.now() - e.at > 90000);   // v0.33.1: a bad verdict is re-read only after a truck came home AND 90 s passed (the same 5 offers were re-read every pass)
  }
  function scan() {
    const items = offerItems(), parsed = items.map(li => { const o = rowOfOffer(li); if (o && o.expiresMin === null) o.expiresMin = PARSE.expires(txt(li)); return o; }).filter(Boolean);
    const odd = items.find(li => !rowOfOffer(li));
    stats = { rows: items.length, parsed: parsed.length, odd: odd ? txt(odd.querySelector('button')).slice(0, 160) : '' };
    if (parsed.length) {
      const fresh = seen ? parsed.filter(o => !seen.has(o.key)) : [];
      if (!seen) { seen = new Set(); if (Date.now() - load('arrivalsAt', 0) > 9e5) save('arrivalsSince', Date.now()); }
      for (const o of parsed) seen.add(o.key);
      if (fresh.length) save('arrivals', load('arrivals', []).filter(x => Date.now() - x[0] < 864e5).concat(fresh.map(o => [Date.now(), o.unit])));
      save('arrivalsAt', Date.now());
      // every bulk offer seen, for the advisor: [key, time, t, pay, km, minutes to deliver]
      const pool = load('bulk', []), known = new Set(pool.map(x => x[0]));
      const more = parsed.filter(o => o.unit === 't' && /^bulk$/i.test(o.cargo) && !known.has(o.key));
      if (more.length) save('bulk', pool.concat(more.map(o => [o.key, Date.now(), o.units, o.pay, o.km, o.deadline])).filter(x => Date.now() - x[1] < 2 * 864e5).slice(-200));
    }
    // the offer log wants the whole list: nothing unreadable, no depot filter
    if (parsed.length && stats.parsed === stats.rows && !filtered()) save('offers', trackOffers(load('offers', null), parsed, Date.now()));
    if (parsed.length) for (const k of book.keys()) if (!parsed.some(o => o.key === k)) book.delete(k);
    for (const o of parsed) {
      const e = book.get(o.key);
      if (e && e.c) { Object.assign(o, e.c); o.fit = e.fit; o.score = o.profit / (o.delivery * o.trucks); o.deep = true; }   // o.trucks is what the game itself plans after a read, so a semi that carries more counts for more
    }
    return parsed.sort((a, b) => b.score - a.score);
  }
  // open only the front-runner until the front-runner has fresh numbers
  let jobsInPass = 0;   // ms of dispatch turns inside the running pass
  let planning = false;   // a planner is waiting for its turn back
  // why the free trucks stand: every open offer with the reason it is not taken, from the game's own calculation
  function idleReasons(free) { return PLAN.whyIdle(scan().map(o => { const e = book.get(o.key), c = e && e.c; return { cargo: o.cargo, units: o.units, pay: o.pay, km: o.km, min: o.deadline, read: !!e, why: e ? '' : unread(o, free), nobody: !!e && !e.c, spare: c ? c.spare : null, profit: c ? c.profit : null, route: !!(e && e.fit && !e.fit.ok && c) }; }), S.minSpare); }
  const unread = (o, free) => { const nf = noFree[o.cargo]; return o.trucks > CARGO[o.unit].maxTrucks ? 'needs more trucks than one job may take' : !freeCarry(o, free) ? 'no free truck of this type or size' : o.expiresMin !== null && o.expiresMin <= 1 ? 'expires at once' : Date.now() < ((unanswered.get(o.key) || {}).until || 0) ? 'the game did not answer' : nf && nf.freed === freed && Date.now() - nf.at < 150000 && o.units >= nf.units && o.deadline <= nf.deadline ? 'skipped: the game had no truck for an easier one' : !(o.estProfit > -60) ? 'would lose money by the estimate' : 'waits to be read'; };
  let idleSaid = 0;
  function sayIdle(free) { if (Date.now() - idleSaid < 10 * 60000 || free.nums.length < 5) return; idleSaid = Date.now(); const x = idleReasons(free); save('idleWhy', load('idleWhy', []).concat({ at: Date.now(), free: free.nums.length, ...x }).slice(-150)); log('Jobs: ' + free.nums.length + ' trucks free, ' + x.offers + ' offers: ' + x.text); }
  // offers that are still unread when a pass has made its reads: the next pass goes on at once instead of waiting for the next look
  let readOn = 0;
  async function pickBest(free) {
    readOn = 0;
    for (let reads = 0; ; reads++) {
      const top = scan().find(o => worthOpening(o, free));
      if (!top) return null;
      const e = book.get(top.key);
      if (good(top) && e.at > lastAccept && Date.now() - e.at < 30000 && isOpen(findOffer(top))) return top;
      if (reads >= (planning ? S.plannerReads : S.maxReads)) {
        // the best one already found good goes now; an unread one that only looks better by its estimate must not hold it up (Dec 22: 3 good offers left lying, 25 trucks free)
        const all = scan().filter(o => worthOpening(o, free)), g = all.find(good); readOn = all.filter(o => !book.has(o.key)).length;
        if (!g) return null;
        await deepRead(g); const n = scan().find(o => o.key === g.key); return n && good(n) && isOpen(findOffer(n)) ? n : null;
      }
      await deepRead(top);
      const first = scan().find(o => worthOpening(o, free));
      if (!first || first.key !== top.key || !good(first)) await closeOffer(top);
    }
  }

  // ---------------------------------------------------------------- accept + send
  // returns true, or the reason it did not work
  async function dispatchOnce(job) {
    for (const p of pickers()) await click(() => buttonIn(p, /^Cancel$/), false);
    const item = () => waitingJobs().find(l => PARSE.sameJob(txt(l), job));
    if (!await waitFor(item)) return jobItem(job, /Under way|Follow-up, after/i) ? true : 'job not found under Your contracts';
    const getPicker = () => jobItem(job, /Which vehicles\?/i);
    if (!await click(() => buttonIn(item(), /Send vehicles/i))) return 'no Send vehicles button';
    if (!await waitFor(getPicker)) return 'picker did not open';
    const covered = () => { const p = getPicker(), cv = p && PARSE.cover(txt(p)); return cv && cv.sent === cv.need && boxes(p).some(c => c.checked) ? p : null; };
    // trucks that would not make their route's next departure with 10 minutes to spare (the game marks only the tighter cases)
    const tight = new Set(job.info ? job.info.trucks.filter(missesRoute).map(t => t.num) : []);
    const bad = c => due(c) || late(c) || tight.has((pickRow(c) || {}).num);
    // a follow-up was planned before accepting: tick exactly those trucks, as long as each still gets there in time
    const plan = job.plan;
    let planned = false;
    if (plan) {
      if (!await waitFor(() => getPicker() && boxes(getPicker()).length)) return 'no trucks listed';
      const listed = new Set(boxes(getPicker()).map(c => (pickRow(c) || {}).num));
      if (plan.trucks.some(t => !listed.has(t.num))) await click(() => buttonIn(getPicker(), /^Show \d+ more/), false);
      const left = plan.deadline - (Date.now() - plan.acceptedAt) / 1000;
      const wanted = cb => { const r = pickRow(cb), t = r && plan.trucks.find(x => x.num === r.num); return !!t && !cb.disabled && !worn(cb) && !late(cb) && r.eta !== null && r.eta + 2 * t.handling + plan.drive + FOLLOW.lateMarginSec <= left; };
      const wrong = () => boxes(getPicker()).find(c => !c.disabled && c.checked !== wanted(c));
      // untick first, so the game's limit on ticks never blocks a planned truck
      for (let n = 0; n < 8 && boxes(getPicker()).some(c => c.checked && !c.disabled && !wanted(c)); n++) await click(() => boxes(getPicker()).find(c => c.checked && !c.disabled && !wanted(c)));
      for (let n = 0; n < 8 && wrong(); n++) if (!await click(wrong)) break;
      planned = !!await waitFor(covered, 5000);
      // a plan that does not hold is a sign something is read wrong: stop planning new ones for a while
      if (!planned) { save('followOff', Date.now() + FOLLOW.offMin * 60000); log('!! follow-up plan no longer fits, choosing from the list; follow-ups off for ' + FOLLOW.offMin + ' min'); }
    } else if (!await waitFor(covered) && !boxes(getPicker()).some(busyRow)) return 'ticked trucks do not cover the load';
    if (!planned) {
      const unwanted = c => c.checked && (bad(c) || busyRow(c));
      if (!covered() || boxes(getPicker()).some(unwanted)) await click(() => buttonIn(getPicker(), /^Show \d+ more/), false);
      for (let n = 0; n < 6 && boxes(getPicker()).some(unwanted); n++) await click(() => boxes(getPicker()).find(unwanted));
      for (let n = 0; n < 6 && !covered(); n++) if (!await click(() => boxes(getPicker()).find(c => !c.checked && !c.disabled && !bad(c) && !busyRow(c)))) break;
    }
    // a missed night departure is cheaper than a failed contract: fall back to a healthy route truck
    for (let n = 0; n < 6 && !covered(); n++) { if (!await click(() => boxes(getPicker()).find(c => !c.checked && !c.disabled && !due(c) && !busyRow(c)))) break; log('Used a route truck: check tonight\'s departures'); }
    // the job is accepted: a truck due for service still beats failing it
    for (let n = 0; n < 6 && !covered(); n++) { if (!await click(() => boxes(getPicker()).find(c => !c.checked && !c.disabled && !worn(c) && !busyRow(c)))) break; log('Used a truck that is due for service'); }
    // last resort, the job is accepted: a busy truck that gets there soonest (late beats never)
    const soonest = () => boxes(getPicker()).filter(c => !c.checked && !c.disabled && !bad(c) && busyRow(c)).sort((a, b) => ((pickRow(a) || {}).eta || 1e9) - ((pickRow(b) || {}).eta || 1e9))[0];
    for (let n = 0; n < 4 && !covered(); n++) { if (!await click(soonest)) break; log('Used a busy truck as follow-up'); }
    await nap(800);
    const p = covered();
    if (!p || boxes(p).some(c => c.checked && worn(c))) return 'no healthy trucks cover the load';
    const sent = boxes(p).filter(c => c.checked).map(c => (pickRow(c) || {}).num).filter(Boolean);
    if (!await click(() => buttonIn(getPicker(), /^Dispatch$/))) return 'Dispatch button not usable';
    noteAway(job, sent);
    if (!await waitFor(() => !jobItem(job, /Which vehicles\?/i) && jobItem(job, /Under way|Follow-up, after/i))) return 'dispatch not confirmed';
    return true;
  }
  // the night planner must not put a truck on a route while it is still out on a job
  function noteAway(job, nums) {
    const now = Date.now(), away = load('away', {});
    for (const k in away) if (away[k] < now) delete away[k];
    for (const num of nums) {
      const t = job.info && job.info.trucks.find(x => x.num === num);
      away[num] = now + (t ? awaySec(t, job.info, job.km) : ROUTE.unknownAwaySec) * 1000;
    }
    save('away', away); syncHistory();
  }
  // a failure does not stop the jobs button: the job stays "waiting" and is tried again (sendWaiting)
  async function dispatch(job) {
    ownPicker = true;
    try {
      for (let i = 1; i <= 3; i++) {
        const res = await dispatchOnce(job);
        if (res === true) { jobWarn = ''; return true; }
        log('Send attempt ' + i + ' failed: ' + res);
      }
    } finally { await closePickers(); }
    jobWarn = 'ACCEPTED BUT NO TRUCK SENT: ' + job.route + ' - trying again, or send one by hand';
    log('!! ' + jobWarn);
    return false;
  }
  // an open picker would pause the script for good
  async function closePickers() { if (!ownPicker) return; for (const p of pickers()) await click(() => buttonIn(p, /^Cancel$/), false); ownPicker = pickers().length > 0; }

  const planKey = j => [j.route, j.units, j.pay].join('|');
  function forgetPlan(job) { const all = load('follow', {}); delete all[planKey(job)]; save('follow', all); }
  // a job left without a truck (reload, crash, failed attempt): send it. Waits a minute so a job being sent by hand is left alone.
  const waitingSince = new Map();
  async function sendWaiting() {
    const jobs = waitingJobs().map(li => PARSE.job(li.innerText)).filter(Boolean), keys = jobs.map(planKey);
    for (const k of waitingSince.keys()) if (!keys.includes(k)) waitingSince.delete(k);
    if (!jobs.length) { jobWarn = ''; return false; }
    keys.forEach(k => { if (!waitingSince.has(k)) waitingSince.set(k, Date.now() + S.waitingSec * 1000); });
    const i = keys.findIndex(k => Date.now() >= waitingSince.get(k));
    if (i < 0) { say('A job is waiting for a truck, sending it shortly'); return true; }
    say('Sending the waiting job to ' + dest(jobs[i].route));
    jobs[i].plan = load('follow', {})[keys[i]];
    if (await dispatch(jobs[i])) { forgetPlan(jobs[i]); log('Sent the waiting job: ' + jobs[i].route, { pay: jobs[i].pay, follow: !!jobs[i].plan }); }
    else waitingSince.set(keys[i], Date.now() + 2 * 60000);
    return true;
  }

  // ---------------------------------------------------------------- truck service (part of the jobs button)
  // Below S.serviceBelow a truck gets no more jobs, drives home and is serviced there. Route trucks are serviced between laps.
  let serviceAt = 0, serviceNote = '';
  // every parked vehicle is on screen (a depot may hold only ones we don't service, e.g. a reefer)
  const listedAll = t => { const m = String(t).match(/Vehicles\s+(\d+)\/\d+/); return !!m && (String(t).match(/ #\d+$/gm) || []).length >= +m[1]; };
  const depotButtons = () => [...panel().querySelectorAll('button')];
  async function readFleet() {
    await buildingsList();
    const list = [];
    for (const m of panel().innerText.matchAll(/^Depot (\d+) · level/gm)) {
      await buildingsList();
      need(await click(() => depotButtons().find(b => txt(b).startsWith('Depot ' + m[1] + ' ·'))), 'cannot open depot ' + m[1]);
      need(await waitFor(() => panel() && panelButton(/^All depots$/) && listedAll(panel().innerText)), 'depot ' + m[1] + ' vehicles not readable');
      list.push(...PARSE.fleet(panel().innerText).map(t => ({ ...t, depot: +m[1] })));
    }
    await buildingsList();
    return list;
  }
  const truckLink = t => panel() && [...panel().querySelectorAll('a')].find(a => a.getAttribute('aria-label') === 'Open ' + t.model + ' #' + t.num);
  const serviceButton = () => [...document.querySelectorAll('main button')].find(b => /^Service\b/.test(txt(b)));
  // Opens the truck's page. "Service" only shows the price; "Pay € and service" books it (12.50 a point, ~45 min).
  const payButton = () => [...document.querySelectorAll('main button, [role=dialog] button')].find(x => /^Pay €[\d,.]+ and service$/.test(txt(x)));
  const booked = new Map();   // trucks just sent to the workshop: left alone for an hour
  async function serviceTruck(t, dry) {
    const tag = '#' + t.num, page = () => (document.querySelector('main') || document.body).innerText;
    if (Date.now() - (booked.get(t.num) || 0) < 36e5) return tag + ' is in the workshop';
    if (Date.now() - (load('svcSkip', {})[t.num] || 0) < 216e5) return tag + ': service too dear for the script, skipped for 6 h (set its auto-service rule on its vehicle page)';   // visiting its page every pass cost a page load for nothing (Dec 18, #35)
    await buildingsList();
    need(await click(() => depotButtons().find(b => txt(b).startsWith('Depot ' + t.depot + ' ·'))), 'cannot open depot ' + t.depot);
    need(await waitFor(() => truckLink(t)), tag + ' not listed');
    need(await click(() => truckLink(t)), 'cannot open the page of ' + tag);
    return payService(t, tag, page, dry);
  }
  async function payService(t, tag, page, dry) {
    try {
      need(await waitFor(() => new RegExp((t.model ? t.model + ' ' : '') + tag + '\\b').test(page())), 'wrong page for ' + tag);
      await nap(1500);
      // a truck in the workshop may have no Service button at all
      if (/In service/i.test(page())) return tag + ' is in the workshop';
      need(await waitFor(serviceButton), 'no Service button for ' + tag);
      if (serviceButton().disabled) return tag + ' ' + t.condition + ' %: waiting for it to get home';
      const now = berlinMinutes(new Date());
      if (/\bOn PLA /.test(page()) && (now >= 23 * 60 + 30 || now < NIGHT.end)) return tag + ': night route first, service after 06:00';
      if (dry) return 'would service ' + tag + ' at ' + t.condition + ' %';
      need(await click(serviceButton, false), 'cannot press Service on ' + tag);
      need(await waitFor(payButton), 'no price shown for ' + tag);
      const price = money(txt(payButton()));
      const limit = serviceLimit(load('earnings', null), fleetNow(), t.num); if (!(price !== null && price <= limit)) { const sk = load('svcSkip', {}); sk[t.num] = Date.now(); save('svcSkip', sk); }
      need(price !== null && price <= limit, 'service of ' + tag + ' costs ' + (price === null ? 'an unreadable amount' : 'EUR ' + Math.round(price)) + ', it earns back at most EUR ' + Math.round(limit) + ' before the next one');
      need(await click(payButton), 'cannot pay the service of ' + tag);
      booked.set(t.num, Date.now());
      need(await waitFor(() => !payButton()), 'service of ' + tag + ' not confirmed');
      return 'servicing ' + tag + ' at ' + t.condition + ' % for EUR ' + price.toFixed(0);
    } finally { await toMap(); }
  }
  // the fleet as the game last sent it: no page is opened for it (opening the eight depots made the game load a page for every vehicle, 54 refusals in a minute on Dec 22)
  const knownFleet = () => !world.depots || Date.now() - world.depots.at > 5 * 60000 ? null : world.depots.data.depots.filter(d => d.mode === 'freight').flatMap(d => (d.vehicles || []).map(v => ({ model: v.model.split('_').map(x => x[0].toUpperCase() + x.slice(1)).join(' '), num: v.num, condition: v.cond, depot: d.number, away: !!v.onJob, shop: !!v.inService })));
  async function servicePass(dry) {
    const notes = [];
    try {
      const trucks = knownFleet() || await readFleet(), dueList = trucks.filter(t => t.condition < S.serviceBelow);
      save('due', dueList.map(t => t.num));
      save('tippers', trucks.filter(t => unitOfModel(t.model) === 't').length);
      const out = dueList.filter(t => t.away && !t.shop); if (out.length) notes.push(out.length + ' worn trucks are serviced when they come home: ' + out.map(t => '#' + t.num).join(', '));
      for (const t of dueList.filter(x => !x.away && !x.shop)) try { notes.push(await serviceTruck(t, dry)); } catch (e) { notes.push(e.message); }
    } finally {
      await toMap();
      if (tab(/^BUILDINGS/i) && tab(/^BUILDINGS/i).getAttribute('aria-selected') === 'true') await buildingsList();
      await toContracts();
    }
    return notes;
  }
  async function service(dry) {
    let notes = null;
    try {
      notes = await servicePass(dry);
      for (const n of notes) log('Service: ' + n);
      serviceNote = notes.join(' | ');
    } catch (e) { log('Service: ' + e.message); serviceNote = e.message; try { await toContracts(); } catch (e2) {} }
    serviceAt = Date.now() + S.serviceEveryMin * 60000;
    render();
    return notes;
  }

  // ---------------------------------------------------------------- recurring contracts + night routes
  // Idempotent: every pass compares what the game shows with what should be there and fixes the difference,
  // so a reload, a crash or a route deleted by hand is repaired on the next pass.
  class Abort extends Error {}
  class Again extends Error {}   // v0.42.0: the pass ends here and the next one reads everything fresh, without a reload
  class Unsafe extends Error {}
  const need = (v, why) => { if (!v) throw new Abort(why); return v; };
  let nightNote = '', nightWarn = '', nightAt = 0, nightSig = '', runSig = '', retryAt = 0, lastError = '', ownForm = false;
  const skipped = new Map(), fails = new Map(), actions = [];
  const panelButton = re => { const p = panel(); return p && [...p.querySelectorAll('button')].find(b => re.test((b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim())); };
  const tab = re => [...document.querySelectorAll('[role=tab]')].find(b => re.test(txt(b)));
  async function goTab(re, ready) {
    const t = need(tab(re), 'tab not found');
    if (t.getAttribute('aria-selected') !== 'true') { await gate('a tab'); need(await click(() => tab(re), false), 'tab not clickable'); }
    need(await waitFor(ready), 'tab did not load');
    await nap(700);
  }
  const toContracts = () => goTab(/^CONTRACTS/i, onContracts);
  const depotSelect = () => [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.text.trim() === 'All depots'));
  function setValue(el, v) {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const recItems = running => { const p = panel(); return !p ? [] : [...p.querySelectorAll('li')].filter(li => /per 24 h/.test(li.innerText) && (running ? /delivered ·/ : /periods? of 24 h ·/).test(li.innerText)); };
  // a list is only trusted when it shows as many entries as its heading says
  function readList(title, running) {
    const h = [...panel().querySelectorAll('h2')].find(e => title.test(txt(e)));
    const els = recItems(running), items = els.map(li => PARSE.recurring(li.innerText));
    if (!h) { need(!items.length, 'recurring list without heading'); return []; }
    const n = need(PARSE.count(txt(h)), 'count not readable');
    need(n.shown === n.total, 'a filter hides recurring entries');
    const bad = els[items.indexOf(null)];
    need(!bad, 'recurring entry not readable: ' + (bad && txt(bad).slice(0, 220)));
    need(items.length === n.shown, 'recurring entries not readable: heading says ' + n.shown + ', found ' + items.length);
    return items;
  }
  function readContracts() {
    const sel = depotSelect();
    need(!sel || sel.value === '', 'set the depot filter to "All depots"');
    return { running: readList(/^RECURRING CONTRACTS/i, true), offers: readList(/^RECURRING OFFERS/i, false) };
  }
  async function offerDepot(o) {
    const sel = depotSelect(); if (!sel) return 1;          // only one depot: no filter
    let found = null;
    try {
      for (const opt of [...sel.options]) {
        const m = opt.text.match(/^Depot (\d+)/); if (!m) continue;
        setValue(depotSelect(), opt.value); await nap(900);
        if (recItems(false).some(li => { const r = PARSE.recurring(li.innerText); return r && r.key === o.key; })) { found = +m[1]; break; }
      }
    } finally { const x = depotSelect(); if (x) { setValue(x, ''); await nap(700); } }
    return found;
  }

  // ---- route list
  const routeRows = () => { const p = panel(); return !p ? [] : [...p.querySelectorAll('li')].filter(li => { const b = li.querySelector('button'); return b && /Route \d+/.test(txt(b)) && /Depot \d+ →/.test(txt(b)); }); };
  const readRouteRows = () => routeRows().map(li => { const r = PARSE.route(li.innerText); if (r) r.paused = r.paused || PARSE.pausedRow(li) || /\bPaused\b/.test(txt(li.querySelector('button'))); return r; });
  let routeCountSeen = +load('routeCount', 0) || 0;   // kept across reloads: a short list right after one made duplicates
  let listedRoutes = [];
  async function readRoutes() {
    await goTab(/^ROUTES/i, () => panelButton(/^New route$/));
    if (panelButton(/^Show \d+ more/)) await click(() => panelButton(/^Show \d+ more/), false);
    // never act on a half-loaded list: that would create duplicate routes
    let a = readRouteRows();
    for (let i = 0; i < 5; i++) {
      await sleep(a.length ? 1500 : 3000);
      const b = readRouteRows();
      // the list once showed only the 5 newest routes for a while (7:50): a list far shorter than the last one is not believed, it would create duplicates
      if (b.every(Boolean) && JSON.stringify(a) === JSON.stringify(b) && (!routeCountSeen || b.length >= routeCountSeen * 0.7 - 1)
        && !missingRoutes(world.routes, load('goneRoutes', {}), b.map(r => r.number)).length) { routeCountSeen = b.length; save('routeCount', b.length); listedRoutes = b.map(r => r.number); return b; }
      a = b;
    }
    throw new Abort('route list not readable');
  }
  const rowByNumber = n => routeRows().find(li => { const r = PARSE.route(li.innerText); return r && r.number === n; });
  async function openRoute(n) {
    const head = () => { const li = rowByNumber(n); return li && li.querySelector('button'); };
    need(head(), 'route ' + n + ' not found');
    if (head().getAttribute('aria-expanded') !== 'true') need(await click(head), 'cannot open route');
    need(await waitFor(() => buttonIn(rowByNumber(n), /^Edit$/)), 'route did not open');
  }

  // ---- route editor
  const form = () => { const p = panel(); if (!p) return null; const save = [...p.querySelectorAll('button[type=submit]')].find(b => /Save route/.test(b.textContent)); return save ? save.closest('form') : null; };
  const inForm = re => { const f = form(); return f && [...f.querySelectorAll('button')].find(b => re.test((b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim())); };
  const field = re => { const f = form(); return f && [...f.querySelectorAll('input')].find(i => re.test(((i.closest('label') || {}).textContent || '').trim())); };
  // v0.35.1: the Gate. Every own page change (tab, depot, editor, back to the map, depot filter) asks it first: it holds back while the game answers 429 in bursts (what calm() did since
  // v0.34.31) or when the script itself changed the page more than GATE.nav.max times in the last minute, never longer than GATE.maxTotalMs. Returns the ms waited.
  const navs = [];   // times of the script's own page changes
  const gateTotal = { ms: 0, waits: 0, burst: 0, budget: 0, since: Date.now() };
  let gateReportAt = Date.now();
  // v0.35.1: a 'Gate:' line in the journal every GATE.reportMin minutes while a button is on (429 answers and own page changes and clicks per hour, time held back, age of depots and routes)
  function gateReport() {
    if (!(runDay || runNight || runBus || runGoods) || Date.now() - gateReportAt < GATE.reportMin * 60000) return;
    log(gateLineNow()); gateReportAt = Date.now();
  }
  function gateLineNow() {
    const now = Date.now(), ages = PLAN.worldAges(world, now);
    return PARSE.gateLine(PARSE.gateStats(hits429, navs, clickLog.map(c => c.t), now), { ms: gateTotal.ms, waits: gateTotal.waits, burst: gateTotal.burst, budget: gateTotal.budget, sinceMin: Math.round((now - gateTotal.since) / 60000) }, ages);
  }
  // v0.38.3: paced clicks inside editors and on building pages (live Dec 19: route editor and buyer requests refused)
  let pacedAt = 0;
  async function pace() {
    for (let ms = paceWait(pacedAt, hits429, Date.now()), t0 = Date.now(); ms > 0 && Date.now() - t0 < 30000; ms = paceWait(pacedAt, hits429, Date.now())) await sleep(Math.min(ms, 500));
    pacedAt = Date.now();
  }
  async function gate(what) {
    const t0 = Date.now();
    let why = '';
    for (let w = PARSE.gateWait(hits429, navs, Date.now(), GATE); w.ms > 0 && Date.now() - t0 < (w.why === 'flood' ? GATE.flood.maxMs : GATE.maxTotalMs); w = PARSE.gateWait(hits429, navs, Date.now(), GATE)) { why = why || w.why; await sleep(Math.min(w.ms, 500)); }
    for (let w; (w = budgetWait(reqs, hits429, Date.now(), 'step')) > 0 && Date.now() - t0 < 10000;) { why = why || 'budget'; await sleep(Math.min(w, 500)); }
    navs.push(Date.now()); navs.splice(0, navs.length - 200);
    const ms = Date.now() - t0;
    if (ms > 0) { gateTotal.ms += ms; gateTotal.waits++; if (why) gateTotal[why === 'flood' ? 'burst' : why]++; }
    if (ms >= 500) log('Gate: waited ' + ms + ' ms before ' + what + ' (' + (why === 'budget' ? 'too many own page changes in a minute' : 'the game\'s rate limit, 429 answers, to calm down') + ')');
    return ms;
  }
  async function calm() { return gate('the route editor'); }
  async function openEditor(number) {
    need(!form(), 'a route editor is already open');
    await pace();
    await calm();
    if (number) { await openRoute(number); need(await click(() => buttonIn(rowByNumber(number), /^Edit$/)), 'cannot edit'); }
    else need(await click(() => panelButton(/^New route$/)), 'cannot start a new route');
    ownForm = true;
    need(await waitFor(form), 'editor did not open');
    await nap(1200);
    if (number) need(new RegExp('Edit [^\\n]*Route ' + number + '\\b').test(panel().innerText), 'wrong route in editor');
  }
  async function closeEditor() {
    if (ownForm && form()) await click(() => inForm(/^Cancel$/), false);
    ownForm = false;
  }
  const radio = re => need(field(re), 'editor changed: ' + re);
  async function scheduleMode() { if (!radio(/^Daily schedule/).checked) { radio(/^Daily schedule/).click(); await nap(900); } need(radio(/^Daily schedule/).checked, 'could not choose daily schedule'); }
  async function setDepot(n) {
    const sel = form().querySelector('select'), opt = sel && [...sel.options].find(o => new RegExp('^Depot ' + n + '\\b').test(o.text));
    need(opt, 'depot ' + n + ' not in editor');
    if (sel.value !== opt.value) { setValue(sel, opt.value); await nap(1200); }
  }
  async function editorTrucks() {
    if (inForm(/^Show \d+ more/)) { inForm(/^Show \d+ more/).click(); await nap(800); }
    return [...form().querySelectorAll('input[type=checkbox]')].filter(i => i.value.length > 20).map(input => {
      const m = (input.closest('li') || input.closest('label') || input.parentElement).textContent.replace(/\s+/g, ' ').trim().match(/^(.*?)\s*#(\d+)(.*)$/);
      return m ? { id: input.value, model: m[1], num: +m[2], others: m[3].replace(/·?\s*Out on a job/i, '').trim(), out: /Out on a job/i.test(m[3]), checked: input.checked } : null;
    }).filter(Boolean);
  }
  // v0.37.1: one stop picker for both editors (waits for the whole list, and logs what it held when the stop is missing)
  async function addStop(name, kind) {
    const label = name + ' · ' + kind, is = t => PARSE.isStop(t, label);
    await openOptions();
    need(optionEls().filter(o => is(txt(o))).length < 2, 'two sites are called ' + name + ' - set this route by hand');
    await pickStop(is, label);
  }
  async function setDepartures(times) {
    for (let i = 0; i < 40 && inForm(/^Remove departure/); i++) { inForm(/^Remove departure/).click(); await nap(250); }
    for (const t of times) {
      const input = need(form().querySelector('input[type=time]'), 'no time field');
      setValue(input, hhmm(t)); await nap(300);
      need(await click(() => inForm(/^Add departure$/), false), 'cannot add departure');
      need(await waitFor(() => inForm(new RegExp('^Remove departure ' + hhmm(t))), 4000), 'departure not added');
    }
  }
  async function tick(ids) {
    for (const id of ids) {
      const box = () => [...form().querySelectorAll('input[type=checkbox]')].find(i => i.value === id);
      need(await waitFor(box, 4000), 'truck ' + id.slice(0, 8) + ' is not in the editor list (reserved, or the list is still loading)');
      if (!box().checked) { box().click(); await nap(400); }
      need(box() && box().checked, 'truck could not be ticked');
    }
  }
  async function saveForm(hook) {
    if (hook) await hook('save-click');
    if (!await click(() => inForm(/^Save route$/))) throw Object.assign(new Abort('Save is disabled'), { noClick: true });   // exactly one click, never repeated
    if (!await waitFor(() => !form() || /Something went wrong/.test(form().innerText), 15000) || form()) if (/Something went wrong/.test(form().innerText)) throw Object.assign(new Abort('the game had a fault while saving the route'), { noClick: true, wait: true });
    need(!form(), 'game refused the route: ' + (form() ? form().innerText.slice(-200).replace(/\s+/g, ' ') : ''));
    ownForm = false;
    await nap(1500);
  }

  // every night truck of every depot with the routes it is on (one look into an empty route editor)
  let nightFree = '';
  // which vehicles the game has "Reserved" (no contracts, no recurring): only the Fleet page says so
  // the Fleet page makes the game prefetch dozens of pages: not reopened for half an hour (pressing the button reads it again)
  let reservedSeen = null;
  async function readReserved() {
    if (reservedSeen && Date.now() - reservedSeen.at < 30 * 60000) return reservedSeen.map;
    const link = () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/play/fleet');
    const rows = () => [...(document.querySelector('main') || document.body).querySelectorAll('tr')].map(r => r.cells[0] && PARSE.fleetRow(r.cells[0].innerText)).filter(Boolean);
    try {
      need(await click(link), 'no Fleet link');
      need(await waitFor(() => rows().length, 40000), 'fleet page not readable');
      await nap(800);
      reservedSeen = { at: Date.now(), map: new Map(rows().map(r => [r.num, r.reserved])) };
      return reservedSeen.map;
    } finally { await toMap(); }
  }
  // the depot answer is loaded by the page itself whenever an offer is opened: open one (no accept), read it as it passes, close it
  async function freshDepots(maxAgeMin = 3) {
    if (depotSnap && Date.now() - depotSnap.at < maxAgeMin * 60000) return depotSnap;
    const before = depotSnap ? depotSnap.at : 0;
    await toContracts();
    const li = recItems(false)[0];
    if (li) {
      const head = li.querySelector('button');
      const wasOpen = head.getAttribute('aria-expanded') === 'true';
      if (!wasOpen) await click(() => head, false);
      await waitFor(() => depotSnap && depotSnap.at > before, 8000);
      if (!wasOpen && head.getAttribute('aria-expanded') === 'true') await click(() => head, false);
    }
    need(depotSnap && Date.now() - depotSnap.at < 30 * 60000, 'the fleet list is not loaded: open a recurring offer once');
    return depotSnap;
  }
  let fleetCache = null;   // cleared by every change the script makes to a route
  async function readNightFleet(routes) {
    const fleet = [], snap = await freshDepots();
    const info = new Map(snap.vehicles.map(v => [v.num, v]));
    const away = load('away', {}), out = num => outTonight(away[num] || 0, Date.now(), berlinMinutes(new Date()));
    const key = fleetKey(routes, snap.vehicles), cached = reuseFleet(fleetCache, key, Date.now());
    // usable is judged afresh: a truck that is out tonight changes without the editor
    const usable = f => f.clean && nightTruck(info.get(f.num)) && (f.on.length > 0 || !out(f.num));
    if (cached) return cached.map(f => ({ ...f, on: f.on.slice(), usable: usable(f) }));
    await goTab(/^ROUTES/i, () => panelButton(/^New route$/));
    try {
      await openEditor(null); await scheduleMode();
      const list = () => form() && form().querySelector('select');
      if (!await waitFor(list, 15000)) { await closeEditor(); await nap(1500); await openEditor(null); await scheduleMode(); }   // v0.38.2: drawn late when the game is slow: once more
      const depots = need(await waitFor(list, 20000), 'the route editor has no depot list yet');
      for (const depot of [...depots.options].map(o => +((o.text.match(/^Depot (\d+)/) || [])[1])).filter(Boolean)) {
        await setDepot(depot);
        for (const t of await editorTrucks()) {             // all of them, so every route's trucks are known
          const u = usage(t.others, routes), v = info.get(t.num);
          // the game's list says what each truck is and carries; the editor lists only trucks that are not reserved
          fleet.push({ num: t.num, depot, on: u.on, out: !!t.out, reserved: !!(v && v.reserved), cargo: v ? v.cargo : '', unit: v ? v.unit : '', cap: v ? v.cap : null, costKm: v ? v.costKm : 0.9, cond: v ? v.cond : 0, clean: u.clean,
            usable: u.clean && nightTruck(v) && (u.on.length > 0 || !out(t.num)) });
        }
      }
    } finally { await closeEditor(); }
    // a truck that is already on a route is left out of a new route's list ("N on a route"): ask each daily route for its own ticked trucks (v0.33.0)
    for (const r of routes.filter(x => !x.paused && x.departures.length && fleet.filter(f => f.on.includes(x.number)).length < x.vehicles)) {
      try {
        await openEditor(r.number);
        for (const t of (await editorTrucks()).filter(x => x.checked)) {
          const v = info.get(t.num);
          let f = fleet.find(x => x.num === t.num);
          if (!f) fleet.push(f = { num: t.num, depot: r.depot, on: [], out: !!t.out, reserved: !!(v && v.reserved), cargo: v ? v.cargo : '', unit: v ? v.unit : '', cap: v ? v.cap : null, costKm: v ? v.costKm : 0.9, cond: v ? v.cond : 0, usable: !!nightTruck(v) });
          if (!f.on.includes(r.number)) f.on.push(r.number);
        }
      } catch (e) { if (!(e instanceof Abort)) throw e; } finally { await closeEditor(); }
    }
    fleetCache = { key, at: Date.now(), rows: fleet.map(f => ({ ...f, on: f.on.slice() })) };
    return fleet;
  }
  const timetable = (routes, fleet) => routes.map(r => ({ id: r.number, trucks: fleet.filter(f => f.on.includes(r.number)).map(f => f.num), departures: r.departures, lap: r.lap, paused: r.paused }));
  async function setTicks(nums) {
    const trucks = await editorTrucks();
    // untick first: the game allows at most 5 vehicles on a route and refuses a 6th while old ones are still ticked (v0.33.0)
    for (const want of [false, true]) for (const t of trucks.filter(x => nums.includes(x.num) === want)) {
      const box = () => [...form().querySelectorAll('input[type=checkbox]')].find(i => i.value === t.id);
      if (box().checked !== want) { box().click(); await nap(400); }
      need(box().checked === want, 'truck #' + t.num + ' could not be set');
    }
  }

  // ---- fixing routes
  // the planner's pool: trucks of this depot that carry this cargo; free = on no other route (or only on `own`)
  const poolFor = (c, depot, fleet, own) => fleet.filter(f => f.depot === depot && f.usable && !(f.out && !(own && f.on.includes(own))) && f.cargo === c.cargo && f.unit === c.unit && f.cap)
    .map(f => ({ num: f.num, cap: f.cap, costKm: f.costKm, free: !f.on.length || (!!own && f.on.length === 1 && f.on[0] === own) }));
  // depots to try for a contract: the offer's own first, then those with the most free trucks of the right kind
  const depotOrder = (c, fleet, first) => [...new Set(fleet.map(f => f.depot))].sort((a, b) => (b === first) - (a === first) || poolFor(c, b, fleet).filter(t => t.free).length - poolFor(c, a, fleet).filter(t => t.free).length || a - b);
  // the load of the smallest truck on a route
  const routeCap = (r, fleet) => { const c = fleet.filter(f => f.on.includes(r.number) && f.cap).map(f => f.cap); return c.length ? Math.min(...c) : 15; };
  const nightLap = (c, r) => { const km = load('km', {})[c.pair]; return (r && r.lap) || load('laps', {})[c.pair] || (km === undefined ? 0 : lapEstimate(km)); };
  const nightNow = () => berlinMinutes(new Date());
  async function makeRoute(c, depots, lap, dry, fleet, others) {
    let late = null;
    for (const depot of depots) {
      const pool = poolFor(c, depot, fleet);
      let p = bestPlan(c.units, lap, pool, others);
      if (!p) continue;
      const known = load('laps', {})[c.pair] || 0;
      try {
        await openEditor(null);
        await scheduleMode(); await setDepot(depot);
        const name = need([...form().querySelectorAll('input')].find(i => i.type === 'text'), 'no name field');   // unnamed = unmanaged
        setValue(name, routeName(c)); await nap(300);
        await addStop(c.from, 'pickup'); await addStop(c.to, 'drop-off');
        await setTicks(p.trucks); await nap(900);
        const real = Math.max(editorLap() || 0, known);   // the game's own figure is exact; v0.52.0: never below what a saved route showed
        if (real) { p = bestPlan(c.units, real, pool, others); if (!p) continue; await setTicks(p.trucks); }
        const why = nightExpiry(c, p.departures, real || nightLap(c), p.cap, nightNow());
        if (why) { late = why; continue; }
        if (dry) actions.push('lap ' + c.pair + ': estimated ' + Math.round(lap) + ' min, game says ' + (real ? Math.round(real) + ' min' : 'nothing'));
        await setDepartures(p.departures);
        const what = 'route ' + c.pair + ' (' + p.trucks.map(n => '#' + n).join(' ') + ' at ' + p.departures.map(hhmm).join(' ') + (p.shared ? ', shares a truck' : ', own trucks') + ')';
        if (dry) { actions.push('would create ' + what); return true; }
        await saveForm();
        const made = (await readRoutes()).find(r => serves(r, c));
        if (made && made.lap) save('laps', { ...load('laps', {}), [c.pair]: made.lap });
        need(made && made.vehicles >= p.trucks.length && made.departures.length === p.departures.length, 'saved route does not match the plan: ' + c.pair);
        actions.push('created ' + what); log('Night ' + what);
        return true;
      } finally { await closeEditor(); }
    }
    return late || false;   // a text: every timetable found would deliver too late
  }
  async function repairRoute(c, r, dry, fleet, others) {
    const p = bestPlan(c.units, r.lap || 60, poolFor(c, r.depot, fleet, r.number), others);
    if (!p) return false;
    const late = nightExpiry(c, p.departures, nightLap(c, r), p.cap, nightNow());
    if (late) return late;
    try {
      await openEditor(r.number);
      await scheduleMode();
      await setDepartures(p.departures);
      await setTicks(p.trucks);
      if (dry) { actions.push('would repair route ' + r.number); return true; }
      await saveForm(); fleetCache = null; actions.push('repaired route ' + r.number); log('Night route ' + r.number + ' repaired');
      return true;
    } finally { await closeEditor(); }
  }
  async function resumeRoute(r, dry) {
    if (dry) return actions.push('would resume route ' + r.number);
    await openRoute(r.number);
    need(await click(() => buttonIn(rowByNumber(r.number), /^Resume route$/)), 'cannot resume route ' + r.number);
    need(await waitFor(() => rowByNumber(r.number) && !PARSE.pausedRow(rowByNumber(r.number))), 'route ' + r.number + ' did not resume');
    actions.push('resumed route ' + r.number); log('Route ' + r.number + ' resumed');
  }
  async function deleteRoute(r, dry, why, hook) {
    if (dry) return actions.push('would delete route ' + r.number);
    await openRoute(r.number);
    need(await click(() => buttonIn(rowByNumber(r.number), /^Delete$/), false), 'no Delete button');
    if (hook) await hook('delete-click');
    need(await click(() => buttonIn(rowByNumber(r.number), /^Delete route$/)), 'delete not confirmed');
    // the row must be gone from a list that is still shown
    need(await waitFor(() => panelButton(/^New route$/) && !rowByNumber(r.number), 10000), 'route ' + r.number + ' is still listed');
    await nap(500); fleetCache = null; actions.push('deleted route ' + r.number);
    save('goneRoutes', { ...Object.fromEntries(Object.entries(load('goneRoutes', {})).filter(([, t]) => Date.now() - t < 864e5)), [r.number]: Date.now() }); routeCountSeen = Math.max(0, routeCountSeen - 1); log('Night route ' + r.number + ' removed (' + (why || 'contract over') + ')');
  }

  // ---- accepting
  async function acceptRecurring(o) {
    const item = () => recItems(false).find(li => { const r = PARSE.recurring(li.innerText); return r && r.key === o.key; });
    const head = () => { const li = item(); return li && li.querySelector('button'); };
    if (!buttonIn(item(), /^Accept$/)) need(await click(head), 'offer gone');
    need(await waitFor(() => buttonIn(item(), /^Accept$/), 8000), 'offer did not open');
    await nap(1500);                                                // the game greys Accept out a moment after opening
    if (buttonIn(item(), /^Accept$/).disabled) return PARSE.blocked(item().innerText) || 'Accept is greyed out';   // depot at its maximum
    if (!storageOk()) return 'this browser cannot save';
    if (!histOk && histWasEmpty) return 'history not restored: the daily limit is unknown';
    if (!await click(() => runNight && buttonIn(item(), /^Accept$/))) return PARSE.blocked((item() || {}).innerText) || 'Accept not pressed';
    const a = load('nightAccepts', []).filter(t => Date.now() - t < 864e5); a.push(Date.now()); save('nightAccepts', a); syncHistory();
    const started = () => recItems(true).some(li => { const r = PARSE.recurring(li.innerText); return r && r.pair === o.pair; });
    if (!await waitFor(started, 30000)) { skipped.set(o.key, 'accept not confirmed'); log('Accept not confirmed: ' + o.pair + ' - check the Contracts list'); return 'accept not confirmed'; }
    log('Accepted ' + o.units + '/day ' + o.pair);
    return true;
  }

  // ---- one pass
  // nothing may be filtered out: cargo chips off, depot filter on "All depots" (v0.33.0)
  async function unfilter() {
    await showCargo();
    const sel = depotSelect();
    if (sel && sel.value !== '') { setValue(sel, ''); await nap(900); }
  }
  // the game's Routes list shows only the newest routes after any change until the page is reloaded (seen Dec 17: it made the script create duplicates)
  async function freshPage() {
    await closeEditor(); await nap(1500);
    let full = false;
    try { await readRoutes(); full = await waitFor(() => routeListComplete(world.routes, clickLog, routeRows().map(li => (PARSE.route(li.innerText) || {}).number)), 4000); }
    catch (e) { if (!(e instanceof Abort)) throw e; }
    save('reloads', { ...load('reloads', { done: 0, avoided: 0 }), [full ? 'avoided' : 'done']: (load('reloads', { done: 0, avoided: 0 })[full ? 'avoided' : 'done']) + 1 });
    if (full) { log('Recurring: route list complete, no reload needed'); throw new Again(); }
    const shown = routeRows().map(li => (PARSE.route(li.innerText) || {}).number), sent = world.routes ? world.routes.data.routes.filter(r => r.kind !== 'passenger').map(r => r.number) : [];
    log('Recurring: reloading the game so the route list is complete (shown ' + shown.length + ', sent ' + sent.length + ', not shown ' + sent.filter(n => !shown.includes(n)).slice(0, 5) + ', not sent ' + shown.filter(n => !sent.includes(n)).slice(0, 5) + ', list loaded ' + (world.routes ? Math.round((Date.now() - world.routes.at) / 1000) : '-') + ' s ago)');
    keepDue(); location.reload(); await new Promise(() => {});
  }
  async function nightPass(dry) {
    await toContracts();
    await unfilter();
    let data = readContracts();
    const sig = data.running.map(c => c.key).concat(data.offers.map(o => o.key)).join('#');
    if (!dry && (Date.now() < retryAt || (sig === nightSig && Date.now() - nightAt < 10 * 60000))) return;
    const contracts = data.running.map(c => c.key).join('#');
    if (contracts !== runSig) { runSig = contracts; skipped.clear(); }   // capacity changed: look at rejects again
    let accepted = false;
    actions.length = 0; nightWarn = '';
    log('Recurring: checking');
    try {
      let routes = await readRoutes();
      let fleet = await readNightFleet(routes), night = simulate(timetable(routes, fleet));
      const others = n => timetable(routes, fleet).filter(x => x.id !== n);
      // dry run only: walk through the route editor once (fill, then cancel) to prove it still works
      if (dry && data.running.length && !await makeRoute(groups(data.running)[0], depotOrder(groups(data.running)[0], fleet), 45, true, fleet, others())) actions.push('editor self-test: no truck time left');
      const open = [], soft = [];                                      // soft: shown, but does not stop new accepts (v0.33.0)
      // v0.52.0: a route that lost a truck is repaired at once, not after the 3 h repair pause
      if (!dry) for (const x of nightLosses(load('nightAssign', {}), routes.filter(ours), fleet)) {
        log('Recurring: route ' + x.route + ' lost ' + x.lost.map(n => '#' + n).join(' ') + ', repairing');
        const rep = load('repaired', {}); delete rep[x.route]; save('repaired', rep);
      }
      // contracts the night does not yet cover
      for (const c of groups(data.running)) {
        if (!dry && !runNight) break;
        if (byHand(routes.find(x => serves(x, c)))) continue;
        // one contract, one route: copies book the same trucks and clash (live Dec 19: three routes for one run)
        const extra = dry ? [] : extraRoutes(routes.filter(x => ours(x) && !x.paused && serves(x, c)), c.units, x => routeCap(x, fleet), covers);
        if (extra.length) { await deleteRoute(extra[0], dry, 'duplicate'); await freshPage(); }
        const r = routes.find(x => serves(x, c));
        const dur = nightLap(c, r), cannot = why => { if (why !== NOTHING_LEFT) soft.push(c.pair + ': no night route ' + (r ? 'change' : 'made') + ', ' + why); };
        const tooLate = dur ? nightExpiry(c, null, dur, Math.max(15, ...fleet.filter(f => f.cargo === c.cargo && f.cap).map(f => f.cap)), nightNow()) : null;
        if (tooLate) { cannot(tooLate); continue; }
        if (!r && !fleet.some(f => f.usable && f.cargo === c.cargo && f.unit === c.unit)) { open.push(c.pair + ': no free ' + c.cargo + ' truck'); continue; }
        // v0.52.0: the lap the game showed beats any estimate - guessing 60 min for a 140 min run rebuilt one route every pass
        if (r && r.lap) save('laps', { ...load('laps', {}), [c.pair]: r.lap });
        const km = load('km', {})[c.pair], lap = (r && r.lap) || load('laps', {})[c.pair] || lapEstimate(km === undefined ? 40 : km), cap = r ? routeCap(r, fleet) : 15, clash = !!r && ours(r) && r.conflicts > 0;
        const tried = fails.get(c.pair) || { n: 0, at: 0 };
        if (r && !r.paused && !clash && covers(r, c.units, lap, cap) && !fleet.some(t => (t.reserved || !t.usable) && t.on.includes(r.number)) && !night.missed.some(m => m.startsWith(r.number + '@'))) { fails.delete(c.pair); continue; }
        if (r && !ours(r)) { open.push(c.pair + ': your route ' + r.number + ' is paused'); continue; }
        if (tried.n >= 3 && Date.now() - tried.at < 36e5) { open.push(c.pair + ': set up by hand'); continue; }
        try {
          let done = true;
          if (!dry) await breathe(toRouteList, 'run');
          if (!r) done = await makeRoute(c, depotOrder(c, fleet), lap, dry, fleet, others());
          else {
            if (r.paused) await resumeRoute(r, dry);
            const rep = load('repaired', {});
            if (rep[r.number] && Date.now() - rep[r.number] < 3 * 36e5) { soft.push('route ' + r.number + ': ' + (clash ? 'conflict remains (no spare truck)' : 'not fully covered') + ', not repaired again within 3 h'); continue; }
            if (clash || !covers(r, c.units, lap, cap) || fleet.some(t => (t.reserved || !t.usable) && t.on.includes(r.number)) || night.missed.some(m => m.startsWith(r.number + '@'))) done = await repairRoute(c, r, dry, fleet, others(r.number));
          }
          if (typeof done === 'string') { cannot(done); continue; }
          // no spare truck at this route's depot, but another depot can move it all: drop it, the next pass builds it there
          if (!done && r && !dry && ours(r) && depotOrder(c, fleet).some(d => d !== r.depot && bestPlan(c.units, lap, poolFor(c, d, fleet), others(r.number)))) { await deleteRoute(r, dry, 'rebuilt at a depot with free trucks'); await freshPage(); }
          if (done && r && !dry) { const rep = load('repaired', {}); rep[r.number] = Date.now(); save('repaired', rep); }
          if (!done) open.push(c.pair + ': no truck time left');
          else if (!dry) await freshPage();                  // the game's route list is incomplete after a change; the next pass reads and judges it fresh
        } catch (e) {
          if (!(e instanceof Abort)) throw e;
          fails.set(c.pair, { n: tried.n + 1, at: Date.now() }); open.push(c.pair + ': ' + e.message);
        }
      }
      routes = await readRoutes();
      // only routes this script named, that the game paused, with no contract or renewal left
      for (const r of routes.filter(x => ours(x) && x.paused && x.stops.length === 2))
        if ((dry || runNight) && ![...data.running, ...data.offers].some(c => serves(r, c))) await deleteRoute(r, dry);
      if (!dry) save('hasNight', routes.some(r => !r.paused && r.departures.some(t => t < NIGHT.end)));
      // tonight as it stands: who is free when, and whether every departure has its truck
      if (!dry && actions.length) fleet = await readNightFleet(routes);
      if (!dry) save('nightAssign', Object.fromEntries(routes.filter(ours).map(r => [r.number, fleet.filter(f => f.on.includes(r.number)).map(f => f.num)])));
      const lines = timetable(routes, fleet);
      night = simulate(lines);
      for (const x of lines.filter(y => !y.paused && y.departures.length && ours(routes.find(r => r.number === y.id)) && y.trucks.length !== routes.find(r => r.number === y.id).vehicles)) open.push('route ' + x.id + ': cannot tell which trucks drive it');
      for (const m of night.missed.filter(m => ours(routes.find(r => r.number == m.split('@')[0])))) open.push('route ' + m.split('@')[0] + ': no truck at ' + hhmm(+m.split('@')[1]));
      nightFree = fleet.filter(f => f.usable).map(f => '#' + f.num + ' ' + slotText(freeSlots(night.busy[f.num]))).join(' · ');
      log('Night free: ' + (nightFree || 'no truck'));

      const now = berlinMinutes(new Date());
      for (const c of data.running) if (!byHand(routes.find(x => serves(x, c))) && atRisk(c, routes.find(x => serves(x, c)), now)) open.push('SHORT ' + c.delivered + '/' + c.required + ' ' + c.to + ': send by hand');
      nightWarn = open.concat(soft).join(' | ');

      // new contracts (v0.33.0: several per pass, best night profit first), only while everything already accepted is covered
      if (!open.length && mayAccept(now) && (!runEngine || Date.now() - (load('engineAgenda', null) || {}).at < 36e5) && load('nightAccepts', []).filter(t => Date.now() - t < 864e5).length < NIGHT.maxPerDay) {
        await toContracts(); await unfilter(); data = readContracts();
        const claimed = productionTrucks();
        const judged = (o, running, flt, lns, first) => {
          let j = { ok: false, reason: 'no depot' };
          for (const d of depotOrder(o, flt, first)) { const pool = poolFor(o, d, flt).filter(t => !claimed.has(t.num)); j = judge(o, running, { pool, routes: lns, best: Math.max(0, ...pool.map(t => bestUse(t.num))) }); if (j.ok) { j.depot = d; break; } }
          return j;
        };
        let lns = timetable(routes, fleet), taken = 0;
        const likely = data.offers.filter(o => !skipped.has(o.key)).map(o => ({ o, j: judged(o, data.running, fleet, lns) })).filter(x => x.j.ok).sort((a, b) => b.j.profit / b.j.trucks.length - a.j.profit / a.j.trucks.length).map(x => x.o);
        for (const o of likely) {
          if (!dry && !runNight) break;
          if (taken >= NIGHT.perPass || load('nightAccepts', []).filter(t => Date.now() - t < 864e5).length >= NIGHT.maxPerDay) break;
          await toContracts();
          const depot = await offerDepot(o); if (!depot) continue;
          const fresh = readContracts(), order = depotOrder(o, fleet, depot), j = judged(o, fresh.running, fleet, lns, depot);
          if (!j.ok) { if (dry) actions.push('not ' + o.pair + ': ' + j.reason); else { skipped.set(o.key, j.reason); log('Recurring: not ' + o.to + ', ' + j.reason); } continue; }
          if (dry) { actions.push('would accept ' + o.units + ' ' + o.cargo + ' ' + o.pair + ' (' + j.trucks.map(n => '#' + n).join(' ') + ' at ' + j.departures.map(hhmm).join(' ') + (j.shared ? ', shares a truck' : ', own trucks') + ', about EUR ' + j.profit.toFixed(0) + '/night)'); continue; }
          const km = load('km', {}); km[o.pair] = o.km; save('km', km);
          const got = await acceptRecurring(o);
          if (got !== true) { skipped.set(o.key, got); log('Recurring: not ' + o.to + ', ' + got); continue; }
          accepted = true; taken++; nightSig = '';
          await freshPage();                                  // then the next pass sets up the route from a complete list (an accepted contract without a route is always repaired)
        }
      }
      await toContracts();
      const after = readContracts();
      nightNote = 'Night: ' + after.running.length + ' recurring contract(s)' + (nightWarn ? '' : ', covered');
      log('Recurring: ' + (nightWarn || after.running.length + ' contract(s) covered'));
      if (!dry) { nightSig = accepted ? '' : sig; nightAt = Date.now(); lastError = ''; }
    } finally {
      await closeEditor();
      if (!onContracts() && tab(/^CONTRACTS/i)) await click(() => tab(/^CONTRACTS/i), false);
    }
  }
  async function night(dry) {
    try { await nightPass(dry); }
    catch (e) {
      if (e instanceof Again) { nightSig = ''; nightWarn = ''; retryAt = 0; render(); return; }
      // a night problem never stops the day jobs; it is shown in red and tried again later
      nightWarn = e.message;
      nightSig = '';          // unchanged contracts must not skip the pass that clears the warning
      // cheap read errors happen before any click and may retry at once; anything later waits 5 minutes
      if (actions.length || ownForm || !onContracts() || !/filter|readable|heading/.test(e.message)) retryAt = Date.now() + 5 * 60000;
      log('Recurring: ' + e.message);
      lastError = e.message;
    }
    render();
  }

  // ---------------------------------------------------------------- bus line
  let busDone = 0, busCut = false, busNote = '', busWarn = '', busAt = restoreDue(load('dirDue', {}).bus, Date.now());
  const lineForm = () => { const p = panel(); if (!p) return null; const b = [...p.querySelectorAll('button[type=submit]')].find(x => /^(Save|Create) line$/.test(txt(x))); return b ? b.closest('form') : null; };
  const lineRows = () => { const p = panel(); return !p ? [] : [...p.querySelectorAll('li')].filter(li => /(^|\n)Line \d+(\n|$)/.test(li.innerText)); };
  const lineRow = n => lineRows().find(li => { const l = PARSE.line(li.innerText); return l && l.number === n; });
  const inLine = re => { const f = lineForm(); return f && [...f.querySelectorAll('button')].find(b => re.test(txt(b))); };
  const labelOf = i => txt(i.closest('label') || i.parentElement);
  const toRoutes = () => goTab(/^ROUTES/i, () => panelButton(/^New line$/));
  const toMap = async () => {
    const links = () => [...document.querySelectorAll('a[href="/play"]')];
    const back = () => links().find(a => /Back to the map/.test(a.textContent)) || (/\/play\/.+/.test(location.pathname) ? links().find(a => /^Map$/.test(a.textContent.trim())) : null);
    if (back()) { await gate('the map'); await click(back); need(await waitFor(() => tab(/^CONTRACTS/i)), 'map did not load'); await nap(1000); }
  };
  // without a ticked bus a line exists but nothing ever leaves; a single line gets every bus no other line has
  const busBoxes = () => [...lineForm().querySelectorAll('input[type=checkbox]')].filter(i => /#\d+/.test(labelOf(i)));
  const busNum = i => +labelOf(i).match(/#(\d+)/)[1];
  const tickedBuses = () => busBoxes().filter(i => i.checked).map(busNum);
  async function tickBuses(all, taken) {
    need(busBoxes().length, 'no bus can be picked for the line');
    const picks = busPicks(busBoxes().map(i => ({ num: busNum(i), checked: i.checked, disabled: i.disabled })), taken, all);
    for (const k of picks) { busBoxes()[k].click(); await nap(400); }
    need(tickedBuses().length, 'no bus can be picked for the line (every bus here runs another line)');
    return picks.length;
  }
  async function tickRoundTrip() {
    const box = () => [...lineForm().querySelectorAll('input[type=checkbox]')].find(i => /^Round trip/.test(labelOf(i)));
    need(box(), 'line editor changed: no "Round trip"');
    if (box().checked) return false;
    box().click(); await nap(900);
    need(box().checked, 'round trip not set');
    return true;
  }
  const lineStops = () => [...lineForm().querySelectorAll('button[aria-label]')].map(b => (b.getAttribute('aria-label').match(/^Remove (?!band )(.+)$/) || [])[1]).filter(Boolean);
  // v0.34.39: the game replaced the stop <select> by a combobox button ("Add a stop", aria-expanded, aria-controls -> a listbox of [role=option], aria-label = stop name).
  // The old <select> is still used when a game version shows it. A stop that is not offered is skipped with a log line (the pass goes on with the others).
  async function addStops(wanted) {
    const legacy = () => [...lineForm().querySelectorAll('select')].find(x => [...x.options].some(o => o.text.trim() === 'Add a stop'));
    const trigger = () => [...lineForm().querySelectorAll('button[aria-expanded]')].find(b => /^Add a stop$/.test(txt(b)));
    const listbox = () => { const t = trigger(), id = t && t.getAttribute('aria-controls'); return id ? document.getElementById(id) : null; };
    const options = () => { const l = listbox(); return l ? [...l.querySelectorAll('[role=option]')] : []; };
    const nameOf = o => (o.getAttribute('aria-label') || txt(o)).trim();
    const shut = async () => { const t = trigger(); if (t && t.getAttribute('aria-expanded') === 'true') { t.click(); await nap(300); } };
    let added = 0;
    for (const name of wanted.filter(n => !lineStops().includes(n))) {
      if (legacy()) {
        const o = need([...legacy().options].find(x => x.text.trim() === name), 'cannot add the stop ' + name);
        setValue(legacy(), o.value);
      } else {
        const t = need(trigger(), 'line editor changed: no "Add a stop" control');
        if (t.getAttribute('aria-expanded') !== 'true') { t.click(); await nap(400); }
        need(await waitFor(() => options().length, 4000), 'the stop list did not open');
        const o = options().find(x => nameOf(x) === name);
        if (!o) { log('Bus: stop not offered, skipped: ' + name); continue; }
        o.click();
      }
      need(await waitFor(() => lineStops().includes(name), 4000), 'stop not added: ' + name);
      added++;
    }
    await shut();
    return added;
  }
  // where the stops are, read from the game's own map; null if it cannot be read
  function stopPoints() {
    try {
      const el = document.querySelector('.maplibregl-map');
      let f = el && el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
      for (let depth = 0; f && depth < 60; depth++, f = f.return)
        for (let h = f.memoizedState, i = 0; h && i < 80; h = h.next, i++) {
          const v = h.memoizedState, map = v && (v.getStyle ? v : v.current);
          if (map && typeof map.getStyle === 'function') return map.getStyle().sources.stops.data.features
            .map(x => ({ name: x.properties.label, lon: x.geometry.coordinates[0], lat: x.geometry.coordinates[1] }));
        }
    } catch (e) { /* the game changed its map: the order is left as it is */ }
    return null;
  }
  // stops in map order (straight line, no zigzag): less travel time for riders. Of the two directions, the one
  // that needs fewer moves. Returns the number of moves.
  async function orderStops() {
    if (lineStops().length < 3) return 0;
    const at = stopPoints(), points = lineStops().map(n => at && at.find(p => p.name === n));
    if (points.some(p => !p)) { log('Bus: stop positions not readable, order left as it is'); return 0; }
    const path = bestPath(points), steps = want => { const now = lineStops(); return want.reduce((c, n) => { const k = now.indexOf(n); now.splice(k, 1); return c + k; }, 0); };
    const back = [...path].reverse(), want = steps(back) < steps(path) ? back : path;
    let moved = 0;
    for (let k = 0; k < want.length; k++) {
      while (lineStops().indexOf(want[k]) > k) {
        const before = lineStops().indexOf(want[k]);
        need(await click(() => [...lineForm().querySelectorAll('button[aria-label]')].find(b => b.getAttribute('aria-label') === 'Move ' + want[k] + ' up')), 'cannot move the stop ' + want[k]);
        need(await waitFor(() => lineStops().indexOf(want[k]) < before, 4000), 'stop not moved: ' + want[k]);
        moved++;
      }
    }
    return moved;
  }
  // the lap time shows up a moment after the editor (seen Dec 19): wait for it, else the interval would silently stay
  const fleetInterval = async () => busInterval(await waitFor(() => PARSE.lapMinutes(lineForm().innerText), 6000), tickedBuses().length);
  async function setInterval_(minutes) {
    const r = [...lineForm().querySelectorAll('input[type=radio]')].find(i => /^Every N minutes/.test(labelOf(i)));
    need(r, 'line editor changed: no "Every N minutes"');
    if (!r.checked) { r.click(); await nap(900); }
    const num = () => lineForm().querySelector('input[type=number]');
    const times = () => [...lineForm().querySelectorAll('input[type=time]')];
    need(num() && times().length === 2, 'line editor changed: interval fields');
    setValue(num(), String(minutes)); await nap(300);
    setValue(times()[0], BUS.from); await nap(300);
    setValue(times()[1], BUS.to); await nap(500);
    need(+num().value === minutes, 'interval not set');
  }
  async function submitLine() {
    need(await click(() => inLine(/^(Save|Create) line$/)), 'Save is disabled');   // exactly one click
    if (!(await waitFor(() => !lineForm(), 15000))) {
      // say what the game answered: every line of the form text that sits after the interval fields and is not the lap-time line
      const f = lineForm(), tail = ((f && f.innerText) || '').split('\n').map(l => l.trim()).filter(l => l && !/^(Create line|Save line|Cancel|A lap takes)/.test(l) && !/^Stoltra /.test(l)).slice(-6).join(' | ');
      need(false, 'game refused the line (form says: ' + tail.slice(0, 300) + ')');
    }
    await nap(1500);
  }
  async function openLineEditor(find) {
    await gate('the line editor');
    need(await click(find, false), 'cannot open the line editor');
    ownForm = true;
    need(await waitFor(lineForm), 'line editor did not open');
    await nap(1200);
  }
  const editLine = n => openLineEditor(() => lineRow(n) && buttonIn(lineRow(n), /^Edit$/));
  // depot: index in the form's "Bus depot" list (0 = first). The form lists only that depot's buses; null = leave the game's choice.
  async function createLine(stops, interval, dry, depot, held) {
    await openLineEditor(() => panelButton(/^New line$/));
    const name = need([...lineForm().querySelectorAll('input')].find(i => i.type === 'text'), 'no name field');
    setValue(name, BUS.name); await nap(300);
    const ds = [...lineForm().querySelectorAll('select')].find(x => [...x.options].some(o => /^Bus depot \d+/.test(o.text.trim())));
    if (ds && depot !== null && depot !== undefined && ds.options[depot]) { setValue(ds, ds.options[depot].value); await nap(900); }
    await addStops(stops);
    need(lineStops().length >= 2, 'fewer than 2 of the stops are offered');
    await orderStops();
    await tickRoundTrip();
    await setInterval_(interval);
    await tickBuses(true, busTaken(held, 'new'));
    const buses = tickedBuses(), fleet = await fleetInterval();
    if (fleet && fleet !== interval) await setInterval_(fleet);
    if (dry) { held.set('new', buses); return closeLine(); }
    const before = lineRows().length;
    await submitLine();
    need(lineRows().length > before, 'line saved but not listed');
    held.set('new', buses);
  }
  async function readLineStats(n) {
    need(await click(() => lineRow(n) && [...lineRow(n).querySelectorAll('a')].find(a => /^Statistics$/.test(txt(a)))), 'no line statistics');
    const main = () => (document.querySelector('main') || document.body).innerText;
    // the game sometimes answers "Could not load the statistics." (0.34): then the line is still served (stops, buses), only its profit is unknown
    const failed = () => /Could not load the statistics/.test(main());
    const got = await waitFor(() => PARSE.lineStats(main()) || failed(), 25000);
    let s = null;
    if (got && !failed()) {
      const all = () => [...document.querySelectorAll('button,a')].find(b => /^All time$/.test(txt(b)));
      if (all()) { await click(all); await nap(2500); }
      s = await waitFor(() => PARSE.lineStats(main()), 12000) || null;
    }
    if (!s) log('Bus: line ' + n + ' statistics not available, keeping its timetable');
    await toMap();
    return s || { profit: 0, revenue: 0, costs: 0, unreadable: true };
  }
  async function busBuildings() {
    // a building left open stays open across tabs; its "All depots" button leads back to the list
    const listed = () => /bus stops/i.test((panel() || {}).innerText || ''), back = () => panelButton(/^All (depots|buildings)$/);
    await goTab(/^BUILDINGS/i, () => listed() || back());
    if (!listed()) { await gate('the Buildings list'); need(await click(back, false), 'open the Buildings list'); need(await waitFor(listed), 'the Buildings list did not open'); await nap(700); }
    // Dec 19 2026: the game folds the stop list behind a "Your bus stops 79" heading button (aria-expanded=false); the names and the
    // "79 of 170 bus stops" line only exist once it is open. Since then every pass said "bus buildings not readable" (no line was touched).
    const fold = () => panelButton(/^Your bus stops\b/);
    if (fold() && fold().getAttribute('aria-expanded') === 'false') {
      need(await click(fold, false), 'open the bus stop list');
      need(await waitFor(() => /\d+ of \d+ bus stops/.test((panel() || {}).innerText || '')), 'the bus stop list did not open');
      await nap(300);
    }
    const b = need(PARSE.busBuildings(panel().innerText, typeNames()), 'bus buildings not readable');
    need(b.names.length + b.building === b.stops, 'bus stop names not readable');   // stops still being built have no name line yet
    return b;
  }
  const isPaused = n => PARSE.line(need(lineRow(n), 'line ' + n + ' is gone').innerText).paused;
  async function pauseLine(n) {
    need(await click(() => lineRow(n) && buttonIn(lineRow(n), /^Pause line$/)), 'cannot pause line ' + n);
    await nap(1500);
  }
  // one line: both ways, its stops in the shortest order, "Every N minutes" tuned on its own profit, a bus on it
  async function tuneLine(line, only, trials, dry, done, held) {
    const tag = 'line ' + line.number + ': ';
    let t = trials[line.number];
    if (isPaused(line.number)) {
      if (t && t.paused && t.stops === line.stops.length) return { note: tag + 'paused, loses money even every ' + t.interval + ' min', rate: 0 };
      if (!dry) need(await click(() => lineRow(line.number) && buttonIn(lineRow(line.number), /^Resume line$/)), 'cannot resume line ' + line.number);
      done.push(tag + 'resume'); await nap(1500);
    }
    const stats = await readLineStats(line.number);
    await toRoutes();
    await editLine(line.number);
    const changes = [];
    const added = await addStops(line.stops);
    if (added) { changes.push('add ' + added + ' stop(s)'); if (await orderStops()) changes.push('stops in map order'); }
    if (await tickRoundTrip()) changes.push('round trip on');
    // "Time bands" is a timetable set by hand (rush hours get more buses): stops and buses are kept right, the times stay
    const banded = [...lineForm().querySelectorAll('input[type=radio]')].find(i => /^Time bands/.test(labelOf(i)));
    if (banded && banded.checked) {
      const n = await tickBuses(only, busTaken(held, line.number));
      held.set(line.number, tickedBuses());
      if (n) changes.push('tick ' + n + ' bus(es)');
      if (!dry && changes.length) await submitLine();
      else await closeLine();
      delete trials[line.number];
      done.push(...changes.map(c => tag + c));
      return { note: tag + 'time bands · total EUR ' + stats.profit.toFixed(0) + (stats.satisfaction === undefined ? '' : ' · satisfaction ' + stats.satisfaction), rate: null };
    }
    const ticked = await tickBuses(only, busTaken(held, line.number));
    held.set(line.number, tickedBuses());
    if (ticked) changes.push('tick ' + ticked + ' bus(es)');
    const fleet = await fleetInterval();
    const mode = [...lineForm().querySelectorAll('input[type=radio]')].find(i => /^Every N minutes/.test(labelOf(i)));
    const current = mode && mode.checked ? +((lineForm().querySelector('input[type=number]') || {}).value || 0) : 0;
    if (stats.unreadable) {   // no profit figure: the interval still follows the fleet, but nothing is slowed or paused on a guess
      if (fleet && fleet !== current) { changes.push('timetable every ' + fleet + ' min'); await setInterval_(fleet); }
      if (!dry && changes.length) await submitLine(); else await closeLine();
      done.push(...changes.map(c => tag + c));
      return { note: tag + 'statistics not available' + (changes.length ? ' · ' + changes.join(', ') : ''), rate: null };
    }
    const now = Date.now();
    // a changed line starts a new comparison: what it earned before says nothing about the new one
    if (!t || t.paused || t.interval !== current || changes.length) t = { interval: current || fleet || BUS.start, at: now, profit: stats.profit, fresh: added > 0 };
    const hours = serviceMinutes(berlinMinutes(new Date(t.at)), (now - t.at) / 60000) / 60;
    const next = tune(t, hours, stats.profit - t.profit, fleet);
    const rate = next.rate !== undefined ? next.rate : hours >= BUS.lossHours ? (stats.profit - t.profit) / hours : null;
    const interval = next.action === 'change' ? next.interval : t.interval;
    if (!current) changes.push('timetable every ' + interval + ' min');
    else if (next.action === 'change') changes.push('interval ' + current + ' -> ' + interval + ' min' + (next.rate === undefined ? '' : ' (EUR ' + next.rate.toFixed(0) + '/h)'));
    if (!current || next.action === 'change') await setInterval_(interval);
    if (next.action === 'change') t = { interval, at: now, profit: stats.profit, slowed: !!next.slowed };
    else if (next.action === 'keep') t = { interval, at: now, profit: stats.profit, slowed: !!t.slowed };
    if (!dry && changes.length) await submitLine();
    else await closeLine();
    if (next.action === 'pause' && !dry) { await pauseLine(line.number); t.paused = true; changes.push('paused: it loses money even every ' + interval + ' min'); }
    trials[line.number] = Object.assign(t, { stops: line.stops.length });   // a paused line gets a new try when it gains a stop
    done.push(...changes.map(c => tag + c));
    return { note: tag + 'every ' + interval + ' min · total EUR ' + stats.profit.toFixed(0) + (stats.satisfaction === undefined ? '' : ' · satisfaction ' + stats.satisfaction) + (rate === null ? ' · measuring' : ''), rate };
  }
  // check every line of the game, then edit, add or pause as planLines says
  async function busPass(dry) {
    need(!lineForm(), 'a line editor is open - close it');
    const done = [];
    const saved = load('bus', null), trials = (saved && saved.trials) || {};
    try {
      const b = await busBuildings();
      await toRoutes();
      const list = [], held = new Map();
      for (const row of lineRows().map(li => PARSE.line(li.innerText))) {
        await editLine(row.number);
        list.push({ number: row.number, name: row.name, paused: row.paused, stops: lineStops() });
        held.set(row.number, tickedBuses());
        await closeLine();
      }
      log('Bus: ' + list.length + ' line(s), ' + b.stops + ' stops, ' + b.buses + ' bus(es)');
      // where each stop is: a stop on no line joins the line whose stops are nearest, if one is within BUS.joinKm
      const at = stopPoints();
      const near = at && ((name, kept) => {
        const me = at.find(p => p.name === name); if (!me) return null;
        const km = (a, c) => Math.hypot((a.lon - c.lon) * Math.cos(a.lat * Math.PI / 180), a.lat - c.lat) * 111;
        let best = null;
        for (const k of kept) for (const sn of k.stops) { const q = at.find(p => p.name === sn); const d = q && km(me, q); if (d !== undefined && d !== null && (!best || d < best.d)) best = { d, number: k.number }; }
        return best && best.d <= BUS.joinKm ? best.number : null;
      });
      const todo = planLines(list, b.names, b.buses, b.depots, near);
      for (const n of todo.pause) if (!isPaused(n)) { if (!dry) await pauseLine(n); done.push('line ' + n + ': pause, not needed'); }
      if (todo.create) {
        log('Bus: setting up a new line');
        // Dec 19 2026: the form has a "Bus depot" list and a bus can serve one line only; the lines already hold the buses of depots 1 and 2
        // ("A bus runs another line"), so the new line tries the last depot first and goes back one depot at a time
        const nDepots = Math.max(1, b.depots || 1);
        for (let d = nDepots - 1; d >= 0; d--) {
          try { await createLine(todo.create, BUS.start, dry, d, held); break; }
          catch (e) { if (d === 0 || !/runs another line|no bus can be picked/.test(e.message)) throw e; log('Bus: depot ' + (d + 1) + ' has no free bus, trying depot ' + d); await closeLine(); }
        }
        done.push((dry ? 'would create' : 'created') + ' line ' + BUS.name + ' both ways, interval by its buses and lap time');
      }
      const results = [], wasOn = runBus;
      // switched off meanwhile (an update waits for the pass to end): the line under way is finished, the next one is not begun
      // steps the engine has ready go first too: they are worth more than a check, and the pass goes on with the next line after them
      const left = dry ? todo.keep : linesLeft(todo.keep, busDone);
      for (const line of left) { if (wasOn && !runBus) break; if (!dry && results.length && engineDue()) { busCut = true; break; } if (!dry) await breathe(toRoutes); log('Bus: checking line ' + line.number), results.push(await tuneLine(line, todo.keep.length === 1, trials, dry, done, held)); if (!dry) busDone = line.number; }
      if (!busCut && !dry) busDone = 0;
      if (!dry) save('bus', { trials });
      const rates = results.map(r => r.rate);
      const net = !results.length || results.length < todo.keep.length || rates.includes(null) ? null : rates.reduce((a, r) => a + r, 0) * BUS.dayHours - upkeepPerDay(b);
      busNote = results.map(r => r.note).join(' | ') + (net === null ? '' : ' · ' + (net >= 0 ? '+' : '-') + 'EUR ' + Math.abs(net).toFixed(0) + '/day after upkeep');
      if (!results.length) busNote = todo.create ? done[done.length - 1] : 'A line needs two bus stops';
      return done;
    } finally {
      await closeLine();
      await toMap();
      await toContracts();
    }
  }
  async function closeLine() {
    if (ownForm && lineForm()) await click(() => inLine(/^Cancel$/), false);
    if (!lineForm()) ownForm = false;
  }
  async function bus(dry) {
    let done = null;
    log('Bus: checking' + (dry ? ' (dry run)' : ''));
    try {
      busCut = false; done = await busPass(dry); busWarn = '';
      if (busCut) { busAt = 0; log('Bus: the engine goes first, then on after line ' + busDone); return done; }
      busAt = Date.now() + BUS.everyMin * 60000;
      log('Bus: ' + (done.length ? done.join(', ') : 'nothing to change') + (dry ? '' : ', next check in ' + BUS.everyMin + ' min'));
    }
    catch (e) { busWarn = 'Bus: ' + e.message; busAt = Date.now() + 10 * 60000; log(busWarn); }
    render();
    return done;
  }

  // ---------------------------------------------------------------- route watch: reads and reports, never changes anything
  let advice = load('advice', null), watchAsked = false;   // only "check now" starts the advisor
  async function buildingsList() {
    const listed = () => /Your depots/i.test((panel() || {}).innerText || '') && !panelButton(/^All (depots|buildings)$/), back = () => panelButton(/^All (depots|buildings)$/);
    await goTab(/^BUILDINGS/i, () => listed() || back());
    if (!listed()) { await gate('the Buildings list'); need(await click(back, false), 'open the Buildings list'); need(await waitFor(listed), 'the Buildings list did not open'); await nap(700); }
    // the game folds the production buildings behind a "Production 29" heading: without this the goods planner sees none of them
    const fold = () => [...panel().querySelectorAll('button[aria-expanded]')].find(b => /^Production\s*\d+$/.test(txt(b)));
    if (fold() && fold().getAttribute('aria-expanded') === 'false') { await click(fold, false); await nap(700); }
  }
  // each depot's offer slots: open it, read, go back
  async function readDepotOffers(listText) {
    const found = [];
    for (const m of listText.matchAll(/^Depot (\d+) · level/gm)) {
      await buildingsList();
      need(await click(() => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith('Depot ' + m[1] + ' ·'))), 'cannot open depot ' + m[1]);
      const d = need(await waitFor(() => panel() && panelButton(/^All depots$/) && PARSE.depotOffers(panel().innerText)), 'depot ' + m[1] + ' not readable');
      found.push({ n: +m[1], ...d });
    }
    await buildingsList();
    return found;
  }
  // v0.38.0: the Director's recipe switches (PLAN.recipeSwitch); one click each, gone = done
  async function setRecipe(key, to, hook) {
    const name = placeName(key), button = () => panel() && panelButton(recipeButton(to));
    await buildingsList();
    need(await click(() => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith(name + ' · '))), 'cannot open ' + name);
    need(await waitFor(button, 8000), 'the game does not offer ' + to);
    if (hook) await hook('recipe-click');
    need(await click(button), 'cannot switch');
    need(await waitFor(() => !button(), 8000), 'switch not confirmed');
  }
  // ================================================================== the engine, live side (docs/engine-design.md): compute in a worker, act through one executor per kind of operation
  const ENGINE = engineModel(PLAN), RUN = { everyMin: 15, workers: 4, freshMin: 12, maxMs: 6 * 60000, landMax: 15000, trees: 4, pendMin: 3, pendHours: 14, can: ['build', 'upgrade', 'depot', 'recipe', 'skill', 'dropRoute', 'move', 'route', 'truck', 'buses', 'line', 'dropLine', 'bus'] };
  let runEngine = load('runningEngine', false), engineNote = '', engineBusy = 0, engineResult = null, engineAt = 0, engineError = 0, workerUrl = null;
  function setEngine(v) { runEngine = v; save('runningEngine', v); nextLook = 0; engineAt = 0; engineError = 0; log('Engine: ' + (v ? 'on' : 'off')); if (v) pressed = true; render(); }
  function engineInputNow() {
    const miss = ['company', 'depots', 'routes', 'buildings'].filter(k => !world[k]); if (miss.length) return { miss };
    const w = Object.fromEntries(['company', 'depots', 'routes', 'buildings', 'stops'].map(k => [k, world[k] ? world[k].data : null]));
    return ENGINE.engineInput(w, { steps: load('engineSteps', []), soldAt: load('soldAt', {}), probes: load('probes', {}), prices: load('prices', {}), buyers: load('buyers', {}), earnings: load('earnings', null), usage: load('usage', null), trees, bank: load('bank', null), swapped: load('swapped', {}), ledger: load('ledger', []), lineChanged: load('lineChanged', {}) }, Date.now(), { ...FACTS, spacingKm: Math.max(FACTS.spacingKm, load('spacingKm', 0)), build: load('buildFacts', {}) });
  }
  // the search is split over a few workers of the page; the page itself stays free
  function engineCompute() {
    const src = engineInputNow(); if (src.miss) { engineNote = 'waiting for the game data: ' + src.miss.join(', '); return; }
    if (!workerUrl) workerUrl = URL.createObjectURL(new Blob(['var module={exports:{}};(' + plaMain.toString() + ')();const E=module.exports.ENGINE;onmessage=e=>{const d=e.data;try{if(d.part!==undefined)postMessage({part:E.searchPart(d.src,d.part,d.of)});else{const p=E.planCompany(d.src,d.found);postMessage({agenda:E.agenda(d.src,p,d.opt)});}}catch(x){postMessage({error:String(x&&x.stack||x).slice(0,400)});}};'], { type: 'text/javascript' }));
    const t0 = Date.now(), of = Math.max(1, Math.min(RUN.workers, (navigator.hardwareConcurrency || 4) - 1)), found = [], all = [...Array(of)].map(() => new Worker(workerUrl)); let left = of, over = false;
    engineBusy = t0;
    const end = (err, res) => { if (over) return; over = true; clearTimeout(limit); all.forEach(w => w.terminate()); engineBusy = 0; engineAt = Date.now(); if (err) { engineError++; log('Engine: the calculation failed: ' + err); return; } engineError = 0; engineResult = { ...res, took: Math.round((Date.now() - t0) / 1000), acted: false }; save('engineAgenda', { at: res.at, wanted: res.wanted, marginal: res.marginal, took: engineResult.took, ranking: res.ranking, money: res.money }); log('Engine: ' + res.start.length + ' steps can start now, ' + res.wait.length + ' wait (calculated in ' + engineResult.took + ' s); best: ' + (res.ranking[0] ? res.ranking[0].what.slice(0, 160) + ' +EUR ' + res.ranking[0].netDay + '/day, ' + res.ranking[0].state : 'nothing')); pressed = pressed || res.start.length > 0; nextLook = 0; };
    const limit = setTimeout(() => end('no answer within ' + RUN.maxMs / 60000 + ' min'), RUN.maxMs), opt = { can: RUN.can, holds: { ...load('engineHolds', {}), ...Object.fromEntries(pending().flatMap(p => p.keys.map(k => [k, Date.now() + 864e5]))) }, fails: load('engineFails', {}), factor: load('engineFactor', {}), under: pending().flatMap(p => p.keys) };
    all.forEach((w, part) => {
      w.onerror = e => end(e.message || 'worker error');
      w.onmessage = e => { const d = e.data; if (d.error) return end(d.error); if (d.agenda) return end(null, d.agenda); found.push(...d.part); if (!--left) all[0].postMessage({ src, found, opt }); };
      w.postMessage({ src, part, of });
    });
  }
  // when to calculate: on schedule, after an error with a growing pause, and at once when a place for works or a larger sum became free
  function engineTick() {
    if (!histReady || engineBusy || (engineResult && !engineResult.acted && engineResult.start.length)) return;
    takeEarly();
    const b = world.buildings && world.buildings.data.buildings, d = world.depots && world.depots.data.depots; if (!b || !d) return;
    const works = b.concat(d).filter(x => x.construction).length, was = load('engineWorks', null), wait = engineError ? [1, 5, 15, 30][Math.min(engineError - 1, 3)] : works < (was || 0) ? 0 : RUN.everyMin;
    if (was !== works) save('engineWorks', works);
    if (Date.now() - engineAt < Math.max(wait, engineAt ? 1 : 0) * 60000 && works >= (was || 0)) return;
    engineCompute();
  }
  // packages under way: their next step waits for a truck to come home. They survive a reload and are finished before anything new
  const canReplace = (cash, sale, price, bare) => cash + sale * 0.9 - bare >= price;
  // sold, and the new one not bought yet: this is never given up
  const owes = p => [p.bus].concat(Object.values(p.truck || {})).some(s => !!s && !!s.gone && !s.bought);
  const pending = () => load('enginePending', []), savePending = p => save('enginePending', p), later = why => Object.assign(new Abort(why), { wait: true });
  let pendAt = 0; const engineDue = () => runEngine && (Date.now() - ((load('earnings', null) || {}).at || 0) > MEASURE.everyMin * 60000 || (engineResult && !engineResult.acted) || (engineResult && Date.now() - servAt > 3 * 60000 && serviceNow().length > 0) || (pending().length > 0 && Date.now() - pendAt > RUN.pendMin * 60000));
  // carries a package out as far as it goes now; true = finished
  // A step that was begun once (the page or the PC went off, or the game had not shown the result yet): does the game show its result by now? Then it is not done twice, and its way back is written down
  function stepDone(o, p) {
    const b = o.key && world.buildings.data.buildings.find(x => x.key === o.key), undo = x => { (p.undo = p.undo || []).push(x); };
    if (o.op === 'recipe') { if (!b || !b.recipe || b.recipe.id !== o.to) return false; if (!(p.undo || []).some(x => x.op === 'recipe' && x.key === o.key)) undo({ op: 'recipe', key: o.key, from: o.to, to: o.from }); return true; }
    if (o.op === 'upgrade') return !!b && (b.level >= o.level || !!(b.construction && b.construction.toLevel >= o.level));
    if (o.op === 'depot') { const d = world.depots.data.depots.find(x => 'Depot ' + x.number === o.key && x.mode === 'freight'); return !!d && (d.level >= o.level || !!(d.construction && d.construction.toLevel >= o.level)); }
    if (o.op === 'build') return !!b;
    if (o.op === 'move') return !!b && !!b.pos && kmBetween(b.pos, o.to) < 3 && !(o.from && kmBetween(b.pos, o.from) < 0.05);
    if (o.op === 'dropRoute') return false;   // looks for itself
    if (o.op !== 'route') return false;
    const real = n => n < 0 ? p.refs[n] : n, add = o.add.map(real), same = (r, l) => r.stops.length === l.length && l.every((s, i) => !s.at || r.stops[i].at === s.at), old = o.id && world.routes.data.routes.find(x => x.number === o.id);
    if (o.id) { if (!old || !add.every(n => old.vehicles.includes(n)) || o.remove.some(n => old.vehicles.includes(n)) || (o.changed && !same(old, o.stops))) return false; p.route = o.id; undo({ op: 'route', id: o.id, depot: old.depot, goods: o.goods, was: o.stops, stops: o.was || o.stops, add: o.remove, remove: add, changed: o.changed, lapMin: 0 }); }
    else { const made = add.length && world.routes.data.routes.find(x => x.kind !== 'passenger' && add.every(n => x.vehicles.includes(n)) && same(x, o.stops)); if (!made) return false; p.route = made.number; undo({ op: 'dropRoute', id: made.number, key: o.stops[0].label }); }
    p.held = (p.held || []).filter(n => !add.includes(n)).concat(o.remove); return true;
  }
  async function carry(p) {
    while (p.i < p.ops.length) {
      if (!runEngine) return false;
      const o = p.ops[p.i];
      try { if (p.begun !== p.i) { p.begun = p.i; savePending(pending().filter(x => x.at !== p.at).concat(p)); } else if (stepDone(o, p)) { log('Engine: ' + o.op + ' ' + (o.key || o.id || p.route || '') + ' was done before the interruption'); p.i++; p.begun = -1; savePending(pending().filter(x => x.at !== p.at).concat(p.i < p.ops.length ? p : [])); continue; }
        await engineDo(o, p); p.i++; p.why = ''; p.did = (p.did || 0) + 1; p.again = 0; }
      catch (e) {
        if (!(e instanceof Abort) && !(e instanceof Unsafe)) { await undoPlan(p); throw e; }
        // the page was not ready: once more from the start of this step
        if (!e.wait && /not readable|did not open|no map|cannot open|not in the shop yet/.test(e.message) && (p.again = (p.again || 0) + 1) <= 1) { await toMap(); continue; }
        if (/fault while saving/.test(e.message)) { p.faults = (p.faults || 0) + 1; if (p.faults > 3) e.wait = false; }
        if (owes(p) || (e.wait && Date.now() - p.at < RUN.pendHours * 36e5)) { if (p.why !== e.message) log('Engine: waiting: ' + e.message + ' (' + p.what.slice(0, 90) + ')'); p.why = e.message; savePending(pending().filter(x => x.at !== p.at).concat(p)); return false; }
        await undoPlan(p); throw e;
      } finally { await toMap(); }
      if (p.ops.length > 1) savePending(pending().filter(x => x.at !== p.at).concat(p.i < p.ops.length ? p : []));
    }
    savePending(pending().filter(x => x.at !== p.at)); await release(p); return true;
  }
  // a plan that cannot be finished: what was changed and can be changed back is changed back, last step first. What cannot (a building, a skill) stays, it does no harm
  async function undoPlan(p) {
    savePending(pending().filter(x => x.at !== p.at)); const back = (p.undo || []).slice().reverse(); p.undo = [];
    if (back.length) { log('Engine: taking back ' + back.length + ' step(s) of: ' + p.what.slice(0, 100)); savePending(pending().concat({ what: 'undo: ' + p.what.slice(0, 160), ops: back, i: 0, at: Date.now(), refs: p.refs || {}, held: p.held || [], keys: ENGINE.keysOf(back), isUndo: true, netDay: 0 })); }
    else await release(p);
  }
  // no truck without a trailer: a tractor that stands alone gets a free trailer of its depot, else a new one of the kind that earns most there
  async function repairTractors() {
    const mine = new Set(pending().flatMap(p => Object.values(p.truck || {}).map(t => t.num).concat(p.held || []))), m = (load('engineAgenda', null) || {}).marginal || {};
    for (const d of world.depots.data.depots) for (const v of d.vehicles || []) {
      if (d.mode !== 'freight' || !v.tractor || v.trailer || v.onJob || v.inService || mine.has(v.num)) continue;
      const kinds = FACTS.vehicles.filter(x => x.model === v.model && x.trailer).sort((a, b) => (m[ENGINE.kindName({ ...v, trailer: b.trailer })] || 0) - (m[ENGINE.kindName({ ...v, trailer: a.trailer })] || 0)), k = kinds[0]; if (!k) continue;
      log('Engine: #' + v.num + ' has no trailer, it gets one'); const op = { op: 'truck', name: k.name, model: v.model, trailer: k.trailer.body, depot: d.number, replaces: v.num, cost: k.trailerPrice };
      savePending(pending().concat({ what: '#' + v.num + ' gets a trailer again', ops: [op], i: 0, at: Date.now(), refs: {}, held: [], keys: ['truck ' + v.num], netDay: 0, truck: { 0: { num: v.num, swap: true, gone: true } } })); return;
    }
  }
  // the routes as the game's server has them now: it sends them when a vehicle's page opens
  async function freshRoutes(since, depot) {
    if (await waitFor(() => world.routes && world.routes.at > since, 1500)) return true;
    const d = world.depots.data.depots.find(x => x.mode === 'freight' && x.number === depot) || world.depots.data.depots.find(x => x.mode === 'freight' && (x.vehicles || []).length); if (!d) return false;
    for (let k = 0; k < 2 && !(world.routes.at > since); k++) { await toMap(); await openDepot(d.number); const v = d.vehicles[k] || d.vehicles[0], link = () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/play/fleet/' + v.id); if (await waitFor(link, 5000)) await click(link); await waitFor(() => world.routes.at > since, 8000); }
    await toMap(); return world.routes.at > since;
  }
  // trucks a package held back from contracts and that are on no route now go back to them
  async function release(p) {
    const on = new Set(world.routes.data.routes.flatMap(r => r.vehicles)), later_ = new Set(pending().filter(x => x.at !== p.at).flatMap(x => x.held || []));
    for (const n of new Set((p.held || []).concat(load('engineHeld', []), p.at ? [] : load('reservedOk', [])))) { const v = truckNow(n); if (!v || on.has(n) || (!v.reserved && world.depots.at > Date.now() - 60000)) { save('engineHeld', load('engineHeld', []).filter(x => x !== n)); continue; } if (v.reserved && !on.has(n) && !later_.has(n)) try { await reserveVehicles([[n, { id: v.id, depot: v.depot }]], false); } catch (e) { if (!(e instanceof Abort)) throw e; save('engineHeld', [...new Set(load('engineHeld', []).concat(n))]); log('Engine: #' + n + ' is still set to Reserved, tried again at the next pass: ' + e.message); } }
  }
  // a record whose outcome the game's newer data proves is closed; only what stays unclear blocks buying
  async function settleOps() {
    for (const r of reconcile().results || []) { const o = openOps().find(x => x.id === r.id); if (!o || !/^(completed|incomplete)$/.test(r.outcome) || Date.now() - o.at < SAFE.settleMs) continue; await opsLog.close(r.id, 'resolved', 'the game shows: ' + r.why); log('Safety: ' + r.kind + ' ' + r.target + ' settled: ' + r.why); }
  }
  // what was done against what was forecast; what lost money and can be taken back is taken back
  function judgeSteps() {
    const steps = load('engineSteps', []), res = ENGINE.judge(steps, load('ledger', []), world.routes.data.routes, Date.now()); if (!res.done.length) return;
    for (const d of res.done) { d.step.verdict = { at: Date.now(), measured: d.measured }; log('Engine: measured: ' + d.step.what.slice(0, 110) + ': EUR ' + d.measured + ' a day, forecast ' + d.forecast + (d.others > 0 ? ' (shared with ' + d.others + ' other steps there)' : '')); }
    for (const s of res.undo) { s.undone = true; log('Engine: it lost money and is taken back: ' + s.what.slice(0, 110)); savePending(pending().concat({ what: 'undo: ' + s.what.slice(0, 160), ops: s.undo, i: 0, at: Date.now() + res.undo.indexOf(s), refs: {}, held: [], keys: ENGINE.keysOf(s.undo), isUndo: true, netDay: 0 })); }
    save('engineSteps', steps); save('engineFactor', res.factor); log('Engine: forecasts corrected: ' + Object.entries(res.factor).map(([k, v]) => k + ' x' + v).join(', '));
  }
  async function enginePass() {
    pendAt = Date.now();
    { const t = (load('earnings', null) || {}).at || 0; await measure(); if (((load('earnings', null) || {}).at || 0) > t) { judgeSteps(); engineAt = 0; } }
    { const all = pending(), keep = all.filter(p => p.i > 0 || p.isUndo || !p.ops.every(o => o.op === 'truck' && o.replaces) || Object.values(p.truck || {}).some(t => t.gone || t.trailerGone)); if (keep.length < all.length) { savePending(keep); log('Engine: ' + (all.length - keep.length) + ' waiting truck swaps dropped, they start when the truck is home'); } }
    for (const p of pending()) { try { if (await carry(p)) { log('Engine: finished: ' + p.what.slice(0, 140)); recordStep({ ...p, first: p.ops }); engineAt = 0; } } catch (e) { if (!(e instanceof Abort)) throw e; failed(p, e.message); } if (!runEngine) return; }
    if (load('engineHeld', []).concat(load('reservedOk', [])).length) await release({ at: 0, held: [] });
    await repairTractors();
    const res = engineResult; if (!res || res.acted) return serviceStep(); res.acted = true;
    if (Date.now() - res.at > RUN.freshMin * 60000) { engineAt = 0; return; }
    if (!load('bank', null) || Date.now() - load('bank', null).at > 36e5) { try { save('bank', { ...(await readMoney()).loans, at: Date.now() }); engineAt = 0; log('Engine: loan room read, calculating again'); return; } catch (e) { if (!(e instanceof Abort)) throw e; log('Engine: bank not read, ' + e.message); } }
    await settleOps();
    if (openOps().some(o => o.kind === 'buy' || o.id === 'damaged')) { log('Engine: an unfinished purchase must be explained first: ' + openOps().filter(o => o.kind === 'buy' || o.id === 'damaged').map(o => o.target + ' (' + ((o.check || {}).why || o.stage) + ')').join(', ')); return; }
    // the buyers are read below, the workshop comes first: nothing pays back faster
    await serviceStep();
    // what the buyers on the routes take an hour: goods nobody has read first, then each buyer every few days
    { const have = load('buyers', {}), known = new Set(Object.values(have).flatMap(b => Object.keys(b.goods || {}))), ask = world.routes.data.routes.filter(r => r.kind !== 'passenger' && !r.paused && r.mode === 'loop').map(r => ({ r, s: r.stops.filter(s => s.actions.includes('sell')) })).filter(x => x.s.length === 1 && !(Date.now() - (have[sellKey(x.s[0])] || { at: 0 }).at < UPGRADE.buyerDays * 864e5)).sort((a, b) => a.r.goods.every(g => known.has(g)) - b.r.goods.every(g => known.has(g)) || a.r.number - b.r.number).map(x => x.r.number), seen = new Set(), first = ask.filter(n => { const g = world.routes.data.routes.find(r => r.number === n).goods.join(); return !seen.has(g) && seen.add(g); }), n = ask.length ? await readBuyers(first.concat(ask.filter(x => !first.includes(x)))) : 0; if (n) { engineAt = 0; log('Engine: ' + n + ' buyers read: ' + Object.entries(Object.values(load('buyers', {})).reduce((o, b) => { for (const [g, x] of Object.entries(b.goods)) o[g] = x.perHour; return o; }, {})).map(([g, x]) => g + ' ' + x).join(', ') + ' an hour'); } }
    // points nobody has a tree for: read a few trees a pass, then judge again
    const unread = world.buildings.data.buildings.filter(b => b.skillPoints > 0 && !treeOf(b.id)).slice(0, RUN.trees); let did = 0;
    for (const b of unread) { if (!await skillPause()) break; try { await openTree(b); did++; } catch (e) { if (!(e instanceof Abort)) throw e; trees[b.id] = { building: b.id, problem: 'its skill tree could not be read', at: Date.now() }; save('trees', trees); log('Engine: ' + e.message); } finally { await toMap(); } }
    if (unread.length) log('Engine: ' + did + ' skill trees read');
    for (const p of res.start) {
      if (!runEngine) return;
      const job = { what: p.what, ops: p.first, later: p.later, netDay: p.netDay, why0: p.why, i: 0, at: Date.now() + did, refs: {}, held: [], keys: ENGINE.keysOf(p.first) };
      try { if (await carry(job)) { const f = load('engineFails', {}); delete f[ENGINE.failKey(p.first)]; save('engineFails', f); recordStep({ ...job, first: p.first }); } did++; }
      catch (e) { if (!(e instanceof Abort) && !(e instanceof Unsafe)) { log('!! Engine: fault in ' + p.what.slice(0, 80) + ': ' + String(e && e.message).slice(0, 160)); } failed(p, e.message); }
      finally { await toMap(); }
    }
    engineAt = did ? 0 : Date.now();   // something changed: look again from the new state
  }
  // Buses and route trucks that are worn out go to the workshop while they stand at home, the worst first, as far as the cash allows without touching the night's other bills
  let servAt = 0;
  const serviceNow = () => { if (!world.depots || !world.routes) return []; const m = ((engineResult || {}).money || {}).reserve || {}, bare = Number.isFinite(m.bare) ? m.bare : m.keep || 5000, skip = load('svcSkip', {}); let left = (world.company ? world.company.data.cash : 0) - bare; const out = []; for (const x of ENGINE.serviceList(world.depots.data.depots, world.routes.data.routes)) { if (!x.home || Date.now() - (booked.get(x.num) || 0) < 36e5 || Date.now() - (skip[x.num] || 0) < 216e5 || x.cost > left) continue; left -= x.cost; out.push(x); } return out; };
  async function serviceStep() {
    servAt = Date.now(); if (!engineResult) return;
    for (const x of serviceNow().slice(0, 4)) {
      if (!runEngine) return; const tag = '#' + x.num, page = () => (document.querySelector('main') || document.body).innerText;
      try {
        await openPlace((x.bus ? 'Bus depot ' : 'Depot ') + x.depot); const link = () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/play/fleet/' + x.id);
        need(await waitFor(link, 6000), tag + ' is not listed'); need(await click(link), 'cannot open the page of ' + tag); need(await waitFor(() => page().includes(tag) && (serviceButton() || /In service/i.test(page())), 20000), 'the page of ' + tag + ' did not load');
        const had = world.company.data.cash, said = await payService({ num: x.num, condition: x.cond }, tag, page, false); if (!/^servicing/.test(said)) { log('Engine: ' + said); continue; }
        // the game's own data must show it: in the workshop, or the money gone
        const seen = await waitFor(() => { const v = world.depots.data.depots.flatMap(d => d.vehicles || []).find(q => q.num === x.num); return (v && (v.inService || v.cond > x.cond + 5)) || world.company.data.cash < had - x.cost * 0.5; }, 15000);
        log('Engine: ' + said + (seen ? '' : ' (the game data do not show it yet)')); recordAct('service', tag + ' at ' + x.cond + ' %', x.cost, tag, x.netDay);
      } catch (e) { if (!(e instanceof Abort)) throw e; log('Engine: ' + tag + ' not serviced: ' + e.message); booked.set(x.num, Date.now() - 30 * 60000); } finally { await toMap(); }
    }
  }
  function failed(p, why) { const what = p.what, id = ENGINE.failKey(p.ops || p.first), f = Object.fromEntries(Object.entries(load('engineFails', {})).filter(([, x]) => Date.now() - x.at < 864e5)), old = f[id]; f[id] = { n: (old ? old.n : 0) + 1, at: Date.now(), why: String(why).slice(0, 200) }; save('engineFails', f); log('Engine: not done: ' + what.slice(0, 120) + ': ' + why); }
  // forecast and what was started, for the check against the measured result
  function recordStep(p) { if (p.isUndo) return; if ((p.none || []).length) { const first = p.first.filter(o => !(o.op === 'route' && p.none.includes(o.id))); if (!first.some(o => o.op !== 'skill')) return; p = { ...p, first, partial: true }; } const worth = n => n > 0 ? bestUse(n) : 0, due = p.first.filter(o => ENGINE.WORKS.includes(o.op)).map(o => ((world.buildings.data.buildings.find(b => b.key === o.key) || world.depots.data.depots.find(d => 'Depot ' + d.number === o.key) || {}).construction || {}).dueAt || 0), swap = p.first.find(o => o.op === 'truck'), got = swap && Object.values(p.truck || {})[0], e = load('earnings', null), old = swap && e && (e.vehicles || []).find(v => v.num === swap.replaces), oldV = swap && truckNow(swap.replaces), age = oldV && oldV.boughtAt && e ? Math.min(7, (e.at - oldV.boughtAt) / 864e5) : 7;
    save('engineSteps', load('engineSteps', []).concat({ at: Date.now(), ready: Math.max(0, ...due), taken: Math.round(p.first.filter(o => o.op === 'route').reduce((n, o) => n + o.add.reduce((a, t) => a + worth(t), 0) - o.remove.reduce((a, t) => a + worth(t), 0), 0)), undo: (p.undo || []).slice().reverse(), made: p.made, truck: got ? got.num : null, fresh: !!(got && swap && got.num !== swap.replaces), before: old ? Math.round(old.profit / Math.max(1, age)) : undefined, what: p.what, ops: p.first, later: (p.later || []).length, partial: p.partial, cost: p.first.reduce((n, o) => n + (o.cost || 0), 0), netDay: p.netDay, why: String(p.why0 || p.why || '').slice(0, 400) }).slice(-200)); recordAct('engine', p.what.slice(0, 200), p.first.reduce((n, o) => n + (o.cost || 0), 0), (p.first[0] || {}).key, p.netDay); }
  // cash that is missing for a decided step is borrowed, exactly the shortfall
  let spent = { at: 0, left: 0 };
  async function engineDo(o, p) {
    const shown = () => need(PARSE.header((document.querySelector('header') || {}).innerText), 'cash not readable').cash, cash = () => Date.now() - spent.at < 60000 ? Math.min(shown(), spent.left) : shown();
    const res = ((engineResult || {}).money || {}).reserve || {}, bare = Number.isFinite(res.bare) ? res.bare : Number.isFinite(res.keep) ? res.keep : 5000;
    // owed = something was sold for it already: then the workshop's share of the reserve may be used, the night's other bills not
    const pay = async (cost, target, run, owed) => { const keep = owed ? bare : res.keep === undefined ? 5000 : res.keep, had = cash(), short = Math.max(0, Math.ceil(cost - (had - keep))); await asAbort(() => guardedBuy(opsLog, { target, depot: null, cost, borrow: short, openBefore: (load('bank', null) || {}).open, upgrade: o.op === 'truck' ? null : { depot: target, level: o.level || 1, ...(o.op === 'build' ? { isNew: true } : {}) }, before: fleetNow().map(v => v.num), ...(o.op === 'truck' ? { depot: o.depot, trailerFor: o.swapOf || null, tractor: o.swapOf ? null : { model: o.model }, trailer: o.trailer } : {}) }, { borrow: (n, hook) => borrow(n, hook), upgrade: run, buy: run })); spent = { at: Date.now(), left: had + short - cost }; await waitFor(() => shown() <= spent.left + 500, 6000); };
    // before anything is sold the new one must be payable from the cash alone, whatever the bank says later
    pay.check = (cost, sale = 0) => need(canReplace(cash(), sale, cost, bare), 'nothing is sold: the new one costs EUR ' + Math.round(cost) + ' and the cash does not cover it after the night\'s bills');
    if (o.op === 'upgrade' || o.op === 'depot') { const name = o.op === 'depot' ? o.key : placeName(o.key); let said = ''; await pay(o.cost, name, async hook => { said = await upgradeDepot({ depot: name, level: o.level, cost: o.cost, days: '?' }, hook); }); need(/upgrading to level/.test(said), said); if (o.op === 'upgrade') need(await waitFor(() => { const b = world.buildings.data.buildings.find(x => x.key === o.key); return b && (b.level >= o.level || (b.construction && b.construction.toLevel === o.level)); }, 20000), 'the game data does not show the works at ' + name); log('Engine: ' + name + ' to level ' + o.level + ', EUR ' + o.cost); }
    else if (o.op === 'build') await buildNew(o, pay, p);
    else if (o.op === 'recipe') { await asAbort(() => guarded(opsLog, 'recipe', o.key, o, 0, hook => setRecipe(o.key, o.to, hook))); need(await waitFor(() => { const b = world.buildings.data.buildings.find(x => x.key === o.key); return b && b.recipe && b.recipe.id === o.to; }, 20000), 'the game data does not show the recipe ' + o.to); (p.undo = p.undo || []).push({ op: 'recipe', key: o.key, from: o.to, to: o.from }); log('Engine: ' + placeName(o.key) + ' makes ' + o.to + ' instead of ' + o.from); }
    else if (o.op === 'dropRoute') {
      const q = world.routes.data.routes.find(x => x.number === o.id); if (!q) { log('Engine: route ' + o.id + ' is gone already'); return; }
      if (o.stops) need(q.vehicles.length === o.vehicles.length && q.vehicles.every(n => o.vehicles.includes(n)) && q.stops.length === o.stops.length, 'route ' + o.id + ' is not as planned any more');
      const at = Date.now(); await toRoutes(); need(rowByNumber(q.number), 'route ' + q.number + ' is not in the list');
      await asAbort(() => guarded(opsLog, 'route', 'route ' + q.number, { route: q.number, vehicles: 0, vehiclesBefore: q.vehicles.length }, 0, hook => deleteRoute({ number: q.number }, false, o.stops ? 'its building moves' : 'undo of the engine', hook)));
      // the way back is written down before anything else can fail
      if (o.stops) { (p.undo = p.undo || []).push({ op: 'route', id: null, depot: o.depot, goods: o.goods, was: null, stops: o.stops, add: o.vehicles, remove: [], changed: true, lapMin: 0 }); p.dropped = (p.dropped || []).concat(o.vehicles); }
      need(await freshRoutes(at, q.depot) && !world.routes.data.routes.some(x => x.number === q.number), 'the game still lists route ' + q.number); log('Engine: took away route ' + q.number);
    }
    else if (o.op === 'move') await moveTo(o, p);
    else if (o.op === 'skill' && (trees[(world.buildings.data.buildings.find(b => b.key === o.key) || {}).id] || { nodes: [] }).nodes.filter(n => o.steps.includes(n.id) && n.rank > 0).length === o.steps.length) return;
    else if (o.op === 'skill') { await asAbort(() => guarded(opsLog, 'skill', o.key, o, 0, hook => learnSteps(o, hook))); log('Engine: ' + placeName(o.key) + ' learned ' + o.steps.join(', ')); }
    else if (o.op === 'route') await routeDo(o, p);
    else if (o.op === 'truck') await truckDo(o, p, pay);
    else if (o.op === 'buses' || o.op === 'line' || o.op === 'dropLine') await linesDo(o, p);
    else if (o.op === 'bus') await busDo(o, p, pay);
    else throw new Abort('no ability for ' + o.op);
  }
  // Buses from one line to another, a second line on the stops of a full one, and the way back. Each half is one save in the line editor; the way back is written down after each
  const lineNow = n => world.routes.data.routes.find(x => x.kind === 'passenger' && x.number === n);
  async function setBuses(number, on, off, p) {
    await toRoutes(); need(lineRow(number), 'line ' + number + ' is not in the list'); await editLine(number);
    try {
      const have = tickedBuses(), boxes = busBoxes().map(busNum); need(on.every(n => boxes.includes(n)), 'line ' + number + ': not all of the buses can be picked'); if (on.every(n => have.includes(n)) && !off.some(n => have.includes(n))) return null;
      const want = have.filter(n => !off.includes(n)).concat(on.filter(n => !have.includes(n))); need(want.length, 'line ' + number + ' would have no bus');
      for (const n of on.concat(off)) { const box = () => busBoxes().find(i => busNum(i) === n); if (box().checked !== want.includes(n)) { need(!box().disabled, '#' + n + ' cannot be picked for line ' + number); box().click(); await nap(400); } }
      need(tickedBuses().length === want.length && tickedBuses().every(n => want.includes(n)), 'line ' + number + ': the buses were not taken over');
      const every = await fleetInterval(); if (every) await setInterval_(every); await submitLine(); save('lineChanged', { ...load('lineChanged', {}), [number]: Date.now() }); return every;
    } finally { await closeLine(); }
  }
  async function linesDo(o, p) {
    need(!lineForm(), 'a line editor is open'); const keepIt = () => savePending(pending().filter(x => x.at !== p.at).concat(p)), back = x => { (p.undo = p.undo || []).push(x); keepIt(); }, list = l => l.map(n => '#' + n).join(', '), at = Date.now(), depot = o.depot || (lineNow(o.to || o.from || o.number) || {}).depot;
    const sure = async (what, test) => { if (test()) return; await freshRoutes(at, null); if (!await waitFor(test, 4000)) throw later(what + ' yet'); };
    try {
      if (o.op === 'dropLine') {
        await toRoutes(); if (lineRow(o.number)) { need(await click(() => buttonIn(lineRow(o.number), /^Delete$/), false), 'no Delete button at line ' + o.number); need(await click(() => buttonIn(lineRow(o.number), /^Delete (line|route)$/)), 'deleting the line was not confirmed'); need(await waitFor(() => !lineRow(o.number), 10000), 'line ' + o.number + ' is still listed'); }
        log('Engine: line ' + o.number + ' taken away'); return;
      }
      if (o.from) { need(lineNow(o.from), 'line ' + o.from + ' is gone'); if (!o.nums.every(n => !lineNow(o.from).vehicles.includes(n))) { await setBuses(o.from, [], o.nums, p); back({ op: 'buses', from: null, to: o.from, nums: o.nums }); } }
      if (o.op === 'buses') { const every = await setBuses(o.to, o.nums, [], p); if (o.from) { p.undo = (p.undo || []).filter(x => !(x.op === 'buses' && !x.from && x.to === o.from)); back({ op: 'buses', from: o.to, to: o.from, nums: o.nums }); } await sure('the game does not show ' + list(o.nums) + ' on line ' + o.to, () => o.nums.every(n => (lineNow(o.to) || { vehicles: [] }).vehicles.includes(n))); log('Engine: ' + list(o.nums) + ' now on line ' + o.to + (o.from ? ' instead of line ' + o.from : '') + (every ? ', every ' + every + ' min' : '')); return; }
      const before = new Set(world.routes.data.routes.map(x => x.number)), all = world.routes.data.routes.filter(x => x.kind === 'passenger'), held = new Map(all.map(x => [x.number, x.vehicles.filter(n => !(x.number === o.from && o.nums.includes(n)))]));
      const stands = () => world.routes.data.routes.find(x => x.kind === 'passenger' && x.number !== o.from && x.number !== o.like && x.vehicles.some(n => o.nums.includes(n)) && x.stops.some(s => o.stops.includes(s.label)));
      await toRoutes(); if (stands()) before.delete(stands().number); else if (p.asked && lineRows().length > p.asked) { before.clear(); for (const x of all) if (!x.vehicles.some(n => o.nums.includes(n))) before.add(x.number); } else { p.asked = lineRows().length; keepIt(); await createLine(o.stops, BUS.start, false, o.depot - 1, held); }
      await sure('the game does not show the new line', () => world.routes.data.routes.some(x => x.kind === 'passenger' && !before.has(x.number) && x.vehicles.some(n => o.nums.includes(n))));
      const made = world.routes.data.routes.find(x => x.kind === 'passenger' && !before.has(x.number)); p.made = [made.number]; back({ op: 'dropLine', number: made.number }); save('lineChanged', { ...load('lineChanged', {}), [made.number]: Date.now(), [o.like]: Date.now() });
      log('Engine: line ' + made.number + ' on ' + made.stops.length + ' stops of line ' + o.like + ' with ' + list(made.vehicles) + ', every ' + made.every + ' min');
    } finally { await closeLine(); }
  }
  // a bigger bus in the place of an old one: off the line, home, sold, bought, on the line. Every step is on disk, so an interruption goes on where it stopped
  async function busDo(o, p, pay) {
    const st = p.bus = p.bus || {}, keepIt = () => savePending(pending().filter(x => x.at !== p.at).concat(p)), all = () => world.depots.data.depots.filter(d => d.mode === 'passenger').flatMap(d => d.vehicles), of = n => all().find(v => v.num === n), place = 'Bus depot ' + o.depot, shop = o.model.split('_').map(x => x[0].toUpperCase() + x.slice(1)).join(' ');
    if (!st.gone) {
      const v = of(o.replaces); if (!v) { need(st.off, '#' + o.replaces + ' is not in the fleet any more'); st.gone = true; keepIt(); }
      else {
        need(v.model === o.was, '#' + v.num + ' is another bus now'); if (pay.check) pay.check(o.price, o.price - o.cost);
        if (!st.off) { if (lineNow(o.line).vehicles.includes(v.num)) await setBuses(o.line, [], [v.num], p); st.off = true; p.undo = [{ op: 'buses', from: null, to: o.line, nums: [v.num] }]; keepIt(); }
        if (v.onJob || v.inService) throw later('#' + v.num + ' is ' + (v.inService ? 'in the workshop' : 'on its way home'));
        await asAbort(() => guarded(opsLog, 'sell', '#' + v.num, { num: v.num, forModel: shop }, 0, async hook => { await openPlace(place); const link = () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/play/fleet/' + v.id); need(await waitFor(link, 8000) && await click(link), 'cannot open #' + v.num); p.undo = []; keepIt(); await sellHere('#' + v.num + ' (' + v.model + ')', hook); }));
        st.gone = true; keepIt();
      }
    }
    if (!st.had) { st.had = all().map(v => v.num); keepIt(); }
    const fresh = () => all().find(v => !st.had.includes(v.num) && v.model === o.model);
    if (!st.bought) { if (!fresh()) await pay(o.price, place, hook => buyRig({ tractor: shop, tractorPrice: o.price }, o.depot, place, hook), true); st.bought = true; keepIt(); }
    await openPlace(place); const v = need(await waitFor(fresh, 20000), 'the new ' + o.name + ' does not show in the fleet yet');
    if (!lineNow(o.line).vehicles.includes(v.num)) await setBuses(o.line, [v.num], [], p);
    log('Engine: #' + o.replaces + ' replaced by #' + v.num + ' ' + o.name + ' on line ' + o.line + ' (EUR ' + o.cost + ')');
  }
  // production comes first: the trucks the engine's plan uses or replaces, now or when its works are finished, get no new recurring contract
  const productionTrucks = () => new Set(runEngine ? pending().flatMap(p => p.held || []).concat((load('engineAgenda', null) || {}).wanted || []) : []);
  // what one more truck of this kind earns a day in its best other use
  const bestUse = n => { const v = truckNow(n), m = (load('engineAgenda', null) || {}).marginal || {}; return runEngine && v ? m[ENGINE.kindName(v)] || 0 : 0; };
  const truckNow = n => { for (const d of world.depots ? world.depots.data.depots : []) { const v = (d.vehicles || []).find(x => x.num === n && d.mode === 'freight'); if (v) return { ...v, depot: d.number }; } return null; };
  // keeps a truck from new contracts and waits until it stands at its depot
  async function atHand(n, p, route) {
    const v = need(truckNow(n), 'truck #' + n + ' is not in the fleet any more');
    if (!v.reserved) { await reserveVehicles([[n, { id: v.id, depot: v.depot }]]); p.held = [...new Set((p.held || []).concat(n))]; save('engineHeld', [...new Set(load('engineHeld', []).concat(n))]); }
    const on = world.routes.data.routes.find(r => r.number !== route && r.vehicles.includes(n));
    if (on) throw later('#' + n + ' is still on route ' + on.number);
    if (v.onJob || v.inService) throw later('#' + n + ' is ' + (v.inService ? 'in the workshop' : 'still out'));
    return v;
  }
  // moves a building once all trucks that served it are home; done = the game's data show it at the new place
  async function moveTo(o, p) {
    let out = null; for (const n of p.dropped || []) try { await atHand(n, p); } catch (e) { if (!e.wait) throw e; out = e; } if (out) throw out;
    const b = need(world.buildings.data.buildings.find(x => x.key === o.key), o.key + ' unknown'); need(!b.construction, placeName(o.key) + ' is being upgraded, it cannot move now'); need(b.movableUntil > Date.now(), placeName(o.key) + ' cannot be moved any more');
    const far = kmBetween(b.pos, o.to), m = { best: o.to, km: Math.round(far), mean: s => kmBetween(s, o.to), worth: s => kmBetween(s, o.to) < far * 0.5 }, look = await moveBuilding(b, m, false); need(look === 'ok', look || 'no free spot near the new place'); await toMap();
    await asAbort(() => guarded(opsLog, 'move', o.key, { building: o.key, from: b.pos, to: m.spot, fee: m.fee }, Math.max(0, m.fee), async hook => { m.hook = hook; const said = await moveBuilding(b, m, true); need(/ moved: /.test(said), said); need(await waitFor(() => { const x = world.buildings.data.buildings.find(q => q.key === o.key); return x && x.pos && kmBetween(x.pos, m.spot) < 0.3; }, 20000), 'the game data do not show the move'); }));
    log('Engine: moved ' + placeName(o.key) + ' by ' + kmBetween(b.pos, m.spot).toFixed(1) + ' km, EUR ' + m.fee);
  }
  const WORDS = { load: 'Collect', unload: 'Supply', sell: 'Sell' };
  // one stop: its switches, and the choice of goods where the building has more than the route wants
  async function dressStop(i, s) {
    const want = [s.unload.length && 'Supply', s.load.length && 'Collect', s.sell && 'Sell'].filter(Boolean); await setActions(i, want);
    const b = s.at && world.buildings.data.buildings.find(x => x.key === s.at); if (!b || !b.recipe) return;
    for (const [side, all] of [['load', b.recipe.outputs], ['unload', b.recipe.inputs]]) {
      if (!s[side].length || s[side].length >= all.length) continue;
      const row = await openStop(i), pick = () => [...row().querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'only') && new RegExp(WORDS[side] + ' for').test((x.closest('label') || x.parentElement).innerText)) || [...row().querySelectorAll('select')][side === 'load' && s.unload.length ? 1 : 0];
      const sel = need(await waitFor(pick, 4000), 'no choice of goods at ' + placeName(s.at)); if (sel.value !== 'only') { setValue(sel, 'only'); await nap(500); }
      for (const g of all.map(x => x.good)) { const box = () => [...row().querySelectorAll('input[type=checkbox]')].find(x => labelOf(x) === goodName(g)); if (!await waitFor(box, 3000)) continue; if (box().checked !== s[side].includes(g)) { box().click(); await nap(300); } }
    }
  }
  // the buyer the plan means: same name and price; else the best other one that is worth nearly as much
  // which of the offered buyers a planned sale goes to: the planned one by name; else one like it that no other own route sells this good to. A buyer takes a fixed amount an hour, a second route to it sells nothing more (Dec 22: Routes 154 and 155 went to the shop Route 72 already filled)
  // entries for goods this list does not show stay as they were
  const freshList = (old, list) => { const now = list.filter(x => Object.keys(x.prices).length), goods = new Set(now.flatMap(x => Object.keys(x.prices))); return !now.length ? null : now.concat((old || []).map(x => ({ ...x, prices: Object.fromEntries(Object.entries(x.prices || {}).filter(([g]) => !goods.has(g))) })).filter(x => Object.keys(x.prices).length)); };
  const noNews = (was, stops, chosen) => chosen.length === 1 && was.length === stops.length && stops.every((s, i) => s.sell ? was[i].sell && (placeGrade(chosen[0].name, was[i]) === 'yes' || (placeGrade(chosen[0].name, was[i]) === 'maybe' && i > 0 && !!was[i].pos && Math.abs(kmBetween(was[i - 1].pos, was[i].pos) - chosen[0].km) <= 0.1)) : s.at === was[i].at && ['load', 'unload'].every(k => String(s[k]) === String(was[i][k])));
  const buyerNames = (routes, good, but) => new Set(routes.filter(r => r.number !== but && r.kind !== 'passenger').flatMap(r => r.stops.filter(x => x.actions.includes('sell') && (r.goods || []).includes(good)).map(x => (x.site ? x.site + ', ' : '') + x.label)));
  async function pickBuyer(s, from, but, maker) {
    const list = await openOptions();
    // the list is what the buyers pay right now: it takes the place of the older one, so the next plan does not reckon with prices that are gone
    if (maker) { const at = placeName(maker), had = load('probes', {})[at], now = freshList(had && had.list, list); if (now) save('probes', { ...load('probes', {}), [at]: { ...had, at: Date.now(), list: now } }); }
    const worth = (x, g) => (x.prices[goodName(g)] || 0) - (x.km || 0) * 0.12, goods = Object.keys(s.prices || {}), g = goods[0];
    // a stop put back by an undo of an older step carries no price: the same place again, by its name and how far it is
    if (!g) { const way = kmBetween(from, s.pos), is = x => x.name === s.label || (!!s.site && x.name === s.site + ', ' + s.label), back = need(list.filter(x => is(x) || placeGrade(x.name, s) !== 'no').sort((a, b) => is(b) - is(a) || Math.abs(a.km - way) - Math.abs(b.km - way))[0], 'the buyer ' + s.label + ' is not offered any more'); await pickStop(t => sameBuyer(PARSE.option(t), back), back.name, back); return back; }
    const way = kmBetween(from, s.pos), plan = s.prices[g] - way * 0.12;   // several sites have the same name: the one as far away as planned
    const full = buyerNames(world.routes.data.routes, g, but), named = x => x.name === s.label || (!!s.site && x.name === s.site + ', ' + s.label), can = list.filter(x => x.prices[goodName(g)] > 0 && (named(x) || !full.has(x.name))), exact = can.filter(x => placeGrade(x.name, s) !== 'no' && Math.abs(x.prices[goodName(g)] / s.prices[g] - 1) < 0.06).sort((a, b) => named(b) - named(a) || Math.abs(a.km - way) - Math.abs(b.km - way) || b.prices[goodName(g)] - a.prices[goodName(g)]), other = can.slice().sort((a, b) => worth(b, g) - worth(a, g))[0];
    const hit = need(exact[0] || (other && worth(other, g) >= plan * 0.9 ? other : null), 'no buyer of ' + g + ' near the planned value (best ' + (other ? other.name + ' ' + other.prices[goodName(g)] : 'none') + ')');
    await pickStop(t => sameBuyer(PARSE.option(t), hit), hit.name, hit); return hit;
  }
  // the planned truck, or one of the same kind that stands at home now while the planned one is out
  function standIn(n, o, p, route) {
    const v = truckNow(n), on = new Set(world.routes.data.routes.flatMap(r => r.vehicles)), other = new Set(pending().filter(x => x.at !== p.at).flatMap(x => x.held || [])); if (v && !v.onJob && !v.inService && !on.has(n)) return n;
    const kind = v ? ENGINE.kindName(v) : o.kind; if (v) o.kind = kind; const depot = route ? route.depot : o.add.length > 1 && v ? v.depot : null;
    const hit = kind && world.depots.data.depots.filter(d => d.mode === 'freight' && (depot === null || d.number === depot)).flatMap(d => d.vehicles || []).find(x => ENGINE.kindName(x) === kind && !x.onJob && !x.inService && !x.reserved && !on.has(x.num) && !other.has(x.num) && !(x.tractor && !x.trailer) && !o.add.includes(x.num));
    if (hit) log('Engine: #' + hit.num + ' stands in for #' + n); return hit ? hit.num : n;
  }
  async function routeDo(o, p) {
    const real = n => n < 0 ? need(p.refs[n], 'the new truck is unknown') : n, route0 = o.id && world.routes.data.routes.find(r => r.number === o.id), add = o.add.map(real).map((n, i) => o.add[i] < 0 ? n : (route0 && route0.vehicles.includes(n)) ? n : standIn(n, o, p, route0)), route = o.id && need(world.routes.data.routes.find(r => r.number === o.id), 'route ' + o.id + ' is gone'), vs = [];
    for (const n of add) if (!route || !route.vehicles.includes(n)) vs.push(await atHand(n, p, o.id));
    const depot = route ? route.depot : need(vs[0], 'no truck for the new route').depot; need(vs.every(v => v.depot === depot), 'the trucks stand at different depots');
    const before = new Set(world.routes.data.routes.map(r => r.number)), like = (a, b) => (a.at || '') === (b.at || '') && (a.at || kmBetween(a.pos, b.pos) < 0.05) && ['load', 'unload'].every(k => a[k].join() === b[k].join()) && !!a.sell === !!b.sell, names = o.stops.map(s => s.at ? placeName(s.at) : s.label), chosen = [];
    await toRouteList(); await openEditor(o.id || null);
    try {
      if (!route) { need(radio(/^Loop/).checked || (radio(/^Loop/).click(), await nap(900), radio(/^Loop/).checked), 'could not choose loop'); await setDepot(depot); await tick([vs[0].id]); setValue(need([...form().querySelectorAll('input')].find(i => i.type === 'text'), 'no name field'), ('Goods ' + names[0]).slice(0, 32)); await nap(300); await noReturn(); }
      if (o.changed) {
        let keep = 0; while (route && keep < o.stops.length && keep < o.was.length && like(o.was[keep], o.stops[keep])) keep++;
        if (route) await cutStops(keep);
        for (let i = keep; i < o.stops.length; i++) { const s = o.stops[i]; if (s.at) await pickStop(t => t === names[i], names[i]); else chosen.push(await pickBuyer(s, (o.stops[i - 1] || s).pos, o.id, (o.stops[i - 1] || {}).at)); await dressStop(stopRows().length - 1, s); }
        // the best buyer there is now is the one it has: nothing to save, and no gain to be counted
        if (route && !vs.length && !o.remove.length && noNews(o.was, o.stops, chosen)) { (p.none = p.none || []).push(o.id); log('Engine: route ' + o.id + ' stays: the best buyer now is the one it has, ' + chosen[0].name); return; }
      }
      for (const n of o.remove) { const t = (await editorTrucks()).find(x => x.num === n); if (t && t.checked) { const box = () => [...form().querySelectorAll('input[type=checkbox]')].find(i => i.value === t.id); box().click(); await nap(400); need(!box() || !box().checked, '#' + n + ' could not be taken off'); } }
      await tick(vs.map(v => v.id));
      if (o.changed) { const lap = need(await freshLap(), 'lap not readable'); need(!o.lapMin || lap <= o.lapMin * 1.5 + 10, 'the lap takes ' + Math.round(lap) + ' min, planned were ' + o.lapMin); }
      await asAbort(() => guarded(opsLog, 'route', names[0], { route: o.id || null, expected: names, before: route ? route.stops.map(s => s.label) : null, vehiclesBefore: route ? route.vehicles.length : 0, vehicles: (route ? route.vehicles.length - o.remove.length : 0) + vs.length, known: [...before] }, 0, async hook => {
        const at = Date.now(); await saveForm(hook); const said = writes.filter(w => w.at >= at && /^\/api\/routes(\/[\w-]+)?$/.test(w.path)).pop();
        if (said && said.status >= 400) throw new Abort('the game refused the route (answer ' + said.status + ')');
        if (!await freshRoutes(at, depot)) throw later('the route was sent' + (said ? ' and accepted (' + said.status + ')' : '') + ', but the game sent no new route list yet');
        const seen = world.routes.data.routes.find(x => route ? x.number === o.id : !before.has(x.number) && vs.every(v => x.vehicles.includes(v.num))), wrong = !seen ? 'it is not in the list' : seen.stops.length !== o.stops.length ? seen.stops.length + ' stops instead of ' + o.stops.length : !vs.every(v => seen.vehicles.includes(v.num)) ? 'a truck is missing' : o.remove.some(n => seen.vehicles.includes(n)) ? 'a truck is still on it' : chosen.length && !seen.stops.some(x => x.actions.includes('sell') && placeGrade(chosen[chosen.length - 1].name, x) !== 'no') ? 'it sells to another buyer' : '';
        need(!wrong, 'the saved route differs from the plan: ' + wrong);
        for (const hit of chosen) { const at = seen.stops.find(x => x.actions.includes('sell') && placeGrade(hit.name, x) !== 'no'); if (at) save('soldAt', { ...load('soldAt', {}), [sellKey(at)]: { at: Date.now(), name: hit.name, prices: Object.fromEntries(Object.entries(hit.prices).map(([k, v]) => [k.toLowerCase().replace(/ /g, '_'), v])) } }); }
        p.route = seen.number; save('switched', { ...load('switched', {}), [seen.number]: Date.now() });
      }));
      (p.undo = p.undo || []).push(route ? { op: 'route', id: o.id, depot, goods: o.goods, was: o.stops, stops: o.was || o.stops, add: o.remove, remove: vs.map(v => v.num), changed: o.changed, lapMin: 0 } : { op: 'dropRoute', id: p.route, key: names[0] });
      p.held = (p.held || []).filter(n => !add.includes(n)).concat(o.remove);
      log('Engine: route ' + p.route + ': ' + names.map((n, i) => o.stops[i].sell && chosen.length ? chosen[chosen.length - 1].name : n).join(' → ') + (vs.length ? ', with ' + vs.map(v => '#' + v.num).join(', ') : '') + (o.remove.length ? ', without ' + o.remove.map(n => '#' + n).join(', ') : ''));
    } finally { await closeEditor(); }
  }
  // selling: only as the first half of a replacement. Two buttons, nothing else
  const allowedSell = t => /^Sell( for €[\d,.]+)?$/.test(String(t || '').replace(/\s+/g, ' ').trim());
  async function sellHere(what, hook) {
    const all = re => [...document.querySelectorAll('main button')].filter(b => re.test(txt(b)) && allowedSell(txt(b)) && !b.disabled), press = b => { audit('SELL', b); b.click(); };
    const first = () => all(/^Sell$/)[0], go = () => all(/^Sell for €/)[0], page = location.pathname;
    if (!await waitFor(first, 12000)) throw later(what + ' cannot be sold right now');
    press(first()); need(await waitFor(go, 6000), 'no price is shown for ' + what); const eur = money(txt(go()));
    if (hook) await hook('sell-click'); press(go());
    need(await waitFor(() => !go() && (location.pathname !== page || !first()), 15000), 'the sale of ' + what + ' was not confirmed');
    log('Engine: sold ' + what + ' for EUR ' + Math.round(eur)); await toMap(); return eur;
  }
  const TRAILER = { tipper: /tipper|kipp/i, low_loader: /low-?loader/i, tanker: /tank/i, reefer: /reefer|refrig|frost/i, box: /box/i };
  async function truckDo(o, p, pay) {
    const key = String(o.ref || p.i), st = (p.truck = p.truck || {})[key] = (p.truck[key] || {}), shop = o.model.split('_').map(x => x[0].toUpperCase() + x.slice(1)).join(' '), fact = FACTS.vehicles.find(x => x.model === o.model && (x.trailer ? x.trailer.body : null) === o.trailer) || {};
    const keepSt = () => savePending(pending().filter(x => x.at !== p.at).concat(p)), rowOf = n => [...panel().querySelectorAll('li')].find(li => new RegExp('#' + n + '\\s').test(txt(li).slice(0, 60)) && /Condition/.test(txt(li)));
    if (o.replaces && !st.gone && st.num && !truckNow(o.replaces)) { st.gone = true; keepSt(); }
    if (o.replaces && !st.gone) {
      if (pay.check && !st.trailerGone) pay.check(o.cost);
      { const q = need(truckNow(o.replaces), '#' + o.replaces + ' is not in the fleet any more'); need(!o.was || st.num || ENGINE.kindName(q) === o.was, '#' + q.num + ' is a ' + ENGINE.kindName(q) + ' now, planned was ' + o.was); need(st.num || !(q.onJob || q.inService), '#' + q.num + ' left for a job meanwhile'); }
      const v = await atHand(o.replaces, p), swap = v.tractor && v.model === o.model && !!o.trailer; st.swap = swap; st.num = v.num; st.tn = st.tn || (v.trailer && v.trailer.num) || null; keepSt();
      await asAbort(() => guarded(opsLog, 'sell', '#' + v.num, { num: v.num, trailer: v.trailer && v.trailer.num, forModel: shop, forTrailer: o.trailer }, 0, async hook => {
        if (st.tn && !st.trailerGone) {
          await openDepot(o.depot); const row = () => rowOf(v.num);
          if (row() && buttonIn(row(), /^Uncouple$/)) { await hook('uncouple-click'); need(await click(() => buttonIn(row(), /^Uncouple$/)), 'cannot uncouple #' + v.num); need(await waitFor(() => row() && /No trailer/.test(row().innerText), 10000), 'the trailer did not come off'); }
          const link = () => [...document.querySelectorAll('a')].find(a => /^\/play\/fleet\/trailers\//.test(a.getAttribute('href') || '') && new RegExp('Trailer #' + st.tn + '$').test(txt(a) || a.getAttribute('aria-label') || ''));
          need(await waitFor(link, 8000) && await click(link), 'trailer #' + st.tn + ' not found'); await sellHere('trailer #' + st.tn, hook); st.trailerGone = true; keepSt();
        }
        if (!swap) { await openDepot(o.depot); const link = () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/play/fleet/' + v.id); need(await waitFor(link, 8000) && await click(link), 'cannot open #' + v.num); await sellHere('#' + v.num + ' (' + v.model + ')', hook); }
      }));
      st.gone = true; keepSt(); p.held = (p.held || []).filter(n => swap || n !== v.num);
    }
    const had = new Set(fleetNow().map(v => v.num)), rig = { tractor: st.swap ? null : shop, tractorPrice: o.trailer ? fact.tractorPrice || o.cost : o.cost, trailer: o.trailer ? TRAILER[o.trailer] : null, trailerPrice: o.trailer ? fact.trailerPrice || (o.cost - (st.swap ? 0 : 9000)) : 0 };
    if (st.swap) o.swapOf = st.num;
    if (!st.bought) { await pay(o.cost, 'Depot ' + o.depot, hook => buyRig(rig, o.depot, null, hook), !!st.gone); st.bought = true; st.had = [...had]; keepSt(); }
    if (o.trailer) {   // the game couples a new trailer itself most of the time; else by hand, the one of the planned size
      await openDepot(o.depot); const row = () => [...panel().querySelectorAll('li')].find(li => /tractor/.test(txt(li)) && /Condition/.test(txt(li)) && (st.swap ? new RegExp('^\\D*#' + st.num + '\\s').test(txt(li)) : txt(li).startsWith(shop) && /No trailer/.test(li.innerText)));
      if (await waitFor(() => row() && /No trailer/.test(row().innerText), 3000)) { const size = fact.trailer && fact.trailer.cap, opt = () => [...row().querySelectorAll('button')].find(b => new RegExp('^Trailer #\\d+ · ' + (size || '\\d+') + ' ').test(txt(b))); const open = () => row() && /No trailer/.test(row().innerText); if (open()) { await click(() => open() && buttonIn(row(), /^Couple trailer$/)); if (await waitFor(() => !open() || (row() && opt()), 6000) && open()) await click(() => row() && opt()); need(await waitFor(() => !open(), 10000), 'no trailer of ' + size + ' was coupled'); } }
    }
    await openDepot(o.depot); const got = st.swap ? st.num : need(await waitFor(() => { const v = fleetNow().find(x => !(st.had || [...had]).includes(x.num) && x.model === o.model); return v && v.num; }, 20000), 'the new ' + o.name + ' does not show in the fleet yet');
    if (o.trailer && !await waitFor(() => { const v = truckNow(got); return v && v.trailer && v.trailer.body === o.trailer; }, 20000)) throw later('#' + got + ' does not show its ' + o.trailer + ' trailer in the game data yet');
    save('swapped', { ...load('swapped', {}), [got]: Date.now() });
    if (o.ref) p.refs[o.ref] = got; p.held = [...new Set((p.held || []).concat(st.swap ? got : []))];
    save('rigsBought', load('rigsBought', []).concat(Date.now()).slice(-50)); log('Engine: ' + (o.replaces ? '#' + o.replaces + (st.swap ? ' now pulls a ' + o.trailer + ' trailer' : ' replaced by #' + got + ' ' + o.name) : 'bought #' + got + ' ' + o.name + ' for depot ' + o.depot) + ' (EUR ' + o.cost + ')');
  }
  // the skill page of a building, freshly read
  async function openTree(b) {
    const name = placeName(b.key); await buildingsList(); await gate(name);
    need(await click(() => [...panel().querySelectorAll('button')].find(x => txt(x).startsWith(name + ' · '))), 'cannot open ' + name);
    const link = () => panel() && [...panel().querySelectorAll('a')].find(a => /\/skills$/.test(a.getAttribute('href') || ''));
    need(await waitFor(link, 8000), name + ': no skill link'); const since = Date.now(); treeReads.clear();
    need(await click(link), name + ': cannot open the skill tree');
    need(await waitFor(() => trees[b.id] && trees[b.id].at > since && (trees[b.id].problem || skillNodes().length), 15000), name + ': skill tree did not load');
    need(!trees[b.id].problem, name + ': skill tree not readable');
  }
  async function learnSteps(o, hook) {
    const b = need(world.buildings.data.buildings.find(x => x.key === o.key), o.key + ' unknown'); if (!await skillPause(45000)) throw later('the request budget is used up');   // a decided step: while it waits the script asks for nothing, so the last minute empties
    await openTree(b);
    const drawn = () => skillNodes().map(g => { const m = String(g.getAttribute('transform')).match(/translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)/); return { label: g.getAttribute('aria-label'), x: m ? +m[1] : NaN, y: m ? +m[2] : NaN }; });
    for (const id of o.steps) {
      const n = trees[b.id].nodes.find(x => x.id === id); if (n && n.rank > 0) continue;
      // the page opens the next skill a moment after the one before it is learned
      let i = -1; await waitFor(() => (i = skillOnPage(trees[b.id], id, drawn(), true)) >= 0, 8000); if (i < 0) { delete trees[b.id]; save('trees', trees); } need(i >= 0, placeName(id) + ' is not learnable on the page (' + (drawn().map(d => d.label).find(l => l.startsWith(placeName(id))) || 'not shown') + ')');
      const name = drawn()[i].label.replace(/, can be learned(, picks a branch)?$/, ''), learn = () => [...document.querySelectorAll('main button')].find(x => { const m = txt(x).match(/^Learn · (\d+) points?$/); return m && (!n || +m[1] === n.cost); });
      skillNodes()[i].dispatchEvent(new MouseEvent('click', { bubbles: true })); await nap(600);
      need(await waitFor(learn, 8000), 'cannot learn ' + name); await hook('learn-click'); need(await click(learn), 'cannot learn ' + name);
      need(await waitFor(() => skillNodes()[i] && skillNodes()[i].getAttribute('aria-label') === name + ', learned'), name + ' not confirmed');
      const t = trees[b.id], m = t.nodes.find(x => x.id === id); if (m && !m.rank) { m.rank = 1; if (m.branch) for (const f of t.forks || []) if (f.branches.includes(m.branch) && !f.taken) f.taken = m.branch; save('trees', trees); }
    }
  }
  // the only button a building may be bought with; never "Finish now", never coins
  const allowedBuild = t => /^Build here$/.test(String(t || '').trim());
  async function buildNew(o, pay, p) {
    const type = placeName(o.type), count = () => world.buildings.data.buildings.filter(b => b.type === o.type).length, had = count();
    need(!world.buildings.data.buildings.some(b => b.key === o.key), o.key + ' stands already');
    await buildingsList();
    const entry = () => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith(type) && /\d+\s*\/\s*\d+$/.test(txt(b)));
    need(await click(entry), 'the game does not offer another ' + type);
    need(await waitFor(() => new RegExp('Build an? ' + type, 'i').test(panel().innerText), 8000), 'the build page of ' + type + ' did not open');
    const land = ((world.buildings.data.types.find(t => t.type === o.type) || {}).land) || null, map = need(gameMap(), 'no map'), Point = map.getCenter().constructor, go = () => { const b = panelButton(/^Build here$/); return b && !b.disabled ? b : null; };
    try {
      map.jumpTo({ center: o.pos, zoom: 12.5 }); await nap(2500);
      const near = [[0, 0]].concat([0.008, 0.016].flatMap(s => [[s, 0], [-s, 0], [0, s * 0.7], [0, -s * 0.7]])).map(([x, y]) => [o.pos[0] + x, o.pos[1] + y]), same = world.buildings.data.buildings.filter(b => b.type === o.type && b.pos).map(b => b.pos), gap = () => Math.max(FACTS.spacingKm, load('spacingKm', 0)), wide = s => same.every(q => kmBetween(s, q) >= gap()), spots = (land ? moveSpots(map, { land }, o.pos) : near.concat([0.024, 0.04].flatMap(s => [[s, 0], [-s, 0], [0, s * 0.7], [0, -s * 0.7]]).map(([x, y]) => [o.pos[0] + x, o.pos[1] + y]))).filter(wide);
      let why = land ? 'no ' + land + ' near the place' : 'no free spot near the place';
      for (const s of spots) {
        map.jumpTo({ center: s, zoom: 14 }); await nap(1200);
        const at = new Point(s[0], s[1]), old = panel().innerText; map.fire('click', { lngLat: at, point: map.project(at), originalEvent: new MouseEvent('click') });
        await waitFor(() => panel().innerText !== old, 5000);
        // the spot is good when the game names its price; the button may still be grey because the cash is borrowed only after this
        const fits = () => PARSE.buildOffer(panel().innerText) && panelButton(/^Build here$/);
        await waitFor(() => fits() || !/Checking the spot/.test(panel().innerText), 12000);
        if (!await waitFor(fits, 1500)) { const lines = new Set(old.split('\n')), said = panel().innerText.split('\n').filter(l => l.trim() && !lines.has(l)); save('spotSaid', { at: Date.now(), type: o.type, pos: s, text: panel().innerText.slice(0, 3000) }); why = said.filter(l => /\b(closed|only|cannot|can't|too|must|not|another)\b/i.test(l)).pop() || said.pop() || why; const m = why.match(/only ([\d.]+) km/); if (m && +m[1] >= gap() - 0.3) save('spacingKm', +m[1] + 0.15); continue; }
        const cost = need(PARSE.buildOffer(panel().innerText), 'the price is not readable').cost;
        if (cost > o.cost + RUN.landMax) { why = 'the land is too dear: EUR ' + cost; continue; }
        await pay(cost, o.key, async hook => {
          await waitFor(go, 12000); await hook('buy-click'); const b = go(); if (!b || !allowedBuild(txt(b))) throw Object.assign(new Abort('Build here is gone'), { noClick: true });
          audit('BUY', b); b.click();
          need(await waitFor(() => !go() && world.buildings.data.buildings.some(b => b.key === o.key), 20000), 'the building does not show in the game data');
        });
        const c = ((world.buildings.data.buildings.find(b => b.key === o.key) || {}).construction || {}).dueAt; save('buildFacts', { ...load('buildFacts', {}), [o.type]: { costEur: Math.round(cost), hours: c ? Math.round((c - Date.now()) / 36e5) : FACTS.anyBuild.hours } });
        o.cost = cost; o.pos = s; log('Engine: built ' + placeName(o.key) + ' at ' + s.map(x => x.toFixed(4)).join(', ') + ' for EUR ' + cost); return;
      }
      throw new Abort(why);
    } finally { if (panelButton(/^Cancel$/)) await click(() => panelButton(/^Cancel$/), false); }
  }
  async function switchRecipes() {
    for (const s of recipeSwitch((world.buildings || {}).data, rigOfId).switches) {
      const name = placeName(s.key);
      try {
        await setRecipe(s.key, s.to);
        log('Director: ' + name + ' now makes ' + s.to + ' (too little ' + s.good + ')');
        goodsAt = 0;
      } catch (e) { log('Director: recipe of ' + name + ' not switched: ' + e.message); }
    }
    await buildingsList();
  }
  // one production building; with `ship`, also the buyers for what it makes
  // the passive snapshot of one kind, only while fresh
  const fresh_ = kind => { const s = world[kind]; return s && Date.now() - s.at < WORLD.staleSec[kind] * 1000 ? s.data : null; };
  const liveBuilding = name => { const d = fresh_('buildings'); return (d && d.buildings.find(b => b.key === buildingKey(name))) || null; };
  async function readBuilding(name, ship) {
    const live = liveBuilding(name), hit = reusePage(load('pages', {})[name], live, Date.now(), ship);
    if (hit) return hit;
    await pace();
    await buildingsList();
    need(await click(() => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith(name + ' · '))), 'cannot open ' + name);
    const info = need(await waitFor(() => panel() && panelButton(/^All buildings$/) && PARSE.building(panel().innerText)), name + ' not readable');
    let buyers = [];
    if (ship && info.makes) await pace();
    if (ship && info.makes && await click(() => panelButton(new RegExp('^Ship ' + info.makes.good + '$', 'i')))) {
      need(await waitFor(() => PARSE.buyers(panel().innerText).length), 'buyer list not readable');
      if (panelButton(/^Nearest$/)) { await click(() => panelButton(/^Nearest$/)); await nap(1500); }
      buyers = PARSE.buyers(panel().innerText);
      await click(() => panelButton(/^Close$/), false);
    }
    await buildingsList();
    if (live) save('pages', { ...load('pages', {}), [name]: { sig: pageSig(live), at: Date.now(), info, near: ship ? buyers : null } });
    return { info, buyers };
  }
  // the price the route's buyer pays: only the route editor shows it; open, read, cancel
  async function readSellPrice(number, name, good) {
    await openEditor(number);
    try {
      const stop = () => [...form().querySelectorAll('li')].find(li => { const b = li.querySelector('button[aria-expanded]'); return b && txt(b) === name + ' Sell'; });
      need(await waitFor(stop), 'sell stop not found');
      const head = () => stop().querySelector('button[aria-expanded]');
      if (head().getAttribute('aria-expanded') !== 'true') need(await click(head, false), 'sell stop did not open');
      return need(await waitFor(() => PARSE.sellPrice(stop().innerText, good), 8000), 'buyer price not readable');
    } finally { await closeEditor(); }
  }
  async function watchPass() {
    const findings = [], production = [];
    let listText = '';
    const onRoute = new Map();   // route number -> tippers on it
    try {
      const routes = (await readRoutes()).filter(r => r && !ours(r));
      await buildingsList();
      listText = panel().innerText;
      const made = PARSE.production(listText);
      const depotOffers = await readDepotOffers(listText);
      for (const b of made) {
        const stopping = routes.filter(r => r.stops.includes(b.name));
        const tipping = () => stopping.forEach(r => { if (!r.paused && r.vehicles) onRoute.set(r.number, r.vehicles); });
        // only the simple loop (this building -> one buyer) is compared
        const simple = stopping.map(r => ({ r, sell: [...new Set(r.stops.filter(x => x !== b.name))] })).filter(x => x.sell.length === 1 && !made.some(m => m.name === x.sell[0]) && !x.r.paused && x.r.vehicles);
        const { info, buyers } = await readBuilding(b.name, simple.length > 0);
        if (info.makes && info.makes.unit === 't') tipping();
        findings.push(...warnings(null, b.name, info));
        const facts = { name: b.name, level: b.level, info, price: 0 };
        production.push(facts);
        if (!stopping.length) findings.push(b.name + ': no route takes its goods');
        for (const r of stopping) findings.push(...warnings(r).map(w => 'Route ' + r.number + ': ' + w));
        if (!buyers.length) continue;
        const capacity = stopping.filter(r => !r.paused).reduce((n, r) => n + (r.lap ? r.vehicles * CARGO[info.makes.unit].size * 60 / r.lap : 0), 0);
        if (capacity && capacity < info.makes.perHour * 0.95) findings.push(b.name + ': routes carry ' + capacity.toFixed(0) + ' of ' + info.makes.perHour.toFixed(0) + ' ' + info.makes.unit + '/h it makes');
        for (const { r, sell } of simple) {
          await goTab(/^ROUTES/i, () => panelButton(/^New route$/));
          const now = await readSellPrice(r.number, sell[0], info.makes.good);
          facts.price = now.price;
          const a = advise({ name: sell[0], now, buyers, lap: r.lap, vehicles: r.vehicles, unit: info.makes.unit, perHour: info.makes.perHour / simple.length });
          if (!a) findings.push('Route ' + r.number + ': its buyer is not in the nearest list, not compared');
          else if (a.better) findings.push('Route ' + r.number + ': better buyer ' + a.better.km + ' km (' + a.better.name.replace(/^.* near /, '') + ') pays EUR ' + a.better.price.toFixed(2) + ' not ' + now.price.toFixed(2) + ', about +EUR ' + a.better.gain.toFixed(0) + '/day, lap ~' + Math.round(a.better.lap) + ' min');
        }
      }
      return { findings, production, depotOffers, listText, routeTippers: [...onRoute.values()].reduce((n, v) => n + v, 0), buildings: made.length, routes: routes.length };
    } finally {
      await closeEditor();
      await click(() => panelButton(/^Close$/), false);
      if (tab(/^BUILDINGS/i) && tab(/^BUILDINGS/i).getAttribute('aria-selected') === 'true') await buildingsList();
      await toContracts();
    }
  }
  // Finances and Bank are their own pages: follow the game's links (no reload, the script stays), then back to the map
  async function readMoney() {
    const link = href => () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === href);
    const main = () => (document.querySelector('main') || document.body).innerText;
    try {
      need(await click(link('/play/pnl')), 'no Finances link');
      const table = () => [...document.querySelectorAll('button')].find(b => /^Table$/.test(txt(b)));
      need(await waitFor(table), 'Finances did not load');
      await click(table, false);
      const pnl = need(await waitFor(() => PARSE.pnl(main())), 'profit and loss not readable');
      need(await click(link('/play/bank')), 'no Bank link');
      const loans = need(await waitFor(() => PARSE.bank(main())), 'bank not readable');
      return { pnl, loans };
    } finally { await toMap(); }
  }
  // v0.43.0: read the game's own results, a few times a day: profit and loss, then the vehicle table (7 days)
  // the report from the last measurement (null until one has all the tables)
  function economy() {
    const e = load('earnings', null);
    return e && e.buildings ? econReport({ ...e, world: world.routes ? world.routes.data.routes : [], seen: load('econSeen', {}), actions: load('actions', []), now: Date.now() }) : null;
  }
  const trialInput = () => ({ buildings: world.buildings ? world.buildings.data.buildings : [], routes: world.routes ? world.routes.data.routes : [], vehicles: fleetNow() });
  const trialFigures = (from, to, num) => { const e = load('earnings', null), report = economy(); return report && !report.stale ? trialBaseline({ report, buildings: trialInput().buildings, stats: e.buildings, from, to, num, now: e.at }) : null; };
  // Creates a loop 'Trial <from>': collect at from, supply to, with exactly this truck. Nothing is bought.
  async function startTrial(from, to, num) {
    if ((load('trial', null) || {}).route) return 'not started: a trial is already running';
    // a route saved just before an interruption is adopted, never created a second time
    for (const op of openOps('trial').filter(o => o.id !== 'damaged')) {
      if (op.stage !== 'intent') {
        await toRouteList();
        const rows = await readRoutes(), hit = findTrialRoute(rows, op.params), t = load('trial', null) || {};
        if (hit) {
          save('trial', { route: hit.number, from: op.params.from, to: op.params.to, num: op.params.num, id: op.params.id, depot: op.params.depot, start: op.created, baseline: t.baseline || op.params.baseline || null, samples: [] });
          await opsLog.close(op.id, 'done', 'route ' + hit.number + ' adopted');
          return 'adopted route ' + hit.number;
        }
        if (!rows.length || Date.now() - op.at < SAFE.settleMs) return 'queued: an earlier attempt is not settled yet';
      }
      await opsLog.close(op.id, 'dropped', 'no trial route exists');
      if (openOps('trial').some(o => o.id === op.id)) return 'queued: an earlier attempt is not settled yet';
    }
    const why = trialChecks({ ...trialInput(), from, to, num });
    if (why.length) return 'not started: ' + why.join('; ');
    if ((load('trial', null) || {}).route) return 'not started: a trial is already running';
    // queued first: from here on the planners leave the truck alone, and a truck that is out on a job is tried again every planning pass
    save('trial', { pending: true, from, to, num, asked: (load('trial', null) || {}).asked || Date.now(), baseline: (load('trial', null) || {}).baseline || null });
    const baseline = trialFigures(from, to, num);
    if (!baseline || baseline.chainPerDay === null || baseline.truckPerDay === null) return 'queued: no fresh figures to compare against yet';
    save('trial', { ...load('trial', null), baseline });
    let held = null, made = null;
    const depot = world.depots.data.depots.find(d => d.vehicles.some(v => v.num === num));
    await toRouteList();
    const before = new Set((await readRoutes()).map(r => r.number));
    try {
      await openEditor(null);
      need(radio(/^Loop/).checked || (radio(/^Loop/).click(), await nap(900), radio(/^Loop/).checked), 'could not choose loop');
      await setDepot(depot.number);
      const truck = (await editorTrucks()).find(t => t.num === num);
      if (!truck || truck.others) return 'queued: truck #' + num + ' is not free yet';
      held = truck.id;
      await tick([truck.id]);
      const input = need([...form().querySelectorAll('input')].find(i => i.type === 'text'), 'no name field');
      setValue(input, (TRIAL.prefix + ' ' + from).slice(0, 32)); await nap(300);
      await noReturn();
      await pickStop(t => t === from, from); await setActions(0, ['Collect']);
      await pickStop(t => t === to, to); await setActions(1, ['Supply']);
      await asAbort(() => guarded(opsLog, 'trial', from, { from, to, num, id: held, depot: depot.number, baseline, before: [...before] }, 0, async hook => {
        await saveForm(hook);
        await closeEditor();
        made = (await readRoutes()).find(r => !before.has(r.number));
        if (!made) throw new Unsafe('check the trial route by hand: it is not in the list');
        save('trial', { route: made.number, from, to, num, id: held, depot: depot.number, start: Date.now(), baseline, samples: [] });
      }));
    } finally { await closeEditor(); }
    recordAct('trial', 'route ' + made.number + ': truck #' + num + ' ' + from + ' to ' + to, 0, to);
    log('Director: trial started, route ' + made.number + ' with #' + num + ' (' + from + ' to ' + to + '), judged as soon as the figures are clear');
    await toContracts();
    return 'started route ' + made.number;
  }
  async function judgeTrial() {
    const t = load('trial', null); if (!t) return;
    if (t.pending) {
      try { const r = await startTrial(t.from, t.to, t.num); if (/^not started/.test(r)) { save('trial', { ...t, pending: false, verdict: r }); log('Director: trial ' + r); } }
      catch (e) { if (!(e instanceof Abort)) throw e; log('Director: trial not started yet: ' + e.message); await toContracts(); }
      return;
    }
    if (!t.route) return;
    const totals = load('totals', null);
    const reading = totals && totals.at >= t.start ? trialReading({ stats: totals.buildings, routeStats: totals.routes, routes: trialInput().routes, from: t.from, to: t.to, at: totals.at }) : null;
    if (reading && !t.zero) t.zero = reading;
    if (reading && reading.at > ((t.samples || []).slice(-1)[0] || {}).at || (reading && !(t.samples || []).length)) t.samples = (t.samples || []).filter(x => x.routeCosts).concat([reading]).slice(-80);
    const v = trialVerdict(t, { reading, routes: trialInput().routes, actions: load('actions', []) });
    if (v.verdict !== t.verdict) log('Director: trial route ' + t.route + ': ' + v.verdict + (v.netPerDay === undefined ? '' : ' after ' + v.hours + ' h (chain ' + v.gainPerDay + ' a day, truck gave up ' + v.costPerDay + (v.verdict === 'keep' && v.preliminary ? ', preliminary' : '') + ')') + (v.why ? ' - ' + v.why : ''));
    t.verdict = v.verdict; t.result = v;
    if (v.verdict === 'remove') {
      try {
        await toRouteList(); const row = (await readRoutes()).find(r => r.number === t.route); if (row) await deleteRoute(row, false, 'trial did not pay'); t.route = null; recordAct('trial', 'removed trial route: #' + t.num + ' back to contracts', 0, t.to);
        await toContracts(); await reserveVehicles([[t.num, { id: t.id, depot: t.depot }]], false);   // back to contracts, its best other use
      }
      catch (e) { if (!(e instanceof Abort)) throw e; log('Director: trial route not removed: ' + e.message); }
      finally { await toContracts(); }
    }
    save('trial', t);
  }
  async function measure() {
    const last = load('earnings', null);
    if (last && Date.now() - last.at < MEASURE.everyMin * 60000) return;
    const link = href => () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === href);
    const main = () => (document.querySelector('main') || document.body).innerText;
    const named = re => () => [...document.querySelectorAll('button,a,[role=tab]')].find(b => re.test(txt(b)));
    try {
      need(await click(link('/play/pnl')), 'no Finances link');
      need(await waitFor(named(/^Table$/)), 'Finances did not load');
      await click(named(/^Table$/), false);
      const pnl = need(await waitFor(() => PARSE.pnl(main())), 'profit and loss not readable');
      need(await click(link('/play/fleet')), 'no Fleet statistics link');
      need(await waitFor(named(/^7 days$/i)), 'statistics did not load');
      await click(named(/^7 days$/i)); await nap(2000);
      const vehicles = need(await waitFor(() => PARSE.fleetStats(main()), 15000), 'vehicle table not readable');
      // v0.45.0: routes and buildings, same period; each page waits for room in the request budget
      // the game's statistics request sometimes answers with a server error (seen live Dec 20): the page is then opened afresh, up to 3 times
      // v0.48.0: the same table for "All time", read once the game has answered for it (the old table stays on screen until then)
      const allTime = async (tabPath, parse) => {
        const got = []; const po = new PerformanceObserver(l => got.push(...l.getEntries()));
        try {
          po.observe({ type: 'resource' });
          if (!await click(named(/^All time$/i), false)) return null;
          const answer = await waitFor(() => got.find(e => e.name.includes('/api/stats/' + tabPath + '?') && !/period=7d/.test(e.name)), 15000);
          if (!answer || (answer.responseStatus && answer.responseStatus !== 200)) return null;
          await nap(700);
          return parse(main()) || null;
        } finally { po.disconnect(); }
      };
      const table = async (tabPath, parse, tries = 3) => {
        for (let attempt = 1; ; attempt++) {
          await room('plan');
          need(await click(link('/play/fleet')), 'no Fleet statistics link');
          need(await waitFor(() => location.pathname === '/play/fleet' && link('/play/fleet/' + tabPath)()), 'no ' + tabPath + ' statistics link');
          need(await click(link('/play/fleet/' + tabPath)), 'cannot open ' + tabPath + ' statistics');
          need(await waitFor(() => location.pathname === '/play/fleet/' + tabPath && named(/^7 days$/i)()), tabPath + ' statistics did not load');
          await click(named(/^7 days$/i), false); await nap(1000);
          const got = await waitFor(() => parse(main()) || (/Could not load the statistics/.test(main()) && 'failed'), tries > 1 ? 15000 : 8000);
          if (got && got !== 'failed') { const week = parse(main()), total = await allTime(tabPath, parse); return [week, total]; }
          if (attempt >= tries) { const total = await allTime(tabPath, parse); if (total) return [null, total]; }   // the game's 7-day answer can fail while the one for all time works
          need(attempt < tries, tabPath + ' table not readable');
          await toMap(); await nap(3000);
        }
      };
      const [routes7, routesAll] = await table('routes', PARSE.routeStats), routes = routes7 || (last || {}).routes || [];
      // Dec 22 2026: the game's server answered the production statistics with an error for hours; trucks and routes are read all the same
      let buildings7 = null, buildingsAll = null; try { [buildings7, buildingsAll] = await table('production', PARSE.productionStats, 1); } catch (e) { if (!(e instanceof Abort)) throw e; log('Director: the game gives no building statistics now, trucks and routes are read (' + e.message + ')'); }
      const buildings = buildings7 || (last || {}).buildings || [];
      const keys = buildings.map(b => nameKey(b.name)).concat(routes.filter(x => x.number && !x.bus).map(x => 'route ' + x.number));
      const seen = firstSeen(load('econSeen', {}), keys, Date.now());
      // a building placed before the period began has existed for all of it
      for (const b of (world.buildings ? world.buildings.data.buildings : [])) if (b.placedAt && b.placedAt < Date.now() - ECON.days * 864e5 && seen[nameKey(b.key)] !== undefined) seen[nameKey(b.key)] = Math.min(seen[nameKey(b.key)], b.placedAt);
      save('econSeen', seen);
      save('earnings', { at: Date.now(), pnl, vehicles, routes, buildings, buildingsAt: buildings7 ? Date.now() : (last || {}).buildingsAt || (last || {}).at || 0 });
      if (routesAll && buildingsAll) save('totals', { at: Date.now(), buildings: buildingsAll, routes: routesAll });
      // one compact record per measurement: the game's economy over time, kept in the backup
      save('ledger', thinLedger(load('ledger', []).concat([{ t: Date.now(), pnl: pnl.today || null, cash: (PARSE.header((document.querySelector('header') || {}).innerText) || {}).cash ?? null,
        b: (buildingsAll || []).map(x => [x.name, x.sales, x.costs, x.received, x.passed, x.starvedH, x.blockedH]),
        r: (routesAll || []).filter(x => x.number).map(x => [x.number, x.bus ? 1 : 0, x.profit, x.costs]),
        v: Object.fromEntries(vehicles.map(x => [x.num, x.profit])) }]), Date.now()));
      const r = earningsReport(vehicles);
      log('Director: measured ' + vehicles.length + ' vehicles; best ' + r.models[0].model + ' (middle EUR ' + Math.round(r.models[0].median) + '), weakest #' + r.weakest.map(v => v.num).join(' #'));
      const e = economy();
      const al = allocation();
      if (al) log('Director: full output: ' + (al.full.map(x => x.building + ' - ' + x.cause).join(', ') || 'none') + '; ' + al.moves.length + ' truck(s) questioned (report only, ' + al.observedHours + ' h watched)');
      if (e) log('Director: ' + e.chains.length + ' chains, best EUR ' + e.chains[0].netPerDay + ' a day; ' + e.findings.slice(0, 3).map(f => f.what + ' ' + f.kind + ' (' + f.confidence + ')').join(', '));
    } catch (e) {
      if (!(e instanceof Abort)) throw e;
      save('earnings', { ...(last || {}), at: Date.now() - (MEASURE.everyMin - 10) * 60000, error: e.message });   // tried again in 10 minutes
      log('Director: not measured: ' + e.message);
    } finally { await toMap(); }
  }
  const bulkPool = () => load('bulk', []).map(x => ({ units: x[2], pay: x[3], km: x[4], deadline: x[5] }));
  const journal = hours => journalSummary(load('journal', []), load('followLooks', []), Date.now(), hours);
  // ---------------------------------------------------------------- advisor actions: learns skills, lists surplus stock
  const pageText = () => (document.querySelector('main') || document.body).innerText;
  const linkTo = href => () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === href);
  const skillNodes = () => [...document.querySelectorAll('main g[role=button][aria-label]')];
  const labels = () => skillNodes().map(g => g.getAttribute('aria-label'));
  // on an open skill tree: follow the plan until the points are gone or the next planned skill needs more
  // v0.58.0: what the company's buildings are worth doing with now, levels and skills together (null while the game's lists are not loaded)
  const typeNames = () => ((world.buildings && world.buildings.data.types) || []).map(t => t.type);
  const treeOf = id => { const t = trees[id]; return t && t.problem && Date.now() - t.at > 864e5 ? undefined : t; };   // an unreadable tree is tried again after a day
  // buildings that get no more output for now: a chain under test, and one whose last upgrade added nothing
  const upgradeSkip = () => {
    const trial = load('trial', null), acted = load('actions', []), judged = judgeActions(acted, economy(), Date.now(), load('ledger', []));
    return (trial && trial.route ? [trial.from, trial.to] : []).concat(acted.filter((x, i) => x.kind === 'upgrade' && judged[i].verdict === 'no gain' && Date.now() - x.t < LEDGER.forgetDays * 864e5).map(x => x.target)).map(nameKey);
  };
  const chainInput = (skip = []) => world.buildings && world.routes ? { buildings: withBought(world.buildings.data.buildings, boughtOps(), world.buildings.at).map(b => ({ ...b, tree: treeOf(b.id) })), routes: world.routes.data.routes, vehicles: fleetNow(), prices: load('prices', {}), buyers: load('buyers', {}), skip, asOf: ledgerAt() } : null;
  const boughtOps = () => Object.values(load('ops', {}) || {}).filter(o => o && typeof o === 'object');
  const ledgerAt = () => world.buildings && world.routes ? dataAt({ buildingsAt: world.buildings.at, routesAt: world.routes.at, changedAt: clickLog.reduce((n, c) => /^(Save route|Delete route|Resume route)$/.test(c.text) && c.t > n ? c.t : n, 0) }) : 0;
  let routesTried = 0;
  // v0.58.2: figures older than UPGRADE.dataMin approve nothing. The route list is then read once, within the shared request budget; if that fails, everything that depends on it stays "unknown"
  async function freshLedger() {
    if (!world.routes || !world.buildings) return;
    const why = routeRefresh({ asOf: ledgerAt(), tried: routesTried, now: Date.now(), wait: budgetWait(reqs, hits429, Date.now(), 'plan') }), before = reqs.length, had = world.routes.at;
    if (!why) {
      routesTried = Date.now();
      try { await readRoutes(); await waitFor(() => world.routes.at > had, 4000); } catch (e) { if (!(e instanceof Abort)) throw e; log('Director: route list not read again, ' + e.message); }
      finally { await toMap(); }
    }
    const min = t => Math.round((Date.now() - t) / 60000), old = Date.now() - ledgerAt() > UPGRADE.dataMin * 60000;
    log('Director: investments judged on the game\'s own lists, buildings ' + min(world.buildings.at) + ' min and routes ' + min(world.routes.at) + ' min old' + (why ? '' : ', routes read again (' + Math.max(0, reqs.length - before) + ' requests)') + (old ? ': too old or changed since, nothing is approved' + (why === 'busy' ? ' (request budget used up)' : why === 'tried' ? ' (next try later)' : '') : ''));
  }
  const chainLook = skip => { const i = chainInput(skip); return i && upgradeQueue(i); };
  // may a skill page be opened now? the jobs go on while it has to wait, so nothing sleeps here for long
  const skillRoom = () => skillPageWait(reqs, hits429, Date.now());
  async function skillPause(maxMs = SKILL_PAGE.burstMs + 2000) { for (let ms, t0 = Date.now(); (ms = skillRoom()) > 0 && Date.now() - t0 < maxMs;) await sleep(Math.min(ms, 500)); return !skillRoom(); }
  // on an open production tree: learn exactly the steps judged worth it. Each one is checked on the page (place, state, price) before it is clicked
  async function learnPlanned(b, where, did) {
    need(await waitFor(() => trees[b.id] && trees[b.id].at > b.since && (trees[b.id].problem || skillNodes().length)), where + ': skill tree did not load');
    const plan = chainLook(upgradeSkip()), mine = plan && plan.learn.filter(x => x.key === b.key).flatMap(x => x.steps), look = plan && plan.skills[b.key];
    if (!mine || !mine.length) { did.push(where + ': ' + (look ? look.why || 'nothing to learn now' : 'routes not known, nothing learned')); return; }
    const work = skillWork(plan, chainInput(upgradeSkip()), permits());
    if (!work.learn.includes(b.key)) { did.push(where + ': skill tree read, points kept, ' + work.waits[b.key]); return; }
    const drawn = () => skillNodes().map(g => { const m = String(g.getAttribute('transform')).match(/translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)/); return { label: g.getAttribute('aria-label'), x: m ? +m[1] : NaN, y: m ? +m[2] : NaN }; });
    for (const step of mine) {
      if (!may('skills', b.key)) { did.push(where + ': learning was switched off'); return; }
      if (!await skillPause()) { did.push(where + ': the request budget is used up, ' + placeName(step.id) + ' later'); skillsAsked = true; return; }
      const i = skillOnPage(trees[b.id], step.id, drawn()), name = i >= 0 ? drawn()[i].label.replace(/, can be learned(, picks a branch)?$/, '') : '';
      if (i < 0) { did.push(where + ': ' + placeName(step.id) + ' not found as learnable on its page, points kept'); return; }
      const learn = () => [...document.querySelectorAll('main button')].find(x => { const m = txt(x).match(/^Learn · (\d+) points?$/); return m && +m[1] === step.cost; });
      skillNodes()[i].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await nap(900);
      need(await waitFor(learn, 8000) && await click(learn), where + ': cannot learn ' + name);
      need(await waitFor(() => skillNodes()[i] && skillNodes()[i].getAttribute('aria-label') === name + ', learned'), where + ': ' + name + ' not confirmed');
      did.push(where + ': learned ' + name); log('Advisor: ' + where + ' learned ' + name);
      await nap(900);
    }
  }
  async function learnHere(kind, where, did) {
    need(await waitFor(() => skillNodes().length && PARSE.points(pageText()) !== null), where + ': skill tree did not load');
    for (let n = 0; n < 15; n++) {
      if (!may('skills', where, false)) { did.push(where + ': learning is not allowed for it'); return; }
      if (!await skillPause()) { did.push(where + ': the request budget is used up, the rest later'); skillsAsked = true; return; }
      const left = PARSE.points(pageText()), next = nextSkill(kind, labels());
      if (!left) return;
      if (!next) { did.push(where + ': ' + left + ' skill point(s) free, nothing in the plan for them - your choice'); return; }
      if (next.save) { did.push(where + ': keeping ' + left + ' point(s) for ' + next.save); return; }
      const node = () => skillNodes().find(g => g.getAttribute('aria-label').startsWith(next.learn + ', '));
      const learn = () => [...document.querySelectorAll('main button')].find(b => /^Learn · \d+ points?$/.test(txt(b)));
      node().dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await nap(900);
      need(await waitFor(learn, 8000) && await click(learn), where + ': cannot learn ' + next.learn);
      need(await waitFor(() => node() && /, learned/.test(node().getAttribute('aria-label'))), where + ': ' + next.learn + ' not confirmed');
      did.push(where + ': learned ' + next.learn); log('Advisor: ' + where + ' learned ' + next.learn);
      await nap(900);
    }
  }
  async function learnSkills(did) {
    const before = did.length;
    await buildingsList();
    const text = panel().innerText;
    const owned = [...text.matchAll(/^(Depot \d+|Bus depot \d+) · level/gm)].map(m => ({ name: m[1], kind: /^Bus/.test(m[1]) ? 'bus' : 'depot' }))
      .concat(PARSE.production(text).map(b => ({ name: b.name, kind: kindOfName(b.name) })));
    // v0.54.0: "kept" was decided by the plan of that day - a changed plan looks at every tree again
    const plans = planPrints(SKILL_ORDER), before_ = load('keptPlan', null);
    if (JSON.stringify(before_) !== JSON.stringify(plans)) { save('keptPoints', keptAfter(load('keptPoints', {}), before_, plans)); save('keptPlan', plans); }
    const kept = load('keptPoints', {}), input = chainInput(upgradeSkip()), look = input && upgradeQueue(input), mine = look ? new Map(world.buildings.data.buildings.map(b => [b.key, b])) : new Map();
    const work = look ? skillWork(look, input, permits()) : { read: [], learn: [], waits: {} }, order = work.learn.concat(work.read), wanted = new Set(order);
    const todo = skillTargets(owned, wanted, fresh_('skills'), kept), place = b => { const i = order.indexOf(buildingKey(b.name)); return i < 0 ? order.length : i; };
    todo.list = todo.list.filter(b => b.kind === 'production' || may('skills', b.name, false)).sort((a, b) => place(a) - place(b));
    todo.hq = todo.hq && may('skills', 'HQ', false);
    // a refusal while a page is open: leave it (its retries stop with it) and go on in a later pass
    const refused = (since, name) => { if (!hits429.some(t => t >= since)) return false; did.push('Skills: the server refused requests at ' + name + ', the rest later'); skillsAsked = true; return true; };
    const keep = (name, n) => { kept[name] = n; save('keptPoints', kept); };
    for (const b of todo.list) {
      if (!await skillPause()) { did.push('Skills: the request budget is used up, ' + b.name + ' and the rest later'); skillsAsked = true; return; }
      const opened = Date.now();
      await buildingsList();
      await gate(b.name);
      need(await click(() => [...panel().querySelectorAll('button')].find(x => txt(x).startsWith(b.name + ' · '))), 'cannot open ' + b.name);
      const tree = () => [...panel().querySelectorAll('a')].find(a => /\/skills$/.test(a.getAttribute('href') || ''));
      const seen = need(await waitFor(() => { const p = panel() && tree() ? PARSE.points(panel().innerText) : null; return p === null ? null : { points: p }; }), b.name + ': skill points not readable');
      if (!seen.points) { if (b.kind !== 'production') keep(b.name, 0); continue; }
      const own = b.kind === 'production' && mine.get(buildingKey(b.name)), since = Date.now();
      treeReads.clear();   // this look needs a new answer
      need(await click(tree), b.name + ': cannot open the skill tree');
      if (own) {
        try { await learnPlanned({ id: own.id, key: own.key, since }, b.name, did); }
        catch (e) { if (!(e instanceof Abort)) throw e; did.push(e.message); if (!hits429.some(t => t >= since) && (!trees[own.id] || trees[own.id].at < since)) { trees[own.id] = { building: own.id, problem: 'its skill tree could not be read', at: Date.now() }; save('trees', trees); } }
        await toMap(); if (refused(opened, b.name)) return; continue;
      }
      await learnHere(b.kind, b.name, did);
      keep(b.name, PARSE.points(pageText()) || 0);
      await toMap();
      if (refused(opened, b.name)) return;
    }
    if (!todo.hq) { if (did.length === before) did.push('Skills: no free points'); return; }
    // HQ: its points are only shown on the Company page
    if (!await skillPause()) { did.push('Skills: the request budget is used up, HQ later'); skillsAsked = true; return; }
    need(await click(linkTo('/play/company')), 'no Company link');
    const hq = () => [...document.querySelectorAll('main a, main button')].find(a => /^HQ skills$/i.test(txt(a)));
    need(await waitFor(hq) && await click(hq), 'HQ skills not found');
    await learnHere('hq', 'HQ', did);
    keep('HQ', PARSE.points(pageText()) || 0);
    await toMap();
    if (did.length === before) did.push('Skills: no free points');
  }
  // one listing at the highest allowed price for everything above the cushion
  async function listGoods(f) {
    const what = f.building + ': ' + f.good + ' ' + f.have + ' of ' + f.room + ' ' + f.unit;
    const marketTab = re => () => [...document.querySelectorAll('main [role=tab], main button')].find(b => re.test(txt(b)));
    const goTo = async re => need(await waitFor(marketTab(re)) && await click(marketTab(re), false), 'market tab not found');
    need(await click(linkTo('/play/market')), 'no Market link');
    await goTo(/^My listings$/i);
    need(await waitFor(() => /Your listings|listed|no listing/i.test(pageText())), 'your listings not readable');
    await nap(1500);
    const open = PARSE.openListings(pageText());
    if (open >= SELL.maxListings) return what + ', but ' + open + ' listings are open already (the most allowed)';
    await goTo(/^List goods$/i);
    const form = () => [...document.querySelectorAll('main form')].find(x => /Unit price/i.test(x.innerText));
    need(await waitFor(form), 'the listing form did not open');
    for (const [i, start] of [[0, f.building + ' · '], [1, f.good + ' (']]) {
      const select = () => form().querySelectorAll('select')[i];
      const option = () => select() && [...select().options].find(o => o.text.startsWith(start));
      need(await waitFor(option, 8000), start + 'not offered in the listing form');
      if (select().value !== option().value) setValue(select(), option().value);
      await nap(900);
    }
    const lim = need(await waitFor(() => PARSE.listForm(form().innerText)), 'listing limits not readable');
    const amount = listAmount(lim.free, lim.min);
    if (!amount) return what + ': only ' + lim.free + ' free, nothing to list';
    const [units, price] = form().querySelectorAll('input[type=number]');
    setValue(units, String(amount)); setValue(price, lim.top.toFixed(2));
    const alliance = form().querySelector('input[type=checkbox]');
    if (alliance && alliance.checked) alliance.click();
    const submit = () => buttonIn(form(), /^List goods$/);
    need(await waitFor(() => submit() && !submit().disabled, 8000) && await click(submit), 'cannot press List goods');
    await nap(1500);
    if (!form()) await nap(500); else await goTo(/^My listings$/i);
    need(await waitFor(() => PARSE.openListings(pageText()) > open), 'the listing was not confirmed - look at Market, My listings');
    return f.building + ': listed ' + amount + ' ' + f.unit + ' ' + f.good + ' at EUR ' + lim.top.toFixed(2);
  }
  async function sellSurplus(did) {
    await buildingsList();
    const full = [];
    for (const b of PARSE.production(panel().innerText)) {
      const { info } = await readBuilding(b.name, false);
      for (const s of info.stock) if (listAmount(s.have - (s.reserved || 0))) full.push({ building: b.name, ...s });
    }
    if (!full.length) did.push('Market: nothing above the ' + SELL.cushion + ' cushion to list');
    for (const f of full) {
      const note = await listGoods(f);
      did.push(note); log('Advisor: ' + note);
      await toMap();
    }
  }
  async function act() {
    const did = [];
    // no market listings (user, Dec 14): they rarely sell and reserved stock blocks the building; routes sell instead
    for (const [what, run] of [['Skills', learnSkills]]) {
      try { await run(did); }
      catch (e) { did.push(what + ' failed: ' + e.message); log('Advisor: ' + what + ' failed, ' + e.message); }
      try { await toMap(); await toContracts(); } catch (e) {}
    }
    return did;
  }
  async function watch() {
    let done = null;
    try {
      need(!form() && !lineForm(), 'an editor is open - close it');
      log('Advisor: checking');
      const did = await act();   // first act, so the advice sees the new state
      const check = await watchPass();
      const { pnl, loans } = await readMoney();
      await toContracts();
      await showCargo();
      const open = scan(), count = u => open.filter(o => o.unit === u).length;
      const head = need(PARSE.header((document.querySelector('header') || {}).innerText), 'balance not readable');
      const depots = PARSE.depots(check.listText), stops = PARSE.busBuildings(check.listText, typeNames());
      const y = pnl.yesterday, hours = Math.max(1, berlinMinutes(new Date()) / 60);
      const newPerHour = arrivalRate(load('arrivals', []), load('arrivalsSince', 0), Date.now()), tippers = load('tippers', null);
      done = recommend({
        cash: head.cash, level: head.level, loans,
        incomePerHour: y['Operating profit'] > 0 ? y['Operating profit'] / 24 : pnl.today['Operating profit'] / hours,
        contractNet: (y['Contract revenue'] || 0) + (y['Running cost'] || 0) + (y['Maintenance'] || 0),
        depots, bus: stops && { fareYesterday: y['Fare'] || 0, upkeep: upkeepPerDay(stops) },
        offers: { depots: check.depotOffers, now: { pallets: count('pallets'), t: count('t') }, perHour: newPerHour },
        // without half an hour of counting: the list turns over about once per offer lifetime
        bulk: { pool: bulkPool(), perHour: newPerHour ? newPerHour.t : count('t') * 60 / BULK.lifeMin, tippers: tippers === null ? null : Math.max(0, tippers - check.routeTippers) },
        idle: idleShare(load('idle', []), Date.now()), production: check.production, findings: check.findings,
      });
      done.facts.push(...offerLines(offerStats(load('offers', null), Date.now())));
      done.facts.push(...journalLines(journal(), t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })));
      done.at = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      done.did = did;
      advice = done; save('advice', done);
      log('Advisor: ' + done.next);
    }
    catch (e) { log('Advisor: check failed, ' + e.message); try { await toContracts(); } catch (e2) {} }
    render(); renderAdvice();
    return done;
  }
  function checkNow() { if (otherTab) return; watchAsked = true; pressed = true; nextLook = 0; log(busy ? 'Advisor: will check after the current step' : 'Advisor: check requested'); }

  // ---------------------------------------------------------------- route manager: goods of our buildings
  // v0.38.6: add 'collect only the good' and 'supply it' before the mixed pickup; nothing existing is changed or removed
  const placeName = key => key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
  async function moveStop(from, to) {
    for (let k = from; k > to; k--) {
      const name = txt(stopRows()[k]).split('\n')[1];
      const handle = need([...form().querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Move stop ' + (k + 1)), 'no move handle');
      touch(); handle.focus(); handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true, cancelable: true }));
      need(await waitFor(() => txt(stopRows()[k - 1]).split('\n')[1] === name, 4000), 'stop did not move');
    }
  }
  async function onlyGood(i, good) {
    const row = await openStop(i), name = placeName(good);
    need(await waitFor(() => row().querySelector('select'), 5000), 'stop has no goods list');
    const sel = row().querySelector('select'), only = need([...sel.options].find(o => /Only/.test(o.text)), 'no Only choice');
    touch(); setValue(sel, only.value);
    const boxes = () => [...row().querySelectorAll('input[type=checkbox]')].filter(x => !/^(Collect|Supply|Sell)$/.test(labelOf(x)));
    need(await waitFor(() => boxes().some(x => labelOf(x) === name), 5000), 'stop does not offer ' + name);
    for (const want of [true, false]) for (const x of boxes().filter(b => (labelOf(b) === name) === want)) if (x.checked !== want) { touch(); x.click(); await nap(300); }
    need(boxes().every(x => x.checked === (labelOf(x) === name)), 'could not limit the stop to ' + name);
  }
  async function repairSupply(job) {
    const source = placeName(job.source), target = placeName(job.key);
    try {
      await readRoutes();
      await openEditor(job.route);
      need(stopRows()[job.at] && txt(stopRows()[job.at]).includes(source), 'the route differs from the snapshot');
      const before = need(await freshLap(), 'lap not readable'), n = stopRows().length;
      for (const name of [source, target]) await pickStop(t => PARSE.isStop(t, name), name);
      await moveStop(n, job.at); await moveStop(n + 1, job.at + 1);
      await setActions(job.at, ['Collect']); await onlyGood(job.at, job.good);
      await setActions(job.at + 1, ['Supply']); await onlyGood(job.at + 1, job.good);
      const after = need(await freshLap(), 'lap not readable');
      if (!lapOk(before, after)) return 'Route ' + job.route + ' left alone: the lap would grow from ' + Math.round(before) + ' to ' + Math.round(after) + ' min';
      await asAbort(async () => guarded(opsLog, 'route', job.key, { route: job.route, stopsBefore: n }, 0, hook => saveForm(hook)));
      save('stallSince', { ...load('stallSince', {}), [job.key]: Date.now() });   // the new pickup gets its own time before it counts as overdue
      return 'Route ' + job.route + ' repaired: ' + job.good + ' is collected on its own for ' + job.key + ' (lap ' + Math.round(before) + ' to ' + Math.round(after) + ' min)';
    } finally { await closeEditor(); }
  }
  async function repairSupplies() {
    for (const t of observe(world, Date.now(), load('stallSince', {}), load('switched', {})).todo.filter(x => x.repair)) {
      if (openOps('route').some(o => o.target === t.repair.key || o.params.route === t.repair.route)) continue;
      try { log('Director: ' + await repairSupply(t.repair)); }
      catch (e) { if (!(e instanceof Abort)) throw e; log('Director: Route ' + t.repair.route + ' not repaired: ' + e.message); }
    }
  }
  let goodsNote = '', goodsWarn = '', goodsAt = restoreDue(load('dirDue', {}).goods, Date.now());
  const stopRows = () => [...form().querySelectorAll('li')].filter(li => [...li.querySelectorAll('button')].some(b => /^Remove stop/.test(b.getAttribute('aria-label') || txt(b))));
  const editorLap = () => { const m = form().innerText.match(/A lap takes about ([^.]+)\./); return m ? dur(m[1]) : null; };
  // v0.34.23: the lap line keeps the OLD figure for about 0.55 s after a stop is added, removed or switched (live trace Dec 18 21:07), so a read right after an edit
  // ranked buyers by the previous stop's lap. touch() notes each edit and the figure then shown; freshLap() waits until the figure changed (and held 150 ms) or 1.5 s passed.
  let lastEdit = { at: 0, lap: null, rows: null };
  const touch = rows => { const keep = rows === undefined ? lastEdit.rows : rows; try { lastEdit = { at: Date.now(), lap: editorLap(), rows: keep }; } catch (e) { lastEdit = { at: Date.now(), lap: null, rows: keep }; } };
  const freshLap = async (limit = 10000) => {
    const t0 = Date.now(); let v = null, since = t0;
    while (Date.now() - t0 < limit) {
      const cur = editorLap();
      if (cur !== v) { v = cur; since = Date.now(); }
      const sinceEdit = Date.now() - lastEdit.at;
      // v0.34.26: never read before the editor shows the stop count the last edit led to (a 1-stop editor has 'End: back at X, stop 1' and no lap line)
      if (v !== null && (lastEdit.rows == null || stopRows().length === lastEdit.rows) && ((v !== lastEdit.lap && Date.now() - since >= 150) || sinceEdit >= 1500)) return v;
      await sleep(S.pollMs);
    }
    return null;
  };
  const optionEls = () => [...document.querySelectorAll('[role=option]')];
  async function openOptions() {
    if (!optionEls().length) need(await click(() => inForm(/^Add a stop$/)), 'no Add a stop');
    need(await waitFor(() => optionEls().length, 8000), 'the stop list did not open');
    // the list fills in steps (seen Dec 18: 50 entries, then 100): return when two reads 150 ms apart agree
    for (let last = -1, k = 0; k < 40 && optionEls().length !== last; k++) { last = optionEls().length; await sleep(150); }
    return optionEls().map(o => PARSE.option(txt(o))).filter(Boolean);
  }
  async function pickStop(match, what, expect) {
    await pace();
    await openOptions();
    const el = () => optionEls().find(o => match(txt(o))), rows = stopRows().length;
    // v0.34.23: the list is complete when its size has not changed for 1.5 s (it fills in steps within 0.3 s): no 8 s wait for a buyer that is not there
    let found = null, size = -1, since = Date.now(), burst = false;
    const bo = { min: ROUTING.calmMin, windowMs: ROUTING.calmWindowMs, burstHoldMs: ROUTING.listBurstHoldMs, burstCapMs: ROUTING.listBurstCapMs };
    const t00 = Date.now();
    for (const t0 = Date.now(); ; await sleep(S.pollMs)) { found = el(); burst = burst || PARSE.inBurst(hits429, Date.now(), bo); if (optionEls().length !== size) { size = optionEls().length; since = Date.now(); } if (found || PARSE.listEnd(optionEls().map(txt), Date.now() - since, Date.now() - t0, burst, bo)) break; }   // look first, then judge the list (v0.34.32: longer during a burst of 429 answers)
    if (!found) log(PARSE.matchDiag(optionEls().map(txt), what, expect));   // v0.34.33: expected and candidates in a line of their own, under the journal's 600 characters
    need(found, 'stop not offered: ' + what + (found ? '' : PARSE.optionDiag(optionEls().map(txt), what, expect) + ' [list waited ' + (Date.now() - t00) + ' ms, 429 burst ' + (burst ? 'yes' : 'no') + ']' + ' stops=' + stopRows().map(r => txt(r).slice(0, 36)).join(' > ')));   // v0.34.21: say what the list held
    touch(rows + 1); need(await click(el), 'cannot add stop ' + what);
    need(await waitFor(() => stopRows().length === rows + 1, 8000), 'stop was not added: ' + what);
    await nap(900);
  }
  const sameBuyer = PARSE.sameBuyer;   // v0.34.22: by name and the prices of the goods both sides list (see PARSE.sameBuyer)
  async function openStop(i) {
    await pace();
    const row = () => stopRows()[i], head = () => row() && row().querySelector('button[aria-expanded]');
    need(head(), 'stop missing');
    if (head().getAttribute('aria-expanded') !== 'true') need(await click(head, false), 'stop did not open');
    return row;
  }
  // tick exactly these of Collect / Supply / Sell on one stop (wanted ones first: a stop may not be left without any)
  async function setActions(i, want) {
    const row = await openStop(i), box = name => [...row().querySelectorAll('input[type=checkbox]')].find(x => labelOf(x) === name);
    need(await waitFor(() => want.every(box), 5000), 'stop has no ' + want.join('/') + ' switch');
    for (const name of [...want, ...['Collect', 'Supply', 'Sell'].filter(n => !want.includes(n))])
      if (box(name) && box(name).checked !== want.includes(name)) { touch(); box(name).click(); await nap(500); }
    need(await waitFor(() => want.every(n => box(n) && box(n).checked), 3000), 'could not set the stop');
  }
  async function cutStops(keep) {
    for (let i = 0; i < 8 && stopRows().length > keep; i++) {
      const n = stopRows().length;
      touch(n - 1); need(await click(() => inForm(new RegExp('^Remove stop ' + n + '$'))), 'cannot remove stop ' + n);
      need(await waitFor(() => stopRows().length === n - 1, 5000), 'stop was not removed');
      await nap(500);
    }
    need(stopRows().length <= keep, 'stops could not be removed');
  }
  const heldForTrial = num => { const t = load('trial', null); return !!t && !!t.pending && t.num === num; };
  const snapVehicle = num => (world.depots ? world.depots.data.depots : []).flatMap(d => d.vehicles || []).find(v => v.num === num);
  // .known: the editor listed trucks (or the depot really has none); an unrendered list must not look like a shortage
  const haulers = async (rig, depot) => {
    const listed = await editorTrucks(), snap = fresh_('depots'), own = snap && snap.depots.find(d => d.mode === 'freight' && d.number === depot);
    const free = listed.map(t => { if (!Object.values(RIGS).some(r => r.models.includes(t.model)) && !loadOf(t.model) && !/bus|Frost/i.test(t.model)) { const seen = load('strange', []); if (!seen.includes(t.model)) { save('strange', seen.concat(t.model)); log('Routes: vehicle model not in the rig table: ' + t.model + ' (not used; tell me its role)'); } } return t; }).filter(t => RIGS[rig].models.includes(t.model) && !t.others && !t.checked && canHaul(snapVehicle(t.num), rig) && !heldForTrial(t.num));
    free.known = !!snap && (listed.length > 0 || (!!own && !own.vehicles.length));
    return free;
  };
  // best price per good as seen from a route that collects at this building (the editor is cancelled)
  // v0.43.1: a lookup opens the route editor and blocks job dispatch: only a few a pass, the rest reuse the saved answer
  let probeBudget = 0;
  async function probeBuyers(name) {
    const live = liveBuilding(name), had = load('probes', {})[name];
    if (live && had && had.list.length && had.sig === pageSig(live) && Date.now() - had.at < REUSE.pageMs) return had.list;
    if (had && had.list.length && probeBudget <= 0 && Date.now() - had.at < 12 * 36e5) return had.list;
    if (had && !had.list.length && Date.now() - had.at < Math.min(8, 2 ** (had.fails - 1)) * 15 * 60000) return had.list;
    if (probeBudget <= 0) throw new Abort('buyer lookup waits for the next pass');
    probeBudget--;
    try {
      await openEditor(null);
      await pickStop(t => t === name, name);
      const list = await openOptions();
      if (live) save('probes', { ...load('probes', {}), [name]: { sig: pageSig(live), at: Date.now(), list, fails: list.length ? 0 : ((had && had.fails) || 0) + 1 } });
      return list;
    } finally { await closeEditor(); }
  }
  // the route list, all of it
  async function toRouteList() {
    await goTab(/^ROUTES/i, () => panelButton(/^New route$/));
    if (panelButton(/^Show \d+ more/)) { await click(() => panelButton(/^Show \d+ more/), false); await nap(800); }
  }
  async function stopsOf(number) {
    await openRoute(number);
    return need(await waitFor(() => { const s = PARSE.stops(rowByNumber(number).innerText); return s.length ? s : null; }, 8000), 'route ' + number + ' has no readable stops');
  }
  // One building's route: create it, or edit it when another destination is clearly better.
  // job = { name, goods, supply: [factory names], route: row or null, stops, taken: [buyers already served], depots }
  // v0.34.29: milliseconds until a buyer row shows its price lines, -1 when they did not show within `limit`
  // v0.34.30: `want` = the goods the route carries; once a first line shows, `settle` ms more are given for the lines of the others (the editor asks for the buyers of each good on its own, so they arrive one by one)
  async function priceWait(row, limit, want = [], settle = 0) {
    const t0 = Date.now();
    if (!(await waitFor(() => row() && Object.keys(PARSE.sellPrices(row().innerText)).length, limit))) return -1;
    const ms = Date.now() - t0;
    if (settle > 0 && want.length) await waitFor(() => !row() || want.every(g => g in PARSE.sellPrices(row().innerText)), settle);
    return ms;
  }
  async function fixRoute(job, dry) {
    const { name, goods, supply, route } = job, unit = goods[0].unit, label = route ? 'Route ' + route.number : name, rig = need(rigOf(goods[0].good), name + ': no rig for ' + goods[0].good);
    const depots = route ? [route.depot] : job.depots;
    // another tipper on this route no longer earns on jobs: count that against it, from the bulk offers really seen
    const spareDay = Math.max(ROUTING.spareMin, unit === 't' ? bulkValue(bulkPool(), 0).perDay : 0);
    let size = RIGS[rig].size;   // of the trucks on the route: a semi carries far more than a rigid
    const net = (b, lap, n) => valueOf(b, goods, lap, n, size) - Math.max(0, n - 1) * spareDay;
    for (const depot of depots) {
      try {
        await openEditor(route ? route.number : null);
        if (!route) { need(radio(/^Loop/).checked || (radio(/^Loop/).click(), await nap(900), radio(/^Loop/).checked), 'could not choose loop'); await setDepot(depot); }
        const free = await haulers(rig, depot), have = route ? route.vehicles : 0;
        const on = (await editorTrucks()).filter(t => t.checked && loadOf(t.model));
        on.forEach(t => job.reserve.set(t.num, { id: t.id, depot }));
        if (route && on.length) size = on.reduce((n, t) => n + loadOf(t.model), 0) / on.length;
        if (!route && !free.length && !dry) {   // no rig of this kind at this depot: maybe worth buying one
          const nb = (job.near || []).slice().sort((a, b) => b.price - a.price)[0];
          if (nb) job.wants.push({ freeKnown: free.known, name, rig, have: 0, ...rigWant({ rate: rateOf(goods), lap: lapGuess(size, 2 + supply.length, nb.km), size, have: 0, value: nb.price, km: nb.km, unit }) });
          continue;
        }
        if (!route && free.length) await tick([free[0].id]);   // the lap shown depends on the vehicle
        let current = null, lapNow = 0;
        const oldSupply = route ? job.stops.slice(1, -1).map(s => s.name) : [];
        if (route) {
          const last = job.stops.length - 1, row = await openStop(last);
          const prices = {};
          const firstWait = await priceWait(row, ROUTING.priceWaitMs, goods.map(g => g.good), ROUTING.priceSettleMs);   // v0.34.29: 3 s -> ROUTING.priceWaitMs; lines that are missing do not come later in this editor (Dec 18), by hand they show within 0.2 s (Dec 19)
          const readPrices = () => { for (const g of goods) { const p = PARSE.sellPrice(row().innerText, g.good); if (p) prices[g.good] = p.price; } Object.assign(prices, Object.assign(PARSE.sellPrices(row().innerText), prices)); for (const g of Object.keys(prices)) if (!(prices[g] > 0)) delete prices[g]; };   // v0.34.27: also the goods the row shows that the script did not expect; v0.34.33: a price of 0 is no price
          readPrices(); noteBuyer(route.number, row().innerText);
          for (let again = 0; again < 0 && !Object.keys(prices).length; again++) {   // (off Dec 18 20:30: measured, a reopened stop never brought the lines back, a reopened editor always did) the list sometimes comes without our good at first: close the stop, open it again, read again
            const hd = () => row().querySelector('button[aria-expanded]');
            await click(hd, false); await nap(600); await openStop(last);
            await waitFor(() => Object.keys(PARSE.sellPrices(row().innerText)).length, 6000); readPrices();
          }
          if (PARSE.priceIssue(prices, goods[0].good)) {   // v0.34.33: the carried good's price missing (was: no line at all): still nothing: a fresh editor shows the lines within 2 s by hand (measured Dec 18), so close it and open it again (nothing was changed yet)
            await closeEditor(); await nap(800); await calm(); await openEditor(route.number); await openStop(last);
            const freshWait = await priceWait(row, 4000, goods.map(g => g.good), ROUTING.priceSettleMs); readPrices();
            log('Routes: ' + label + ': price lines came back only after reopening the editor' + (PARSE.priceIssue(prices, goods[0].good) ? ' - not even then' : '') + PARSE.waitDiag(firstWait, ROUTING.priceWaitMs, freshWait));
            if (PARSE.priceIssue(prices, goods[0].good)) {   // v0.34.20: the old diag cut the HTML after 900 characters, before any price line: log the row's text and the END of its HTML, then look once more after 1.5 s
              const snap = () => row() ? PARSE.diagRow(row().innerHTML, row().innerText) : null, first = snap();
              await waitFor(() => row() && Object.keys(PARSE.sellPrices(row().innerText)).length, 1500); readPrices();
              const hd = row() && row().querySelector('button[aria-expanded]'), later = snap();
              log('Routes: diag ' + label + ': expanded=' + (hd && hd.getAttribute('aria-expanded')) + ', visible=' + document.visibilityState + ', rows=' + stopRows().length + ', goods=' + goods.map(g => g.good).join('/') + ', late=' + (Object.keys(prices).length ? 'prices after +1.5 s ' + JSON.stringify(prices) : 'none after +1.5 s') + ', text0=' + (first ? first.text : 'no row') + ' | text1=' + (later ? later.text : 'no row') + ' | tail=' + (later ? later.html : 'no row'));
            }
          }
          // the game sometimes shows no price lines at all (Dec 18, routes 17, 19, 39, 40): fall back to the last price read for this route, at most 12 h old
          const seenPrices = load('seenPrices', {}), key = route.number + '|' + job.stops[last].name;
          // v0.34.33: only a read that has the carried good's price is remembered (Dec 19 10:23: Route 37's row showed only Limestone and overwrote the memory); a read without it is filled from a memory under 12 h old, missing goods only
          if (!PARSE.priceIssue(prices, goods[0].good)) { seenPrices[key] = { t: Date.now(), prices }; save('seenPrices', seenPrices); }
          else if (seenPrices[key] && Date.now() - seenPrices[key].t < 432e5) { const issue = PARSE.priceIssue(prices, goods[0].good); for (const g in seenPrices[key].prices) if (!(g in prices)) prices[g] = seenPrices[key].prices[g]; log('Routes: ' + label + ': ' + issue + ', filled from the memory of ' + Math.round((Date.now() - seenPrices[key].t) / 60000) + ' min ago'); }
          if (!Object.keys(prices).length && job.stops.length > 2 && /€[\d,.]+ for 1 /.test(row().innerText)) return label + ': keeps its buyer (it sells what its factory makes, left as it is)';   // route 17: quarry -> concrete plant -> buyer of concrete
          need(!PARSE.priceIssue(prices, goods[0].good), label + ': buyer price not readable: ' + PARSE.priceIssue(prices, goods[0].good) + ' (' + JSON.stringify(row().innerText.slice(0, 300)) + ')');   // v0.34.33: never go on with a price of 0
          current = { name: job.stops[last].name, prices, km: ((job.near || []).find(b => b.name === job.stops[last].name && Math.abs(b.price - prices[goods[0].good]) < 0.005) || {}).km }; lapNow = need(route.lap || editorLap(), label + ': lap not readable');
          await cutStops(1);
        } else {
          const input = need([...form().querySelectorAll('input')].find(i => i.type === 'text'), 'no name field');
          setValue(input, ('Goods ' + name).slice(0, 32)); await nap(300);
          await noReturn();
          await pickStop(t => t === name, name); await setActions(0, ['Collect']);
        }
        for (const factory of supply) { await pickStop(t => t === factory, factory); await setActions(stopRows().length - 1, ['Supply']); }
        const keep = 1 + supply.length, list = await openOptions();
        // the buyer the route has now is in the list again once its stop is gone
        const pb = current && PARSE.presentBuyer(current, list);   // v0.34.27: shared goods only (the list shows what the route carries, the row what the buyer pays for); v0.34.30: no shared good at all falls back to the one entry at the same distance
        let now = pb && pb.buyer;
        if (pb && pb.how === 'km') log('Routes: ' + label + ': present buyer ' + current.name + ' found by its distance of ' + current.km + ' km (its row showed ' + Object.keys(current.prices).join('/') + ', the list ' + Object.keys(now.prices).join('/') + ')');
        // a buyer that is also a contract or project site stands in the list by name only; its distance is in the Ship panel
        if (current && !now && optionEls().some(o => txt(o) === current.name)) {
          const known = job.near.find(b => b.name === current.name && Math.abs(b.price - current.prices[goods[0].good]) < 0.005);
          now = { name: current.name, km: known ? known.km : 1, prices: current.prices, plain: true };
        }
        need(!route || now, label + ': its present buyer is not in the list, left alone');
        const offered = b => t => b.plain ? t === b.name : sameBuyer(PARSE.option(t), b);
        const others = list.filter(b => !job.taken.some(t => sameBuyer(t, b)) && !sameBuyer(b, now));
        const tries = (now ? [now] : []).concat(shortlist(others, goods, now ? now.km : 1, lapNow || 16, Math.max(1, have)));
        need(tries.length, label + (list.length ? ': no buyer for ' : ': no market buyer yet for ') + goods.map(g => g.good).join(', ') + ' (list ' + list.length + ', others ' + others.length + ', priced ' + others.filter(b => mixPrice(b.prices, goods) > 0).length + ', taken ' + job.taken.length + ', first ' + JSON.stringify(list.slice(0, 2)) + ')');
        const seen = [];
        for (const b of tries) {
          await cutStops(keep);
          await pickStop(offered(b), b.name, b); await setActions(stopRows().length - 1, ['Sell']);
          if (b.plain) {
            const row = await openStop(stopRows().length - 1); await waitFor(() => PARSE.sellPrice(row().innerText, goods[0].good), 8000); const shown = PARSE.sellPrice(row().innerText, goods[0].good);
            need(shown && Math.abs(shown.price - b.prices[goods[0].good]) < 0.005, label + ': cannot tell its present buyer apart, left alone');
          }
          const lap0 = editorLap();
          if (dry) { const trace = []; for (let t0 = Date.now(), last = '#'; Date.now() - t0 < 3000; await sleep(100)) { const v = editorLap(); if (v !== last) { trace.push(Date.now() - t0 + 'ms=' + v); last = v; } } log('Routes: lap trace ' + label + ' after ' + b.name + ': before ' + lap0 + ', ' + trace.join(' ')); }
          const lap1 = await freshLap();
          // v0.34.24: a buyer whose lap the game does not show is skipped (Dec 18 21:15: Cement works 1 lost its whole pass to one such buyer); only the present buyer is needed for the comparison
          if (PARSE.skipNoLap(lap1, seen.length, b === now && !!route)) { log('Routes: ' + label + ': skipped ' + b.name + ', lap not shown' + PARSE.lapDiag(form() ? form().innerText : '')); continue; }
          const lap = need(lap1, label + ': lap not readable (after ' + b.name + ')' + PARSE.lapDiag(form() ? form().innerText : '')), vehicles = Math.max(have, Math.min(vehiclesFor(goods, lap, size), have + free.length), dry && !route ? 1 : 0);
          seen.push({ b, lap, vehicles, eur: net(b, lap, vehicles) });
        }
        const best = seen.slice().sort((a, b) => b.eur - a.eur)[0];
        const wantedN = vehiclesFor(goods, best.lap, size);
        if (wantedN > have + free.length && wantedN > 0) job.wants.push({ freeKnown: free.known, name, rig, have: have + free.length, ...rigWant({ rate: rateOf(goods), lap: best.lap, size, have: have + free.length, value: mixPrice(best.b.prices, goods), km: best.b.km, unit }) });
        const stay = route && oldSupply.join() === supply.join() ? seen[0] : null;   // same factories: compare with today
        const before = stay ? net(now, lapNow, have) : 0;
        if (stay && !worthSwitching(before, best.eur)) { job.taken.push(now); return label + ': keeps its buyer (EUR ' + PARSE.keepPrice(current.prices, goods[0].good, mixPrice(current.prices, goods)) + '), carries ' + Math.min(rateOf(goods), have * size * 60 / lapNow).toFixed(1) + ' of ' + rateOf(goods).toFixed(1) + ' ' + unit + '/h made'; }
        if (route && Date.now() - (load('switched', {})[route.number] || 0) < ROUTING.holdHours * 36e5) return label + ': changed recently, waiting';
        if (!route && (!best.vehicles || best.eur <= 0)) return name + ': no profitable route';
        job.taken.push(best.b);
        await cutStops(keep);
        await pickStop(offered(best.b), best.b.name, best.b); await setActions(stopRows().length - 1, ['Sell']);
        const add = free.slice(0, Math.max(0, best.vehicles - have));
        await tick(add.map(t => t.id));
        add.forEach(t => job.reserve.set(t.num, { id: t.id, depot }));
        const to = supply.concat(best.b.name.replace(/^.* near /, '')).join(' → ');
        const what = (route ? label : 'new route for ' + name) + ' → ' + to + ' (' + best.b.km + ' km, EUR ' + PARSE.eur(mixPrice(best.b.prices, goods)) + ', lap ' + Math.round(best.lap) + ' min'
          + (add.length ? ', +' + add.length + ' vehicle' : '') + (stay ? ', about +EUR ' + (best.eur - before).toFixed(0) + '/day' : '') + ')';
        if (dry) return 'would set ' + what;
        const expected = [name, ...supply, best.b.name];
        const params = { route: route ? route.number : null, expected, before: route ? job.stops.map(x => x.name) : null, vehiclesBefore: route ? route.vehicles : 0, vehicles: best.vehicles, good: goods[0].good, price: best.b.prices[goods[0].good], buyer: best.b.name, known: (await knownRoutes()) };
        await asAbort(() => guarded(opsLog, 'route', name, params, 0, async hook => {
        await saveForm(hook);
        // the game must show exactly what was meant, or the feature stops
        const rows = await readRoutes();
        let saved = null;
        const chain = r => (r.stops.length > 1 && r.stops[r.stops.length - 1] === r.stops[0] ? r.stops.slice(0, -1) : r.stops).join('|');
        for (const r of rows.filter(r => route ? r.number === route.number : chain(r) === expected.join('|'))) saved = { r, stops: await stopsOf(r.number) };
        if (!saved || saved.stops.map(s => s.name).join('|') !== expected.join('|') || !manageable(saved.stops, job.names) || saved.r.vehicles < best.vehicles || saved.r.paused) throw new Unsafe('check ' + label + ' by hand: the saved route differs from the plan');
        // many buyers share a name: only the price proves it is the chosen one
        await toRouteList();
        const paidNow = await readSellPrice(saved.r.number, best.b.name, goods[0].good);
        if (Math.abs(paidNow.price - best.b.prices[goods[0].good]) >= 0.005) throw new Unsafe('check ' + label + ' by hand: it sells to another buyer than planned');
        const held = load('switched', {}); held[saved.r.number] = Date.now(); save('switched', held);
        }));
        return 'set ' + what;
      } finally { await closeEditor(); }
    }
    return name + ': no free ' + RIGS[rig].tractor + ' for a route';
  }
  // ---------------------------------------------------------------- v0.30.0: production rigs (loops, buying, coupling, Reserved)
  // A new route does not drive back to the depot after every lap and never pauses when there is nothing to carry (the layout may change: missing switches are skipped)
  async function noReturn() {
    const back = [...form().querySelectorAll('input[type=checkbox]')].find(i => /Return to the depot after each lap/i.test(labelOf(i)));
    if (back && back.checked) { back.click(); await nap(500); need(!back.checked, 'could not switch off the depot return'); }
    const sel = [...form().querySelectorAll('select')].find(x => [...x.options].some(o => o.text.trim() === 'Never'));
    if (sel) { const o = [...sel.options].find(o => o.text.trim() === 'Never'); if (sel.value !== o.value) { setValue(sel, o.value); await nap(400); } }
  }
  const chainKey = (r, names) => (r.stops.length > 1 && r.stops[r.stops.length - 1] === r.stops[0] ? r.stops.slice(0, -1) : r.stops).join('|');
  const knownRoutes = async () => [...new Set(listedRoutes.concat(((world.routes && world.routes.data.routes) || []).map(r => r.number)))];
  // a loop route: source (Collect) -> factory (Supply, and Collect for a chain) -> buyer of the product (chain only)
  async function fixLoop(job, dry) {
    const { name, shape, factory, goods, out } = job, rig = rigOf(goods[0].good), size = RIGS[rig].size, expected = [name, factory.name];
    for (const depot of job.depots) {
      try {
        await openEditor(null);
        need(radio(/^Loop/).checked || (radio(/^Loop/).click(), await nap(900), radio(/^Loop/).checked), 'could not choose loop');
        await setDepot(depot);
        const free = await haulers(rig, depot);
        if (!free.length) {
          if (!dry && job.value > 0) job.wants.push({ freeKnown: free.known, name, rig, have: 0, ...rigWant({ rate: rateOf(goods), lap: lapGuess(size, shape === 'chain' ? 4 : 2, 3), size, have: 0, value: job.value, km: 3, unit: goods[0].unit }) });
          continue;
        }
        await tick([free[0].id]);
        const input = need([...form().querySelectorAll('input')].find(i => i.type === 'text'), 'no name field');
        setValue(input, ('Goods ' + name).slice(0, 32)); await nap(300);
        await noReturn();
        await pickStop(t => t === name, name); await setActions(0, ['Collect']);
        await pickStop(t => t === factory.name, factory.name); await setActions(1, shape === 'chain' ? ['Supply', 'Collect'] : ['Supply']);
        let buyer = null, lap = null;
        if (shape === 'chain') {
          const list = await openOptions(), offered = b => t => sameBuyer(PARSE.option(t), b);
          const tries = shortlist(list.filter(b => !job.taken.some(t => sameBuyer(t, b))), out, 1, 30, 1);
          need(tries.length, name + ': no buyer for ' + out.map(g => g.good).join(', '));
          const seen = [];
          for (const b of tries) {
            await cutStops(2); await pickStop(offered(b), b.name, b); await setActions(2, ['Sell']);
            const l = await freshLap();
            if (!l) { log('Routes: ' + name + ': skipped ' + b.name + ', lap not shown' + PARSE.lapDiag(form() ? form().innerText : '')); continue; }
            seen.push({ b, l, eur: valueOf(b, out, l, vehiclesFor(goods, l, size), size) });
          }
          const best = need(seen.slice().sort((a, b) => b.eur - a.eur)[0], name + ': no buyer shows a lap time');
          await cutStops(2); await pickStop(offered(best.b), best.b.name, best.b); await setActions(2, ['Sell']);
          buyer = best.b; expected.push(buyer.name);
          save('prices', { ...load('prices', {}), ...buyer.prices });
        }
        lap = need(await freshLap(), name + ': lap not readable' + PARSE.lapDiag(form() ? form().innerText : ''));
        const n = Math.max(1, Math.min(vehiclesFor(goods, lap, size), free.length));
        await tick(free.slice(0, n).map(t => t.id));
        const what = 'new ' + shape + ' route ' + expected.join(' → ') + ' (lap ' + Math.round(lap) + ' min, ' + n + ' ' + RIGS[rig].tractor + ')';
        if (dry) return 'would set ' + what;
        const params = { route: null, expected, vehicles: n, known: (await knownRoutes()), ...(buyer ? { good: out[0].good, price: buyer.prices[out[0].good], buyer: buyer.name } : {}) };
        await asAbort(() => guarded(opsLog, 'route', name, params, 0, async hook => {
        await saveForm(hook);
        const rows = await readRoutes(), saved = rows.find(r => chainKey(r) === expected.join('|'));
        if (!saved) throw new Unsafe('check ' + name + ' by hand: the saved route is not the planned one');
        const stops = await stopsOf(saved.number);
        if (stops.map(x => x.name).join('|') !== expected.join('|') || shapeOfStops(stops, job.names) !== shape || saved.vehicles < n || saved.paused) throw new Unsafe('check ' + name + ' by hand: the saved route differs from the plan');
        if (buyer) {
          await toRouteList();
          const paid = await readSellPrice(saved.number, buyer.name, out[0].good);
          if (Math.abs(paid.price - buyer.prices[out[0].good]) >= 0.005) throw new Unsafe('check ' + name + ' by hand: it sells to another buyer than planned');
          job.taken.push(buyer);
        }
        }));
        free.slice(0, n).forEach(t => job.reserve.set(t.num, { id: t.id, depot }));
        return 'set ' + what;
      } finally { await closeEditor(); }
    }
    return name + ': no free ' + RIGS[rig].tractor + ' for a ' + shape + ' route';
  }
  // a loop route that exists: give it the rigs its goods need (a rig that is missing goes to the shopping list)
  // the planner asks the same question as the stall advice: do the routes that collect from this building already carry what it makes? null = cannot tell
  function plannedRigs(name, have) {
    const b = world.buildings && world.routes && world.depots && world.buildings.data.buildings.find(x => x.key === buildingKey(name));
    if (!b) return null;
    const tn = transportNeed(b, routeFlows(world.routes.data.routes, world.buildings.data.buildings, world.depots.data.depots.flatMap(d => d.vehicles || [])));
    return tn.known ? have + tn.extra : null;
  }
  // everything a look at one building depended on, read from the snapshot and the price books (null when a part is missing: then nothing is reused)
  function memoFor(b, own, supply, sh, goods, best, taken) {
    const dep = fresh_('depots'), rts = fresh_('routes'), bl = fresh_('buildings');
    return memoInputs({ b, own, supply, shape: sh.shape, kind: rigOf(goods[0].good), best, taken, live: liveBuilding, depots: dep && dep.depots, routes: rts && rts.routes, buildings: bl && bl.buildings, rates: load('rates', {}), seen: load('seenPrices', {}) });
  }
  async function topUp(job, dry) {
    const { route, goods } = job, rig = rigOf(goods[0].good), size = RIGS[rig].size, label = 'Route ' + route.number;
    try {
      await openEditor(route.number);
      const lap = route.lap || editorLap();
      if (!lap) return label + ': lap not readable, left alone';
      (await editorTrucks()).filter(t => t.checked).forEach(t => job.reserve.set(t.num, { id: t.id, depot: route.depot }));
      const free = await haulers(rig, route.depot), have = job.have, wanted = plannedRigs(job.name, have) ?? vehiclesFor(goods, lap, size), add = free.slice(0, Math.max(0, wanted - have));
      if (wanted > have + add.length && !dry && job.value > 0) job.wants.push({ freeKnown: free.known, name: job.name, rig, have: have + add.length, ...rigWant({ rate: rateOf(goods), lap, size, have: have + add.length, value: job.value, km: 3, unit: goods[0].unit }) });
      if (!add.length) return label + ': ' + have + ' of ' + wanted + ' rigs, nothing to add';
      await tick(add.map(t => t.id));
      if (dry) return 'would add ' + add.length + ' vehicle to ' + label;
      await asAbort(() => guarded(opsLog, 'route', job.name, { route: route.number, vehicles: route.vehicles + add.length, vehiclesBefore: route.vehicles }, 0, async hook => {
        await saveForm(hook);
        const now = (await readRoutes()).find(r => r.number === route.number);
        if (!now || now.vehicles < route.vehicles + add.length || now.paused) throw new Unsafe('check ' + label + ' by hand: vehicles were not added');
      }));
      add.forEach(t => job.reserve.set(t.num, { id: t.id, depot: route.depot }));
      return 'set ' + label + ': +' + add.length + ' ' + RIGS[rig].tractor;
    } finally { await closeEditor(); }
  }
  // ---- reserving: a vehicle on a goods route gets no contracts and no recurring jobs (the vehicle page's "Reserved" switch)
  async function reserveVehicles(items, want = true) {
    const done = [];
    for (const [num, { id, depot }] of items) {
      try {
        await openDepot(depot);
        const link = () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/play/fleet/' + id);
        need(await click(link), 'cannot open vehicle #' + num);
        const sw = () => [...document.querySelectorAll('button')].find(b => txt(b) === 'Reserved' && b.hasAttribute('aria-checked'));
        need(await waitFor(sw, 15000), 'no Reserved switch for #' + num);
        if (sw().getAttribute('aria-checked') !== String(want)) {
          const all = () => [...document.querySelectorAll('button')].find(b => txt(b) === 'All trips' && b.hasAttribute('aria-checked'));   // one of three choices: Reserved is left by choosing another
          need(await click(want ? sw : all), 'cannot switch Reserved for #' + num);
          need(await waitFor(() => sw() && sw().getAttribute('aria-checked') === String(want), 10000), 'Reserved was not switched for #' + num);
          done.push(num);
        }
        save('reservedOk', want ? [...new Set(load('reservedOk', []).concat(num))] : load('reservedOk', []).filter(n => n !== num));
        await toMap();
      } finally { await toMap(); }
    }
    reservedSeen = null;
    return done;
  }
  // ---- buying: the only place the script ever spends money on vehicles (user, Dec 16 2026; limits in ROUTING and mayBuy)
  async function openDepot(n) {
    await buildingsList();
    await gate('depot ' + n);
    need(await click(() => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith('Depot ' + n + ' ·'))), 'cannot open depot ' + n);
    return need(await waitFor(() => panel() && panelButton(/^All depots$/) && PARSE.depotInfo(panel().innerText)), 'depot ' + n + ' not readable');
  }
  // any depot by its name in the Buildings list ('Bus depot 3'): v0.39.0
  async function openPlace(name) {
    await buildingsList();
    await gate(name);
    const row = () => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith(name + ' ·'));
    need(await waitFor(row, 10000), name + ' is not in the Buildings list');   // the list fills after the tab
    need(await click(row), 'cannot open ' + name);
    need(await waitFor(() => panel() && panelButton(/^All (depots|buildings)$/)), name + ' did not open');
  }
  async function readDepotInfos() {
    await buildingsList();
    const ns = [...panel().innerText.matchAll(/^Depot (\d+) · level/gm)].map(m => +m[1]), out = [];
    for (const n of ns) out.push({ n, ...(await openDepot(n)) });
    await buildingsList();
    return out;
  }
  const permits = () => permitsOf(load('permits', null)), may = (what, name, judged) => (runEngine && what === 'invest') || permitted(permits(), what, name, judged);
  function setPermit(what, v) {
    if (!PERMITS.includes(what)) return 'unknown permission ' + what + ': ' + PERMITS.join(', ');
    save('permits', { ...load('permits', {}), [what]: what === 'skills' && typeof v === 'string' ? [v] : v });
    log('Director: ' + permitLine(permits())); render();
    return permits();
  }
  async function buyClick(find, price) {
    if (!may('invest')) return false;
    const el = find(); if (!el || el.disabled || !allowedBuy(txt(el), price)) return false;
    audit('BUY', el); el.click();
    return true;
  }
  async function capitalClick(find, cost) {
    if (!may('invest')) return false;
    const el = find(); if (!el || el.disabled || !allowedCapital(txt(el), cost)) return false;
    audit('BUY', el); el.click();
    return true;
  }
  // one upgrade: never while the game still lets the building be moved (an upgrade blocks moving until the window is over)
  async function upgradeDepot(job, hook) {
    await buildingsList();
    need(await click(() => [...panel().querySelectorAll('button')].find(b => txt(b).startsWith(job.depot + ' · '))), 'cannot open ' + job.depot);
    const start = () => panelButton(new RegExp('^Upgrade to level ' + job.level + '$'));
    need(await waitFor(start, 8000), 'no upgrade offered');
    if (/Can be moved until/.test(panel().innerText)) return job.depot + ' not upgraded: it can still be moved - check its place first';
    need(await capitalClick(start, job.cost), 'cannot start the upgrade');
    const confirm = () => [...document.querySelectorAll('button')].find(b => /^Build for €/.test(txt(b)));
    need(await waitFor(confirm, 8000), 'no confirm button');
    const lacks = panel() && panel().innerText.match(/You need €([\d,.]+) and have €([\d,.]+)/); if (lacks && money('€' + lacks[2]) < job.cost) throw new Abort('not enough cash: ' + lacks[0]);
    if (hook) await hook('buy-click');
    if (!await capitalClick(confirm, job.cost)) throw Object.assign(new Abort('the price differs from ' + job.cost + ': left alone'), { noClick: true });
    need(await waitFor(() => !confirm() && !start(), 15000), 'upgrade not confirmed');
    return job.depot + ' upgrading to level ' + job.level + ' (EUR ' + job.cost + ', pays back in about ' + job.days + ' days)';
  }
  async function assignSpareBuses() {
    const d = world.depots, r = world.routes;
    if (!d || !r || Date.now() - d.at > WORLD.staleSec.depots * 1000) return;
    for (const s of spareBuses(d.data.depots, r.data.routes)) {
      try {
        await toRoutes();
        await editLine(s.line);
        const box = need(busBoxes().find(i => busNum(i) === s.bus), 'bus #' + s.bus + ' is not offered');
        if (box.checked) continue;   // already on the line: the route data is older than the change
        box.click(); await nap(400);
        need(tickedBuses().includes(s.bus), 'bus #' + s.bus + ' could not be ticked');
        const every = need(await fleetInterval(), 'lap not readable');
        await setInterval_(every);
        await submitLine();
        log('Director: bus #' + s.bus + ' now runs line ' + s.line + ' (every ' + every + ' min)');
        recordAct('assign', 'bus #' + s.bus + ' to line ' + s.line);
      } catch (e) { if (!(e instanceof Abort)) throw e; log('Director: bus #' + s.bus + ' not assigned: ' + e.message); }
      finally { await closeLine(); }
    }
  }
  function placementReport() {
    const B = world.buildings, R = world.routes;
    if (!B || !R) return;
    for (const b of B.data.buildings) {
      const p = placement(b, R.data.routes, B.data.buildings, Date.now());
      if (p && p.movable && p.move && !simpleWiring(p.key, R.data.routes)) log('Director: ' + p.key + ' is ' + p.km + ' km from what it trades with, ' + p.bestKm + ' km is possible' + (p.routed ? ' (a route stops there)' : ''));
    }
  }
  // v0.57.1: what the buyer of a sell stop takes an hour, kept by its place
  function noteBuyer(number, text) {
    const r = world.routes && world.routes.data.routes.find(x => x.number === number), sells = r ? r.stops.filter(x => x.actions.includes('sell')) : [], goods = PARSE.buyerRoom(text);
    if (sells.length !== 1 || !Object.keys(goods).length) return false;
    const all = load('buyers', {}), key = sellKey(sells[0]);
    save('buyers', { ...all, [key]: { at: Date.now(), goods: { ...((all[key] || {}).goods), ...goods } } });
    return true;
  }
  const buyerAsked = {};
  async function readBuyers(numbers) {
    let got = 0;
    for (const n of numbers.filter(x => !(Date.now() - buyerAsked[x] < 6 * 36e5)).slice(0, UPGRADE.asksPerPass)) {
      buyerAsked[n] = Date.now();
      const r = world.routes.data.routes.find(x => x.number === n), at = r ? r.stops.findIndex(x => x.actions.includes('sell')) : -1;
      if (at < 0) continue;
      try {
        await toRoutes(); need(await waitFor(() => rowByNumber(n), 6000), 'route ' + n + ' is not in the list');
        await openEditor(n);
        const row = await openStop(at);
        if (await waitFor(() => row() && Object.keys(PARSE.buyerRoom(row().innerText)).length, 6000) && noteBuyer(n, row().innerText)) got++;
      } catch (e) { if (!(e instanceof Abort)) throw e; log('Director: buyer of route ' + n + ' not read, ' + e.message); }
      finally { await closeEditor(); await toMap(); }
    }
    return got;
  }
  async function investCapital() {
    await measure();
    await judgeTrial();
    placementReport();
    await movePass();
    await assignSpareBuses();
    const head = PARSE.header((document.querySelector('header') || {}).innerText), snap = world.depots, stops = world.stops;
    if (!head || !snap || Date.now() - snap.at > WORLD.staleSec.depots * 1000) return;
    const today = () => load('capital', []).filter(x => Date.now() - x[0] < 864e5);
    // v0.51.0: judged on live figures - what each upgrade would add, what a bus really takes in fares, and what the company made yesterday
    const stats = load('earnings', null) || {}, buses = snap.data.depots.filter(d => d.mode !== 'freight').reduce((n, d) => n + (d.vehicles || []).length, 0);
    const day = (stats.pnl && stats.pnl.yesterday) || {};
    const use = fleetUse(snap.data.depots, world.routes && world.routes.data.routes, NIGHT.prefix);
    if (world.routes) log('Director: fleet - ' + use.night + ' night contracts, ' + use.goods + ' goods routes, ' + use.onJob + ' on jobs, ' + use.reserved + ' reserved without a route, ' + use.workshop + ' workshop, ' + use.free + ' free');
    for (const n of surplusNotes(world.buildings && world.buildings.data.buildings, typeCaps(world.buildings && world.buildings.data))) log('Director: ' + n);
    const bank = load('bank', null);
    if (!bank || Date.now() - bank.at > 36e5) { try { save('bank', { ...(await readMoney()).loans, at: Date.now() }); } catch (e) { if (!(e instanceof Abort)) throw e; log('Director: bank not read, ' + e.message); } }
    const money = loanRoom();
    const acted = load('actions', []), judged = judgeActions(acted, economy(), Date.now(), load('ledger', [])), learned = calibration(judged);
    const skip = upgradeSkip();
    await freshLedger();
    const judge = () => chainLook(skip) || { queue: [], learn: [], states: {}, skills: {}, ask: [] };
    let ups = judge();
    // an upgrade that only lacks its buyer's hourly amount: read it at the route's sell stop (nothing is changed), then judge again
    if (ups.ask.length && await readBuyers(ups.ask)) ups = judge();
    for (const u of ups.queue) u.gain *= learned;
    const work = skillWork(ups, chainInput(skip), permits());
    if (work.read.length || work.learn.length) skillsAsked = true;   // v0.58.0: learned in the skill step
    for (const n of skillNotes(ups)) log('Director: skills - ' + n);
    if (ups.queue.length) log('Director: feasible - ' + ups.queue.map(u => u.keys.concat(u.skills.map(x => x.key + ' skills')).map(placeName).join(' with ') + ' +EUR ' + Math.round(u.gain) + '/day (' + Object.entries(u.evidence).map(([k, v]) => k + ' ' + v).join(', ') + ')').join('; '));
    for (const j of judged.filter(x => x.kind === 'upgrade' || x.kind === 'build')) log('Director: investment ' + j.what + ': ' + j.verdict + (j.daysLeft ? ', ' + j.daysLeft + ' days of figures to go' : '') + (j.nowPerDay !== undefined ? ', now EUR ' + j.nowPerDay + '/day against ' + j.beforePerDay + ' before (expected +' + j.predictedPerDay + ')' : ''));
    const profit = profitOf(stats, Date.now()), idleNow = idleCount(load('idle', []), Date.now(), Math.max(0, ...load('capital', []).map(x => x[0]), ...load('rigsBought', [])));
    const plan = capitalPlan({ debt: (load('bank', null) || {}).open || 0, loan: money.available, rate: money.rate, queue: ups.queue, states: ups.states, perSlot: { passenger: buses && day.Fare ? Math.round(day.Fare / buses * 0.75) : 0 }, dayLimit: profit, cash: head.cash, depots: snap.data.depots, waiting: stops && stops.data.waiting, buildings: world.buildings && world.buildings.data.buildings, idle: idleNow, spent: today().reduce((n, x) => n + x[1], 0) });
    if (plan.skipped.length) log('Director: not bought - ' + plan.skipped.slice(0, 6).map(x => x.what + ': ' + x.why).join('; ') + ' (cash EUR ' + Math.round(head.cash) + ', loan room EUR ' + Math.round(money.available) + ')');
    const waiting = openOps('buy')[0], failed = [];
    if (waiting && plan.actions.length) log('Director: nothing is bought, a purchase is unfinished: ' + waiting.target + ' (' + waiting.stage + ')');
    const allowed = may('invest');
    if (!allowed && plan.actions.length) log('Director: investments are not allowed, would do - ' + plan.actions.map(a => (a.model ? a.model + ' for ' + a.depot : a.depot + ' to level ' + a.level) + ' EUR ' + a.cost).join('; '));
    for (const a of waiting || !allowed ? [] : plan.actions) {
      if (!may('invest') || !runDirector) { failed.push({ what: a.depot, cost: a.cost }); continue; }   // switched off during the pass: the rest stays undone
      try {
        const tractor = a.kind === 'vehicle' ? { model: a.model, price: a.cost } : null;
        const spec = { target: a.depot, depot: +a.depot.match(/\d+/)[0], cost: a.cost, borrow: a.borrow || 0, openBefore: (load('bank', null) || {}).open, tractor, trailer: null, upgrade: a.kind === 'vehicle' ? null : { depot: a.depot, level: a.level }, before: fleetNow().map(v => v.num) };
        let upgraded = '';
        const counted = hook => async stage => { if (stage === 'buy-click') save('capital', today().concat([[Date.now(), a.cost]])); await hook(stage); };
        await asAbort(() => guardedBuy(opsLog, spec, {
          borrow: (n, hook) => borrow(n, hook),
          buy: hook => buyRig({ tractor: a.model, tractorPrice: a.cost, parks: /^Bus/.test(a.depot) ? null : RIGS.box.parks }, +a.depot.match(/\d+/)[0], a.depot, counted(hook)),
          upgrade: async hook => { upgraded = await upgradeDepot(a, counted(hook)); },
        }));
        if (a.kind === 'vehicle') { log('Director: bought ' + a.model + ' for ' + a.depot + ' (EUR ' + a.cost + ')'); }
        else log('Director: ' + upgraded);
        recordAct(a.kind, (a.model ? a.model + ' for ' : 'level ' + a.level + ' of ') + a.depot, a.cost, a.depot, a.perDay);
      } catch (e) { if (!(e instanceof Abort)) throw e; failed.push({ what: a.depot, cost: a.cost }); log('Director: ' + a.depot + ': ' + e.message); }
      finally { await toMap(); }
    }
  }
  // v0.40.1: move a building (user, Dec 19). Only these two buttons; forbidden() keeps blocking them everywhere else.
  async function moveClick(find) {
    const el = find(); if (!el || el.disabled || !/^(Relocate|Move here)$/.test(txt(el))) return false;
    audit('MOVE', el); el.click();
    return true;
  }
  function gameMap() {
    const el = document.querySelector('.maplibregl-map');
    let f = el && el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
    for (let depth = 0; f && depth < 60; depth++, f = f.return)
      for (let h = f.memoizedState, i = 0; h && i < 80; h = h.next, i++) {
        const v = h.memoizedState, map = v && (v.getStyle ? v : v.current);
        if (map && typeof map.getStyle === 'function') return map;
      }
    return null;
  }
  // spots to try, best first: free ground near the target, or for raw producers the matching land nearest to it
  function moveSpots(map, b, target) {
    if (!b.land) return [[0, 0], [0.008, 0], [-0.008, 0], [0, 0.006], [0, -0.006]].map(([x, y]) => [target[0] + x, target[1] + y]);
    const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
    return map.querySourceFeatures('landuse').filter(f => f.geometry.type === 'Polygon').map(f => {
      const r = f.geometry.coordinates[0], p = [0, 1].map(i => r.reduce((n, q) => n + q[i], 0) / r.length);
      return inside(p, r) ? p : null;
    }).filter(Boolean).sort((a, c) => kmBetween(a, target) - kmBetween(c, target)).slice(0, 3);
  }
  async function moveBuilding(b, p, confirm) {
    const name = b.key[0].toUpperCase() + b.key.slice(1).replace('_', ' ');
    await openPlace(name);
    const open = () => panelButton(/^Relocate$/);
    if (!open()) return name + ' cannot be moved any more';
    need(await moveClick(open), 'cannot open the move screen');
    try {
      const map = need(gameMap(), 'no map'), Point = map.getCenter().constructor;
      map.jumpTo({ center: p.best, zoom: 12.5 }); await nap(2500);
      for (const spot of moveSpots(map, b, p.best)) {
        if (!p.worth(spot)) continue;
        map.jumpTo({ center: spot, zoom: 14 }); await nap(1500);
        const at = new Point(spot[0], spot[1]);
        map.fire('click', { lngLat: at, point: map.project(at), originalEvent: new MouseEvent('click') });
        const go = () => panelButton(/^Move here$/);
        if (!await waitFor(go, 6000)) continue;
        const m = panel().innerText.match(/Moving here (costs|pays back) €([\d,.]+)/), cost = m && m[1] === 'costs' ? parseFloat(m[2].replace(/,/g, '')) : 0;
        if (!m || cost > PLACE.maxCostEur) continue;
        p.spot = spot; p.fee = m[1] === 'costs' ? cost : -parseFloat(m[2].replace(/,/g, ''));
        if (!confirm) return 'ok';
        if (p.hook) await p.hook('move-click');
        if (!await moveClick(go)) throw Object.assign(new Abort('cannot confirm the move'), { noClick: true });
        if (!await waitFor(() => !go(), 10000)) return name + ': the game refused the move (a truck may still be on its lap)';
        return name + ' moved: ' + p.km + ' km -> ' + Math.round(p.mean(spot)) + ' km from what it trades with (' + m[1] + ' EUR ' + m[2] + ')';
      }
      return name + ': no suitable free spot found';
    } finally {
      const cancel = panelButton(/^Cancel$/); if (cancel) await click(() => panelButton(/^Cancel$/), false);
    }
  }
  // one building a pass: look for a spot (free), only then delete its short route, then move
  async function movePass() {
    const B = world.buildings, R = world.routes;
    if (!PLACE.auto) return;   // v0.55.0: automatic relocation is off
    if (!B || !R || openOps('move').length) return;
    const gaveUp = load('moveGaveUp', []), m = load('moving', null), pending = m && !m.done ? m : null;
    for (const b of B.data.buildings) {
      if (pending ? b.key !== pending.key : b.construction || gaveUp.includes(b.key)) continue;
      // while a move is under way its partners are remembered: the deleted route no longer tells them
      const routes = pending ? [{ stops: [{ label: b.key }].concat(pending.pts.map(pos => ({ pos }))) }] : R.data.routes;
      const p = placement(b, routes, B.data.buildings, Date.now());
      const wired = p && p.movable && p.move && (pending ? pending.routes : (simpleWiring(b.key, R.data.routes) || []).map(r => ({ number: r.number })));
      if (!wired || (!pending && !simpleWiring(b.key, R.data.routes))) continue;
      const since = pending ? pending.since : Date.now();
      const finish = gave => { if (gave) save('moveGaveUp', gaveUp.concat(b.key)); save('moving', { done: true, at: Date.now() }); goodsAt = 0; };
      try {
        let done = await moveBuilding(b, p, false);
        if (done === 'ok') {
          const spec = { building: b.key, from: b.pos, to: p.spot, fee: p.fee, routes: wired };
          save('moving', { key: b.key, since, pts: p.pts, routes: wired, at: Date.now() });
          await asAbort(() => guardedMove(opsLog, spec, {
            deleteRoute: async (r, hook) => { await toRoutes(); need(rowByNumber(r.number), 'route ' + r.number + ' is not listed'); await deleteRoute(r, false, 'moving ' + b.key, hook); },
            move: async hook => { p.hook = hook; done = await moveBuilding(b, p, true); if (!/ moved: /.test(done)) throw new Abort(done); },
          }));
        }
        log('Director: ' + done);
        if (/refused/.test(done) && Date.now() - since < PLACE.waitMin * 60000) return;   // the lap is still running: next pass
        if (/ moved: /.test(done)) recordAct('move', done, p.fee || 0, done.split(' moved: ')[0]);
        finish(true);   // moved or impossible: never again, whatever an old snapshot still says
      } catch (e) { if (!(e instanceof Abort)) throw e; log('Director: ' + b.key + ' not moved: ' + e.message); if (Date.now() - since > PLACE.waitMin * 60000) finish(true); }
      finally { await toMap(); }
      return;
    }
    if (pending && Date.now() - pending.since > PLACE.waitMin * 60000) { save('moving', { done: true, at: Date.now() }); goodsAt = 0; }
  }
  const fire = el => { for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window })); };
  async function buyRig(key, depotN, place, hook) {
    const rig = typeof key === 'object' ? key : RIGS[key], page = () => (document.querySelector('main') || document.body).innerText;
    if (place) await openPlace(place); else await openDepot(depotN);
    if (rig.parks) { const at = need(await waitFor(() => panel() && PARSE.depotInfo(panel().innerText)), 'what the depot parks is not readable'); need(at.parks.includes(rig.parks), 'depot ' + depotN + ' does not park a ' + rig.parks + ' (it parks ' + at.parks.join(', ') + ')'); }
    const shop = () => [...document.querySelectorAll('a')].find(a => txt(a) === 'Buy vehicle');
    need(await buyClick(shop, 1), 'cannot open the shop of depot ' + depotN);
    need(await waitFor(() => PARSE.shop(page()), 15000), 'shop not readable');
    const fresh = learnShop(PARSE.shop(page()));
    if (fresh.length) log('Routes: new in the shop: ' + fresh.join(', '));
    for (const [wanted, price, kind] of [...(rig.tractor ? [[rig.tractor, rig.tractorPrice, 'slots']] : []), ...(rig.trailer ? [[rig.trailer, rig.trailerPrice, 'spaces']] : [])]) {
      const before = PARSE.shop(page()), listed = before.models.find(m => wanted instanceof RegExp ? /trailer|loader/i.test(m.name) && wanted.test(m.name) : m.name === wanted), model = listed ? listed.name : String(wanted);
      need(listed && listed.price <= price * 1.1, model + ': not in the shop or dearer than planned');
      need(before[kind] && before[kind].places - before[kind].used >= 1, 'depot ' + depotN + ' has no free ' + kind);
      const leaf = () => [...document.querySelectorAll('main *, [role=dialog] *')].find(e => !e.children.length && txt(e) === model);
      need(leaf(), model + ' not clickable'); fire(leaf()); await nap(700);
      if (hook) await hook(kind === 'slots' ? 'buy-click' : 'trailer-click');
      if (!await buyClick(() => [...document.querySelectorAll('button')].find(b => /^Buy for /.test(txt(b))), listed.price)) throw Object.assign(new Abort('cannot buy ' + model), { noClick: true });
      need(await waitFor(() => { const s = PARSE.shop(page()); return s && s[kind] && s[kind].used === before[kind].used + 1; }, 20000), model + ': purchase not confirmed');
      if (hook && kind === 'slots' && rig.trailer) await hook('tractor');
    }
    await toMap();
  }
  // every tractor without a trailer at this depot gets a free trailer of its size
  async function coupleTrailers(depotN) {
    let done = 0;
    for (let k = 0; k < 4; k++) {
      await openDepot(depotN);
      const rows = () => [...panel().querySelectorAll('li')].filter(li => /No trailer/.test(li.innerText));
      await waitFor(() => !rows().length, 2500);   // the game couples the trailer itself on purchase (seen Dec 18: Schwerzug #110, #111): give it a moment before doing it by hand
      const row = rows()[0];
      if (!row) return done;
      const rig = Object.values(RIGS).find(r => r.trailer && row.innerText.includes(r.tractor));
      if (!rig) return done;
      const n0 = rows().length, mine = () => rows().find(li => li.innerText.includes(rig.tractor));
      need(await click(() => buttonIn(mine(), /^Couple trailer$/)), 'cannot open the coupling list');
      const opts = () => mine() ? [...mine().querySelectorAll('button')].filter(b => /^Trailer #\d+ · \d+ t$/.test(txt(b))) : [];
      need(await waitFor(() => opts().length, 8000), 'no trailer offered');
      const i = trailerOption(opts().map(txt), rig.size);
      need(i >= 0, 'no free ' + rig.trailer + ' to couple');
      need(await click(() => opts()[i]), 'cannot pick the trailer');
      if (!await waitFor(() => rows().length < n0, 10000)) { await openDepot(depotN); need(rows().length < n0, 'trailer was not coupled'); }
      done++;
    }
    return done;
  }
  let soonAgain = false, queue = load('focus', null) || [];   // buildings waiting for a focused pass: { name, tries }
  const setQueue = q => { queue = q; save('focus', queue); };
  const focusOn = names => setQueue(queueAdd(queue, names));
  // what the bank last said (read with the figures every few hours; borrow() reads it fresh before it clicks)
  const loanRoom = () => { const l = load('bank', null); return { available: l ? l.available : 0, rate: l ? l.rate : FINANCE.rate }; };
  // v0.52.0 (user, Dec 20): take exactly what a decided purchase is short, never money to leave lying
  async function borrow(short, hook) {
    if (!may('invest')) throw Object.assign(new Abort('investments are not allowed'), { noClick: true });
    const amount = Math.max(FINANCE.minLoan, Math.ceil(short));
    const link = href => () => [...document.querySelectorAll('a')].find(a => a.getAttribute('href') === href);
    const main = () => document.querySelector('main') || document.body;
    try {
      need(await click(link('/play/pnl')), 'no Finances link');
      need(await waitFor(link('/play/bank')), 'no Bank link');
      need(await click(link('/play/bank')), 'no Bank link');
      const before = need(await waitFor(() => PARSE.bank(main().innerText)), 'bank not readable');
      if (amount > before.available) save('bank', { ...before, at: Date.now() });   // the room was less than remembered: the next plan knows it
      need(amount <= before.available, 'loan limit: only EUR ' + Math.floor(before.available) + ' can be borrowed');
      setValue(need(main().querySelector('input[inputmode=numeric]'), 'no amount field'), String(amount));
      const button = () => [...main().querySelectorAll('button')].find(b => allowedBorrow(txt(b)) && !b.disabled && /€/.test(txt(b)) && Math.abs(num(txt(b).replace(/^Borrow €/, '')) - amount) < 1);
      need(await waitFor(button), 'the Borrow button stays grey');
      const held = load('borrowedAt', null);
      save('borrowedAt', Date.now());   // before the click: it must survive an interruption
      if (hook) await hook('borrow-click');
      if (!await click(button)) { save('borrowedAt', held); throw Object.assign(new Abort('Borrow not pressed'), { noClick: true }); }
      const after = need(await waitFor(() => { const l = PARSE.bank(main().innerText); return l && l.open >= before.open + amount - 1 ? l : null; }), 'the loan was not confirmed');
      save('bank', { ...after, at: Date.now() }); save('borrowedAt', Date.now());
      log('Director: borrowed EUR ' + amount + ' (EUR ' + Math.floor(after.available) + ' more possible)');
      return amount;
    } finally { await toMap(); }
  }
  async function buyRigs(wants, notes) {
    if (!wants.length) { save('rigWaits', []); return 0; }
    const unpaid = [];   // wanted trucks that only lack money or permission
    save('rigWaits', unpaid);
    if (!may('invest')) { for (const w of wants) { unpaid.push({ what: 'truck for ' + w.name, cost: RIGS[w.rig].cost, at: Date.now() }); notes.push(w.name + ': no truck bought, investments are not allowed'); } save('rigWaits', unpaid); return 0; }
    const head = need(PARSE.header((document.querySelector('header') || {}).innerText), 'balance not readable');
    let cash = head.cash, bought = 0, depots = null;
    const waiting = openOps('buy')[0];
    if (waiting) { notes.push('no vehicle bought: a purchase is unfinished (' + waiting.target + ', ' + waiting.stage + ')'); return 0; }
    const day = load('rigsBought', []).filter(t => Date.now() - t < 864e5);
    for (const w of wants.sort((a, b) => b.perDay - a.perDay)) {
      const veto = rigVeto(w, { ledger: load('ledger', []), actions: load('actions', []), now: Date.now() });
      if (veto) { notes.push(w.name + ': no truck added, ' + veto); continue; }
      if (w.freeKnown !== true) { notes.push(w.name + ': no truck bought, the free trucks of the depot were not read'); continue; }
      const rig = RIGS[w.rig], why = mayBuy({ cash, cost: rig.cost, perDay: w.perDay - RIG_UPKEEP, used: w.used, boughtToday: day.length, boughtPass: bought, loan: loanRoom().available });
      if (/^cash and loan/.test(why || '')) { unpaid.push({ what: 'truck for ' + w.name, cost: rig.cost, at: Date.now() }); save('rigWaits', unpaid); }
      if (why) { notes.push(w.name + ': no ' + rig.tractor + ' bought, ' + why); continue; }
      depots = depots || await readDepotInfos();
      const d = pickDepot(depots, rig);
      if (!d) { notes.push(w.name + ': no depot has room for a ' + rig.tractor); continue; }
      const short = Math.min(rig.cost, rig.cost + ROUTING.cashReserve - cash), owed = load('bank', null) || {};
      if (short > 0 && !borrowCovered(profitOf(load('earnings', null), Date.now()), owed.open, short, owed.rate)) { notes.push(w.name + ': no truck bought, the profit of a day does not cover the interest a loan would leave'); continue; }
      const spec = { target: w.name, cost: rig.cost, borrow: short > 0 ? short : 0, openBefore: (load('bank', null) || {}).open, depot: d.n, tractor: { model: rig.tractor, price: rig.tractorPrice }, trailer: rig.trailer ? { model: rig.trailer, price: rig.trailerPrice } : null, before: fleetNow().map(v => v.num) };
      await asAbort(() => guardedBuy(opsLog, spec, {
        borrow: async (n, hook) => { cash += await borrow(n, hook); },
        buy: hook => buyRig(w.rig, d.n, undefined, async stage => { if (stage === 'buy-click') { day.push(Date.now()); save('rigsBought', day); } await hook(stage); }),
      }));
      d.free--; if (rig.trailer) d.trailers--;
      cash -= rig.cost; bought++;
      reservedSeen = null; soonAgain = true;
      notes.push('bought ' + rig.tractor + (rig.trailer ? ' + ' + rig.trailer : '') + ' for ' + w.name + ' at depot ' + d.n + ' (EUR ' + rig.cost.toLocaleString('en-US') + ', about +EUR ' + Math.round(w.perDay) + '/day)');
      recordAct('vehicle', rig.tractor + ' for ' + w.name + ' at depot ' + d.n, rig.cost, w.name, w.perDay);
      if (rig.trailer) await coupleTrailers(d.n);
    }
    return bought;
  }
  // one building that cannot be served (no buyer, price unreadable) must not stop the others: its reason becomes a note; Unsafe still stops everything
  async function soft(name, run) {
    try { return await run(); } catch (e) {
      // a page that rendered half (a missing box, a missing row) is a fault of that one building, not a reason to stop the whole pass; Unsafe still stops everything
      if (!(e instanceof Abort) && !(e instanceof TypeError)) throw e;
      await closeEditor(); await toRouteList();
      return name + ': ' + (e instanceof Abort ? e.message : 'page not as expected (' + e.message + '), left alone');
    }
  }
  async function routesPass(dry, fresh, focus) {
    const notes = [], phases = [];
    let mark = Date.now();
    jobsInPass = 0;
    const lap = name => { phases.push(name + ' ' + Math.round((Date.now() - mark) / 1000) + ' s'); mark = Date.now(); };
    try {
      let routes = (await readRoutes()).filter(r => r && !ours(r));
      const pairNames = world.buildings ? Object.fromEntries(Object.entries(feedPairs(world.buildings.data.buildings, (world.routes && world.routes.data.routes) || [])).map(([f, p]) => [f.replace(/_/g, ' '), p.replace(/_/g, ' ')])) : {};
      const keys = focus ? focusKeys(focus, pairNames, routes) : null, wanted = n => !keys || keys.has(String(n).toLowerCase().replace(/_/g, ' '));
      // v0.53.0: a raw route beside an empty factory is removed, and this pass builds the chain in its place
      if (!dry && world.buildings && world.routes) {
        const trial = load('trial', null), skip = trial && trial.route ? [trial.from, trial.to].map(n => String(n).toLowerCase().replace(/ (?=[a-z])/g, '_')) : [];
        for (const x of rawToChain(world.buildings.data.buildings, world.routes.data.routes, load('prices', {}), skip)) {
          const r = routes.find(y => y.number === x.route);
          if (!r || !(wanted(x.factory) || wanted(x.source))) continue;
          focusOn([x.source, x.factory]);   // queued first: an interrupted replacement is finished by a later pass
          await deleteRoute(r, false, 'processing pays more');
          routes = routes.filter(y => y !== r);
          notes.push('Route ' + x.route + ' removed: ' + x.factory + ' stands beside ' + x.source + ' and processing is worth EUR ' + x.value + ' a unit against EUR ' + x.raw + ' raw');
        }
        await toRouteList();
      }
      await buildingsList();
      const text = panel().innerText, made = PARSE.production(text), names = made.map(b => b.name);
      const snap = world.depots, depots = rankDepots(snap && Date.now() - snap.at < WORLD.staleSec.depots * 1000 ? snap.data : null, [...text.matchAll(/^Depot (\d+) · level/gm)].map(m => +m[1]), goodsDepots);   // v0.35.3: the snapshot orders the depots when it is fresh, else the old fixed order
      const buildings = [];
      for (const b of made) {
        if (/^Warehouse\b/.test(b.name) || !wanted(b.name)) continue;   // a warehouse has no recipe by design (seen live Dec 18: only capacity, stock, trailer spaces)
        if (claimed(b.name, load('moving', null), Date.now())) { notes.push(b.name + ': being moved, routes wait'); continue; }
        let read;
        try { read = await readBuilding(b.name, true); }
        catch (e) { if (!(e instanceof Abort)) throw e; notes.push(b.name + ': not read this pass, ' + e.message); await buildingsList(); continue; }
        const { info, buyers: near } = read;
        const shown = info.recipe && info.recipe.outputs[0];
        if (shown) {
          save('rates', { ...load('rates', {}), [b.name.toLowerCase().replace(/ (?=[a-z])/g, '_')]: { good: shown.good.toLowerCase().replace(/ /g, '_'), perHour: shown.perHour } });
          if (world.buildings) skilledBuildings(world.buildings.data, load('rates', {}));
        }
        const r = info.recipe, own = world.buildings && world.buildings.data.buildings.find(x => x.key === buildingKey(b.name)), needs = own && own.recipe ? own.recipe.inputs.length : null;   // v0.58.0: how many inputs its recipe has, from the game
        if (!r || !r.outputs.length || needs === null || r.inputs.length < needs) { notes.push(b.name + ': recipe not readable, left alone'); continue; }
        for (const x of r.outputs.concat(r.inputs)) if (!GOODS[x.good] && UNIT_RIG[x.unit]) { GOODS[x.good] = x.unit; save('goods', { ...load('goods', {}), [x.good]: x.unit }); notes.push('new good ' + x.good + ' (' + x.unit + '): carried like other ' + x.unit + ' goods'); }
        if (!r.outputs.every(o => rigOf(o.good))) { notes.push(b.name + ': we have no vehicle for ' + r.outputs.map(o => o.good).join(', ')); continue; }
        buildings.push({ name: b.name, recipe: r, stock: info.stock, near });
      }
      lap(buildings.length + ' buildings');
      // factories: is processing worth more than selling what goes in?
      let plan = [];
      let best = {};
      if (buildings.some(b => b.recipe.inputs.length)) {
        await toRouteList();
        // v0.50.0: only a few lookups a pass. A building still waiting for its turn no longer ends the pass: saved prices stand in, and the pass repeats soon
        const lists = []; let waiting = 0;
        for (const b of buildings) {
          try { lists.push(await probeBuyers(b.name)); } catch (e) { if (!(e instanceof Abort)) throw e; waiting++; }
        }
        best = priceBook(load('prices', {}), lists); save('prices', best);
        if (waiting) { notes.push(waiting + ' buyer lookups still to do, planning with the prices known'); soonAgain = true; await toRouteList(); }
        const paid = fillPrices(best, load('seenPrices', {}), Date.now());
        plan = chains(buildings, g => paid[g] || paid[Object.keys(paid).find(k => k.toLowerCase() === String(g).toLowerCase())]);
        for (const c of plan) notes.push(c.name + ': ' + c.why);
      }
      await toRouteList();
      const mine = [], foreign = new Set(), byHandFeeds = [];
      for (const r of routes.filter(r => r.stops.some(x => names.includes(x) && wanted(x)))) {
        let stops;
        try { stops = await stopsOf(r.number); }
        catch (e) { if (!(e instanceof Abort)) throw e; r.stops.forEach(x => foreign.add(x)); notes.push('Route ' + r.number + ': not read this pass, its buildings are left alone'); await toRouteList(); continue; }
        const shape = shapeOfStops(stops, names);
        if (shape && !fresh) mine.push({ r, stops, shape });
        else if (!fresh) { r.stops.forEach(x => foreign.add(x)); byHandFeeds.push(r.stops); notes.push('Route ' + r.number + ': not a simple goods route, left alone'); }
      }
      lap('lookups and ' + mine.length + ' routes');
      // factories first: nothing is fed before the factory's own goods have a way out
      const feeds = b => { const m = mine.find(x => x.stops[0].name === b.name); return m && m.stops.length > 2 ? 1 : 0; };
      const ordered = buildings.slice().sort((a, b) => b.recipe.inputs.length - a.recipe.inputs.length || feeds(b) - feeds(a));
      let near = {};   // factory -> the producer meant to feed it
      const memoStat = { reused: 0, saved: 0, why: {} };
      const fed = [], taken = [], got = {};   // got: per factory and good, what earlier routes already bring
      const wants = [], reserve = new Map(), chained = new Set(), chainOf = new Map(), hungry = {};
      for (const stops of byHandFeeds) {
        const src = buildings.find(b => b.name === stops[0]);
        if (src) allot(buildings.filter(b => b !== src && stops.includes(b.name)), src.recipe.outputs, got, src.name);
      }
      // loop routes made earlier (by hand or by this feature): what they bring is counted, and a chain's factory needs no route of its own
      for (const m of mine.filter(m => m.shape !== 'sell')) {
        const src = buildings.find(b => b.name === m.stops[0].name);
        if (src) allot(buildings.filter(b => b !== src && m.stops.slice(1).some(x => x.name === b.name)), src.recipe.outputs, got, src.name);
        if (m.shape === 'chain') chained.add(m.stops[1].name);
      }
      // sources whose goods and product both ride the heavy rig: Forestry N -> Sawmill N (same number first) is one chain route
      near = world.buildings ? Object.fromEntries(Object.entries(feedPairs(world.buildings.data.buildings, (world.routes && world.routes.data.routes) || [])).map(([f, p]) => [nameKey(f), nameKey(p)])) : {};
      for (const b of buildings.filter(x => !x.recipe.inputs.length && rigOf(x.recipe.outputs[0].good) === 'heavy' && !mine.some(m => m.stops[0].name === x.name))) {
        const f = pairFirst(b, buildings.filter(x => chainable(x) && !chained.has(x.name) && x.recipe.inputs.some(i => i.good === b.recipe.outputs[0].good)), near)[0];
        if (f) { chainOf.set(b.name, f); chained.add(f.name); }
      }
      for (const b of ordered) {
        const own = mine.find(m => m.stops[0].name === b.name), outputs = b.recipe.outputs;
        const goods = outputs.filter(o => o.unit === outputs[0].unit);
        const unfinished = openOps('route').find(o => o.problem || o.target === b.name || o.target === nameKey(b.name) || (own && o.params.route === own.r.number));
        if (unfinished) { notes.push(b.name + ': left alone, a route change is unfinished (' + unfinished.stage + ')'); continue; }
        if (!own && foreign.has(b.name)) continue;
        if (chained.has(b.name) && !own) continue;   // its source's chain route collects what it makes
        if (!own && makesNothing(liveBuilding(b.name))) {
          // v0.54.0: an empty factory gets no route of its own, but the producer next door must still learn to supply it
          const p = near[nameKey(b.name)];
          if (p && plan.some(c => c.name === b.name && c.feed)) hungry[p] = b;
          notes.push(b.name + ': makes nothing without inputs, no route yet'); continue;
        }
        if (own && own.r.paused) {
          if (!b.stock.some(x => x.have >= CARGO[goods[0].unit].size)) { notes.push('Route ' + own.r.number + ': paused, nothing to carry yet'); continue; }
          await resumeRoute(own.r, dry);
          notes.push('Route ' + own.r.number + (dry ? ': would resume' : ': resumed'));
          if (!dry) own.r.paused = false;
        }
        const before = { ...got };
        if (own && own.shape !== 'sell') {   // a feed or chain loop: only its rigs are managed
          const have = mine.filter(m => m.stops[0].name === b.name).reduce((n, m) => n + m.r.vehicles, 0);
          const target = own.stops[1] && buildings.find(x => x.name === own.stops[1].name);
          notes.push(await soft(b.name, () => topUp({ name: b.name, goods, route: own.r, have, value: target ? unitValue(target, g => best[g], goods) : 0, reserve, wants }, dry)));
          await toRouteList(); await breathe();
          continue;
        }
        // v0.53.0: an unfed factory gets no route just to clear its leftover stock - its heavy truck belongs to the chain that will feed it
        if (!own && chainable(b) && !chained.has(b.name) && near[nameKey(b.name)]) { notes.push(b.name + ': waits for ' + near[nameKey(b.name)] + ' to supply it'); continue; }
        const starved = hungry[nameKey(b.name)], chainF = chainOf.get(b.name), supplyF = chainF ? [chainF] : allot(starved ? fed.concat(starved) : fed, goods, got, b.name), supply = supplyF.map(f => f.name);
        const common = { name: b.name, names, goods, depots, taken, wants, reserve, near: b.near };
        const sh = own ? { shape: 'sell' } : chainF ? { shape: 'chain', factory: chainF } : shapeFor(goods, supplyF);
        // v0.38.2: nothing changed since the last look = no editor is opened; what that look claimed (buyer, reserved trucks) is kept
        const memo = load('routeSeen', {}), served0 = m => m && m.served;
        const sig = dry || fresh || focus || !liveBuilding(b.name) ? null : memoFor(b, own, supply, sh, goods, best, taken);
        const why = sig ? (memoWhy(memo[b.name], sig, Date.now()) || (memoUsable(memo[b.name]) ? null : 'format')) : null;   // v0.54.8: an entry restored from a backup that lacks what a reuse reads is looked at again, never reused
        if (sig && why) memoStat.why[why] = (memoStat.why[why] || 0) + 1;
        if (sig && !why) {
          const m = memo[b.name]; memoStat.reused++;
          taken.push(...m.taken); for (const [n, v] of m.reserve) reserve.set(n, v);
          if (served0(m) && sh.shape === 'sell' && plan.some(c => c.name === b.name && c.feed)) fed.push(b);
          if (!served0(m)) { for (const k in got) delete got[k]; Object.assign(got, before); }
          continue;
        }
        const taken0 = taken.length, wants0 = wants.length, reserve0 = new Set(reserve.keys());
        let note;
        if (sh.shape !== 'sell') {
          note = await soft(b.name, () => fixLoop({ ...common, shape: sh.shape, factory: sh.factory, out: sh.factory.recipe.outputs, value: unitValue(sh.factory, g => best[g], goods) }, dry));
          if (/^(would )?set /.test(note)) { if (plan.some(c => c.name === sh.factory.name && c.feed)) fed.push(sh.factory); }
        } else note = await soft(b.name, () => fixRoute({ ...common, supply, route: own ? own.r : null, stops: own && own.stops }, dry));
        notes.push(note);
        const served = !!own || /^(would )?set /.test(note);
        if (!served) { for (const k in got) delete got[k]; Object.assign(got, before); }   // nothing drives: nothing was brought
        if (served && sh.shape === 'sell' && plan.some(c => c.name === b.name && c.feed)) fed.push(b);
        // remembered only if this look changed nothing and asked for no new rig
        if (sig && (served || ((load('probes', {})[b.name] || {}).list || []).length) && wants.length === wants0 && !/^(would )?set /.test(note) && ++memoStat.saved) save('routeSeen', { ...load('routeSeen', {}), [b.name]: { ...sig, at: Date.now(), served, taken: taken.slice(taken0), reserve: [...reserve].filter(([n]) => !reserve0.has(n)) } });
        await toRouteList();
        if (!dry) await breathe();
      }
      if (!made.length) notes.push('no production building yet');
      lap('planning');
      // vehicles on managed routes are Reserved (no contracts, no recurring); then the missing rigs are bought, within the limits
      if (!dry && reserve.size) {   // the vehicle's own page says whether it is Reserved; the Fleet table is too slow and not needed
        try {
          const known = load('reservedOk', []), todo = [...reserve].filter(([n]) => !known.includes(n)).slice(0, 12);
          if (todo.length) { const did = await reserveVehicles(todo); if (did.length) notes.push('Reserved ' + did.map(n => '#' + n).join(', ')); }
        } catch (e) { if (!(e instanceof Abort)) throw e; notes.push('Reserved step: ' + e.message); await toMap(); }
      }
      if (!dry && wants.length) { await toMap(); await buyRigs(wants, notes); }
      lap('trucks');
      if (!dry && !fresh && !focus && (memoStat.reused || memoStat.saved || Object.keys(memoStat.why).length)) log(memoLine(memoStat));
      log('Routes: time - ' + phases.join(', ') + '; of it dispatch turns ' + Math.round(jobsInPass / 1000) + ' s');
      return notes;
    } finally {
      await closeEditor();
      if (tab(/^BUILDINGS/i) && tab(/^BUILDINGS/i).getAttribute('aria-selected') === 'true') await buildingsList();
      await toContracts();
    }
  }
  async function goods(dry, fresh, focus) {
    probeBudget = 3;
    let notes = null;
    const t0 = Date.now(), fullDue = goodsAt;
    try {
      need(!form() && !lineForm(), 'an editor is open - close it');
      log('Routes: checking' + (focus ? ' only ' + focus.join(', ') : ''));
      notes = await routesPass(dry, fresh, focus);
      for (const n of notes) log('Routes: ' + n);
      if (!dry) save('waits', chainWaits(notes, load('waits', []).filter(w => !notes.some(n => n.startsWith('set ') && n.includes(w.building))), Date.now()));
      log('Routes: ' + (focus ? 'focused' : 'full') + ' pass took ' + ((Date.now() - t0) / 60000).toFixed(1) + ' min');
      goodsNote = notes.find(n => /^(would )?set |^bought |resume/.test(n)) || 'Goods routes checked, ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      goodsWarn = '';
    } catch (e) {
      goodsWarn = e.message; log('Routes: ' + e.message);
      if (e instanceof Unsafe) setGoods(false);
      try { await toContracts(); } catch (e2) {}
    }
    // a focused pass never calls for a full one: lookups it left are done by the next due pass
    goodsAt = focus ? fullDue : Date.now() + (soonAgain ? ROUTING.soonMin : ROUTING.everyMin) * 60000;   // new rigs: look again soon to give them their routes
    soonAgain = false;
    render();
    return { notes, warn: goodsWarn };
  }

  // the advisor's own window: next step, free actions, every way to spend with its verdict, the facts used
  const win = document.createElement('div');
  win.id = 'pla-advice';
  win.style.cssText = 'position:fixed;left:56px;bottom:40px;z-index:99998;width:270px;max-height:max(220px,calc(100vh - 480px));overflow:auto;font:12px/1.35 ui-monospace,Consolas,monospace;background:#fff;color:#111;border:2px solid #111;box-shadow:3px 3px 0 #111;padding:6px 8px;';
  function renderAdvice() {
    const open = load('adviceOpen', true), link = (id, name) => '<a href="#" data-a="' + id + '" style="color:#111;text-decoration:underline;margin-left:8px">' + name + '</a>';
    const head = t => '<div style="font-weight:700;border-top:1px solid #ccc;margin-top:5px;padding-top:3px">' + t + '</div>';
    let h = '<div data-drag style="font-weight:700;cursor:move">Advisor' + (advice ? ' · ' + esc(advice.at) : '') + link('now', 'check now') + link('toggle', open ? 'hide' : 'show') + '</div>';
    if (open && !advice) h += '<div>No check yet. Press "check now".</div>';
    if (open && advice) {
      if (advice.did && advice.did.length) h += head('Done by this check') + advice.did.map(x => '<div>• ' + esc(x) + '</div>').join('');
      h += head('Next step') + '<div>' + esc(advice.next) + '</div>';
      if (advice.doNow.length) h += head('Free to do now') + advice.doNow.map(x => '<div>• ' + esc(x) + '</div>').join('');
      h += head('Spend money on?') + advice.options.map(o => {
        const mark = o.verdict === 'yes' ? 'YES' : o.verdict === 'no' ? 'NO' : 'WAIT';
        const nums = (o.cost ? ' · EUR ' + Math.round(o.cost).toLocaleString('en-US') : '') + (o.pct ? ' · +' + Math.round(o.perDay).toLocaleString('en-US') + '/day, back in ' + Math.max(1, Math.round(o.days)) + ' d (' + o.sure + ')' : '');
        return '<div style="margin-top:3px"><b>' + mark + ' ' + esc(o.name) + '</b>' + nums + '<br><span style="color:#444">' + esc(o.why) + '</span></div>';
      }).join('');
      h += head('Facts used') + '<div style="color:#444">' + advice.facts.map(esc).join('<br>') + '</div>';
    }
    win.style.width = open ? '270px' : '210px';
    win.innerHTML = h;
  }
  win.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault();
    if (a.dataset.a === 'now') checkNow(); else { save('adviceOpen', !load('adviceOpen', true)); renderAdvice(); }
  });

  // ---------------------------------------------------------------- running
  // two independent switches: one-off jobs (runDay) and recurring contracts with their routes (runNight)
  let runDay = load('running', false), runNight = load('runningNight', false), busy = false, status = 'Stopped', paused = '', alarmed = false, nextLook = 0, runBus = load('runningBus', false), runGoods = load('runningGoods', false);
  const logLines = [];
  const acceptsLog = () => load('accepted', []).filter(t => Date.now() - t < 864e5);
  // the activity log: one line per thing done; the same line again only gets a new time and a counter
  function log(msg, extra) {
    if (!JOURNAL.quiet.test(msg)) save('journal', addEvent(load('journal', []), Date.now(), msg, extra));
    const at = new Date().toLocaleTimeString('de-DE'), last = logLines[0];
    if (last && last.msg === msg) { last.at = at; last.n++; } else logLines.unshift({ at, msg, n: 1 });
    logLines.length = Math.min(logLines.length, 12); render();
  }
  const logText = l => l.at + ' ' + l.msg + (l.n > 1 ? ' (x' + l.n + ')' : '');
  const dest = route => String(route).split(' → ').pop();
  let pressed = false, lastPaused = '';   // a button was just pressed; the pause already logged
  let jobWarn = '', ownPicker = false, errors = 0, unreadable = 0, skippedRow = '';
  function say(msg) { status = msg; if (!/^(Running|Stop)|choosing a job/.test(msg)) log('Jobs: ' + msg); render(); }
  function setDay(v) { runDay = v; save('running', v); nextLook = 0; log('Jobs: ' + (v ? 'on' : 'off')); if (v) pressed = true; if (v) { alarmed = false; serviceAt = 0; errors = 0; unreadable = 0; } say(v ? 'Running' : busy ? 'Stopping after this job' : 'Stopped'); }
  function setNight(v) { runNight = v; save('runningNight', v); nextLook = 0; log('Recurring: ' + (v ? 'on' : 'off')); if (v) pressed = true; if (v) { nightSig = ''; nightNote = ''; nightWarn = ''; retryAt = 0; skipped.clear(); fails.clear(); reservedSeen = null; } render(); }
  function setBus(v) { runBus = v; save('runningBus', v); nextLook = 0; log('Bus: ' + (v ? 'on' : 'off')); if (v) pressed = true; if (v) { busAt = 0; busWarn = ''; const t = load('bus', null); if (t && t.trials) { for (const n in t.trials) if (t.trials[n].paused) delete t.trials[n]; save('bus', t); } } render(); }
  // v0.37.0: one switch for everything. On = the four fixers on, plus the loop that starts each one as soon as there is something to fix.
  let runDirector = load('runningDirector', false), directorNote = '', recipeAsked = false, skillsAsked = false, repairAsked = false, capitalAsked = false, capitalAt = load('dirDue', {}).capital || 0;
  // called before every reload, and when the page goes away for any other reason
  let retired = false;
  // v0.54.2: a script copy that was stopped while a pass ran still finishes that pass; the time it then sets for the next one is kept unless a newer copy has already set a later one
  //   (Dec 20 21:38: the finished pass's due time was dropped, the new copy found an old time and started a needless full pass at once)
  const keepDue = () => { const d = dueToKeep(load('dirDue', {}), { bus: busAt, goods: goodsAt, capital: capitalAt }, Date.now(), retired); if (d) save('dirDue', d); };
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', keepDue);
  // v0.56.0: startup reconciliation. Reads the page data and the screen; no click, no change to any record
  let recon = { at: 0, results: [], night: { checked: false, why: "not run yet" }, line: "" };
  function contractsOnScreen() {
    try {
      if (!onContracts() || ![...panel().querySelectorAll("h2")].some(e => /^RECURRING CONTRACTS/i.test(txt(e)))) return null;
      const els = recItems(true);
      return readList(/^RECURRING CONTRACTS/i, true).map((c, i) => ({ ...c, ends: (txt(els[i]).match(/ends in (\d+ \w+)/) || [])[1] }));
    } catch (e) { return null; }
  }
  function reconcile() {
    if (!histReady) return recon;
    takeEarly();
    let ops = [], readable = true;
    try { ops = opsLog.open(); } catch (e) { readable = false; }
    const ev = { reliable: histOk && readable, depots: world.depots, routes: world.routes, buildings: world.buildings };
    const results = ops.map(o => ({ id: o.id, kind: o.kind || "unknown", target: o.target || "?", stage: o.stage || "?", ...classify(o, ev) }));
    const now = contractsOnScreen(), contracts = now || recon.contracts || null;
    const night = { ...nightCheck(contracts, world.routes && world.routes.data.routes), stale: !now };
    health.unconfirmed = ops.filter(o => !serverOps[o.id] || serverOps[o.id].at !== o.at).length;
    const blocked = [...new Set(ops.map(o => (o.kind === "buy" ? "buying" : o.kind === "route" ? "routes of " + o.target : o.kind || "everything")))]
      .concat(faults.size ? ["everything (storage)"] : [], histOk && readable ? [] : ["buying and rewiring (no backup)"]);
    recon = { at: Date.now(), results, night, contracts, line: reconSummary(results, night, health, blocked) };
    // a finding is journalled once, and again only when it changes
    const seen = load("recon", {}), next = {};
    for (const r of results) { next[r.id] = r.outcome + ": " + r.why; if (seen[r.id] !== next[r.id]) log("Startup check: " + r.kind + " " + r.target + " - " + r.outcome + ", " + r.why); }
    const found = night.checked ? [night.without.length ? 'no PLA route for ' + night.without.join('; ') : '', night.unsure.length ? 'matched by town only: ' + night.unsure.join('; ') : ''].filter(Boolean).join(' | ') : null;
    next.night = found === null ? seen.night || '' : found;
    // the hours left are not part of the finding, or it would be journalled again every hour
    const bare = t => String(t || '').replace(/ \(ends in [^)]*\)/g, '');
    if (found !== null && bare(found) !== bare(seen.night)) log((night.without.length ? '!! ' : '') + 'Startup check' + (seen.night ? ' (replaces the earlier route-coverage warning)' : '') + ': '
      + night.matched.length + ' of ' + night.contracts + ' contract(s) matched, ' + night.unsure.length + ' by town only, ' + night.without.length + ' without a route' + (found ? '. ' + found : ''));
    if (JSON.stringify(next) !== JSON.stringify(seen)) save("recon", next);
    return recon;
  }

  // every economic action the Director takes, so that it can later be checked against what it earned
  const recordAct = (kind, what, costEur, target, predicted) => {
    const now = target && economy(), was = now && !now.stale && now.buildings.find(b => nameKey(b.name) === nameKey(target));
    save('actions', addAction(load('actions', []), { t: Date.now(), kind, what, costEur: costEur || 0, ...(target ? { target } : {}), ...(predicted ? { predicted: Math.round(predicted) } : {}), ...(was ? { before: was.netPerDay } : {}) }));
  };
  // v0.48.0: the history's second home, a file on this PC (tools/history-server.js). Read and merged first, so a cleared browser gets its memory back before anything is planned
  // v0.54.2: an empty browser (nothing of the heavy stores) with no reachable backup could repeat what the lost state prevents (night repairs, route edits, rig buys): for HISTORY.holdMs only the jobs run, then the Director goes on without it
  const HIST_HEAVY = ['ledger', 'actions', 'totals', 'earnings', 'econSeen', 'rates', 'probes', 'prices', 'laps'];
  const histWasEmpty = !HIST_HEAVY.some(k => load(k, null) !== null), bootAt = Date.now();
  let histOk = false, holdSaid = false;
  let histReady = false, histSaid = '';
  let syncing = Promise.resolve(false);
  const syncHistory = () => (syncing = syncing.then(() => syncOnce(), () => syncOnce()));
  const health = { readAt: 0, writeAt: 0, conflicts: 0, error: "", unconfirmed: 0 };
  let serverOps = {};
  async function syncOnce(again) {
    // only a change between working and failing is logged (a message per sync would itself need saving again)
    const say = (state, m) => { if (histSaid !== state) { histSaid = state; log(m); } };
    // a damaged record table is kept as one unreadable record: it blocks until you have looked
    const raw = safeRead(localStorage, LS + "ops");
    if (!raw.ok || (raw.value !== null && (typeof raw.value !== "object" || Array.isArray(raw.value)))) {
      const id = "damaged-" + Date.now();
      let text = ""; try { text = String(localStorage.getItem(LS + "ops")); } catch (e) {}
      if (!save("ops", { [id]: { id, broken: text, state: "open", at: Date.now() } })) health.error = "the record table is damaged and cannot be rewritten";
    }
    try {
      const get = await nativeFetch.call(window, HISTORY.url, { credentials: 'omit', signal: AbortSignal.timeout(4000) });
      if (!get.ok) throw new Error('answer ' + get.status);
      const saved = await get.json();
      if (!saved || typeof saved.rev !== 'number' || !saved.data || typeof saved.data !== 'object') throw new Error('backup not readable');
      health.readAt = Date.now(); serverOps = saved.data.ops || {};
      const local = Object.fromEntries(HISTORY.keys.map(k => [k, load(k, null)]));   // no await between reading and writing the browser's copy
      const merged = mergeHistory(local, saved.data, Date.now());
      let restored = 0, unsaved = false;
      for (const k of Object.keys(merged)) if (JSON.stringify(merged[k]) !== JSON.stringify(local[k])) { if (save(k, merged[k])) { if (local[k] === null) restored++; } else unsaved = true; }
      histOk = true;
      routeCountSeen = Math.max(routeCountSeen, +load('routeCount', 0) || 0);
      if (restored) log('Director: ' + restored + ' part(s) of the history restored from the backup');
      if (JSON.stringify(merged) !== JSON.stringify(saved.data)) {
      const post = await nativeFetch.call(window, HISTORY.url, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ base: saved.rev, data: merged }), signal: AbortSignal.timeout(4000) });   // refused if it changed meanwhile: the next round merges
      if (post.status === 409) health.conflicts++;
      if (post.status === 409 && !again) return syncOnce(true);   // someone else wrote in between: read, merge, send again
      if (!post.ok) throw new Error('write refused ' + post.status);
      health.writeAt = Date.now(); serverOps = merged.ops || {};
      }
      health.error = unsaved ? 'this browser could not store the merged history' : '';
      say('ok', health.writeAt ? 'Director: history is backed up' : 'Director: the backup was read and already matches, nothing was written');
      histReady = true;
      return !unsaved;
    } catch (e) { health.error = e.message; say('fail', 'Director: history backup not reachable, memory is only in this browser (start tools/history-server.js)'); }
    histReady = true;
    return false;
  }

  function setDirector(v) { runDirector = v; save('runningDirector', v); save('director', {}); log('Director: ' + (v ? 'on' : 'off')); setDay(v); setNight(v); setBus(v); setGoods(v);
    // v0.54.0: starting the Director is not a reason to repeat passes that just ran; their saved times stand
    if (v) { const due = load('dirDue', {}); busAt = restoreDue(due.bus, Date.now()); goodsAt = restoreDue(due.goods, Date.now()); } }
  // the fleet as the snapshot has it, and the allocation report built on it
  const fleetNow = () => (world.depots ? world.depots.data.depots : []).flatMap(d => d.vehicles || []);
  function allocation() {
    const report = economy();
    return report && world.routes && world.buildings ? allocate({ report, routes: world.routes.data.routes, buildings: world.buildings.data.buildings, vehicles: fleetNow(), usage: load('usage', null), now: Date.now() }) : null;
  }
  function directorTick() {
    if (!histReady) return;
    takeEarly();
    if (world.depots && world.routes && Date.now() - world.depots.at < USAGE.gapMin * 60000) { const u = load('usage', null), next = usageSample(u, fleetNow(), world.routes.data.routes, Date.now()); if (next !== u) save('usage', next); }
    const before = load('stallSince', {}), seen = observe(world, Date.now(), before, load('switched', {}));
    // after a reload the data is not there yet: without it every problem would look solved and its retry count be lost
    if (seen.missing.some(m => /^(buildings|depots|routes|skills|company) \(not seen\)/.test(m))) return;
    const r = direct(seen.todo, load('director', {}), Date.now());
    const b = world.buildings;
    if (b && Date.now() - b.at < WORLD.staleSec.buildings * 1000) {
      const still = stallSince(before, b.data.buildings, Date.now());
      for (const k of Object.keys(before)) if (!still[k]) log('Director: ' + k + ' is running again after ' + Math.round((Date.now() - before[k]) / 60000) + ' min');
      save('stallSince', still);
    }
    save('director', r.memory);
    const waits = load('waits', []);
    if (waits.length && runGoods && !queue.length && world.depots && world.routes) {
      const d = dueWaits(waits, world.depots.data.depots.flatMap(x => x.vehicles || []), world.routes.data.routes, Date.now());
      for (const w of d.dropped) log('Director: stopped waiting for a ' + w.model + ' for ' + w.building + ' (the next full pass decides)');
      if (d.run.length || d.dropped.length) save('waits', d.keep);
      if (d.run.length) { log('Director: a truck is free, routing ' + d.run.join(', ')); focusOn(d.run); }
    }
    if (r.wake.includes('bus') && runBus) busAt = 0;
    if (r.wake.includes('routes') && runGoods) { if (r.focus) focusOn(r.focus); else goodsAt = 0; }
    if (r.wake.includes('advisor') || JSON.stringify(load('keptPlan', null)) !== JSON.stringify(planPrints(SKILL_ORDER))) skillsAsked = true;   // v0.54.0: a new plan is applied at once   // v0.38.2: the skill step only, not the whole Advisor check
    if (r.wake.includes('recipe')) recipeAsked = true;
    if (r.wake.includes('supply') && runGoods) repairAsked = true;
    if (Date.now() - capitalAt >= CAPITAL.everyMin * 60000) capitalAsked = true;
    // money came in (or a sale): look at investments and loans now, not at the next round
    const cashNow = world.company && world.company.data.cash;
    if (cashNow - load('cashMark', cashNow) > CAPITAL.jumpEur && Date.now() - capitalAt >= CAPITAL.jumpMin * 60000) capitalAsked = true;
    if (capitalAsked && Number.isFinite(cashNow)) save('cashMark', cashNow);
    for (const id of r.solved) log('Director: solved ' + id);
    for (const t of r.stuck) log('Director: cannot fix yet: ' + t.what + ' (' + t.action + ')');
    const open = seen.todo.filter(t => t.fix !== false), mine = open.filter(t => !(r.memory[t.id] || {}).told);
    directorNote = open.length + ' open: ' + mine.length + ' being fixed, ' + (open.length - mine.length) + ' need a new ability' + (seen.missing.length ? ' · not seen: ' + seen.missing.join(', ') : '');
  }
  function setGoods(v) { runGoods = v; save('runningGoods', v); nextLook = 0; log('Routes: ' + (v ? 'on' : 'off')); if (v) { pressed = true; goodsAt = 0; goodsWarn = ''; } render(); }
  function alarm(msg) { alarmed = true; setDay(false); log('!! ' + msg); }

  // one sample a minute at most, a day back: [time, idle box trucks, idle tippers]
  function sampleIdle(pallets, t, offers) {
    const s = load('idle', []).filter(x => Date.now() - x[0] < 864e5);
    if (s.length && Date.now() - s[s.length - 1][0] < 60000) return;
    s.push([Date.now(), pallets, t, offers.filter(o => o.unit === 'pallets').length, offers.filter(o => o.unit === 't').length]); save('idle', s);
  }
  // ---- the starting point of every button: the map with the Contracts list, nothing open, no filter
  let touched = Date.now();                       // the last time YOU clicked, typed or scrolled (the script's clicks do not count)
  const HOME = { idleMs: 60000, editorMs: 5 * 60000 };   // how long it leaves you alone before it takes the screen back
  for (const type of ['pointerdown', 'keydown', 'wheel'])
    document.addEventListener(type, e => { if (e.isTrusted && !box.contains(e.target) && !win.contains(e.target)) touched = Date.now(); }, { capture: true, passive: true });
  const awayPage = () => /\/play\/.+/.test(location.pathname) || [...document.querySelectorAll('a[href="/play"]')].some(a => /Back to the map/.test(a.textContent));
  const openWork = () => !!(form() || lineForm() || pickers().length);
  const filtered = () => !!(depotSelect() && depotSelect().value !== '');
  const atHome = () => onContracts() && !awayPage() && !openWork() && !filtered();
  async function goHome() {
    for (const p of pickers()) await click(() => buttonIn(p, /^Cancel$/), false);
    if (lineForm()) await click(() => inLine(/^Cancel$/), false);
    if (form()) await click(() => inForm(/^Cancel$/), false);
    ownForm = false; ownPicker = false;
    await nap(500);
    if (awayPage()) await toMap();
    if (!onContracts() && tab(/^CONTRACTS/i)) { await click(() => tab(/^CONTRACTS/i), false); await waitFor(onContracts, 8000); }
    if (filtered()) { await gate('the depot filter'); setValue(depotSelect(), ''); await nap(700); }
    return atHome();
  }
  // one job if possible; true when a truck was sent out
  async function step() {
    if (!histReady) await syncHistory();
    if (runDirector) directorTick();
    // nothing to do on screen (only a bus or route check that is not due yet): leave the screen alone
    if (!pressed && !runDay && !runNight && !watchAsked && !(runGoods && queue.length) && !(runDirector && (repairAsked || capitalAsked)) && !engineDue() && !(runBus && Date.now() >= busAt) && !(runGoods && Date.now() >= goodsAt)) return;
    const now = pressed; pressed = false;
    paused = '';
    if (!atHome()) {
      // after a press it goes at once; otherwise only once you have stopped using the game
      if (!now && !ownForm && !ownPicker && Date.now() - touched < (openWork() ? HOME.editorMs : HOME.idleMs))
        paused = openWork() ? 'Paused: you have an editor or picker open' : 'Paused: waiting until you stop using the game';
      else {
        log('Going to the Contracts list');
        if (!await goHome()) paused = 'Paused: cannot reach the Contracts list - open it by hand';
      }
    }
    render();
    if (paused && paused !== lastPaused) log(paused);
    lastPaused = paused;
    if (paused) return;
    if (runDirector && backupHold(histOk, histWasEmpty, bootAt, Date.now())) {
      if (!holdSaid) { holdSaid = true; log('Director: this browser has no history and the backup is not reachable: only jobs run for up to ' + HISTORY.holdMs / 60000 + ' min (start tools/history-server.js)'); }
      await jobsStep(); return;
    }
    if (engineDue() && onContracts()) { await enginePass(); if (!await goHome()) return; }
    if (runDirector && recipeAsked && onContracts()) { recipeAsked = false; await switchRecipes(); if (!await goHome()) return; }
    if (runDirector && skillsAsked && onContracts() && !skillRoom()) { skillsAsked = false; for (const d of await act()) log('Director: ' + d); if (!await goHome()) return; }
    if (runDirector && capitalAsked && onContracts()) { capitalAsked = false; capitalAt = Date.now(); keepDue(); await investCapital(); if (!await goHome()) return; }
    if (runDirector && repairAsked && onContracts()) { repairAsked = false; await repairSupplies(); if (!await goHome()) return; }
    await jobsStep();   // v0.44.0: dispatch first; planning follows
    if (!atHome() && !await goHome()) return;
    // what was queued while a pass ran stays queued; a pass that failed leaves its buildings for another try
    { const why = plannerHold({ runGoods, queued: queue.length > 0, due: Date.now() >= goodsAt, onContracts: onContracts(), budgetMs: budgetWait(reqs, hits429, Date.now(), 'plan') }); if (why && Date.now() - lastHold > 3e5) { lastHold = Date.now(); log('Routes: planner waits: ' + why + ' [' + reqs.filter(t => Date.now() - t < BUDGET.windowMs).length + ' requests in the last minute, limit ' + BUDGET.plan + ']' + (queue.length ? ', ' + queue.length + ' building(s) queued' : '')); } }
    planWaits(runGoods && (queue.length > 0 || Date.now() >= goodsAt));
    if (runGoods && onContracts() && plannerStarved(planSince, Date.now()) && !spare()) { log('Routes: planner work waited ' + Math.round((Date.now() - planSince) / 60000) + ' min: idling until the request budget has room'); await room('plan'); }
    if (runGoods && queue.length && Date.now() < goodsAt && onContracts() && spare()) { const f = queue.map(x => x.name); const r = await goods(false, false, f); planWaits(false); setQueue(queueAfter(queue, f, !r.warn)); keepDue(); }
    // v0.54.2: after the focused pass: a stalled building waits for nothing, the bus check (about a minute) is not urgent
    if (runBus && Date.now() >= busAt && onContracts() && spare() && busFirst({ runGoods, goodsDue: Date.now() >= goodsAt, starved: plannerStarved(planSince, Date.now()) })) { await bus(false); keepDue(); }
    if (runGoods && Date.now() >= goodsAt && onContracts() && spare()) { const f = queue.map(x => x.name); const r = await goods(false); planWaits(false); setQueue(queueAfter(queue, f, !r.warn)); keepDue(); }
    if (runNight) await night(false);   // v0.51.1: last, because it may reload the game, which starves whatever comes after it
    if (watchAsked && onContracts()) { watchAsked = false; await watch(); }
  }
  const spare = () => !budgetWait(reqs, hits429, Date.now(), 'plan');
  // v0.54.2: planner work (queued or due) that has waited this long stops the jobs' turns until the request budget has room (idle, no requests): live Dec 21 it waited 12 minutes because every step's jobs turn refilled the window
  let planSince = load('plannerSince', 0);
  const planWaits = on => { if (on && !planSince) { planSince = Date.now(); save('plannerSince', planSince); } else if (!on && planSince) { planSince = 0; save('plannerSince', 0); } };
  // wait until the class has room in the budget; `between` runs while waiting (the jobs, for a planner)
  async function room(cls, between) {
    for (let ms, t0 = Date.now(); (ms = budgetWait(reqs, hits429, Date.now(), cls)) > 0 && Date.now() - t0 < BUDGET.maxWaitMs;) {
      if (between) await between();
      await sleep(Math.min(ms, 2000));
    }
  }
  // v0.43.2: a long goods pass holds the script; between two buildings the jobs get their turn (at most once a minute)
  let breathedAt = 0;
  async function breathe(back = toRouteList, cls = 'plan') {
    let left = false;
    const jobsTurn = async () => {
      if (!runDay || Date.now() - breathedAt < 30000) return;
      left = true;
      // v0.54.0: the turn is short and the pause counts from its end, so the planner gets at least as long as the jobs
      planning = true;
      const turn = Date.now();
      try {
        await toContracts();
        // each pass of the loop sends at most one job (lastAccept moves only when one was accepted); it ends at the first step that sends none
        while (onContracts()) { const before = lastAccept; await jobsStep(); if (!burstMore(turn, Date.now(), lastAccept !== before) || !runDay) break; }
        if (!atHome()) await goHome();
      } finally { planning = false; breathedAt = Date.now(); jobsInPass += breathedAt - turn; }
    };
    await jobsTurn();
    await room(cls, jobsTurn);
    if (left) await back();
  }
  async function jobsStep() {
    if (!runDay || !onContracts()) return;
    await showCargo();
    if (await sendWaiting()) return;
    if (Date.now() >= serviceAt) { await service(false); if (!runDay || !onContracts()) return; }
    const offers = scan();
    // a single odd row is skipped; only when most rows are unreadable has the game changed
    const bad = stats.rows - stats.parsed;
    unreadable = bad >= 3 && bad * 2 > stats.rows ? unreadable + 1 : 0;
    if (unreadable >= 3) return alarm(bad + ' offers could not be read - the game may have changed: ' + stats.odd);
    if (unreadable) return say('Most offers could not be read, looking again');
    if (bad && stats.odd !== skippedRow) { skippedRow = stats.odd; log('Jobs: skipping an offer that cannot be read: ' + stats.odd); }
    const free = await idleTrucks(), total = free.nums.length, who = free.nums.length + ' vehicle(s) free (' + free.pallets + ' box, ' + free.t + ' bulk weight)';
    if (total > prevFree) freed++;
    prevFree = total;
    const a = acceptsLog();
    if (a.length >= S.maxPerDay || a.filter(t => Date.now() - t < 36e5).length >= S.maxPerHour) return say('Safety limit reached, waiting');
    if (!total) { if (free.known) sampleIdle(0, 0, offers); say('All trucks are busy'); return followUp(free); }
    say(who + ', choosing a job');
    const best = await pickBest(free);
    if (!best) sampleIdle(free.pallets, free.t, offers);
    if (!best && readOn) { sayIdle(free); say(who + ', ' + readOn + ' offers still to read'); return; }
    if (!best) { sayIdle(free); say(who + ', no job right now that pays and arrives on time'); return followUp(free); }
    return take(best);
  }
  let lastHold = 0;
  const followOn = () => Date.now() >= load('followOff', 0);
  async function take(best, plan, info = (book.get(best.key) || {}).info) {
    if (!storageOk()) return say('This browser cannot save: no job is accepted');
    if (!await click(() => runDay && buttonIn(findOffer(best), /^Accept$/))) {
      if (runDay) { log('Jobs: cannot accept ' + dest(best.route) + ', ' + (PARSE.blocked((findOffer(best) || {}).innerText) || 'Accept is not available')); book.set(best.key, { c: null, at: Date.now(), freed: Infinity }); passed.set(best.key, Date.now()); }
      return;
    }
    lastAccept = Date.now();
    log('Jobs: accepted ' + dest(best.route) + ', sending');
    save('offers', takeOffer(load('offers', null), best.key));
    if (plan) {
      plan.acceptedAt = lastAccept;
      // kept until the job is sent, so a retry after an error or reload uses the same trucks
      const all = load('follow', {});
      for (const k in all) if (lastAccept - all[k].acceptedAt > 6 * 36e5) delete all[k];
      all[planKey(best)] = plan;
      save('follow', all);
    }
    const job = { route: best.route, units: best.units, unit: best.unit, pay: best.pay, km: best.km, plan, info };
    const a = acceptsLog(); a.push(lastAccept); save('accepted', a); syncHistory();
    if (!await waitFor(() => jobItem(job, /Waiting for a vehicle|Under way/i))) { book.set(best.key, { c: null, at: Date.now(), freed: Infinity }); return log('!! Accept clicked but the job did not show up - check Your contracts'); }
    if (!await dispatch(job)) {
      if (plan) { save('followOff', Date.now() + FOLLOW.offMin * 60000); log('!! follow-ups off for ' + FOLLOW.offMin + ' min after a failed send'); }
      return;
    }
    forgetPlan(job);
    const left = await idleTrucks(); prevFree = left.nums.length;
    log(plan ? 'Sent: ' + best.route + ' (' + plan.trucks.map(t => '#' + t.num + (t.busy ? ' after its job' : '')).join(', ') + ', ' + Math.floor((plan.deadline - plan.finish) / 60) + ' min to spare)'
      : 'Sent: ' + best.route + ' (+EUR ' + best.profit.toFixed(0) + ')', { pay: best.pay, follow: !!plan });
    return true;
  }
  const noteLook = why => save('followLooks', load('followLooks', []).concat([[Date.now(), why]]).slice(-JOURNAL.looks));
  // nothing for the free trucks: a job they cannot carry alone, with busy trucks following up (one look a minute at most)
  const passed = new Map();
  let followAt = 0;
  async function followUp(free) {
    if (!followOn() || Date.now() < followAt) return false;
    const fits = o => {
      const kind = CARGO[o.unit];
      // not plain general cargo: box trucks share their nights with the recurring routes
      return o.unit !== 'pallets' && o.cargo !== 'General cargo' && !(o.expiresMin !== null && o.expiresMin <= 1) && Date.now() - (passed.get(o.key) || 0) > FOLLOW.againMin * 60000
        && followWorth(o, kind.size, kind.maxTrucks, free[o.unit]);
    };
    const o = followOrder(scan().filter(fits), CARGO.t.size)[0];
    if (!o) return false;
    followAt = Date.now() + FOLLOW.everySec * 1000;
    passed.set(o.key, Date.now());
    await closeOffer(o);
    log('Jobs: follow-up? ' + dest(o.route));
    const since = Date.now();
    if (!await click(() => { const li = findOffer(o); return li && li.querySelector('button'); })) return false;
    const info = await waitFor(() => answerFor(o, since), answerTimeout(load('answerMs', [])));
    const plan = info && followPlan(info, CARGO[o.unit].maxTrucks, o.km);
    if (!plan || followProfit(o.pay, o.km, plan, o.unit) < FOLLOW.minProfit * plan.trucks.length) {
      const why = !info ? 'unread' : plan ? 'pay' : 'late';
      noteLook(why);
      log('Jobs: no follow-up for ' + dest(o.route) + (why === 'unread' ? ', truck times not readable' : why === 'pay' ? ', pays too little after driving'
        : ', ' + followReady(info, o.km).length + ' truck(s) in time, ' + Math.ceil(info.amount / CARGO.t.size) + ' needed'));
      await closeOffer(o);
      return false;
    }
    if (!runDay || !await waitFor(() => isOpen(findOffer(o)), 4000)) return false;
    const sent = await take(o, { trucks: plan.trucks.map(t => ({ num: t.num, busy: t.busy, handling: t.handling })), deadline: info.deadline, drive: plan.drive, finish: plan.finish }, info);
    if (sent) noteLook('sent');
    return sent;
  }
  const inGame = () => /^\/play(\/|$)/.test(location.pathname);
  // the game may redraw the page after the script started, and the site is also matched outside the game
  function attach() { for (const e of [box, win]) { if (!e.isConnected) document.body.appendChild(e); e.style.display = inGame() ? '' : 'none'; } }
  // a closed page or a sleeping computer stops everything without a word: say so when it runs again
  function beat() {
    const now = Date.now(), last = load('alive', 0);
    if (!(runDay || runNight || runBus || runGoods)) { if (last) save('alive', 0); return; }
    const min = awayMinutes(last, now);
    if (min) log('!! not running ' + hm(last) + ' to ' + hm(now) + ' (' + Math.floor(min / 60) + ' h ' + min % 60 + ' min): page closed or computer asleep?');
    if (!last || now - last >= BEAT.everyMs) save('alive', now);
  }
  const hm = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  // one copy only, across browsers: every 45 s this copy reports itself to the helper on this PC and learns whether it may act. An older helper, or none: it acts as before
  const LEASE = { url: 'http://127.0.0.1:8765/beat', everyMs: 45000, id: (() => { try { return sessionStorage.plaCopy = sessionStorage.plaCopy || Math.random().toString(36).slice(2); } catch (e) { return Math.random().toString(36).slice(2); } })(), place: window.__plaPlace || 'app' };
  let leaseGo = LEASE.place !== 'own', leaseMiss = 0, passError = '';
  async function report() {
    if (retired) return; const on = { engine: runEngine, director: runDirector, jobs: runDay, recurring: runNight, bus: runBus, routes: runGoods };
    try {
      const r = await nativeFetch.call(window, LEASE.url, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: LEASE.id, place: LEASE.place, version: VERSION, on, resting: !leaseGo && !busy, error: passError.slice(0, 120) }), signal: AbortSignal.timeout(4000) });
      if (!r.ok) { leaseGo = true; return; } const j = await r.json(), was = leaseGo; leaseMiss = 0; leaseGo = j.go !== false;
      if (was !== leaseGo) { log(leaseGo ? 'This copy acts now' : 'Another copy acts (' + j.holder + '), this one rests'); render(); }
      if (leaseGo && j.take && !Object.values(on).some(Boolean)) { log('Switches taken over: ' + Object.keys(j.take).filter(k => j.take[k]).join(', ')); window.__plaAdvisor.switches(j.take); }
    } catch (e) { if (++leaseMiss >= 3) leaseGo = true; }
  }
  async function loop() {
    otherTab = false; report(); const beats = setInterval(() => { if (retired) clearInterval(beats); else report(); }, LEASE.everyMs);
    // a tab that had to wait takes over with the switches as they are now
    runDay = load('running', false); runNight = load('runningNight', false); runBus = load('runningBus', false); runGoods = load('runningGoods', false);
    render();
    for (;;) {
      attach();
      beat();
      gateReport();
      if ((runDay || runNight || runBus || runGoods || runEngine || watchAsked) && leaseGo && inGame() && !busy && Date.now() >= nextLook) {
        busy = true;
        let sent = false;
        let wait = 0;
        try { sent = await step(); errors = 0; passError = ''; alarmed = alarmed && !runDay; }
        catch (e) { wait = [30, 60, 300][Math.min(errors++, 2)]; alarmed = true; passError = e.message; log('!! error: ' + e.message + ' - trying again in ' + wait + ' s'); try { await closePickers(); } catch (e2) {} }
        busy = false;
        nextLook = sent || pressed ? 0 : readOn && runDay ? Date.now() + Math.min(20000, budgetWait(reqs, hits429, Date.now(), 'read')) : Date.now() + (wait || jitter(0.8, 1.2) * S.lookEverySec) * 1000;
        if (!runDay) say('Stopped'); else render();
      }
      await nap(1000);
    }
  }

  // ---------------------------------------------------------------- panel: one button, one status line, last jobs
  const box = document.createElement('div');
  box.id = 'pla-advisor';
  box.style.cssText = 'position:fixed;left:56px;top:52px;z-index:99999;width:270px;font:12px/1.35 ui-monospace,Consolas,monospace;background:#fff;color:#111;border:2px solid #111;box-shadow:3px 3px 0 #111;padding:6px 8px;';
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let shown = '', otherTab = !!navigator.locks;
  // one button for everything: Start puts on what is needed, Stop puts off whatever is on. The director and routes switches stay off, the engine does their work
  const ALL_ON = { engine: true, jobs: true, recurring: true, bus: true };
  const mainButton = on => { const names = Object.keys(on).filter(k => on[k]), missing = Object.keys(ALL_ON).filter(k => !on[k]); return { on: names.length > 0, press: names.length ? {} : ALL_ON, text: !names.length ? 'Stopped (routes, lines and night contracts keep driving)' : !missing.length && names.length === Object.keys(ALL_ON).length ? 'Running' : 'Only on: ' + names.join(', ') }; };
  let details = load('panelDetails', false);
  function render() {
    let h = '<div data-drag style="font-weight:700;cursor:move">Dispatch Advisor v' + VERSION + '</div>';
    if (!leaseGo) h += '<div style="font-weight:700">Resting: another copy acts</div>';
    if (otherTab) h += '<div style="font-weight:700">Waiting: it already runs in another tab</div>';
    const button = (id, on, name) => '<a href="#" data-b="' + id + '" style="display:block;text-align:center;border:2px solid #111;padding:4px;margin:6px 0 3px;font-weight:700;text-decoration:none;color:' + (on ? '#111;background:#fff' : '#fff;background:#111') + '">' + (on ? 'Stop ' : 'Start ') + name + '</a>';
    if (paused && (runDay || runNight || runBus || runGoods)) h += '<div style="font-weight:700">' + esc(paused) + '</div>';
    const main = mainButton(window.__plaAdvisor ? window.__plaAdvisor.switches() : {});
    h += button('all', main.on, '').replace(/(Start|Stop) </, '$1<') + '<div>' + esc(main.text) + '</div>';
    // the texts of the single functions stay readable without their buttons; warnings are always shown
    if (!details && main.on) h += '<div style="font-size:11px">' + esc([runEngine && 'Engine: ' + (engineBusy ? 'calculating' : engineNote || 'running'), runDay && 'Jobs: ' + status].filter(Boolean).join(' | ')) + '</div>';
    const full = h => details ? h : '';
    h += full(button('engine', runEngine, 'engine') + '<div>' + esc(runEngine ? engineBusy ? 'Calculating' : engineNote || 'Running' : 'Stopped') + '</div>');
    h += full(button('director', runDirector, 'director') + '<div>' + esc(runDirector ? directorNote || 'Looking' : 'Stopped') + '</div><div style="font-size:11px">' + esc(permitLine(permits())) + '</div>');
    if (recon.line) h += '<div style="font-size:11px;margin:2px 0">' + esc('Startup check (read only): ' + recon.line) + '</div>';
    for (const n of safetyNotes().slice(0, 4)) h += '<div style="color:#c00;font-weight:700">' + esc('Safety: ' + n) + '</div>';
    h += full(button('day', runDay, 'jobs') + '<div>' + esc(status) + '</div>');
    if (serviceNote) h += '<div>Service: ' + esc(serviceNote) + '</div>';
    if (jobWarn) h += '<div style="color:#c00;font-weight:700">' + esc(jobWarn) + '</div>';
    h += full(button('night', runNight, 'recurring') + '<div>' + esc(runNight ? nightNote || 'Running' : 'Stopped') + '</div>');
    if (nightWarn) h += '<div style="color:#c00;font-weight:700">' + esc(nightWarn) + '</div>';
    h += full(button('bus', runBus, 'bus') + '<div>' + esc(runBus ? busNote || 'Running' : 'Stopped (a line keeps driving)') + '</div>');
    if (busWarn) h += '<div style="color:#c00;font-weight:700">' + esc(busWarn) + '</div>';
    h += full(button('goods', runGoods, 'routes') + '<div>' + esc(runGoods ? goodsNote || 'Running' : 'Stopped (routes keep driving)') + '</div>');
    if (goodsWarn) h += '<div style="color:#c00;font-weight:700">' + esc(goodsWarn) + '</div>';
    h += '<a href="#" data-b="details" style="font-size:11px;color:#444">' + (details ? 'Hide details' : 'Details') + '</a>';
    box.style.borderColor = alarmed || jobWarn || busWarn || nightWarn || goodsWarn ? '#c00' : '#111';
    if (logLines.length) h += '<div style="border-top:1px solid #ccc;margin-top:4px;padding-top:2px;color:#444;font-size:11px">' + logLines.slice(0, 8).map(l => {
      const t = esc(logText(l)).replace(/"/g, '&quot;');
      return '<div title="' + t + '" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + t + '</div>';
    }).join('') + '</div>';
    // only redraw on change, so a click on the button is never lost
    if (h !== shown) box.innerHTML = shown = h;
  }
  box.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault();
    if (a.dataset.b === 'details') { details = !details; save('panelDetails', details); render(); }
    else if (a.dataset.b === 'all') { const api = window.__plaAdvisor; api.switches({ engine: false, ...mainButton(api.switches()).press }); }
    else if (a.dataset.b === 'engine') setEngine(!runEngine); else if (a.dataset.b === 'director') setDirector(!runDirector); else if (a.dataset.b === 'goods') setGoods(!runGoods); else if (a.dataset.b === 'bus') setBus(!runBus); else if (a.dataset.b === 'night') setNight(!runNight); else setDay(!runDay);
  });
  // both windows move by their title line; the place is remembered, a double-click on the title puts them back
  function movable(el, key) {
    const home = ['left', 'top', 'bottom', 'maxHeight'].map(k => [k, el.style[k]]);
    let pos = load(key, null), from = null;
    const place = () => {
      if (!pos) return home.forEach(([k, v]) => { el.style[k] = v; });
      const x = Math.max(0, Math.min(pos[0], innerWidth - el.offsetWidth)), y = Math.max(0, Math.min(pos[1], innerHeight - 30));
      el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.bottom = 'auto';
      if (el.style.overflow) el.style.maxHeight = Math.max(120, innerHeight - y - 10) + 'px';
    };
    const title = e => e.target.closest('[data-drag]') && !e.target.closest('a');
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !title(e)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      from = [e.clientX - r.left, e.clientY - r.top, e.clientX, e.clientY];
    });
    el.addEventListener('pointermove', e => {
      if (!from || Math.abs(e.clientX - from[2]) + Math.abs(e.clientY - from[3]) < 3) return;
      // capture only once it really moves: captured clicks land on the window, and the title would miss its double-click
      try { if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId); } catch (x) {}
      pos = [e.clientX - from[0], e.clientY - from[1]]; place();
    });
    for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => { if (from && pos) save(key, pos); from = null; });
    el.addEventListener('dblclick', e => { if (title(e)) { pos = null; save(key, null); place(); } });
    addEventListener('resize', place);
    place();
  }
  window.__plaAdvisor = {
    clicks: n => clickLog.slice(-(n || 40)).map(c => new Date(c.t).toLocaleTimeString('de-DE') + ' ' + c.kind + ' ' + c.text),
    models: () => learnedModels(),
    version: VERSION, PARSE,
    // v0.35.0: what the page itself has loaded (company, depots, routes, production buildings, skill points, stops) and how old it is; world(true) adds the data. Read only, makes no request.
    world: full => worldView(world, Date.now(), !!full),
    observe: () => { takeEarly(); return observe(world, Date.now(), load('stallSince', {}), load('switched', {})); },   // v0.36.0: what the Director would do; reads only
    startDirector: () => setDirector(true), stopDirector: () => setDirector(false),
    // v0.58.1: what may be spent, all off by default: permit('skills', ['Mill 3'] | true | false), permit('invest', true|false)
    permit: (what, v) => setPermit(what, v), permits: () => permits(),
    // exactly these switches on, the others off (deployment brings back what ran before)
    switches: o => { if (!o) return { director: runDirector, engine: runEngine, jobs: runDay, recurring: runNight, bus: runBus, routes: runGoods }; const w = o; if ('engine' in w && !!w.engine !== runEngine) setEngine(!!w.engine); if (!!w.director !== !!runDirector) setDirector(!!w.director); for (const [k, on, set] of [['jobs', runDay, setDay], ['recurring', runNight, setNight], ['bus', runBus, setBus], ['routes', runGoods, setGoods]]) if (!!w[k] !== on) set(!!w[k]); },
    history: () => syncHistory(),
    // v0.35.1: the Gate's numbers (429 answers and own page changes per hour, time held back) as one line; gateLog() writes it to the journal too
    // v0.35.2: goods-route vehicles whose rig (tractor + trailer) cannot haul the route's goods, from the snapshot (read only, makes no request); answers stay empty until the page has loaded depots and routes
    rigs: () => { const d = world.depots && world.depots.data, r = world.routes && world.routes.data; return d && r ? { problems: wrongRigs(d, r), swaps: planSwaps(d, r, wrongRigs(d, r)), lines: rigLines(wrongRigs(d, r)), ages: worldAges(world, Date.now()) } : null; },
    gate: () => gateLineNow(),
    gateLog: () => { const l = gateLineNow(); log(l); return l; },
    // the offer log of the last hours: summary and raw entries (read only)
    offers: hours => ({ stats: offerStats(load('offers', null), Date.now(), hours), log: load('offers', null) }),
    // what happened in the last hours: totals, problems and the saved log (read only)
    journal: hours => ({ summary: journal(hours), log: load('journal', []) }),
    actions: () => load('actions', []),
    startTrial: (from, to, num) => startTrial(from, to, num),
    trial: () => load('trial', null),
    economy: () => economy(),
    allocation: () => allocation(),
    // v0.54.0: look at these buildings only, not at all of them
    focus: names => { focusOn([].concat(names)); pressed = true; return queue; },
    queue: () => queue,
    invest: () => { capitalAsked = true; },   // the investment pass now
    outcomes: () => judgeActions(load('actions', []), economy(), Date.now(), load('ledger', [])),
    earnings: () => { const e = load('earnings', null); return e && { at: e.at, error: e.error || null, pnl: e.pnl, report: earningsReport(e.vehicles) }; },
    start: () => setDay(true), startRecurring: () => setNight(true), startBus: () => setBus(true), startRoutes: () => setGoods(true), stopRoutes: () => setGoods(false), stop: () => { keepDue(); retired = true; runDirector = false; save('runningDirector', false); runEngine = false; save('runningEngine', false); setDay(false); setNight(false); setBus(false); setGoods(false); },
    reconcile: () => { const r = reconcile(); render(); return { ...r, health: { ...health } }; },
    ops: () => opsLog.all(),
    // only you: close a record after looking at the game yourself
    resolveOp: async (id, why) => { await opsLog.close(id, 'resolved', 'by hand: ' + (why || '')); return opsLog.all().find(o => o.id === id); },
    engine: () => ({ pending: pending(), on: runEngine, calculating: !!engineBusy, last: load('engineAgenda', null), result: engineResult, steps: load('engineSteps', []), fails: load('engineFails', {}), holds: load('engineHolds', {}) }),
    startEngine: () => setEngine(true), stopEngine: () => setEngine(false), think: () => { engineAt = 0; engineCompute(); },
    hold: (keys, until, why) => { save('engineHolds', { ...load('engineHolds', {}), ...Object.fromEntries([].concat(keys).map(k => [k, until])) }); log('Engine: on hold until ' + new Date(until).toLocaleString('de-DE') + ': ' + [].concat(keys).join(', ') + (why ? ' (' + why + ')' : '')); },
    state: () => ({ safety: safetyNotes(), engine: runEngine, director: runDirector, permits: permits(), nightFree, jobs: runDay, recurring: runNight, bus: runBus, routes: runGoods, goodsNote, goodsWarn, busNote, busWarn, busy, status, idleTrucks: idle, waiting: waitingJobs().length, nightNote, nightWarn, advice, log: logLines.slice(0, 8).map(logText) }),
    // dry run of the night logic: reads everything, fills editors and cancels them, changes nothing
    night: async () => { if (busy) return null; busy = true; try { await night(true); return { actions: actions.slice(), warn: nightWarn }; } finally { busy = false; } },
    // dry run of the route manager: reads, fills editors and cancels them; {fresh: true} plans as if no route existed
    routes: async o => { if (busy) return null; busy = true; try { return await goods(true, !!(o && o.fresh)); } finally { busy = false; } },
    // advisor check now: learns free skill points, lists surplus stock on the market, then advises
    advise: async () => { if (busy) return null; busy = true; try { return await watch(); } finally { busy = false; } },
    // dry run of the truck service: reads the depots and each due truck's page, presses nothing
    service: async () => { if (busy) return null; busy = true; try { return await service(true); } finally { busy = false; } },
    // dry run of the bus logic: reads, fills the editor and cancels it
    bus: async () => { if (busy) return null; busy = true; try { const done = await bus(true); return { done, note: busNote, warn: busWarn }; } finally { busy = false; } },
    peek: async () => { if (busy) return null; busy = true; try { await showCargo(); const b = await pickBest(await idleTrucks()); if (b) await closeOffer(b); return b; } finally { busy = false; } },
  };
  attach();
  render();
  renderAdvice();
  movable(box, 'boxPos');
  movable(win, 'advicePos');
  // two tabs running at once would accept and send everything twice
  // the loop is busy for minutes in a long step; looking costs nothing, so the Director looks on its own timer
  setInterval(() => { if (runDirector && !otherTab) { directorTick(); render(); } if (runEngine && !otherTab) { try { engineTick(); } catch (e) { engineError++; engineAt = Date.now(); log('Engine: ' + e.message); } render(); } }, 5000);
  // first the backup, then the check; repeated as the page loads more of its data. Independent of every switch
  syncHistory().then(() => { if (!otherTab) { reconcile(); render(); } });
  setInterval(() => { if (!otherTab) syncHistory(); }, HISTORY.everyMs);
  setInterval(() => { if (!otherTab) { reconcile(); render(); } }, 10000);
  if (navigator.locks) navigator.locks.request('plaAdvisor2', loop); else loop();
  };
  if (document.readyState !== 'loading') runtime();
  else {
    const pageFetch = window.fetch;
    let started = false;
    window.fetch = function (...args) {
      const answer = pageFetch.apply(window, args);
      try {
        const kind = !started && PARSE.worldKind(String((args[0] && args[0].url) || args[0]));
        if (kind) answer.then(r => (r && r.status === 200 ? r.clone().json() : null)).then(j => { if (j) early.push([kind, j, Date.now()]); }).catch(() => {});
      } catch (e) {}
      return answer;
    };
    document.addEventListener('DOMContentLoaded', () => { started = true; runtime(); });
  }
})();
