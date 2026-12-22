// Report-only expansion planner (docs/expansion-planner.md).
//
// REPORT ONLY, by construction and not by a switch:
//  - it is a Node module; it refuses to load where a page exists, and the userscript never loads it
//  - it uses pure functions of the userscript only (nothing that clicks, sends, stores or records)
//  - it works on a frozen copy of the data and returns frozen report rows, never an action list
//
// A new building is judged by the SAME function as an upgrade: upgradeLook compares a building with "the same building afterwards".
// Here "before" is the building at a millionth of its size and "after" is level 1. Everything then goes through capitalPlan together.
'use strict';
if (typeof document !== 'undefined' || typeof window !== 'undefined') throw new Error('the expansion planner is report-only and never runs in a page');
const { PLAN, PARSE } = require('../polarlogix-dispatch-advisor.user.js');

const REPORT_ONLY = true, EPS = 1e-6;
const OPT = {
  shareKm: 10,       // a truck lends spare time only to work this close to its own route; the empty way there and back is added to every lap
  detour: 1.3,       // road km per straight km (WATCH.detour of the script)
  wear: 1.5,         // wear and maintenance on top of the running cost (WEAR of the script)
  priceDays: 3,      // older buyer prices are no evidence (UPGRADE.buyerDays of the script)
  minDaysOwned: 2,   // a truck's own daily profit is known only after this long
  sites: 3, inputs: 3, rounds: 12, maxPerType: 3,
};
const name = k => k[0].toUpperCase() + k.slice(1).replace(/_/g, ' ');
const km = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(a[1] * Math.PI / 180), a[1] - b[1]) * 111;
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0), ok = Number.isFinite, r0 = Math.round, r1 = n => Math.round(n * 10) / 10;
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
const copy = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- reading: the script's own parser, plus the three type figures it does not keep
function readWorld({ buildings, depots, routes, stops, company, trees = [] }) {
  const B = PARSE.world('buildings', buildings), D = PARSE.world('depots', depots), R = PARSE.world('routes', routes), by = {};
  for (const t of trees) { const x = PARSE.skillTree(t); if (x) by[x.building] = x; }
  const bought = {}, eur = c => ok(c) ? c / 100 : null;
  for (const d of (depots && depots.depots) || []) for (const v of d.vehicles || []) bought[v.number] = Date.parse(v.purchasedAt);
  const raw = Object.fromEntries(((buildings && buildings.types) || []).map(t => [t.type.id, t]));
  return {
    buildings: B.buildings.map((b, i) => ({ ...b, tree: by[b.id], landEur: eur(buildings.buildings[i].landPriceCents), handling: buildings.buildings[i].handling || null })),
    types: B.types.map(t => ({ ...t, land: raw[t.type].landuse || null, upkeepEur: eur(raw[t.type].upkeepCentsPerDay),
      recipes: t.recipes.map((r, i) => ({ ...r, costEur: eur(raw[t.type].recipes[i].costCents), locked: raw[t.type].recipes[i].locked === undefined ? null : !!raw[t.type].recipes[i].locked, unlockedBy: (raw[t.type].recipes[i].unlockedBy || {}).id || null })) })),
    cargo: B.cargo, routes: R.routes, depots: D.depots.map(d => ({ ...d, vehicles: d.vehicles.map(v => ({ ...v, boughtAt: bought[v.num] || null })) })),
    limits: { freight: { max: D.maxDepots, next: D.nextDepotLevel }, passenger: { max: D.maxBusDepots, next: D.nextBusDepotLevel } },
    stops: stops ? PARSE.world('stops', stops) : null, company: company ? PARSE.world('company', company) : null,
  };
}

// ---------------------------------------------------------------- what may be built
function unlocks(w) {
  const row = (what, kind, owned, max, next) => ({ what, kind, owned, max: ok(max) ? max : null, free: ok(max) ? Math.max(0, max - owned) : null, nextAtLevel: next || null });
  const depots = mode => w.depots.filter(d => d.mode === mode).length;
  return w.types.map(t => row(t.type, 'building', w.buildings.filter(b => b.type === t.type).length, t.max, t.nextLevel))
    .concat(row('depot', 'depot', depots('freight'), w.limits.freight.max, w.limits.freight.next), row('bus depot', 'depot', depots('passenger'), w.limits.passenger.max, w.limits.passenger.next))
    .concat(w.stops ? row('bus stop', 'stop', w.stops.count, w.stops.max, null) : []);
}

// ---------------------------------------------------------------- who makes and takes what. Every unit is given out once
const boost = b => b.construction && b.level !== 0 && b.terms && b.next && b.next.batch ? b.next.batch / b.terms.batch : 1;
const rate = (b, side, good) => b.terms && b.terms.sec ? sum(b.terms[side].filter(x => x.good === good), x => x.units) * 3600 / b.terms.sec * boost(b)
  : b.recipe && b.recipe.cycleSec ? sum((b.recipe[side] || []).filter(x => x.good === good), x => x.units) * 3600 / b.recipe.cycleSec : 0;
