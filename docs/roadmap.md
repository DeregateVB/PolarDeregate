# Roadmap

## Next step (Dec 12, 17:35)
- 0.16.0 (truck service + recovery) is written, not run in the game. Auto mode blocked pressing "Service" on #6 (38.8 %, at home, set to "Reserved"): needs the user's approval in chat, or the user presses it. Then deploy, dry run `service()`, start jobs. Undo "Reserved" on #6 after service.
- Jobs are off on the user's request. Old 0.15.0 copies in this browser profile are blocked by their job counter (key `plaAdvisor.accepts`).

## Feature review (Dec 12, 17:20; nothing changed in the script yet - waiting for the user's pick)
Add:
1. Truck service / wear (nothing handles it). Seen: #6 39.48 % (auto-service below 35 %, schedule, next Dec 14 00:00), #5 42.51 % (below 40 %, next Dec 13 00:00). Day chaining keeps trucks away from home. Night routes don't check condition. About 1.3 % lost per 100 km.
2. Day jobs: send a job that is already waiting (after reload/failed dispatch the script only pauses, line "Paused: a job is waiting").
3. Jobs: one unexpected error turns the button off for good; retry a few times first, and make a stop visible (tab title).
4. National recurring is unlocked (reputation 657, needs 500): night logic has no distance cap and ranks long runs first; decide together with service.
5. Bulk recurring for tippers at night (today general cargo only).
6. Offer bottleneck: bulk offers clog shared slots (11 of 15), box trucks idle 55 %, tippers 14 %: advisor should count the freed slots when judging a tipper.
7. Stop only acts in the tab where it is pressed: a waiting tab saves the switch, the running tab never re-reads it (flags are read once when a tab takes over). Seen Dec 12: the previous chat's hidden pane kept running jobs while the new pane showed "Waiting: it already runs in another tab" (state() there says jobs: true).
Remove / merge:
- Advisor's own buyer comparison (different drive model than the routes button, can contradict it); share one reading pass between advisor and routes.
- Routes: check the 6 h hold BEFORE probing buyers in the editor (saves requests).
- Bus button: line loses (fares 73.78 vs running 80.81 all time, plus upkeep about 145/day); keep off until more stops are wanted.
Smaller:
- Advisor level-2 formula uses the quarry's cycle cost (45/h) for every building.
- Night cutoff 00:30 also blocks box trucks that are on no route.
- Projects, market, depot/HQ skill points are not covered.

## Done up to v0.15.0 (Dec 12)
- Advisor window (0.12-0.14), goods routes button (0.15.0). See CHANGELOG.md.

## Done (v0.11.0, Dec 12)
- Bulk jobs with tippers (0.10.0), activity log and auto-opening Contracts on a button press (0.11.0). Watched live: one-off jobs sent by the script, bus line PLA created. Not yet seen: the script taking a bulk job itself.
- Third button **bus** (one line `PLA`, buys nothing); jobs count only idle trucks; ready for Tampermonkey in the user's own browser.
- Two independent buttons: **jobs** (one-off contracts, fills idle trucks) and **recurring** (accepts recurring contracts, keeps night routes). History in CHANGELOG.md.
- Verified live: one-off accept/dispatch; recurring Accept and Save route (3 accepts, 6 routes).

## Next
- Goods routes (0.15.0): check Route 4 earnings at the new buyer after a day; once a concrete plant (and sand source) exists, run `routes()` dry first and watch the first Supply route.
- Offers (0.14.0): after a day of the jobs button, read "new offers per hour" in the Advisor and decide: more tippers (bulk clogs the slots) or depot level 4 / offer skills.
- Advisor (0.13.0, recommend only) ran live on Dec 12: next step another quarry; see whether truck verdicts make sense after some hours of idle samples; later add other chains, projects, market.
- Bus button: creating and saving line PLA and re-checking it ran live (Dec 12, 0.11.0). Never ran: changing an existing line, adding stops and reordering, pausing, tuning. Check after a full day with both directions.
- Next bus stops (user, Dec 12): pick them to raise satisfaction too, not only demand (stop page shows the penalties: travel time vs car with walk and parking, full bus, crowded stop, comfort).
- Bus service hours could follow each stop's hourly demand table (now fixed 06-22).
- Bus step 2, only once profit is shown: the script builds stops and buys buses (needs stop placement on the map, order of stops, loans).
- Stop candidates (home/destination): Graf-Adolf-Strasse 369/124, Konrad-Adenauer-Platz/Hbf 205/319, "...rstrasse" 317/170 (station + town hall).

## Check soon
- First night (Dec 13): did all 6 recurring contracts get delivered? (`/play/ledger?contract=<id>`, open in a new tab; route missed departures.)
- `Resume route` / `Delete route` have never run live: watch the first ones.
- #6 was at 47 % (auto-service below 50 % can make it miss a departure).
- Possible improvement: offers whose pickup and drop-off have the same name are skipped (e.g. Dortmund -> Dortmund, 41 pallets).

## Open points from dispatching
- Not proven: behaviour in a truly hidden tab (the built-in browser always reported it visible).
- The script pauses while another in-game view replaces the Contracts list.
- Constant use wears trucks; trucks below 30 % are not sent. Service costs money: only when the user asks.
- 3 gravel market test listings may still be open: check /play/market.

## Later ideas
- Market/gravel, maintenance, buses, loans.
- Chain contracts: dispatch a RETURNING truck to the next pickup only if the picker row proves it arrives in time (and it has no route departure first).
- Refrigerated offers once a reefer exists. (Bulk: done in 0.10.0; watch the first bulk job the script takes itself.)
- Explore other pages in a NEW browser tab: loading another page in tab "seed" removes the running script.
