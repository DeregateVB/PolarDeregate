<!-- Copy of claude/director-architecture-proposal-2026-12-19.md from the user's claude.ai project (export Dec 19 2026). The user approved the plan; the approvals and the slice status are recorded in docs/director.md and docs/director-state.md. -->

# Director architecture proposal (Dec 19 2026, v0.34.39 -> v0.37.0)

Status: PROPOSAL ONLY. No code, browser toggle or protected doc was touched. Based on reading `polarlogix-dispatch-advisor.user.js` at 14bb62a (3,427 lines), `CLAUDE.md`, `docs/roadmap.md`, `docs/playbook-big-tasks.md`. Nothing here was measured live; items marked (verify) are open.

## 1. Diagnosis: why four toggles hurt

The four toggles are NOT four concurrent loops. `loop()` (line ~3315) is one loop; `step()` (~3193) runs night -> bus (every 30 min) -> goods (every 60 min, 2 min after a rig purchase) -> watch -> jobs (every 15 s), all on one screen, guarded by `busy`. So 429 bursts do not come from parallelism. The friction comes from five structural facts:

1. **Every pass re-reads the world by navigating the UI.** `routesPass` opens every depot (`readDepotInfos`), every route editor (`stopsOf` per route), every building (`readBuilding`, `probeBuyers`); `busPass` opens every line editor. That is O(routes + depots + buildings + lines) page loads per pass, and the game prefetches linked pages (CLAUDE.md: Fleet list). The code comments at ROUTING.calm* record 100-300 HTTP 429 answers a minute during routes passes.
2. **Passive data is captured but barely used.** The fetch hook (~1306) already keeps `/api/depots` (`depotSnap`) and the 429 times (`hits429`), but routes still re-read depots through the UI. No snapshot of routes, production buildings, company or construction timers exists.
3. **Rate-limit handling is local.** `calm()` runs only inside `openEditor`; the stop-list wait has its own burst logic. Jobs, night and bus navigation are not budgeted, although `hits429` is global.
4. **Decisions are local and compete for the same trucks.** Jobs sends any idle, non-Reserved truck every 15 s; routes need idle rigs ("Routes need idle vehicles", CLAUDE.md). The only coordination is the Reserved flag, set per vehicle page. Nobody owns a ledger of "which vehicle belongs to what".
5. **Timers instead of events.** Hourly goods pass means a production wave (19:18 / 21:19 / 23:18) is noticed up to 60 min late; bus checks every 30 min.

The five manual bottlenecks in the handoff map to missing capabilities, not to toggles: rig matching by tractor model (`RIGS`/`rigOf`/`LOAD`), one refused save aborts the building (`soft()` turns Abort into a note, no next-depot retry), `planLines`/`createLine` ignore buses already on another line, no bus purchase, routes cannot change depot, `matches` too strict for stops, fixed `ROUTING.depotFirst = [4, 6]`.

## 2. Options compared

| | A. Director (one tick, priority queues) | B. Modules + coordinator + budget | C. Hybrid Manual/Auto with Next-Best-Action preview |
|---|---|---|---|
| Fixes duplicated reads, 429, truck competition | Yes: one snapshot, one budget, one ledger | Partly: budget and ledger bolted on, modules still decide alone | Only as far as A or B underneath |
| Hands-off goal | Best: nothing to toggle | Weak: still 4+ toggles, new modules add more | Good in Auto mode |
| Risk | High if rewritten at once (3.4k lines, 146 tests) | Low | Low |
| Shippable in slices | Only as strangler: keep executors, replace the brain | Yes | Yes |
| Autonomy safety | One place for caps, circuit breaker | Caps scattered per module | Preview builds trust |
| Conflict with rules | None | None | Preview vs "No dry runs" rule (CLAUDE.md, Dec 12) |

