# Architecture review (Dec 20 2026, v0.54.0)

Labels: M measured, C calculated, E estimated, U unknown. Classes: L local defect, S shared logic, A architectural weakness, D data limit, H hypothesis.

## Root causes that repeat
1. **Facts are re-derived at each use, with different constants (S).** Hauling capacity exists in five places: `routeFlows` (real trucks), `chainFlag` (literal 27/35 until v0.54.0), `vehiclesFor` (RIGS size), the old building review (CARGO size 10 t for any truck) and `SUPPLY.load`. Prices exist in four: `priceBook`, `prices`, `seenPrices`, `probes`. Production rates in two: snapshot recipe (base time) and the building page (skills). Each fix so far patched one copy (rawToChain heavy check, fillPrices, skilledBuildings). `routeFlows` is the only one built from the live vehicles; the others should converge on it.
2. **No "settled" rule for a changed object (A).** After the planner edits a route, anything that judges it (supply repair, stall advice, hold in fixRoute, waits) used its own clock or none. Evidence M: Route 137 was changed 20:16, judged overdue and got a second pickup 20:35 (lap 21 to 33 min). Now `supplyCheck` and `chainFlag` take the change time; `fixRoute`'s hold (6 h) and `stallSince` are still separate clocks.
3. **Decisions are not tied to what they were decided from (A).** Skill plans (fixed v0.54.0 with `planPrints`), timers (dirDue restored), waits and focus queues now persist, but the chain planner's memo (`routeSeen` signature) does not include prices or rates; a price fix does not invalidate old decisions (U).
4. **Producer/consumer pairing needs both ends to know each other (S).** A factory with no inputs got no route, so its producer never learned to supply it (M: Mill 5 idle 6 hours). The single-truck chain test (rawToChain) is the same question asked in the opposite direction. `feedPairs` is the shared helper and now serves both.

## Per problem
| Problem | Class | Status |
|---|---|---|
| Farm 5 / Mill 5 never supplied | S (pairing) | fixed 19900e7 |
| Two transport stages need two trucks | L | rawToChain only for one-truck chains, e72 |
| Raw route deleted before replacement works | L | queued first (focusOn), kept: replacement only for one-truck chains |
| Rate and grain price wrong | S (two copies of rates, prices) | e604ed2, 21a8555 |
| Full pass scheduled after a focused one | L | 920d28d |
| Focused jobs lost on reload | A | persisted queue, tested live once (M) |
| Stale timers | A | restored due times; fixRoute hold still separate (U) |
| Late vehicle answers booked as no job | A (request/answer correlation) | correlated lifecycle, timeouts from samples |
| Upgrade ignoring haul capacity | S | capped by `routeFlows` capacity |
| Skill plan not re-evaluated | A | fingerprint per kind |
| Premature supply repair (new) | A (no settled rule) | 27b1fc5, and chainFlag in this commit |

## Not changed (reason)
- One shared world model class: no demonstrated class of error beyond the four above; a rewrite of 5,000 lines is not justified.
- Prices into a single store: the probe list, seen prices and prices differ in freshness and meaning; merging needs a measured case (U).
- Parallel vehicle requests: more server load.

## Timing
Measured: sleeps this session 4,000 s (fixed timeouts); events they waited for happened up to 17 min before I looked (route 142 set 20:42:30, checked 21:02:52). `tools/wait-for.js` reads the journal the history server keeps (saved every 60 s) and returns when the event appears.

## Transport capacity (v0.54.1)
`transportNeed(building, flows, changed, now)` (built on `routeFlows`) is the one answer to "do the routes that collect from this building carry what it makes?". Used by the stall advice, the planner's top-up (`plannedRigs`), the full-output cause and the upgrade cap. It counts only routes with a Collect stop at the building, only goods they carry, only suitable trucks, each truck once (at its best lap). Forestry 1 (M): Route 65 33 t/h + Route 121 104 t/h = 137 t/h for 72 t/h made; the old advice looked at Route 65 alone (33 < 72, "needs 3 trucks"), the old top-up compared the building's whole output with one route's lap ("2 of 3 rigs"). Now "2 of 2 rigs, nothing to add" (M, 21:32:52).
Still open: the planner buys by `rigGain` from `vehiclesFor` when a NEW first truck is wanted (no routes yet) and `RIGS` sizes; a route that collects several goods shares its trucks between them (counted against the carried goods together).

