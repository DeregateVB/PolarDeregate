# Lead briefing, Dec 22 2026, 17:35

For the lead engineer. Written from the code (v0.58.2, 6,577 lines), the docs, the git log and data read out of the running game at 17:28-17:33. Nothing in the game was changed for it.

**Labels.** LIVE = verified live. TESTED = tested only, never seen live. CODE = read in the code. ASSUMED = a calculation or estimate; it says which. UNKNOWN = nobody has looked. A label at a table's head holds for the whole table unless a cell says otherwise. Money is EUR; times are local. Line numbers are those of `polarlogix-dispatch-advisor.user.js` at v0.58.2.

**The five things to know first**
1. The company made 865,216 operating profit on Dec 21 (LIVE). Of five switches only **Jobs** is on. Recurring, Bus, Routes and Director are off, and so is every spending permission (LIVE).
2. It is **not autonomous**. It runs in a browser pane inside the Claude app. A PC restart, an app restart or a sign-out ends it, and only a Claude session brings it back (LIVE: happened at least three times since Dec 21).
3. Everything built since v0.54.8 except Jobs is unproven live: permissions, whole-chain skills, the material ledger, growth-first investing, operation records for purchases beyond six trucks.
4. 1,425,000 of building works are under way and finish between tonight and Dec 24. The wood ones need trucks and routes that nobody has planned to add (LIVE for the works, ASSUMED for the need: planner calculation).
5. The best next gains cost little: Recurring back on, the wood package, more small tippers, a cash reserve at midnight.

---

## 1. HISTORY

"Live" means it ran in the real game, not that its profit was proven. Source: CHANGELOG, git log, docs/director-state.md.

| Version | Date | What and why | Ran live? |
|---|---|---|---|
| 0.1-0.5 | Dec 12 | Jobs: picks the best offer, accepts, sends the truck. Contracts were the only income | LIVE |
| 0.6-0.7 | Dec 12 | Recurring contracts with night routes `PLA ...`; separate buttons. Earn while the PC is off | LIVE |
| 0.8-0.9 | Dec 12 | Bus button: edits lines, interval, stops | LIVE |
| 0.10-0.11 | Dec 12 | Bulk jobs with tippers; activity log | LIVE |
| 0.12-0.14 | Dec 12 | Advisor window: what to spend on next | LIVE, now hardly used |
| 0.15 | Dec 12 | Goods routes for production buildings | LIVE |
| 0.16-0.17 | Dec 12 | Truck service below 40 %; every button finds its own way home | LIVE |
| 0.18-0.24 | Dec 12-13 | Free night slots per truck, offer log, follow-up jobs, journal, "not running" detection | LIVE |
| 0.25-0.27 | Dec 13-14 | Advisor learns skill points; market listings added, then removed (they blocked storage) | LIVE |
| 0.28-0.29 | Dec 14 | Hand-made routes respected; one source shared between routes once | LIVE |
| 0.30-0.31 | Dec 16 | Routes buys rigs, couples trailers, sets Reserved; click pauses removed; learns shop models | LIVE |
| 0.32 | Dec 16-17 | Jobs reads the game's own vehicle answer; all truck types | LIVE |
| 0.33 | Dec 17 | Recurring rebuilt: all cargo kinds, repairs | LIVE |
| 0.34.0-0.34.39 | Dec 17-19 | 40 small fixes: buyer prices, half-drawn editors, bursts of refused requests (429), job cap 40 to 200 an hour, recurring minimums 600 a night and 450 a truck hour, bus lines of at most 20 stops | LIVE |
| 0.35 | Dec 19 | Passive snapshot of the game's own data (`world`), one Gate before page changes, trailer-aware rigs | LIVE |
| 0.36-0.37 | Dec 19 | Director: observe, start the right fixer, check. One button instead of four | LIVE |
| 0.38 | Dec 19 | Recipe switching, supply repair, fewer requests | Recipe switch LIVE; supply repair TESTED (no live use recorded) |
| 0.39-0.40 | Dec 19 | Buys vehicles for free slots, upgrades depots, moves misplaced buildings | LIVE. Moving was switched off again in 0.55 |
| 0.41-0.43 | Dec 19 | Lasting memory of actions; reads profit and loss and vehicle results; jobs run between planner steps | LIVE |
| 0.44 | Dec 19 | Shared request budget | LIVE |
| 0.45-0.46 | Dec 19 | Result per chain, route, building; allocation report | LIVE, report only |
| 0.47 | Dec 20 | Controlled one-truck route trial with a verdict | LIVE: route 121 judged "paid" |
| 0.48-0.49 | Dec 20 | History file outside the browser; results steer purchases | LIVE |
| 0.50-0.51 | Dec 20 | Planner plans with known prices; upgrades judged by real extra output | LIVE |
| 0.52-0.53 | Dec 20 | Borrows only a shortfall; protected night contracts; raw route beside an empty factory becomes a chain | LIVE |
| 0.54.0-0.54.8 | Dec 20-21 | Repayment, skill plans, focused passes, planner memo, safe deployment, starvation guards | LIVE. Later parts in one run on Dec 21 from 12:28 |
| 0.55 | Dec 21 | Operation records: an interrupted purchase or route edit is recorded and blocks repeats | LIVE for 6 purchases and 10 route edits on Dec 22; a real interruption was never tried |
| 0.56.0-0.56.1 | Dec 21-22 | Read-only check of open records and night contracts at start | LIVE |
| 0.56.2-0.56.3 | Dec 22 | Unknown idle count never buys; no night route for a contract that ends first | TESTED (code is deployed; the path has not run, Director and Recurring are off) |
| 0.57 | Dec 22 | Growth first: invest before repaying, no payback limits | TESTED |
| 0.58.0 | Dec 22 | One data-driven model for all buildings and skill trees | Loaded LIVE; learning TESTED on a fake page only |
| 0.58.1 | Dec 22 | Separate permissions for skills, investing, repaying, all off | Deployed, all off; spending under it TESTED |
| 0.58.2 | Dec 22 | One ledger for materials: a supplier's rest is promised once | Deployed 17:04; its planner paths TESTED |
| Tools | Dec 22 | Expansion planner, whole-company planner: offline, report only | Run on real data; first package in a live trial |

