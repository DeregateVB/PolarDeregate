# Playbook for big tasks (Dec 17 2026, 16:30): "spend all my money", "overhaul buses", "overhaul trucks"

Use this first for any grand task. It replaces clicking around and scraping pages with the data the page already loads.
Helpers: `tools/analysis-helpers.js` (paste into the game page). Rules still hold: no hammering, never call `/api/` yourself (it needs tokens, we never read headers/tokens), previews are free but cancel them, nothing is built or bought unless the user asked.

## Speed rules (user, Dec 19 2026: the spree took 25 minutes; that is too slow)
1. **Load `tools/ops.js` first** (`(0,eval)(localStorage.claudeOps)`) and use it. Never explore the page by trial and error for something it already does; add each newly proven operation to it.
2. **Before starting, ask what every step waits for and remove the wait.** A vehicle sells only at its depot: take it off its line or route first of all, before any other work, and check it last. Never sit in front of a timer. (Not yet measured: whether pausing the whole line brings buses home sooner than unticking them; measure it at the next swap.)
3. **Order: slow things first** (timers, vehicles driving home, builds), then quick edits while they run. Read everything once, then act.
4. **Batch**: one tool call does a whole list (all lines, all routes, all sales). Long jobs: `OPS.start(key, job)`, then read `OPS.done[key]`.
5. **What repeats belongs in the script**, not in a Claude session (bus intervals: v0.35.5). After a big task, ask what was done by hand and move it into the script.
6. End each big task with its duration and what cost the most time.

## 0. Data sources, best first (all read-only)
1. **The page's own `/api/` answers** (fetch hook `cap`, `latest('/api/...')`; the page polls them itself, age is 0-3 min, no extra request):
   - `/api/production-buildings`: every production building: `state` (running/stalled), `stall.reason` (output_full / missing_inputs + good), `stock` (side, good, amount, capacity, reserved), `cycleTerms`, `skillPoints`, `upkeepCentsPerDay`, `nextLevel`. => `prodSnapshot()` shows in one call where trucks are needed.
   - `/api/depots`: all freight and passenger depots: `slots`, `vehicles` (model, class, conditionBp, onJob, reserved), `trailers`, `skillPoints`, `upkeepCentsPerDay`, `openOffers`, `recurringOffers`, `nextLevel`, `construction`. => `depotSnapshot()`.
   - `/api/skill-points`: free points of HQ, every depot and every production building in one answer. Visit only skill pages with points > 0.
   - `/api/company`: `balanceCents`, `coins`, `reputation`, `xp`, `level`.
   - `/api/routes`, `/api/lessons` (service/breakdown thresholds), `/api/vehicles/:id` (condition, maintenance, resale, passengers aboard), `/api/contracts/:id/vehicles|route|dispatch`, `/api/stops/preview`, `/api/production-buildings/preview`, `/api/placement/reach`.
