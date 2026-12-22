# Director rebuild (user approvals Dec 19 2026, 16:07)

Goal: one hands-off Director instead of four toggles, built strangler-style on the existing UI executors (the old buttons stay until v0.37.3). Plan and reasoning: project doc `claude/director-architecture-proposal-2026-12-19.md`.

## Autonomy permissions (what the user approved)
1. **Upgrades and builds: later, v0.37.1 only.** Then a NEW narrow predicate (exact button text + cost cap, same pattern as `allowedBuy`) may click depot, bus depot and production upgrades. It does not exist yet and must not be added before v0.37.1. `forbidden()` and `allowedBuy()` stay byte-identical, always; the new predicate is a separate additive function with its own tests. Sell, Terminate, Demolish, Relocate, Re-roll, Send and Coin spending stay blocked. Weak trucks are reassigned, never sold, by the script.
2. **Docs:** this file records the permissions; CLAUDE.md carries one pointer line to it. `docs/roadmap.md` and `docs/game-knowledge.md` are not edited for the Director work.
3. **Observe mode is allowed:** the planner's pure output (what it would do, why, cost, payback) with zero UI clicks does not conflict with "No dry runs" (that rule is about testing UI functions without doing them).

Standing rules that still hold: 1-hour rule and spend-all, EUR 20,000 floor, max loan (CLAUDE.md); no own `/api/` calls, no reading or storing headers, tokens or credentials; look interval and caps; the developer's "not hyper-automated" condition (the v0.35.1 Gate is the global request budget).

## Capital (user, Dec 19 2026, evening)
The Director may buy vehicles for free slots, upgrade depots and buildings and build new buildings, within a payback limit. Before any upgrade: a building that can still be moved must first be in its best place (an upgrade blocks moving until the move window has passed). v0.39.0 does vehicles and depot upgrades, v0.40.1 moves misplaced buildings and considers production upgrades; building new ones is not built yet.

## Snapshot (v0.35.0): what the page loads by itself
Measured Dec 19 2026 on the map page (about 9 min, one account, built-in browser, the script not loaded, no clicks except the tab clicks listed). A fetch wrapper only read the page's own answers.

| Endpoint | Passive on the map? | Rhythm seen | Staleness limit used |
|---|---|---|---|
| `/api/company` | yes | every 2-20 s, median about 6 s | 60 s |
| `/api/production-buildings` | yes | with `/api/skill-points`, gaps 1-105 s (about every 30 s) | 180 s |
| `/api/skill-points` | yes | same moments as production-buildings | 180 s |
| `/api/stops` | yes | exactly every 60 s | 150 s |
| `/api/depots` | no, rare | loaded at page load, one more load at +74 s, none in the next 218 s; a Buildings tab click did not load it | 600 s |
| `/api/routes` | no | only at page load; a Routes tab click and a window `focus` event loaded nothing | 3600 s |

Consequence: company, buildings (with stall reason, stock, construction timers), skill points and stops are free and fresh. Depots (rigs, free slots, trailers, construction timers) and routes (goods routes AND the bus lines with their buses) can be minutes old or older: a fresh copy needs the UI (a page visit) and is the job of the Gate/Director slices, not of the Snapshot. Not yet found: what makes the page reload `/api/depots` (candidates: a vehicle or depot page visit, a change it made itself). Verify in v0.35.1 by logging load times next to the script's own clicks.

