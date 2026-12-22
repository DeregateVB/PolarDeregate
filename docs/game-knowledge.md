# polarlogix.de - what we know (verified in play, Dec 2026)

**All prices, costs and profit calculations: `docs/economy.md`.**

Player: company "Calradia Inc." ("Deregate", alliance [NNG]), Düsseldorf area. Game UI language: English.
If something here disagrees with what the live game shows, the live game wins - and fix this file.

## URLs
/play (map + side panel tabs: Contracts, Projects, Routes, Buildings) · /play/fleet (+ /depots /warehouses /routes /stops /production /contracts /trips?view=list) ·
/play/vehicles (catalogue) · /play/company · /play/hq · /play/xp · /play/reputation · /play/pnl · /play/ledger · /play/coins · /play/bank ·
/play/market · /play/leaderboards (+ /level /contracts /persons) · /play/companies/<uuid> (other players, incl. their building map) · /play/alliance.

- The footer's "N vehicles free for a job" (and its list, a screen-only popover) includes buses, also a bus on a line between departures. Count trucks from the list.

## General cargo contracts
- **Pay = 100 + pallets x loaded km** (exact on every offer). Express offers pay x1.4.
- A truck (Stoltra Cityliner) carries **15 pallets**. More than 15 pallets needs 2 trucks.
- Deadline starts at accept. Standard = drive time x 2.5 + loading/unloading; Express = drive time x 1.5 + loading/unloading.
- Late delivery: reputation loss (max 5); on time: +2. Reputation 475 now; nationwide standing orders at 500.
- Offers expire after 2-40 min and refill as slots free up. How many: see below.

## How many offers (checked Dec 12)
- Every depot has its own limit of open one-off offers: Depot 1 level 3 = 10 (incl. +1 from skill "Dispatch desk"), Depot 2 level 3 = 9. Depot detail shows "Open offers n/max".
- All cargo types share the slots. At 16:37: 17 offers, 13 bulk and 4 general cargo; bulk of 27-40 t needs 3-4 tippers, so it sits and blocks slots until it expires.
- More slots: depot level 4 = +3 (also +2 truck places, trailers 0->4; EUR 30,000, 24 h, upkeep 120->180/day); depot skills "+1 open offers": Dispatch desk (2 p), Courier desk (2 p), Dispatch bridge (3 p, +10 % running cost), the last two closed in Depot 1 by its skill branch; HQ skill "Customer desk" +1 (2 p, next HQ point at company level 14); a new depot has its own list (level-1 size not seen).
- Recurring slots are separate (below).
- Guess, not verified: new offers come in batches about every 10 min and live 45-50 min (expiry times cluster at x4 min). Arrival rate per hour: the advisor counts it now.
- Not known: whether reputation or company level change the number or size of offers.

## Time model (matches the trip log to the second)
- Loading time = (5 + pallets) x (1 - reduction) min, unloading the same. Reduction capped at -40 %.
  Depot 1 trucks are at the cap (x0.6). Depot 2 trucks only have the HQ -19 % (x0.81): 15 pallets load in 16 min 12 s.
- Driving is ~4.4-7 km per game minute depending on roads (motorway ~7). Use ~5 km/min for estimates.
- Truck time on a job = approach + loading + loaded drive + unloading (+ home leg).
- **A truck on its way home ("RETURNING") can be dispatched immediately** from its current position, so the home leg does not block it.
- The expanded "Calculation" block of an offer is accurate: Delivery time matched real completion within ~1-2 min on 4 jobs.
  It shows total km incl. approach/home (costs), profit, delivery time, time to spare for the nearest truck.
- Running cost ~EUR 0.45/km (-8 % with depot/HQ skills) + maintenance EUR 0.12/km -> ~EUR 0.55/km.

## Scoring rule used by the script
score = profit / (delivery minutes x trucks). Highest first; any job with profit > 0 and >= 8 min spare is taken while a truck is free
(user rule: no idle trucks). Short hauls with many pallets and >15-pallet jobs rank lower.

## Script internals
- The injected copy is stored in `localStorage['plaAdvisor.src']` (comment lines stripped); button states in `plaAdvisor.running` (jobs) and `plaAdvisor.runningNight` (recurring).
- `window.__plaAdvisor`: `state()`, `start()` (jobs), `startRecurring()`, `stop()` (both), `peek()`, `night()` (dry run, ~2 min).
- Updating the injected copy: after a reload, patching the stored source with string replacements and checking a hash is cheaper than pasting the whole file. Check `state()` before reloading; never reload while `busy`.
- To read page text use `document.body.innerText` (get_page_text only returns a project banner).

## Offer UI (what the script clicks)
- Offers: `li` with a `button` (row text) inside the panel with heading "CONTRACT OFFERS". Click row -> expands "CALCULATION".
- Toggles inside: `▸ Pay ...` (reveals Costs/Profit) and `▸ Deadline ...` (reveals Delivery/time to spare). Then an `Accept` button.
- After Accept the job shows under "YOUR CONTRACTS" as "Waiting for a vehicle" with `Send vehicles`.
- Picker ("Which vehicles?"): nearest trucks are ticked automatically AFTER a short delay - wait for the line
  "N vehicles · X pallets of X pallets" before reading ticks. Keep only one picker open (stale ticks -> "would carry nothing").
  Then `Dispatch`. Picker rows show: truck, minutes to pickup, Condition %, depot/route tags, "Loads in ...".
- The deadline clock runs while a job waits for dispatch - never leave a job waiting.