---

## 2. LIVE STATE (LIVE, 17:28-17:33, unless marked)

| Item | Value |
|---|---|
| Version | 0.58.2 |
| Switches | jobs ON; recurring, bus, routes, director OFF |
| Permissions | skills, invest, repay: all false |
| Where | Claude desktop app, built-in browser, tab "Imprint", game in a full-page frame (`tools/keep-running.js`) |
| Needs beside it | `tools/history-server.js` on 127.0.0.1:8765, started by a Claude session |
| Cash | 461,879 at 17:33 (433,229 at 17:10: +28,650 in 23 minutes, too short to scale up) |
| Loans | 2,108,499 open, read 15:10. Limit rule 50 % of company value + 5,000. Free room now: UNKNOWN |
| Interest | 1.5 % a day = 31,627 next midnight (ASSUMED: calculated) |
| Company | level 22, 5,693,954 XP, reputation 8,872, 233 coins |
| Refused requests (429) | 0 in the last hour |
| Open skill points | 206 production, 27 depot, 0 HQ |

**Fleet: 95 freight vehicles, 39 buses.** 11 freight vehicles free at 17:28, 16 at 17:33.
| Rig | All | On goods routes | On night routes | Neither |
|---|---|---|---|---|
| Cityliner (box, 15 pallets) | 35 | 6 | 14 | 15 |
| Cityliner Frost | 11 | 0 | 6 | 5 |
| Zugpferd + box trailer (33 pallets) | 14 | 0 | 5 | 9 |
| Zugpferd + tipper (27 t) | 14 | 12 | 0 | 2 |
| Kiesel (tipper, 10 t) | 8 | 5 | 0 | 3 |
| Schwerzug + low-loader (35 t) | 11 | 8 | 0 | 3 |
| Zugpferd + tanker (25 t) | 2 | 0 | 2 | 0 |

Night-route trucks also take day jobs. Below 40 % condition: #8 #16 #76 #77 #82 #113 #129 #130 #143; all except #143 drive goods loops. **27 of 39 buses are below 30 %.**

**Depots**
| Depot | Level | Used/slots | Trailer places |
|---|---|---|---|
| 1, 2, 3, 4, 5, 6, 7 | all 4 (top) | 14/14, 14/14, 13/13, 14/14, 14/14, 13/13, 13/13 | 8, 6, 5, 6, 6, 6, 4: all 41 in use |
| 8 (Essen) | 1, to level 2 at **21:06 today** | 0/6, then 0/8 | 0; parks vans and box trucks only |
| Bus 1, 2, 3 | all 4 (top) | 13/13 each | - |

Bus stops 79 of 230, 6,134 passengers waiting. Next depot and bus depot: company level 25.

**Buildings**
| Group | State at 17:28 |
|---|---|
| Quarries | 1 L2 mix; 2 L2 mix (trial); 3 L2 limestone; 4 L1 mix (trial, gravel store nearly full); 5 L1 gravel |
| Concrete plants | 1 L2 runs; **2 L1 stands, no sand**; 3 L1 runs; **4 L1 stands, no sand** |
| Cement works 1 | L1 runs |
| Farms 1-5 | L1, all run. Farms 1, 3, 4 have nearly full stores |
| Mills | 1, 3, 4, 5 L1 and 2 L2, all run |
| Forestries | 1, 3, 4 L1; 2 L2; all run |
| Sawmills | 1 L1 **stands, store full**; 2 L2 runs; 3 L1 **stands, no logs**; 4 L1 runs |
| Dairies 1, 2 | L1, **stand, no milk, never produced** |
| Warehouse 1 | empty |

**Works under way: 1,425,000, paid Dec 21**
| Building | To level | Ready | Cost |
|---|---|---|---|
| Concrete plant 3 | 2 | Dec 22 21:02 | 125,000 |
| Cement works 1 | 2 | Dec 22 22:24 | 140,000 |
| Forestry 1 | 2 | Dec 22 23:02 | 100,000 |
| Forestry 3 | 2 | Dec 23 06:15 | 100,000 |
| Sawmill 1 | 2 | Dec 23 09:45 | 120,000 |
| Forestry 4 | 2 | Dec 23 09:46 | 100,000 |
| Sawmill 3 | 2 | Dec 23 09:46 | 120,000 |
| Sawmill 4 | 2 | Dec 23 09:46 | 120,000 |
| Quarry 1 | 3 | Dec 24 21:47 | 250,000 |
| Quarry 2 | 3 | Dec 24 21:47 | 250,000 |
| Depot 8 | 2 | Dec 22 21:06 | 7,500, paid Dec 22 |