Payload facts (shapes, normalised by `PARSE.world`):
- `company`: `balanceCents`, `coins`, `level {level, fromXp, nextXp}`, `xp`, `reputation`.
- `depots`: `{ depots[], maxDepots, maxBusDepots, nextDepotLevel, nextBusDepotLevel }`; each depot has `number, mode (freight|passenger), level, slots, parkingClasses, trailerSpaces, vehicles[] (model.id, class.id, onJob, reserved, conditionBp, tractor, trailer{model,body,capacity,coupledTo}), trailers[] (coupledTo null = idle), nextLevel {upgradeCents, constructionMinutes, slots}, construction {toLevel, dueAt, priceCents}`. The rig is the tractor plus its coupled trailer: the trailer model is in the answer (bottleneck 1).
- `production-buildings`: `{ buildings[], types[] }`; building has `type.id, number, level, state (running|stalled|building), stall {reason, good, lacking}, stock[] {good, side, amount, reserved, capacity}, stockCapacity, recipe, cycleTerms, nextLevel {upgradeCents, constructionMinutes, batchBp}, construction {toLevel, dueAt, priceCents}, skillPoints`.
- `routes`: `{ protections, routes[] }`; 21 routes at capture time: 17 freight and 4 passenger lines (7-10). Freight stops carry `productionBuildingId, productionType, productionNumber` or `siteId/site`; bus stops `busStopId, busStopName`; `vehicles[] {id, number, held, heldFor}`, `lapSeconds`, `mode`, `every/from/to`, `bands`, `conflicts`, `paused`. Route 69 has `name: null`.
- `skill-points`: `{ hq, depots{uuid: n}, production{uuid: n}, warehouses{} }`. `stops`: `{ maxStops, stops[] {lines[], waiting, homeValue, destinationValue, demandPerHour, satisfaction, construction} }`.
- Timeline source: `construction.dueAt` (UTC) on depots and production buildings, e.g. Depot 7 level 3 due 20:35 UTC (21:35 local), concrete plant 4 due 22:18 UTC (23:18 local). Local = UTC+1 in December.

Method note: the body of `/api/routes` is only loaded at page start, before any wrapper can exist; it was read once through a hidden same-origin frame whose `fetch` was wrapped while it loaded (one extra page load, removed again). The three fixtures marked as hand-edited in `test/world.test.js` are the only changes to captured data besides trimming and fake ids.

## Roadmap (small slices; each: pure logic + fixtures + tests, one live observation, commit, push main alone)
- **v0.35.0 Snapshot** (this slice): `PARSE.worldKind/world`, `PLAN.worldNote/worldAges/worldView`, hook, `__plaAdvisor.world()`, fixtures, tests. Nothing consumes it yet.
- v0.35.1 Gate: one 429 cool-down and navigation budget in front of every navigation (jobs, night, bus, routes); log 429 counts per hour; log depots/routes load times next to own clicks.
- v0.35.2 Rig signature (tractor + trailer) and wrong-rig detection (Routes 70/73; done in code as a general check, pure and read only, `__plaAdvisor.rigs()`; live state of Routes 70/73 not yet read). v0.35.3 failure classes + `rankDepots` replacing `depotFirst`. v0.35.4 bus exclusion (a bus on one line only).
- v0.36.x Ledger, planner (Observe mode), timeline wake-ups, `Director.tick()` with a fast lane (jobs) and a slow lane, Auto for rigs and routes.
- v0.37.x Buses (buy, split, balance), upgrade planner behind the new narrow predicate (v0.37.1), surplus allocator with a daily autonomy cap, legacy toggles retired.

## Gate (v0.35.1, local only until spliced)
- `PARSE.gateWait(hits, navs, now, GATE)` is the one pacing rule: 429 burst (ROUTING.calm*, same numbers as before) plus a budget of 30 own page changes per minute (first guess), max 8 s per wait. `gate(what)` runs before every own page change (tabs, map, depot filter, Buildings list, depot, line editor, route editor); `calm()` wraps it. The stop-list burst rule (ROUTING.listBurst*) stays in `pickStop` and reads the same 429 list.
- Journal: `Gate:` line every 15 min while a button is on, and one per `/api/depots` / `/api/routes` load the page makes (gap since the last load, own clicks just before). `__plaAdvisor.gate()` shows the numbers on demand.
- Live observation (Dec 19, one bounded check allowed by the user) results: see the v0.35.1 handoff.


