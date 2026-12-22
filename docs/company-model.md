# The whole company as one system (report only)

`tools/company-planner.js` compares complete operating configurations: recipes, skills, levels, routes, trucks, new buildings. `tools/company-report.js` prints the result from saved data. Nothing here is in the userscript, touches the game or buys anything. `forbidden()` and `allowedBuy()` are untouched.

    node tools/company-report.js <capture.json> <history.json> <trees.json ...>      about 30 s, three workers

First result: docs/company-report-2026-12-22.md. M measured, C calculated, E estimated, U unknown.

## 1. How the parts of the company depend on each other
**Recipes** (M, the game's own type list; amounts at level 1 without skills)
| Building | From the start | By a skill |
|---|---|---|
| Quarry | 10 gravel / 20 min | sand 10 / 20 min (Sand screening), mix 6 gravel + 4 sand / 25 min (Mixed face), 16 gravel / 30 min (Deep face), limestone 10 / 20 min (Limestone face) |
| Farm | 20 grain / 30 min | milk 15 / 25 min (Dairy herd) |
| Concrete plant | 6 gravel + 4 sand -> 10 concrete / 25 min | bulk mix: double amounts / 41:40 min (Big mixer), 8 gravel + 4 sand + 4 cement -> 20 concrete / 33:20 min (Cement binder) |
| Mill, dairy, sawmill, cement works, forestry | one recipe each | none |

- A level multiplies input, output and cost of a cycle. Skills change cycle time, output, input, cycle cost, upkeep, loading time and store. The game shows a cap for each.
- Switching a recipe is free: one button, the running cycle finishes first (M, docs/game-knowledge.md). No waiting time was seen (M, one switch). Learned skills stay.
- One building makes one recipe at a time. Old goods stay in the store.
- **Input:** each input has its own store. A full store of one input takes no more, even while the other is missing (M, plants 2 and 4: 200 of 200 gravel, no sand).
- **Output:** a full store stops the building (M, `output_full`).
- **Buyers:** 240-600 t or pallets of room, refilled by a fixed amount an hour. The amount was the same at every site read: concrete 36, flour 30, timber 60, cement 24 (M, 13 readings).
- **Trucks:** the trailer decides the cargo. Bulk needs a tipper, liquid a tank trailer, refrigerated a reefer. The depot must park the class and have trailer room. A truck drives its loop whether it finds goods or not.
- **Drivers:** the game data names none, so they limit nothing.

## 2. Code that is reused
| Need | Already there |
|---|---|
| Reading the game's answers | `PARSE.world`, `PARSE.skillTree`, `readWorld` |
| Skills | `PLAN.skillPaths`, `PLAN.withSkills` |
| Cargo and trailers | `PLAN.learnCargo`, `PLAN.sizeOf`, the game's cargo list |
| Lap times | `lapModel` (fitted to our own simple routes, mean error 15 %) |
| Prices, buyers, truck earnings, loan rate | `inputOf` in tools/expansion-report.js |

Not reused for the flows: `PLAN.materials` (the live ledger). It asks "is there spare input for one more factory" and protects existing uses. The new flow model asks "what does the whole company earn". Both must agree on simple chains; Concrete plants 2-4 and Cement works 2 do.

Gaps found: the live evaluator never compares recipes across a chain, never changes a route together with a level, and has no rig for milk and dairy products.

## 3. The model
| Layer | What it does |
|---|---|
| A. World | buildings, recipes, skills, routes stop by stop, trucks, buyers. Works under way count as finished. Data over 24 h old or of unknown age is named |
| Flow | a steady hour of the company: makers -> trucks -> factories -> buyers. Each route is driven stop by stop until its load repeats. Loads left over block room, as in the game |
| B. Changes | other recipe, skill + recipe, level, stop goods, dead stops out, one more factory on a route, product taken along, new route, truck added or taken off, new building, and "connect" (all roads a building lacks as one step) |
| C. Allocation | every good, buyer and truck is given out once. Several routes at one source or buyer get equal shares; what one cannot use goes to the others. No first come, first served, and no "existing first" |
| D. Value | sales - cycle costs - driving - upkeep - what the truck or slot earns today - loan interest, always against the same baseline. What a change takes from another use is in it automatically |
| E. Advice | text only |

- **Time:** a gain that comes later is discounted with the loan rate (1.5 % a day), the only price of time we know. No payback limit.
- **Driving** counts the running cost per km times 1.71, because maintenance, service and repairs came to 71 % of it yesterday (M).
- **Packages:** from each start the search adds the step that helps most, up to 4 steps, keeping 3 alternatives. A start may lose money alone. It looks at what was changed and at neighbours that now run worse. It is a search with limits: a better package can exist.
- **One plan:** the best package is applied, all others are judged again in the changed company, and those whose truck is gone are worked out anew.
- **States:** "better" = nothing assumed; "unresolved" = the figure rests on something named; "worse".
- No rule for single building types: a type the code has never seen is planned from its recipes (tested).

**Check against reality:** calculated sales EUR 296,332 a day with all works finished; booked goods sales yesterday EUR 242,590 (M). The buildings it finds standing are the ones the game shows as standing.

## 4. Tests
`test/company-planner.test.js`, 14 tests: recipes, skill unlocks, changes that need transport, upgrades with a truck bottleneck, one route for several factories, two routes for one truck, shared input, shared buyers, wrong depot or trailer, works under way, a package that pays only with its roads, an upgrade that loses once its truck is priced, unknown and old data, an unknown building type, order (12 shuffles of the full search). Outside the suite: 40 shuffles of the real company, each with all single changes.

## 5. Not known yet
1. What a buyer takes of a good we do not bring yet (gravel, sand and limestone were never read).
2. Whether a price falls when more is sold at one site. Prices move with "demand today".
3. Whether a mixed quarry stops when only one of its two goods is full. The model says yes, the cautious case.
4. What one more or one fewer contract truck really changes. The model uses the truck's average, which is too high while trucks stand idle: 7-23 were free at every look from 15:59 to 17:02 (M).
5. Prices of tank trailer (E, 7,000), reefer (E, 8,700) and their running costs.
6. Lap times of new routes: 15 % mean error, longer routes are overestimated.
7. Whether a night-route truck can also drive a day loop.
8. Exact place and land price of a new building.

## 6. Roadmap
| Step | Needs | Why |
|---|---|---|
| 1. Try one route package by hand and measure 24 h against the forecast | the user's yes | proves or corrects the model before anything is automated |
| 2. Read the open buyers (gravel, sand, limestone) and prices | step 1's sites | turns "unresolved" into "better" or "worse" |
| 3. Marginal value of a contract truck from the job log | 2-3 days of samples | the largest uncertainty in every truck decision |
| 4. Bring the flow model into the script, report only, once a day | 1-3, under 1 s of computing per step | live data instead of captures |
| 5. Plans as one record: steps, state, how to undo each | 4 | an interrupted plan can be continued or taken back |
| 6. Carry out free, reversible steps (recipe, stop goods) with a permission of its own | 5, the user's yes | no money at risk |
| 7. Steps that cost money, inside the existing buying guard | 6 | last |
