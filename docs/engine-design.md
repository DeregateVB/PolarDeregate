# The decision engine (design, Dec 22 2026)

Order of the user, Dec 22: the script runs the company by itself. It finds the best action and does it because its own logic shows it is best. No hand-made fixes and no code for one building, route or item. Every time a person or a Claude session has to step in, an ability is missing and gets built.

## 1. One loop
`see -> generate -> value -> choose -> act -> check -> correct`. One pass every 15 minutes, and at once when a build slot, a depot level, a truck place or a larger sum of money becomes free.

| Step | What it is | Where |
|---|---|---|
| See | The answers the game page loads anyway (buildings, depots, routes, stops, company, skill trees), prices and buyers read earlier, and the results tables. No extra calls. | `engineInput()` |
| Generate | Every single change the game allows: build, upgrade, recipe, skill, route, truck, depot level, relocation. Changes that only pay together grow into one package (up to 4 steps after a start). | `ENGINE.changes`, `ENGINE.planCompany` |
| Value | The whole company is simulated with and without the package: flows, stores, laps, buyers' hourly limits. Result: EUR a day, less upkeep, less what the used trucks earned before, less interest. Later earnings are discounted at the loan rate; there is no payback limit. | `ENGINE.simulate`, `ENGINE.value` |
| Choose | Packages are laid over each other; each is valued again in the company as the ones before leave it. Then `ENGINE.queue` decides what can start now within money, holds and free places. | `ENGINE.agenda` |
| Act | One executor per kind of operation, not per case. Each is recorded before the click (`guarded`), so an interruption never repeats a purchase. | `engineAct()` |
| Check | Every package is an experiment: forecast, what was changed, how it was before. Judged on the game's own figures after a full day. | `ENGINE.verdict` |
| Correct | The ratio of measured to forecast is kept per kind of action and multiplies later forecasts. | `ENGINE.learn` |

The simulation takes 30 to 100 s of computing, so it runs in a worker of the page, never in the game's own thread. The same code runs in Node for tests.

## 2. Build slots never idle
Works on different buildings run side by side and a building keeps producing during its works, so every building that could be worked on and is not is an idle slot. The queue is therefore filled in two steps:
1. what the packages ask for, best value first;
2. then every further upgrade or new building whose value is not negative, even if nothing carries its goods yet, as long as the money rule below holds. An upgrade that costs more in upkeep and interest than it can ever bring stays out: a slot is worth filling only with something usable.

## 3. Money
- Never repay. The code for repayment is removed.
- Cash that must be there at midnight: interest + upkeep + alliance + truck service for one day, measured from yesterday's table, less what the company reliably earns until midnight. The rest of cash and loan room may be used.
- Borrow only the shortfall of an action that is already chosen.

## 4. Limits that are code, not judgement
Never coins, never demolish, never sell a building, never enter a password, no direct calls to the game's server, no second game tab, request budget as before. Relocation is allowed while the game still offers it (about 48 h after building), at most once per building unless a better place is worth it.

## 5. Experiments and holds
What a running experiment touches (buildings, routes, trucks) is held: no other package may change it until the verdict. Without holds two changes at the same place could not be told apart. The concrete trial of Dec 22 is entered as such a hold.

## 6. Survival
- State lives in browser storage and in the history file; a pass can stop at any point and start again.
- An error never switches the engine off. It waits 1, 5, 15, then 30 minutes and goes on; the same action failing three times is put aside for a day and the next best is taken.
- Logged out: the engine cannot and must not enter a password. It waits, tells the phone once, and goes on by itself after the login.
- Phone: only for logged out, no game data for 30 minutes, not enough money for midnight, or an unfinished purchase it cannot explain.
- Target: the user's own browser, started with Windows.

## 7. Stages
1. See, generate, value; queue; act on buildings (upgrade, build, place, relocate), depots, recipes. Replaces the capital plan, the recipe fixer and the relocation pass.
2. Routes and trucks as operations of a package. Replaces the goods-route planner and the rig purchases.
3. Contracts, buses and stops valued on the same scale. Until then the Jobs, Recurring and Bus buttons go on working and the engine takes their measured earnings as what a truck is worth.
4. Checks, correction, survival, phone, start with Windows.

What a stage replaces is deleted in the same version.

## 8. Known weak points
- A truck's worth on contracts is its 7-day average, reduced by how much of its work others would take over. That reduction is an assumption until measured.
- Buyers' hourly limits are only known where they were read. A package that depends on one that is not known says so.
- The search is limited (depth 4, 3 best at each depth). It can miss a package that needs five changes.

## 9. Buses (v0.69-v0.70)
Fares after a change = fares x (places after / places before) ^ fill. A line that is 63 % full gains most of what a bus carries, one at 21 % nearly nothing. A second line on the same stops counts 80 %. A changed line is left alone until its first whole day is measured. Weak point: the exponent is a model, first measured Dec 23.