const made = (b, g) => b.terms && b.level !== 0 ? rate(b, 'outputs', g) : 0, takes = (b, g) => rate(b, 'inputs', g);
const inputsOf = b => ((b.recipe || {}).inputs || []).map(x => x.good), outputsOf = b => ((b.recipe || {}).outputs || []).map(x => x.good);
// last = served after everybody else (what is being judged must not push out what already runs)
function balance({ buildings, routes, vehicles }, good, last = null) {
  const flows = PLAN.routeFlows(routes, buildings, vehicles).filter(f => f.operational && f.goods.includes(good)), left = new Map(buildings.filter(b => made(b, good) > 0).map(b => [b.key, made(b, good)]));
  const takers = buildings.filter(b => takes(b, good) > 0).map(b => ({ key: b.key, need: takes(b, good), from: [...new Set(flows.filter(f => f.takers.includes(b.key)).flatMap(f => f.sources))].filter(k => left.has(k)) }));
  const users = {}, unmet = {};
  for (const t of takers.sort((a, b) => (a.key === last) - (b.key === last) || a.from.length - b.from.length)) {
    let need = t.need;
    for (const k of t.from) { const got = Math.min(need, left.get(k)); left.set(k, left.get(k) - got); need -= got; if (got > 0) (users[k] = users[k] || []).push({ who: t.key, perHour: r1(got) }); }
    unmet[t.key] = need;
  }
  const sold = {};
  for (const f of flows) if ((routes.find(r => r.number === f.number) || { stops: [] }).stops.some(s => s.actions.includes('sell'))) for (const k of f.sources) {
    if (!left.has(k)) continue;
    const n = Math.min(left.get(k), f.capPerRig ? f.capPerRig * f.suitable.length : Infinity); left.set(k, left.get(k) - n); if (n > 0) sold[k] = (sold[k] || 0) + n;
  }
  return { spare: Object.fromEntries(left), users, unmet, sold };
}

// pure: factories that stand for want of a good, and whether somebody in the company has it to spare
// the game's own stall counts too: a plant can stand although its supplier makes enough, because its route does not bring it
const standsFor = (b, g) => !!b.stall && b.stall.reason === 'missing_inputs' && b.stall.good === g;
function starved(w) {
  const out = [];
  for (const g of new Set(w.buildings.flatMap(inputsOf))) {
    const bal = balance(w, g);
    for (const [k, n] of Object.entries(bal.unmet)) { const b = w.buildings.find(x => x.key === k), need = takes(b, g); if (n > 0.5 * need || standsFor(b, g)) out.push({ what: name(k), lacks: g, perHour: r1(n > 0.5 * need ? n : need), cause: n > 0.5 * need ? 'no supplier has enough on its routes' : 'its supplier makes enough, but the route does not bring it', spareAt: Object.entries(bal.spare).map(([s, x]) => ({ who: s, spare: r1(x), soldRaw: r1(bal.sold[s] || 0) })).filter(x => x.spare + x.soldRaw > 0.5).sort((x, y) => y.spare + y.soldRaw - x.spare - x.soldRaw), stalled: !!b.stall, label: 'C' }); }
  }
  return out;
}

// ---------------------------------------------------------------- lap times: fitted to the real laps of simple routes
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

