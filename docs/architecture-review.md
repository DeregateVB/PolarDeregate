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
