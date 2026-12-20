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
