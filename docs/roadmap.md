# Roadmap

## Next (Dec 12, 18:05; v0.17.1)
- Running in the built-in browser with jobs on. The user's own Tampermonkey copy still needs 0.18.0 (truck timetable: dry run live on Dec 12, no shared route saved yet). Seen live: return to Contracts from the Market page with an editor open, Advisor on "check now", recurring dry run with the editor's lap (6 contracts covered).
- Open question to the user: should recurring accept national (long-haul) offers? See docs/failure-cases.md.
- Tippers: the user bought #20 and #21 at 18:00 (5 now, 4 free for jobs). Check after some hours how often they idle and what they really earn, and compare with the Advisor's estimate (about EUR 267 a load).
- Watch the next services (#5 first). Not seen live: retry after an error, sending a job that was left waiting.
- After a purchase the Advisor's tipper count is up to 10 min old (service pass) and its advice up to 30 min.
- Loans about EUR 103,700 (1.5 %/day): repay once the tippers have earned.

## Still open from the feature review (Dec 12)
- National recurring (reputation 500+): night logic has no distance cap and ranks long runs first; think about wear.
- Bulk recurring for tippers at night (today general cargo only).
- Stop only acts in the tab where it is pressed (flags are read once when a tab takes over).
- Advisor's buyer comparison can contradict the routes button (different drive model).
- Routes: check the 6 h hold before probing buyers. Bus: the line loses money, keep the button off.
- Advisor level-2 formula uses the quarry's cycle cost for every building. Night cutoff 00:30 also blocks box trucks on no route.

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