2. **Map sources** (MapLibre via React fiber, `getMap()`): `stops` (id, label, coordinates, `waiting` riders, `figures`), `depots`, `lines`, `production-buildings`, `sites`, `landuse`, `stop-circles`, `stop-areas`, `isochrones`. `querySourceFeatures` returns only loaded tiles: zoom out to 11.5 first (`allStops()`).
3. **Free previews** triggered through the map click (`pv(lon,lat)`): exact `homeValue`, `destinationValue`, `neighbours` (shared circles), `costCents`. Previews answer in 0.3-2 s; scan 2.5 s per point, at most about 60 per run.
4. **OSRM** `router.project-osrm.org` for road legs (same as the game's).
5. UI pages only for what no source above has (line statistics, P&L `/play/pnl` Table, market).

Conflict: the **jobs script (goHome) leaves build mode**, so stop it (`__plaAdvisor.stop()`), scan, `Cancel`, then `__plaAdvisor.start()` again. Report that to the user. Never run buttons in two browsers.

## 1. "Spend all my money"
1. Cash: `/api/company` balanceCents PLUS the maximum loan still available (Bank page "Available to borrow"). Always take the max loan, never repay, never mention interest (user rule Dec 17 18:15). Keep nothing back unless the user says so; state the amount spent and the loan taken.
2. Candidate list with payback = cost / extra income per day. Rank ascending, buy down the list until cash is gone, re-check after each purchase:
   - **Bus stop** (EUR 15,000 + 20/day): extra EUR/day ~ value points x 9.4 (Dec 17 calibration: 20 stops with 9,847 home+destination points earned EUR 92.6K fares on Dec 16). Use full unshared value; a shared circle only gives the part nearer to the new stop. Payback 3-6 days for a 400-500 point stop. Candidate search: `allStops()` -> `stopCandidates()` -> `scanStops()` -> `scanTop()`; best ones are unshared (`nb` 0) with high home+destination. Check capacity: `waiting` per stop in the `stops` source and bus bands; new stops join a line by the bus button (loose stop within 2.5 km) once built (ready 15 min later). The central area is saturated (Dec 17 scan of 45 points: best 340-520 and mostly shared); the next scan should be the outer ring (1.7-3.5 km), Neuss, Ratingen, Meerbusch.
   - **Bus** (Stadtbus 15,000, Gelenkbus 22,000): about EUR 680/h at peak per bus, needs a free bus depot slot (both full) and a band with `waiting` high.
   - **Bus depot / depot level up** (12,000-30,000): only when it unlocks slots that will be filled.
   - **Tipper rig** (Zugpferd 9,000 + tipper trailer 6,000) when bulk offers or a full quarry stock (`output_full`, stock/capacity > 90 %) show missing haul capacity; about EUR 10,000/day per quarry+tipper pair (older estimate, re-derive from `prodSnapshot` fill rate and the quarry's goods price).
   - **Production building** (quarry 20,000 + land ...): see `docs/economy.md` tables; only with a hub plan (`docs/locations.md`).
   - **Free upgrades first** (cost nothing): spend skill points (`/api/skill-points` > 0), service for trucks < 40 % condition, assign idle vehicles.
3. A purchase needs a free slot: `depotSnapshot()` `slots` vs `veh`. If full, the first buy is the depot level or a new depot (Depot 7 exists since Dec 17, ready Dec 18 02:15).

## 2. "Overhaul trucks" (assignment, routes, vehicles)
1. `prodSnapshot()`: for each building
   - `stalled output_full` or output stock >= 90 % of capacity: needs more hauling (more vehicles on its route, shorter lap, a second buyer);
   - `stalled missing_inputs`: needs a supply route (grain -> mill, logs -> sawmill, limestone -> cement works, milk -> dairy) or a recipe change;
   - output near 0 and `running`: the existing route keeps up, do not add trucks.
2. `depotSnapshot()`: free slots, `lowCond` (vehicles under 40 %: service), models per depot, idle vehicles (`onJob` false, `reserved` false). Candidate vehicles = all owned models, ranked by what they earn per hour on the job, not by a fixed list.
3. Routes: `latest('/api/routes')` for vehicles per route and lap time; target vehicles = lap time / (load interval the building can supply). Dec 17 finding: all 12 goods routes have 1 vehicle; Farm 3/4 have no route (grain 320/320 stalled), Sawmill 2 has no supply (Forestry 2's route goes to a construction site, not Sawmill 2), Quarry 2/3 stock 332/338 and 240/250.
4. Sell/replace only idle vehicles and only when the whole picture (contracts, recurring, goods routes, night) improves.

## 3. "Overhaul buses"
1. `depotSnapshot()` passenger depots (slots, models), `allStops()` waiting per stop, Routes tab line time bands (buses in each band vs `waiting`).
2. Stops: scan (above). Loose stops: bus button. Lines are one depot each.
3. Fares per day: `/play/pnl` Table (fare revenue) or line statistics; marginal values: EUR 0.40 per boarding, EUR 0.69 per bus km, 1,700 boardings/h per Stadtbus at peak.
4. Weak stops (value < 150 points and shared) are candidates for removal only if the line lap is the bottleneck; never sell buildings without being asked.

## 4. Skill points (free)
`latest('/api/skill-points')` -> map ids to names via `/api/depots` and `/api/production-buildings` ids -> open only those skill pages (`/play/depots|production/<id>/skills`, wait 5 s, one page at a time) -> `tools/skill-auto.js` (production) or `docs/skills.md` order (depots, HQ). Production buildings earn a point every few hundred units, so check again every day. Dec 17 16:20: free points on Farm 1/3/4, Mill 1/2, Quarry 1/3/4, Forestry 1/2, Sawmill 1, Concrete plant, Depots 1 (keystones only), 3, 4, 5, 6, HQ (saved for Franchise network, 3 points).

## 5. Reporting
After each grand task: what was bought/changed with amounts and expected payback, what was skipped and why, and the remaining cash. Update `docs/roadmap.md` and `docs/economy.md` with new calibrations.


## Always include: replace worse trucks (user, Dec 17 2026, 22:03)
In every 'use all my money' task, add vehicle replacement to the candidate list: sell idle weak vehicles (not on a route, not reserved, not on a job; check `/api/depots` `onJob` and `/api/routes` vehicles) and buy rigs in the freed slot. Order: Pendler (5 pal) -> Cityliner (15 pal) -> Kiesel (10 t) -> Zugpferd + box trailer (33 pal, EUR 14,500) or + tipper trailer (27 t, EUR 15,000). Net cost per swap about EUR 8-10K (resale ~87-90 %). Depots 1-5 (level 4) park semis; Depot 6 only from level 4. Rank it against stops, buses and depot levels by payback and do the best first; report what was sold and bought.


## Never save money for later (user, Dec 18 2026)
Spend ALL cash plus the max loan on the best profitable uses now. A reserve earns nothing; the same money invested keeps earning and income (about EUR 20K/h) refills the account before any later purchase is possible. Keep only about EUR 20,000 for service and upkeep. Settled: do not ask again. Details in CLAUDE.md.