**Routes: 45 freight routes** = 25 goods routes with 31 trucks (23 of them loop without going home), 20 night routes (`PLA`), of which 101 and 146 are paused. Plus 4 bus lines: 7 (13 buses, every 2 min), 8 (13, 5 min), 9 (8, 7 min), 10 (5, 7 min).

**Night contracts: 18.** Required units times unit pay = **about 71,300 a day gross** if all is delivered (ASSUMED: calculated from the live list). The screen's "ends in" is the end of the daily *period*, not of the contract.
| Contract to | Period | A day | Delivered this period |
|---|---|---|---|
| Krefeld | 3/7 | 10,354 | all |
| Geesthacht | 6/7 | 9,661 | 0 of 21 |
| Hilden | 3/9 | 6,801 | all |
| Ehingen | 4/7 | 6,682 | 0 of 15 |
| **Herne** | **3/3, over in 2 h** | 5,635 | **0 of 18: will be short** (penalty half pay, about 2,800) |
| Düsseldorf | 6/12 | 5,312 | 0 of 40 |
| ARAL Essen | 9/10 | 4,556 | 0 of 98 t |
| Haan | 3/10 | 3,882 | all |
| Nettekoven | 3/8 | 2,867 | all |
| Schwelm | 3/4 | 2,811 | all |
| Bottrop | 11/12 | 2,441 | 0 of 75 |
| Mülheim | 3/9 | 2,068 | all |
| Stürzelberg | 6/11 | 1,776 | 0 of 65 |
| Rodt | 3/9 | 1,596 | all |
| Hagen | 9/9, over in 24 h | 1,422 | 0 of 43 |
| Wuppertal | 3/9 | 1,334 | all |
| Biesenbach | 3/10 | 1,188 | all |
| Marl | 3/4 | 903 | all |

Those at 0 with 14-24 h left are due tonight. Seven contracts worth about 27,400 a day end within about two days. **Recurring is off, so nothing replaces them.**

**Open operation record: one.** `route-1797922832867-8xpai`, Farm 4, Route 75, Dec 22 08:00. The game refused to add #172 because it was busy. It blocks route changes of Farm 4 only (CODE 143, 5913). It is harmless and needs `resolveOp`.

**Trials**
- Route 121 (one Schwerzug, Forestry 1 to Sawmill 1): judged "paid", chain 5,258 to 9,778 a day.
- **Concrete plants 2 and 3**, since 17:12. Record, data and rule: `docs/trials/concrete-plants-2-3.md`. One forecast: **+15,700 a day**. Keep at +7,850 or more with both plants running; roll back below 0 or if plant 2 has made under 20 t by 21:26. At 17:33 plant 2 still stood: no truck had brought sand yet. Checks 18:27, 21:26 and Dec 23 17:23; each saves its data to the repo. They live in this Claude session and die with it.

---

## 3. ARCHITECTURE

One file, one loop, one screen. `loop()` 6411 looks every second and calls `step()` 6235 about every 15 s. In a step, one thing runs after the other: recipes, skills, investment, supply repair, **jobs**, focused goods pass, bus, full goods pass, night, Advisor. A second timer runs only `directorTick()` 6169 every 5 s; it decides what is due and clicks nothing. (CODE)

Tests: 547, all pass (run today). They cover the pure decision functions. **No test drives the real page; clicking code is proven only by live runs.**

