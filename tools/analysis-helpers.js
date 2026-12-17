// Analysis helpers for a Claude session (NOT the userscript). Paste into the game page with the javascript tool.
// They only READ what the page itself loads (its own /api/ answers via a fetch hook, the map's own data) and trigger the
// page's own free previews. They never call /api/ themselves and never read headers, tokens or credentials.
// A page reload removes them. The jobs button must be STOPPED while a preview scan runs (goHome cancels build mode).
window.W = ms => new Promise(r => setTimeout(r, ms));
window.P = () => [...document.querySelectorAll('[role=tabpanel]')].find(e => e.offsetParent);
window.cap = window.cap || [];
if (!window.capHooked) { window.capHooked = true; const f = window.fetch;
  window.fetch = async (...a) => { const r = await f(...a);
    try { const u = String(a[0].url || a[0]).replace(location.origin, ''); if (u.startsWith('/api/')) r.clone().text().then(t => cap.push({ u, m: (a[1] && a[1].method) || 'GET', s: r.status, t, at: Date.now() })); } catch (e) {}
    return r; }; }
// Latest answer of an endpoint the page loaded (the page polls /api/production-buildings, /api/depots, /api/routes itself). Age in minutes.
window.latest = pat => { const c = [...cap].reverse().find(x => x.u.startsWith(pat)); return c ? { age: Math.round((Date.now() - c.at) / 60000), data: JSON.parse(c.t) } : null; };
// Production: state, stall reason, stock fill per building. Output nearly full = needs hauling, input empty = needs supply.
window.prodSnapshot = () => { const l = latest('/api/production-buildings'); if (!l) return 'open Buildings tab first';
  return l.data.buildings.filter(b => b.type).map(b => ({ b: b.type.id + ' ' + b.number, lvl: b.level, state: b.state, stall: b.stall && (b.stall.reason + ':' + (b.stall.good || '')), upkeep: b.upkeepCentsPerDay / 100,
    stock: (b.stock || []).map(s => s.side[0] + ' ' + s.good.id + ' ' + s.amount + '/' + s.capacity + (s.reserved ? ' res ' + s.reserved : '')).join('; ') })); };
// Depots: slots, vehicles by model, condition, free skill points, upkeep
window.depotSnapshot = () => { const l = latest('/api/depots'); if (!l) return 'open a recurring offer or Buildings tab first';
  return l.data.depots.map(d => ({ n: d.number, mode: d.mode, lvl: d.level, slots: d.slots, veh: d.vehicles.length, pts: d.skillPoints, up: d.upkeepCentsPerDay / 100,
    models: d.vehicles.reduce((m, v) => (m[v.model.id] = (m[v.model.id] || 0) + 1, m), {}), lowCond: d.vehicles.filter(v => v.conditionBp < 4000).length, next: d.nextLevel && JSON.stringify(d.nextLevel).slice(0, 120) })); };
// Map handle (MapLibre via React fiber). Sources: stops, depots, lines, production-buildings, sites, landuse, stop-circles ...
window.getMap = () => { const el = document.querySelector('.maplibregl-map'); let f = el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
  for (let d = 0; f && d < 60; d++, f = f.return) for (let h = f.memoizedState, i = 0; h && i < 80; h = h.next, i++) { const v = h.memoizedState, m = v && (v.getStyle ? v : v.current); if (m && typeof m.getStyle === 'function') { window.MAP = m; return true; } } };
// All own stops with coordinates, waiting riders: zoom out first so every tile is loaded.
window.allStops = async () => { getMap(); MAP.setCenter([6.80, 51.235]); MAP.setZoom(11.5); await W(2500); const m = new Map();
  MAP.querySourceFeatures('stops').forEach(f => m.set(f.properties.id, { id: f.properties.id, n: f.properties.label, c: f.geometry.coordinates, w: f.properties.waiting })); return (window.STOPS = [...m.values()]); };
// One free bus-stop preview at lon,lat (Buildings -> Bus stop build mode must be open). Full JSON: homeValue, destinationValue, neighbours, costCents.
window.pv = async (lon, lat) => { getMap(); const n = cap.length; MAP.setCenter([lon, lat]); await W(600);
  MAP.fire('click', { lngLat: new (MAP.getCenter().constructor)(lon, lat), point: MAP.project([lon, lat]), originalEvent: new MouseEvent('click') });
  for (let i = 0; i < 14; i++) { await W(250); const c = cap.slice(n).find(x => x.u.startsWith('/api/stops/preview')); if (c) return JSON.parse(c.t); } return null; };
// Candidate grid points that are minM..maxM metres from the nearest own stop (default 520..1700), nearest to a centre first.
window.stopCandidates = (minM = 520, maxM = 1700, box = [6.70, 51.17, 6.90, 51.31], centre = [6.78, 51.225], dLon = 0.0085, dLat = 0.0055) => {
  const R = Math.PI / 180, dist = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(51.23 * R) * 111320, (a[1] - b[1]) * 110540), pts = [];
  for (let lon = box[0]; lon <= box[2]; lon += dLon) for (let lat = box[1]; lat <= box[3]; lat += dLat) { const p = [+lon.toFixed(5), +lat.toFixed(5)], dn = Math.min(...STOPS.map(s => dist(p, s.c))); if (dn >= minM && dn <= maxM) pts.push({ p, dn }); }
  return pts.sort((a, b) => dist(a.p, centre) - dist(b.p, centre)); };
// Scan: window.SCAN fills in the background (about 2.5 s per point; keep <= 60 points per run). Poll SCAN.length / scanDone; stop early with scanStop = true.
window.scanStops = (cands, n = 45) => { window.SCAN = []; window.scanDone = false; window.scanStop = false;
  (async () => { for (const c of cands.slice(0, n)) { if (scanStop) break; try { const o = await pv(c.p[0], c.p[1]);
    SCAN.push({ p: c.p, dn: Math.round(c.dn), h: o && o.homeValue && Math.round(o.homeValue), d: o && o.destinationValue && Math.round(o.destinationValue), nm: o && (o.defaultName || o.error), nb: o && o.neighbours && o.neighbours.length }); } catch (e) { SCAN.push({ p: c.p, err: String(e) }); } await W(1200); } window.scanDone = true; })(); return 'started'; };
// Ranking (Dec 17 fit on 35 own stops: demand/h ~ 0.25 x home + 2.1 x destination, so destination counts ~8x):  unshared (nb = 0) are worth the full value, shared ones only a part.
window.scanTop = (k = 12) => SCAN.filter(s => s.h).sort((a, b) => (0.25 * b.h + 2.1 * b.d) / (1 + b.nb * 0.5) - (0.25 * a.h + 2.1 * a.d) / (1 + a.nb * 0.5)).slice(0, k).map(s => [s.p.join(','), s.nm, s.h + '/' + s.d, 'nb ' + s.nb].join(' | '));