## The planner's skip-if-unchanged memo (`routeSeen`)
- Key: building name. Signature: for the building and each stop/supply building `level|recipe id|skill points|state|stall good`, the route's `number, vehicles, paused`, route shape, and the free slots per depot. Reused for 3 h when the building was served, 1 h otherwise (REUSE.routeMs/retryMs). Focused, fresh and dry passes skip the memo. Pages (recipe, buyer list) are reused 3 h while `level|recipe|points|building` is unchanged (REUSE.pageMs, `reusePage`, `probeBuyers`).
- Not in the signature: buyer prices and demand (change daily), the production rate (skills change it; the rate comes only from a page read, so a memoised building keeps the old rate for up to 3 h), vehicle models and trailers free (only counts), grain-style input prices (`seenPrices`), truck conditions.
- Affected decisions: which buyer a route sells to, whether a chain pays, rig wants. Worst case a decision is up to 3 h stale (C, bounded by the timers); I found no case in the journal where it caused a wrong action (U).
- Safe correction (not built): add to the signature the rounded per-hour output rate of each building (from `skilledBuildings`), and the rounded best price of each carried good (5 % steps). Changes then invalidate exactly the affected buildings; cost: a few more planner looks when prices move by 5 %.

## Planner memo audit (v0.54.2)
| Input | Origin | Read in the decision | In old key | Can change the decision | Detected |
|---|---|---|---|---|---|
| level, recipe id, skill points, state, stall good | /api buildings | buildingSig | yes | yes | at each snapshot (seconds) |
| production rate (skills) | building page; the snapshot holds the base time | skilledBuildings, rates store | no (only via skill points) | yes | when the page is read: points drop at once, exact rate now in the key |
| output and input prices | buyer lists (editor), route editor reads | best price book, seenPrices | no | yes (buyer, chain) | only when a list is read: probe cache 3 h (12 h when the lookup budget is empty): limit |
| what the present buyer pays | route editor | seenPrices | no | yes | route look |
| buyer demand and free capacity | Ship panel of a buyer | not read by the planner | no | only if capacity binds (40 t/h restock) | not monitored (D) |
| route number, trucks, paused, lap | /api routes | own route | count, paused | yes | each snapshot; lap and truck list now exact |
| truck models, loads, trailers | /api depots | transportNeed | no | yes (capacity, compatibility) | each snapshot; haul in the key |
| idle rigs, trailer room, free slots | /api depots | haulers, wants | slots only | yes (route vs purchase wish) | each snapshot; idle count per rig kind, trailer room added |
Prices tolerate 2 % measured from the decision's own value (not from the last look, so small steps add up). Worst case: a decision within 2 % of its threshold stays until the 3 h expiry, costing at most 2 % of that route's turnover (C). Unmonitored: buyer capacity and demand details, prices between buyer lookups, the distances the game computes.
First-truck purchases: no collecting route exists, so `transportNeed` has nothing to count; the new rig's load is the table size, pinned by a test to the live `sizeOf` values.