| Subsystem | Entry functions (line) | Trigger | Reads | Clicks | Tests | Known defects |
|---|---|---|---|---|---|---|
| Jobs | `jobsStep` 6308, `idleTrucks` 3242, `scan` 3421, `pickBest` 3448, `take` 6334, `dispatch` 3524, `sendWaiting` 3544, `followUp` 6368 | every step with Jobs on | offer list on screen, the game's vehicle answer per opened offer | open offer, Accept, tick trucks, Dispatch | answer, parse | 3 looks with mostly unreadable offers switch Jobs off for good. At most 8 offers read a look |
| Night (recurring) | `night` 4129, `nightPass` 4012, `judge` 554, `planNight` 466, `nightExpiry` 488, `acceptRecurring` 3976, `makeRoute` 3909, `repairRoute` 3941, `freshPage` 4001 | every step with Recurring on; a pass when contracts changed or after 10 min | contract list, route list, depots, route editor | Accept, create, edit, resume, delete `PLA` routes | night-expiry, matching, parse | Reloads the whole game when the route list on screen is incomplete (Dec 20: 23 reloads in 35 min in the saved journal). Off now |
| Bus | `bus` 4443, `busPass` 4388, `planLines` 674, `tune` 660, `createLine` 4270, `tuneLine` 4329 | every 30 min, or woken by the Director | line list, line editor, statistics, stops | edit line, stops, buses, interval | parse, world | Never moves buses between lines. **Never services a bus.** Builds no stops |
| Goods routes | `goods` 5989, `routesPass` 5815, `chains` 1002, `fixRoute` 5124, `fixLoop` 5266, `topUp` 5339, `buyRigs` 5770, `buyRig` 5643, `coupleTrailers` 5666, `repairSupplies` 5003 | every 60 min; focused when a building stalls | buildings, buyers, routes, prices | create, edit, delete goods routes, set Reserved, buy rigs (needs `invest`) | chain, buildings, waits, world, materials | A full pass takes 3-12 min. "Not a simple goods route" is left alone, which covers Routes 67, 68, 100. One failed check ("check by hand") switches Routes off for good |
| Recipes | `recipeSwitch` 1878, `switchRecipes` 4478 | Director finds a short good | buildings | "Make ... instead" | world | Looks at one good, not at the chain; does not change the route with it |
| Skills | `skillWork` 2423, `learnPlanned` 4777, `learnHere` 4798, `learnSkills` 4817, `act` 4916 | new points, new plan, investment look | skill trees | "Learn" (needs `skills`) | buildings, growth, permits | **Never run live in this form.** Depots and HQ still use a fixed list. No operation record |
| Investment | `investCapital` 5491, `capitalPlan` 2042, `upgradeQueue` 2369, `upgradeLook` 2228, `upgradeDepot` 5425, `readBuyers` 5476 | every 10 min, or 60,000 more cash; Director only | depots, buildings, results, bank | buy vehicle, upgrade (needs `invest`) | invest, growth, finance, idle-guard, permits | Knows no new buildings. A truck slot is worth a fixed 2,500 a day, whatever the truck. Box trucks only |
| Loans | `borrow` 5694, `repay` 5719, `repayStep` 5757, `repayPlan` 2006 | with investment | bank page | Borrow, Repay (needs `repay`) | repay, finance | Repayment waits 6 h without any worthwhile purchase, so it may rarely run. Keeps 6 h of costs, not the midnight bill |
| Service | `service` 3624, `servicePass` 3610, `serviceTruck` 3581 | every 10 min with Jobs on | depot lists | Service, Pay | parse | Limit 1,500: refuses every semi below 50 % (30 a point). Loop trucks never come home, so they are never serviced. Skips buses |
| History, records | `syncOnce` 6121, `mergeHistory` 2983, `opsBook` 128, `guarded` 162, `reconcile` 6080 | every 60 s; before each guarded action | local file through the history server | nothing | history, guards, reconcile, safety | **Without the server nothing is bought, moved or rewired** (CODE 128-160). The server does not start by itself |
| Request budget | `gate` 3743, `budgetWait` 1706, `room` 6281, `breathe` 6289 | before page changes and planner steps | times of requests and 429 answers | nothing | world, waits | Jobs has no limit; planners wait at 300 a minute. Skill pages ask for a tree about 43 times |
| Director | `directorTick` 6169, `observe` 3065, `direct` 3116 | every 5 s | the snapshot | nothing itself | world, waits | Two tries per problem, then "cannot fix yet" with nobody reading it |
| Results | `measure` 4673, `econReport` 2580, `judgeActions` 2650, `startTrial` 4593, `judgeTrial` 4648 | every 180 min, Director only | finance and statistics pages | page tabs only | econ, trial, route delta | **Off with the Director: the last measurement is from 07:43 today** |
| Allocation | `allocate` 2857 | on call | results, routes, usage | nothing | allocate | Report only |
| Offline planners | `tools/company-planner.js`, `tools/expansion-planner.js` | by hand | saved captures | nothing | company-planner 14, expansion 19 | See section 4 |

Guards: `forbidden()` 330 blocks Terminate, Sell, Buy, Upgrade, Re-roll, Demolish, Relocate and coins everywhere. Two narrow exceptions, `allowedBuy` 1117 and `allowedCapital` 1124, need the `invest` permission. (CODE)

**What decides alone instead of competing globally (CODE)**
- **Jobs** takes any free truck at once and ranks by profit per minute. It never asks if the truck would earn more on a route.
- **Night** accepts from its own thresholds (600 a night, 450 a truck hour, 2,500 a truck), not against jobs.
- **Goods routes** claim trucks by setting Reserved. A route keeps its truck even at 20 % fill.
- **Bus** optimises each line; lines never compete for buses.
- **Skills** for buildings are judged on earnings; for depots and HQ by a list.
- **Service** has a price limit, not a value.
- **Only investments compete with each other**, in `capitalPlan`, and only the kinds it knows.
- The one place that compares everything is the offline company planner. It cannot act.

---

## 4. PLANNERS

| | Expansion planner | Company planner |
|---|---|---|
| Question | Is one new building or depot worth it? | Which complete set-up of the company earns most? |
| Sees (CODE) | limits per level, spare material, buyers read, free truck time, build cost | the same plus recipes, skills, levels, every route stop by stop, trucks, buyer limits, what a change takes from others |
| Does | ranks candidates with evidence | searches packages of up to 4 steps, gives one plan, says what it rests on |
| Runtime | seconds | 27-30 s with three workers |
| Checked against reality | - | calculated goods sales 296,332 a day with all works finished; booked Dec 21: 242,590 |
| First live test | - | the concrete trial, running |

**Neither can do anything.** They run in Node on data a session copied out of the page. Missing for the script to carry out their packages:

