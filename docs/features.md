# Features: what each one does and why

Read this before changing a feature. Each entry: intention (what the user wants from it), behaviour, limits, open checks.
Keep it up to date with every change. Current version: 0.83.0.

**Measurement (0.43.0):** every 3 hours at most the Director reads profit and loss and the 7-day vehicle table; `__plaAdvisor.earnings()` shows per model what a vehicle earns and which are weakest. Nothing decides on it yet.

## Rules that apply to everything (user)
- The developer allows scripts that are not hyper-automated: slow, few server requests, a 2-4.5 s pause between clicks that load the server (never over 5 s).
- Click pacing (user, Dec 16): none. Clicks wait only for the game's reply; settle sleeps are scaled by `S.settle` (0.25). Audit: `__plaAdvisor.clicks()`. Learning: `__plaAdvisor.models()` (shop models, classes, loads, prices), learned goods (`plaAdvisor.goods`), strange vehicle models logged once.
- Panel stays minimal: **one Start/Stop button** (user, Dec 22 2026): Start = engine, jobs, recurring, bus; Stop = everything off. The single buttons are behind "Details", warnings always show. No settings. New functions go under an existing button or run by themselves.
- Starting point (user, Dec 12, 0.17.3): every button gets to the map with the Contracts list itself (`goHome`): closes editors and pickers, leaves other pages, resets the depot filter. After a press at once; afterwards only when you have been idle 1 min (5 min with an editor or picker open), so it does not fight you.
- Both windows move by their title line (0.19.0), are kept on screen, and remember their place (`plaAdvisor.boxPos`, `advicePos`); double-click the title to reset.
- Every action shows in the log within seconds. Silence after a press is a bug.
- Keeps working in a background tab. Runs in one tab only.
- Never: terminate, sell, upgrade, demolish, relocate, spend coins, send goods (the `forbidden` check blocks these clicks). Buying: only the routes button buys vehicles and trailers for production routes (v0.30.0, user Dec 16), through its own narrow `buyClick`/`allowedBuy` guard; nothing else ever buys or builds.

## Jobs (button)
**Intention:** the player is short of cash and contracts are the main income, so no truck should stand idle.
**Does:** counts idle trucks (not buses), opens the best-looking offers to read the real calculation, accepts one that pays and arrives on time, sends trucks, repeats. General cargo with box trucks (15 pallets, max 2), bulk with tippers (10 t, max 4).
**Choosing:** any profitable on-time job is good enough; ranked by profit per delivery minute and truck. Skips trucks below 30 % condition. Keeps each truck clear of its own route departures (below).
**Limits:** max 200/h (was 40 until Dec 17), no daily cap (user, Dec 17) (runaway backstop only). Stops with a red `!!` if an accepted job got no truck or the page cannot be read.
**Seen live:** bulk job with two tippers sent Dec 12 17:11.