## Scheduling and workflow findings (Dec 20, 21:50-22:00)
- **Old memos (M):** `routeSeen` holds one entry per building and is read only by full passes (focused, fresh and dry passes skip it). An entry of the old format has no rates, prices, supply or taken buyers, so it cannot be turned into a valid new one; it is simply not reused and is rewritten when its building is next evaluated. No pass is forced to migrate it. Cost of the format change: the next full pass evaluates every building (see the pass time in the journal) instead of reusing about 13.
- **Why the full pass ran at 21:50 and not 22:38 (M):** a stopped script copy (the old one, `stop()` during a pass) did not save the due time its finished pass set (`keepDue` skipped retired copies), the new copy read an old time and treated it as due. Fixed in 0.54.2 (`dueToKeep`): a retired copy keeps its next-pass time unless a newer copy has set a later one.
- **Planner start delay (M):** the queue was non-empty at 20:09:29 and the pass started at 20:13:39 (4.2 min); due at 21:45:24 and started 21:50:25 (5.0 min). In between the Director dispatched jobs (5 sends, 24 vehicle requests, 1 bus check). The planner starts only when `spare()` (request budget, class `plan` 210 requests per minute and 20 s quiet after a 429) allows; job requests are unlimited and use the same window, so a busy dispatch phase starves it (hypothesis H: not yet shown which test held it). Not changed: it protects the server limit. Proposed: log the reason when the planner is skipped; if it is the budget, reserve a share of the window for queued focused work.
- **Development time (M, command parameters of the Mill 5 task):** wall 110.7 min; background sleeps 66.6 min (7 timers) with no work during them; tools 19.6 min. Several timers outlived their events (route 142 was set 20:42:30; looked at 21:02:52). Replaced by `tools/wait-for.js`, which returns at the journal event, and by working on code while a pass runs.

## What the memo rollout taught (Dec 20, 22:00-22:12)
Three defects reached the live Director although 275 tests passed, all in code that read the snapshot inside a closure and was not itself under test: (1) the memo key was null for every route that ends at a buyer (the buyer is no building), so 0 of 30 memos were saved (M: routeSeen showed 13 old, 0 new after an 11.5 min full pass); (2) a refactor left `live` undefined, which aborted the whole full pass at its first building ("Routes: live is not defined", 22:07:49, M); (3) a retired script copy dropped the next-pass time. Rule adopted: anything that gathers inputs from the snapshot is a pure function with its inputs passed in (`memoInputs`), tested with a realistic route that ends at a buyer. A format change that makes every old memo unusable costs one full pass of about 11.5 min instead of 2.5-3.6 min (M).

## Memo dependency audit by decision path (Dec 21, from the code after d566131)
The memo skips `fixRoute` / `fixLoop` for one building in a full pass (`routesPass`, the `memoValid` check). Those two decide: which buyer a product goes to, which stops a route has, how many rigs it needs (`wants`), which trucks are Reserved (`reserve`) and which buyers are used (`taken`). What each input does on that path:

| Input | Origin | Enters the decision at | In the key? | Invalidates | Scope |
|---|---|---|---|---|---|
| Building identity, level, state, skill points, recipe | buildings snapshot | `buildingSig` of the building and of every stop/supplied factory | yes (`k`) | exact change | only buildings on this decision (own stops or planned supply) |
| Real production rate | `rates` store (building page) | `transportNeed`, supply and rig sizing | yes, exact `perHour` | exact | same |
| Planned supply (which factories this producer must feed) | `allot(fed...)`, i.e. other buildings' decisions earlier in the pass | `supply` argument | yes (names) | a factory newly (un)fed re-opens its producer | only that producer (Farm 5 when Mill 5 is fed) |
| Buyers taken by earlier routes this pass | `taken` | buyer choice | yes (sorted names) | a new route using a buyer re-opens later buildings | later buildings in the pass only |
| Route (vehicles, paused, lap) | routes snapshot | `fixRoute` stops/rig count | yes | exact | own route |
| Collection flows / haul capacity | `routeFlows`, `transportNeed` | rig count | yes (`known, haul, made`) | exact | own building |
| Truck model, capacity, goods compatibility | vehicles in depot snapshots | `transportNeed`, `rigOf` | via haul and the idle-hauler list | change of haul | own building; RIGS sizes pinned to `sizeOf` by a test |
| Idle trucks and trailers, free slots, trailer room | depot snapshots | whether a rig can be added | yes (`idleHaulers` of the rig kind, per-depot free/trailerRoom/idleTrailers) | a free slot or idle truck of this kind appearing | every memo of that rig kind (intended: they compete for it) |
| Output and input prices | `best` (price book), `paid` (own last stop) | buyer value, chain value | yes, `p`, tolerance 2 % per price | beyond 2 % either way, price appearing/vanishing | buildings that use that good |
| Cash and loan room | company snapshot | purchases only (after the loop, from `wants`) | no, by design | a look is saved only when it asked for nothing (`wants.length === wants0`) | n/a |
| Buyer demand, free capacity, buyer list membership | probes (3 h cache) | buyer choice | only through the price | **gap** | up to 3 h (routeMs) |
| Distances | static | buyer choice | no | cannot change | n/a |
| Reserved-truck map of earlier buildings | `reserve` | a memo hit replays its own `reserve` | own route's vehicle numbers are in the key | n/a | own route |

