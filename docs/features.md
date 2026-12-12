# Features: what each one does and why

Read this before changing a feature. Each entry: intention (what the user wants from it), behaviour, limits, open checks.
Keep it up to date with every change. Current version: 0.12.0.

## Rules that apply to everything (user)
- The developer allows scripts that are not hyper-automated: slow, few server requests, a 2-4.5 s pause between clicks that load the server (never over 5 s).
- Panel stays minimal: **three buttons** (jobs, recurring, bus), no settings. New functions go under an existing button or run by themselves.
- Every action shows in the log within seconds. Silence after a press is a bug.
- Keeps working in a background tab. Runs in one tab only.
- Never: terminate, sell, buy, upgrade, demolish, relocate, spend coins, send goods (the `forbidden` check blocks these clicks).

## Jobs (button)
**Intention:** the player is short of cash and contracts are the main income, so no truck should stand idle.
**Does:** counts idle trucks (not buses), opens the best-looking offers to read the real calculation, accepts one that pays and arrives on time, sends trucks, repeats. General cargo with box trucks (15 pallets, max 2), bulk with tippers (10 t, max 4).
**Choosing:** any profitable on-time job is good enough; ranked by profit per delivery minute and truck. Skips trucks below 30 % condition. Keeps day jobs clear of tonight's departures.
**Limits:** max 40/h and 500/day (runaway backstop only). Stops with a red `!!` if an accepted job got no truck or the page cannot be read.
**Open:** taking a bulk job itself has not been watched live.

## Recurring (button)
**Intention:** earn overnight while the player sleeps, without using trucks by day.
**Does:** accepts recurring contracts it can serve between 00:30 and 05:45, keeps one route `PLA ...` for each, resumes or deletes its own routes as contracts renew or end. Compares what the game shows with what should be there, so it repairs itself.
**Limits:** only general cargo; max 6 accepts a day; never touches routes without the `PLA` prefix. All cases: `docs/failure-cases.md`.
**Open:** `Resume route` / `Delete route` have not run live.

## Bus (button)
**Intention:** passenger income, but money goes into buses only once a line is shown to be profitable.
**Does:** about every 30 min checks every line: round trip on, adds unserved stops, shortest order, tunes "Every N minutes" on the line's own profit, pauses lines that lose or repeat others, creates `PLA` if there is none. Buys nothing.
**Limits:** service hours fixed 06-22.
**Open:** tuning, pausing and adding stops have not run live. On Dec 12 the check showed a small loss after upkeep.

## Route watch (no button, v0.12.0)
**Intention:** later there will be many fixed routes from production buildings (1-2 trucks each) to buyers. A route runs by itself in the game, so it quietly stays on a poor buyer or a problem. The watch says what to improve. **Suggest only:** it never changes a route, building or skill. The user decides.
**Runs:** every 30 min while any button is on (and right after jobs or recurring is pressed). Not tied to recurring, because usually only jobs is on. Shows "Routes:" lines in the panel; nothing without a production building.
**Reports:** route paused or without a vehicle; building not "Running"; output stock at 90 % or more; unspent skill points; building with no route; routes carrying less than the building makes; a better buyer.
**Better buyer:** reads the "Ship <good>" buyer list (nearest ~10) and the current price in the route editor (opened, then Cancel). EUR/day = tonnes moved (production or vehicle capacity, the smaller) x price - empty and loaded km (straight km x 1.3 x cost per km). Drive time estimate 0.5 min + 1 min per straight km. Named only if the gain is at least EUR 200/day and 5 %.
**Limits:** compares only a loop with one building and one buyer, for the good the current recipe makes. Lap and km are estimates, demand changes daily: check the editor's lap before switching. Truck wear is not checked (not shown on these pages; the game's auto-service handles it). Route earnings (statistics page) are not read. `PLA` routes are left out.
**Code:** `WATCH`, `PARSE.production/building/buyers/sellPrice`, `advise`, `warnings` (pure, tested); `watchPass`/`watch` (page). Dry call: `await __plaAdvisor.routes()` (it only reads anyway).
**Ideas, not asked yet:** switch the buyer itself (needs user permission), more stops/goods, processors with inputs, read route statistics.