**Truck service (v0.16.0, user Dec 12):** below 40 % (`S.serviceBelow`) a truck gets no more jobs; when home the script presses "Service" (costs money - asked for by the user). **Why 40:** cost is EUR 12.50 per restored point whatever the limit (about EUR 16 per 100 km), so only safety and downtime count. 10 points above the 30 % risk = 770 km, enough for one more day job (up to ~2.6) plus a night route (~5). 35 would not cover both; 50 (the game's "due") costs more visits (15 min fixed each). Dry run: `await __plaAdvisor.service()`. **Limit (v0.34.18):** a service dearer than EUR 1,500 (`S.serviceMaxEur`) is left to the vehicle's own auto-service rule and not tried again for 6 h.
**Recovery (v0.16.0):** waiting jobs are sent after 60 s; errors are retried, not fatal.
**Live (Dec 12 17:46):** #6 serviced by the jobs button at 39 % for EUR 765.50 (42 min, page shows "In service until ..."), next pass said "#6 is in the workshop", jobs went on. **Not run live:** the other 0.16.0 recovery paths (waiting job without a truck, retry after an error).

**Night routes, truck by truck (v0.23.0, user Dec 12: "fix night blocking problem"):** intention: a truck that is on no route, or is back in time, earns at night. The vehicles answer (read when an offer is opened) gives for each route truck `routes`, `nextDepartureAt` and `backInSeconds`. `missesRoute`: back + 10 min > time to the next departure (unknown figure = misses). `freeFit` accepts an offer only if free trucks that do not miss their route cover it, arrive with 8 min to spare and are at 40 % or more; the picker never ticks a truck that would miss. If the answer cannot be read, or names no route although night routes exist, box trucks fall back to the old clock rule (`blockOneOff`). Jobs note until when each truck is out (`plaAdvisor.away`); the night planner leaves a truck on no route out of a new or repaired route while it is still away at the first departure.

**Follow-ups (v0.22.0, user Dec 12: "build follow ups"):** intention: bulk loads bigger than the free tippers, and less empty driving home, by sending a busy tipper straight from its drop-off. Only after `pickBest` found nothing (or all trucks are busy). `followWorth` picks one offer from its row (at most one a minute, the same one again after 5 min); opening it makes the page load `/contracts/<id>/vehicles`, which the script reads as it passes (wrapped `fetch`, no own request). `followPlan`: free first, then the soonest busy; eta + 2 x handling + drive + 10 min <= deadline (the game gives drive 0 when nothing is free: then km at 4/min); condition >= 45; not reserved or in service; `followProfit` (0.75/km incl. the way home) >= EUR 100 per truck. After Accept exactly these trucks are ticked (`pickRow` reads "FOLLOW-UP" and the minutes); if they no longer fit, the normal fallbacks send something and follow-ups pause for 1 h (`plaAdvisor.followOff`). The plan is kept in `plaAdvisor.follow` for retries after a reload. Tippers only: box trucks share their nights with the recurring routes.

**Bus, time bands (v0.24.5, Dec 13):** intention: more buses at rush hour, set by hand, must survive the bus button. On a `Time bands` line it only adds stops, keeps round trip and ticks buses; it does not tune the times. Buses are now a priority (user: they run in the game by themselves).

**Bus, stop order (v0.24.4, Dec 13):** intention: every ride direct. Positions come from the game map's `stops` source; if it cannot be read the order is left alone and the log says so. The game's lap time is not used: it includes the depot legs, so a zigzag past the depot looked 38 s shorter than the straight line.

**Bus, new stops (v0.24.3, user built 3 stops Dec 13):** intention: a new network gets time to build demand; no interval change for 16 service hours after stops are added.

**Standstill notice (v0.24.2, Dec 13: the built-in browser stopped at 22:39 and nothing said so; trucks idled until 08:18):** intention: a silent stop is visible. While any button is on the loop saves `plaAdvisor.alive` every 30 s; a gap over 10 minutes is logged once as `!! not running ...`. It cannot keep the script alive: that needs an open page on a computer that stays awake.

**Unattended running (v0.24.0, user Dec 12: "im not gonna be online ... add or improve"):** intention: nothing small stops the jobs button overnight, and the night can be reviewed afterwards. An unreadable offer row is skipped and logged once; the button stops only with 3+ unreadable rows that are also the majority, three looks in a row. Journal: every non-routine log line is saved (`plaAdvisor.journal`, 500 entries; sent jobs with pay and follow-up flag), follow-up looks with their outcome (`plaAdvisor.followLooks`); shown by "check now" under Facts used and `__plaAdvisor.journal(hours)`. Follow-up candidates are ordered by how much time is left for a busy truck to get there (`followOrder`); what is accepted has not changed.

**Offer log (v0.21.0, user Dec 12: research the offer flow):** intention: decide with data between truck slots and offer slots (Express or Heavy haul), depot level 4, more tippers or trailers. Each look at the list updates `localStorage['plaAdvisor.offers']` (3 days, max 2000): cargo, size, pay, km, first and last seen, how it ended (`taken` by the script, `expired`, `gone` = vanished early or accepted by hand, `unseen` = vanished while nobody looked). No requests. Only the list as a whole (not with a depot filter or unreadable rows). Summary in the Advisor's facts; `__plaAdvisor.offers(hours)` returns stats and entries. Only collects while the jobs button or the Advisor looks at the list, per browser. Not for recurring offers.

## Recurring (button)
**Intention:** earn overnight while the player sleeps, without using trucks by day.
**Does:** accepts recurring contracts it can serve between 00:30 and 05:45, keeps one route `PLA ...` for each, resumes or deletes its own routes as contracts renew or end. Compares what the game shows with what should be there, so it repairs itself.
**Truck timetable (0.18.0, user Dec 12):** each pass reads which routes every truck is ticked on (empty route editor) and simulates the night 00:30-05:45; free time per truck is logged ("Night free:") and used to accept and plan contracts, fewest trucks first, sharing a truck between routes when the times fit. Margins: new route lap x1.15 + 10 min, existing lap x1.1 + 5 min.
**Reserved (0.18.1, user):** trucks the user sets to "Reserved" (truck page -> Use) are for production/goods routes: no contracts, no recurring. Only the Fleet table shows it (`PARSE.fleetRow`); the route editor does not. Read at most once every 30 minutes (0.24.1, server load); pressing Start recurring reads it again.
**Open:** a shared truck has not been saved or driven live; an auto-service or delay affects both its routes.
**Limits:** only general cargo; max 6 accepts a day; never touches routes without the `PLA` prefix. All cases: `docs/failure-cases.md`.
**Live (Dec 12, 0.20.0):** resume and delete ran; a refused offer is logged with the reason.
**Overhaul 0.33.0 (user, Dec 17):** before bed the button sets up the whole night. Trucks come from `/api/depots` (every model, cargo kind, capacity), all cargo kinds and depots are offered, nothing filtered; up to 4 accepts per pass (16/day, until 23:55), best profit first; routes with conflicts are repaired once per 3 h; max 5 trucks per route; trucks out on a job are not planned (the game refuses to save them); after each route change the page reloads (Routes list is incomplete until then). Method and live findings: `docs/recurring-overhaul.md`. The older "Limits: only general cargo, 6 accepts a day" above is superseded.

## Director (button, v0.37.0)
One switch: jobs, recurring, bus and routes on, plus a loop that starts the matching fixer as soon as a problem is seen (a stalled building, a wrong bus interval, free skill points, a finished construction), retries once after 45 min, and logs what it cannot fix yet. Recipes (v0.38.0): when a building stands still because a good is made too little, the Director switches another building to make it, if nothing else goes short and a truck type can haul it. The fixers keep their own limits (the routes button may buy rigs). Skill points are learned by the Advisor's skill step alone, and only where the data shows points it can use. Building pages, buyer lists and unchanged routes are reused for up to 3 h (v0.38.2).

## Observe (console, v0.36.0)
`__plaAdvisor.observe()` lists what the Director would do (stalled buildings, bus intervals, wrong rigs, free skill points, timers, idle money) and which data is missing or old. It only reads; no button.

## Bus (button)
**v0.35.5:** the interval of an `Every N minutes` line is set from its lap time and number of buses; a losing line runs half as often and is paused when it still loses at 60 min.
**v0.35.4:** a bus serves one line only: the button never ticks a bus that another line has.
**Intention:** passenger income, but money goes into buses only once a line is shown to be profitable.
**Does:** about every 30 min checks every line: round trip on, adds unserved stops and orders them by their position on the map (shortest straight path, so no zigzag), tunes "Every N minutes" on the line's own profit, pauses lines that lose or repeat others, creates `PLA` if there is none. Buys nothing.
**Limits:** service hours fixed 06-22. With 2+ lines a loose stop joins the nearest line within 2.5 km (v0.32.3). Check-up method: docs/bus-checkup.md.
**Open:** tuning, pausing and adding stops have not run live. On Dec 12 the check showed a small loss after upkeep.

## Goods routes (button "routes"; v0.15.0)
**Intention (user, Dec 12):** handle the routes from a production building to a buyer or to another production building (not the recurring-contract ones): edit, delete or create them, whatever is best. Today selling gravel is best; once e.g. a concrete plant exists it may pay more to deliver the gravel there and sell concrete.

**Does (every 60 min and on button press):**
- Reads each production building: recipe (inputs, outputs, cost), stock, buyers with distance.
- Factory rule: feed it only if every input comes from an own building, `outputs - recipe cost - inputs at today's best price >= EUR 200/day`, and the factory's own output has a route. Factories are handled first.
- One route per producing building: `Collect at building -> Supply at factories -> Sell at one buyer`. What a factory has no room for stays aboard and is sold at the last stop.
- Buyer: present one plus the 3 most promising are tried in the editor, each with its real lap time; value = what the vehicles can move per day x price - driving. Changes only for >= EUR 200/day and 5 %, at most once per 6 h per route.
- Vehicles: bulk needs a tipper, flour a box truck; adds an idle one (max 2) if one cannot keep up. Never removes one.
- Creates a route ("Goods <building>") for a building without one; resumes a paused route once a load is waiting (also one the user paused: stop the button to keep it paused).
- After saving it checks stops, vehicles and the sell price; a mismatch turns the button off with a red warning.

**Limits:** only routes of exactly that shape are edited (others are left alone); never deletes; no vehicles for logs, timber, milk, dairy products; projects, market, warehouses and truck running cost on the factory detour are not judged; factory value ignores the detour.

**Open checks (not testable without the building):** adding a factory as a "Supply" stop, reading a factory's recipe text, creating a new route for real (dry run only).

**Dry run:** `await __plaAdvisor.routes()`; `routes({fresh: true})` plans as if no route existed.

## Advisor (own window, no button; v0.13.0, grew out of the route watch of 0.12.0)
**Intention (user, Dec 12):** a recommendation feature that checks everything in the game and says what the next game plan should be: are the production routes still good, and how should the money earned meanwhile be used (buses, bus stations/depots, buildings, trucks, depot levels, building levels)? It gets its own window that states its conclusions with the facts behind them. It never buys, builds, repays or resets anything.
**Acts first (v0.25.0, user Dec 13: "check for skill points and then use them ... check production buildings ... put a market listing for the highest possible price"):**
- **One ledger for materials (v0.58.2):** `PLAN.materials` answers "is there any left?" for upgrades, skills, pairs, trials and the expansion planner: every other factory is served first, on any route. docs/building-model.md.
- **Permissions (v0.58.1):** skills, investments (upgrades, vehicles incl. the routes button's trucks, loans for them) and repayment are each off until switched on: `__plaAdvisor.permit('skills', ['Mill 3'])`, `permit('invest', true)`, `permit('repay', true)`; `permits()` and the panel show them. Not in the backup: a new browser starts with all off. Depots, bus depots and HQ learn only when named.
- **Skill order (v0.58.1):** a building learns once every tree and buyer in its chain (shared goods, trucks, buyers) is read; skill pages open only with room in the request budget.
- **Production buildings and skills (v0.58.0, docs/building-model.md):** every production building, whatever its type, is judged from the game's own data; its skill tree is read when its page opens (at most 6 unread trees a pass) and its free points go to the best EUR a day per point that can be used. Unknown skills are reported and put off. The list below is only for depots, bus depots and HQ.
- Skills: reads each building's free points (panel) and HQ's (Company page); learns in the order of `SKILL_ORDER` (from skills.md). A planned skill that needs more points is waited for. Drawback skills are not in the list; a branch is only picked on truck depots (Heavy haul).
- Market: removed in v0.27.0 (user, Dec 14). Listings rarely sold and the reserved units blocked storage; goods routes sell instead.
Both show under "Done by this check". Only on "check now".
**Runs:** only on "check now" in the window (user, Dec 12: it must not start with the buttons or interrupt them; 0.17.2). If the script is busy, after the current step. "hide/show" collapses it. The last result is kept after a reload.
**Window:** Next step; Free to do now; Spend money on? (YES / NO / WAIT with cost, EUR/day, payback days, how sure, reason); Facts used.
**Reads:** Routes and Buildings tabs, each production building (status, stock, skill points, level-2 table, "Ship <good>" buyers), the route editor price (then Cancel), Finances (profit and loss table), Bank (loans, rate), balance and level in the header, its own idle-truck samples.
**Logic (`recommend`, pure, tested):**
- Box trucks: judged on how often one stood idle with no job (at least 45 samples): over 30 % NO, under 10 % YES, else WAIT; WAIT if hardly any offer is left over. Value = half of yesterday's contract profit per truck ("rough").
- Tippers (v0.17.0, user Dec 12: more tippers to clear the bulk offers clogging the list): from every bulk offer seen (last 48 h, max 200): median profit per tipper load x loads in 12 h x 0.5, less upkeep; capped by how many tippers the arriving offers could feed (half counted). Tippers on goods routes are not counted as free; the count comes from the jobs button's service pass. NO if one already waits over half the time. Recommends one at a time.
- Another quarry (+ tipper unless tippers stand idle): quarry output x the current buyer price minus running costs ("estimate": assumes it runs and sells all day).
- Building level 2: cost, batch and upkeep from the building's own table.
- Depot level 4 (+2 places, +3 offer slots): YES with no free place, WAIT if box trucks starve for work, else NO. New depot: WAIT if they starve, else NO.
- Offers (user, Dec 12: research what the number of offers depends on, because more trucks only pay with enough jobs): facts show slots per depot, open offers per kind, new offers per hour (needs 30 min of the jobs button) and sources of more slots. Findings: docs/game-knowledge.md "How many offers".
- Bus stop / bus: NO unless yesterday's fares were over twice the bus upkeep, then WAIT. Bus depot: NO while places are free.
**Route checks:** paused or empty route; building not "Running"; stock at 90 %; unspent skill points; building without a route; routes carrying less than it makes; better buyer (nearest ~10 buyers; drive estimate 0.5 min + 1 min per straight km, road km x 1.3; named from EUR 200/day and 5 %). `PLA` routes are left out (tied to contracts).
**Limits:** list prices are constants (`PRICE`, from docs/economy.md); land for a quarry assumed EUR 3,500; no other production chains yet (buyers unverified or cannot be hauled); warehouses, projects, market, skills of depots/HQ and truck wear not judged; only loops with one building and one buyer are compared.
**Open:** the tipper count comes from the service pass, so right after a purchase the advice is up to 30 min old. Truck verdicts need about an hour of samples; compare estimates with real results after a purchase.
**Ideas, not asked yet:** other chains (farm, concrete, forestry), projects and market, payback with measured building profit, acting on advice (needs user permission).

**v0.28.0 (Dec 14):** recurring leaves contracts with the user's own active route alone; with 2 bus depots the bus button no longer pulls unassigned stops into line 2 (so a second line can be prepared).

**Goods routes, rules as of v0.29.0 (Dec 14):** each source's hourly output is shared once among factories that pay to feed (several quarries and plants); hand-made routes such as farm -> mill count as supply; vehicle need uses the truck's real load (tipper 10 t, box 15 pallets, semi 27 t); an extra truck must add at least EUR 2,000/day; a route changed by the script is held 6 h. Not covered: new routes and added trucks only use rigid tippers/box trucks (put a semi on by hand), trucks are never removed, surplus grain on the farm -> mill route is not sold.

**Goods routes, rules as of v0.30.0 (Dec 16, user: "overhaul the routes script so it does the production-truck overhaul automatically"):**
- Rigs (`RIGS`): tipper (Norrig Zugpferd + Norrig Tipper trailer, 27 t, EUR 15,000) for Gravel, Sand, Limestone, Concrete, Grain, Cement (an existing Stoltra Kiesel also counts); box (Stoltra Cityliner, 15 pallets, EUR 7,500) for Flour; heavy (Grubner Schwerzug + Low-loader, 35 t, EUR 21,000) for Logs and Timber.
- Shapes: **sell** (source -> factories -> one buyer, as before); **feed** (source -> factory only, when the factory takes at least 74 % of the source's output); **chain** (source Collect -> factory Supply+Collect -> buyer of the product; when input and product are both heavy, e.g. Forestry N -> Sawmill N, same number first; the sawmill then gets no route of its own). Hand-made feed and chain routes are recognised (`shapeOfStops`) and only get more rigs (`topUp`), never re-routed.
- New routes try the depots in `ROUTING.depotFirst` (4, 6) first (v0.34.39); a depot with no free hauler of the rig is skipped.
- New routes: loop without depot return, empty-lap pause "Never", named "Goods <building>"; the lap is read from the editor.
- Reserved: every vehicle on a managed route is set to Reserved on its vehicle page (no contracts, no recurring), up to 6 per check.
- Money (v0.52.0, user Dec 20): (v0.57.0) no payback limit: what can be used is bought, upgrades first, and may borrow its shortfall while a day of profit covers a day of interest (docs/growth-policy.md). Night contracts need EUR 2,500 a night per reserved truck.
- Buying (user, Dec 16): when a route needs more rigs than are free, the missing rig goes on a shopping list and is bought only if `mayBuy` agrees (at least half of the rig in use, cash after purchase >= EUR 20,000 (`ROUTING.cashReserve`), max 4 per check (`buyPerPass`), max 12 per 24 h (`buyPerDay`), up to 6 vehicles per route (`maxVehicles`) since v0.34.39), at the depot that parks the class and has the most free places (`pickDepot`; semis only at depots 1-3). Only "Buy vehicle" and "Buy for EUR x" (x <= 110 % of the shop's list price) are clickable (`allowedBuy`); the general `forbidden` check is unchanged. The trailer is coupled by size, and a second check runs 2 min later to give the new rig its route.
- **Untested live** (written from the Dec 16 hand run): `fixLoop`, `topUp`, `reserveNums`, `buyRig`, `coupleTrailers`, `noReturn`. Anything unexpected throws and the button stops with a warning. `fixtures/depot-info.txt` and `fixtures/shop.txt` are rebuilt from what was read by hand; re-capture them on first use.
- Dead for now: Dairy 1 (needs a Farm with Dairy herd) and the Cement works (needs a Quarry with Limestone face): no route is made for them.

## Jobs, since 0.32.0
- Reads profit, costs, times from the game's vehicle answer (no toggles to open); falls back to the screen when no answer is read.
- Any cargo kind and unit is a candidate; `cats` in localStorage remembers per kind which vehicles may carry it and how much (from the game's answers). Offers whose kind the free trucks can't carry are not opened; unknown or stale kinds are opened once to learn them.
- Free trucks are counted for every model; new trucks join automatically (the game says per offer what fits).

## World snapshot, since 0.35.0 (read only)
- The fetch hook keeps what the page itself loads from `/api/company`, `/depots`, `/routes`, `/production-buildings`, `/skill-points` and `/stops`, normalised (`PARSE.world`), with the time of each load. It never requests anything.
- `await __plaAdvisor.world()` lists the age of each kind (`stale`, `passive`, `everySec`); `world(true)` adds the data. `passive: false` (depots, routes) means the page loads it on a visit or after a change, so a fresh copy needs the UI. Nothing in jobs, recurring, bus or routes reads the snapshot yet (v0.35.x slices will).
- Details and measurements: `docs/director.md`.

## History backup and trial
The Director keeps its memory in a file on the PC as well as in the browser, and judges a trial truck from two "All time" readings as soon as the result is clear.

## Interruption safety (v0.55.0)
Purpose: a closed browser or PC must never lead to a repeated purchase, a second loan or a lost commitment.
- Operation record (`plaAdvisor.ops`, backed up): kinds `buy` (borrow + rig, vehicle or upgrade), `route` (goods route create/change/repair), `trial`, `move`. It is saved and confirmed by the history server before each consequential click. Stages: `intent`, `borrow-click`, `borrowed`, `buy-click`, `tractor`, `trailer-click`, `save-click`, `delete-click`, `route-deleted`, `move-click`. States: `open`, `done`, `dropped`, `resolved` (by hand).
- Nothing is replayed and nothing closes by itself after a restart: an open `buy` blocks all borrowing, buying, upgrading and repaying; an open `route` leaves that building and route alone. A damaged record blocks every kind.
- **Startup check (v0.56.0), observe only:** after the backup is read, each open record is judged against the page data as `completed`, `incomplete`, `ambiguous`, `missing` or `invalid` (`classify`), night contracts on screen are compared with PLA routes (`nightCheck`: matched = business name agrees, by town only = the stop is an unnamed site, else without a route), and one line is shown in the panel. It repeats every 10 s, with or without switches. Not readable without clicking: bank loans, a buyer's price, departure times. `completed` still blocks until `resolveOp`.
- Because a record must be confirmed by the backup, **without the history server nothing is bought, borrowed or rewired**. Jobs and night contracts continue.
- Look: `__plaAdvisor.ops()` or the red `Safety:` lines in the panel. After checking the game yourself: `__plaAdvisor.resolveOp(id, "what you saw")`.
- Relocation is allowed (docs/rules.md); the engine does it from stage 2 on.

## Engine: buses and workshop (v0.68-v0.75)
**For:** buses and vehicles that run by themselves earn on the same scale as everything else. **Does:** moves buses from empty lines to full ones (inside a depot, or as a second line on the same stops), ranks a bigger bus in the place of a worn small one and one more stop, services worn buses and route trucks while they are home from cash above the night's other bills. Each line change is confirmed in the game's data, judged over the first whole day and taken back when it lost money. **Idle trucks:** `idleWhy` in the browser's storage keeps, every ten minutes, how many offers were left for which reason.

## Expansion planner (tool, report only, Dec 22 2026)
`node tools/expansion-report.js <capture.json> [history.json] [trees.json ...]`: which new buildings or depots would pay, ranked with the existing investments, and what is still unknown. Not part of the script; it cannot buy or build. docs/expansion-planner.md, first result docs/expansion-report-2026-12-22.md.

- **Whole-company planner (tool, not in the script):** tools/company-report.js compares complete configurations (recipes, skills, levels, routes, trucks, new buildings) with today's company. Report only.
