# Changelog

## 0.83.2
The list of free trucks no longer stops the pass with an error when the page redraws at that moment (seen Dec 22, 22:00).

## 0.83.1
- Nothing is sold before the new vehicle is payable from the cash alone. If something was sold, the purchase is never given up and may use the workshop's share of the reserve. On Dec 22, 21:45 bus #158 was sold and the Gelenkbus could not be paid: loan room for EUR 1,472, the plan had counted on more.
- Several building sites near a town have the same name: the one as far away as planned is taken, not the nearest. Route 149 was "moved" to the same site three times and counted each time.

## 0.83.0
One Start/Stop button. Start puts on engine, jobs, recurring and bus; Stop puts off everything. The single buttons are behind "Details"; warnings always show.

## 0.82.4
Routes the engine set up itself in the last 24 hours count as changed today too.

## 0.82.3
What the engine changed in the last 24 hours is changed again only for EUR 1,000 a day or more, and a building added to a route today is not dropped from it. Route 64 got three buyers in 25 minutes for a few hundred euros a day; so many changes also make the measurement worthless.

## 0.82.2
A better step that waits a few minutes for a running one keeps its money. Weaker purchases used it up: Cityliners at +1,293 for 7,500 were next while a rig at +11,540 for 21,000 waited.

## 0.82.1
A route whose best buyer is the one it already has is left alone and the rest of the package goes on. Before, the whole package was stopped and its finished parts were taken back.

## 0.82.0
- A route carries what its stops take, not everything a building could make. The game saves "collect" at a farm as grain and milk; the model then found no truck for both, counted the new milk route as empty and wanted to undo the milk package minutes after setting it up.
- The engine does not take back its own recipe or route change within 24 hours; the measured verdict decides.
- Refrigerated trucks have a load size in the engine (Cityliner Frost 12, Pendler Frost 4): once bought they counted as empty.

## 0.81.0
Every time a buyer is picked, the prices in the list are kept for that building. The engine planned with prices up to a day old and proposed a buyer for Route 141 again that no longer paid them.

## 0.80.2
When the best buyer on offer is the one the route already has, nothing is saved and no gain is recorded. Route 63 was "moved" from Penny to Penny with a forecast of +1,286.

## 0.80.1
A decided step that learns a skill waits up to 45 s for room in the request limit (was 12 s). With jobs running it never found room, and the milk package (+14,300 a day) stood behind it.

## 0.80.0
A buyer in the game's list is recognised as one a route already drives to, by its name and its distance. Before, no named shop was ever recognised: the engine took its own buyer for a new one, valued it at an average price and wanted to move Route 64 to the shop it already sells to. The price seen when a route is set is remembered. Unknown buyers are placed as far away as the list says (they were taken for 30 % nearer).

## 0.79.1
A saved route is confirmed by the game's own answer to the save, which holds the whole route. Before, the script opened a depot and a vehicle page and hoped the list would be sent again; two of four changes stayed unconfirmed that way. The buyer is now part of the check.