| # | Missing | Why it blocks |
|---|---|---|
| 1 | The flow model inside the script, cut into pieces of under 1 s | 30 s would freeze the page and the jobs |
| 2 | A **plan record**: steps in order, state, how to undo each, what counts as broken | `opsBook` knows single actions (buy, route, trial, move). A half-done package can stop a factory: Route 67 alone would have cost 3,621 a day |
| 3 | A **route writer for any stop list** (several goods, "only", supply and sell) | `fixRoute` and `fixLoop` write only their own shapes. The trial's edits were made by hand |
| 4 | Recipe change by order of a plan | `switchRecipes` decides by itself, and may undo a plan's recipe |
| 5 | Protection of planned routes and recipes | with Routes or the Director on, the old logic may rewrite Routes 67 and 68 |
| 6 | A permission for free, reversible steps | today there are only skills, invest and repay |
| 7 | Reading buyers by plan: price, amount an hour, and price against volume | only some were read, by hand |
| 8 | A click path for new buildings (place, preview, price check, "Build") and for new bus stops | none exists; `forbidden()` and the two exceptions do not know the button |
| 9 | Selling a vehicle to free its slot | `forbidden()` blocks Sell; three of the four paying packages replace a truck |
| 10 | The real value of one more or one less contract truck | the model uses the average, too high while trucks stand idle |
| 11 | Check afterwards against the forecast, then keep or undo | `judgeTrial` does this for one route shape only |

Steps 2-6 would be enough for every package that costs nothing.

---

## 5. AUTONOMY GAPS: who had to step in, Dec 16-22

Sources: git log, director-state, service-log, trial record, saved journals. LIVE for the events; causes CODE unless marked.

| # | What a person or session did | Cause | Change that removes the need |
|---|---|---|---|
| 1 | Restarted everything after PC or app restarts and cleared browsers (stopped Dec 21 16:52, back 18:15; stopped Dec 21 18:43, back 22:59; PC restart Dec 22 14:18) | runs in the Claude pane; server and script start by hand | own browser profile with Tampermonkey, started with Windows, server as a start-up task; a watchdog that opens the page if the history file is older than 10 min |
| 2 | Signed in to the game | sessions end; the script cannot and must not log in | detect the login page, notify the user's phone; a lasting browser profile makes it rare |
| 3 | Deployed every version, set switches | copy comes from the checkout | Tampermonkey update from a release branch, start only after tests, automatic return to the last good version if no job was sent for 15 min |
| 4 | Restarted the Director after passes that starved jobs or planners (Dec 20-21) | one loop, long passes | fixed in 0.54; the real cure is planning from data without opening pages |
| 5 | Stopped wrong buying: 6 Cityliners with 33 trucks free (Dec 22 07:43) | empty browser read as "0 free" | fixed in 0.56.2 (TESTED) |
| 6 | Farm 4 record needs `resolveOp` | a refused save counts as unresolved for ever | close a record by itself when the game's data shows the old state for 30 min and nothing was paid |
| 7 | Paid the service of #38, #53, #102 (5,511) | limit of 1,500 against 30 a point | limit by value: pay if cheaper than the days of earnings lost |
| 8 | Found worn buses and loop trucks | bus service is left to the game; loop trucks never go home | midnight reserve; one lap through the depot for a loop truck below 40 % |
| 9 | Switched quarries and corrected Routes 67, 68, 73 (Dec 19, 20, 22) | recipe and route are decided apart; multi-good routes are "left alone" | plan record + general route writer (section 4) |
| 10 | Built Mill 5, plants, stops, depots | no building code | build step with preview and price check |
| 11 | Started ten upgrades for 1,425,000 (Dec 21) | the investment step was too careful or off | growth-first is built; needs its first live run with a limit |
| 12 | Took loans of 1,056,796 (Dec 21) | the user wanted growth | borrowing exists, only for a planned purchase |
| 13 | Bought rigs for Depot 7, swapped weak trucks | no selling; box trucks only | value per slot and rig, then sell and replace |
| 14 | Spent skill points by hand (Dec 16, 17, 21) | fixed lists | 0.58 model; needs a first live run on one building |
| 15 | Read seven buyers by hand | only read when an upgrade asks | routine reading, a few a day |
| 16 | Repaired night routes: duplicates, reload loops, wrong places (Dec 17-22) | route list on screen lags | judge from the game's sent list instead of the screen; then `freshPage` can go |
| 17 | Fixed wording and layout changes (route entries, folded lists, "names not readable") | the script reads text on the screen | read game data first, screen second; on failure pause only that part and try again hourly |
| 18 | Assigned buses, balanced lines, built stops | no comparison across lines | buses as slots in the same comparison |
| 19 | Decided what to do next, every time | results are not compared with forecasts by the script | section 9 |

---

## 6. FAILURE MODES over weeks alone

CODE unless marked. "Today" = with v0.58.2 as deployed.

