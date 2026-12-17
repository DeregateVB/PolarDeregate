# Recurring overhaul (v0.33.0, Dec 17 2026): method and why

Goal (user): press "recurring" before bed and everything for the night is set up; know every truck, every truck type, every contract type, filter nothing.

## Method (repeat this for any function check-up)
1. Read what the game itself knows: `/api/depots` (the page loads it; the script's fetch hook reads it as it passes, no own calls, no tokens). It gives every vehicle with kind, capacity source, condition, reserved, in service, on job. Why: parsing the Fleet page was slow and missed new models.
2. Dry run (`__plaAdvisor.night()`), read the plan, then live runs (`startRecurring()`), watching the log every 30-40 s and stopping the button (`stop()`) as soon as something looks wrong. Calls in the browser tool time out at 45 s: start a promise and poll.
3. Every surprise became a rule in code, a test or a doc line (below). Never hammer: one editor open per route and pass, 20 s look interval, caps 40/h and 500/day.

## Findings, in the order the live runs showed them
1. A truck on two routes reads "A and B" in the editor: treat " and " as a joiner (before, such trucks counted as unusable and 8 routes were "repaired").
2. The game refuses to save a route with a truck that is out on a job: `out` trucks are not planned.
3. At most 5 vehicles per route, and the editor must untick old trucks before ticking new ones.
4. Trucks already on a route are hidden in a new route's list: ask each daily route's editor for its own ticked trucks.
5. The Routes list is incomplete after a change until the page reloads. The script created 5 duplicate PLA routes from such a list (deleted again by hand). Fix: reload after every change + distrust a list much shorter than the last one + one repair per route per 3 h.
6. Unknown trucks / missing departures on the user's own routes (reserved trucks are not in any editor) must not stop new accepts: checks only for PLA routes; "route still not enough" is a warning.

## Design
- `PARSE.depotsApi` -> vehicles; `nightTruck` (not reserved, not in service, condition >= 45, capacity known); `bestPlan(units, lap, pool, others)` -> fewest trucks of one capacity class, own trucks first, shared only if needed, max 5.
- Contract kinds: any kind with a usable truck of that kind (`KIND` map); otherwise "no free <cargo> truck".
- One change per pass, then reload: an accepted contract without a route is always built in the next pass.
- Tests: `test/parse.test.js` (100 pass).

## Not done / to watch
- Liquid and Container: only one tanker rig, no container rig; offers of these kinds are skipped. National laps are estimated (`(2*km+50)/4.4+32.4` min); the real lap shows after saving, a "NO ROUTE" warning means it did not fit.