// ---------------------------------------------------------------- trucks: time that is really free, and what the rest would cost
// the rig of a good: the script's own table, extended by the cargo the game names for it
const kindOf = (good, cargo) => Object.keys(PLAN.RIGS).find(k => PLAN.RIGS[k].goods.some(g => g.toLowerCase().replace(/ /g, '_') === good)) || (cargo[good] && Object.keys(PLAN.RIGS).find(k => PLAN.RIGS[k].goods.some(g => cargo[g.toLowerCase().replace(/ /g, '_')] === cargo[good]))) || null;
const dailyOf = (v, earnings, now) => {
  const e = earnings && earnings.vehicles.find(x => x.num === v.num), days = v.boughtAt ? Math.min(7, (earnings.at - v.boughtAt) / 864e5) : null;
  return e && days >= OPT.minDaysOwned ? e.profit / days : null;
};
function truckPool(w, kind, { earnings, facts, busy, taken, now, near }) {
  const flows = PLAN.routeFlows(w.routes, w.buildings, w.vehicles), onRoute = new Set(w.routes.flatMap(r => r.vehicles)), units = [], unknown = [];
  // 1. spare time of a truck that already drives a simple route next door
  for (const f of flows) {
    const r = w.routes.find(x => x.number === f.number);
    if (r.assumed || !f.operational || !f.capPerRig || r.stops.length !== 2 || r.mode === 'schedule') continue;
    const away = Math.min(Infinity, ...r.stops.filter(s => s.pos).flatMap(s => near.map(p => km(p, s.pos)))); if (!(away <= OPT.shareKm)) continue;
    const load = sum(f.sources, k => sum(f.goods, g => made(w.buildings.find(b => b.key === k), g))), need = f.takers.length ? Math.min(load, sum(f.takers, k => sum(f.goods, g => takes(w.buildings.find(b => b.key === k), g)))) : load;
    for (const n of f.suitable) {
      const v = w.vehicles.find(x => x.num === n); if (!PLAN.canHaul(v, kind)) continue;
      const left = 0.95 - need / (f.capPerRig * f.suitable.length) - (busy.get(n) || 0);
      if (left > 0.05) units.push({ id: n, how: 'spare time of #' + n + ' (route ' + f.number + ')', size: PLAN.sizeOf(v), left, daily: 0, cost: 0, empty: away, v });
    }
  }
  const free = w.vehicles.filter(v => !onRoute.has(v.num) && !taken.has(v.num) && !v.reserved && v.class !== 'bus' && !v.virtual);
  // 2. a truck of the right kind that works on contracts: it costs what it earns there
  for (const v of free.filter(x => PLAN.canHaul(x, kind))) { const d = dailyOf(v, earnings, now); if (d === null) unknown.push(v.num); else units.push({ id: v.num, how: '#' + v.num + ' from contracts', size: PLAN.sizeOf(v), left: 0.95, daily: Math.max(0, d), cost: 0, v }); }
  // 3. a new one: in an empty slot, or in the slot of the truck that earns least
  const models = (facts.vehicles || []).filter(m => m.kind === kind), poor = free.map(v => ({ v, d: dailyOf(v, earnings, now) })).filter(x => x.d !== null).sort((a, b) => a.d - b.d);
  for (const m of models) {
    const slot = w.depots.find(d => d.mode === 'freight' && d.free - (taken.get('slot' + d.number) || 0) > 0 && d.parks.includes(m.class) && (!m.trailer || d.trailerRoom - (taken.get('slot' + d.number) || 0) > 0));
    const sample = n => ({ num: n, model: m.model, class: m.class, tractor: !!m.trailer, trailer: m.trailer ? { ...m.trailer } : null, virtual: true });
    if (slot) units.push({ id: 'slot' + slot.number, how: 'new ' + m.name + ' in depot ' + slot.number, size: m.size, left: 0.95, daily: Math.max(m.upkeepEur, PLAN.CAPITAL.freight.perSlot), cost: m.price, v: sample(0), estimate: 'what the slot would earn otherwise' });
    // a trailer needs the space of an old one
    const old = poor.find(x => m.trailer ? x.v.trailer : true), hosts = old && w.depots.find(d => d.vehicles.some(v => v.num === old.v.num));
    if (old && hosts && hosts.parks.includes(m.class)) units.push({ id: old.v.num, how: 'new ' + m.name + ' instead of #' + old.v.num, size: m.size, left: 0.95, daily: Math.max(0, old.d) + m.upkeepEur, cost: m.price, v: sample(0) });
  }
  return { units, unknown };
}