| Event | What happens today | Verdict |
|---|---|---|
| PC or app restart | The script is gone. Routes, night routes, buses and factories go on in the game; one-off contracts (54 % of income) stop. Nobody is told | **Fatal.** LIVE |
| Same, in the user's browser with Tampermonkey | Loads with the page, switches are remembered (`load('running')`). Browser and page must open by themselves | Works by design; not used now, UNKNOWN for this version |
| Page reload | In-app: the harness puts the script back. Trial sampling ends | Good. LIVE |
| Logout | No code recognises it. On a login page outside `/play` the loop idles silently; inside, clicks fail and are retried after 30, 60, 300 s without end. After sign-in it goes on | **Silent stop** |
| Browser storage cleared | History comes back from the server. Permissions and switches do not: all off | Safe, but stands still. LIVE |
| History server down | Jobs and night go on. No purchase, route edit, move, trial or repayment | **Silent partial stop.** The operating guide says the opposite |
| Game wording or layout changes | Jobs: 3 unreadable looks, then switched off **for good**; the Director never switches it on again. Routes: a failed check switches it off for good. Bus and night: message, retry in 10 or 5 min | **Fatal for jobs or routes until someone looks** |
| 429 answers | Planners wait for quiet and for budget, jobs go on; a flood holds page changes up to 60 s | Good. LIVE: 0 an hour with Jobs only, hundreds an hour with everything on (Dec 19-22) |
| Empty cash at midnight | Script: purchases leave 20,000. Game books interest, upkeep, alliance share, then services it can pay for. About 50,000 was due before any service on Dec 22; at today's debt more | **Buses are not serviced** (ASSUMED cause: tonight, with 460,000, is the test). What the game does below zero: UNKNOWN |
| Worn vehicles | Below 40 % no job; serviced when home if at most 1,500. Semis refused, tried again every 6 h. Loop trucks run to breakdown. A repair lifts to about 30 %, so the next one follows | **Slow decay**: over weeks the semis drop out of jobs one by one |
| Contracts run out | Recurring on: replaced up to 16 a day, 4 a pass. Off: none. An ended contract leaves its route paused | With today's switches income falls by about 27,400 a day within two days (ASSUMED: calculated) |
| Contract cannot be delivered | Half pay for missing units. The planner avoids new cases since 0.56.3 | Herne tonight, about 2,800 |
| Full factory store | The building stops. Director: finds it, tries two fixes 45 min apart, then only logs | Weak. LIVE: Farms 3 and 4 stood full 80-83 h of 168 |
| Starved factory | The same. The repair covers simple routes only | Weak. LIVE: Cement works 1 90 h, dairies always |
| Works finish | The Director wakes the goods planner for the building. Trucks are bought only with `invest` | Today nothing happens: Director off |
| Two copies in one browser | A lock lets one run | Good |
| Copies in two browsers | Both accept and send | **No protection** |
| Purchase interrupted | The record stays open and blocks all buying and repaying until `resolveOp` | Safe, but stops growth for weeks |
| Storage full or damaged | No job is accepted, nothing is bought | Safe, silent stop |

**Common pattern:** almost every failure ends safely and *silently*. There is no message to the user and no second attempt after a "for good" switch-off.

---

## 7. ECONOMICS

**Dec 21, whole day, from the game's books (LIVE)**
| Income | | Cost | |
|---|---|---|---|
| Contracts (one-off and recurring) | 601,056 | Running cost of vehicles | 118,481 |
| Fares | 272,680 | Production | 37,783 |
| Goods | 242,590 | Maintenance | 36,678 |
| | | Breakdown repairs | 33,150 |
| | | Service | 14,495 |
| | | Upkeep | 10,523 |
| **Sum** | **1,116,327** | **Operating costs** | **251,110** |

Operating profit **865,216**. Below it: alliance 11,823, interest 21,940, investments 1,625,068, new loans 1,056,796, repaid 226,000. Dec 22 until 07:43: income 172,396, operating profit 109,039, interest 22,117, alliance 17,304. The share of night contracts in "contracts" is not booked apart; about 71,000 a day at full delivery (ASSUMED).

**Per truck, 7 days (LIVE), middle vehicle on contracts:** Kiesel 6,440 a day, Frost 4,923, Zugpferd 4,108, Cityliner 2,529, Schwerzug 251. Contract trucks are in use 27-48 % of the time.

**Largest losses and idle assets now**
| What | Size | Label |
|---|---|---|
| Trucks of the wrong kind: 10-16 stand free while offers expire. In 2.0 h watched, expired: bulk 56 offers for 71,395, heavy 30 for 31,622, liquid 25 for 23,966; general cargo only 30 for 8,231 | upper limit, not a gain: many need 2-4 trucks at once | LIVE |
| Breakdown repairs | 33,150 a day | LIVE |
| Interest on 2.1 million | 31,627 a day | ASSUMED: calculated |
| 460,000 cash idle against a 1.5 % loan | up to 6,900 a day | ASSUMED: calculated |
| Alliance share, 2 % of profit | 17,304 on Dec 22 | LIVE |
| Works for 1,425,000 without added haulage. Forestry 1 and Sawmill 1 would run at 37-38 % after their upgrade | part of the money idle | ASSUMED: planner |
| Standing: plants 2 and 4, two dairies, Sawmills 1 and 3 part of the time | see section 2 | LIVE |
| Goods trucks drive at 19-66 % fill. Routes 69 and 75 cost 2,450 and 1,688 a day; they feed Mills 3 and 4, but #130 is not needed | one tipper free to use | LIVE figures; ASSUMED that it is spare |
| 19 of 37 recurring places empty | see below | ASSUMED: places calculated |
| Line 8: 2,100 a bus a day; Line 10: 9,700 | 13 against 5 buses | ASSUMED: calculated from statistics |
| 233 skill points unused | value known only for Mills 3 and 4 | LIVE count |

