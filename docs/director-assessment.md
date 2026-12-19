# Director: strategic assessment (Dec 19 2026, 21:15, script v0.40.1)

Labels: **[seen]** observed live today, **[code]** read in the repository, **[inferred]**, **[unknown]**.

## 1. Current architecture
- One userscript, about 4,300 lines [code]. Pure decision functions (tested, 199 tests) and UI "executors" that click the game's own pages.
- Functions: jobs, recurring (night routes), bus, routes (goods), advisor (skills), and the Director loop on top: observe -> findings -> wake a fixer.
- Since v0.39/0.40: capital (vehicles, depot upgrades, bus assignment) and moving misplaced buildings.
- Snapshot: reads the answers the page itself loads (company, buildings, skills, stops fresh every few seconds; depots and routes only when the page loads them) [seen].
- Gate: one pacing rule in front of page changes. Guards: `forbidden()`, `allowedBuy()`, narrow extra predicates.
- Runs in the built-in browser through `tools/keep-running.js`; stops when the app closes.

## 2. Autonomy today
Automatic: jobs, night routes, goods routes and rigs, bus lines, skills in the plan, depot vehicles and upgrades, moving simple buildings, supply repair.

Still manual, and why:
| Decision | Why |
|---|---|
| Constructing new buildings, bus stops, depots | No code; no model of what a new one would earn |
| Replacing weak vehicles | No per-vehicle earnings in the script |
| Rewiring multi-stop hubs; moving them | Routes cannot be captured and rebuilt faithfully |
| Recipes that need a new chain (milk for Dairy 1) | Only reported |
| Skills outside the plan (19 production, 4 depot, 2 HQ points free [seen]) | Fixed list, no valuation |
| Warehouses, projects, alliance works, market, landmarks | Not modelled at all |
| Fixing a new failure | Needs a Claude session |
| Keeping it running | App and browser pane must stay open |

## 3. Measured weaknesses
1. **No lasting memory.** The journal holds 500 lines = 30 minutes, half of them `Gate:` noise [seen]. Director timers lived in memory, so every reload re-ran the capital and move passes [code, seen].
2. **Reload storm.** The night-route code reloads the whole game after every route it creates or repairs (68 reloads since the runner started) [code, seen]. Reason: the Routes list is incomplete until reload, although `/api/routes` already carries it.
3. **Requests.** 440 of 5,664 refused in 30 minutes (7.8 %), about 190 requests a minute [seen].
4. **No feedback.** The game records revenue, costs, profit, empty km, utilisation and investment per vehicle (also per route, depot, building, contract: `/play/fleet`) and daily profit and loss (`/play/pnl`) [seen]. The script reads none of it, so every payback figure in the code is an estimate.
5. **Local decisions.** Jobs, night routes, goods routes and capital each claim trucks by their own rules (Reserved flag, idle count). No common price for a truck hour [code].
6. **Stale data after own actions** can trigger a repeat (Farm 5 was tried again after it had moved) [seen].

Live context [seen]: income Dec 19 so far EUR 570K (contracts 274K, fares 166K, goods 130K), operating costs 111K. Goods sales grew from 11K to 130K a day in a week. 81 freight vehicles: 56 on routes, 27 reserved.

## 4. Ranked opportunities
Income effect is a judgement (high/medium/low), not a measurement.

| # | Improvement | Income | Less manual | Decisions | Speed / 429 | Effort | Needs |
|---|---|---|---|---|---|---|---|
| 1 | Persistent operations memory: timers, action ledger, events | low now, enables 3-7 | medium | high | medium | small | - |
| 2 | Route list from the snapshot, reload only when truly needed | medium | low | low | **very high** | medium | - |
| 3 | Outcome measurement: read Fleet tables and P&L rarely, score every vehicle, route, building, past action | high | high | **very high** | - | medium | 1 |
| 4 | Fleet allocator: one value per truck hour; jobs, routes, contracts and purchases compete on it; replace weak vehicles | **very high** | high | high | - | large | 3 |
| 5 | Production flow model: rates, stock, transport capacity, demand per chain; finds the true bottleneck | high | high | high | - | large | 3 |
| 6 | Development planner: construct, place, upgrade by expected return | high | high | medium | - | large | 4, 5 |
| 7 | Skill and bus valuation from measured results | medium | medium | medium | - | medium | 3 |
| 8 | Transaction layer for multi-step actions (intend, do, verify, resume) | low | high | medium | medium | medium | 1 |

## 5. Target architecture
Extend what exists; no rewrite. The executors work and are guarded; what is missing is the layer between them.

```mermaid
flowchart LR
  G[Game pages and own API answers] --> O[Observe: snapshot + rare statistics reads]
  O --> W[World model: entities, links, age of each fact]
  W --> P[Planners: fleet, chains, capital, development]
  P --> A[Arbiter: one EUR/hour score, resource claims, conflicts]
  A --> Q[Action queue: intent, cost, expected gain]
  Q --> E[Executors: existing UI functions behind guards]
  E --> V[Verify against fresh data]
  V --> L[(Ledger: predicted vs measured)]
  L --> P
  V --> W
```

Method: deterministic scoring with a greedy allocator and a simple flow model. No external solver, no AI at run time: the problem is about 100 vehicles and 30 buildings, contract offers are random (a long optimal plan would expire), and every decision must be testable and explainable.

## 6. Roadmap
- **M1 Remember and verify:** slice 1 (below); then route list from the snapshot (ends the reload storm).
- **M2 Measure:** statistics reader (at most every few hours), results per vehicle/route/building, check of each past action.
- **M3 Allocate:** truck-hour value, one claim list, replace weak vehicles, skills and buses on measured values.
- **M4 Understand chains:** flow model, bottleneck findings, hub rewiring through the action queue.
- **M5 Grow:** construct and place new buildings and stops by expected return.
- **M6 Independence:** run in the user's own browser (Tampermonkey), self-checks, health report.

## 7. First slice: persistent operations memory
Why first: without it nothing can be measured or learned, and it removes a proven source of repeated work after reloads. Route-list work (2) saves more requests but improves no decision, so it follows directly.

Slice 1 (small, no new game actions, no new requests):
- Director timers survive reloads.
- `Gate:` lines no longer fill the journal.
- Every economic action is recorded (`__plaAdvisor.actions()`).
- A building that was moved is never tried again from stale data.

## Not verified
Warehouses, projects, alliance, market and licence mechanics; the statistics tables' period and filters; how demand for contract offers varies by hour; whether building new pays back at current prices.

## Update Dec 19 22:10 (v0.43.2)
- M1: reload skipping works only partly (1 skipped, 4 needed): after a change the on-screen Routes list really lags the list the game sends [seen: route missing on screen 12 s after it was sent]. Removing the rest means judging night routes from the sent list instead of the screen.
- Found and fixed: production buildings sat behind a folded heading, so the goods planner had seen none. Its first full pass is long and opens the route editor often (refusals up to 14 %); jobs now run between buildings.
- M2 step 1 live: 113 vehicles measured over 7 days. Caveat: a truck that only supplies our own buildings books no revenue, so a negative result there is not by itself a loss. Deciding on these numbers needs value per route/chain, not per truck.
- Seen [7 days, middle vehicle per model]: Kiesel 50,751, Gelenkbus 19,378, Stadtbus 15,840, Cityliner Frost 14,927, Cityliner 8,598, Schwerzug 7,684, Zugpferd 7,219 (EUR).
