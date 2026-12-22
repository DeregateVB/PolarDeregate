// Compares complete operating configurations of the whole company. REPORT ONLY: reads saved data, returns figures,
// touches no page, sends nothing, is not part of the userscript. How it works: docs/company-model.md
'use strict';
const X = require('./expansion-planner.js'), { PLAN } = require('../polarlogix-dispatch-advisor.user.js');
const REPORT_ONLY = true, OPT = { rounds: 60, tol: 1e-4, depth: 4, beam: 3, detour: 1.3, maxPerType: 1, minGain: 50, anew: 2000, hoursStale: 24, busyShare: 0.95 };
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
function baseline(src) {
  const w = src.world, trucks = new Map(), at = s => { const b = w.buildings.find(x => x.key === s.label); return b ? b.key : null; };
  for (const v of w.vehicles || w.depots.flatMap(d => d.vehicles.map(v => ({ ...v, depot: d.number })))) trucks.set(v.num, v);
  const notes = [];
  const buildings = w.buildings.filter(b => b.terms && b.pos).map(b => { if (!b.construction) return b; if (b.next && ok(b.next.batch)) { notes.push(label(b.key) + ' counted as finished at level ' + b.next.level); return atLevel(b, b.next); } notes.push(label(b.key) + ': works under way with unknown result, counted as it is today'); return { ...b, next: null }; }).sort(by(b => b.key));
  const routes = w.routes.filter(isLoop).map(r => ({ id: r.number, goods: r.goods.slice().sort(), vehicles: r.vehicles.slice().sort((a, b) => a - b), lapSec: r.lapSec, stops: r.stops.map(s => ({ at: at(s), pos: s.pos, label: s.label, site: s.site, siteType: s.siteType, load: s.actions.includes('collect') ? s.takes.slice().sort() : [], unload: s.actions.includes('supply') ? s.gives.slice().sort() : [], sell: s.actions.includes('sell') })) })).sort(by(r => r.id));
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
const edit = (cfg, what, o) => ({ ...cfg, ...o, spent: cfg.spent + (o.cost || 0), delayH: Math.max(cfg.delayH, o.hours || 0), extraDay: cfg.extraDay + (o.day || 0), steps: cfg.steps.concat({ what, kind: o.kind, cost: o.cost || 0, needs: o.needs || null }), cost: undefined, hours: undefined, day: undefined, kind: undefined, needs: undefined, sim: undefined });
const withRoute = (cfg, id, f) => ({ routes: cfg.routes.map(r => r.id === id ? f(r) : r) });
const onRoute = cfg => new Set(cfg.routes.flatMap(r => r.vehicles));

function changes(cfg, sim, ctx, focus) {
  const out = [], B = new Map(cfg.buildings.map(b => [b.key, b])), hit = k => !focus || focus.has(k), used = onRoute(cfg), add = (what, o) => out.push(edit(cfg, what, o));
  // recipes and levels
  for (const b of cfg.buildings) if (hit(b.key)) {
    const type = ctx.types.find(t => t.type === b.type);
    for (const r of type ? type.recipes : []) {
      if (b.recipe && r.id === b.recipe.id || cfg.steps.some(s => s.what.startsWith(label(b.key) + ': make '))) continue;
      const have = (cfg.points[b.key] === undefined ? b.skillPoints || 0 : cfg.points[b.key]), path = r.unlockedBy ? ctx.unlock(b, r.unlockedBy) : { cost: 0, steps: [] };
      if (!path || path.cost > have) continue;
      const nb = { ...(path.steps.length ? PLAN.withSkills(b, path.steps) : b) }, terms = termsOf(b, r, b.terms.batch);
      add(label(b.key) + ': make ' + r.id + ' instead of ' + b.recipe.id + (path.steps.length ? ' (learn ' + path.steps.map(s => s.id).join(', ') + ', ' + path.cost + ' free points)' : ''), { kind: path.steps.length ? 'skill+recipe' : 'recipe', buildings: cfg.buildings.map(x => x === b ? { ...nb, recipe: r, terms } : x), points: { ...cfg.points, [b.key]: have - path.cost } });
    }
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
    for (const t of ctx.pool(cfg, r.goods, used)) add('route ' + r.id + ': add ' + t.how, { kind: 'truck', cost: t.cost, day: t.day, trucks: t.trucks || cfg.trucks, ...withRoute(cfg, r.id, q => ({ ...q, vehicles: q.vehicles.concat(t.num).sort((a, b) => a - b) })) });
    if (r.vehicles.length > 1 && !cfg.steps.some(s => s.what.startsWith('route ' + r.id + ': add '))) { const n = r.vehicles[r.vehicles.length - 1]; if (n > 0) add('route ' + r.id + ': take #' + n + ' off', { kind: 'truck', ...withRoute(cfg, r.id, q => ({ ...q, vehicles: q.vehicles.filter(v => v !== n) })) }); }
  }
  // 6. a new building, where the game still allows one, next to a maker of its input
  if (!focus) for (const t of ctx.types) {
    const count = cfg.buildings.filter(b => b.type === t.type).length, all = ctx.countOf(t.type), f = ctx.build[t.type]; if (!f || !ok(t.max) || all + cfg.steps.filter(s => s.kind === 'new ' + t.type).length >= t.max || cfg.steps.some(s => s.kind === 'new ' + t.type)) continue;
    for (const r of t.recipes.filter(q => !q.unlockedBy)) {
      const near = r.inputs.length ? cfg.buildings.filter(b => made(b.key).includes(r.inputs[0].good)).slice(0, 8) : cfg.buildings.filter(b => takes(b.key).some(g => r.outputs.some(o => o.good === g)) && sim.runs[b.key].input < 0.98).slice(0, 8);
      for (const n of near) { const key = t.type + ' ' + (all + 1), b = { key, type: t.type, level: 1, pos: [n.pos[0] + 0.004, n.pos[1]], recipe: r, skillPoints: 0, upkeepEur: t.upkeepEur || 0, next: null, planned: true, stall: null, stock: [], terms: termsOf({}, r, 1) }; void count; add('build ' + label(key) + ' (' + r.id + ') beside ' + label(n.key), { kind: 'new ' + t.type, buildings: cfg.buildings.concat(b).sort(by(x => x.key)), cost: f.costEur, hours: f.hours, needs: 'the exact place and land price' }); }
    }
  }
  return out;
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
  return { steps: cfg.steps.slice(base.steps.length).map(s => s.what).filter(t => { const m = t.match(/^route (\d+):/); return !(m && undone.has(+m[1])); }), cost: Math.round(cfg.spent - base.spent), waitH: cfg.delayH, gainDay: Math.round(v.gain), interestDay: Math.round(v.interest), netDay: Math.round(v.net), worth: Math.round(v.worth), money: { sales: m('sales'), production: -m('production'), driving: -m('driving'), upkeepAndDisplaced: -m('upkeep') }, better: gained, displaced: lost, assumptions: assume, state: v.worth <= 0 ? 'worse' : assume.length ? 'unresolved' : 'better' };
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
const open1 = src => { const ctx = contextOf(src), base = baseline(src); base.sim = simulate(base, ctx); return { ctx, base }; };
function searchPart(src, k, of) { const { ctx, base } = open1(src); return startsOf(base, ctx).starts.filter((s, i) => i % of === k).map(s => complete(s.c, base, ctx).steps.map(x => x.what)); }
function walk(start, texts, base, ctx) { let c = start; for (const t of texts.slice(1)) { value(c, base, ctx); c = changes(c, c.sim, ctx, trouble(c, base)).find(n => n.steps[n.steps.length - 1].what === t); if (!c) return null; } return c; }
function planCompany(src, found = null) {
  const { ctx, base } = open1(src), { starts, alone } = startsOf(base, ctx), known = found && new Map(found.map(l => [l[0], l]));
  const packs = starts.map(s => ({ start: s, best: (known && known.has(s.id) && walk(s.c, known.get(s.id), base, ctx)) || complete(s.c, base, ctx) })), seen = new Set(), all = [];
  for (const p of packs.sort((a, b) => value(b.best, base, ctx).worth - value(a.best, base, ctx).worth || (idOf(a.best) < idOf(b.best) ? -1 : 1))) { const id = JSON.stringify([p.best.buildings.filter(b => !base.buildings.includes(b)).map(b => [b.key, b.level, b.recipe.id]), p.best.routes.filter(r => { const o = base.routes0.get(r.id); return !o || !same(o.stops, r.stops) || String(o.vehicles) !== String(r.vehicles); }).map(r => [r.id, r.stops.map(s => [stopKey(s), s.load, s.unload]), r.vehicles])]); if (seen.has(id)) continue; seen.add(id); all.push({ ...describe(p.best, base, ctx), seed: p.start.id, seedAloneDay: Math.round(value(p.start.c, base, ctx).net), cfg: p.best }); }
  // one plan out of several packages: each is judged again in the company as the ones before leave it, so nothing is given out twice
  let now = base; const plan = [], good = all.filter(p => p.worth > 0), rate = l => l.filter(c => c && c.spent <= ctx.capital).map(c => ({ c, v: value(c, now, ctx), id: idOf(c) })).filter(x => x.v.worth > ctx.rate * 1e4 && x.v.net > OPT.minGain).sort((a, b) => b.v.worth - a.v.worth || (a.id < b.id ? -1 : 1))[0];
  for (let n = 0; n < 8; n++) {
    let redo = rate(good.map(p => replay(p.cfg, base, now)));
    // what no longer fits as it was (its truck or slot is taken) is worked out anew from where the company is now
    if (!redo || redo.v.net < OPT.anew) { const left = good.filter(p => p.netDay > OPT.anew && !replay(p.cfg, base, now) && !p.cfg.buildings.some(b => !base.buildings.includes(b) && plan.length && now.buildings.find(q => q.key === b.key) !== base.buildings.find(q => q.key === b.key)) && !p.cfg.routes.some(r => base.routes0.has(r.id) && base.routes0.get(r.id) !== r && now.routes.find(q => q.id === r.id) !== base.routes0.get(r.id))).map(p => p.seed), fresh = left.length ? changes(now, now.sim, ctx, null) : [], again = rate(left.map(t => fresh.find(c => c.steps[c.steps.length - 1].what === t)).filter(Boolean).slice(0, 5).map(c => complete(c, now, ctx))); if (again && (!redo || again.v.worth > redo.v.worth)) redo = again; }
    if (!redo) break; value(redo.c, base, ctx); plan.push(describe(redo.c, now, ctx)); now = redo.c;
  }
  return { reportOnly: REPORT_ONLY, at: src.now, baseline: base, notes: base.notes, packages: all, plan, planTotal: describe(now, base, ctx), alone: alone.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).map(x => ({ what: x.id, netDay: Math.round(value(x.c, base, ctx).net) })), ctx };
}
// the difference of a package laid onto another company; null when both touch the same thing
function replay(pkg, base, now) {
  const oldB = new Map(base.buildings.map(b => [b.key, b])), nowB = new Map(now.buildings.map(b => [b.key, b])), oldR = new Map(base.routes.map(r => [r.id, r])), nowR = new Map(now.routes.map(r => [r.id, r]));
  const cb = pkg.buildings.filter(b => oldB.get(b.key) !== b), cr = pkg.routes.filter(r => oldR.get(r.id) !== r), used = new Set(now.routes.filter(r => !oldR.has(r.id) || oldR.get(r.id) !== r).flatMap(r => r.vehicles.filter(v => !((oldR.get(r.id) || {}).vehicles || []).includes(v))));
  if (cb.some(b => nowB.get(b.key) !== oldB.get(b.key)) || cr.some(r => oldR.has(r.id) && nowR.get(r.id) !== oldR.get(r.id))) return null;
  const brought = cr.flatMap(r => r.vehicles.filter(v => !((oldR.get(r.id) || {}).vehicles || []).includes(v))); if (brought.some(v => used.has(v))) return null;
  // one slot or one old truck gives way once
  const slots = c => c.steps.slice(base.steps.length).flatMap(s => s.what.match(/in (the place of #|depot )\d+/g) || []), gone = new Set(slots(now)); if (slots(pkg).some(x => gone.has(x)) || pkg.steps.slice(base.steps.length).some(s => /^new /.test(s.kind) && now.steps.some(q => q.kind === s.kind))) return null;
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
  const daily = n => { const v = V.get(n), x = v && e && e.vehicles.find(q => q.num === n), days = v && v.boughtAt ? Math.min(7, (e.at - v.boughtAt) / 864e5) : null; return x && days >= 2 ? Math.max(0, x.profit / days) : null; };
  const busy = new Set(w.routes.flatMap(r => r.vehicles)), free = vehicles.filter(v => !busy.has(v.num) && !v.reserved && v.class !== 'bus' && !/bus/.test(v.model)), worst = free.map(v => ({ v, d: daily(v.num) })).filter(x => x.d !== null).sort((a, b) => a.d - b.d || a.v.num - b.v.num);
  const kindVehicle = g => (cargo[g] === 'liquid' ? [{ name: 'Zugpferd with tank trailer', model: 'norrig_zugpferd', size: 25, price: 16000, perKm: 0.85, upkeepEur: 62, class: 'semi', trailer: { body: 'tanker', cap: 25 } }] : cargo[g] === 'refrigerated' ? [{ name: 'Cityliner Frost', model: 'stoltra_cityliner_frost', size: 12, price: 8700, perKm: 0.5, upkeepEur: 28, class: 'box_truck', trailer: null }] : models.filter(m => (m.trailer ? m.trailer.body === body[cargo[g]] : m.kind === (cargo[g] === 'bulk' ? 'tipper' : cargo[g] === 'general' ? 'box' : 'x')))), memo = new Map();
  // one unit of each choice: the matching truck that earns least on contracts, and a new one in the place of the truck that earns least of all
  const pool = (cfg, goods, used) => {
    const list = [].concat(goods), out = [], own = free.filter(v => !used.has(v.num) && !(cfg.sold || []).includes(v.num) && list.every(g => hauls(v.num, g))).map(v => ({ v, d: daily(v.num) })).filter(x => x.d !== null).sort((a, b) => a.d - b.d || a.v.num - b.v.num), sizes = new Set();
    for (const x of own) { const z = sizeOf(x.v.num); if (sizes.has(z)) continue; sizes.add(z); out.push({ num: x.v.num, how: '#' + x.v.num + ' (' + z + ', earns ' + Math.round(x.d) + '/day on contracts)', cost: 0, day: x.d }); }
    for (const n of (cfg.idle0 || []).filter(n => !used.has(n) && list.every(g => hauls(n, g)))) out.push({ num: n, how: '#' + n + ' (taken off its route)', cost: 0, day: 0 });
    const gone = cfg.steps.flatMap(s => (s.what.match(/in the place of #\d+/g) || []).map(x => +x.slice(17)));
    for (const m of kindVehicle(list[0]).filter(m => list.every(g => kindVehicle(g).some(q => q.name === m.name)))) {
      const slot = w.depots.find(d => d.mode === 'freight' && d.free > gone.filter(() => false).length && d.parks.includes(m.class) && (!m.trailer || d.trailerRoom > 0) && !cfg.steps.some(s => s.what.includes('in depot ' + d.number))), old = slot ? null : worst.find(x => !used.has(x.v.num) && !gone.includes(x.v.num) && !(own.length && x.v.num === own[0].v.num) && (!m.trailer || x.v.trailer) && w.depots.some(d => d.number === x.v.depot && d.parks.includes(m.class)));
      if (!slot && !old) continue;
      const k = m.name + (slot ? 's' + slot.number : 'o' + old.v.num); if (!memo.has(k)) { fresh.push({ num: -fresh.length - 1, model: m.model, class: m.class, tractor: !!m.trailer, trailer: m.trailer ? { ...m.trailer } : null, kind: m.kind, size: m.size, perKm: m.perKm }); memo.set(k, -fresh.length); }
      out.push({ num: memo.get(k), how: 'new ' + m.name + (slot ? ' in depot ' + slot.number : ' in the place of #' + old.v.num), cost: m.price, day: m.upkeepEur + (slot ? PLAN.CAPITAL.freight.perSlot : old.d) });
    }
    return out;
  };
  const PR = src.sitePrices || {}, name = g => g[0].toUpperCase() + g.slice(1).replace(/_/g, ' '), sellers = w.routes.flatMap(r => r.stops.filter(s => s.actions.includes('sell')).map(s => ({ s, r })));
  const price = (s, g) => { const p = s.offer && s.offer[g] ? s.offer[g] : PR[stopKey(s)] && PR[stopKey(s)][g]; return ok(p) ? p : ok((src.prices || {})[name(g)]) ? src.prices[name(g)] : null; };
  // buyers we already drive to: their place is known, what they pay for a good they did not buy so far is not
  const sellAt = (b, g) => { const c = new Map(); for (const { s, r } of sellers) if (r.goods.includes(g) || (PR[stopKey(s)] || {})[g]) c.set(stopKey(s), { pos: s.pos, label: s.label, site: s.site, siteType: s.siteType, load: [], unload: [], sell: true });  const at = w.buildings.filter(q => q.pos && km(q.pos, b.pos) < 1).map(q => label(q.key)), seen = ((src.sites || {})[g] || []).filter(x => at.includes(x.from) && !x.inUse && (src.now - x.at) < 864e5 * 2).sort((x, y) => (y.price - y.km * 0.12) - (x.price - x.km * 0.12) || (x.name < y.name ? -1 : 1)).slice(0, 2);
  // a buyer seen in the game's list but never driven to: how far it is is known, not in which direction
  for (const x of seen) { const t = { pos: [b.pos[0] + x.km / OPT.detour / (111 * Math.cos(b.pos[1] * Math.PI / 180)), b.pos[1]], label: x.name, site: x.name, siteType: 'seen', load: [], unload: [], sell: true, offer: { [g]: x.price } }; c.set(stopKey(t), t); }
  return [...c.values()].map(t => ({ t, v: (price(t, g) || 0) - km(b.pos, t.pos) * 0.12 })).sort((x, y) => y.v - x.v || (stopKey(x.t) < stopKey(y.t) ? -1 : 1)).map(x => x.t); };
  const unlock = (b, node) => { if (!b.tree || b.tree.problem) return null; const got = b.tree.nodes.find(n => n.id === node); if (!got) return null; if (got.rank > 0) return { cost: 0, steps: [] }; const p = PLAN.skillPaths(b.tree).paths.find(q => q.steps[q.steps.length - 1].id === node); return p ? { cost: sum(p.steps, s => s.cost), steps: p.steps } : null; };
  // what the buyers read so far take of a good: used for a buyer that was not read, and named as an assumption
  const usual = {}; for (const q of Object.values(src.buyers || {})) for (const [g, x] of Object.entries(q.goods)) if (x.perHour > 0) usual[g] = Math.min(usual[g] || Infinity, x.perHour);
  const ages = Object.entries(src.ages || {}).filter(([, h]) => !(ok(h) && h <= OPT.hoursStale)).map(([k, h]) => k + (ok(h) ? ' are ' + Math.round(h) + ' h old' : ': age unknown'));
  return { types: w.types, buyers: { ...(src.buyers || {}), ...Object.fromEntries(Object.entries(src.sites || {}).flatMap(([g, l]) => l.filter(x => ok(x.perHour)).map(x => [PLAN.sellKey({ site: x.name, label: x.name, siteType: 'seen', pos: null }), { at: x.at, goods: { [g]: { perHour: x.perHour } } }]))) }, usual, sizeOf: n => sizeOf(n), hauls, price, pool, sellAt, unlock, laps: src.laps !== undefined ? src.laps : X.lapModel({ routes: w.routes, buildings: w.buildings, vehicles }), perKm: n => { const v = find(n), m = v && (v.perKm ? v : model(v)); return (m ? m.perKm : 0.85) * wear; }, rate: src.money && src.money.rate > 0 ? src.money.rate : PLAN.FINANCE.rate, capital: src.capital === undefined ? Math.max(0, (src.money || {}).cash || 0) + Math.max(0, (src.money || {}).loan || 0) : src.capital, reachKm: 25, build: facts.build || {}, countOf: t => w.buildings.filter(b => b.type === t).length, stale: ages, wear };
}
module.exports = { REPORT_ONLY, OPT, baseline, simulate, changes, planCompany, searchPart, contextOf, share, termsOf, value, describe, replay, complete };