// ---------------------------------------------------------------- one new building, with everything it needs
function siteFor(type, w, target, facts) {
  if (!target) return null;
  const same = w.buildings.filter(b => b.type === type.type && b.pos).map(b => b.pos), gap = facts.spacingKm, fits = p => same.every(q => km(p, q) >= gap);
  let best = null;
  for (let r = 0.2; r <= 15; r += 0.2) { for (let a = 0; a < 24; a++) { const t = a * Math.PI / 12, p = [target[0] + r * Math.cos(t) / (111 * Math.cos(target[1] * Math.PI / 180)), target[1] + r * Math.sin(t) / 111]; if (fits(p)) { best = { pos: p, km: r }; break; } } if (best) break; }
  return best;
}
// evidence labels: M measured, C calculated, E estimated, U unknown
function judge(type, recipe, w, ctx) {
  const { facts, prices, buyers, sites, earnings, money, now, laps } = ctx, number = Math.max(0, ...w.buildings.filter(b => b.type === type.type).map(b => b.number)) + 1, key = type.type + ' ' + number;
  const out = { key, what: name(key), type: type.type, recipe: recipe && recipe.id, missing: [], checks: {} }, no = why => ({ ...out, state: 'rejected', why }), lack = (what, why) => { if (!out.missing.some(m => m.what === what)) out.missing.push({ what, why }); };
  if (!recipe) return { ...no('the game names no recipe for it'), state: 'unresolved', missing: [{ what: 'recipe', why: 'without a recipe nothing can be judged' }] };
  if (recipe.locked) return no('its recipe ' + name(recipe.id) + ' needs the skill ' + name(recipe.unlockedBy || 'unknown') + ', and a new building has no skill points');
  if (recipe.locked === null) lack('recipe lock', 'the game did not say whether a new building may use ' + name(recipe.id));
  if (!(recipe.cycleSec > 0) || !recipe.outputs.length) return { ...no('its recipe is incomplete'), state: 'unresolved', missing: [{ what: 'recipe', why: 'cycle time or output is not known' }] };
  if (!ok(recipe.costEur)) lack('cost of a cycle', 'needed for its running cost');
  if (!ok(type.upkeepEur)) lack('upkeep', 'needed for its running cost');
  const perH = x => x.units * 3600 / recipe.cycleSec, build = (facts.build || {})[type.type];
  if (!build || !ok(build.costEur) || !ok(build.hours)) lack('building price and time', 'the free build preview shows them');
  if (type.land) lack('a free place on ' + type.land + ' land', 'only the build preview can confirm it');
  // --- inputs: spare amounts only, a full store is not a supply
  const picks = [], against = []; let givenUp = 0;
  for (const i of recipe.inputs) {
    const need = perH(i), bal = balance(w, i.good), makers = w.buildings.filter(b => outputsOf(b).includes(i.good) && b.level !== 0), can = b => (bal.spare[b.key] || 0) + (bal.sold[b.key] || 0);
    if (!makers.length) { against.push('nobody in the company makes ' + i.good); continue; }
    const b = makers.slice().sort((x, y) => Math.min(need, bal.spare[y.key] || 0) - Math.min(need, bal.spare[x.key] || 0) || can(y) - can(x))[0], spare = bal.spare[b.key] || 0, sold = bal.sold[b.key] || 0;
    out.checks['input ' + i.good] = { need: r1(need), spare: r1(spare), soldRaw: r1(sold), from: b.key, made: r1(made(b, i.good)), users: bal.users[b.key] || [], label: 'C' };
    // an existing factory that stands for want of the same good comes first: feeding it needs no building
    const starving = Object.entries(bal.unmet).map(([k, n]) => [w.buildings.find(x => x.key === k), n]).filter(([x, n]) => n > 0.5 * takes(x, i.good) || standsFor(x, i.good));
    if (starving.length) { against.push(starving.map(([x]) => name(x.key)).join(' and ') + ' already stand' + (starving.length > 1 ? '' : 's') + ' for want of ' + i.good + ': feeding what stands idle comes first and needs no new building'); continue; }
    if ((spare + sold) / need < PLAN.GROWTH.usable) { against.push('too little spare ' + i.good + ': ' + r1(spare + sold) + ' of ' + r1(need) + ' an hour'); continue; }
    picks.push({ good: i.good, need, spare: spare + sold, free: spare, from: b });
  }
  if (against.length) return no(against.join('; '));
  const share = Math.min(1, ...picks.map(p => p.spare / p.need));
  for (const p of picks) {   // what is taken from a raw sale costs that sale
    const n = Math.max(0, p.need * share - p.free), value = prices[p.good[0].toUpperCase() + p.good.slice(1).replace(/_/g, ' ')];
    if (n > 0.01) { if (ok(value)) givenUp += n * 24 * value; else lack('the price of raw ' + p.good, 'part of it is sold today'); }
  }
  // --- outputs: another factory of ours that lacks it, or a buyer whose price was read
  const outs = recipe.outputs.map(o => {
    const bal = balance(w, o.good), taker = w.buildings.filter(b => bal.unmet[b.key] / perH(o) >= PLAN.GROWTH.usable && b.pos && b.level !== 0).sort((a, b) => bal.unmet[b.key] - bal.unmet[a.key])[0];
    if (taker) return { good: o.good, flow: perH(o) * share, to: taker.key, pos: taker.pos, lacks: r1(bal.unmet[taker.key]) };
    const seen = (sites[o.good] || []).filter(s => ok(s.price) && now - s.at < OPT.priceDays * 864e5 && !s.inUse).sort((a, b) => (b.price - b.km * 0.08) - (a.price - a.km * 0.08))[0];
    return { good: o.good, flow: perH(o) * share, buyer: seen || null };
  });
  for (const o of outs) if (!o.to) {
    if (!o.buyer) { lack('a buyer of ' + o.good, 'no price younger than ' + OPT.priceDays + ' days was read'); continue; }
    if (!ok(o.buyer.perHour)) lack('what the buyer of ' + o.good + ' takes an hour', 'shown at the sell stop in the route editor; only the price was read');
  }
  if (outs.some(o => !o.to && !o.buyer)) return { ...out, state: 'unresolved', why: 'no known buyer' };
  // --- place: beside its supplier (or its taker), as far from its own kind as the game asks
  const target = picks.length ? (picks[0].from.pos || null) : (outs.find(o => o.pos) || {}).pos || null, site = siteFor(type, w, target, facts);
  if (!site) lack('a place', target ? 'no spot far enough from others of its kind' : 'its partners have no position');
  else { lack('the exact place', 'about ' + r1(site.km) + ' km from ' + (picks.length ? name(picks[0].from.key) : 'its taker') + '; the build preview must accept it'); out.site = { pos: site.pos.map(x => +x.toFixed(4)), kmFromPartner: r1(site.km), label: 'E' }; }
  if (!laps) lack('lap times', 'too few simple routes to learn them from');
  const lands = w.buildings.map(b => b.landEur).filter(ok).sort((a, b) => a - b), land = lands.length ? lands[Math.floor(lands.length / 2)] : null;
  if (land === null) lack('land price', 'no own building to compare with');
  // --- trucks
  const legs = picks.map(p => ({ good: p.good, flow: p.need * share, from: p.from.key, to: key, km: site && p.from.pos ? km(site.pos, p.from.pos) : null, pos: p.from.pos }))
    .concat(outs.map(o => ({ good: o.good, flow: o.flow, from: key, to: o.to || null, buyer: o.buyer, km: o.to ? (site ? km(site.pos, o.pos) : null) : o.buyer.km, pos: site && site.pos })));
  const opened = new Map(), used = [], routes = [], vehicles = [], costKm = u => ((facts.vehicles || []).find(m => m.model === u.v.model) || {}).perKm;
  let n = 9000 + number * 100 + w.types.indexOf(type) * 1000;
  for (const leg of legs) {
    const kind = kindOf(leg.good, w.cargo);
    if (!kind) { lack('a truck for ' + leg.good, 'no rig is known for ' + (w.cargo[leg.good] || 'its') + ' cargo'); leg.lack = true; continue; }
    if (!laps || leg.km === null) { leg.lack = true; continue; }
    let left = leg.flow; const pool = truckPool(w, kind, { earnings, facts, busy: ctx.busy, taken: ctx.taken, now, near: [leg.pos].filter(Boolean) });
    if (pool.unknown.length) out.trucksNotJudged = [...new Set((out.trucksNotJudged || []).concat(pool.unknown))];
    // open trucks first (already paid for by another leg), then the cheapest way to move a tonne
    while (left > leg.flow * 0.03) {
      const list = [...opened.values()].filter(u => PLAN.canHaul(u.v, kind)).concat(pool.units.filter(u => !opened.has(u.id))).filter(u => u.left > 0.03).map(u => ({ u, cap: u.size * 3600 / laps.lap(leg.km, u.size, u.empty) * u.left }));
      if (!list.length) break;
      const price = x => opened.has(x.u.id) ? 0 : (x.u.daily + x.u.cost * money.rate) / Math.min(left, x.cap) + (x.u.empty || 0) * 1e-3, pick = list.sort((a, b) => price(a) - price(b) || b.cap - a.cap)[0], { u } = pick, take = Math.min(left, pick.cap);
      if (!opened.has(u.id)) opened.set(u.id, { ...u, was: u.left });
      const o = opened.get(u.id); o.left -= take / pick.cap * o.left; left -= take;
      if (!ok(costKm(o))) lack('running cost of ' + o.v.model, 'not in the vehicle facts');
      used.push({ leg: leg.good + ' ' + name(leg.from) + ' -> ' + (leg.to ? name(leg.to) : leg.buyer.label), truck: o.how, perHour: r1(take), lapMin: r0(laps.lap(leg.km, u.size, u.empty) / 60), kmDay: r0(take * 24 / u.size * 2 * (leg.km + (u.empty || 0)) * OPT.detour), eurDay: take * 24 / u.size * 2 * (leg.km + (u.empty || 0)) * OPT.detour * (costKm(o) || 0) * OPT.wear });
      const num = n++; vehicles.push({ ...o.v, num, virtual: true });
      const stop = leg.to ? { label: leg.to, actions: ['supply'] } : { label: 'buyer ' + leg.buyer.label, actions: ['sell'] };
      routes.push({ number: num, kind: 'freight', assumed: true, mode: 'loop', goods: [leg.good], lapSec: u.size * 3600 / (take * 1.02), stops: [{ label: leg.from, actions: ['collect'], pos: null }, { ...stop, pos: null }], vehicles: [num] });
    }
    if (left > leg.flow * (1 - PLAN.GROWTH.usable)) return no('no truck can carry its ' + leg.good + ': ' + r1(leg.flow - left) + ' of ' + r1(leg.flow) + ' an hour');
  }
  if (legs.some(l => l.lack)) return { ...out, state: 'unresolved', why: out.missing.map(m => m.what).join('; ') };
  // --- the shared evaluator: from nothing to level 1. An unread buyer is assumed to take everything, and that is named as missing
  const costEur = build && ok(build.costEur) && land !== null ? build.costEur + land : null, trucksEur = sum([...opened.values()], u => u.cost), unit = (list, k) => list.map(x => ({ good: x.good, units: x.units * k }));
  const next = { level: 1, batch: share, upkeepEur: type.upkeepEur || 0, costEur: (costEur || 0) + trucksEur, minutes: build ? build.hours * 60 : null };
  const b = { key, type: type.type, number, level: 1, pos: site ? site.pos : null, stock: [], stall: null, skillPoints: 0, upkeepEur: 0, planned: true, recipe, next, construction: null, terms: { batch: EPS, sec: recipe.cycleSec, inputs: unit(recipe.inputs, EPS), outputs: unit(recipe.outputs, EPS), cost: (recipe.costEur || 0) * EPS } };
  const all = { ...buyers }; for (const o of outs) if (o.buyer) all['buyer ' + o.buyer.label] = { at: now, goods: { [o.good]: { perHour: ok(o.buyer.perHour) ? o.buyer.perHour : 1e6 } } };
  const priced = { ...prices }; for (const o of outs) if (o.buyer) priced[o.good[0].toUpperCase() + o.good.slice(1).replace(/_/g, ' ')] = o.buyer.price;
  // only its chain, and only itself up for judgement: the others keep works under way but are not looked at again
  const field = { buildings: w.buildings.concat(b), routes: w.routes.concat(routes), vehicles: w.vehicles.concat(vehicles) }, chain = PLAN.chainOf(key, field).keys;
  const look = PLAN.upgradeLook({ buildings: field.buildings.filter(x => chain.has(x.key)).map(x => x === b ? b : { ...x, tree: undefined, skillPoints: 0, next: x.construction ? x.next : null }), routes: field.routes, vehicles: field.vehicles, prices: priced, buyers: all, now }).looks[key];
  const drive = sum(used, x => x.eurDay), displaced = sum([...opened.values()], u => u.daily) + givenUp, first = outs[0], evaluated = look && look.state === 'ready';
  if (!evaluated) { if (look && look.state === 'unknown') { lack(look.why, 'asked by the shared evaluator'); return { ...out, state: 'unresolved', why: look.why }; } return no(look ? look.why : 'the shared evaluator could not judge it'); }
  const units = look.more * 24, net = r0(look.gain - drive - displaced), revenue = first.buyer ? units * first.buyer.price : null;
  out.money = { revenue: revenue === null ? null : r0(revenue), evaluator: look.gain, driving: r0(drive), displaced: r0(displaced), rawSalesGivenUp: r0(givenUp), net, unitsDay: r0(units), price: first.buyer ? first.buyer.price : null, costEur, trucksEur, interestDay: costEur === null ? null : r0((costEur + trucksEur) * money.rate), label: 'E' };
  out.share = +share.toFixed(2); out.trucks = used.map(x => ({ ...x, eurDay: r0(x.eurDay) }));
  const hours = build && ok(build.hours) ? build.hours + sum(legs.slice(0, picks.length + 1), l => laps.lap(l.km, 27) / 3600) + recipe.cycleSec / 3600 : null;
  out.firstEarningsH = hours === null ? null : r1(hours);
  if (!(net > 0)) return no((out.missing.length ? 'even if everything unknown turned out well ' : '') + 'it would lose money: ' + look.gain + ' a day before trucks, ' + r0(drive) + ' driving, ' + r0(displaced) + ' that its trucks and raw goods earn today');
  const lent = [...opened.values()].filter(u => /^spare/.test(u.how));
  if (lent.length) out.needs = 'a route change: ' + lent.map(u => '#' + u.id).join(' and ') + ' would have to serve both buildings on one route (a truck can be on one route only)';
  const apply = { b, routes, vehicles, buyers: all, opened: [...opened.values()] };
  // the exact place is checked in the free preview right before building: it is reported, but is no reason to call the economics unknown
  const hard = out.missing.filter(m => m.what !== 'the exact place');
  return hard.length ? { ...out, state: 'unresolved', why: hard.map(m => m.what).join('; ') } : { ...out, state: 'ready', apply };
}