## Depots, vehicles, skills
- Depot 1 level 3 (10 slots; Cityliners #5-#12 + Kiesel #16). Depot 2 level 3 (9 slots, #13-#15 Cityliners + #14 etc.). Level 4 depot: EUR 30,000, 24 h, unlocks semi-trucks (trailers need level 4).
- Stoltra Cityliner EUR 7,500 (15 pallets, EUR 0.45/km, EUR 25/day). Stoltra Kiesel EUR 12,000 (tipper, 10 t, level 4). Velmar Pendler EUR 4,500 (5 pallets).
- Vehicle condition: maintenance due < 50 %, breakdown risk < 30 %. Never sell vehicles.
- Depot skill points per contract (next at 253 contracts); HQ skill next at level 13.

## Routes / standing orders / production
- Route 4 = gravel loop Depot 1 -> Quarry 1 -> construction site near Mülheim a.d. Ruhr -> Quarry 1, tipper #16. Since Dec 12 16:59 it sells to the site 3 km away at EUR 14.32 (lap 17:08); before: 0.5 km at 12.43 (lap 14:49). Several buyers share that name.
- Quarry 1 (level 1): 10 t gravel per 20 min, output room 250 t. Level 2 costs EUR 100,000 (poor value). One tipper outruns one quarry; a second quarry is the better lever.
- Market (/play/market): gravel base EUR 12 x 1.05 (NRW) = EUR 12.60, allowed EUR 8.82-18.90, 5 % seller fee, listed units stay reserved, listings expire after 7 days, max 5 open listings, min 10 t.
  Route 4's buyer paid EUR 14.76/t first, later EUR 12.44/t. Test listings at 12.60 / 14.76 / 18.90 had not sold after ~12 min.

## Buses (line 2 "PLA" created by the script Dec 12, 15:29; line 1 was deleted by the user)
- PLA: Helmholtzstraße - Kasernenstraße, round trip, every 15 min 06-22, Stadtbus #17. Earnings not known yet.
- **A new line has no bus ticked**: tick it in the line editor or nothing ever leaves. Round trip is unticked by default.
- Line editor: name input type text; modes Loop / Daily schedule / Every N minutes / Time bands; buttons `Create line` / `Save line`; row buttons Edit, Pause line, Delete, link Statistics (`/play/fleet/routes/<id>`). A lap with 2 stops: ~1-2 min, 2.8 km.
- Fare about EUR 0.15 per person-km. Stoltra Stadtbus: 92 places, EUR 0.60/km + 0.14 maintenance. Passengers give up if the bus is rare.
- Expected demand, 2 stops: ~660 persons 06-22 h (peak 115/h at 16-17, 3/h at night).
- "Every N minutes" drives depot -> stops -> depot each departure: first one 6.1 km, costs EUR 4.40, revenue EUR 0.60.
- Estimate from that one departure (not a full day): every 15 min 06-22 = 65 departures = ~EUR 286 running + 145 upkeep against at most ~EUR 200 revenue. 2 stops likely lose at any interval. A stop for EUR 15,000 on loan costs EUR 225/day interest + 20 upkeep.
- Bus depot 1 level 2: 7 slots, EUR 70/day; level 3 EUR 12,000, 12 h, +2 slots, unlocks articulated bus at company level 13.
- Bus stop EUR 15,000 (ready 15 min), EUR 20/day upkeep, catchment 400 m, **stops must be >= 250 m apart**, preview shows HOME/DESTINATION value (home ~ 10 x hectares of homes). Where circles overlap each area goes to the nearest stop.
- **Round trip off = one direction only**: riders at the far stop see zero demand (line 1 ran like that; user deleted it). Round-trip lap with the first 2 stops 2 min 56 s.
- Stop page (Buildings tab, click the stop; `All depots` button goes back; stays open across tabs): want to ride/h, waiting now, hourly demand table, satisfaction with penalties (at 15 min: travel time -28, comfort -14, score 58), catchment.
- Line editor: stop buttons `Move X up/down`, `Remove X`; `A lap takes about ...` updates live. Loop mode can skip the depot between laps; Time bands set buses per band. Statistics show positive amounts with `+`.
- A line needs >= 2 stops, loop or round trip, optional time bands. Satisfaction (72 h mean of trip scores: time vs car incl. walk/parking, full bus, crowded stop, comfort) scales demand.
- Stops: Kasernenstraße (212 home / 523 destination, at Depot 1) and Helmholtzstraße (383/142, ~1.4 km SE, built Dec 12, ready 10:53).
- Candidate ring (all non-overlapping, ~0.8-1.6 km apart): hub -> Graf-Adolf-Straße (369/124) or Philipp-Reis/"…ogstraße" -> Konrad-Adenauer-Platz/Hbf (205/319, 2 stations) -> "…rstraße" (317/170, station + town hall) -> back.
- Top bus players (Alex Logix AG, 25 stops, 3 bus depots) cluster stops in chains with a depot in the middle (Essen/Gelsenkirchen/Bottrop).

## Bus strategy research (Dec 13, ~10:15)
- Time bands: buses return to the depot every lap. Editor lap 7:16; Loop with "Return to the depot after each lap" unticked 5:34 (21.2 -> about 14.7 km, -31 % km). Loop runs 24 h (night with 2 buses loses money).
- **Depot moved Dec 13 10:2x** onto the Ottweilerstrasse stop (6.780873,51.246512; land EUR 7,922.50, paid back EUR 7,077.50). Line order reversed to start at Ottweilerstrasse. Editor lap 7:16 -> 5:37 with time bands. Can be moved again until Dec 13 19:55.
- How to choose a depot spot: the game's road legs equal OSRM's (checked: 2.39 / 4.09 km both ways). fetch https://router.project-osrm.org/table/v1/driving/... works from the game page. Put the depot on the line's first stop; compare land price only between spots with near-zero legs (100 m extra costs about as much per day as EUR 70). Relocate preview shows the price, the payback and an "access" point; Cancel is free.
- Demand expected on line 2 per hour: 07h 4,700, 09-15h 2,000-2,500, 16h 5,900, 17h 5,400, 19h 2,100, 22h 650, 00-04h ~200; about 47,000 per day (06-22). Boarded so far (2 days): 2,685. Capacity-limited.
- Money Dec 13: revenue about EUR 920 by 10:14 (about EUR 700-800/h this morning), costs about EUR 115/h.
- Time bands now: 06-07 1 bus, 07-09 2, 09-16 1, 16-19 2, 19-22 1 (the second bus idles midday).
- Stop previews, home+destination value (no overlap unless noted): Neuss Markt 61+535, Oststrasse (6.7885,51.2232) 338+232, Unterbilk (6.7665,51.2125) 405+150, Oberkassel (6.7560,51.2305) 477+70, Grafenberg (6.8140,51.2310) 428+106, Gerresheim 421+95, Duesseltal 454+62, Flingern Birkenstr. (6.8085,51.2272) 435+69, Kirchfeld 361+135, Bilk 308+150, Stadtmitte 273+162. Overlapping an own stop: Derendorf 342+220, Hbf 153+329, Koenigsallee 59+413, Altstadt 150+254. Weak: Uni 174, Wersten 190, Neuss Nord 63, Heerdt 241.
- Top carriers: Alex Logix 25 stops/3 bus depots (median nearest stop 1.3 km), NEVERGREEN 63/3 (0.9 km), SpiderTransport 47/3 (0.7 km). Each runs separate clusters or one wide network; depots sit next to stops.
- Stop limit comes from bus depots. Next bus depot: company level 15.

## Finance
- Dec 19: `/play/fleet` has a table per vehicle (also tabs Depots, Warehouses, Routes, Stops, Production, Contracts, Trip log; 7 days / 30 days / all time): revenue, penalties, costs, profit, profit/km, loaded and empty km, utilization, investments. Moving a building (seen live, Farm 5): refused while a truck is still on the deleted route's lap, accepted minutes later; the window ends 48 h after construction finishes.
- Loans (Bank): 1.5 % interest PER DAY (fixed at the day taken), limit = EUR 5,000 + 50 % of company value; repay any part anytime. ~EUR 80,000 open on Dec 12 = ~EUR 1,200/day interest.
- Coins only from achievements and the advent calendar; rerolling offers costs coins - don't use.

## Server requests (measured Dec 12)
- The offer list updates by itself; reading it from the page costs no request.
- Opening an offer costs 2 API requests (`/contracts/:id/vehicles`, `/route`) plus map tiles. So open as few as possible.

## Capturing fixtures after a game update
Open /play -> Contracts tab. In the page console (or via the browser tool): take `li` innerText of an offer row, of the same row after
opening its Pay and Deadline toggles, and of the vehicle picker; save them as text in /fixtures and run `npm test`.

## Reserved vehicles (checked Dec 12)
- Truck page -> Use: `All trips` / `Reserved`. Reserved still drives routes, production goods, market pickups and moves; no contracts, recurring, follow-ups or projects; the picker never preselects it.
- Shown as RESERVED in the Fleet table and on the truck page. Missing from the "free for a job" list. NOT marked in the route editor or the depot list.
- Truck page also has Rename (not used: the script reads type and number from the name).

## Paused routes, skills, limits (checked Dec 12, 21:00)
- A paused route has **no "Paused" text**, only an icon with `aria-label="Paused"` next to its name; its opened row shows `Resume route`. Bus lines show `Resume line`. A route without a vehicle has no Pause button.
- Quarry 1 after skill points: 10 t every 16 min 48 s (was 20 min), EUR 15 a cycle = 35.7 t/h, EUR 53.6/h. Route 4 (lap 17:08, one tipper) carries 35.0 t/h.
- A recurring offer's Accept greys out a second or so after opening, with "Your depot “Depot 1” already runs 4 of the 4 recurring contracts its level allows".

## Recurring contracts (checked Dec 12, game texts + API)
- N periods of 24 h counted from acceptance. A unit counts for the period it is unloaded in; paid per unit at unloading (loaded km x EUR 1 x size factor; renewals pay more).
- Short at period end: 0.5 x unit pay per missing unit. Warning at 75 % of the period. Terminating costs one period; several short periods in a row end it with that fee.
- Offers expire after ~2 h. Per depot at level 3: 2 open recurring offers, 4 running (level 4: 3 and 5). A company-level cap also exists (value not checked).
- Deliver by hand (`Send vehicles`) or by route. Each lap/truck loads only what the period still needs.

## Routes to buyers and factories (checked Dec 12)
- Stop actions: Collect (from a building's output), Supply (into its input stock, as far as it fits; the rest stays aboard, written off only if still aboard at the depot), Sell. A factory stop has Collect and Supply (not seen live yet).
- The editor's "Add a stop" list shows every buyer with today's price per good, km and demand. A buyer that is also a contract/project site is listed by name only (distance then from the "Ship" panel). Many buyers share a name.
- "A lap takes about ..." in the editor is exact and updates with each stop and vehicle. Route 4: 0.5 km buyer 14:49, 2.1 km 16:41, 3 km 17:08. Load 5 min, unload 8 min.
- After an edit the vehicle drives back to the depot and starts again (Route 4: on its way to stop 1 again 9 min after saving). What it had aboard may be written off (not checked).
- A repository push prints "This repository moved": the address is github.com/DeregateVB/PolarDeregate (pushes still work).

## Routes
- Modes: Loop (even interval, runs on), Daily schedule (ONE vehicle per departure time; skipped = missed), Every N minutes (between two Berlin times, may cross midnight).
- A route runs server-side and pauses itself when all its contracts have ended. A vehicle out on another job (or in the workshop) misses departures.
- Auto-service (on) sends a truck to the workshop when it arrives home below 50 %.
- API: `/api/routes` (GET; departures, vehicles, missedDepartures), `/api/depots` (limits, vehicles, condition), `/api/lessons` (`recurringPeriodSeconds`).
- The route editor lists trucks with the names of the routes they are already on; such a truck can still be ticked. A departure takes the lowest-numbered ticked truck that is ready. A running loop route's truck may not be listed.
- One departure = one truck: a run needing 38 pallets needs 3 departures (or loop mode).
- Running contract text: `Period X of N · ends in 23 hours`. The wording at a period rollover is not known (not found in the page's scripts either).
- Each recurring contract/offer belongs to a depot (panel depot `<select>` filters); slots count per depot, but a route from the other depot can serve it.
- `/play/ledger?contract=<id>` lists every delivery of one recurring contract. Checked: counters are real; periods had been hand-filled right after rollover, so night laps drove empty.
- Route editor: in Loop mode only idle trucks can be ticked; choose `Daily schedule` first, then busy ones too (checkbox value = vehicle id, busy rows have no innerText). Edit view has no depot select; the name input has no type attribute.
- Route list: a named route shows its name on its own line above `Route N`; the edit heading is just `Edit Route N`.
- Cargo filter chips also hide recurring contracts and offers; headings then read `RECURRING OFFERS 1 / 4`. Departures: set `input[type=time]`, press `Add departure`.
- PLA routes built by the script on Dec 12: 8 Holz (#5), 9 Moers (#6), 10 Duisburg (#7), 11 Tankport Bottrop (#13 #14), 12 Zons (#8), 13 Netto (#15). Lap times 34-48 min. #9-#12 are on no route.

## Bulk jobs (checked live Dec 12)
- Offer rows and the Calculation block read like general cargo, in tonnes ("9 t · Bulk"). Picker summary: "1 vehicle · 9 t of 9 t". A Stoltra Kiesel carries 10 t; offers seen: 7-31 t (1-4 tippers).
- General cargo, bulk and refrigerated offers share one slot limit (19 with depots at 12 + 11 vehicles), so offers we cannot serve block slots until they expire.
- The footer's free list leaves out a tipper on a route; the picker shows it as "cannot go - on a route".
- Offer and contract lists have cargo filter chips (`aria-pressed`); none pressed or all pressed shows everything.
- One bulk job accepted and dispatched by hand (tipper #19); the script's own bulk accept has not run live yet.

## Vehicle page, reputation, advent (seen Dec 12 17:20)
- Vehicle page: Auto-service (below X %, "On arrival home" or "On a schedule" every N days at a time), Service button only when home, Reserved (no contracts, still drives routes and production goods), Recall to depot, Move to another depot.
- Recurring distances by reputation: Local 0, Regional 100, National 500. Passenger reputation unlocks buses (Gelenkbus 40, Doppelstock 65).
- Advent calendar /play/advent: one door a day, 1 coin, only on its own day (the user opens it).
- Service: an opened depot lists every truck with its condition; click a truck row, then "Details" opens its page. The "Service" button is live only when the truck is home and shows no price until pressed (a quote, nothing spent). While in the workshop the page says "In service until ..." and may have no button. A reserved truck came home about 8 min after unloading.
- Depot vehicle list: each truck has a link `a[aria-label="Open <model> #n"]` to its page. "Service" there opens a quote; "Pay €x and service" books it (price and time: economy.md).

## Page loads and statistics (measured Dec 12, 22:30)
- Opening a page with many links makes the game (Next.js) prefetch them: one visit to the Fleet page cost about 65 requests (a recurring check was about 73, without it 19). Opening depots for the truck service costs about 5.
- A bus line's statistics ("Profit = revenue + costs") hold running cost and maintenance only, not stop/depot/bus upkeep.
- Offers with a single pallet have not been seen yet; the script reads "1 pallet" just in case.

## Follow-ups and returning trucks (checked Dec 12, 21:55)
- The picker also lists busy trucks, marked `FOLLOW-UP`, with minutes to pickup (wait + drive from their drop-off) and condition. After Dispatch the job shows "Follow-up, after its current job" with a `Take back` button. Tried live: 12 t = tipper #20 now + #24 as follow-up.
- Offer view: "Your free vehicles carry X of Y t in one round: not enough vehicles, or only with follow-ups."; time and costs there are for the suggested free truck only.
- When the page opens an offer it fetches `/api/contracts/:id/vehicles` itself; per truck: `etaSeconds`, `returning`, `followUp.freeInSeconds`, `vehicle.onJob`, `vehicle.conditionBp`, `dispatchable`; `estimate` has load/drive/unload/deadline seconds. Reading that response costs no extra request.
- Before this the script never chained: 135 back-to-back jobs, none sent before the truck was home. Trip log Dec 12: 13,003 km, 60 % empty (5,003 to pickup, 2,836 home).
- Seen live Dec 12 22:05: a job can be all follow-ups (3 of 4 tippers), shown as "Under way" with "Follow-up, after its current job | Stoltra Kiesel #N | Take back" per truck. In the vehicles answer `estimate.driveSeconds` is 0 when no truck is free.
- Confirmed in the trip log (Dec 12): #24's job before its follow-up has no Home leg; the next trip's "To the pickup" (48.4 km) starts at the drop-off.
- Vehicles answer, route trucks (seen Dec 12 22:14): each also has `routes` [{id, name, number, nextDepartureAt}], `nextDepartureAt` (UTC) and `backInSeconds` (home after this job, follow-up included). Trucks on no route have none of them. Every opening of an offer asks the server again.
- A truck driving home shows `returning: true` and `onJob: true` with no `followUp` (or `freeInSeconds` 0): it counts as free. Seen live Dec 12 22:16.

## Bus research, Dec 13 08:30 (read only, nothing built)
- **Trip score (game's text):** 100 less: time against the car (with the car's walk and parking), full bus, crowded stop, the bus's comfort; gave up or put off = 0. Satisfied stops draw more riders. Minibus: "cheap and comfortable"; standing riders in big buses are less happy.
- **Our stops:** satisfaction Kasernenstrasse 54 (travel time -28, comfort -13, gave up -4.1), Helmholtzstrasse 51 (-29, -13, -6.8). Both pairs: bus 13 min vs car 3 min (interval 20 min, so likely mostly waiting).
- **Line PLA, 7 d view:** 619 riders, 1,219 person-km, revenue 184.86, running+maintenance 221.53 over 306.7 km (0.72/km), shown profit -49.71. Average aboard 4.0; driving alone needs 4.8. Per lap 5.1 of 9 km are depot legs.
- **"Return to the depot after each lap"** can be unticked only in Loop mode, which runs non-stop (24 h) - too costly for a 3 min lap.
- **Leaders' stop spacing** (public profile maps, straight-line distance to the nearest stop, median): Alex Logix 1.31 km (25 stops, 3 bus depots), NEVERGREEN 0.93 (63, Braunschweig-Wolfsburg), SpiderTransport 0.81 (41, Munich), Lasterpaule 0.91 (17), Barnside 1.15 (20). Catchment is 400 m, so they avoid overlap.
- Alex Logix carried 2,790,377 riders since founding Nov 15: at least ~100,000 a day.
- Limits (Dec 13, 08:30, before the three new stops): 2 of 25 stops, bus depot level 2 with 1 of 7 buses. Now 5 of 25.

## Bus stops built Dec 13 08:40 (ready 08:53, EUR 15,000 each)
| Stop | home | destination | position (lon, lat) |
|---|---|---|---|
| Kruppstrasse (Oberbilk) | 357 | 158 | 6.8020, 51.2150 |
| Helmholtzstrasse | 383 | 142 | 6.7881, 51.2154 |
| Kasernenstrasse | 212 | 523 | 6.7756, 51.2244 |
| Nettelbeckstrasse (Pempelfort) | 471 | 210 | 6.7835, 51.2368 |
| Ottweilerstrasse (Derendorf) | 481 | 150 | 6.7800, 51.2465 |
- Line `PLA` (line 2) runs them in that order, round trip, every 20 min 06:00-22:00, 1 bus (Stoltra #17). 5 of 25 stops.
- **The editor's lap time includes the depot legs** (depot next to Kasernenstrasse): the zigzag Kasernen-Helmholtz-Krupp-Nettelbeck-Ottweiler showed 6 min 38 s, the straight chain 7 min 16 s (reverse direction 7 min 43 s). Order stops by position, not by lap time.
- Baseline when the stops opened: total profit EUR -49.66, satisfaction 55 (old 2-stop figures). Waiting at 09:01: Helmholtz 84, Kasernen 31, Ottweiler 18, Nettelbeck 5, Krupp 0.
- Stop positions can be read from the game map: source `stops` (label, waiting, coordinates).

## Bus demand is far above one bus (Dec 13 09:14-09:40, first 5-stop laps)
- Interval set to 10 min by hand at 09:16 (was 20). A lap with 5 stops round trip: 21.2 km incl. depot legs, 8 min 29 s, about EUR 15.3 running + maintenance.
- Laps 09:20 and 09:30: about 340 boardings and EUR 160 revenue each (about EUR 0.47 per rider). Waiting peaks 128-177 per stop, satisfaction fell to 37 (crowded, riders lost).
- Expected demand on the statistics page rose with the new stops: up to about 4,100 riders in the 17:00 hour; one bus every 10 min carries about 2,000 an hour.
- Buses (live shop): Pendlerbus 14+6 places EUR 8,000; Stadtbus 32+60 EUR 15,000; Gelenkbus 45+100 EUR 22,000 (needs bus depot level 3: EUR 12,000, 12 h).
- The bus button tunes on profit only and may try 5 min with one bus (lap 8.5 min, departures would be missed): keep the interval at or above lap time / buses.
- **Second Stadtbus #25 bought Dec 13 09:45** (user asked; EUR 15,000). Line 2 now on **Time bands**: 06-07 one bus, 07-09 two, 09-16 one, 16-19 two, 19-22 one.
- Time bands: you set buses per band, not minutes; they leave evenly spaced (one bus = every 8 min, two = every 4 min). Between bands the line does not run; an unneeded bus waits at the bus depot.
- Banded buses still return to the depot after every lap (trip log 09:49): 10 legs, 21.2 km, of which 2.4 km out and 4.1 km back are depot legs. A lap with boarding took 9 min 33 s, so one bus leaves about every 9 min.
- **Lever:** stop 1 (Kruppstrasse) is both start and end of the round trip. A bus depot next to it would cut about 6 km per lap. The depot is movable for the land price difference until Dec 13 19:55.
- Today up to 09:55: bus revenue EUR 668, running + maintenance EUR 133; 0 missed departures.

## Dec 13 10:30-10:46: third bus, sixth stop, skills
- Bought: Stadtbus #26 (EUR 15,000; bus depot 3/7) and stop Gerresheimer Strasse (6.805,51.2255; home 440, destination 167; EUR 15,000; ready 10:44). Stoltra shop radio default is the Minibus: check the button text before buying.
- Line 2 (added 10:45): Ottweiler - Nettelbeck - Kasernen - Helmholtz - Krupp - Gerresheimer, round trip; editor lap 6 min 33 s (5:37 before). 6 of 25 stops. Bands: 05-06 1, 06-07 2, 07-09 3, 09-15 2, 15-19 3, 19-21 2, 21-23 1. The editor lists a new stop only after it is built.
- Fare: EUR 0.15 per person-km.
- Quarry after skills: 10 t every 14 min 24 s, EUR 16.20 a cycle. Route 4 lap 16 min 28 s (one tipper, ~36 t/h): stock slowly fills (170/250 t at 10:46), then production waits.

## Market: sells at the price cap (Dec 13 10:53)
- The user's test listings of 10 t at EUR 12.60, 14.76 and 18.90 (the cap, 150 % of the state price) all sold. After the 5 % fee EUR 18.90 is EUR 17.96/t against EUR 14.46 at Route 4's buyer, and the buyer fetches: no truck time. Demand beyond 10 t lots is unknown.
- Listing: form on Market -> LIST GOODS (min 10 units, max 5 open, price between 70 % and 150 % of the state price); submitting jumps to MY LISTINGS ("Open: N left until ..."). `Withdraw` -> `Withdraw now` frees the stock at no cost (tried with 10 t).
- First live run of 0.25.1 (Dec 13 11:03): the Advisor learned All-door boarding on the bus depot and listed 140 t at EUR 18.90 (open until Dec 20).
- A buyer picks how many units (1 to all that is left), so lot size does not matter.
- Building stock with a listing: "Gravel: 160 of 250 t" then a line "10 reserved for a shipment". The total includes the reserved units.

## Statistics pages and buses (seen Dec 13 ~13:30)
- Pages: finances `/play/pnl` (button `Table` = one column per day) and `/play/bank`; statistics `/play/fleet/{routes,depots,stops,production,contracts,trips}` (VEHICLES tab there too). `/play/finances` and `/play/depots/<id>` are 404 (depot pages exist as `.../skills` and `.../shop`).
- Route statistics has `Demand per hour of day` -> `Show as table`: Expected an hour, Boarded a day, Most waiting. Expected at 07 h read 4,700 in the morning and 13,495 at 13:30 (later, with more buses and a sixth stop); why is not verified, so don't build a calculation on it alone.
- Stop statistics, all time to 13:30 (boarded / peak waiting / lost / satisfaction): Kasernen 5,416/177/28/52; Helmholtz 3,060/154/371/54; Krupp 2,521/136/43/57; Nettelbeck 2,736/173/182/60; Ottweiler 3,080/128/2/57; Gerresheimer 1,287/56/0/63. Helmholtz and Nettelbeck lose the most riders.
- A scheduled session (fresh, no memory) could play through the built-in browser: three buses bought and put into the time bands (11:40, 12:08, 13:11), notes in that browser's `localStorage['plaAdvisor.investLog']`.
- Line 2 bands after the third purchase: 05-06 1, 06-07 4, 07-09 6, 09-15 4, 15-19 6, 19-21 4, 21-23 2 buses. Six Stadtbusses (#17, #25-#29), bus depot 6 of 7 places.
- The bus button leaves time bands as they are; the number of buses per band is set by hand.

## Production building rules and hub move (Dec 13 17:05-17:40)
- Same-kind spacing, moving rules and hub spots: `docs/locations.md`.
- Quarry 1 moved from Muelheim to Erkrath (6.951,51.232), EUR 905 back, stock and skills kept. Route 4 was deleted for it.
- Route 17 (new): Quarry 1 collect all -> construction site near Mettmann (1.9 km, gravel EUR 14.32) , loop, skips the depot, tipper #16, lap 17 min 3 s (about 35 t/h against 41.7 t/h made: the surplus goes on the market).
- Quarry 2 (Dornap) has no route yet: ready Dec 14 01:18, its 250 t store is full about 8 h later.
- Preview data: `/api/production-buildings/preview` and `/api/placement/reach` answer every click on the map while building (read them from the page's own requests, never call them).

## Dec 13 18:10: line 2 with 7 stops
- Order: Ottweiler - Nettelbeck - Leopold - Kasernen - Helmholtz - Krupp - Gerresheimer (round trip = there and back). Editor lap 7 min 23 s (6 min 22 s with 6 stops). Leopold at the far end: 7:21, between Krupp and Gerresheimer: 7:29, Kasernen-Helmholtz: 7:48, first pair: 8:41.
- Bands: 05-06 1, 06-07 4, 07-09 8, 09-15 6, 15-19 8, 19-21 4, 21-23 2.
- Bus depot 1 stands at Ottweilerstrasse (first stop); level 3 ready Dec 14 05:53.
- Watch on Dec 14: peak waiting and lost riders (lap is 16 % longer, still 8 buses).

## Where to look first (newer facts replace older ones above)
- Fare: about EUR 0.40 per boarding / 0.124 per person-km (the 0.15 above is too high). Production: Route 4 no longer exists, Quarry 1 is at Erkrath on Route 17.
- **Bus line editor:** "Round trip" means there and back along the stop list, not a ring; in Time bands buses return to the depot after every lap. Lap time updates live with `Move X up/down`, so compare orders before saving. A newly built stop appears in "Add a stop" once ready (15 min). Saving a changed line with buses running works.
- **Bus depot:** stands on the first stop (Ottweilerstrasse). An upgrade keeps working at the old level (12 h for level 3, EUR 12,000, refund 6,000).
- **Capacity:** one Stadtbus carries about 1,700 boardings an hour on this line; with 8 buses and 6 stops, boardings in the 16 h hour matched expected demand (about 16,400).
- **Research without spending:** bus stop and building previews are free (`tools/game-helpers.js`). The upgrade and build buttons spend at once or after one confirm dialog.

## Dec 14 17:30
- Recurring offers can be in TEU (containers): "9 TEU per 24 h · Container €117.57 for 1 TEU". We cannot carry them.
- A bus line belongs to exactly one bus depot (line editor select). Passenger reputation unlocks: Gelenkbus 40, Reisebus 55, Doppelstock 65 (Doppelstock also level 17).

## Dec 14: goods routes, what works
- Rates: Q1 33 t/h (20 gravel + 13.3 sand), Q2 32.6 gravel, farm 40 grain, mill 30 grain -> 24 pallets, concrete 14.4 gravel + 9.6 sand -> 24 t. A 10 t tipper with a 24 min lap carries only ~25 t/h; a 27 t semi with 34 min ~47 t/h.
- A Supply stop for a factory another route already covers only lengthens the lap and starves the source.

## Dec 16: rigs, depots and shop (read by hand; the script's `fixLoop`/`buyRig` rely on this)
- Depots 1-3 park Semi tractors; depots 4-6 only vans, box and rigid trucks. Depot panel text: "Vehicles N/M", "Parks: ...", "Trailers N/M"; a tractor without trailer shows "No trailer: it cannot be dispatched" with a "Couple trailer" button (list "Trailer #N · 27 t"). Link "Buy vehicle" -> /play/depots/<id>/shop.
- Shop: "VEHICLE SLOTS N of M", "TRAILER SPACES N of M", then models with price; click the model name, then "Buy for €X". Prices: Zugpferd 9,000, Schwerzug 12,000, Cityliner 7,500, Tipper trailer 6,000, Low-loader 9,000.
- Loading/unloading takes 5 min + 20 s per unit, which dominates laps. 35 t low-loader, logs in and timber out: lap about 63 min; 27 t semi on a 1.7 km grain shuttle: about 25 min.
- Route editor: "Return to the depot after each lap" is checked by default (uncheck for a loop); "If there is nothing to carry" pause select has "Never". Reserved vehicles still drive routes but get no contracts or recurring jobs.
- Dairy 1 and the Cement works stand still until a Farm gets Dairy herd and a Quarry gets Limestone face (deep skill nodes).

## Dec 16, live test of 0.31.x
- The Fleet page loads by hand but not inside the script (statistics load late): Reserved is read and set on each vehicle's page (/play/fleet/<id>, button "Reserved" with aria-checked), reached from the depot panel link.
- An opened sell stop sometimes shows the price list without our good at first; closing and opening the stop again fixes it.
- Coupling: in the depot panel, "Couple trailer" on an uncoupled tractor row shows buttons "Trailer #N · X t" inside that row.

## The game's own vehicle answer (read by the page, used by the script since 0.32.0)
- Opening an offer makes the page load `/api/contracts/<id>/vehicles`; the script's fetch hook reads the answer (it never asks for it itself; headers and credentials are never read).
- `estimate`: verdict, approach/loading/drive/unloading/total seconds, deadlineSeconds, carries, amount, `costs` {totalCents, metres, profitCents, vehicles[]}. Equals the Calculation block (profit = pay - costs; spare = deadline - total).
- `vehicles[]`: `vehicle` {number, model.id, class, body, cargoCategory (bulk, heavy, ...; tractors carry theirs on `trailer`), conditionBp, reserved, inService, tractor, trailer{body, cargoCategory, capacity, tier}}, `dispatchable`, `reason` (reserved, wrong_cargo), `needsBody`, `etaSeconds`, `capacity`, `suggested`, route info (`routes`, `nextDepartureAt`, `backInSeconds`).
- Seen cargo kinds: General cargo (pallets), Bulk (t), Refrigerated, Liquid (recurring list); Low-loader trailers are cargo category `heavy`.

## Free-vehicle list (Dec 17 2026)
The footer button "N vehicles free for a job" opens a floating card (`div.animate-print`), not a list inside the button's parent. Items are `li > button` "Model #N [+ Trailer #M]". The number N counts buses too. The script reads the card first (v0.32.1).

## Recurring / routes facts (Dec 17 2026, live-tested)
- `/api/depots` (the page loads it when a recurring offer is opened; the script's fetch hook reads it as it passes): per depot `recurringContracts` = running-contract limit (depots 1-3: 5, 4-5: 4, 6: 3, total 26), `recurringOffers` = open-offer limit (3/3/3/2/2/2); per vehicle model.id, cargoCategory, conditionBp, reserved, inService, onJob, tractor, trailer{capacity}. Truck models have no capacity key: static `CAPACITY` table in the script (Cityliner 15 pallets, Frost 12, Kiesel 10 t, Pendler 5; semi rigs take the trailer: box 33, tipper 27 t, tank 25 t, low-loader 35 t).
- A route holds at most 5 vehicles. The editor refuses to save while a truck that is out on a job is ticked ("N vehicles cannot go"). Untick before ticking.
- New route editor: trucks already on a route are not listed ("N on a route"); read a route's own ticked trucks by opening that route's editor.
- The Routes list (and Lines) shows only the newest routes after any change until the page is reloaded (seen 07:50: 5 of 34). Never create a route from such a list: the script reloads after each change and distrusts a list shorter than 70 % of the last.
- The route list row shows "N departure conflicts" (two laps of one truck meet); the detail has "DEPARTURES THAT MEET". A truck on two routes reads "A and B" in the editor.
- National offers pay by far the most (e.g. Mercedes-Benz-Werk 21 pallets 418 km: about EUR 8,700 a night) but need long laps (3 h+).

## Dec 17 2026 (13:00-13:25): depots, shop, bus stops, vehicle prices (all live-checked)
- **Depot levels** (Buildings tab -> depot -> "Depot level N" block, button "Upgrade to level N+1", a confirm dialog "Build for EUR 30,000" appears; pressing the first button spends nothing). Level 3 -> 4 costs EUR 30,000, takes 24 h, cancel refunds half. Level 3 parks only Van, Box truck, Rigid truck, 9 slots, 0 trailer spaces, 10 open offers, upkeep EUR 120/day; level 4: 11 slots, 4 trailer spaces, 13 open offers, upkeep EUR 180/day, adds Semi tractor (40 t). Depots 1-3 are level 4 ("This is the highest level"); depots 4 and 5 are building level 4 (ready Dec 17 22:05), depot 6 (ready Dec 18 12:55). The depot keeps working at the old level until ready. "Finish now" costs coins: never.
- **Vehicle shop** `/play/depots/<id>/shop` (Depot 6 e3c2df23-8ef3-452e-aed1-45accdc9f01f, Depot 4 eab3aa06-c754-4833-ad12-014baf190ad9, Depot 5 640b5878-265a-4f9d-a74c-1149a7f99a69; check the "Depot N" header). Models are radio inputs `input[type=radio][aria-labelledby="vehicle:<model_id>-name"]` (ids like stoltra_kiesel, stoltra_cityliner_frost). Click the radio, then read the "Buy for EUR X" button text and compare with the expected price before clicking it (clicking the row text selects nothing; a first wrong attempt bought a Pendler). "Something went wrong" after a buy: "Try again" (it was bought).
- **Prices:** Pendler 4,500 (5 pallets), Pendler Frost 5,200, Cityliner 7,500 (15 pallets), Cityliner Frost 8,700 (12 pallets reefer), Kiesel 12,000 (rigid tipper 10 t), Zugpferd 9,000, Schwerzug 12,000; trailers: box 5,500 (33 pallets), tank 7,000 (25 t), container 6,000, tipper 6,000 (27 t), low-loader 9,000 (35 t). Semi tractors/trailers show "NOT PARKABLE" in a level-3 depot.
- **Bought Dec 17 12:51-13:05:** Depot 6: 6 Kiesel, 2 Cityliner Frost, 1 Pendler; Depot 4: 3 Cityliner Frost; Depot 5: 1 Cityliner Frost; depot 6 upgrade to level 4 (EUR 30,000). All depots 9/9 (1-3 full at 13/13, 13/13, 11/11). Bus depots 12/12 and 10/10, full.
- **Building a bus stop:** Buildings tab -> button "Bus stop N/135" -> click a street on the map (a click too far from a road says "Click closer to a street") -> panel shows street, HOME VALUE, DESTINATION VALUE, "Shares its circle with ..." and "Building it costs EUR 15,000", button "Build bus stop here", "Cancel" (preview is free). Ready 15 min later ("Finish now for 1 coin": never). Cancel refunds EUR 7,500. **A stop can only be put on a line once it is ready:** the line editor's "Add a stop" list shows only ready stops.
- **New stops go on existing lines.** Full bus depots only block new buses; the buses already on a line serve every stop added to it. The bus button (0.32.3+, planLines `near`) did this by itself at 13:15: Bachstrasse and Erna-Eckstein-Strasse joined line 3 and the line was re-ordered by map position (line 3: Peter-Roos, Cheruskerstr, Cimbernstr, Friedrich-Ebert, Kirchfeldstr, Reichsstr, Weiherstr, Bachstr, Max-Brandts, Suitbertus, Erna-Eckstein; 11 stops, 20 of 135 stops built).
- Stop previews seen Dec 17 (home/destination): Bachstrasse 323/217 (built), Erna-Eckstein-Str 266/64 (built), Hellweg 291/117 (shares with Lindenstrasse), Windscheidstr 260/77 (shares with Heinrichstr), Gladbacher Str 163/123, Ratinger Str 116/194, Voelklinger Str 92/162, Aachener Str 222/52, Warschauer Str 74/92. Circle sharing lowers the real gain: prefer values with no "Shares its circle".
- Build menu counts (Dec 17): Depot 6/7, Warehouse 1/3, Concrete plant 1/4, Mill 2/4, Dairy 1/4, Forestry 2/3, Sawmill 2/3, Cement works 1/4, Quarry 4/4 and Farm 4/4 (next at company level 20). Production buildings are level 1; several stall (Cement works waits for Limestone, Dairy for Milk, Sawmill 2 for Logs, Quarry 3 output full).
- **Jobs check-up facts (12:25-12:46):** reserved trucks (#11, #16, #18, #23, #33, #36, #37, #50, #51, #57-#61) all really are on routes; idle detection equals the game's "N vehicles free" count. Offers are limited (10-17 general, 14-19 bulk at a time); bulk is the bottleneck (all tippers out). Each offer read took 8-10 s before 0.33.1 (answer wait + calc wait); now 3 s each and "No free vehicle can take this cargo now" is cached per cargo kind (150 s).
- Game events seen: goods brought back unsold ("Goods Grain to Mill ... went back into the stock"), "Quarry N stopped: output is full".

## Found by reading the page's own front-end code and answers (Dec 17 20:20)
- The page's JS chunks (`/_next/static/chunks/*.js`, ~3 MB, loaded and cached by the page itself) can be read with `fetch(url,{cache:'force-cache'})`; they hold UI code and error codes, not server formulas. Error codes seen: `stop_limit` (max stops), `bus_depot_limit` (maxBusDepots, nextBusDepotLevel), `depot_limit`, `warehouse_limit`, `too_many_stops` (line editor), `too_close`, `no_road`, `reputation_locked`, `level_too_low`.
- **A line takes at most 20 stops** (21: no lap time shown, save refused = "game refused the line"). Bot fixed in 0.34.4.
- Buildings tab "Build" block states the unlock level: next depot at company level 22 (7/7), **next bus depot at company level 20** (2/2), next Quarry/Farm at level 20 (4/4); bus stops 43/135.
- **XP rules** (/play/xp): contract delivered (on time or late) = (10 + pallets) x km x 1 XP; goods sold = 5 XP per t; passengers 1 XP each; failed = 0. Level 20 needs 2,215,839 XP (level 19, 2,021,837 at 20:12): about 194,000 XP to go, about 10,000 XP/h now. Long, heavy contracts give the most XP.
- Licences (`/api/licences`): home NRW only (price 0). Building in another Bundesland buys its licence at the price shown in the build preview (`preview.licence`).
- `/api/stats/routes` answers "internal error" on the page; `/api/market/orders` is empty (no own listings).

## Engine constants read from the page's own API answers (Dec 17, no extra calls)
- **Game speed:** `/api/tutorial.speedFactorBp = 50000` (probably 5x real time; verify against a lap time vs the clock before relying on it).
- **Thresholds:** service due below 50 % condition (`serviceThresholdBp 5000`), breakdown risk below 30 % (`3000`); recurring period 86,400 s.
- **Vehicle maintenance:** cost per km = base (e.g. 18 cents) x multiplier (`multiplierBp 10679` = 1 + km part `kmBp` 579 + days part `daysBp` 100). **Resale:** price x share, share = 1 - kmBp - daysBp (e.g. 8,691 bp after 5,796 km and 5 days), floor 15 %. **Service quote:** EUR 20 per condition point (`centsPerPoint 2000`), time = (900 s + 30 s x points) x (1 - service-time skills).
- **Skill modifiers carry caps:** handling time cap 40 % (now 19 %), upkeep cap 30 %, running cost etc. `/api/hq/skills.modifiers` lists value, uncapped and cap per effect. Respec costs EUR 500 per point (3 coins), 24 h cooldown, only when no slots are in use.
- **Production building:** handling 300 s + 20 s per unit; cement: 10 t limestone -> 8 t cement per 1,500 s, cost EUR 26 per cycle; level 2 = +20 % batch, stock 400, upkeep EUR 230/day, upgrade EUR 140,000 (36 h, refund 70,000).
- **Routes/protections:** bus min interval 1 min; goods routes have cargoWait/buyerWait (off/any/half/full), empty laps max 5 (default 3), lap limit up to 999, sell wait up to 3,600 s.
- **Bus stop demand (fit on 35 own stops, indicative, snapshot values):** demand/h / satisfaction-factor ~ 0.25 x home value + 2.1 x destination value (RMS 89 on mean 363; POIs like school/cinema add more). **Destination value is worth ~8x home value per point**; the old "home + destination" scoring overrated residential stops. Satisfaction factor (bp) ~ 6,805 + 63 x score (score 52 = 10,000); each satisfaction point = +0.63 % demand. Satisfaction losses per stop: time, standing, overload, comfort, gaveUp, putOff (`/api/stops`, 72 h window).
- Every `/api/...` answer the page itself loads is in the fetch hook (`cap`): company, depots (limits `maxDepots`, `maxBusDepots`, next levels), stops (`maxStops` 135), production-buildings (`cycleTerms`), routes (+protections), vehicles/:id, hq/skills, xp, licences.

## Spending and skilling spree, Dec 18 2026 (how to do it fast next time)
- **Loans:** Bank page input needs whole euros: set it with the native value setter plus an `input` event, wait about 1.2 s, then click the button labelled "Borrow EUR X". Without the wait it fails silently. "Available to borrow" changes with company value; always re-read it. Taken Dec 18: 147,000 and 20,898 (headroom now about 25).
- **Buying a rig:** `/play/depots/<id>/shop`; radios `input[type=radio][aria-labelledby="vehicle:norrig_zugpferd-name"]` and `trailer:norrig_kofferauflieger-name`; "Buy for EUR X" buys at once (Zugpferd 9,000, box trailer 5,500). A rig needs 1 vehicle slot plus 1 trailer space. Couple: Buildings -> Depot N -> tractor row "Couple trailer" -> inline "Trailer #X - 33 pallets".
- **Replacing a weak vehicle:** Fleet -> click row (rows have no hrefs, SPA click) -> vehicle page -> "Sell" -> "Sell for EUR X" (two steps). Pendlers sold for about 4.3K each. Depots 5 and 6 are full (11/11) after the swap.
- **Depot upgrade:** "Upgrade to level N" opens a dialog; click "Build for EUR X" in it. Depot 7 level 2 = 7,500 (6 h). Bus depot is built via Buildings -> "Bus depot N" -> map click -> "Build bus depot here" (10,550, ready after about 6 h). Max depots 7 (all built), bus depots 3.
- **Bus stops (15,000 each, ready after 15 min, cap 160):** Buildings -> "All depots" -> "Bus stop N/160" -> map click (MapLibre `MAP.fire('click', ...)`) -> "Build bus stop here". Clicking an existing stop leaves build mode: re-enter via All depots -> Bus stop before every batch. Do at most 3-4 stops per javascript_tool call (45 s limit). 21 stops built Dec 18 (49 -> about 70). Loose stops: the bus button joins them to the nearest line within 2.5 km; a line holds at most 20 stops.
- **Stop scoring used:** score = (0.25 x home + 2.1 x destination) / (1 + 0.5 x neighbours); about EUR 9.4 fares per value point per day.
- **Script vs manual UI:** the script's `goHome` pulls the page to Contracts, so call `__plaAdvisor.stop()`, wait about 10 s, do the manual work, then restart. A re-eval does not replace a running `__plaAdvisor`; only reload plus eval loads a new version. After every `navigate`, `window.*` helpers are gone (re-inject `W`).
- **Skill points:** `/play/production/<id>/skills`, `/play/depots/<id>/skills`, HQ via Company -> HQ SKILLS. `skillAuto()` (stored in `localStorage['skillAutoSrc']`, re-eval after each navigate) buys the best learnable nodes by score. Score order: cycle-time cuts first, then output, stock, cost; skips "Lean" and drawback keystones. For depots I added: parking slots 200, trailer spaces 150, then loading/unloading time. Never "Reset tree" (500 EUR per point, 24 h cooldown). The skill page sometimes fails ("The skill tree could not be loaded", rate limit): wait about 40 s, retry. `/api/skill-points` gives free points `{hq, depots:{id:n}, production:{id:n}}` but is sometimes stale or `rate_limited`. Depot ids need the full uuid: find it in `document.body.innerHTML` on the Buildings tab (`/play/depots` and `/play/buildings` are 404).
- **Skipped on purpose:** production level-2 upgrade (140K for +20% batch, payback over 100 days); swapping Stadtbusse for Gelenkbusse (profit per vehicle favors Stadtbusse); keystone "Contract crews" (-15% cost but +8% cycle time).
- **Open:** Farms 2-4 stall with "output full" (need haulage); routes button refuses rigs for Quarry 2/3 (payback 4.7-5.5 days vs limit 3); route 11 departure conflict; Farm 3/4 -> Mill 2 and Forestry 2 -> Sawmill 2 routes missing.

## Routes diagnosis, Dec 18 2026 18:35 (what keeps buildings stalled)
- Building states (Buildings -> Production list): stalled were Farm 3, Farm 4 and Quarry 2 (output full), Cement works 1 (waiting for Limestone), Dairy 1 (waiting for Milk, needs farm skill Dairy herd), Sawmill 2 (waiting for Logs).
- A quarry that has learned "Limestone face" shows "Make Limestone instead" on its page (switching is free, the running cycle finishes first). Quarry 2 was switched from Gravel to Limestone at 18:35 because its gravel was unsellable (demand low, stock full) and the Cement works was idle. Check the cement chain tomorrow: the routes button must build Quarry 2 -> Cement works (supply) and Cement works -> construction site. If gravel earns more, switch back with "Make Gravel instead".
- `routes()` notes at 18:34: "buyer price not readable" on routes 22, 36, 39 and 19 (the open stop shows "Sell for / All goods that apply here" without a price line for our good; for route 19 the buyer lists only Sand, our good was Gravel); Mill 1/2 and Sawmill 1/2 "no buyer price for what it makes"; Farm 3/4 "no buyer for Grain" (own Mill is not a Sell buyer; Mill 1/2 are fed by Farm 1/2, so a Mill 3 near Farm 3/4 is the structural fix, 22,500 + trucks); Sawmill 2 "no buyer for Timber".
- Trailer space is the limit for new rigs: Depot 2 has 5 of 6 trailers (1 free; a tipper trailer #10 stands free without a tractor), Depot 3 trailers 4/4, Depots 5 and 6 full (11/11). `mayBuy`/`pickDepot` already need a free slot and a free trailer space, and `buyRig` re-checks them in the shop. Skill "Kerb markings"/"Trailer yard" (+1 trailer space each) were taken in Depots 4, 5, 6 and 93eb41f8 today.
- 20 vehicles were free for a job at 18:30: vehicles are not the bottleneck, work (routes, offers) is.
- **Dec 18 18:55: Mill 3 and Mill 4 built** for the idle Farm 3 (6.8761, 51.2121) and Farm 4 (6.9147, 51.2700) grain: Mill 3 at (6.862, 51.208) cost 30,640 (land 8,140), Mill 4 at (6.9, 51.285) cost 25,057.50; both ready Dec 19 04:54, then the routes button should chain Farm 3 -> Mill 3 and Farm 4 -> Mill 4 (needs a free slot and trailer space; tipper rigs for grain). Build rule found: same-kind buildings need a minimum distance (a spot 3.7 km from Mill 1 was refused); preview by `MAP.fire('click')` in build mode (Buildings -> All buildings -> "Mill"), check "Building here costs ...", then "Build here". Map building positions: `MAP.querySourceFeatures('production-buildings')` (properties id/label/icon).
- Route 19 still points Quarry 2 -> Construction site near Gruiten after the Limestone switch: the routes button must re-point it to the Cement works 1 (supply) or the switch is wasted. Check the routes note after the next pass; if not changed, edit by hand.
- Parse failures ("buyer price not readable" on routes 22, 36, 39): the open sell stop shows no goods/price list at all ("Sell for / All goods that apply here / Only these goods ..."), so the buyer may not list our good at that moment; not fixed yet, needs a live look at the stop of route 36 (Aldi, flour).

## Dec 18 19:30 spend-all (1-hour rule): concrete chains, 8 stops
- Loan taken: 26,886 (available now about 129). Cash 190K -> spent down to about 19K.
- **Concrete plant 2** at (7.04, 51.25) next to Quarry 2 (7.0525, 51.2485), cost 27,977.50, ready Dec 19 07:14; **Concrete plant 3** at (7.035, 51.308) next to Quarry 4 (7.0298, 51.3022), cost 27,502.50, ready 07:15. Reason (measured): Concrete plant 1 earns about +23.8K/day over selling the quarry mix (Quarry 1 aggregate mix = concrete recipe: 6 t gravel + 4 t sand -> 12 t concrete); concrete is about 55/t, cement 38.93/t, gravel 14.46/t, limestone 4.7-5.4/t. TO DO when the plants are ready: switch Quarry 2 and Quarry 4 to "Make Aggregate mix instead" (free) and let the routes button build Quarry -> Concrete plant -> site (like Route 17). Until then Quarry 2 makes Gravel again (limestone switch reverted 19:25).
- 8 bus stops built (15,000 each, ready ~19:45) from a 40-point scan (score = (0.25 home + 2.1 dest)/(1+0.5 nb)): Bergische Landstrasse 347, Diepenstrasse 275, Ziegelstrasse 223, Westfalenstrasse 200, An der Piwipp 187, Tichauer Weg 154, Schimmelbuschstrasse 149, Ikenstrasse 147. The bus button joins them to the nearest lines. Stops now 78/160.
- Helpers for a scan without the repo tools: fetch hook `cap`, `pv(lon,lat)` (MAP.fire click, read /api/stops/preview), `allStops()`, `stopCandidates()`, `scanStops()`, `scanTop()` (tools/analysis-helpers.js); build: preview click then "Build bus stop here", then All depots -> "Bus stop N/160" to re-enter build mode.

## Dec 18 19:30 hurdles list (act-don't-look rule)
- Bus pass said "bus stop names not readable" for ~8 min after building stops: unfinished stops show as "X · being built, ready ..." with no name line. Fixed in 0.34.10 (counted as `building`).
- Heavy rigs: only 3 Grubner Schwerzug exist (#50, #60, #61, all Reserved, earned EUR 54K / 22K / 11K, best vehicles in the fleet). Sawmill 2 (+EUR 18.6K/day if fed, 60 t/h logs) and Sawmill 1 (+EUR 25.6K/day) are limited by free Schwerzug rigs (EUR 21K each: tractor 12,000 + low-loader 9,000). Forestry 2 makes 57 t/h logs, sold now at EUR 8.05 (Route 40).
- Zugpferd #100-#103 sit at 13-15% utilization; Cityliner #73-#85 and Kiesel #88-#93 at 20-34%. Work, not vehicles, is the bottleneck: new goods routes should take these before buying.
- Cash at 19:28 EUR 24.8K, loan headroom about 0: nothing left to spend until income arrives.

## Dec 18 19:55 optimize pass
- Bought Grubner Schwerzug #110 + Low-loader (EUR 21,000) at Depot 4 (the game couples the trailer itself on purchase). Cash was EUR 42K, now about EUR 21K; loan headroom about 0.
- Bus pass ran at 19:51: 78 stops, line 4 took 5 new stops.
- Open bug: Sawmill 2 -> "no buyer for Timber" even with a free Schwerzug (the buyer list the editor shows must hide timber buyers, while Sawmill 1's Ship panel lists them at EUR 22-29/t). Also "buyer price not readable" on Routes 39, 17, 40: the price list sometimes shows only other goods (sand, limestone) for the buyer; read it from the Ship panel / fix the pass next.

## Dec 18 20:20 routes pass fixed (v0.34.13)
- Sawmill 2: the "no buyer for Timber" note came from a pass with no free Grubner Schwerzug; once #110 (bought 19:52) was free the pass set "new route for Sawmill 2 -> Hilden (1.3 km, EUR 29.12/t, lap 55 min)" and reserved #110. The buyer list in the editor does list timber buyers (50 of them, "buys Timber", EUR 22-29).
- "buyer price not readable" is a one-off render fault: by hand the price lines show within 1.5-2 s every time, offscreen or with the map moved away; no network request is involved. Fixes: last known price per route (12 h), editor close-and-reopen once, and routes that sell a factory's product (Route 17) are left as they are. A full pass at 20:20 showed no unreadable-price note.
- Farm 3/4 "no buyer for Grain (list 0)" is expected until Mills 3/4 are ready (04:54): grain has no market buyer, only our mills.

## Auto-service (vehicle page, seen Dec 18 20:40)
Each vehicle page has a SERVICE block: checkbox "Auto-service", "Service below N %", "When: On arrival home / On a schedule (every N days at HH:MM)", button "Save rule". "Arriving home below 50%, a service starts by itself when your balance covers it." #35 (39 %, service dearer than the script's EUR 1,500 limit) was set to On arrival home below 50 %. The default seen on #35 was a schedule every 2 days at 00:00 below 35 %. The script's own service visit loads the vehicle page and its "Back to the map" link is a full page load: under an eval-injected script that kills it; under Tampermonkey it restarts. Next step: set "On arrival home below 50 %" on every vehicle once (about 90 pages) and retire the script's service visits.

## Dec 19 2026, 18:00-19:00 (seen live during the first Director run)
- **Route editor stop list:** "Add a stop" is a button that opens a list (`[role=option]`), next to a "Contract" filter ("All places"). The list fills in steps: 18, 24 and 39 entries seen in a fresh editor, 52 during the run.
- **Entry labels:** a contract stop reads "<name> · pickup General cargo · 33.4 km as the crow flies" (or "· drop-off ..."), so match name and kind at the start only. Own buildings are listed by bare name.
- **What the page reloads by itself:** company, production buildings, skill points and stops refresh passively. `/api/depots` and `/api/routes` load at page start and again after some page changes (routes within 1-2 s during a pass over the buildings). Timings: `docs/director.md`.
- **429 bursts:** 44 of 73 refused requests in one burst were `/api/production-buildings/:id/skills` (skill pages opened back to back).
- **Cargo types:** gravel, sand, limestone, concrete, cement and grain are bulk; logs and timber heavy; flour general (pallets); dairy products refrigerated (pallets); **milk is liquid, so a tipper cannot carry it** (tank trailer).
- **Milk recipe:** a farm's "Milk" recipe is locked behind the farm skill Dairy herd (`dairy_herd`); Farm 1 offered no milk button. Dairy 1 has no milk source until then.
- **Recipe switch:** one button, "Make <recipe> instead", no extra confirmation seen. Quarry 2 switched from Aggregate mix to Sand at 18:46 (30 t an hour of sand instead of 14.4 gravel + 9.6 sand).

## Observed Dec 19 2026, evening
- Vehicle page "Use" is a radio group: All trips / Part of the day / Reserved. A reserved vehicle takes no contracts or recurring contracts, but still drives routes.
- A trailer can be sold once uncoupled; the unused box trailer sold for its full EUR 5,500.
- Several night routes for one contract book the same trucks and show departure conflicts.
- A route refuses the same place twice in a row; two collect stops with a site between them let a truck load one good first (route 67: sand, plant 3, gravel, plant 2, plant 3, sell). Each stop can be limited to chosen goods. A newly added stop has both Supply and Collect ticked.

## Request load (measured Dec 19, script v0.44.0)
- The game itself makes about 100 requests a minute on the map page (lessons and tutorial alone about 75), even with the script stopped.
- A vehicle page left open polls company and vehicle every 2 s: about 80 extra requests a minute. Always go back to the map.
- With v0.44.0: 201 a minute idle-with-jobs, 185 a minute during a full goods pass, 0 refusals (429) in both windows (2.2 and 5.2 minutes).
- Right after a change the Routes list can show one route out of 40+. A count check kept only in memory is lost on reload (that made duplicate night routes).

## Statistics pages (seen Dec 19)
- /play/fleet/routes: per route revenue, goods sales, costs, profit, fill, missed contracts. /play/fleet/production: per chain and building sales, costs, investments, utilisation, hours waiting for inputs or output full, and goods passed between own buildings with their base-price worth. /play/fleet/depots: per depot. /play/fleet/trips: every leg. Periods 7 days, 30 days, all time.
- A box-trailer rig can be saved on a grain route; the route list then says "a vehicle carries none of it" (seen on route 116).
- v0.45.x: 0 refusals in 5,581 requests over 30 minutes, two full goods passes included (Dec 19, 22:23 to 22:53).

## Seen Dec 20
- /api/stats/production sometimes answers 500 after about 5 s ("Could not load the statistics"); opening the page again works.
- A truck out on a job is not offered in the route editor.
- Signing out of the built-in browser also clears the script's saved history (journal, seen dates, action record, given-up moves).
- Fleet statistics "All time" totals are counted by the server: two readings give exact flows for the time between, browser closed or not. Buildings younger than 7 days show the same figures under 7 days.

## Bank: loans and repayment (measured Dec 20)
- /play/bank: table rows "Loan N | taken | borrowed | remaining | rate a day | interest a day | interest paid | Repay".
- "Repay" opens the next row: "Amount to repay on loan N", a prefilled amount field, "Repay €X" and Cancel. Any part may be repaid; no fee shown.
- 73 loans open on Dec 20, all at 1.5 % a day. Credit limit = EUR 5,000 + 50 % of company value, so repaying frees the same room to borrow again.
- Operating profit (profit and loss) does not include interest; "Interest" is listed under Financing.

## Vehicle answer time (measured Dec 20 19:26)
- `GET /api/contracts/<id>/vehicles` (made by the page when an offer opens) took 9.6 s with 43 vehicles listed. Wait for it; never fall back to the screen on a short timeout.
- Sample of 28 answers (Dec 20 19:50-19:56): median 4.3 s, 95th percentile 10.1 s, longest 10.1 s; 19 over 3 s, 8 over 9.4 s.
- The Bank's Borrow button reads "Borrow €6,616.00" once an amount is typed.
- The game data's recipe time is the base time. A building's page shows the real one (Mill 1: every 14 min 24 s, not 20).
- Mill 1 already has its speed skills (Milling rhythm ... Round-the-clock milling); left: Motor upgrade, Bran separation, Great silo, Hopper bank.

## Seen on Dec 22 2026, 18:10-18:30 (game pages, nothing confirmed)
- **Cancelling a recurring contract** ("Terminate …" -> "Terminate for €X" / "Keep it"): costs the pay of one full period and reputation, on every contract looked at (3 of 18; same text). By docs/rules.md it is therefore never done: contracts run out and are not renewed.
- **Selling:** vehicle page or trailer page -> "Sell" -> "Sell for €X" / "Keep it". Only at home and, for a trailer, uncoupled. Resale: purchase price less about 3.3 % per 1,000 km (truck; trailer about 2.2 %) and 0.3 % a day, never under 15 %.
- **Trailers:** depot page -> "Uncouple" / "Couple trailer" on the tractor's row; the list opens inside the row. The game usually couples a new trailer to a tractor without one by itself. So a semi changes its cargo for the price of a trailer.
- **Route editor:** each stop has "Collect for / Supply for / Sell for": "All goods that apply here" or "Only these goods" (then a tick per good). A route takes only trucks that are idle at the route's own depot.
- **Skills:** "can be learned, picks a branch": the first skill of a branch closes the other branch.
- Right after a purchase the header shows the old balance for a moment.

## Midnight (read in the game's ledger, Dec 22 2026)
- Every amount in Profit and loss, Table, opens the ledger rows behind it (`/play/ledger?category=interest&from=...&to=...`).
- Booked at 00:00: interest per loan = the day's AVERAGE open amount x 1.5 % (money borrowed at 18:00 costs a quarter of a day), upkeep per building, stop, depot and vehicle by its hours, the alliance share = exactly 2 % of the day's operating profit (865,216.20 -> 17,304.32), and the automatic services.
- An automatic service starts only when the balance covers it. Breakdown repair rose from 700 a day (Dec 16, 17) to 45,200 (Dec 22).
- Short of cash: on Dec 21 at 00:00 the account held EUR 21,105 and interest, upkeep and alliance were EUR 44,286, so it went about EUR 23,000 below zero. Nothing was refused and no penalty line appears that day (measured from the books; the balance itself was not seen).

## Buses, breakdowns, workshop, offers (read in the game, Dec 22 2026 evening)
- **Breakdowns:** 63 repairs = EUR 45,200 on Dec 22, about 48 of them buses; 28 of 39 buses stood below 30 %. City bus 700, articulated 850, Zugpferd 1,000, Cityliner 450, trailer 500. A repair brings a vehicle back to about 30 % only, so the next one follows.
- **Service** brings 100 %. EUR a point: city bus 20, articulated 25, Cityliner 12.50, semi 30. Paid live 20:39: #69 at 0 % 2,500, #135 at 10 % 1,798, #104 at 34 % 1,640.
- **Auto-service rule** (vehicle page): "At each slot, a service starts at the depot if it is below 35 % and your balance covers it. Away at a slot, it is serviced on its next arrival home." The other choice is "On arrival home".
- **Resale of a bus:** #133, 3 days and 9,292 km old: 80.52 % (EUR 12,078 of 15,000), less 2 % per 1,000 km and 0.3 % a day, never under 15 %. The condition does not matter.
- **Two lines may share all their stops**; a line only takes buses of its own depot. The game sends its line list again only when a page needs it: a missing confirmation is not a failure.
- **Lines, measured** Dec 22 07:43-19:53, EUR an hour of driving, fares / costs / profit a bus: Line 7 6,908 / 1,874 / 387; Line 8 5,047 / 3,093 / 150; Line 9 3,744 / 1,543 / 275; Line 10 3,484 / 785 / 540. Line 8 earns least per bus in every stretch since Dec 20.
- **Requests:** opening a depot page makes the game load a page for every vehicle in it. Eight depots in a row = 54 refusals (429) in a minute. Minutes with 232-267 own requests had 0-3 refusals; about 80 within 10 s brought 73-107 refusals; map tiles and program files do not count.
- **Offers:** about 60-90 are open at a time and a read takes 1-2 s.
- **A buyer takes a fixed amount an hour for all routes together.** Three routes to the same shop sell what one sells. Route 72 already filled ALDI Süd in Hilden (30 flour an hour); Routes 154 and 155 were sent there too on Dec 22 and brought nothing. Since v0.78.0 the engine moves such a route to a free buyer.
- **Buyers differ in price for the same good:** timber 22.35-29.15 within 5 km of Sawmill 3.
- **Idle trucks, Dec 22 20:47:** 10 of 95 stood free: 7 Cityliner, 2 Zugpferd with box trailer, 1 Schwerzug; no Kiesel, no tipper rig, no tanker, no Frost. Offers left at that time (21:00): 55 not read yet, 7 need more trucks than one job may take, 4 have no truck of the type, 2 lose money, 1 is too late. 40 jobs were sent from 20:24 to 21:00 for EUR 26,135.
- **Saving a route:** the game answers with the whole route as it is now (stops, buyer, trucks, version). Opening a vehicle page sends the route list again only when the page's copy is old.
- **Distance in the buyer list:** the straight line from the building, to 0.1 km (checked on 6 known buyers, off by 0.03-0.05 km). Name plus distance tells which buyer it is; "Construction site near X" and shops of a chain occur several times per town.