## Economic measurement (v0.45.0)
- Sources: Finances (profit and loss), Fleet statistics Vehicles, Routes and Production, all for 7 days, read at most every 3 hours.
- `__plaAdvisor.economy()`: chains (buildings joined by a route) with net a day = building sales - building costs - route costs, so transfers cancel; per building also the transfer-priced figure (passed on and received at base price); routes as sale, internal or no sales; findings (output full, no supply, route sells nothing, truck earns more on contracts, unused vehicles). Investments are reported apart and never counted as operating cost.
- Confidence: 'ok' only if the asset was watched, unchanged, for the whole 7 days, else 'early'. Figures older than 6 h are 'stale'.
- `__plaAdvisor.outcomes()`: each recorded action with predicted and before figures, judged 7 days later.
- Report only. Known limits: costs of routes deleted within the period are missing; depot upkeep is not shared out; a base price is not a market price; one truck that both serves a route and drives contracts counts as the route's.
- Next (allocator): value per truck hour of each use (contract, sale route, feeder by the sales it enables), from these records over several periods.

## Allocation report (v0.46.0)
- `__plaAdvisor.allocation()`, report only. Per goods truck: whether it can carry the goods, share of the chain's net (adds up to the chain), at stake (lost if it left; not additive; 0 if the flow does not need it), what contracts would pay (0 when trucks of that model stand idle on average), verdict and confidence.
- Trucks needed = flow (the smaller of the source's output and the taker's intake, from recipe cycle times) / (load x 3600 / lap). Only for one source.
- Full output: no working route / too few trucks / next building cannot take more / cleared / unclear.
- Vehicle time is sampled from the loaded depot snapshot while the Director runs; 'ok' needs 72 h watched and a chain measured for 7 days.
- Limits: the share counts a truck as working all day; at stake for a supply truck assumes no stock buffer; a truck that leaves a route does not automatically find contract work.