// ---------------------------------------------------------------- a new depot, up to the level that parks something useful
function judgeDepot(mode, w, { facts, money, idle, earnings, fares, now }) {
  const own = w.depots.filter(d => d.mode === mode), lim = w.limits[mode], label = mode === 'freight' ? 'Depot ' : 'Bus depot ', number = Math.max(0, ...own.map(d => d.number)) + 1, out = { key: label.toLowerCase().replace(' ', '_').trim() + ' ' + number, what: label + number, type: label.trim(), missing: [], checks: {} }, no = why => ({ ...out, state: 'rejected', why });
  const lack = (what, why) => out.missing.push({ what, why }), k = PLAN.CAPITAL[mode];
  if (!ok(lim.max)) { lack('how many are allowed', 'the game did not say'); return { ...out, state: 'unresolved', why: 'the limit is unknown' }; }
  if (own.length >= lim.max) return no('all ' + lim.max + ' allowed are built' + (lim.next ? '; the next comes at company level ' + lim.next : ''));
  const empty = sum(own, d => Math.max(0, (d.construction && d.next ? d.next.slots : d.slots) - d.used));
  if (empty > 0) return no(empty + ' slots of the existing ones are still empty');
  if (mode === 'freight' && !(Number.isInteger(idle) && idle >= 0)) { lack('how many trucks stand idle', 'without it nothing shows work for more'); return { ...out, state: 'unresolved', why: 'demand for more trucks is unknown' }; }
  if (mode === 'freight' ? idle > PLAN.CAPITAL.idleBox : !(w.stops && w.stops.waiting >= PLAN.CAPITAL.waiting)) return no(mode === 'freight' ? idle + ' trucks already stand idle: more would find no work' : 'too few passengers wait for more buses');
  // level by level, as our own depots show it; the known steps from the facts
  const steps = (facts.depotLevels || {})[mode] || [], good = steps.filter(s => (s.parks || []).includes(k.cls)), top = good[0];
  if (!steps.length) { lack('its levels', 'slots, parking classes and prices of each level'); return { ...out, state: 'unresolved', why: 'levels unknown' }; }
  if (!top) return no('no level of it parks a ' + k.model + ', the vehicle there is work for');
  const until = steps.filter(s => s.level <= top.level), lands = own.map(d => d.landEur).filter(ok), site = ok((facts.build[out.type] || {}).costEur) ? facts.build[out.type].costEur : null;
  if (site === null) lack('land price', 'the build preview shows it');
  const perDay = mode === 'freight' ? (() => { const d = w.vehicles.filter(v => v.model === 'stoltra_cityliner' && !w.routes.some(r => r.vehicles.includes(v.num))).map(v => dailyOf(v, earnings, now)).filter(x => x !== null).sort((a, b) => a - b); return d.length ? d[Math.floor(d.length / 4)] : null; })() : fares || null;
  if (!(perDay > 0)) lack('what one more vehicle earns', mode === 'freight' ? 'no measured daily profit of comparable trucks' : 'fares per bus were not measured');
  if (out.missing.length) return { ...out, state: 'unresolved', why: out.missing.map(m => m.what).join('; ') };
  const costEur = site + sum(until, s => s.costEur || 0), trucksEur = top.slots * k.price, net = r0(top.slots * perDay - top.upkeepEur), minutes = sum(until, s => s.minutes || 0);
  out.money = { evaluator: r0(top.slots * perDay), driving: 0, displaced: 0, net, costEur, trucksEur, interestDay: r0((costEur + trucksEur) * money.rate), label: 'E' }; out.firstEarningsH = r1(minutes / 60);
  return net > 0 ? { ...out, state: 'ready', apply: { b: { key: out.key, type: out.type, level: 1, planned: true, stock: [], next: { level: top.level, costEur: costEur + trucksEur, minutes } }, routes: [], vehicles: [], opened: [] } } : no('its upkeep is more than its vehicles would earn');
}

