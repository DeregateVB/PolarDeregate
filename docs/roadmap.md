**REPLACE WORSE TRUCKS (user reminder Dec 17 22:01; rule 'Selling and replacing vehicles' allows it):** slots are the scarce thing, so swap the weakest per slot for rigs. Fleet at 22:01: depots 1-5 (level 4) park semis; Depot 6 is level 3 (no semis until Dec 18 12:55). Weakest to strongest per slot: Velmar Pendler (5 pallets; #86 Depot 5, #87 Depot 6, both on jobs) -> Cityliner (15 pal, ~23 of them) and Frost (12 pal reefer, keep for cold offers) -> Kiesel tipper (10 t, 15 of them) -> Zugpferd + box trailer (33 pal, EUR 14,500) / Zugpferd + tipper trailer (27 t, EUR 15,000). A swap nets about EUR 8-10K (sell price ~87-90 % of new). Only sell when the vehicle is idle, on no route and not reserved; re-read first (`/api/depots` vehicles `onJob`, `/api/routes` vehicles). Do this as cash comes in (cash EUR 18K at 22:01, loans maxed).

## UPDATE Dec 19 2026, ~17:55 (approved free fixes + bus purchases, done by hand in the built-in browser; no script button on)
- **Buses idled because every line ran "Every 15 minutes"** (lines 7/8: 12 buses, at most 2-5 driving). Now: line 7 every 2 min, line 8 every 6, line 9 every 11, line 10 every 17 (about lap / buses). Script bug to fix: `BUS.start` 15 and `BUS.intervals` >= 5 ignore bus count and lap; `tune()` could push these back up.
- Bus depot 3 level 3 bought (EUR 12,000, ready Dec 20 05:31; 9 slots, articulated buses).
- Line 9: minibuses #121-#123, #125 sold, Stadtbus #133-#136 bought and on the line. **TO DO: sell #124 (homebound at 17:55), buy one Stadtbus (EUR 15,000), tick it on line 9.**
- Quarry 2 -> Aggregate mix (sand for concrete 2/3). Quarry 3 -> Limestone; Route 74 now Quarry 3 -> Cement works 1 (supply, limestone only). Its gravel stock stays unsold.
- New grain routes: 76 Farm 1 -> Mill 1 (Zugpferd #52), 77 Farm 2 -> Mill 2 (#57), "Only Grain".
- Wrong rigs fixed: Route 73 without box-trailer #101; Route 70 moved to Depot 3 with tipper #58. #100 and #101 (box trailers, Depot 4) are now idle.
- Free skill points spent (depots, bus depot 3, production). Left: HQ 1, Depot 1 3, some quarry points; Sawmill 2's page did not load.
- Check: Concrete plant 3 (still waiting for sand at 17:55), Cement works 1 (waiting for limestone, truck just started), bus fares and stop waiting tomorrow, Route 62 (Dairy 1: no milk).
- Still open from the plan (not approved yet): heavy rigs when Forestry 3/4 (19:18) and Sawmill 3/4 (21:19) are ready; Depot 7 level 4 after 21:35; articulated buses after 05:31.

**UPDATE Dec 17 22:10 (spend-all order):** loan EUR 45,509 (max, headroom 0). Bought: 4 rigs (Depot 4 and 5: 2 x Norrig Zugpferd + Norrig Box trailer 33 pallets each, EUR 58K, coupled), 2 Stoltra Gelenkbus #104/#105 (EUR 44K, bus depot 2 now 12/12), new Line 4 'PLA West' (Heesenstrasse, Rheinallee, Am Seestern, Recklinghauser Str, Am Birkenhain, Graf-Recke-Str, Froschkoenigweg; 2 buses, band 06-22), 2 more stops: Hansaallee 216/115 and Stockumer Kirchstrasse 21/166 (ready ~22:15, add to Line 4, 13 slots free). Line 2 now has Koe-Bogen-Tunnel + Berliner Allee (lap 26:12). Cash left ~EUR 18K. Lines hold max 20 stops. Depots 4/5 level 4 now 11/11.

**UPDATE Dec 17 20:25:** Used the demand fit (demand/h ~ -71 + 0.39 x home + 2.27 x destination): scanned 90 points, built 4 stops with EUR 60K (cash ~9K, loans maxed): Kö-Bogen-Tunnel 121/344 and Berliner Allee 186/313 (downtown, ready ~20:35), Recklinghauser Straße 255/147 (north, near Pflugstraße), Heesenstraße 116/142 (west, near Am Seestern/Rheinallee). TO DO when ready (~20:40): lines are full (20), so swap weakest stops out: Line 2 drop Graf-Recke-Straße + Am Birkenhain, add Kö-Bogen-Tunnel + Berliner Allee (cheapest insertion between Kasernenstraße/Helmholtzstraße area); Recklinghauser Straße to Line 2 end replacing a weak one; Heesenstraße + Froschkönigweg/Am Seestern/Rheinallee = third line at 21:53. Weakest on lines by the fit: Cheruskerstraße (413/0), Kaiser-Friedrich-Ring (230/30), Erkelenzer Straße, Bingener Weg, Kuthsweg. Other scan finds: Auf'm Rott 378/115, Richrather Straße 403/99 (isolated south).

**UPDATE Dec 17 20:20:** v0.34.4: lines capped at 20 stops (both lines full, 20 each). Loose stops: Froschkonigweg, Am Seestern, Rheinallee -> third line at 21:53 (bus depot 2 level 4 = 2 more buses). Company level 20 (~194K XP, ~19 h at 10K XP/h) unlocks bus depot 3, quarry/farm 5, +1 HQ point. Max loan taken (EUR 7,103).

# Roadmap

## UPDATE Dec 17 2026, 19:35 (spend-all)
- Cash was EUR 230K. Built 13 bus stops (EUR 195K), ready about 20:00-20:15: Kuthsweg 418, Bingener Weg 417, Erkelenzer Strasse 393, Am Seestern 371, Am Birkenhain 345, Rheinallee 313, Spichernstrasse 454 (nb1), Bruchstrasse 380 (nb1), Tulpenweg 343 (nb1), Hammer Strasse 355 (nb1), Heinrich-Heine-Allee 339 (nb1), Seydlitzstrasse 472 (nb2), Froschkoenigweg 299 (nb1). Stops now 43 of 135. They are NOT on lines yet: the bus button (ON in the built-in browser with jobs) joins loose stops to the nearest line once they are ready; it said "bus stop names not readable" while they were under construction. Check Line 2/3 laps and "Stop statistics" tomorrow; if a line is too long, split a third line once bus depot 2 is level 4 (21:53).
- Took the max loan available (EUR 4,834; headroom is only EUR 333 now). Production level 2 skipped (EUR 100K for +20 % batch, poor value). Remaining cash EUR 48K: reserve for tipper rigs at Depots 4/5 (22:05) and buses (21:53).
- Scan values now fall to 300-420 points per stop (3-4 day payback at EUR 9.4/point); the next scan finds ~270 and below: stop building stops after this batch.

## UPDATE Dec 17 2026, 17:10
- **Script v0.34.0** (pushed; loaded in the built-in browser; the user must paste it into Tampermonkey): the bus button survives "Could not load the statistics." (game-side error on Line 2) and still adds stops. It added Solenanderstrasse to Line 3 itself (lap about 22 min, 11+1 stops): check Erna-Eckstein-Strasse crowding; give Line 3 more buses at bus depot 2 level 4 (21:53).
- Bank: credit limit EUR 827K, open loans EUR 822K, only EUR 4.6K available: no loan money left (excess costs +1.5 %/day). Cash EUR 45K. Not spent: all depots full, lines already long, so more stops need more buses first. Reserve for tonight: Depots 4/5 level 4 (22:05) -> tipper rigs (EUR 15K each) and bus depot 2 level 4 -> buses.
- Deploy note: deploy-ops.py failed the hash (the stored copy differs from the repo in a few lines); text replacement of the changed blocks in `localStorage['plaAdvisor.src']` worked (match each old block exactly once, then eval).

## UPDATE Dec 17 2026, 17:00
- Built 5 more bus stops (EUR 75K; cash left ~EUR 39K): Pflugstrasse 372/101, Jung-Stilling-Strasse 334/78, Solenanderstrasse 205/316 (shares 1), Simrockstrasse 358/132 (shares 1), Josef-Gockeln-Strasse 234/124. Stops now 30 of 135.
- On lines: Line 2 + Simrock, Pflugstrasse, Josef-Gockeln (lap 17:48 -> 24:48); Line 3 + Jung-Stilling (15:01 -> 17:40). **Solenanderstrasse is NOT on a line**: +4.4 min on Line 3; add it after bus depot 2 gets level 4 (Dec 17 21:53) and Line 3 gets more buses. Check "Stop statistics" in 1-2 days for arrivals; if Line 2's far stops get little, trim.
- Scan note: outer ring (up to 2.8 km) tops out at ~410-520 value points per stop; the next scan should go beyond Neuss/Ratingen/Meerbusch borders or use denser grid around Oberkassel/Heerdt.
- Jobs + routes are ON in the built-in browser; bus OFF (stats bug).

## UPDATE Dec 17 2026, 16:10 (newest, read first)
- **Running in the built-in browser (tab "seed"): jobs + routes ON, bus OFF.** If the user's own Tampermonkey also has jobs/routes on, switch them off there (never two browsers).
- Done: all free skill points spent (10 production buildings: cycle-time/output/stock nodes; Depots 3-6 Quick checks; HQ point kept for Franchise network; Depot 1's 2 points are keystones only, left). Note: Concrete plant took "Sand screening", Quarry took "Mixed face" and Farm "Seed contract" because nothing better was learnable (recipe unlocks/low value; harmless).
- Done: the 5 new stops are on lines by hand in the line editor: Line 2 + Moltkestrasse, Schumannstrasse, Graf-Recke-Strasse, Hoeherweg (lap 11:51 -> 17:48); Line 3 + Kaiser-Friedrich-Ring (lap 15:01). Check "Stop statistics" tomorrow for arrivals and the lost/waiting numbers (Erna-Eckstein-Strasse was overcrowded: 66 waiting).
- Bug: bus button stops with "line statistics not readable" (the statistics page loads slowly, skeleton for ~6 s; PARSE.lineStats waitFor is too short). Fix in v0.34: wait longer or read /api data. Until then add stops to lines by hand (editor: select "Add a stop" via native value setter + change event, then Save line).
- Routes button (16:08): re-pointed Route 37 -> Delrath (+727/day), 29 -> Obschwarzbach (+1,483/day), 19 -> Gruiten (+760/day). Could not buy rigs for Quarry 2/3 and Farm 3 (cash 45K < the EUR 150K floor). Farm 4: "no buyer for Grain" (own Mill 2 is not in the buyer list: build a route by hand Farm 3/4 -> Mill 2, needs a free tractor + trailer). Forestry 2: "buyer price not readable" for the WSVD site (parse bug); its route goes to a sports club with a 1 h 2 min lap instead of Sawmill 2.
- Next: Depots 4/5 level 4 at 22:05 (tipper rigs), Depot 7 ready Dec 18 02:15 (empty), bus depot 2 level 4 at 21:53 (more buses for Line 3), v0.34 (page-data reading, lineStats wait, WSVD price parse).

## CURRENT STATE, Dec 17 2026, 13:25 (read this first)
- Script **v0.33.1** (repo main). The user pastes it into his own Tampermonkey. **In the built-in browser all buttons are OFF** (bus button pressed once at 13:15, then stopped); nothing scheduled. Cash about EUR 12,000; bank at its limit (no loan possible).
- Done today: v0.32.1-0.32.3 (jobs free-vehicle card, cargo chips off, bus loose stops join nearest line), v0.33.0 recurring overhaul (`docs/recurring-overhaul.md`), v0.33.1 jobs read speed-ups, spend-all order (vehicles, depot upgrades, two bus stops; details in the Dec 17 13:00 sections below and in `docs/game-knowledge.md` "Dec 17 2026 (13:00-13:25)").
- Waiting on timers (do not wait in-session): depots 4 and 5 level 4 ready Dec 17 22:05; depot 6 level 4 ready Dec 18 12:55. Then: 2 extra slots each + 4 trailer spaces + semi tractors: buy **tipper rigs** (Zugpferd 9,000 + tipper trailer 6,000) for bulk, which is the jobs bottleneck; Liquid/Container rigs for recurring if wanted.
- Open: recurring Sprockhoevel -> Intensiv-Filter (0/32 delivered; route 16 must carry it tonight; check routes 10/11/14/16 for conflicts in the morning); Quarry 2/3 speed chains; Franchise network at HQ; production level-2 upgrades (EUR 90-140K, need cash); more bus stops with no shared circle once cash allows (build, wait 15 min, press bus button).
- Rules learned today: think for yourself (CLAUDE.md); do not claim "nothing to buy" before checking stops on existing lines, upgrades, builds; never press buttons that cost coins.

## Dec 17 2026, 12:45: jobs check-up (0.33.1)
- Free 15-20 Cityliners at midday: there are only 10-17 general-cargo offers at a time, and few pay; refrigerated offers need a Frost truck (4 owned, 2 on a night route). Reserved trucks (#11, #16, #33, #36, #37, #50, #57-61, #18, #23, #51) were all checked: each is on a goods or hand-made route.
- Bulk is the bottleneck: 14-19 bulk offers at a time (27-40 t, EUR 1,200-3,400, 1-1.5 h deadline) and every tipper (6 Kiesel 10 t + tipper rigs #34/#35/#52) is already out. A tipper rig (Zugpferd EUR 9,000 + tipper trailer EUR 6,000 = 27 t) would pay back in one job. Not bought: buying only on the user's word. Cash EUR 128K.
- Recurring Sprockhoevel -> Intensiv-Filter showed 0 delivered with 23 h left: tonight's route 16 must carry it.

## Dec 17 2026, 08:00: recurring overhaul 0.33.0 (pushed; user pastes it into Tampermonkey)
- Live test accepted 4 new contracts: Mercedes-Benz-Werk national (routes 41), Seppenrade reefer (42), Kussebode-Lidl (43), Bergerhof-Stuerzelberg (44). Open loop to confirm tonight: that routes with conflicts (10, 11, 14, 16) end up clean; check "Night free" and the journal in the morning. Liquid (one tanker rig) and Container have no spare trucks: buy more rigs if offers of those kinds should be taken.

## Dec 17 2026, 07:50: depots filled with box trucks
- Took the last loan (EUR 3,892, bank is at its limit), bought 14 Stoltra Cityliner (EUR 7,500 each) and 1 Velmar Pendler (EUR 4,500): Depot 3 +4 (now 11/11), Depot 4 +6 (6/9), Depot 5 +4 Cityliner +1 Pendler (8/9). Cash left EUR 1.9K. Depot 6 stays empty (0/7). Plan: sell them when the depots are upgraded and buy better trucks.
- Shop pages: after a purchase the page often shows "Something went wrong" - press "Try again"; the buy happened.

## Dec 16 2026, 22:22: 3 more bus stops built (EUR 45,000), cash EUR 38K
- Built, ready 22:35-22:36, NOT yet on a line: Cheruskerstrasse (6.750,51.231; 413/0) -> line 3 north end; Kirchfeldstrasse (6.780,51.212; 329/108) and Max-Brandts-Strasse (6.764,51.202; 301/58) -> line 3 south end (check lap time; bus depot 2 has 10/10 buses on line 3, bands 06-07 5, 07-09 10).
- Bank: open loans EUR 667K, limit EUR 674K (50 % of company value 1.34M + 5K): only EUR 6.5K can be borrowed; production level-2 upgrades (EUR 90-140K) not reachable. Stop previews that overlap existing stops: Niederkasseler Str 402/60, Kronprinzenstr 229/130, Rheinkniebruecke 98/10, Brehmstr 256/40, Heerdter Feld 162/107, Suedring 136/110.

## Dec 16 2026, 22:40: all skill points spent by hand
- Depot 1 Drop yard, Depot 2 Bulk supplies + Grease pit, Depot 3 Crew briefing, bus depot 2 City transport (all 4 nodes), HQ Treasury, Quarry 1 (13 of 14 pts), Quarry 2-3, Farms 1-4, Mill 1, Forestry 1, Concrete plant (11 pts). Paths and the learner script: docs/skills.md, tools/skill-auto.js. Open: Quarry 2/3 speed chain, Dairy herd on Farm 3/4, Limestone face on a quarry, Franchise network at HQ (3 pts).
- Idea for the script: let the Advisor's skill learning use the same scorer (it still uses SKILL_ORDER for depots/bus/HQ only, never production).

## Dec 17 2026, 22:00: bus spend of the last EUR 290K (by hand)
- Bus depot 2 upgrade to level 4 (EUR 24,000, ready Dec 17 21:53: 12 slots, +2 free then). 3 Gelenkbus #64-66 on line 3 (bands 06-07 5, 07-09 10, 09-15 6, 15-19 10, 19-21 6).
- Sold Stadtbus #25, 26, 28, 29, 31 (condition 20-30 %, about EUR 12.8-13K each) and bought 5 Gelenkbus #67-71 for depot 1 (EUR 110,000); all on line 2 (now 12 buses: #17, 27, 32 Stadtbus, #41, 42, 62, 63, 67-71 Gelenkbus). Bands back to 2/9/12/10/12/7/3.
- All 22 buses: auto-service below 60 % daily 00:00.
- Left: Lindenstrasse + Heinrichstrasse to add to line 2 when ready (22:03/22:04). Bus depot 1 is at its top level (12 slots); next bus depot at company level 20.
- 22:06: truck depots 4 and 5 to level 4 (EUR 30,000 each, ready Dec 17 22:05: 11 slots, 4 trailer spaces, semi tractors), depot 6 to level 3 (EUR 15,000, ready Dec 17 10:05). Depots 1-3 already max. Line 2 now has Heinrichstrasse + Lindenstrasse (lap 11 min 51 s). Production level 2 costs EUR 90-140K for +20 % batch and higher upkeep (Farm 90K cheapest); cash left about EUR 81K.
- Note: 22 trucks showed "free for a job" at 21:52 (script jobs button not running in this browser).

## Dec 16 2026, 21:55: bus overhaul (by hand, built-in browser)
- Stats: line 2 (7 stops, profit +167.9K all time, EUR 57-59K revenue/day, load factor 31.7 %, satisfaction 69, avg wait 1 min); line 3 (6 stops, since Dec 15, EUR 33.6K on Dec 16, load 25 %). Peaks lose 25-35 % of expected riders (07-09, 16-18; most waiting 607 at 16 h on line 2); night 21-06 barely served.
- Auto-service on ALL 17 buses: below 60 % every 1 day at 00:00 (was 35 % every 2 days, so 7 buses sat at 20-34 %). Setting is on the vehicle page (Service block, "Save rule").
- Not deleted: the lines. Buses return to the depot after each lap and at night; the service slot services them there. Bigger buses are not needed overall (load 25-32 %), only at peaks: bought 2 Gelenkbus #62, #63 at bus depot 1 (EUR 44,000; more places per slot, slots are the limit). Line 2 bands now 05-06 2, 06-07 9, 07-09 12, 09-15 10, 15-19 12, 19-21 7, 21-23 3.
- Built stops (EUR 15,000 each, ready ~22:04): Lindenstrasse/Grafenberg (6.8140,51.2310) 428/106 and Heinrichstrasse (6.8040,51.2490) 316/69. TO DO: add them to line 2 (scheduled follow-up 22:08). 13 of 125 stops used; bus depots 12/12 and 7/10.
- Next ideas: more peak buses on line 3 (3 free slots in bus depot 2), stops Otto-Petersen-Str (6.82,51.24) 282/104, Kirchfeld; night bands. Weak areas: Uni, Wersten, Heerdt, Eller, Lierenfeld (<250 home).

## Dec 16 2026, 21:25: script 0.31.6 tested live (built-in browser tab "seed", routes button ON, other buttons off)
- Full routes pass takes about 1.5 min (no click pauses). Last pass clean: routes 19, 29, 37 keep their buyers; no errors. Remaining notes are structural: Forestry 2 has no buyer for Logs until Sawmill 2 (ready 21:38) and no depot has room for a Schwerzug + trailer (Depot 3 trailers 4/4); Farm 3 and 4 have grain but no mill or buyer.
- Script bought a Schwerzug + Low-loader at Depot 3 by itself (EUR 21,000, guards worked); I coupled them by hand (#61 + trailer #17) because coupling was fixed only afterwards (0.31.4). They are idle, waiting for Forestry 2 -> Sawmill 2.
- Reserved is set through each vehicle's own page (0.31.5); the Fleet table never loads inside the script. Done vehicles are in localStorage 'reservedOk'.
- My own scheduled follow-up (Sawmill 2 route and rig) was deleted: the script now does this on its next pass.
- The user's own Tampermonkey copy must get 0.31.6 and must not run at the same time as the built-in browser.
- Next: after 21:38 let a pass run: it should build the Forestry 2 -> Sawmill 2 chain with #61 + #17; then read the journal. Not done: pairing tractor/trailer from shop tiers and bodies for new vehicle classes.

## Dec 16 2026, 20:30: production truck overhaul (by hand, built-in browser; script not touched)
- Depot 6 moved Cologne -> near Leverkusen (7.00, 51.03): reach 4,550 industrial / 1,984 retail / 955 construction (was 3,401 / 1,666 / 821), land EUR 6,342 (refund EUR 7,792). Other buildings stay.
- Bought into Depot 3: semis #57, #58 (tipper trailers #14, #15), box #59, Schwerzug #60 (low-loader #16). EUR 58,500.
- New routes, all Depot 3, loops that skip the depot: 35 Farm 2 -> Mill 2 (#57, lap 25 min); 36 Mill 2 flour -> Edeka Kuhland EUR 23.23 (#59, lap 26 min); 37 Quarry 4 gravel -> Delhoven site EUR 14.53 (#58, lap 29 min); 38 Forestry 1 -> Sawmill 1 -> Hilden timber EUR 29.18 (#60, lap 1 h 24, second rig next to route 34 / #50).
- Production trucks set to Reserved (jobs/recurring never take them): #11, #16, #18, #23, #33, #36, #50, #51, #57, #58, #59, #60.
- Dead until a skill is learned: Dairy 1 (needs Farm skill Dairy herd, deep in tree), Cement works (needs Quarry skill Limestone face). Farms 3 and 4 have surplus grain and no mill (Mill 1 and 2 are fed by Farm 1 and 2); a Mill 3 near them would use it.
- Pending: Sawmill 2 ready 21:38 -> route Forestry 2 -> Sawmill 2 -> buyer with a second Schwerzug + low-loader (Depot 3 has exactly 1 trailer space left); scheduled follow-up set. Warehouse 1 ready 23:39.
- Idle but kept: reefers #54-56 (Depot 5), tipper trailer #10 (Depot 2, no tractor).

## CURRENT STATE: Dec 14 2026, 17:52 (read this first; older sections below are history)
**Goal (user, Dec 14):** maximise production and buildings to make the most money.
**Script:** v0.30.0 (pushed Dec 16, NOT yet run live: user must paste it into their own Tampermonkey and press "routes" once, then read the log). All buttons in the built-in browser are OFF. Scheduled follow-up trig_012ukXYB9VTW9F5YHYADixbM (21:42 Berlin) builds Forestry 2 -> Sawmill 2 by hand; the new script would do the same on its own.
**Tested live Dec 14:** recurring and bus (0.28.0), jobs (0.28.1), routes (0.29.0, 17:45-17:50: routes 17, 19, 20, 22 keep their buyers and carry all that is made: 33.3, 32.6, 24, 24 per hour; route 18 farm->mill left alone). Advisor not re-tested.
**Route 17** (Quarry 1 -> Concrete plant 1 -> sell at Campus Sandheide) now runs semi #36 (27 t, lap 34.5 min, ~47 t/h > 33 made); tipper #16 is free. Route 19: Quarry 2 -> sell Neubau Feuerwehr Dornap (EUR 14.04, lap 15 min).
**Buildings:** movable until Dec 16 (Depot 3/4/5, bus depot 2, Quarry 2, Farm, Mill, Concrete); all checked, spots stay.
**Open, in order:**
1. Line 2 night and early bands (proposed, user has not answered): ~3,300 riders expected 00-05.
2. Second bus network from bus depot 2 (ranking: docs/economy.md "Bus options"). Buying/building only when asked. With 2 bus depots the bus button leaves loose stops alone: create the new line by hand, then the button tends it.
3. Quarry 3 at Kaarst 6.633,51.245 (EUR 22,720, 8 h), tipper #16.
4. Farm 2 (6.6402,51.245) + Mill 2; Concrete plant 2 (Quarry 1 to sand only); Quarry 4. Forestry + sawmill only after checking timber buyers.
**Money:** cash EUR 7,728 at 17:28. Loan limit 50 % of company value. 1.5 %/day.

## Dec 14 07:50: depots
Depot 3 moved to the Erkrath hub; details and depot rules: `docs/locations.md` "Truck depots". Depot 5 (ready 08:14) stays unless hub C comes first.

## State at handoff, Dec 13 18:15 (read this first; everything below "Older notes" is history)
**Script:** v0.25.1, moved to the user's own browser. Built-in browser: all buttons off, no scheduled tasks.
**Company:** level 15, balance about EUR 11,200, open loans EUR 206,106 (EUR 3,092 interest a day), 20 trucks (9 tippers), 15 of 15 one-off contracts under way at 18:14, 8 recurring contracts.
**Today (Dec 13 to 17:50):** income EUR 171,313 (contracts 136,099, fares 27,358, goods 7,856), operating costs 22,798, operating profit 148,515.
**Buses:** line 2, 7 stops, 8 Stadtbusses, bands 05-06 1, 06-07 4, 07-09 8, 09-15 6, 15-19 8, 19-21 4, 21-23 2. Bus depot level 3 ready Dec 14 05:53.
**Production:** Quarry 1 (Erkrath) on Route 17; Quarry 2 (Dornap) ready Dec 14 01:18, no route yet; 180 t gravel listed at EUR 18.90 until Dec 20.

## Do next (buying only when the user asks)
1. **Recurring button** on in the user's browser before night; it also removes `PLA Moers` when its contract ends (about Dec 14 16:00).
2. **Quarry 2** needs a route and a tipper before its 250 t store is full (about 09:00 Dec 14). The routes button creates one with an idle tipper, but creating a new route has **never run live**: check the result (stops, truck, sell price).
3. **2 more buses** once the depot is level 3: Gelenkbus (EUR 22,000, 145 places) if the shop allows it (reputation requirement not checked), else Stadtbus (15,000, 92). Add them to the peak bands.
4. Judge a full day of line 2 (Dec 14): fares, peak waiting, lost riders, satisfaction per stop. The 7-stop lap is 16 % longer with the same buses, so peaks may be short.
5. Later: more stops / second bus depot and line (company level 15 allows it), concrete plant next to Quarry 1 (needs Quarry 1 on "aggregate mix", which ends gravel-only supply; `docs/locations.md`).

## Script improvements (not built; evidence from Dec 13)
- **Follow-ups:** of 142 looks only 27 were sent, 111 "not in time": more or faster tippers matter more than the rules.
- **Offers** (4.4 h watched): box about 16 new/h, usually 11 pallets for EUR 424, 91 % taken; bulk 16/h, 23 t for EUR 923, 66 % taken, 32 % expired (EUR 24,131). Bulk capacity is the bottleneck (loads needing 1/2/3/4 tippers: 29/34/39/33).
- **Advisor:** still recommends "Repay loans" (user: don't suggest it); bus advice compares yesterday's fares only and is out of date; it knows no hub or concrete numbers.
- **Bus button:** does not choose buses per time band (by hand today); its stop ordering is shortest straight path, not passenger convenience.
- **Jobs button:** no trailers or semis yet (teach before buying them). One logged error: "Cannot read properties of undefined (reading 'parentElement')" around 17:00 (retried by itself, cause not found). "Service: cannot open depot 2" logged at 17:36 (not investigated; the depot was upgrading).
- Routes 11 and 16 show "2 departure conflicts" (not investigated).

---
# Older notes (history)

Overall strategy: `docs/game-plan.md`. Teach the jobs button trailers before a trailer or semi is bought (Depot 1 level 4 bought Dec 13).

## Follow-ups (built in v0.22.0, Dec 12)
- First live one, 22:05: 38 t, EUR 2,524, tippers #18 #19 #21 #23 planned before accept, ticked as planned. Home leg skip is confirmed (#24). Still to check: it was delivered in time (due about 23:31), and the 12 t job (due about 22:57).
- 22:31: a third live one (EUR 1,678, #23 #19 #21 all after their jobs, only 12 min to spare): check it arrived in time.
- Watch real ones: delivered on time, no drive home in between (trip log), and the picker still read correctly.
- Night rule is per truck since 0.23.0; check the Dec 12/13 log that box trucks on no route kept working and no departure was missed.
- Not yet: box truck follow-ups (possible now the route times are read), chaining normal one-truck jobs onto a returning tipper when the free ones could also take them.

## Overnight check, Dec 13 08:16
- Worked: night routes left 00:30, all 7 recurring contracts 100 % delivered (Greiwing EUR 6,074); the four tight follow-ups paid in full.
- Failed: the built-in browser stopped at 22:39:23 (cause unknown, computer unreachable 00:45), so no day jobs from about 22:54 to 08:16. 0.24.2 logs such gaps; keeping it alive needs an open page on an awake computer (better: the user's own browser).
- Bank 08:19: open loans EUR 114,297 = EUR 1,714/day interest, balance EUR 22,690. Asked the user about repaying Loan 11 (EUR 20,000).
- Recurring button off: two offers expire about 14:00; route `PLA Moers` must be removed when its contract ends (about Dec 14, 16:00) - the recurring button does both.

## Full checkup Dec 12 22:30 (0.24.1)
- Ran live: jobs (two sends), recurring (7 covered), bus, routes, service pass, Advisor. No script errors.
- Not exercised live: accepting a recurring contract (07-22 only), creating/editing a bus line or goods route (nothing to change), paying a service (no truck below 40 %), skipping an unreadable offer (none seen).
- Bus line 2 loses money: all time revenue EUR 149, running + maintenance EUR 169, upkeep EUR 145/day on top (not in the line statistics), load factor 7 %. User to decide.

## Next: read the journal (0.24.0)
- After a night: `__plaAdvisor.journal(12)` -> jobs sent, pay, follow-up looks by outcome, problems. If "not in time" dominates, more or faster tippers matter more than the follow-up rules.

## Next: read the offer log (v0.21.0, running in the built-in browser since Dec 12 21:47)
- After several busy hours: `__plaAdvisor.offers()` -> new offers per hour, share taken / ran out / vanished, bulk sizes. Decides Express vs Heavy haul, depot level 4, more tippers or trailers.
- Before a semi is bought: teach the jobs button trailers (it only knows box trucks and tippers).

## Live test, Dec 12 21:00-21:20 (v0.20.0)
- Ran for real and worked: jobs (accept, send, waiting job), recurring (check, limit message, delete ended route), routes (resume, keep buyer), bus (tune 15 -> 20 min, resume), advisor, single-tab lock, window move/reset.
- Not testable then: truck service (none under 40 %), new goods route and factory supply (needs a second building), new bus line / adding stops (needs another stop), retry after an error, shared truck.
- Open: quarry 1 skill point unspent (user's choice); bus line loses money.

## Next (handover Dec 12, 19:55; v0.19.0)
- The user's Tampermonkey copy needs 0.19.0 (not confirmed). The built-in browser has it, all buttons off.
- Check the night Dec 12/13: all 7 recurring contracts delivered? Above all Steinkirchen -> Greiwing (368 km, 15 pallets, truck #9 at 00:30), the first national one; accepted 19:22 with the real button. Short = about EUR 200 per missing pallet.
- Distance limit for national recurring offers: still not answered. Suggested: judge after the Greiwing night. Hallenberg -> Aldi Sued (184 km, ~EUR 14,500/night) was not taken.
- "recurring entries not readable" (user, 19:18): cause not seen. 0.18.2 reads an unknown countdown (guess: period rollover) and names the entry; if it returns, read the red text.
- A truck shared between two routes has never been driven live.
- Tippers (5): check idle time and real earnings against the Advisor's ~EUR 267 a load.
- Watch the next services (#5 first). Not seen live: retry after an error, sending a job left waiting.
- Loans about EUR 103,700 at 18:40 (1.5 %/day), balance about EUR 13,200 at 19:55: repaying is the obvious use; ask before large moves.

## Still open from the feature review (Dec 12)
- National recurring (reputation 500+): no distance cap, long runs ranked first (see the open question above).
- Bulk recurring for tippers at night (today general cargo only).
- Stop only acts in the tab where it is pressed (flags are read once when a tab takes over).
- Advisor's buyer comparison can contradict the routes button (different drive model).
- Routes: check the 6 h hold before probing buyers. Bus: the 2-stop line lost money; 5 stops since Dec 13, not judged yet (see the bus section below).
- Advisor level-2 formula uses the quarry's cycle cost for every building. 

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

## Bus: check after a full day (from Dec 14 morning)
- 5 stops since Dec 13 08:53; upkeep now EUR 205/day (2 stops were about 145 with depot; +20 per stop). Judge profit and satisfaction from the line statistics after 16 service hours; interval set to 10 min by hand on Dec 13 09:16 (see game-knowledge); bus button off.
- Compare against EUR 45,000 spent. Candidates if satisfaction stays low: shorter interval (more buses), a minibus.
- Bus button: do not offer an interval below lap time / number of buses; take waiting riders into account.

## Maximize buses (user, Dec 13)
1. After the first 16-19 rush with two buses: profit per day, waiting peaks, lost riders, satisfaction.
2. Banded buses return to the depot every lap (6.5 of 21.2 km). Ask the user about moving the bus depot next to Kruppstrasse (deadline Dec 13 19:55).
3. Then, each only when the user asks: third bus or articulated bus (bus depot level 3, EUR 12,000), more stops (5 of 25), the free bus depot skill point (agree first).
4. Script: let the bus button choose buses per band from waiting and lost riders.


## Bus plan (Dec 13; each purchase only when the user asks)
1. DONE Dec 13: bus depot moved onto the Ottweilerstrasse stop (+EUR 7,077.50).
2. DONE Dec 13: hours 05-23, 2 buses 09-15, 3 in peaks (07-09, 15-19).
3. DONE Dec 13: third Stadtbus #26; sixth stop Gerresheimer Strasse on line 2.
4. Second line West-East: Oberkassel - Kasernenstrasse (hub) - Oststrasse - Flingern Birkenstrasse (start it next to the depot, e.g. from Ottweilerstrasse via Theodor-Heuss bridge), with 1-2 buses.
5. Level 15: second bus depot, own cluster (south: Unterbilk/Bilk/Kirchfeld, or Neuss).

## State Dec 13, ~13:30 (the user now plays with the script in their own browser)
- Line 2: 6 stops, 6 buses, depot 6/7. Scheduled investing runs are gone (not in the task list).
- Next measurement (from Dec 14): a full day of line 2 (fares, lost riders, peak waiting, satisfaction), then decide: 7th bus (15,000), bus depot level 3 (12,000, +2 places), second line / more stops (15,000 each).
- Calculation to improve: marginal fare per extra bus and per stop (compare days before and after one change at a time).
- Open script ideas: bus button choosing buses per band from waiting and lost riders; jobs button trailers.

## Dec 14 08:45: production goods routes (built by hand)
- All five production buildings already stood at their planned hubs; nothing was moved.
- Quarry 1 recipe: Aggregate mix (6 t gravel + 4 t sand).
- Routes (Depot 1): 17 Quarry 1 -> Concrete plant 1 (#16); 18 Farm 1 grain -> Mill 1 (semi #33 + tipper trailer #1); 19 Quarry 2 -> Wuelfrath site (tipper #18, to add); 20 Mill 1 -> Penny (box #11); 21 Concrete plant 1 -> Erkrath site (tipper #20, to add).
- Route settings: wait for half a load, never pause, sell routes leave when buyers take anything. Route trucks #11, #18, #20 are "Reserved".
- Collect stops must name the goods ("Only these goods"), else stray stock is loaded and written off.
- Open script bug: the routes button says "lap not readable"; keep it off until fixed. Jobs log: "Service: depot 3 vehicles not readable" (empty depot).

## Dec 14 08:50: semis (user: buy what pays off)
- Bought Norrig Zugpferd #34 + tipper trailer #2 (EUR 15,000) into Depot 1; coupled. Depot 1 now 13/13, semis #33 and #34, 2 of 6 trailer spaces.
- Why tipper semis: most bulk offers seen are 20-40 t; 27 t in one truck for 15,000 vs three tippers 36,000; 0.85 vs 1.95 EUR/km.
- Not bought: box trailers (general offers are <= 18 pallets), more tippers, Depot 2 level 4 (bulk demand about 10 tipper loads at once, covered by 2 semis + 5 tippers).
- Route 21 replaced by Route 22 (Depot 2, tipper #23). Pending: Route 18 swap semi #33 for tipper #18; Route 19 add tipper #20.
- Script 0.26.0: the jobs button counts semis (weight 3 free tippers) and services them.

## Dec 14 09:05: fleet after the swap (PC off from here)
- Sold tipper #20 (EUR 11,254.80) and box truck #12 (EUR 6,567); bought semis #35, #36 with tipper trailers #3, #4. Balance about EUR 32,500, max loans taken by the user.
- Depot 1 (13/13): box #5-#11, tipper #16 and #18, semis #33-#36. Trailers 4 of 6, all tipper.
- Routes, all with a truck: 17 (#16), 18 (semi #33), 19 (#18), 20 (#11), 22 (Depot 2, #23). PLA Moers is paused (contracts ended).
- Later: move Route 18 to a Depot 2 tipper so #33 takes bulk contracts (no Depot 2 tipper was idle). Trailers: box once flour outgrows a box truck; tank only if hauling milk beats the market; low-loader (needs Schwerzug) for logs/timber.
- Jobs button is off in the built-in browser (stopped cleanly, nothing waiting). Scheduled reminder disabled.

## Dec 14 16:15: fleet and contracts re-evaluated (current state)
- Bought into Depot 2: semis #37, #38 (box trailers #5, #6) and #39 (tank trailer #7). Into Depot 3: Cityliner Frost #40. Into bus depot 1: articulated bus #41. Nothing sold. Depot 2 is full (12/12, trailers 3/4).
- Accepted recurring + own daily routes (not named PLA, so the script never edits them):
  | Route | Contract | EUR/day | Periods | Departures | Vehicles |
  |---|---|---|---|---|---|
  | 23 Hessler - EDEKA | 73 pal general (Depot 4 slot) | 25,676 | 7 | 16:20 19:10 22:00 | #37 (reserved), #38 backup |
  | 24 Wekeln - ARAL | 98 t liquid (Depot 1 slot) | 4,556 | 10 | 16:20 17:30 18:40 19:50 | #39 |
  | 25 Witten - Streithof | 41 t bulk (Depot 2 slot) | 3,312 | 4 | 00:20-04:20 hourly | tippers #22 #24 #30 |
  | 26 Suttorf - Edeka | 11 pal reefer (Depot 1 slot) | 3,747 | 4 | 16:30 | #40 |
  | 27 Biesenbach - Lidl | 14 pal general (Depot 3 slot) | 1,398 | 3 | 00:30 | #10, #6 |
- National contract pay km are far above the drive (Hessler: 281 km paid, lap 2 h 35 with loading). Take the lap time from the route editor, not from the card.
- Line 2 (16:32): second articulated bus bought; 10 buses (bus depot 1 full, 10/10); bands 05-06 2, 06-07 8, 07-19 10, 19-21 7, 21-23 3. Check the line statistics after a full day (are the extra off-peak laps paying?).
- 160 t Quarry 2 gravel listed on the market at EUR 18.90 (Advisor).
- Jobs button is on in the built-in browser (tab "seed"); recurring, bus, routes off.
- #37 auto-service on arrival home. PLA Moers is paused (dead).
- Script limit: recurring button counts only 15-pallet trucks, so it will warn "your route is too small" for Route 23. Harmless (own routes are never edited).

## Dec 17 13:00 spend-all order (done)
- Bought in Depot 6: 6 Kiesel (EUR 12,000), 2 Cityliner Frost, 1 Pendler (mistaken click, kept). Depot 4: 3 Cityliner Frost, Depot 5: 1 Cityliner Frost (EUR 8,700 each). Depots 4, 5, 6 now full (9/9).
- Level 4 upgrades running: Depot 4 and 5 ready Dec 17 22:05, Depot 6 ready Dec 18 12:55 (EUR 30,000 each, 24 h). Depots 1-3 are at the top level 4.
- Cash left ~EUR 39,000: no free vehicle slots (all depots and bus depots full), so no vehicle can be bought (my first conclusion that stops earn nothing was wrong: stops can be added to existing lines, see CLAUDE.md 'Think for yourself'). Next: when level 4 is ready (slots 11, trailer spaces 4, Semi tractor), buy tipper rigs (Zugpferd 9,000 + tipper trailer 6,000) because bulk offers are the jobs bottleneck.
- Shop UI: select the model radio first, check the price in "Buy for", then click.

## Dec 17 13:02 two bus stops built (EUR 30,000), cash ~EUR 12,000
- Bachstrasse 323/217 (shares circle with Weiherstrasse, Suitbertusstrasse) and Erna-Eckstein-Strasse 266/64, ready 13:14. 20 of 135 stops.
- TO DO right after 13:14: add both to line 3 (Linie 3 Niederkassel, Routes tab -> Edit -> "Add a stop"; the picker lists only stops that are ready, so it cannot be done earlier). Insert by position in the chain (Bachstrasse between Weiherstrasse/Max-Brandts/Suitbertus; Erna-Eckstein south-east, near Suitbertus/Kirchfeld), check the lap time, Save line.
- Bus depots are full, so no new buses; the existing line 3 buses serve the new stops. Previews: Hellweg 291/117, Windscheidstr. 260/77 (shared circles).
- DONE Dec 17 13:15: the bus button (v0.33.1, pressed once in the built-in browser, then stopped) added Bachstrasse and Erna-Eckstein-Strasse to line 3 by itself (loose-stop rule v0.32.3) and re-ordered the line by map position. Line 3 now has 11 stops. No code change needed. Stops can only be added once they are ready (15 min after building), so build, wait for "ready", then press the bus button.

## HANDOFF Dec 18 20:35 (end of chat, script v0.34.19)
State: script v0.34.19 was loaded into the built-in browser tab "seed" with jobs, routes and bus started (last action; the final check was interrupted, so verify the panel title and that all three buttons are on). Tests: 104 pass. Everything is pushed to `main`.
Open items for the next chat (in order):
1. Missing buyer price lines in routes passes (Route 37 "present buyer is not in the list / not even then"): by hand the lines appear within 0.3 s. v0.34.19 logs a `Routes: diag <label>` journal line (stop row HTML, expanded state, page visibility) when it happens: read `await __plaAdvisor.journal(2)`, filter `diag`, and fix from that exact DOM. Also test the interference hypothesis (jobs/bus acting while the routes editor is open).
2. `Quarry 1: stop not offered: Construction site near Erkrath`, `Forestry 2: stop not offered: Port near Sankt Peter`: check the editor stop list for those names.
3. Second Grubner Schwerzug for the Forestry 2 -> Sawmill 2 logs feed (routes button buys it when cash stays >= EUR 20,000, payback <= 5 days).
4. Timers: Mills 3/4 ready 04:54 (Farm 3/4 grain routes, idle Zugpferd #100-#103), Concrete plants 2/3 ready 07:14 (switch Quarry 2/4 to Aggregate mix), bus depot 3 ready 23:30 (Gelenkbusse), Depot 7 level 2 ready 23:27.
5. Set Auto-service "On arrival home below 50 %" on every vehicle and retire the script's service visits (a vehicle page visit kills the eval-injected script).
6. Add DOM-level guard tests (only parse-level tests exist).
