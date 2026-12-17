# Bus check-up: method (Dec 17 2026, v0.32.3)

Use this each time the bus function must be verified. Total time about 6 minutes, no waiting.

## Intention
Every bus must run on a line, new stops must join a line by themselves, time-band timetables set by hand must survive, nothing is bought.

## Steps and why
1. **Dry run first** (`await __plaAdvisor.bus()` in the page; the export is always a dry run, it opens and cancels the editors). Why: shows what the button would change without touching the game. Run it as a promise and poll after 40 s (javascript_tool times out at 45 s): `__plaAdvisor.bus().then(r => window.__r = r)`.
2. **Read the log line "Bus: N line(s), S stops, B bus(es)"**. S minus the stops on the lines = loose stops. Here 18 stops, 15 on lines: 3 loose.
3. **Read the lines in the Routes tab** (`li` with "Time bands" and "Edit"): stops, time bands, "now N buses". Check the buses of all lines add up to all buses (12 + 10 = 22) and "now" equals the band of the current hour.
4. **Compare**: "nothing to change" while stops are loose = a bug in the planner. Found: v0.28.0 deliberately left loose stops alone when there are 2+ bus depots (to prepare a second line), so with line 3 existing, new stops were never added.
5. **Fix in `planLines`** (pure, unit-tested): a loose stop joins the kept line with the nearest stop within `BUS.joinKm` (2.5 km, positions from the game's map source `stops`, read by `stopPoints()`); farther stops stay loose. Test in `test/parse.test.js` ("bus: with two depots a loose stop joins the nearest line"). `npm test` must pass.
6. **Dry run again**: it must now list "add 3 stop(s)" and "stops in map order".
7. **Live run**: `__plaAdvisor.startBus()`, wait 40 s, then `__plaAdvisor.stop()` (never leave buttons on in two browsers). Log shows "line 3: add 3 stop(s)".
8. **Verify in the Routes tab** that line 3 now has the stops, still round trip, bands unchanged, still 10 buses.

## Results
- Before: lines 2 (12 buses, 9 stops) and 3 (10 buses, 6 stops): all 22 buses assigned and on their time bands; 3 new stops (Cheruskerstraße, Kirchfeldstraße, Max-Brandts-Straße) loose.
- After: line 3 has 9 stops: Peter-Roos-Straße, Cheruskerstraße, Cimbernstraße, Reichsstraße, Weiherstraße, Max-Brandts-Straße, Suitbertusstraße, Kirchfeldstraße, Friedrich-Ebert-Straße.
- Profit all time at check: line 2 EUR 173,063 (satisfaction 68), line 3 EUR 34,197 (satisfaction 69). Compare after a full day on the longer line 3 (the lap is longer; more buses may be needed in the bands).

## Pitfalls
- Time-band lines keep their bands; buses are not ticked automatically when 2+ lines exist (`tickBuses(only)`): after buying buses, tick them by hand in the line editor, and keep every band at or below the number of ticked buses ("A band asks for more buses than the line has").
- The footer "N vehicles free for a job" counts buses too.
- A new stop shows in the line editor only after a page reload once it is built.