## Trial: truck #126, Forestry 1 -> Sawmill 1 (started Dec 20 08:50 as route 121 "Trial Forestry 1", Depot 4, lap 20 min; first evidence reading Dec 20 09:24)
- Baseline per day: chain 11,246; truck #126 396; logs received by Sawmill 1 9,124 (base-price worth). Hours of 168: Forestry 1 output full 45, Sawmill 1 waiting for inputs 60. Yesterday's 7-day figure for #126 was 179 a day.
- Verdict (v0.48.0): from the difference between the 09:24 "All time" reading and a later one, once 8 laps of the slowest chain route have passed (about 8.4 h). Remove if nothing more arrives or the chain fell behind by more than the margin (the larger of the truck's contract figure and 10 % of the baseline chain); keep if it is ahead by that much; else keep collecting up to 48 h, then the sign decides. 'keep' stays preliminary until 48 h.
- `__plaAdvisor.trial()` shows state, samples and result.

## History (v0.48.0)
- Cause of the Dec 20 loss: everything lived in the game site's localStorage, which was emptied together with the sign-in (built-in browser).
- Now: mirrored every 60 s to `history/history.json` on this PC by `tools/history-server.js` (127.0.0.1:8765, only the game's origin, daily backups, 30 kept, gitignored). Start: `node tools/history-server.js` (Claude: preview_start "history"). The Director plans only after the first restore attempt.
- Backed up: trial, actions, journal, first-seen dates, usage, latest 7-day and "All time" figures, a per-measurement ledger, given-up moves, kept points, removed routes. Not backed up: on/off switches (a fresh browser never starts by itself), timers, offers, the script itself.
- Tested Dec 20: all script keys wiped and restored (15 parts); server stopped (one journal line, work goes on) and restarted. Not tested: a real sign-out or PC restart, Tampermonkey/Chrome (Chrome asks once for local network access).

## Ledger in decisions (v0.49.0)
- Source: each measurement's "All time" totals (server-counted observations). Estimates are only `predicted` on actions; `before` is the 7-day report figure; `usage` is sampled.
- A further rig for a building is refused if it stood full under 5 % of the last 8 to 48 h, or if the last rig bought for it (7 days) left its net per day under before + 5 %. A route's first truck is never held back.
- An action on a building is judged after 12 h of ledger; without it, after 7 days as before.
- Not yet fed by the ledger: depot upgrades, bus stops, building upgrades and moves, route/vehicle profitability.
- In-app browser, tested Dec 20: pane closed and reopened (sign-in, site data, localhost permission kept), full wipe then one-step resume. Not tested: restarting the Claude app or the PC.

## Investment pass, Dec 20 09:40 (v0.50.0 to v0.51.1)
- Bought: Bus depot 3 level 4 (EUR 24,000, ready Dec 21 09:40; then 2 buses), Mill 5 beside Farm 5 (EUR 26,007.50, ready Dec 20 19:41), Forestry 2 level 2 (EUR 100,000, ready about Dec 21 21:40). Recorded as actions for later judging.
- Why cash sat idle: upgrades needed 7-day payback from a fixed table (never met); a bus slot was valued at EUR 3,400 a day; no planner builds buildings; freight slots full; goods planner stalled (lookup limit threw away the pass; recurring reloads restarted the long pass).
- Upgrade gains now come from `upgradeGains` (estimate): spare input or taker room, a route, buyer prices. Limit 60 days, one a pass, never a building in a running trial.
- A full goods pass takes 10 to 20 min (opens every route). Open: Forestry 3 route ("lap not readable"), Farm 5 grain has no buyer (Mill 5 takes it), heavy rig for Forestry 4 rejected by the 5-day rig limit (15.7 days).

## Financing, truck payback and night contracts (v0.52.0, user Dec 20)
- Loan terms (Bank page): 1.5 % a day, fixed per loan, repayable any time; limit EUR 5,000 + 50 % of company value; the excess over a shrunk limit also costs 1.5 % a day.
- Replaced by v0.57.0 (growth first, docs/growth-policy.md): payback limits are gone. Was: A loan is taken only for a purchase already decided, only its shortfall, and only when the payback is at most 44 days (1 / (rate x 1.5)). Own cash may wait up to 60 days (buildings), 30 (depots, trucks). This replaces "always take the maximum" (newer user order).
- Night contracts: at least EUR 2,500 a night per reserved truck, best per truck first. Running contracts stay. The real lap of a saved route is kept in `laps`. A truck that is sold or reserved triggers an immediate repair (`nightAssign`).

## Chains, debt cost and measured results (v0.53.0, Dec 20)
- Producer and factory are paired by distance (`feedPairs`). An unfed factory is moved beside its producer and gets no leftover-stock route. A raw route within 2 km of an unfed factory becomes a chain once the product price is known.
- Sawmill 4 moved beside Forestry 3 (EUR 3,865). Open: route Forestry 3 -> Sawmill 4 -> timber buyer with truck #110 (next goods pass), then route 99 -> chain through Sawmill 3.
- Mills are at 5 of 5 until company level 25.
- Debt: 1.5 % a day. A 44-day purchase payback pays off its loan only after about 72 days. While loans run, own cash must clear the same bar.

## Repayment, waits and focused passes (v0.54.0)
- `repayPlan` runs after every investment pass (hourly, or when cash rises EUR 60,000): repays cash above the reserve, biggest loan first, at most 15 loans a pass, not within 6 h of borrowing.
- "no free <truck> for a chain route" becomes a saved wait. When such a truck is home and unbound, `goods(false,false,focus)` routes only those buildings. A wait ends after 24 h or 3 tries.
- A focused pass keeps the full pass's due time.
- A stalled building wakes a focused pass (`direct().focus`); the queued focus is saved and survives the night planner's reload. `stop()` retires the script so its closing `pagehide` cannot overwrite pass times.
- Skill trees marked "kept" are reopened when `SKILL_ORDER` changes.
- Real production rates read from building pages are saved ('rates') and applied to the game data (`skilledBuildings`).
- Upgrade gains are capped by the capacity of the trucks on the route. A raw route is replaced only for a chain one truck can run, and its buildings are queued first.
