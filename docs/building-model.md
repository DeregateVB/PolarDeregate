# Production buildings and skills: one model (v0.58.0)

No code knows a building type by name. Everything comes from what the game page itself loads.

## Data
| What | Source |
|---|---|
| type, level, next level (batch, upkeep, cost, minutes), recipe, stock, stall, move window | `/api/production-buildings`, `PARSE.world('buildings')` |
| real speed, units and cost a cycle | `cycleTerms` of the same answer (`terms`) |
| cargo of each good, land a type needs, how many are allowed | `types[]` of the same answer |
| skill tree | `/api/production-buildings/ID/skills`, loaded when the skill page opens, `PARSE.skillTree`, kept in `trees` |

Facts measured Dec 22: value = batched x (1 +- modifier / 10,000), exact for 30 of 30 buildings; the modifiers are the sum of the learned nodes minus drawbacks, exact for 9 of 9 trees. `upkeepCentsPerDay` is shown **before** skills. Caps: cycle time, yield, input saving, upkeep 30 %, running cost and handling 40 %, storage 50 %. Resetting costs EUR 3,000 a point.

## Evaluation
An investment is the same building afterwards: `upgraded(b)` or `withSkills(b, steps)`. `upgradeLook` judges both with one function: what leaves the building before and after, held back by its speed, each input, the trucks in and out, the next factory and the buyer; plus running cost and upkeep. `upgradeQueue` ranks everything and assumes each step done before judging the next, so nothing is given out twice. Skills cost no money, so they come first, by EUR a day per point.

## Skills
- `EFFECTS` is the only table: effect type -> which figure it changes. It is per **effect**, not per building.
- Not priced (known, no EUR value can be derived): handling time, storage, recipe unlocks. They are learned only on the way to something that earns.
- Put off and reported: unknown effect, missing limit, incomplete entry, unknown branch, requirement or lock. A tree that cannot be read at all blocks its skills, not the level upgrade.
- An open branch (High output / Lean) stays the user's choice; the report names its gain.

## When the game adds something
- New building type or tree: nothing to do. New cargo: not carried until `CARGO_RIG` names a rig. New effect type: reported; add one line to `EFFECTS` once its meaning is known.

## One ledger for materials (v0.58.2)
Question: may this building count on more of a good? `PLAN.materials(input, good).to(key)` answers for everybody.

| Who asks | Before | Now |
|---|---|---|
| `upgradeLook`: levels, skills, producer + factory pairs, and so `upgradeQueue` and `capitalPlan` | takers on the same route only | ledger |
| `trialChecks` | never asked | ledger, with the trial's source added |
| Expansion planner | own copy plus an extra check | ledger |
| Goods planner `allot` | each route started with the full source | remembers what the source gave away |
| `recipeSwitch` | whole company, without what is being built | also counts that |
| `feedPairs`, `rawToChain` | one producer, one factory | unchanged, cannot promise twice |
| `chains`, `surplusNotes` | company totals, promise nothing | `surplusNotes` ignores unfinished producers |

Rules
- All other factories come first with their full need. Order plays no part: a factory with two suppliers moves to the other one if that frees goods.
- Demand counts on any route, also paused or without a fitting truck. Supply needs a route that runs.
- Works under way count on both sides with their new batch (v0.57.1). A new building takes from the start and supplies only when finished. Planned steps are in the list of buildings, so the next step sees them.
- Unknown demand or supply near the same sources: "unknown". The same for data older than `UPGRADE.dataMin` (60 min), for a route list from before our own last route change, and for a building read twice with different figures.
- Supply is judged stop by stop: the good must be loaded at the source and unloaded at the factory. A route that only passes by reserves the factory's need but brings nothing (Route 67, Concrete plant 2).
- An upgrade that was bought but is not in the list yet counts from its purchase record.
- Records are sorted first (buildings by key, routes by number, ties by name), so their order never changes an answer. Tested with 720 shuffles of made-up networks in the suite, and with 300 shuffles of the real company outside it.

**Priority: existing production first.** This is a rule of protection, not a statement of value. It is the same for every building judged: the others get their full need, then it gets the rest. In a shortage between existing factories, those with the fewest suppliers come first, then by name; value plays no part. So a weak old use can hold back a better new one. Raw sales are the exception: they give way, and their price is taken off the gain. `PLAN.rivals(input, good)` shows what a unit earns in each factory, so such a case is seen; nothing acts on it. Moving a unit from one factory to another means changing routes, and needs the gain compared with what stops there.

**Freshness.** Before investments are judged, `freshLedger` logs the age of both lists. If too old, the route list is read once, only when the shared request budget (`budgetWait`, class "plan") has room, and not again for `UPGRADE.retryMin` (30 min). If it fails, everything stays "unknown".
- The room of a buyer or taker (`exitOf`) is still worked out separately. It counts every supplier in full, so it can only be too careful.

Limits: the ledger works with hourly rates. It does not know the order in which trucks load, or whether a route brings its share evenly; the trucks are checked separately (`feedSpare`).