**Recommendation: A, built strangler-style, with C's mode switch as its first milestone and B's budget/ledger as its first slice.** Do not rewrite the UI executors (`fixRoute`, `fixLoop`, `topUp`, `buyRig`, `coupleTrailers`, `createLine`, `tuneLine`, `acceptRecurring` ...). They encode a lot of game-specific DOM knowledge. Replace only the brain (what to do and when) and the eyes (how state is read).

## 3. Target shape

```
fast lane (every ~15 s, as today)      slow lane (event-driven + fallback 30-60 min)
  sendWaiting, service, jobs             1 Snapshot  (passive /api captures, one UI refresh if stale)
  only on idle UNCLAIMED trucks          2 Ledger    (vehicle -> owner; depot slots/trailer spaces; cash)
                                         3 Planner   (pure: world -> ranked actions with cost, gain/day, payback, claims)
                                         4 Executor  (existing UI functions, one action at a time, isolated failures)
global Gate: request budget + shared 429 cool-down before ANY navigation
Timeline: known future events (construction ready, upgrade ready, stop ready) wake the slow lane
```

Planner priority (your A list): read state once -> allocate buses/routes -> dispatch idle trucks -> spend surplus cash (payback-ranked, 1-hour rule, EUR 20,000 floor, loan headroom counted).

## 4. New capabilities (exact)