Tests (`test/world.test.js`): relevant change invalidates (rate, level, skills, lap, capacity, shape, supply, taken, idle rigs, trailer room, prices beyond 2 %), unrelated change does not (other depot kind, other building, price inside 2 %, 1.01 cubed), reload round trip, both expiry clocks (3 h served, 1 h not served), key built for a route that ends at a buyer.

**Remaining gaps, not closable from the repository (U):** (1) buyer demand/capacity and a *new* buyer that is not cheaper by price are invisible until the 3 h expiry or a probe refresh; the loss is bounded by one route's decision for at most 3 h; (2) a price that moves in steps of under 2 % each time cannot accumulate because the stored value is the decision-time value, but a decision made within 2 % of its threshold may stand until expiry; (3) whether the game changes route statistics the planner reads indirectly (`lapSec` is read from the route page) is not verifiable offline. Verified live: not yet, because no full pass has finished since the key was repaired (the PC was off from 22:12 to 07:14).

## Scheduling root cause (Dec 21, journal 21:45-21:50 and 22:12)
Measured, journal 21:45:24 (Director on) to 21:50:25 (Routes: checking): skills (2 s), service (7 s), jobs with 4-10 s vehicle answers and 2 sends (≈2.5 min), a **bus check 21:47:29-21:48:33 (1.1 min)** that ran before the queued focused pass because the step order was jobs, bus, focused, full, then jobs again for ≈1.9 min until the request budget allowed the planner. At 22:12:19 the new log line says: "request budget full for 27 s", and 22 s later a jobs turn ran again. So the delay is the sum of start-of-step chores, one bus check and the budget; jobs do not "block" the planner, but every step begins with a jobs turn that adds requests to the very window the planner is then measured against (C). Fix made: the focused pass now runs before the bus check (removes the 1.1 min component, M). Not changed: the shared budget itself (protects the server limit). Unknown (U): how often the budget alone holds a due pass; the "planner waits" lines will count it (at most one per 5 min). Checked and fine: a queued focused pass is not postponed by a full pass (the full pass takes the whole queue and clears it), the queue is persisted, a stopped copy keeps its due time (`dueToKeep`).

## route-delta (Dec 21)
Real ledger rows are `[route, bus flag, all-time profit, all-time costs]` (my first version assumed the wrong layout in its test fixture; fixed). It reports the booked difference between the first and last sample after the start, flags windows under 8 h (no per-hour figure), routes new in the latest sample (per-hour only with a given creation time), changes inside the window, replaced routes (falling totals). It says in every output that this is not incremental profitability. What the data can establish today (M): Route 137 booked EUR 1,527 profit and EUR 162 costs between 09:24 and 19:17, all of it before the Mill 5 change; Route 142 is not in either sample. **No baseline or post-change figure exists yet**; the ledger needs a sample after about 22:17, and the PC was off then.