**Top 10. Gains overlap; do not add them.** Gains are ASSUMED except where marked.
| # | What | EUR a day | Cost | Confidence | Time to effect |
|---|---|---|---|---|---|
| 1 | **Recurring on**: replaces what ends (27,400) and fills up to 19 free places | 27,000 kept, perhaps 20,000-40,000 more | 0 | high for the first part, medium for the rest (offers and night trucks) | tonight |
| 2 | **Wood package**: two timber routes with two heavy rigs, Route 65 feeds Sawmill 2 | 32,820; simpler form 20,494 | 42,000 | medium: two buyers unread, model not yet confirmed | 1 day after works end Dec 23 09:46 |
| 3 | **Depot 8 to level 3, filled with Kiesels** for the bulk offers that expire | 20,000-30,000 for about 10, at half of today's 6,440 each | about 15,000 + 12,000 each | low to medium: 3 trucks measured, returns fall | about 1 day |
| 4 | **Concrete trial** | 15,700 | 0 | medium | running |
| 5 | Alliance share to 0-0.5 % | 13,000-17,300 | standing in the alliance | high (LIVE figure) | next midnight |
| 6 | **Midnight reserve** and one depot lap for worn loop trucks | 0-15,000 of the 33,150, plus fewer missed trips | backlog about 55,000-65,000 | low to medium until tonight's test | 1-2 days |
| 7 | 3-5 buses from Line 8 to Line 10 | 8,000-20,000 | 0 | medium | same day |
| 8 | Cement works 2 beside Quarry 3 | 7,302 | 39,500 | medium: place and land price open | about 1 day |
| 9 | Repay what stays idle after the above | 1,500 per 100,000 | 0 | high (arithmetic) | next midnight |
| 10 | Skills: Mill 3, then Mill 4, 4 points each | about 2,060 each | 0 | medium; also the first live proof of the skill code | hours |

Free extra: take #130 off Route 69 and give it to jobs, up to 4,100 a day after a service of about 2,500. Route 137 without its third stop: +814.

---

## 8. CONFLICTS

**Instructions that contradict each other**
| Where | Says | Against | Proposal |
|---|---|---|---|
| CLAUDE.md "Never save money", "1-hour rule", "Full permission: spend ALL money plus max loan" | keep nothing | CLAUDE.md "GROWTH FIRST" (Dec 22) and growth-policy: only what earns, borrow only a shortfall | growth-policy is the one rule; delete the rest |
| CLAUDE.md, START-HERE, playbook: loans always at the maximum, never repay | | growth-policy: repay what has no use | delete |
| CLAUDE.md "Who runs the script: the user's Tampermonkey" | | it runs in the Claude pane | decide (section 10), then write one sentence |
| CLAUDE.md: buying and building only when asked; elsewhere "sell and buy without asking"; "act, don't look" | | the current task-by-task approval | one permission table, enforced by `permits` |
| CLAUDE.md "not hyper-automated", "keep it slow" | | director-state, Dec 19: the user says the developer now allows full automation | keep the technical limits, drop the wording |
| CLAUDE.md "No dry runs" | | report-only planners, observe | delete |
| CLAUDE.md "look interval 20 s"; features.md "2-4.5 s pause", README the same | | code: 15 s, no pause | correct |
| features.md "four buttons", "check now" learns skills | | five buttons, separate permission | correct |
| operating-guide: version 0.54.2; "the script works without the server"; "repays surplus automatically" | | since 0.55 no server = no edits; repaying is off | rewrite with item 1 of section 9 |
| director-state: about ten old "STATE" blocks, "Start the Director in the in-app browser", "/deploy starts everything" | | the top block | keep only the top block |
| roadmap: "CURRENT STATE" of Dec 19, 17, 14, 13 | | director-state | move to an archive |
| START-HERE | a stale copy of Dec 18 | all | delete |
| Developer permission | never got in writing; the game's Terms forbid bots | the whole project | the user knows; no action proposed |

Outdated notes on availability and usage limits were removed from CLAUDE.md, director-state, operating-guide and START-HERE together with this file.

**Claims in earlier reports that were wrong**
| Claim | Truth |
|---|---|
| Concrete package +16,460 a day | three unfinished works were counted as done; the fixed forecast is +15,700 |
| "About seven contracts end tonight" (my note of this afternoon) | they were daily periods; only Herne ends tonight |
| A night route brings about 1,500 a day | about 3,960 gross on average (calculated from the live list) |
| Buses must leave their line for service (strategic audit, first version) | they come home every lap; most likely the money was missing at midnight |
| Service costs 12.50 a point; backlog 9,590 | 12.50 is the box truck; semis cost 30 |
| Cement works 2 +12,467 | 8,103, or 7,302 after the wood package |
| Concrete by hand estimate +7,800 and +4,200 | replaced by the model |
| "In the daytime trucks are the limit, 0 free" | true for minutes; later 7-23 free. The *kind* of truck is the limit |
| The service of three trucks would pay | in the hour measured, no additional job shown |
| `freshLedger` gets a new route list by opening the tab | the tab loads nothing; the list refreshes by itself while jobs run |
| Buying raises the credit limit | it does not; only earnings do (economy.md corrected itself) |
| Commit f5c8e69 says it contains the trial's forecast and rule | it contains only the data; the text is in the commit after it |