1. **Trailer-aware rig identity.** A rig = tractor model + coupled trailer type (from `/api/depots` `trailers`). `rigOf(vehicle)` replaces tractor-name matching; wrong rigs (Routes 70/73: #100, #101) are detected and swapped for matching idle rigs.
2. **Fleet ledger + idle-rig reassignment.** Each vehicle has one owner: contracts, night route, goods route N, bus line N, free. Jobs only sees `free`. A route short of a rig claims an idle matching rig (after its current job), including from another depot's pool.
3. **Dynamic depot choice.** `rankDepots(world, rig, building)` replaces `ROUTING.depotFirst` and `goodsDepots`: idle matching rigs desc, then free slots/trailer spaces, then distance to the source. On a refused save the next depot is tried (classify failures: retry-later / try-next-depot / stop). Routes may be re-homed (delete + create via the existing `deleteRoute`/`makeRoute`, allowed for goods routes by CLAUDE.md).
4. **Wave handling.** Timeline reads ready times; at T-1 h stage rigs (a bought but unclaimed rig earns on contracts meanwhile), at T+0 run building -> rigs -> route -> Reserved.
5. **Bus fleet.** Buses ledger so lines never share buses (fixes Line 9/10 class of bug); buy buses into free bus-depot slots (shop link + `Buy for EUR x` already pass `allowedBuy`); split a line whose lap exceeds the interval or stop count nears `BUS.maxStops` 20; balance buses between lines by waiting/band data (mechanics of moving a bus between lines: verify).
6. **Upgrade planner.** Depot level, bus depot level, production level from `nextLevel` in the snapshot, ranked by payback against rig/bus uses.
7. **Surplus spender.** One allocator ranks stops, buses, rigs, upgrades by payback; generalises `mayBuy` (same constants) and adds a daily autonomy cap and a circuit breaker (N failed actions or falling income -> back to Observe).
8. **Looser stop matching.** Expected-price/distance check becomes a score with a "log and accept if unique" path (Quarry 2 Dornap case).

## 5. Fused / deprecated / replaced

- **Kept as executors, untouched:** `fixRoute`, `fixLoop`, `topUp`, `buyRig`, `coupleTrailers`, `reserveVehicles`, `createLine`, `addStops`, `tuneLine`, `acceptRecurring`, `pickBest`, `take`, `followUp`, `service`.
- **Kept as pure planner parts:** `chains`, `allot`, `shapeFor`, `rigGain`, `mayBuy`, `planNight`, `simulate`, `planLines`, `tune`, `recommend`, `PRICE`.
- **Fused:** `step()` + the four `set*` setters + four `*At` timers -> `Director.tick()` with two lanes. `routesPass` read half -> Snapshot; its decision half -> Planner. `watch()/advise()/renderAdvice` -> Next-Best-Action list.
- **Replaced:** `ROUTING.depotFirst`, `goodsDepots` -> `rankDepots`; tractor-only `RIGS`/`LOAD` lookups -> rig signature; `calm()` + stop-list burst logic -> global Gate; `readDepotInfos` UI walk -> Snapshot.
- **Deprecated:** the four buttons -> one master switch (Observe / Auto) plus per-domain mutes; localStorage keys `running*` stay readable for rollback.
- **Unchanged by design:** `forbidden()`, `allowedBuy()`, the Coin rule, Sell stays manual (swapping weak trucks = reassigning, not selling).

## 6. Decisions the proposal needs from the user

1. `forbidden()` blocks `Upgrade` and `Buy`. An upgrade planner can only click through a NEW narrow predicate (exact text + cost cap, same pattern as `allowedBuy`), leaving both existing functions byte-identical. Same for building bus stops/depots (CLAUDE.md: build only when asked). Needs an explicit yes, and a place to record it.
2. `CLAUDE.md` stays untouched as asked, but it still says "build/buy only when asked" and "four buttons". A future session reads it first. Proposal: new `docs/director.md` holds the autonomy permissions; one pointer line in CLAUDE.md is the only way a new session will see them.
3. Observe mode vs "No dry runs": Observe would only print the planner's pure output, no UI actions. Needs a yes that this is not a dry run in the CLAUDE.md sense.

## 7. Roadmap

**v0.35.0 - Eyes and brakes** (no new spending)
- 0.35.0 Snapshot: passively capture `/api/depots` (exists), `/api/routes`, `/api/production-buildings`, `/api/company`; record ages; `__plaAdvisor.world()`; fixtures from captured JSON; tests. Check first (verify) that the page polls these without us navigating. Exit: no extra requests, snapshot age logged.
- 0.35.1 Global Gate: one 429 cool-down and navigation budget in front of every navigation (jobs, night, bus, routes). Exit: 429 count per hour logged before/after.
- 0.35.2 Rig signature: trailer-aware `rigOf`; Routes 70/73 detected and swapped. Tests with fixtures of #100/#101.
- 0.35.3 Failure classes + `rankDepots` replacing `depotFirst`; next-depot retry on refused save. Tests on depot fixtures.
- 0.35.4 Bus exclusion: `planLines`/`createLine` skip buses on another line. Test: two-line fixture.

**v0.36.0 - Director (Observe, then Auto for rigs/routes)**
- 0.36.0 Ledger + pure `plan(world)` -> ranked actions; Next-Best-Action list in the advisor window; golden-snapshot tests.
- 0.36.1 Timeline: ready-time wake-ups replace hourly goods timer; wave staging.
- 0.36.2 `Director.tick()` with fast/slow lanes, master switch, per-action isolation, circuit breaker; four toggles become mutes.
- 0.36.3 Auto for rigs/routes: new building -> rigs -> route -> Reserved, idle-rig reassignment.

**v0.37.0 - Spender**
- 0.37.0 Bus: buy buses, split lines, balance (verify move mechanics).
- 0.37.1 Upgrade planner behind the new narrow gate (decision 1).
- 0.37.2 Surplus allocator + loan headroom + daily autonomy cap.
- 0.37.3 Retire legacy toggles, advisor window, update docs.

Each slice: pure logic first with fixtures + tests, then one live observation window, then commit/push `main` alone, no tags.

## 8. Open / not verified

- Which `/api/` answers the page polls without our navigation, and their age.
- Reason for the refused Farm 4 save at Depot 4 (journal line needed).
- How a bus moves between lines in the editor.
- Bodies of `fixRoute`/`fixLoop` (2666-2880) were not read line by line.
- The 146 tests were not run in this session.