## First post-change reading of Routes 137 / 142 (Dec 21, 07:21 sample; M unless marked)
Window 19:17 (Dec 20) to 07:21: 12.07 h; the Director ran until 22:12, the game ran the routes through the night alone. Route 142 was created 20:42, so it covers about 10.65 h.
- Route 142 (Mill 5 flour to Dortmund): revenue 5,434.14 = Mill 5 sales exactly (flour is the only thing Mill 5 sells), costs 261.77, profit 5,172.37. Booked per observed hour 486, **not a daily figure**: the window includes start-up and a night; no second window yet.
- Route 137 (grain to Mill 5, a supply stop, no sale): profit 1,526.95 to 1,454.82 (net **fell** 72), costs 161.75 to 515.33. The first version of `route-delta` called this "replaced" because profit fell: wrong, profit is net and costs only grow (fixed, tested).
- Farm 5 sales +281, costs +484; Mill 5 production costs 515.73.
- Booked in the chain over the window: 5,434 - 262 - 516 - 354 (route 137 costs) + 281 - 484 + (route 137 sales share unknown) is about +4.1k to +4.4k. **Baseline (E):** before the change Route 137 booked 1,527 profit in 9.9 h (about 155 per hour), so the same trucks on raw grain would have booked about 1.9k in 12 h; the incremental contribution is then about 2.2k to 2.5k in 12 h. It rests on that single earlier window, on the assumption that raw-grain sales continue at the same rate, and ignores what the two trucks could earn elsewhere (U). It is consistent with the earlier estimate of 5-6k a day (E) but does not confirm it.
- Unknown (U): what `received 4320` on Mill 5 counts (units unclear), whether the Cityliner on Route 142 is fully used.

## Dependency gaps re-examined, request budget, and a recovery gap (Dec 21, 07:20-07:30)
**Gap 1, buyer demand and new buyers (C, from code).** The planner reads buyers only through the editor's buyer list (`probeBuyers`), cached per building for 3 h (`REUSE.pageMs`), up to 12 h when the lookup budget is empty. Demand reaches the decision only as the price shown ("demand today 98 %" scales the price); the list's free capacity (`free`) is used only by the 30-minute WATCH feature, not by `fixRoute`. So the memo cannot be staler than its buyer data, which is the real limit; a new buyer appears only when the probe is refreshed. A memo saved from a 12-hour-old list can live 3 h more (at most 15 h, E); the stake is a price difference below the switch threshold (`worthSwitching`: at least 5 % and EUR 200 a day), so the loss per stale decision is bounded by 5 % of one route's turnover, below the cost of an extra editor lookup that blocks dispatch. No change.
**Gap 2, prices within 2 % (C).** The tolerance (2 %) is below the switch threshold (5 %), measured from the decision-time value. A decision stands only while no price moved more than 2 % in either direction; the worst case is a decision 2 % from a 5 % threshold, which the 3 h expiry ends. No change.
**Request budget (M, 3 holds so far).** 22:12:19 (27 s), 07:22:10 (3 s), 07:23:08 (23 s). The two morning holds sat next to a game reload: after every night-route repair `freshPage()` reloads the game because the Routes list is stale after a Save (a design from Dec 17). A reload refills the 60 s request window. Not enough evidence to change the budget; the cause here was the repeated reloads, see next.
**Recovery gap (M, found Dec 21).** The journal line "23 part(s) of the history restored from the backup" at 07:18:04 proves the browser's storage was empty after the PC restart. Only the keys in `HISTORY.keys` come back. Six keys that matter were not in it: `switched` (6 h hold on changed routes), `seenPrices` (prices own routes are paid, used to value inputs no buyer list names, e.g. grain at Farm 5), `rigsBought` (daily purchase count), `svcSkip`, `repaired` (3 h pause between repairs of a night route: without it each night route was repaired again at once, each time with a game reload: 94 at 07:22, 107 at 07:23, ...), `reservedOk`. All six are now mirrored with merge rules and tests (`489ee29`). `routeSeen` stays unmirrored on purpose (derived, safe to re-evaluate). Remaining unmirrored state is time-bound (`follow`, `offers`) or derivable.