**Local files the lead cannot see.** Five reports lie uncommitted in the user's checkout: architecture-audit and architecture-investigation (Dec 21), strategic-audit, bus-service-investigation and expansion-planner-investigation (Dec 22). Their results are used here.

---

## 9. MY VIEW

**Where the direction is wrong**
1. **We build brains for a body that cannot stay alive.** Planner after planner, while a Windows update ends the company's main income without a word. Staying alive comes first.
2. **Too much is switched off.** Since Dec 21 we have added about ten safety layers and run one of five switches. Each day with Recurring off costs more than most failures these layers prevent. The guards are good enough to switch on one part at a time.
3. **We plan in EUR 7,000 steps and invest 1.4 million by hand.** The ten upgrades of Dec 21 went in without checking trucks and routes. The company planner would have shown the lack. Use it before big spending, not after.
4. **Two worlds of planning.** `recipeSwitch`, `rawToChain`, `feedPairs`, `chains`, `capitalPlan` in the script and a better model outside. They will fight. The outside model should replace them, not join them.
5. **Reading text on the screen is the largest source of work.** At least half of all versions repair reading. The page's own data already carries most of it.
6. **We measure too little of what we do.** Results are read only with the Director on. It costs a few page views every three hours; it should run with any switch.

**What I would build, in order**
| # | Step | Done when | Size (guess) |
|---|---|---|---|
| 1 | **Stay alive.** Own browser profile, start with Windows, server as start-up task, watchdog, login detection, message to the phone. "For good" switch-offs become "try again in an hour, tell the user" | PC restarted twice, jobs run again within 5 min without a person | 1-2 days |
| 2 | **Recurring on**, then Bus, each watched for a day | contracts replaced, no reload loop | hours |
| 3 | **Midnight reserve**, service by value, depot lap for worn loop trucks, buses in the condition report | repairs halved in a week | 1 day |
| 4 | **Plan record and general route writer**, with protection of planned routes | the wood package's route part is carried out and undone on a test route | 2-3 days |
| 5 | **Company planner in the script**, once a day, free steps by itself, 24 h check, undo | three free packages in a row within 50 % of the forecast | 3-4 days |
| 6 | **Slots by value**: sell and replace, including Kiesel, rigs and buses | first swap measured | 2 days |
| 7 | Paying steps and new buildings with a daily limit | - | later |

**What I would delete:** START-HERE; the history part of roadmap; the Advisor window and `recommend`; the skill lists for production; `movePass` and placement (off since 0.55); the expansion planner once the company planner covers new depots; `recipeSwitch` and `rawToChain` when step 5 runs.

**What I would keep:** the pure functions with tests, the operation records, `forbidden()`, the request budget, the keep/roll-back rule for every change.

**My own doubt:** the model's gains rest on average prices, 15 % lap error and an unknown price response. If the concrete trial brings less than half, steps 5-7 must wait for better data, and steps 1-3 still pay.

---

## 10. OPEN DECISIONS (only the user can answer)

| # | Question | My recommendation |
|---|---|---|
| 1 | Where shall the script live: Claude pane or your own browser with Tampermonkey, started with Windows? | Own browser. Without it there is no autonomy |
| 2 | Switch Recurring on now? | Yes, tonight. It does not touch the concrete trial's routes |
| 3 | When may Bus, Routes and Director follow? | Bus tomorrow. Routes and Director after the trial's verdict and after planned routes are protected |
| 4 | If the rule says "roll back", may the session do it at once? | Yes, exactly the four listed steps |
| 5 | Wood package for 42,000: sells #148 and #38, buys two heavy rigs, two new routes | Yes, after the two timber buyers are read. Do not wait for the trial: the works finish tomorrow |
| 6 | Depot 8 to level 3 and Kiesels? You wanted evidence first | Yes to level 3; three Kiesels first, more after two days |
| 7 | May the script sell a vehicle to replace it with a better one? | Yes, with a daily limit of two and a measured reason |
| 8 | Permission for free, reversible steps (recipes, stop goods) without asking? | Yes, one package at a time, each with the 24 h rule |
| 9 | Daily limit for spending without asking? | One day of operating profit is in the code; start with 100,000 |
| 10 | Service limit for semis? | 3,000, later by value |
| 11 | Skills: first live run on Mill 3? | Yes, that building only |
| 12 | Repay with idle cash? | Yes, what is left after 2, 5 and 6 and a reserve of 150,000 for midnight |
| 13 | Alliance share of 2 %? | 0.5 % |
| 14 | Milk / Dairy herd? | Stay with no: +716 a day for 169,700 |
| 15 | How shall the script tell you that it stopped? | A push message to your phone; you choose the service |
| 16 | May I commit the five local reports? | Yes |
| 17 | May I delete START-HERE and archive the old roadmap and state blocks? | Yes |
| 18 | Which single spending rule holds? | docs/growth-policy.md; the older money rules in CLAUDE.md go |