## 0.79.0
A step that replaces a truck no longer waits for that one to come home when one of the same kind stands free in the same depot (the milk package waited for #157 while #156 stood beside it, and the cash went to weaker steps). A failure of an older version no longer blocks a step.

## 0.78.6
Planning and learning skills use the measured request limit as well. A skill page needs room for 50 requests, which the limit of 200 almost never left.

## 0.78.5
A sale is looked up by the good that brings the most money on that route. Route 140 (timber with a few logs left over) was refused because nobody near paid the planned price for logs.

## 0.78.4
Page changes wait from 250 requests a minute on (was 215) and at most 10 s (was 45 s). Measured: minutes with 232-267 requests had 0-3 refusals, while the old limit held the engine up to 45 s before every page.

## 0.78.3
The bus check makes way between two lines when the engine has steps ready, and goes on with the next line after them. Before, a check with the jobs' turns in it kept them waiting for more than five minutes.

## 0.78.2
A bus pass ends after the line it is at when the bus button is switched off. An update had to wait up to three minutes for it, with every button off.

## 0.78.1
Map tiles, program files and the history server no longer count against the game's request limit. With them a bus check took about 45 s a line instead of 4 s and held up everything after it.

## 0.78.0
The engine can send an existing route to another buyer when its buyer is full or already served by another own route. Before, it could only add trucks or routes.
Fixed: taking back a route change that had moved a sale would have stopped with "no price is known for this stop"; the way back now keeps the old price, and older steps find the old buyer by name and distance.

## 0.77.0
A new route sells to the buyer the plan named, or to a like one no other own route already fills. Routes 154 and 155 had gone to the shop Route 72 already sells to: it takes 30 an hour in all, so they brought nothing.

## 0.76.0
The request limits are the measured ones: the game takes about 230 a minute, not 300-340. Every page change of the script waits until the last minute has room, and reading on through the offers pauses earlier still and for 20 s after a refusal. Sending jobs never waits.

## 0.75.1
An offer that cannot be opened is left alone for a minute.

## 0.75.0
Trucks stood idle beside good offers. After eight reads a pass said "no job" although 54 of 88 offers were unread and three were known to be good: unread ones with a better estimate ranked above them. Now the best offer already found good is taken, and the reading goes on at once.

## 0.74.0
Fewer requests: the truck service check uses the fleet data the game has already sent. Before, every start and every ten minutes it opened all eight depots and the page of every worn truck, also of those out on a job; the game loaded a page for every vehicle there and refused 54 requests in a minute.

## 0.73.0
Idle trucks: an offer that was never opened now says which filter skipped it (type or size, estimate, the game's answer to an easier offer, still waiting to be read).

## 0.72.0
A step survives an interruption at any moment. It is written down before its first click; when it is taken up again it first looks whether the game already shows the result (recipe, upgrade, building, move, route), so nothing is done twice and the way back is never lost. A saved route the game has not listed yet is looked at again later, not given up.

## 0.71.0
- Why trucks stand idle is recorded every ten minutes, from the game's own calculation of each open offer: no truck of the type, too late (and by how much), loses money, would miss a night route.
- The engine's workshop visits found no page ("wrong page"): the model name was missing in the check.

## 0.70.0
- Buying buses and building stops are ranked with everything else. The bus depots are full, so a bigger bus takes the place of the most worn small one of a full line (off the line, home, sold, bought, on the line). Stops are ranked, not built by the engine yet.
- A step whose result the game has not shown yet is looked at again later. It was taken back before (Line 11 stood, only the confirmation was late).
- Line changes survive an interruption: each half is on disk before the next click, and a line that already stands is not made twice.

## 0.69.0
Buses are on the engine's scale. A line's fares come from the books (driving hours only) and grow with its places in the measure it is full, so buses go from empty lines to full ones: inside a bus depot by the line editor, from another depot as a second line on the same stops. Each change is confirmed in the game's data, has a way back, is measured over the first whole day (fares, less what the buses cost more) and taken back when it lost money. A changed line then rests until it is measured.

## 0.68.0
Worn buses and route trucks go to the workshop. 28 of 39 buses stood below 30 % and broke down up to five times a day (63 repairs, EUR 45,200 on Dec 22): a repair brings a vehicle back to about 30 % only, a service to 100 %, and the game's automatic service is left out when the balance does not cover it.
- The engine services them while they stand at home, the worst first, four a pass, paid from cash above the night's other bills; checked in the game's data.
- The cash kept for midnight counts the services that are really due (every bus below 60 %), not those of yesterday.
- Reading a buyer opens the Routes tab first (it failed with "route not found").

## 0.67.0
A building that stands without work and can still be moved is also tried beside every place that makes what it needs, or could make it with another recipe. Until now only buildings with a route were moved, so the idle ones were never seen. Works under construction count with the two days they can be moved after they stand; the move waits until then. On live data: Cement works 3 beside Quarry 4, which changes to limestone, +14,768 a day for EUR 3,000 (calculated).

## 0.66.0
Everything is judged in the whole company, not beside the plan. Order: roads, recipes, skills, trucks and moves; then upgrades; then new buildings, each worth what it adds to the company as the ones before leave it, with everything unfinished counted as user and maker of goods. Before, upgrades and buildings outside the plan were judged against the bare company and got goods, buyers and trucks a second time.
- Buyers: the engine never read what a buyer takes an hour, so each one counted as unlimited. It reads them now (three a pass, goods nobody has read first); until then the known amounts count (concrete 36, flour 30, timber 60, cement 24), for other goods the least of that kind of cargo.
- Trucks: one the plan needs is not swapped for something else, and a better step that waits for a truck or a building keeps its trucks and routes.
- A building that would stand still is named with what it lacks; it never comes before anything that earns.

## 0.65.0
The cash kept for midnight counts only what comes in with the PC off: goods routes all night, buses while they drive, both learned from the last three stretches in the books (the lowest counts). Until now half of a whole day's profit was counted, day jobs included. The alliance share is worked out from today's profit (it is 2 % of the day before). Backtest on four stretches: 42-81 % of what really came in, never more.

## 0.64.1
The engine built Cement works 3, 4 and 5 (EUR 95,997) although Quarry 3 gives 49.5 t of limestone an hour and Cement works 1 and 2 already need 58: works under construction have no route yet, so they counted as needing nothing and every further one was judged as if the limestone were free. Now nothing new is planned for an input as long as a building that needs it is not connected.

## 0.64.0
Relocation is part of the same ranking (P4): a building that can still be moved is tried in the middle of what it trades with and beside each of them, with the new driving time of its routes. The plan takes its routes away, waits for the trucks, moves, and sets the routes up again; if the move fails, the old routes come back. Not seen live yet: the first building can be moved on Dec 23 05:54.

## 0.63.1
Trucks for free depot places are bought one by one, each counted lower than the one before (Depot 8 would have waited for EUR 60,000 at once); a used-up request budget is a wait, not a failure; a measurement that fails says so, and one statistics page the game cannot give no longer stops the others (its production page answered with a server error). One more truck of a kind that stands idle half of the time counts half.

## 0.63.0
Stay alive (P3), ready for the user's own browser; docs/switchover.md has the steps.
- tools/watchdog.js: history server, watchdog, self-update and phone alarm in one process that Windows starts (tools/install-autostart.ps1).
- One copy only, across browsers: every copy asks the local helper whether it may act; the user's own browser goes first, the other finishes its pass and rests, the switches move along.
- polarlogix-loader.user.js for Tampermonkey: loads only tested scripts, tries a new one for 4 minutes and goes back to the last good one by itself; reports a sign-out.

## 0.62.2
- Forecast against measured: the engine reads the game's statistics every 3 hours by itself (until now only the Director did, so its figures were 12 hours old), compares every step with what its buildings and routes really earned a day later, corrects its forecasts per kind of step, and takes back route and recipe changes that lost money.
- One more truck of a kind is worth less when many of them share the contracts: tippers were valued at 15,287 a day from the figures of two trucks while three new ones already competed with them.
- Only a tested script is deployed: tools/check.js writes the script's fingerprint, tools/deploy.js refuses any other; a commit hook runs the tests.

## 0.62.1
A building spot was taken for rejected whenever the cash was lower than the price: the game greys out "Build here" until the money is there, and the script borrowed only afterwards. Now the price on the page decides, the missing sum is borrowed, then the button is pressed.

## 0.62.0
The engine acts safely (lead's order of Dec 22, P0 and P1), from what its first hour alone showed.
- Confirmation comes from the game's data: buildings, recipes and trailers from the lists the page loads, routes from a list the server sends after the save (it was compared with one five minutes old, so three good saves counted as failed, the wood route among them), and refusals from the server's answer.
- One plan record per package with the way back: a plan that cannot be finished takes its route and recipe changes back, last first; it goes on after a reload; a page that was not ready is tried once more.
- No truck without a trailer: a tractor that stands alone gets one. Another truck of the kind that stands at home stands in for a planned one that is away (the wood route had waited 70 minutes for #166).
- No swapping back and forth: a truck changed in the last 7 days is not replaced and its old figures are not used; a swap starts only with the truck at home and only if it still is what was planned.
- Failures count for the step, not for its wording: 30 minutes rest, after three failures until the next day. One failed step no longer stops the pass.
- A building spot is judged when the game's check of it is finished; the reason given is the game's last sentence. A learned skill is known at once and not planned again.
- test/sequence.test.js runs the plan code against a small game that is interrupted.

## 0.61.1
A truck set to Reserved can be freed again: the page offers three choices (All trips, Part of the day, Reserved), and only choosing another one leaves Reserved. Until now the script clicked Reserved again and trucks taken off a route stayed out of the contracts. Between trucks worth the same, one that is at home is taken first.

## 0.61.0
Production before contracts (standing rule).
- Trucks the engine's plan uses or replaces, now or when its works are finished, get no new recurring contract.
- A new recurring contract must bring more per truck in its night hours than the truck's best other use would. While the engine is on and has no plan from the last hour, none is accepted.
- Skills that open a branch are learned too. A truck the engine set to Reserved is remembered until it is on a route or free for contracts again.
- Found out: cancelling a contract costs one full period and reputation, so it is never done.

## 0.60.1
Found while the engine did its first steps live: a trailer the game couples by itself no longer stops a replacement; a skill that opens only after the one before it is waited for; a fault of the game's server while saving a route is tried again up to three times.

## 0.60.0
The decision engine, stage 2: routes and trucks.
- One route executor for every case: new route, other stops, other goods at a stop, trucks added or taken off. It picks the planned buyer or one worth at least 90 % of it, checks the lap before saving and the saved route afterwards.
- One truck executor: buys into a free place, or replaces a truck. A semi that stays only changes its trailer. A sale is always the first half of a replacement and is remembered, so an interrupted replacement is finished, not repeated.
- A package waits for a truck that is still out: the truck is kept from new contracts and the package goes on when it is home. Packages under way survive a reload, come first, and hold what they touch.
- A truck can only join a route of its own depot (the game's rule, seen Dec 22); trucks younger than a day count like the mean of their kind instead of being ignored.
- A route to a building that does not stand yet waits for it. New buildings keep the distance to their kind and learn it from the game's refusal.
- Right after a purchase the page still shows the old balance: the engine now counts with what is left and never clicks "Build" without the money (seen Dec 22 18:15, Farm 3; nothing was paid).
- A record of an interrupted step closes itself as soon as newer game data proves what happened. Only what stays unclear blocks buying.
- What a truck adds: idle trucks of its kind can take over the work of the first that leaves, less for every further one. A kind without figures is unknown, not worthless; a truck younger than two days is never replaced.

## 0.59.0
The decision engine, stage 1 (docs/engine-design.md). New switch "engine", off until pressed.
- Sees the live data, simulates the whole company, builds packages, ranks all actions on one scale (EUR a day after interest, upkeep and displaced work) and starts what can start: upgrades, new buildings (it places them itself), depot levels, recipes, free skill points. The calculation runs in workers of the page.
- No usable build slot stands idle: after the plan every further work that is worth anything is started.
- Midnight reserve instead of a fixed floor: a day's interest, upkeep, alliance and service, less half of what usually comes in until then.
- Holds: what an experiment is measuring is not touched. A step that fails three times rests for a day.
- Depot levels, empty places and weak trucks are judged with what one more truck of a kind earns (the weakest quarter of its kind). Trucks and routes are listed; the executor for them is stage 2.
- Places of one kind stand 5 km apart; several new buildings of one kind are possible.
- Rules of Dec 22 (docs/rules.md): repayment is removed from the code; a service may cost what the vehicle earns in 10 days (was EUR 1,500). The report-only expansion planner is deleted, the engine replaces it.
- `switches()` without arguments only reads. Before, it switched everything off (happened Dec 22 17:59).

## 0.58.2
A raw material is given out once, over all routes (docs/building-model.md, "One ledger for materials").
- `upgradeLook` counted only the takers on the same route as users of a supplier: two factories on separate routes of one quarry were both promised the rest. New shared `materials()`: every other factory is served first, whichever route feeds it. Counted as demand: paused routes, factories under construction, upgrades under way, steps already planned.
- Unknown is no supply: an unknown demand, an unknown supplier, a supply stop at a place that was not read, or buildings/routes read more than an hour ago give "unknown". A supplier that stands for its own inputs supplies nothing. Stock is never counted.
- Raw goods sold today that an upgrade would use are taken off its gain.
- The goods planner (`allot`) remembers what a source already gives away on its other routes. A trial needs goods nobody else gets. A recipe switch leaves the inputs of factories being built.
- Supply is judged stop by stop: a route that carries sand past a factory without unloading it brings nothing. Bought upgrades that the list does not show yet count. Contradictory records are unknown.
- The order of buildings, routes, trucks or candidates no longer changes any answer (a route with different trucks counts their mean load, not the first one's).
- `rivals()`: what a unit of a material earns in each factory. Report only.
- A route list older than an hour is read again once, within the shared request budget, at most every 30 min; the journal names the age of the figures.
- The expansion planner uses the same ledger; its own copy and its extra check are gone. forbidden() and allowedBuy() unchanged. Not run live yet.

## 0.58.1
Spending needs its own permission, and what is unknown never repays a loan (activation check of Dec 22).
- Three permissions, all off by default and not in the backup: `permit('skills', ['Mill 3'] | true | false)`, `permit('invest', true)`, `permit('repay', true)`. Every click that spends asks again. The panel shows them. `true` for skills means production buildings; depots, bus depots and HQ only by name.
- "Investments" covers upgrades, vehicles, loans for them AND the trucks the routes button buys. "Check now" learns nothing without permission.
- Repayment waits until every candidate is known (skill trees, buyers, next levels, idle trucks, parking, profit, bank) and no pass of 6 h found anything to buy. Dec 22 it would have repaid EUR 204,000 because nothing had been read yet.
- Skills: a building learns only when all trees and buyers of its chain are read. More output of unknown worth, or a better branch, keeps the points from small savings.
- Skill pages open only with room in the shared request budget (minute and last 10 s); a refusal ends the pass. The page's 43 equal reads of one tree share one answer.
- No vehicle for a depot that does not park it, or whose parking is unknown; the depot page is checked again before the shop opens. A level that opens unusable places counts all of them.
- /deploy brings back the switches that were on instead of starting the Director. New: `switches({ jobs: true })`.
- The service note says the price (a semi costs EUR 30 a point, a box truck 12.50).

### Tools, Dec 22 2026 (no change to the script, no new version)
- Report-only expansion planner: `tools/expansion-planner.js`, `tools/expansion-report.js`, `tools/expansion-facts.json`. Ranks new buildings and depots together with upgrades, vehicles and depot levels, using the script's own evaluator and capital planner. It cannot act. See docs/expansion-planner.md.

## 0.58.0
One model for all production buildings and their skill trees (docs/building-model.md). No list of building types or production skills is left in the script.
- Skill trees are read from the game when a skill page opens (effects, costs, limits, links, branches). Points go where they earn most a day per point, judged by the same function as a level upgrade; unknown or incomplete skills are reported and put off.
- Dairies, sawmills and cement works are now evaluated like the rest; a type the game adds later needs no code.
- A skill and a level (or two skills) of a producer and its factory that only pay together are one investment. A paid level never rests on a skill that is not learned yet.
- Running costs per cycle and the upkeep after skills count; a building with several products runs only while all can leave.
- Skills are found on the page by their place in the tree and checked for state and price before the click.
- Removed: per-type skill orders and speed lists, the per-type build hours, raw-producer lists, building limits read from text, the old "Another quarry" advice.

## 0.57.1
Pre-deployment audit of the growth-first policy: feasibility rests on what the game says, and what is unknown approves nothing.
- Upgrade effect and upkeep are read from the game (level 3 adds 16.7 %, not 20 %; upkeep EUR 50-140 a day, not 70), as are yields and input savings.
- A buyer takes what its sell stop says an hour (e.g. +30 pallets), shared between all who sell there. Not read yet = unknown = not bought; at most 2 are read per pass.
- An unknown lap time or truck load no longer counts as enough transport; the trucks that feed a factory, every input, and the way out of the next factory count too.
- Free skill points come before a paid level. The skill pass finds the plan of farms, mills and concrete plants again (it looked them up as 'other' and left the points).
- All purchases compete by return per euro; one that is payable within the hour is not pushed back by a smaller one. At most idle limit + 1 trucks a pass; no depot level while slots are empty.
- A loan needs a profit figure under a day old, and a rig never borrows more than it costs.

## 0.57.0
Growth first (user, Dec 22): productive investment comes before voluntary repayment.
- The 30, 44 and 60 day payback limits are gone. An investment is made when it can be used (at least half of the added output or capacity has somewhere to go) and covers its own upkeep and running costs.
- A feasible investment borrows its shortfall, while a day's operating profit covers a day's interest.
- Every feasible building upgrade starts in the same pass (before depot levels and vehicles); upgrades under construction count, so demand is not used twice; a producer and its factory that only pay off together are judged as one.
- Repayment is unchanged, but also keeps the money for feasible investments that could not start.

## 0.56.3
No night route for a contract that ends before it can be delivered (live Dec 22: Maple Ranch, last period, 12 h left, route set for 00:30).
- A last-period contract needs every outstanding load home before the period ends; else no route is made or changed and the reason is shown. Unknown duration or end counts as not feasible.
- Contracts with further periods are planned as before.

## 0.56.2
Unknown is never zero idle trucks (live Dec 22: after a browser wipe six box trucks were bought with 33 free).
- A vehicle or depot slot is bought only on an idle count that was really read, is no older than fleet data may be (10 min) and is newer than the last purchase; else it is deferred and said so.
- A free-truck list that was not read is no longer recorded as "0 free".
- The routes pass buys a rig only when the depot's truck list was really shown.

## 0.56.1
Startup check, two matching errors found in the live test.
- Places: route data names a stop by town, contracts say "Business, Town" (17 of 20 were reported without a route). The business name and site type in the route data are now kept; a match needs the business, a town-only agreement is reported as such, not as covered.
- Depots: a vehicle purchase is checked against the depot of the right kind; freight and bus depots share numbers.
- An unnamed site of another type in the same town is rejected.
- A changed coverage finding is journalled as replacing the earlier one; the hours left no longer make it a new finding.

## 0.56.0
Startup check, observe only (no click, no change to any record).
- When the script loads, with or without a switch on: read the backup, then judge every open operation record against the data the game page loaded by itself: completed, incomplete, ambiguous, missing or invalid, each with its reason. Shown in the panel and `__plaAdvisor.reconcile()`; journalled once per change.
- Night contracts on screen are compared with the PLA routes and only reported.
- The v0.55.0 reviews that opened pages and closed records by themselves are removed: a record closes when its own run confirms it, or by `resolveOp`.
- Backup health says what was read and what was written; a refused write is not counted. A damaged record table is kept as a blocking record.

## 0.55.0
Interruption safety, phase 1 (nothing new is bought or decided; automatic relocation is now off).
- Operation records (`ops`): borrow+purchase, goods-route changes, trial routes and relocation are written and confirmed by the backup before the first click, and stay until the game shows what happened. An unfinished purchase blocks borrowing, buying, upgrading and repaying.
- Backed up as well: `borrowedAt`, `accepted`, `nightAccepts`, `moving`, `away`, `ops`; consequential changes are sent at once. A refused or failed backup write no longer counts as backed up.
- Storage failures show in the panel and journal; nothing is accepted, bought or rewired while the browser cannot save.
- A route deletion counts only when the row is gone; the relocation fee is recorded.
- `__plaAdvisor.ops()` lists the records, `resolveOp(id, note)` closes one by hand.

## 0.54.8
- Planner memo: an entry without its `taken` and `reserve` lists (a damaged or hand-edited backup) is looked at again instead of throwing inside a pass.

## 0.54.7
- History: the planner memo (`routeSeen`) is backed up and restored like the other history keys, per building the newer entry wins. After a browser restart the first full pass ran cold (Dec 21 12:38: 0 of 12 memos, 7.5 min, 375 s of planning). The restored memos are checked by the same dependency key, expiry and price tolerance as any other.

## 0.54.6
- Scheduling: a full goods pass that has waited two minutes (planner starved) now runs before the bus check. Live Dec 21 12:36-12:38: after the starvation idle the bus check ran first, refilled the request window, and the pass with 4 queued buildings (waiting 7 min) was held again.

## 0.54.5
- Planner memo: the idle-rig count in the key is capped at 6 (`ROUTING.maxVehicles`, the most trucks one route takes). It changed with every job the Director sent, so memos were dropped ('idle rigs' was the reason for 5 of 13, 1 of 13 and 7 of 13 re-looks in three passes on Dec 21) although no plan can depend on the 7th idle rig.

## 0.54.4
- Request budget: planner 210 -> 300 a minute, night routes 280 -> 340 (the script's own pacing, not a server limit). Live Dec 21 12:31-12:34: jobs bursts and the game's own calls reached 260-330 a minute with median answer 59 ms and no 429; the old limit held the planner 38-39 s twice and the starvation guard then idled the jobs for 50 s. A 429 still holds the planner 20 s and the Gate still holds page changes.

## 0.54.3
- Dispatch during a planner pass: a jobs turn between two buildings now keeps sending while each step sends a job (at most 60 s), instead of one job per 30 s. Measured Dec 21: one job takes 4-12 s from accept to sent, so a 4-minute pass sent 6-12 jobs where 30+ were possible. Request load is unchanged per job; the planner still gets its turn back after the burst.

## 0.54.2
- Transport calculation shared (0.54.1) and the planner memo is a dependency record (see below); the 0.54.0 notes above still apply.

## 0.54.0
- Debt: after the investment pass, cash above the reserve (6 h of running costs and interest, plus purchases due within 6 h or waiting for money) repays loans, biggest first. Runs hourly and when cash jumps by EUR 60,000.
- A route blocked by a busy truck is remembered and built when the truck is home, by a pass over only the buildings concerned (`__plaAdvisor.focus`).
- Each goods pass logs how long it took.
- Starting the Director keeps the saved pass times instead of repeating every pass. `__plaAdvisor.invest()` runs the investment pass and repayment now.
- Contract check waits for the game answer (measured about 10 s) instead of giving up at 3 s and reading the screen; no answer is no verdict.\n- A stalled building wakes a pass over that building only; a queued pass survives a reload; a stopped script no longer rewrites pass times. Passes log time per phase.\n- Vehicle answers are tied to the request that asked, waited for by a timeout that follows measured times (12-40 s), and an unanswered offer is retried with back-off instead of being judged.\n- Focused passes are a saved queue (no duplicates, three tries); one unreadable building or route no longer ends a pass.\n- Skill trees reopen only when their plan changed; a producer whose output is not taken keeps its points.\n- While a planner runs, a jobs turn checks at most 3 offers and the next one is at least 30 s after it ended; before, long turns starved the pass.\n- Upgrade estimates are capped by what the trucks on the route can carry.\n- Borrowing works: the button reads "Borrow €x" once filled, which was never accepted (since 0.52.0).\n- A route that is replaced by a chain is queued for a pass before it is deleted.\n- A raw route is replaced only when one truck can run the chain (else the Farm 5 grain route could have been deleted for nothing).\n- A focused pass no longer schedules a full one; a changed skill plan is applied at once; the pass log shows time spent in dispatch turns.\n- Analyses use each building real production rate from its page, not the recipe base time (mills looked 28 % slower than they are).\n- An empty factory is now supplied by the producer next door (Mill 5 never got grain: no inputs, so no route, so nobody supplied it).
- Processing gains now subtract the input value when only our own route is paid for it (Mill 5 showed EUR 12,900 a day with grain valued at nothing).
- A supply route changed a moment ago is no longer judged overdue (it added a needless second pickup, lap 21 to 33 min).
- Stall advice for a full output uses the real load of the trucks on the route and waits for a changed route to run its laps.
- One transport calculation (transportNeed) for the stall advice, the planner top-up, the full-output cause and the upgrade cap: every collecting route, each truck once, only suitable trucks and carried goods (Forestry 1: advice said needs 3 trucks, its two routes carry 113 of 72 an hour).
- The history backup also keeps the 6 h hold on changed routes, the prices own routes are paid, the daily rig purchase count and skipped services, the 3 h pause between repairs of a night route and the known Reserved trucks: a cleared browser (Dec 21) lost them, and every night route was then repaired again with a game reload each.
- An empty browser with no reachable backup only runs jobs for up to 10 minutes (no night repairs, route edits or purchases from lost state); then it goes on without the backup.
- Planner work that has waited two minutes makes the jobs idle until the request budget has room (it waited 12 minutes live).
- A merge of the history backup ignores a damaged entry (wrong kind of value) instead of mixing it in or stopping the sync; the planner-waits line shows the requests counted in the last minute.
- A full pass writes one journal line: memos reused, written, and why the others were looked at again (building, rate, route, haul, supply, taken, depots, idle rigs, price, expired, none).
- A queued focused planner pass now runs before the bus check (the check held a stalled building for about a minute).
- The journal says why a due or queued planner pass is not running (request budget, page), at most every 5 minutes.
- The memo was never saved for a route that ends at a buyer (the buyer is no building): fixed, so memos are really written and reused.
- A script copy stopped during a pass keeps the next-pass time it sets (a deploy used to cause a needless full pass at once).
- The memo key also holds the planned supply (a factory that now needs the producer re-opens its look) and the buyers other routes use.
- The planner memo is a dependency record: exact levels, recipes, skill points, measured rates, route lap, truck capacity, idle rigs and trailer room; prices within 2 % of the decision value; old-format memos are never reused.
- Free skill points of farms, mills, concrete plants and forestries follow the paths in docs/skills.md.

## 0.53.0
- Producers and factories are paired by distance; an unfed factory moves beside its producer; a raw route next to an empty factory becomes a chain.
- One buyer without a lap time no longer ends a building's route; building limits are read.
- While loans run, own cash must beat the loan rate too; upgrade estimates are scaled by measured results, counted from completion.

## 0.52.0
- Financing: a purchase may use loan room; only the shortfall is borrowed, and only when it pays back within 44 days (1.5 % a day with a 1.5 margin).
- Trucks: payback limit 30 days (was 5); wear and upkeep count against the gain.
- Night contracts: at least EUR 2,500 a night per reserved truck; the game's real lap is remembered (ends a rebuild loop); a lost truck is repaired at once; fleet use is logged.

## 0.51.1
- The bus and goods planners run before recurring contracts, whose game reloads had kept them from ever getting a turn.

## 0.51.0
- Building upgrades are judged by what they would add now (spare input or a taker with room, a route, real prices), with up to 60 days' payback for spare cash; before, none ever qualified.
- A bus slot is valued at real fares, and up to a day's operating profit may be reinvested (at least 150,000).
- Unused output that would fill another factory is written to the journal.

## 0.50.0
- Goods planner: reaching the buyer-lookup limit no longer throws away the whole pass (after a wipe it planned nothing for hours). Prices and lookups are remembered and backed up.

## 0.49.0
- The ledger now steers purchases: no extra truck for a building that stood full under 5 % of the last 8 to 48 hours, or whose last bought truck added nothing.
- Purchases are judged from 12 hours of ledger instead of after 7 days. The ledger also records cash.
- The in-app browser resumes in one step: the history server also hands out the script and its frame.

## 0.48.0
- History survives a sign-out or cleared browser: it is mirrored every minute to a file on the PC (tools/history-server.js) and merged back before anything is planned.
- Each measurement also reads the game's "All time" totals and keeps a compact ledger.
- A trial is judged from the difference of two such readings (PC off included), as soon as the result is clear (at least 8 hours), instead of after 7 days.
- Allocation confidence needs 24 watched hours instead of 72.

## 0.47.4
- A trial whose truck is still out on a job waits in a queue (the truck is held for it); a removed trial releases the truck to contracts.

## 0.47.3
- No goods route is set up for a building that is out of inputs and has nothing in store.

## 0.47.2
- The statistics page is opened afresh, up to 3 times, when the game's statistics request fails.

## 0.47.1
- A statistics page that fails to load is tried again, and a failed measurement repeats after 10 minutes instead of 3 hours.

## 0.47.0
- Controlled trial: `__plaAdvisor.startTrial(from, to, truck)` checks trailer, intake and storage, records a baseline, creates the route; after 7 days the Director keeps it only if the chain gained more than the truck gave up and more goods arrived, else removes it.

## 0.46.0
- Allocation report (`__plaAdvisor.allocation()`): what each truck is doing (sampled from the loaded snapshot), its share of the chain, what would be lost if it left, what contracts would pay, whether it can carry the goods, and why buildings stand full. Report only.
- Night and bus passes pause for the request budget and let jobs run.

## 0.45.1
- Goods routes only take a truck whose coupled trailer can carry the goods.

## 0.45.0
- Economic measurement: route and production statistics are read too; `__plaAdvisor.economy()` values whole chains (goods passed between own buildings counted once), shows bottlenecks and trucks that would earn more on contracts, and marks everything not watched for the full 7 days as early. `outcomes()` judges recorded actions after 7 days. The goods planner's purchases are recorded. Report only.

## 0.44.0
- One request budget for all functions: job dispatch never waits, night routes wait above 280 and background planning above 210 requests a minute (the game alone makes about 100).
- Jobs run first in every step; the goods pass takes turns with them between buildings.
- A vehicle page is closed after use (left open, the game polled it every 2 s).
- A Routes list missing routes the game sent is not believed (this made duplicate night routes).
- Empty buyer lookups are retried with growing delay; lookups over the cap wait for the next pass.

## 0.43.3
- An empty buyer lookup is no longer saved or trusted (it left Farm 5 without a route).

## 0.43.2
- A long goods pass lets the jobs run between buildings (once a minute), so dispatch no longer stops while routes are checked.

## 0.43.1
- A goods pass does at most 3 new buyer lookups and reuses saved ones (12 h) for the rest, so it no longer stops job dispatch for minutes.

## 0.43.0
- M2 step 1: the Director reads the game's profit and loss and 7-day vehicle results (at most every 3 hours) and reports them per model. Read only.

## 0.42.2
- A reload after a route change now records why the list did not match.

## 0.42.1
- A pending move holds only that building in the goods planner, not all goods planning.

## 0.42.0
- No reload after a night route when the on-screen route list matches the list the game just loaded (reload as before otherwise). Counted in the storage key reloads.
- Fixed: the game folds production buildings behind a heading; the goods planner and the move step saw none of them. The list is now opened.
- Fixed: 0.41.0 stored its timers under a name the truck service already used, so they did not survive reloads.

## 0.41.0
- Operations memory: Director timers survive reloads, economic actions are recorded (__plaAdvisor.actions()), Gate lines no longer fill the journal, a building is never moved twice; opening a building waits for the list to fill.
- docs/director-assessment.md: system assessment and roadmap.

## 0.40.1
- The Director moves a misplaced building itself while the game allows it (one at a time, only when it has at most one short route: that route is deleted and the goods planner builds it again). Move cost cap EUR 10,000.
- The move window counts from the end of construction (+48 h).
- Production upgrades are considered with the same 7-day payback limit.

## 0.40.0
- Placement check: for buildings that can still be moved (48 h), the Director compares their distance to what they trade with against the best possible spot and reports the misplaced ones.

## 0.39.1
- A bus on no line is put on its depot's least frequent line and the interval is set to match (found live: the first bus the Director bought stood idle). A bus the editor already shows as ticked is left alone.

## 0.39.0
- Director invests spare cash (user, Dec 19): fills free depot slots (Cityliner, Stadtbus) and upgrades depots and bus depots. Limits: payback 7 days, EUR 20,000 floor, EUR 150,000 a day, one upgrade a pass, never while the game still allows moving the building. New predicate allowedCapital; forbidden() and allowedBuy() unchanged.
- Not yet: production upgrades, new buildings, relocating.

## 0.38.6
- Director: a crowded or overdue supply route gets the starved good's own pickup and supply stop before the mixed pickup. Saved only if the lap stays within 1.7x and 180 min; nothing existing is changed or removed.
- A full output store now says whether the route is a slow chain (made per hour, carried per hour, vehicles needed).

## 0.38.5
- Director: a starved building is diagnosed (no source, no route, no pickup, pickup crowded out by another good, on its way, overdue after 1.5 laps) instead of 'check its source'. A route that cannot be fixed by a routes pass no longer triggers one. It logs when a building runs again. Reads the snapshot only.

## 0.38.4
- Night pass: the route editor is read once and reused for 30 minutes while routes and vehicles are unchanged.
- Night routes: copies of the same run are deleted when one route moves everything; a route with no spare truck at its depot is rebuilt at a depot that has them.

## 0.38.3
- Pacing inside the route editor and on building pages: at least 700 ms between clicks that make the game ask its server, 6 s back-off after 3 refusals in 10 s.
- Planner: `PLAN.rankBuys` ranks purchases by what they earn in 72 h minus net cost (gross minus sale proceeds), counting hours lost waiting for a timer. `observe()` lists reserved vehicles that are on no route.

## 0.38.2
- Fewer requests (429): the Director runs only the skill step instead of the whole Advisor check; skill pages are opened only where usable points are; building pages and buyer probes are reused while the building is unchanged (3 h); unchanged goods routes are not reopened (3 h, buildings without a route 1 h).
- Recurring reopens the route editor once when its depot list does not draw.

## 0.38.1
- Director: waits for the data after a reload (it logged open problems as solved and lost their retry counts); only goods a rig lists count as haulable (milk was not).

## 0.38.0
- Director switches recipes ("Make ... instead") for goods that are made too little (`PLAN.recipeSwitch`); it says why when it cannot (milk: no truck type hauls it).
- Gate: 15 or more 429 answers within a minute hold the next page change until 15 s of quiet (at most 60 s).
- Not yet run live.

## 0.37.3
- Fix: recurring waits for the depot list of a slowly drawn route editor (seen after a 429 burst: "Cannot read properties of null").

## 0.37.2
- Fix: recurring found no stop because the list entries now end in cargo and distance; matched by name and kind at the start (`PARSE.isStop`).

## 0.37.1
- Recurring: stops are picked with the routes picker (waits for the whole list, logs its content on a miss). First live Director run: all 9 recurring contracts failed with "stop not offered".
- Director: looks every 5 s also while a long step runs.

## 0.37.0
- New `director` button: turns the four fixers on and starts each one at once when `observe()` finds its kind of problem, instead of waiting for its timer; logs solved problems and those no fixer can handle yet (today: recipe switches, wrong-rig swaps).
- The script now starts at `document-start`, so the depot and route answers the page loads only at start are seen.
- Seen live (Dec 19): started while the game page was still loading, buttons off: panel shows the director button, depots and routes are seen. The Director itself has not been run yet.

## 0.36.0
- Director, first planner step (observe mode): `__plaAdvisor.observe()` returns what it would do and why, from the passive snapshot. No request, click, purchase or new button. No cost ledger or payback yet.
- The snapshot keeps the interval of bus lines (`every`).

## 0.35.6
- Bus: wait for the lap time in the line editor (it appears a moment late), so the interval is not silently left as it was.
- `tools/ops.js`: tested game operations for Claude sessions (lines, routes, vehicles, shop), each wait ends when the page answers.

## 0.35.5
- Bus: a line's interval now follows its buses and lap time (`PLAN.busInterval`, lap read from the line editor) instead of starting at 15 min and moving one step a day. Before, 12 buses on a 26 min lap left 10 standing. New lines get it at once, and also when the statistics cannot be read.
- `tune()`: profit only slows a line down (losing: half as often, paused when it still loses at 60 min). Time-band lines are not touched.
- Tests: lapMinutes, busInterval, tune.

## 0.35.4
- Bus: a bus serves one line only. `busPass` notes the buses ticked on each line while it reads the line editors, and `tickBuses` (pure `PLAN.busPicks` / `busTaken`) never ticks a bus that another line has, neither on a new line nor on an existing one. Before, a single kept line ticked every box and the game refused the save ("A bus runs another line").
- Seen live (Dec 19, read only, editors cancelled): the buses another line has on the same depot show unticked and enabled (lines 9 and 10 share bus depot 3), so ticking every box would take them. Tests: busPicks, busTaken, source guard.

## 0.35.3
- `PLAN.rankDepots(depotsData, numbers, fallback)` (pure) orders the freight depots for a goods route from the snapshot: idle rigs first, then free slots, then free trailer room, then the old order. `routesPass` uses it when the page's `/api/depots` answer is fresher than 10 minutes; otherwise it keeps the old `goodsDepots` order (`ROUTING.depotFirst` stays as that fallback, unchanged). Depots under construction are ranked after the others.
- Not in this slice (needs the real wording of the game's refusals): failure classes and next-depot retry on a refused save. First read the refusal texts from the journal, then classify.
- Tests: ranking by idle rigs, slots, trailer room, construction, missing or stale snapshot, source guard. `forbidden()` and `allowedBuy()` unchanged.

## 0.35.2
- Rig signature and wrong-rig detection (slice 3 of the Director plan, docs/director.md). A rig is tractor + coupled trailer, so `PLAN.rigSig(vehicle)` names both game model ids (e.g. `norrig_zugpferd + norrig_kippauflieger`) and the rig kind (tipper, box, heavy; null when the model is not known). `PLAN.routeNeed(route)` gives the kind of rig a goods route needs from the goods it collects (`rigOf`). `PLAN.wrongRigs(depots, routes)` lists every vehicle on a freight goods route that cannot haul its goods: a tractor with no trailer (cannot be dispatched), a rig of another kind, or a vehicle missing from the depot data.
- `PARSE.world('routes')` now also returns `goods` per route (the goods ids of its collect stops). `__plaAdvisor.rigs()` shows the problems and readable lines from the snapshot: read only, no request, no click, no purchase, no route change. Unknown models are never reported as wrong.
- `PLAN.planSwaps(depots, routes, wrong)` plans the replacement of each wrong rig by an idle rig of the right kind (not on a job, not reserved, on no route; the route's own depot first), or says that none is idle. `__plaAdvisor.rigs()` returns it as `swaps`. Planning only: nothing is swapped, bought or clicked. Test with synthetic #100/#101 (the real state of Routes 70/73 is still unread).
- Nothing consumes it yet (the Director will, in v0.35.3 onward). It is general: it covers Routes 70 and 73 when the page has loaded depots and routes; their live state has not been read yet (no live test was allowed).
- `forbidden()` and `allowedBuy()` unchanged. Tests: rigSig, routeNeed, wrongRigs (synthetic rigs plus the fixtures), route goods, source guard that `rigs()` is read only.

## 0.35.1
- Global Gate (slice 2 of the Director plan, docs/director.md): one pure `PARSE.gateWait(hits, navs, now, GATE)` holds back before every own page change while the game answers 429 in bursts (the old `calm()` rule, same limits) or when the script itself changed the page more than 30 times in the last minute (first guess, to be tuned from the journal). Never longer than 8 s per page change.
- `gate()` now sits before every navigation: tabs (`goTab`: Contracts, Routes, Buildings, route list), back to the map, the depot filter reset, depot opening, the Buildings list, the line editor and the route editor. `calm()` is a thin wrapper around it. The 429 list keeps 2000 instead of 200 entries so that an hour can be counted.
- Journal: a `Gate:` line every 15 minutes while a button is on (429 answers per hour, own page changes and clicks per hour, time held back and why, age and rhythm of depots and routes) and a `Gate:` line at every `/api/depots` and `/api/routes` load the page makes (gap since the last load, own clicks just before). `__plaAdvisor.gate()` / `gateLog()` show the line on demand.
- No new request, `forbidden()` and `allowedBuy()` unchanged. Tests: gateWait, gateStats, gateLine, loadLine and source guards for every wired navigation.

## 0.35.0
- Snapshot (slice 1 of the Director plan, docs/director.md): read only, no new request. The fetch hook now also reads the answers the page itself loads for `/api/company`, `/api/depots`, `/api/routes`, `/api/production-buildings`, `/api/skill-points` and `/api/stops` (status 200, `clone().json()`), keeps a compact normalised copy of each (`PARSE.world`: EUR instead of cents, times in ms, rigs as tractor + coupled trailer, free depot room, construction timers, bus lines from the routes answer) and the times of its last 20 loads. `__plaAdvisor.world()` shows the age of every kind (stale flag, whether the page refreshes it by itself, median seconds between loads); `world(true)` adds the data. Nothing uses the snapshot yet: no behaviour of jobs, recurring, bus or routes changed.
- Measured passively on the map page (Dec 19 2026, ~9 min): company every 2-20 s, production-buildings and skill-points together every 1-105 s, stops every 60 s; depots rarely (one reload in 292 s); routes only when the page loads (a click on the Routes or Buildings tab and a focus event did not load them). Details: docs/director.md.
- Fixtures: sanitised, trimmed copies of the six answers (`fixtures/api-*.json`). Tests: `test/world.test.js` (endpoint matching, normalisers, bad answers, ages, no own requests, `forbidden()`/`allowedBuy()` source guard, version drift across package.json, README, docs/features.md, CHANGELOG).
- Docs: new `docs/director.md` (autonomy permissions approved Dec 19, snapshot findings, roadmap); one pointer line in CLAUDE.md.

## 0.34.39
- Bus: `addStops` now operates the game's new stop picker, a combobox button 'Add a stop' (aria-expanded, aria-controls -> listbox of [role=option] with aria-label = stop name; seen live Dec 19 14:55, 79 options). The old <select> is still used when a game version shows it. A stop that is not offered is skipped with a journal line instead of aborting the pass; `createLine` needs at least 2 stops. This was why the bus pass failed with 'cannot add the stop Am Birkenhain' (Dec 19 14:53).
- Routes: new goods routes try the depots in `ROUTING.depotFirst` (4, 6: the depots holding the rigs bought Dec 19) first (`goodsDepots`); the others follow in their own order. A depot without a free hauler of the chain's rig is still skipped as before, so nothing is forced. Before, Depot 1 was tried first and took the routes.
- Test: guards for the combobox `addStops` (fake listbox: adds, skips a missing stop, legacy select) and for `goodsDepots`; the limits guard pins `depotFirst: [4, 6]`.

## 0.34.38
- Routes: limits raised for the Dec 19 fleet overhaul (user order 14:36: multi-truck routes instead of a hard 3-truck cap). `ROUTING.maxVehicles` 3 -> 6 (vehicles one goods route may be given: Farm 3/4, Forestry 2, Quarry 2/3 are full with one truck); `ROUTING.buyPerPass` 2 -> 4 and `ROUTING.buyPerDay` 4 -> 12 (rigs the routes button may buy: tonight's 8 new buildings need many). Unchanged: `cashReserve` 20,000, `paybackDays` 5, `mayBuy` logic, `forbidden()`, `allowedBuy()` (the 10 % price guard), and the rule that the script never sells.
- Test: the limits guard in test/guards.test.js now pins 6 / 4 / 12.

## 0.34.37
- Bus: a new line now picks its bus depot. Read live Dec 19 12:31: the New line form has a 'Bus depot' list (depots 1-3) and lists only that depot's buses; the first pass of 0.34.35 ticked the buses of depot 1, which all serve lines 2-4, and the game answered 'A bus runs another line' (the 0.34.36 message). `createLine(stops, interval, dry, depot)` selects the depot; `busPass` tries the last depot first (depot 3: 5 Pendlerbus #121-125) and moves back one depot at a time when the game says 'A bus runs another line' or no bus can be picked.

## 0.34.36
- Bus: when the game refuses a new or saved line, the message now carries the last lines of the form text ('game refused the line (form says: ...)'), so the reason is in the journal (Dec 19 12:27 and 12:29: new line for 24 loose stops refused with no reason shown).

## 0.34.35
- Bus: 24 of 79 stops were on no line (read live Dec 19 12:30: lines 2, 3, 4 hold 55 stops), so they earned nothing. `planLines` left such stops alone with more than one depot ("being collected for another line") unless `near` joined them within 2.5 km, and lines 2 and 3 are at the 20-stop limit. Now four or more stops that no line took get a new PLA line (up to 20 stops, same creation path as before: ordered, round trip, interval, buses), as long as there is a bus to run on. Fewer than four stay loose.
- Tests: `planLines` with a second depot creates a line for 4+ loose stops, none for 3.

## 0.34.34
- Bus: the bus button works again. Since Dec 19 09:40 every bus pass ended with 'bus buildings not readable' and no line was checked. Cause (read live 12:20): the game now folds the stop list behind a heading button 'Your bus stops 79' (`aria-expanded="false"`); the names and the '79 of 170 bus stops' line (what `PARSE.busBuildings` reads) only exist once it is open. `busBuildings()` now opens the fold when it is closed (`panelButton(/^Your bus stops\b/)`, then waits for the 'N of M bus stops' line); an open list is left as it is. `PARSE.busBuildings` and `forbidden()` are unchanged.
- Tests: `PARSE.busBuildings` on the folded text (null) and on the opened text (79 stops), source guard for the fold handling in `busBuildings`.

## 0.34.33
- Diagnostics: when a stop is not in the 'Add a stop' list, `pickStop` now logs a line of its own, `PARSE.matchDiag`: the wanted name, km and prices FIRST, then every same-name candidate as `km, prices, tag` (`=` same buyer by `PARSE.sameBuyer`, `!=` shares a good at another price, `-` shares no good), cut under 560 characters. The old `PARSE.optionDiag` (unchanged) put the expectation last and lost it behind three 170-character entries when the journal cut at 600 (Dec 19 10:23, Quarry 1: list 104, same name 9, expected km 1.6 and prices unreadable).
- Route 37 'keeps its buyer (EUR 0.00)' (Dec 19 10:23): the row at Route 37's last stop read only `{Limestone: 5.24}`; the route carries Gravel, whose price was missing, so `mixPrice` gave 0 and the line printed 0.00; the same partial read then overwrote the `seenPrices` memory (seen afterwards: only `37|Construction site near Delhoven {Limestone: 5.24}`). That origin is deduced from the stored memory and the line, not observed live. Now: `PARSE.priceIssue(prices, good)` (null only for a price above zero); prices of 0 are dropped when read; the editor is reopened when the carried good's price is missing (was: when no line at all); `seenPrices` is written only by a read that has the carried good's price; a read without it is filled (missing goods only) from a memory under 12 h old and journalled; without any it stops with 'buyer price not readable: no price for Gravel (row showed Limestone)' instead of going on. 'keeps its buyer' prints `PARSE.keepPrice` (own price, else the mix marked '(mix, no own price)', else '?', never 0.00).
- Tests: `PARSE.matchDiag` (Quarry 1 case, truncation under 560, tags, plain stops), `PARSE.priceIssue`, `PARSE.keepPrice`, source guards (reopen condition, memory write, no `need(Object.keys(prices).length`, `keepPrice` in the keep line, the matchDiag call in `pickStop`).

## 0.34.32
- Routes: a half-loaded 'Add a stop' list is no longer judged during a burst of 429 answers. Live Dec 19 10:08 (Quarry 1): list 50 entries, all unpriced pickup/drop-off ones (head 'toom Baumarkt & Gartencenter', tail 'Sawmill 1/2'), same name 0, expected Sand 11.52 at 2.3 km: the priced buyers (one `buyers` request per good, answered 429 in bursts) had not arrived when the 8 s cap of `pickStop` ended the wait. New `PARSE.listEnd(texts, heldMs, elapsedMs, burst, o)`: quiet game or a list with a priced buyer is judged exactly as before (`PARSE.listDone`, 8 s cap); an unpriced list while `PARSE.inBurst` (5 answers within 5 s, same limits as `calm()`) waits until its size held `ROUTING.listBurstHoldMs` (10 s), at most `listBurstCapMs` (16 s). The burst flag is sticky during the wait (a burst seen at any poll counts). The 'stop not offered' journal line now ends with `[list waited N ms, 429 burst yes|no]`.
- Unchanged: `calm()` before every editor open and reopen (v0.34.31; live Dec 19 10:14: 'waited 2055 ms' and 'waited 3859 ms'), `PARSE.listDone`, `openOptions` (two equal reads 150 ms apart).
- Tests: `PARSE.inBurst`, `PARSE.listEnd` (quiet 6 s/8 s as before, burst waits 10 s/16 s, priced list unchanged, empty list), source guards for `pickStop` (burst flag, `listEnd`, diag suffix) and the two `ROUTING` limits.

## 0.34.31
- Routes: pacing after a burst of HTTP 429 answers. The page's own fetch wrapper (already present for `/api/depots`) now also notes the time of every 429 answer (status only, nothing of the request or answer is read). Before a route editor is opened (`openEditor`) and before the reopen of a missing-price read in `fixRoute`, `calm()` holds back while `PARSE.calmWait` says so: at least `ROUTING.calmMin` (5) answers within `calmWindowMs` (5 s), then until `calmQuietMs` (2 s) have passed without one, at most `calmMaxMs` (8 s). Quiet game: 0 ms, no change. Waits of 0.5 s or more are logged ('waited N ms for the game's rate limit'). Evidence: the recorder of the 09:43 pass (444 of 600 calls 429, `buyers?good=` 107 of 127, `routes/vehicles` 107 of 212) and of the 10:04 pass (97 of 177 `buyers`, 131 of 471 `routes/vehicles`, 310 other 429); every missed first read and every `not even then` fell in the minutes with 100-300 answers. No Retry-After header seen. The 429 rate is mostly the page's own polling (`lessons`, `tutorial`, `company`, `market`, `projects`), so the guard cannot lower it, it only stops the script from adding editor opens on top of a burst.
- Tests: `PARSE.calmWait` (below the minimum, burst, quiet since, cap, old hits, empty), `calm()` against a fake clock, source guards (`openEditor` and the reopen call `calm`, the fetch wrapper records only the 429 status and reads no header).

## 0.34.30
- Routes: the first read of a buyer's price lines now waits `ROUTING.priceSettleMs` (800 ms) after the first line for the lines of the other goods the route carries (`priceWait(row, limit, want, settle)`). The editor asks for the buyers of each good on its own (`GET /api/production-buildings/<id>/buyers?good=<good>`, one request per good, seen in the page's network list on Dec 19), so the lines arrive one by one. Live Dec 19 08:55:47: Route 17's row was read as `{Limestone: 5.43}` only, while by hand it shows Gravel, Sand, Limestone and Concrete; the list after the stop cut showed 'buys Sand' only, so no good was shared and Quarry 1 ended 'stop not offered' (list 94, same name 9).
- Routes: `PARSE.presentBuyer(current, list)` finds the route's present buyer: by shared goods and prices as before (`PARSE.sameBuyer`); only when no entry of that name shares a good with the row, the single entry at the same distance (0.05 km) stands in. Two entries at that distance, no km, or any entry sharing a good: no match, as before. The journal says 'found by its distance' when it was used. The row's km comes from the Ship panel (`job.near`) and can be measured from another stop than the list's, so this is a safety net behind the complete read, not a replacement for it.
- Tests: `PARSE.presentBuyer` (Quarry 1 case, ambiguous, no km, shared good with another price), `priceWait` settle (lines arriving one by one, never completing, settle off), source guards for both.

## 0.34.29
- Routes: the first read of a present buyer's price lines in `fixRoute` waits `ROUTING.priceWaitMs` (1.5 s, was 3 s) before the editor is reopened, through the new `priceWait(row, limit)` (ms until the lines showed, -1 = none). By hand the lines show 28-169 ms after the stop opens (Dec 19, Routes 29 and 37, 4 of 4 tries, all three lines at once), and lines that are missing never came later in the same editor (Dec 18), so the rest of the 3 s was dead time on every affected route. The `seenPrices` fallback (12 h) and the single editor reopen are unchanged.
- The journal line 'price lines came back only after reopening the editor' now ends with `PARSE.waitDiag`: `[first read N ms | no lines in 1500 ms, fresh editor N ms | no lines]`, so the next pass shows what the first read really took (cause of the missed first read is still unknown: not reproducible by hand).
- Tests: `priceWait` against a fake clock (lines at 300 ms, never, never beyond the limit), `PARSE.waitDiag`, `ROUTING.priceWaitMs`, and a source guard that `fixRoute` uses it for the first read and keeps the single reopen.

## 0.34.28
- Routes: `PARSE.listDone` waits up to 6 s (was 2 s) on a buyer list that holds no priced entry; `pickStop`'s 8 s cap still ends it. Live Dec 18 22:58: Quarry 1 'stop not offered … list 52' (pickups, drop-offs and the Sawmills only, no priced buyer yet).

## 0.34.27
- Routes: the price read of a present buyer takes every priced line of its row (`PARSE.sellPrices`), not only the goods the script expects. Live Dec 18 22:50: Routes 29/37 showed Sand and Limestone lines and no Gravel, so 'price lines came back only after reopening' and 'its present buyer is not in the list' fired. The present buyer is now matched with `PARSE.sameBuyer` (shared goods).
- Routes: prices in the 'keeps its buyer' and 'would set' messages go through `PARSE.eur`, so a missing price cannot throw `reading 'toFixed'` (Quarry 1 'page not as expected').

## 0.34.26
- Routes: `pickStop` no longer ends its wait on the first, unpriced loading step of the buyer list (Dec 18 21:20: list 48 = pickups/drop-offs only, no Port near Sankt Peter): `PARSE.listDone` needs a priced buyer plus 1.5 s without growth, or 2 s without growth when nothing priced came (8 s cap kept).
- Routes: `freshLap` does not read until the editor shows the stop count the last edit led to (`touch(rows)` in pickStop and cutStops).
- The skip rule of 0.34.25 is now `PARSE.skipNoLap` and covered by tests.

## 0.34.25
- Routes: a candidate buyer whose lap the game does not show (live Dec 18 21:15: Cement works 1 after Construction site near Wülfrath, editor shows 'End: back at Cement works 1, stop 1' and no lap line for 10 s) is skipped and logged instead of ending the whole building's pass. The first try (the present buyer / the first shortlist entry) still must read.

## 0.34.24
- Routes: the editor's lap line keeps the OLD figure for about 0.55 s after a stop is added, removed or switched (live trace Dec 18 21:07: e.g. 17.43 -> 14.92 min 544 ms after the buyer stop was in). Buyers were ranked on the previous stop's lap. `freshLap()` now waits until the figure changed and held 150 ms (or 1.5 s passed) after the last edit (`touch()` in pickStop, setActions, cutStops); used for all lap reads after an edit.

## 0.34.23
- Routes: a buyer that is not in the stop list is reported as soon as the list has stopped growing (1.5 s without a change) instead of after a fixed 8 s; the failure line also says the first and last entries of the list and the stops in the editor (Dec 18 20:58: list 50, no Mettmann; dry run 21:0x: list 100, no Port near Sankt Peter).
- Routes: 'lap not readable' now says what the editor shows around its End line (`PARSE.lapDiag`); a dry run logs 'Routes: lap trace' (how the lap line changes in the 3 s after a buyer stop is added: the line still showed the old lap 0.1 s after adding a stop on Dec 18).

## 0.34.22
- Routes: 'stop not offered: <buyer>' (Dec 18 20:43 and 20:52: Quarry 1 'Construction site near Mettmann', Forestry 2 'Port near Sankt Peter') was a wrong match, not a missing stop. The buyer was found again in the list by name, km AND every price; but the list shows only the goods the route carries at that moment (expected Gravel + Concrete, list 'buys Concrete') and the km depends on the stop before, so it never matched. `PARSE.sameBuyer` now compares the name and the goods both sides list (at least one, all at the same price); 9 sites share the name Mettmann, the price tells them apart.

## 0.34.21
- Routes: 'stop not offered: <buyer>' now says what the stop list held: its size, the entries that carry the buyer's name exactly as the game shows them, and the km and prices the script expected (`PARSE.optionDiag`). Dec 18 20:43: Quarry 1 'Construction site near Mettmann' and Forestry 2 'Port near Sankt Peter' were not found; the cause is read from this line.

## 0.34.20
- Routes diag: the Dec 18 20:35 diag line (Route 40) was cut after 900 characters of HTML, before any price line. It now logs the stop row's text (`text0`, head and end), the END of its cleaned HTML (`tail`, last 700 characters) and `PARSE.diagRow` builds both. After that it waits once more up to 1.5 s for price lines and logs `late=prices after +1.5 s {...}` or `late=none after +1.5 s` (`text1` is the row text after the wait). Prices that show up in that extra wait are used. Only runs when a route's buyer lines are missing even after the fresh editor.

## 0.34.19
- Routes: when buyer price lines are missing even after a fresh editor, a 'diag' journal line records the stop row's HTML, its expanded state and the page visibility, to find the cause (by hand the lines always show within 0.3 s).

## 0.34.18
- Service: a truck whose service costs more than the EUR 1,500 limit is skipped for 6 h instead of being opened again every pass (#35 was opened every 4 min). The game has its own auto-service rule on each vehicle page (Service below N % when arriving home, or on a schedule): that is the way to cover such trucks.

## 0.34.17
- Routes: missing buyer price lines go straight to a fresh editor after 3 s (measured on Dec 18: in 3 of 10 routes per pass the lines were missing; reopening the stop never fixed it, reopening the editor always did). Saves about 12 s per affected route.

## 0.34.16
- Rigs: after buying, the script first gives the game 2.5 s to couple the trailer itself (it does, on purchase) and re-reads the depot before calling a coupling failed; a bought Schwerzug #111 had ended the pass with 'trailer was not coupled' although it was coupled.

## 0.34.15
- Routes: a half-rendered editor (missing truck tick box or action switch) no longer ends the whole pass with "Cannot read properties of undefined (reading 'checked')": ticking and setting a stop wait for the box, and a TypeError inside one building is reported for that building and the pass goes on (Unsafe still stops everything).

## 0.34.14
- Routes: the stop list is read when it stops growing (two reads 150 ms apart agree) instead of after a fixed 500 ms: the list arrives in steps (50, then 100 entries), which gave "no buyer price" / "list 0" now and then.
- Routes: warehouses are skipped silently (no recipe by design, seen live).
- Routes: an empty buyer list says "no market buyer yet for Grain" (our mills are the only buyers) instead of "no buyer for".
- Routes: a log line says when the price lines only came back after reopening the editor, so the fault can be counted.
- Rigs: payback limit 5 days (was 3): the user's Dec 18 rule is to spend everything on profitable uses.

## 0.34.13
- Routes: a route that sells its factory's product (quarry -> concrete plant -> buyer) shows a price for the product, not for the source's goods; it is left as it is instead of reported as unreadable.

## 0.34.12
- Routes: if a buyer's price lines are still missing after the two stop reopenings, the editor itself is closed and opened again once (by hand the lines show within 2 s every time, so the gap is a one-off render fault).

## 0.34.11
- Routes: when the game shows no price lines for a route's buyer (routes 17, 19, 39, 40 on Dec 18), the pass uses the last price it read for that route (at most 12 h old) instead of giving up on the whole building. 'no buyer for' notes now say how long the list was.

## 0.34.10 - bus pass no longer stops with "names not readable" while new bus stops are being built (they have no name line yet)

## 0.34.9
- Routes: buyer price wait trimmed to 6 s per try (live it shows after about 4 s; waitFor returns as soon as it is there), 2 retries with a 0.6 s pause: worst case 18 s instead of 33 s.

## 0.34.8
- Routes: reading the buyer price waits up to 15 s and retries twice (the price list of an opened sell stop loads a few seconds late, seen live on Route 36 and 19 on Dec 18).

## 0.34.7 (Dec 18 2026)
- Routes: the cash floor for buying rigs falls from EUR 150,000 to EUR 20,000 (user rule: never hold money back, see CLAUDE.md 'Never save money for later').

## 0.34.6 (Dec 17 2026)
- Recurring: stricter again (user order): at least EUR 600 a night and EUR 450 per truck hour. Trucks are needed for hauling from production buildings (a rig on a goods route earns about EUR 350-420 per hour), so a recurring contract only gets night truck time when it clearly pays more than that.

## 0.34.5 (Dec 17 2026)
- Recurring: stricter choice of new contracts (user order). A contract must now earn at least EUR 400 a night AND at least EUR 250 per truck hour (loads x lap), so small ones like Essen -> REWE Koch (EUR 254 a period) are never accepted and never block new accepts.

## 0.34.4 (Dec 17 2026)
- Bus: a line never gets more than 20 stops (the game refuses 21: no lap time, "game refused the line"). Extra stops stay loose for a new line.

## 0.34.3 (Dec 17 2026)
- Jobs: no daily accept cap any more (user order); `maxPerDay` is 1e9. The hourly cap of 200 and the 15 s look interval stay.

## 0.34.2 (Dec 17 2026)
- Jobs: hourly accept cap raised from 80 to 200 on the user's order (day cap stays 500; look interval of 15 s and the reads per look are unchanged).

## 0.34.1 (Dec 17 2026)
- Jobs: hourly accept cap raised from 40 to 80 (the user hit it at 19:26 with real, paying accepts and the button idled; reads stay spaced by the 15 s look interval, the cap is only a runaway backstop; day cap stays 500).

## 0.34.0 (Dec 17 2026)
- Bus: when the game answers "Could not load the statistics." (or the page is slow), the line is no longer skipped: stops are still added and ordered, buses ticked, and the interval is left alone (never tuned or paused without a profit figure). Waits up to 25 s for the page.

## 0.33.1 (Dec 17 2026)
- Jobs: reading an offer took 8-10 s because the script waited 4 s for a vehicle answer and then 6 s for a calculation the game never shows when no truck of that kind is free. Now: 3 s for the answer, 3 s for the calculation, and "No free vehicle can take this cargo now" ends the wait at once. A smaller load of a cargo kind that got that answer rules out bigger loads with an equal or shorter deadline until a truck is freed (`noFree`). Reads are now 2-5 s.
- Jobs: up to 8 reads per look (was 5), look every 15 s (was 20 s): 32 requests a minute at most, so the whole offer list (50-70 offers, expiring in 5-17 min) is seen before the good ones expire.
- A bad verdict is re-read only after a truck came home and 90 s have passed; before, the same 5 offers were re-read every pass and the rest of the list waited.
- Check-up result (Dec 17, 12:25-12:45): all 14 reserved trucks are really on a route (goods routes, Hessler-EDEKA, Route 34); idle trucks are box trucks without matching offers, and bulk offers (27-40 t, up to EUR 3,400) find no free tipper: see roadmap.

## 0.33.0 (Dec 17 2026) - recurring overhaul
- The night function now knows the whole fleet from the game's own `/api/depots` answer (model, cargo kind, capacity, condition, reserved, in service, out on a job) and plans with every truck type: general cargo, refrigerated (Cityliner Frost), bulk (Kiesel / tipper rigs), liquid, with the real capacity of each. Nothing is filtered: the cargo chips and the depot filter are reset before every read, and offers of every depot and cargo kind are judged.
- Planner `bestPlan`: fewest trucks that carry the units, own (free) trucks before shared ones, cheaper truck first; at most 5 trucks per route (the game's limit).
- Several accepts per pass (4), best night profit first, up to 16 a day, accepted until 23:55. After every change to a route the page is reloaded (see below) and the next pass continues from a complete list.
- Departure conflicts: read from the route list ("N departure conflicts"); a route with conflicts or with trucks that cannot drive it is repaired, but not again within 3 h (no endless repair loop).
- Fixes found by live tests: (1) the game refuses to save a route with a truck ticked that is out on a job right now: such trucks are not planned; (2) route editor: untick old trucks before ticking new ones (5-vehicle limit); (3) trucks already on a route are hidden in a new route's list: each daily route is asked for its own ticked trucks; (4) the Routes list shows only the newest routes after any change until the page is reloaded; the script reloaded the page after each change and ignores a list far shorter than the last one (it had created 5 duplicate routes, deleted again); (5) a truck on two routes reads "A and B".
- Only PLA routes are checked for missing trucks, so the user's own routes never block accepting.

## 0.32.3 (Dec 17 2026)
- Bus: with two or more lines, a bus stop that is on no line joins the line whose stops are nearest (within 2.5 km, positions from the game map). Before, loose stops were left alone for ever (v0.28.0) so three new stops stayed unused. Far stops stay loose for a new line.

## 0.32.2 (Dec 17 2026)
- Cargo filters: every pressed cargo chip (General cargo, Refrigerated, Bulk, Liquid, Container, Heavy / oversize) is switched off in the offers, your contracts and the recurring lists, so nothing is filtered out. Before, the script turned General cargo and Bulk on.

## 0.32.1 (Dec 17 2026)
- Fix: the game moved the list of free vehicles into a floating card, so the script read an empty list and reported "All trucks are busy" while up to 23 trucks stood at home. The card is read first, the old place stays as a fallback. Live test: 23 idle trucks found, jobs accepted and sent, idle count fell to 10 within 80 s.

## 0.32.0 (Dec 16 2026)
- Jobs overhaul, with the developer's wider permission (CLAUDE.md): the script uses what the page itself already loads.
- Opening an offer no longer needs the Pay and Deadline toggles: the profit, costs, delivery time and spare time come from the game's own vehicle answer (checked equal to the Calculation block). The score uses the number of vehicles the game plans, so semis that carry more rank higher.
- Which vehicles may carry a cargo kind is learned from that answer (`cats`): General cargo, Bulk, Refrigerated, Liquid, Container (TEU), Heavy or anything new. Offers of any cargo kind and unit are read and considered; a new kind is logged.
- Free trucks are counted by number for every model (vans, reefers, Schwerzug and any new truck), not only three models; the service list covers every truck model too.
- Follow-ups also cover bulk-like kinds other than General cargo.

## 0.31.6 (Dec 16 2026)
- A buyer stop whose price list comes without our good is closed, opened and read once more; the error shows more of the text read.

## 0.31.5 (Dec 16 2026)
- Reserved is now set through each vehicle's own page (opened from its depot panel); the Fleet table was too slow to load and is no longer needed. Reserved vehicles are remembered. Buyer-price errors now show the text read.

## 0.31.4 (Dec 16 2026)
- Live: the first purchase worked (Schwerzug + Low-loader, depot 3). Fixes: the real shop text is parsed (class headings, body, load, tier; fixtures are real now), trailer coupling picks the trailer button that appears inside the tractor row, rig prices and sizes follow the shop.

## 0.31.3 (Dec 16 2026)
- Fix found live: the Fleet page can take longer than 20 s to fill; it is waited for up to 40 s, and an unreadable Fleet page only skips the Reserved step.

## 0.31.2 (Dec 16 2026)
- Fix found live: a building that cannot be served (Farm 3: no buyer for its grain) is a note now, not a stop of the whole routes check.

## 0.31.1 (Dec 16 2026)
- Fix found live: the buyer price text and the lap time arrive a moment after a stop opens or changes; both are waited for now. The reefer model is no longer reported as unknown.

## 0.31.0 (Dec 16 2026)
- No pause between clicks any more (user, Dec 16: "get completely rid of the waiting period between clicks"): every click waits only for the game's own answer (`waitFor`/`need`); fixed settle times are cut to a quarter (`nap`, `S.settle`), polling is 60 ms.
- Click audit trail: `__plaAdvisor.clicks()` lists what was clicked and when (purchases marked BUY).
- Learning: every shop visit stores model, class, load and price (`__plaAdvisor.models()`) and logs new models; goods a recipe shows that the table does not know are carried by their unit (t: tipper rig, pallets: box rig) and remembered; a vehicle model outside the rig table is logged once instead of silently ignored; vehicle loads come from the learned shop data when the table lacks them.

## 0.30.0 (Dec 16 2026)
- Routes (user, Dec 16: "overhaul the routes script to do this in an optimal way automatically"): the routes button now builds and keeps what was done by hand: rigs for every production good (tipper semi 27 t, box truck, heavy Schwerzug + low-loader 35 t for logs and timber), feed loops (farm -> mill, no buyer) and chain loops (forestry -> sawmill -> buyer of the timber, the sawmill gets no route of its own), new routes without depot return and with "Never" pause, vehicles on managed routes set to Reserved, and missing rigs bought within limits (payback up to 3 days, cash stays over EUR 150,000, 2 per check, 4 a day), coupled to a trailer, and the routes finished by a second check 2 minutes later. Untested live: press the routes button once in your own browser and read the log.

## 0.29.0 (Dec 14 2026)
- Routes: each source's output is shared out once among factories (two plants, two quarries); hand-made routes (farm to mill) count as supply; an extra truck must add at least EUR 2,000 a day.

## 0.28.1 (Dec 14 2026)
- Truck service: a depot with only a reefer no longer stops the check.
- Routes: a factory already covered by one source is not fed from a second one; a route's vehicle need uses its trucks' real load (semi 27 t).

## 0.28.0 (Dec 14 2026)
- Recurring: a contract served by one of your own (not `PLA`) routes is left alone: no warning, no block on new contracts.
- Recurring: offers in other units (containers, TEU) no longer stop the check.
- Bus: with two bus depots, a stop on no line is no longer added to the main line.

## 0.27.0
- Advisor "check now" no longer lists surplus stock on the market (listings rarely sold and blocked building storage). Goods routes sell instead.

## 0.26.1 - 2026-12-14
- Jobs: free semis are listed as "... + Trailer #n" and were not counted; now they are.

## 0.26.0 - 2026-12-14
- Jobs: semi tractors (Norrig Zugpferd with tipper trailers) count for bulk jobs, each as three free tippers, and are serviced like the other trucks.

## 0.25.2 - 2026-12-14
- Routes: factory recipes are read again (the game writes "... become ..."), so the mill and concrete plant are no longer "left alone".

## 0.25.1 - 2026-12-13
- Advisor market rule (user): no more "90 % full, keep half". Each "check now" lists everything above a 30 t cushion at the top price (lots of at least 20 t). The route keeps living off new production.

## 0.25.0 - 2026-12-13
- Advisor "check now" now acts before it advises (user): (1) learns free skill points of every depot, bus depot, quarry and HQ in the order of the game plan, keeping points for a dearer planned skill; it never picks a branch except Heavy haul on truck depots. (2) A production stock at 90 % or more is listed on the market at the highest allowed price, keeping 50 %.
- Building stock is still read when a listing adds a "reserved" line.

## 0.24.5 - 2026-12-13
- Bus: a line on "Time bands" keeps its timetable. Before, the next check would have replaced the rush-hour bands with "Every N minutes". Stops, round trip and ticked buses are still looked after.

## 0.24.4 - 2026-12-13
- Bus: new stops are placed by their position on the map (shortest straight path). Before, neighbours were swapped while the game's lap got shorter; the lap includes the depot legs, so line 2 ended up going south and then back north.

## 0.24.3 - 2026-12-13
- Bus: after stops are added, the interval stays for a full service day (16 h) before it is judged. Before, 3 hours of losses on brand-new stops already slowed the bus down, which lowers satisfaction.

## 0.24.2 - 2026-12-13
- Says when it stood still: if a button was on and nothing ran for more than 10 minutes (page closed, computer asleep), the next start logs "!! not running 22:39 to 08:16 ...". It also shows under problems in "check now" and the journal.

## 0.24.1 - 2026-12-12 (full checkup)
- Recurring: the Fleet page (Reserved trucks) is read once every 30 minutes, not on every pass - opening it made the game prefetch about 65 pages each time. Pressing "Start recurring" reads it again.
- A follow-up plan is forgotten once its job is sent, so a later job with the same route, size and pay cannot pick up the old plan.
- Bus: "EUR x/day after upkeep" is shown only after 3 hours of service at the current setting; before that it says "measuring".

## 0.24.0 - 2026-12-12
- An offer that cannot be read no longer switches the jobs button off: it is skipped and logged. The button stops only when most offers are unreadable three looks in a row (the game has changed).
- "1 pallet" offers and distances of 1,000 km or more are now read.
- Journal: sent jobs, warnings and errors are saved in the browser (last 500). "check now" adds jobs sent, follow-up looks and problems of the last 12 h under "Facts used"; console: `__plaAdvisor.journal(hours)`.
- Follow-ups: offers a busy tipper can still reach are looked at first (short, near, fewer trucks); the log says why one was rejected.

## 0.23.0 - 2026-12-12
- Night routes no longer block every box truck. Each truck is judged from the game's own figures: one on no route may work all night; a route truck may take a job if it is home 10 minutes before its route leaves. Before, all box truck jobs stopped by the clock (from 00:00 to 06:00, and earlier for jobs that would run past 00:30).
- A truck still out when the first departure is due is not put on a route.
- Tippers and follow-ups are checked against their routes the same way.

## 0.22.1 - 2026-12-12
- Follow-ups: with no truck free the game reports a driving time of 0, so the loaded leg was missing from the time check. It is now worked out from the distance (seen on the first live follow-up, which still had plenty of time).

## 0.22.0 - 2026-12-12
- Follow-ups for bulk: when free tippers cannot carry a load (or none is free), the jobs button may accept it and send busy tippers that go there straight after their current drop-off. Decided before accepting, from the truck times the page itself loads: 10 minutes to spare, condition 45 % or more, at least EUR 100 per truck after driving costs. One offer is looked at per minute at most.
- A plan that no longer fits after accepting, or a failed send, switches follow-ups off for an hour.
- Normal jobs use a busy truck only as the last resort (before, a fallback could tick one without checking its time).

## 0.21.0 - 2026-12-12
- Offer log: while the jobs button runs, every offer is noted with size, pay and what became of it (taken by the script, ran out, vanished). It only reads the page. The Advisor shows a summary; `__plaAdvisor.offers()` gives the raw data.

## 0.20.0 - 2026-12-12
- Paused routes are seen again: the game shows them with an icon only. Before, the script never resumed a route, never deleted an ended night route and counted a paused one as covering its contract.
- Recurring and jobs say why an offer is not accepted (e.g. depot already at 4 of 4 recurring contracts). Accept greys out a moment after opening; the script waits for that.
- Skill points: the Advisor uses each building's live running cost; a new quarry is counted without skills. Amounts with decimals are read.
- Goods routes report "carries X of Y t/h made". A second tipper must earn more than it would on bulk jobs.
- Double-click on a window title puts the window back again.

## 0.19.0 - 2026-12-12
- Both windows (buttons and Advisor) can be dragged by their title line. The place is remembered; double-click the title to put a window back.

## 0.18.2 - 2026-12-12
- "recurring entries not readable": a running contract whose countdown is worded differently (suspected at a period change, wording not yet seen) is still read. The error now names the entry, or how many were expected and found.
- A one-off Recurring error no longer stays in red for up to 10 minutes: the next check runs in full and clears it.

## 0.18.1 - 2026-12-12
- Recurring leaves "Reserved" vehicles alone (read from the Fleet page; the route editor does not mark them). A night route that has one is re-planned without it.

## 0.18.0 - 2026-12-12
- Recurring builds a timetable of every truck's night (route departures, lap times, ticked trucks, "lowest-numbered ready truck goes"). A truck already on a route can take another contract in its free time. A contract is accepted only if no other departure loses its truck; a departure without a truck shows in red and the route is repaired. The log line "Night free:" lists each box truck's free slots.

## 0.17.3 - 2026-12-12
- Every button (and "check now") gets to its starting point itself: leaves other game pages, closes route or line editors and vehicle pickers, opens the Contracts list, resets the depot filter. After a press at once; later only when you have not clicked, typed or scrolled for 1 min (5 min with an editor or picker open).
- New night routes are planned with the lap time the route editor shows, not only the estimate.

## 0.17.2 - 2026-12-12
- The Advisor runs only on "check now". It no longer starts when a button is pressed or every 30 minutes, so it does not hold up jobs, recurring, bus or routes. Pressed while the script is busy, it runs after the current step.

## 0.17.1 - 2026-12-12
- Service: a truck already in the workshop no longer reads as "wrong page", and one truck's error does not skip the others.

## 0.17.0 - 2026-12-12
- Advisor, tippers: judged from the bulk offers seen (typical profit per tipper load, loads a day, how many tippers the offers could keep busy) instead of half an average truck and idle time. Counts only tippers free for jobs (goods-route tippers subtracted), says how many loads need more at once, and that taking bulk frees offer slots.

## 0.16.0 - 2026-12-12
- Service numbers read from the game: EUR 12.50 per condition point, 15 min + 30 s a point (-7 % HQ skills), wear 1.3 points per 100 km, breakdown risk at 30 %. Confirm button is "Pay EUR x and service"; above EUR 1,500 it is left to the user; a route truck is not booked between 23:30 and 06:00.
- Jobs button services trucks: about every 10 minutes it reads each depot; a truck below 40 % gets no more jobs, and once it is home the script presses "Service" on its page. An accepted job still uses it (down to 30 %) rather than failing.
- A job left waiting for a truck is sent after a minute (reload, crash, failed attempt). A failed send no longer switches the button off.
- An unexpected error is retried after 30 s, 1 min, then every 5 min instead of stopping. Unreadable offers stop it only on the third pass in a row.
- New lock and job counter names, so an older copy still open in another tab can be blocked.

## 0.15.0 - 2026-12-12
- Fourth button "Start routes": manages the goods routes of production buildings. Sells to the most profitable buyer (price, distance, real lap from the editor), feeds an own factory first when processing pays more than selling the inputs, creates a route for a building without one, adds a second vehicle when one cannot keep up, resumes a paused route. Edits routes in place, never deletes.
- First live run: Route 4 moved from EUR 12.43 (0.5 km) to EUR 14.32 (3 km).

## 0.14.0 - 2026-12-12
- Advisor knows what limits the offers: offer slots per depot, open offers per kind, new offers per hour (counted by the jobs button, no extra requests) and where more slots come from. It only says "buy a truck" if offers were left over while all trucks were busy.
- Fixed advice: depot level 4 also adds 2 truck places and 3 offer slots, not only trailers.

## 0.13.0 - 2026-12-12
- Advisor window: the route check now also reads finances, bank and depots and says what to spend money on next (trucks, another quarry, building and depot levels, buses, repaying loans), with cost, gain per day, payback and the facts used. It only recommends. The "Routes:" lines moved from the panel into this window.

## 0.12.0 - 2026-12-12
- Route watch: about every 30 minutes, while any button is on, checks the routes of your production buildings and lists what to improve (paused route, stalled or full building, unspent skill points, a better buyer). It only reads; it changes nothing.
- Never clicks Demolish, Relocate or "Send ... t of ..."; the bus check now also gets back from an opened production building.

## 0.11.0 - 2026-12-12
- The log under the buttons shows each thing the script does, starting with the button press; repeats are counted on one line.
- Fixed: pressing a button with another tab or a stop page open did nothing but show "open the Contracts list"; it now opens that list itself.

## 0.10.0 - 2026-12-12
- Jobs button takes bulk jobs too and sends tippers (Stoltra Kiesel, 10 t, up to 4 per job); box trucks and tippers are counted separately. A cargo filter that hides general cargo or bulk is switched back on.

## 0.9.1 - 2026-12-12
- Fixed: since 0.9.0 the recurring button could not create or repair night routes or accept recurring offers ("find is not a function"): the bus line editor had the same function name as the route editor and replaced it.

## 0.9.0 - 2026-12-12
- The bus button now checks every line: it opens each one, turns "Round trip" on, adds stops that no line serves (shortest lap order), sets "Every N minutes" and tunes it on the line's own profit, and pauses lines that only repeat another's stops or have no bus. With no line it creates one. Lines are changed in place, never deleted.
- Fixed: amounts written "+€17.03" on the statistics page were not readable. Fixed: an open stop page no longer blocks the button.

## 0.8.1 - 2026-12-12
- Jobs button counts only idle trucks (Stoltra Cityliner): the game's "free for a job" list includes the bus and the tipper.
- For use under Tampermonkey: matches the whole site and shows the panel only in the game, re-attaches the panel, runs in one tab at a time.

## 0.8.0 - 2026-12-12
- Third button "Start bus": keeps one bus line `PLA` (Every N minutes, 06:00-22:00), ticks every bus on it, tunes the interval by line profit, pauses it if it loses money even every 60 min, shows profit per day after upkeep. Buys nothing.
- Dry run: `await __plaAdvisor.bus()`.

## 0.7.1 - 2026-12-12
- Reads named routes (name on its own line above "Route N"); 0.7.0 stopped with "route list not readable" after creating them.

## 0.7.0 - 2026-12-12
- Two buttons: "Start jobs" (one-off contracts) and "Start recurring" (recurring contracts and their routes), each remembered on its own.

## 0.6.0 - 2026-12-12
- Recurring contracts: accepts profitable ones it can carry, creates night routes (00:30-05:45), repairs, resumes and removes its own `PLA` routes. See docs/failure-cases.md.
- Day jobs no longer take a truck that would miss a night departure.
- Dry run for testing: `await __plaAdvisor.night()`.

## 0.5.1 - 2026-12-12
- The 2-4.5 s pause applies only to clicks that load the server; toggles, closing an offer and Cancel are not held back.

## 0.5.0 - 2026-12-12
- One Start/Stop button and a status line; all other buttons, settings and the offer list are gone.
- Every free truck gets a job: any offer that makes money and arrives on time (no profit floors or reserve; caps only as backstop).
- Random 2-4.5 s between clicks. Timers run in a worker so a background tab is not slowed down.

## 0.4.0 - 2026-12-12
- Offers are remembered: only the front-runner is opened (two server requests each), and a rejected one only again after a truck came free.
- "Fill idle trucks" button: one job after the other until no truck is free or nothing is worth taking. Auto mode does the same, but only when a truck comes free or a new offer appears.
- Lower floors (EUR 80, 4 EUR/min) while more than 2 trucks would stay free.

## 0.3.0 - 2026-12-12
- Offers are matched by pallets, pay, route and km; the best one is re-read right before Accept (offers expire, new ones appear, trucks move). Offers about to expire are skipped.
- No accepted job is left behind: dispatch retries 3 times, then a red alarm; no new Accept while a job waits for a vehicle.
- Picker: only one open, worn trucks are swapped for healthy ones.
- Panel buttons are ignored while a run is in progress; typing in Settings is no longer overwritten.

## 0.2.1 - 2026-12-12
- Panel title shows the version from one constant (test checks it equals @version). Loans allowed in CLAUDE.md.

## 0.2.0 - 2026-12-12
- Parsers moved into one pure `PARSE` block (offer row, Calculation block, picker summary, condition) with unit tests and fixtures.
- Self-check button; script stops (and turns auto off) if offer rows can't be parsed.
- Picker fix: wait for "N pallets of N pallets" and a ticked truck before dispatching (v0.1.0 stopped at the picker once).
- Docs: README, CLAUDE.md, game knowledge, roadmap.

## 0.1.0 - 2026-12-12
- First version: offer ranking by profit per truck-minute, deep scan, accept + dispatch, optional slow auto mode.