// ---------------------------------------------------------------- everything in one ranking
function planExpansion(input) {
  const src = freeze(copy(input)), { facts, money, prices = {}, earnings = null, now } = src, W = src.world;
  PLAN.learnCargo(W.cargo);
  const vehicles0 = W.depots.flatMap(d => d.vehicles.map(v => ({ ...v, class: d.mode === 'freight' ? v.class : 'bus' }))), rateDay = money.rate > 0 ? money.rate : PLAN.FINANCE.rate;
  const base = { facts, prices, sites: src.sites || {}, earnings, now, money: { ...money, rate: rateDay }, idle: src.idle, fares: src.faresPerBus };
  let w = { ...W, vehicles: vehicles0 }, buyers = { ...(src.buyers || {}) }, busy = new Map(), taken = new Map();
  const laps = lapModel(w), wait = d => Math.pow(1 + rateDay, -d);   // money that waits for d days costs the loan rate: the one price of time that is known
  const rankOf = i => i.gain / i.cost * wait((i.minutes || 0) / 1440);
  const chosen = [], veto = {}, results = new Map(), limits = unlocks(W); let skills = [], states = {}, ask = [], early = null, held = new Set();
  const look = () => W.types.flatMap(t => {
    const lim = limits.find(l => l.what === t.type), count = w.buildings.filter(b => b.type === t.type).length, free = lim.max === null ? null : lim.max - count;
    if (count - lim.owned >= OPT.maxPerType) return [];
    const stub = { key: t.type + ' ' + (count + 1), what: name(t.type + ' ' + (count + 1)), type: t.type, missing: [] };
    if (free === null) return [{ ...stub, state: 'unresolved', why: 'the game does not say how many are allowed', missing: [{ what: 'how many are allowed', why: 'the building list normally says it' }] }];
    if (free <= 0) return [{ ...stub, state: 'rejected', why: 'all ' + lim.max + ' allowed are ' + (count > lim.owned ? 'built or planned here' : 'built') + (lim.nextAtLevel ? '; the next comes at company level ' + lim.nextAtLevel : '') }];
    const all = (t.recipes.length ? t.recipes : [null]).map(r => judge(t, r, w, { ...base, laps, buyers, busy, taken })), order = { ready: 0, unresolved: 1, rejected: 2 }, net = x => (x.money || {}).net || 0;
    const best = all.slice().sort((a, b) => order[a.state] - order[b.state] || net(b) - net(a))[0];
    return [{ ...best, free, otherRecipes: all.filter(x => x !== best).map(x => ({ recipe: x.recipe, state: x.state, why: x.why })) }];
  }).concat(['freight', 'passenger'].filter(m => !chosen.some(c => c.depot === m)).map(m => ({ ...judgeDepot(m, w, base), depot: m })));
  for (let round = 0; round < OPT.rounds; round++) {
    const q = PLAN.upgradeQueue({ buildings: w.buildings, routes: w.routes, vehicles: w.vehicles, prices, buyers, skip: src.skip || [], now });
    if (!round) {
      skills = q.learn; states = q.states; ask = q.ask; held = new Set(Object.entries(q.states).filter(([, s]) => s.held || /waits until/.test(s.why || '')).map(([k]) => k));
      for (const s of q.learn) w = { ...w, buildings: w.buildings.map(b => b.key === s.key ? PLAN.withSkills(b, s.steps) : b) };
    }
    // the shared evaluator counts a supplier's takers on the same route only: what it gives to others by separate routes is checked here
    const ups = q.queue.filter(u => !u.needsEarlier && !u.keys.some(k => held.has(k))).map(u => {
      const after = { ...w, buildings: w.buildings.map(b => u.keys.includes(b.key) ? { ...b, construction: { toLevel: b.next.level } } : b) };
      for (const k of u.keys) { const b = w.buildings.find(x => x.key === k), a = after.buildings.find(x => x.key === k); for (const g of inputsOf(b)) { const more = takes(a, g) - takes(b, g), gap = balance(after, g, k).unmet[k] - balance(w, g, k).unmet[k]; if (more > 0 && gap > more * (1 - PLAN.GROWTH.usable)) { veto[k] = 'its ' + g + ' is already used by others (' + r1(more - gap) + ' of ' + r1(more) + ' more an hour are left)'; return null; } } }
      return { kind: 'upgrade', keys: u.keys, gain: u.gain, cost: u.cost, minutes: Math.max(...u.keys.map(k => w.buildings.find(b => b.key === k).next.minutes || 0)), evidence: u.evidence, skills: u.skills };
    }).filter(Boolean);
    const seen = look(); for (const c of seen) if (!results.has(c.key) || results.get(c.key).state !== 'ready') results.set(c.key, c);
    const news = seen.filter(c => c.state === 'ready').map(c => ({ kind: 'new', keys: [c.key], gain: c.money.net, cost: c.apply.b.next.costEur, minutes: c.apply.b.next.minutes, c, depot: c.depot, evidence: { all: 'estimated' } }));
    const items = ups.concat(news); for (const i of items) i.rank = rankOf(i);
    if (!early) early = new Set(items.map(i => i.keys.join('+')));
    const best = items.sort((a, b) => b.rank - a.rank)[0]; if (!best) break;
    chosen.push({ ...best, needsEarlier: !early.has(best.keys.join('+')) });
    if (best.kind === 'upgrade') w = { ...w, buildings: w.buildings.map(b => best.keys.includes(b.key) ? { ...b, construction: { toLevel: b.next.level } } : b) };
    else {
      const a = best.c.apply; buyers = { ...buyers, ...(a.buyers || {}) };
      if (!best.depot) w = { ...w, buildings: w.buildings.concat({ ...a.b, construction: { toLevel: 1 } }), routes: w.routes.concat(a.routes), vehicles: w.vehicles.concat(a.vehicles) };
      for (const u of a.opened) if (/^spare/.test(u.how)) busy.set(u.id, (busy.get(u.id) || 0) + u.was - u.left); else taken.set(u.id, (taken.get(u.id) || 0) + 1);
    }
  }
  // --- the existing capital planner spends the same money on everything: buildings, vehicles for free slots, depot levels and the new ones
  const planned = chosen.filter(c => c.kind === 'new').map(c => c.c.apply.b), queue = chosen.map(c => ({ keys: c.keys, gain: c.gain * wait((c.minutes || 0) / 1440), cost: c.cost, needsEarlier: c.needsEarlier }));
  const cp = PLAN.capitalPlan({ cash: money.cash, loan: money.loan, rate: rateDay, debt: money.debt, dayLimit: money.profit, spent: money.spent || 0, idle: src.idle, waiting: W.stops && W.stops.waiting, depots: W.depots, buildings: W.buildings.concat(planned), queue, states: { ...states, ...Object.fromEntries(Object.entries(veto).map(([k, why]) => [k, { why }])) }, perSlot: { passenger: src.faresPerBus || 0 } });
  const mine = k => chosen.find(c => c.keys.includes(k)), keyOf = a => a.kind === 'upgrade' ? a.depot.toLowerCase().replace(/ (?=[a-z])/g, '_') : null;
  const ranking = cp.actions.map(a => { const c = keyOf(a) && mine(keyOf(a)), isNew = !!c && c.kind === 'new'; return { what: isNew ? 'New: ' + a.depot : a.kind === 'vehicle' ? a.model + ' for ' + a.depot : a.depot + ' to level ' + a.level, kind: isNew ? 'new' : a.kind, costEur: a.cost, netPerDay: c ? r0(c.gain * a.cost / c.cost) : a.perDay || null, days: c ? r1((c.minutes || 0) / 1440) : null, shortfallEur: a.borrow || 0, affordable: true }; });
  const waiting = cp.skipped.filter(x => x.cost).map(x => ({ what: x.what, costEur: x.cost, why: x.why }));
  const all = [...results.values()], strip = ({ apply, ...c }) => c;
  const unknown = all.filter(c => c.state === 'unresolved').map(c => c.what + ': ' + c.why).concat(ask.map(n => 'what the buyer of route ' + n + ' takes an hour'), Object.entries(states).filter(([, s]) => s.state === 'unknown').map(([k, s]) => name(k) + ': ' + s.why), Number.isInteger(src.idle) ? [] : ['how many trucks stand idle']);
  // repayment is the script's own rule: while something is unknown or worth buying it gets nothing
  const repay = PLAN.repayPlan({ cash: money.cash, open: money.debt, rate: rateDay, opCostPerDay: money.opCostPerDay, depots: W.depots, waiting, evidence: PLAN.repayEvidence(src.repayEvidence || null, { unknown, bought: ranking.length > 0 }, now), now });
  const missing = {}; for (const c of all) for (const m of c.missing || []) (missing[m.what] = missing[m.what] || { what: m.what, why: m.why, blocks: [] }).blocks.push(c.what);
  return freeze(copy({ reportOnly: REPORT_ONLY, at: now, limits, laps: laps && { routes: laps.routes, meanErrorPct: r0(laps.error * 100), secPerRoadKm: r0(laps.secPerKm), handlingFactor: +laps.handling.toFixed(2) },
    ranking, waiting, starved: starved({ ...W, vehicles: vehicles0 }), candidates: all.filter(c => c.state === 'ready').map(strip), unresolved: all.filter(c => c.state === 'unresolved').map(strip).sort((a, b) => ((b.money || {}).net || 0) - ((a.money || {}).net || 0)), rejected: all.filter(c => c.state === 'rejected').map(strip),
    skills: skills.map(s => ({ what: name(s.key), steps: s.steps.map(n => n.id), points: s.points, gainPerDay: s.gain })), notBought: cp.skipped.filter(x => !x.cost).map(x => ({ what: x.what, why: x.why })), missing: Object.values(missing), askRoutes: ask, repayment: { amount: repay.amount, why: repay.why } }));
}

module.exports = { REPORT_ONLY, OPT, readWorld, unlocks, balance, starved, lapModel, judge, kindOf, planExpansion };
