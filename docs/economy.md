# polarlogix economy - all numbers and calculations

Read in play on Dec 12 2026. Don't re-read these from the game unless they are marked "varies" and a decision depends on the exact value now.
Add new numbers here as soon as they are seen. "not read" = unknown; "inferred" = not verified.

## What varies (re-check before spending)
- **Land price**: depends on what stands in that square km (formula below).
- **Buyer price**: state, distance and the buyer's "demand today" (changes daily).
- **Market listings**: set by other players. Contract and project offers: change all the time.

## Land price (read at Ratingen centre)
`land = EUR 2,500 x (1 + 0.1 % x buildings + 0.5 % x shops/offices/businesses)` in that square km.
Ratingen: 2,243 buildings + 341 businesses -> x4.948 = EUR 12,370. Quarry 1 spot: EUR 3,740 (x1.50).
Quarry needs quarry land, farm needs farm land, forestry needs forest (outlined on the map). Building preview is free.

## Production buildings (level 1)
| Building | Price w/o land | Build time | Upkeep/day | Max owned |
|---|---|---|---|---|
| Quarry | 20,000 | 8 h | 80 | 3 |
| Farm | 17,500 | 8 h | 70 | 3 |
| Forestry | 20,000 | 8 h | 80 | 2 |
| Mill | 22,500 | 10 h | 110 | 3 |
| Sawmill | 25,000 | 10 h | 120 | 2 |
| Concrete plant | 25,000 | 12 h | 120 | 3 |
| Dairy | 27,500 | 12 h (inferred) | 130 | 3 |
| Cement works | 27,500 | 12 h | 140 | 3 |
| Warehouse | land only | 12 h | not read | 2 |
| Depot (level 1) | land only | 12 h | see Depots | 5 (company level) |

Quarry level 2: EUR 100,000, 36 h (refund 50,000): room 250 -> 600 t, batch +20 %, upkeep 80 -> 140. Poor value.
Loading/unloading at buildings: 5 min + 20 s per unit (skills/depot reduce). Quarry output room 250 t.
Land and building of a new one can be moved for 48 h-ish for the land price difference (Quarry 1: until Dec 14 00:49).

## Recipes (cycle cost in EUR)
| Building | Recipe | Time | Cost | Needs |
|---|---|---|---|---|
| Quarry | 10 t gravel | 20 min | 15 | - |
| Quarry | 10 t sand | 20 min | 12 | skill Sand screening |
| Quarry | aggregate mix (6 t gravel + 4 t sand) | 25 min | 14 | skill Mixed face |
| Quarry | 16 t gravel (deep face) | 30 min | 24 | skill Deep face |
| Quarry | 10 t limestone | 20 min | 14 | skill Limestone face |
| Concrete plant | 6 t gravel + 4 t sand -> 10 t concrete | 25 min | 30 | - |
| Concrete plant | 12 gravel + 8 sand -> 20 t | 41 min 40 s | 55 | skill Big mixer |
| Concrete plant | 8 gravel + 4 sand + 4 cement -> 20 t | 33 min 20 s | 45 | skill Cement binder |
| Cement works | 10 t limestone -> 8 t cement | 25 min | 26 | - |
| Forestry | 12 t logs | 15 min | 20 | - |
| Sawmill | 10 t logs -> 8 t timber | 10 min | 18 | - |
| Farm | 20 t grain | 30 min | 18 | - |
| Farm | 15 t milk | 25 min | 22 | skill Dairy herd |
| Mill | 10 t grain -> 8 pallets flour | 20 min | 16 | - |
| Dairy | 10 t milk -> 8 pallets dairy | 25 min | 22 | - |

## Goods: base price, NRW price (x1.05), cargo type
| Good | Base | NRW | Carried by |
|---|---|---|---|
| Gravel | 12.00 /t (allowed market 8.82-18.90) | 12.60 | bulk: tipper |
| Sand | 10.00 | 10.50 | bulk |
| Limestone | 8.00 (inferred from a 60 % share buyer) | 8.40 | bulk |
| Concrete | 25.00 | 26.25 | bulk |
| Grain | 9.00 (seen listed; inferred base) | 9.45 | bulk |
| Logs | 11.00 | 11.55 | heavy/oversize |
| Timber | 24.00 | 25.20 | heavy/oversize |
| Flour | 20.00 /pallet | 21.00 | general: box truck |
| Dairy products | 32.00 /pallet | 33.60 | refrigerated |
| Milk | 7.00 /t | 7.35 | liquid: tank trailer |
| Cement | not read | | bulk (inferred) |

Market: 5 % seller fee, listings 7 days, max 5 open, min 10 t, buyer fetches.

## Buyers
- `price = base x state (NRW 1.05) x distance factor x demand today`. Distance factor: 0.5 km 1.0021, 7.1 km 1.0285 (about +0.4 % per km). Demand seen 85-114 %.
- Each buyer takes up to 400 t per good, +40 t/h (some 800 t). One level-1 quarry makes 30 t/h, so one buyer covers ~1.3 quarries.
- At least 50 gravel buyers within 100 km of Quarry 1 (list shows 10 + 'Load more (40 left)', probably a display cap). Construction sites take gravel, sand, limestone (60 % share for limestone).
- Gravel Dec 12: Route 4 buyer 12.43 (0.5 km, 98.48 %); Muelheim site 3 km 14.32 (112 %); Kanalhafen 14.76 (7.1 km, 800 t).
- 16:50: about 50 buyers within 8 km of Quarry 1 (gravel 10.88-14.76, sand 9.29-12.40, limestone 4.45-5.97). Far ones (5-7 km, up to 14.62) lose: the lap passes 20 min and one tipper then carries less than the quarry makes.

## Profit per day, level 1 (ceiling: 24 h running, all sold at NRW price, before truck costs)
`per day = 24 x (units/h x price - cycle costs/h) - upkeep`
| Chain | Calculation per hour | Per day |
|---|---|---|
| Gravel quarry | 30 x 12.60 - 45 | 7,900 |
| Deep-face gravel | 32 x 12.60 - 48 | 8,400 |
| Sand quarry | 30 x 10.50 - 36 | 6,600 |
| Forestry, logs | 48 x 11.55 - 80 | 11,300 |
| Forestry -> Sawmill | 38.4 x 25.20 - 80 - 86 | 19,000 |
| Farm -> Mill | 24 x 21 - 48 - 27 (farm) | 10,100 |
| Farm (milk) -> Dairy | 19.2 x 33.60 - 53 - 35 (farm) | 13,100 |
| Concrete plant, extra over selling its inputs | 24 x 26.25 - (14.4 x 12.60 + 9.6 x 10.50) - 72 | 6,500 |
| One quarry (gravel/sand by hand) -> Concrete | 24 x 26.25 - 33 - 72 | 12,400 |

Real so far (Quarry 1, built Dec 11 16:49, ready ~00:49): 420 t made, 230 t sold EUR 3,369, costs 653 by Dec 12 ~15:40.
Payback guide: 2nd quarry (20,000 + ~3,700 land) + Kiesel 12,000 = ~36,000, about 5 days if it earns as above.

## Vehicles (price / capacity / EUR per km / upkeep per day / company level)
- Velmar Pendler van 4,500 / 5 pal / 0.30 / 15 / L1. Frost: 5,200 / 4 / 0.34 / 18 / L2.
- Stoltra Cityliner box 7,500 / 15 pal / 0.45 / 25 / L3 (85 km/h). Frost: 8,700 / 12 / 0.51 / 30.
- Stoltra Kiesel tipper 12,000 / 10 t / 0.65 / 40 / L4 (80 km/h).
- Semi tractors: Norrig Zugpferd 9,000 / trailers tier <=2 / 0.85 / 35 / L5. Grubner Schwerzug 12,000 / tier <=3 / 1.00 / 50 / L8.
- Trailers: box 33 pal 5,500 (L5); tank 25 t 7,000 (L6); container 2 TEU 6,000 (L6); tipper 27 t 6,000 (L6); low-loader 35 t 9,000 (L8, tier 3). Upkeep 20/25/20/22/30.
- Trailers need a level 4 depot (EUR 30,000, 24 h). Heavy/oversize probably needs the low-loader (inferred).
- Buses: Pendlerbus 8,000 / 0.35 / 20 / L10; Stadtbus 15,000 (92 places) / 0.60 / 35 / L10; Gelenkbus 22,000 / 0.80 / 50 / L13; Reisebus 26,000 / L15; Doppelstock 30,000 / L17.

## Bus
Fare ~EUR 0.15 per person-km. Stop EUR 15,000, upkeep 20/day, catchment 400 m, min 250 m apart, home value ~10 x hectares of homes.
Bus depot level 3: EUR 12,000, 12 h. Maintenance 0.14/km on top of running cost.

## Truck service (read Dec 12, box truck)
Price = restored points x EUR 12.50 for a box truck, **EUR 30.00 for a semi tractor** (#53, Dec 22: 60.59 points = 1,817.70), to 100 %. So the EUR 1,500 limit refuses every semi below 50 %. Time = 15 min + 30 s per point, -7 % (HQ Service network + Regional partners). From 38.8 %: EUR 765.50, 42 min. Wear 1.30 points per 100 km (about EUR 0.16/km on top of running cost and maintenance). Below 50 % "Service due", at or below 30 % may break down (above it never).

## Bulk offers (list read Dec 12 17:52, 10 open)
9-40 t, EUR 384-3,539; most need 3-4 tippers. Median about EUR 260 profit per tipper load, about 30 min. Tipper maintenance EUR 0.18/km.

## Money (Dec 12 18:03)
Balance EUR 9,091; loans about EUR 103,700 (Loan 20, EUR 11,400, taken 18:00 with tippers #20 and #21, EUR 12,000 each, bought by the user).

## Contracts, finance
- One-off general cargo pay = 100 + pallets x loaded km; express x1.4. Recurring: loaded km x EUR 1 x size factor per unit; shortfall 0.5 x unit pay.
- Truck running ~EUR 0.55/km (Cityliner incl. maintenance 0.12/km, with skills).
- Loans 1.5 % per day; limit 5,000 + 50 % of company value. 15:15 Dec 12: open loans 92,306 (~1,385/day).

## Company income (Dec 12, /play/pnl and /play/bank)
Operating profit per day: Dec 9 6,527, Dec 10 34,978, Dec 11 71,749, Dec 12 54,123 by ~16:30. Contract revenue Dec 11 80,151. Open loans 92,306, available 5,042, company value 184,696. Company level 13 (16:30).

## Projects
Deliver goods (own or bought) within 3 days of accepting, bonus 20-30 % on goods value, XP and reputation; can be shared with the alliance. Seen: 5,140 + 1,285 (155 t concrete, 85 t gravel); 9,269 + 2,317 (238 concrete, 127 sand, 67 timber).

## Quarry skill tree (1 point per 120 units made, max 40)
Seen effects: Crusher tuning -4 % cycle, Drill pattern -4 %, Jaw crusher -8 %, Round-the-clock blasting -12 %, Shift rota -5 %, Haul roads -4 %, Site fuel tank -5 %, Efficient loaders -8 %, Contract crews -15 %, Loading ramp -10 %, Stockyard/Spoil heap +5 %, Bunker bays +10 %, Mountain stockpile +20 %, Site office -6 %, Weighbridge -4 %, Heavy stockpile +15 %, Loader fleet/Second loader +5 %, Full-face mining +12 %, Controlled blasting -8 %, Lean site -5 %, Used equipment -5 %, Skeleton site -15 %, plus recipes. "High output" and "Lean operation" are pick-one branches. Sand screening: 1 point, needs a neighbouring skill first. Skills of other buildings: not read (visible once owned).

Where to build and how surroundings matter: `docs/locations.md`.

## Measured results (snapshot Dec 13 2026, ~13:30; improve as more days come in)
Company level 14 (64,500 / 97,310 XP), reputation 1,089, balance about EUR 4,100.

| P&L | Dec 9 | Dec 10 | Dec 11 | Dec 12 | Dec 13 (to 13:30) |
|---|---|---|---|---|---|
| Contract revenue | 7,465 | 38,887 | 80,151 | 137,643 | 73,048 |
| Goods sales | - | - | - | 6,947 | 5,542 |
| Fares | - | - | - | 166 | 7,130 |
| Operating costs | 938 | 3,909 | 8,402 | 18,966 | 12,462 |
| Operating profit | 6,527 | 34,978 | 71,749 | 126,252 | 73,258 |

**Bank** (`/play/bank`): credit limit = 5,000 + 50 % of company value = 5,000 + 0.5 x 328,868 = 169,434. Open loans 161,436 -> 1.5 % = **EUR 2,422 interest a day**; available 7,998. Company value counts paid-for assets (486,163) less loans, so buying raises the limit by about half the price.

**Depots, all time** (profit = revenue - running costs, without investments)
| Depot | Revenue | Costs | Profit | Profit/km | Loaded/empty km | Use | Invested |
|---|---|---|---|---|---|---|---|
| Depot 1 (L3) | 264,541 | 31,271 | 233,029 | 4.60 | 20,362 / 30,296 | 49.6 % | 149,351 |
| Depot 2 (L3) | 85,141 | 10,069 | 75,072 | 5.12 | 6,475 / 8,190 | 51 % | 120,000 |
| Bus depot 1 (L2) | 7,324 | 1,175 | 6,149 | 3.93 | - / 1,564 | 32.1 % | 103,923 |

**Per vehicle, all time** (bought on different days, so compare profit/km and use, not totals)
| Kind | Profit/km | Use | Example |
|---|---|---|---|
| Box truck (contracts) | 4.0-6.4 | 44-60 % | #5: profit 36,706, 5,822 km (40 % of them loaded) |
| Tipper on bulk contracts | 4.1-5.5 | 41-55 % | #18: profit 10,047, 1,981 km |
| Tipper on a goods route (#16, Route 4) | **10.8** | 99.9 % | revenue 12,489, profit 11,636 |
| Stadtbus on line 2 | 4.1-4.5 | - | #17: profit 3,599, 882 km |

So an own goods route with a buyer next door earns about twice as much per km as contracts.

**Bus line 2, measured** (almost all from Dec 13, 09:00-13:30)
- Profit 6,250 = fares 7,307 - running 838 - maintenance 206 - line upkeep 13. 18,144 boarded, 59,028 person-km of 125,633 (load 47 %), 1,515 km, satisfaction 58.
- Fare per boarding = 7,307 / 18,144 = **EUR 0.40**; per person-km = **EUR 0.124** (the older "0.15" was too high); trip 3.25 km; cost per bus km (838 + 206) / 1,515 = **EUR 0.69**.
- Boarded per hour with 3-6 buses: 09 h 788, 10 h 1,407, 11 h 2,669, 12 h 3,044, i.e. about EUR 1,200 an hour at midday (not yet a full day; no rush hour measured with 6 buses).
- Not known: the extra revenue of one more bus or stop. Measure before the next purchase: fares of a full day, lost riders and peak waiting per stop.

## Investment research, Dec 13 ~15:45 (one day of data)
- Route statistics `Demand per hour` -> "Boarded a day (mean)" averages over the days with buses (Dec 12 and 13): for Dec 13 daytime hours double it (sum matches 36,772 boarded).
- Line 2, Dec 13 actual boardings/h: 13h ~6,200, 14h ~6,900 (4 buses, demand 7,300), 15h ~7,300 by 15:42 (6 buses). So one Stadtbus carries about 1,700 an hour = about EUR 680 in fares; running cost about EUR 45 an hour.
- Expected demand: 07-09 13,300-14,400, 16-18 15,200-16,500, midday 6,000-7,300, ~139,000 a day. Six buses carry about 10,000 an hour, so the peaks are short (not yet measured).
- Fares Dec 13 by 15:42: EUR 14,634. Operating profit EUR 116,229.
- Bus depot 1 level 2: 8 slots, 6 used. Level 3: 10 slots, EUR 12,000, 12 h, upkeep 70 -> 110, allows articulated bus. 1 skill point free. Company level 15: second bus depot allowed (1 of 2), 6 of 25 stops.
- Ranking given to the user: S second bus network (~EUR 170,000, guess 20,000-30,000/day) and trucks for new depot slots; A buses 7+8 (~EUR 2,000-2,500/day each) and quarry 2 + tipper (~EUR 36,000, ~8,000/day); B bus depot level 3 + articulated, more stops on line 2, concrete; C farm/mill, forestry/sawmill, dairy; D warehouse.

## Spending, Dec 13 16:00-16:15 (user: "spend all my cash as efficiently as possible")
- Bought Stadtbus #31 and #32 (EUR 30,000). Bus depot 1 full (8/8). Line 2 bands now: 05-06 1, 06-07 4, 07-09 8, 09-15 5, 15-19 8, 19-21 4, 21-23 2.
- Next: Quarry 2 (8 h build), then a tipper in Depot 2's free slot for its route, then bus depot level 3 (+2 slots, articulated bus).
- Correction: company value = paid-for assets + balance - loans, so buying or borrowing does NOT raise the credit limit; only earnings do (EUR 1 earned = EUR 0.50 more limit).
- Fares Dec 13: 14,634 at 15:42 -> 16,724 at 16:11 (~EUR 4,300 an hour with 6, then 8 buses).

### Quarry 2 site (previewed, not built)
- A second quarry can't stand 0.3 km from Quarry 1 (its patch is taken).
- Quarry patches (area 1,000 m2, lon,lat): 6.951,51.232 (293, Erkrath side); 6.633,51.245 (355, Kaarst); 7.028,51.312 (1,596) and 7.04,51.241 (1,200, Wuppertal side).
- 6.951,51.232: land 2,835 + 20,000 = EUR 22,835; within 30 min 731 construction sites, 1,307 retailers (Quarry 1 area is much thinner). Pick this.

## Dec 13 17:50: buses chosen over a concrete plant
- Line 2, Dec 13 to ~17:50: revenue EUR 27,588, running + maintenance EUR 3,318, profit EUR 24,270 (68,651 boarded, EUR 0.40 each). Boarded matched expected demand in the 16 h hour once 8 buses ran.
- Concrete plant: about EUR 6,500/day over selling its inputs (ceiling), needs Quarry 1 on aggregate mix (ends the gravel-only supply) and tippers to sell. A bus stop pays far faster.
- Bought: stop Leopoldstrasse (6.7925,51.2265; home 355, destination 143; EUR 15,000, ready 18:07) and bus depot level 3 (EUR 12,000, ready Dec 14 05:53; 10 slots, articulated bus; depot keeps working meanwhile).
- Next: 2 more buses (slots from Dec 14 05:53), Gelenkbus or Stadtbus by peak waiting. Bus depot 1 already stands next to the first stop (Ottweilerstrasse): no depot legs to save by moving it.

## Dec 14 16:45: market re-checked (not worth it as a sales channel)
- Own gravel at the cap (EUR 18.90): 340 t listed, 20 t sold in ~23 h on the oldest lot. Only other NRW gravel offer: 100 t at 12.77.
- Buyers 3-4 km from Depot 1 today: gravel up to 14.69, sand up to ~12.3. Concrete ~31, flour ~24, grain ~7-8 (30-80 km).
- Listed units stay reserved and fill storage (Q1 180 of 300 t, Q2 160 of 250 t). Sell by truck instead; Route 17 has no sell stop, so Quarry 1's surplus gravel (~5.6 t/h) backs up.
- User said yes (16:41): listings withdrawn, Advisor no longer lists (v0.27.0), Route 17 got the sell stop.

## Dec 14 16:55: expansion research
**Limits now (level 16), owned/max:** Quarry 2/4, Farm 1/4, Mill 1/3, Concrete 1/3, Forestry 0/3, Sawmill 0/3, Dairy 0/3, Cement 0/3, Warehouse 0/3, Depot 5/6, Bus depot 2/2, Bus stops 7/65.
**Level 1 production:** Q1 aggregate mix 20 t gravel + 13.3 t sand/h; Q2 32.6 t gravel/h; Farm 40 t grain/h; Mill 30 t grain -> 24 pallets/h; Concrete 14.4 gravel + 9.6 sand -> 24 t/h; Forestry 48 t logs/h; Sawmill 10 t logs -> 8 t timber / 10 min.
**Recipes read in game:** Sawmill EUR 18, upkeep 120, timber heavy/oversize. Cement works 10 t limestone -> 8 t cement / 25 min EUR 26, upkeep 140, bulk. Dairy 10 t milk -> 8 pallets / 25 min EUR 22, upkeep 130, refrigerated; milk needs the farm skill Dairy herd.
**Buyer prices near Depot 1 (verified):** gravel to 14.69, sand to ~12.3, limestone ~5.5, concrete ~31, flour ~24, grain 7-8 (30-80 km). Each buyer takes 400 t per good, +40 t/h. Timber/logs buyers not verified.
**Rough extra per day / capital:** Quarry + tipper ~10,000 / 36,000. Farm+Mill pair ~12,000 / ~68,000 with trucks. Concrete plant 2 ~8,000 / 30,000 + trucks. Forestry+Sawmill ~19,000 (old prices) / ~100,000.
**Load/unload is 5 min + 20 s per unit:** a 27 t semi takes 14 min per stop, so include it in lap estimates.
**Market board:** NRW gravel competition 100 t at 12.77.

## Dec 14 17:20: Bus options (ranked)
**Live:** line 2 revenue Dec 13 EUR 37,857 (costs 5,130); Dec 14 by 17:11 EUR 42,402 (costs 6,536). 7 d: 210k boarded, lost 842 (0.4 %), load 44 %, satisfaction 62, fare EUR 0.38. Today's boardings are about equal to expected demand, so line 2 is NOT capacity-limited any more. (The "Boarded a day (mean)" column averages 3 days including a near-empty one; don't use it as capacity.) Night 00-05 has ~3,300 expected riders and no bus.
**Shop:** Pendlerbus 14+6, 8,000, 100 km/h | Stadtbus 32+60, 15,000, 80 | Gelenkbus 45+100, 22,000, 75 | Reisebus 50 seats, 26,000, 100 (rep 55 ok; needs depot level 4) | Doppelstock 80 seats, 30,000 (level 17, rep 65; now 62).
**Depots:** slots L1 5, L2 7, L3 10, L4 12. L2 6,000/6 h (solo), L3 ~12,000/12 h (articulated, presumed for depot 2), L4 24,000/24 h (coach). Each depot has its own skill tree (depot 2: 0/12, earns by passengers): City (quick doors -16 %, +10 stops) or Long distance (comfort +, coaches one level earlier). A line has exactly one depot. Stops 7/65.
**Ranking:** 1 night/early bands on line 2 (free, ~+1,000/day, satisfaction effect unknown). 2 second network from depot 2 on new stops (Niederkassel 452/122, Oberkassel 477/70, Graf-Adolf 209/338, Unterbilk 405/150, BilkS 334/158, Friedrichstadt 340/84, Carlstadt 153/162): about +30-40k/day at full build for ~250-300k; pilot 4 stops + L2 + 3 Stadtbus ~111k. 3 extend line 2 (Grafenberg 310/199, Duesseltal 420/60) + depot 1 L4: ~+5-8k/day per stop, first one ~83k. 4 Gelenkbus instead of Stadtbus at peaks (small gain now). 5 Doppelstock later. 6 coach intercity lines (unverified, likely weak). 7 minibus line now (only as a stopgap). 8 parallel line over line 2 stops (near zero).

## Payback, Dec 19 2026 19:55 (estimates, not measured per vehicle)
Basis: fares Dec 18 EUR 232,072 (31 buses now, 79 stops); contract + goods income Dec 18 EUR 449,247. Marginal vehicle taken as 50-100 % of a rough average. Freight depots 7/7 and bus depots 3/3: no new depot possible. Depot level 4 price and build time are from the older notes.
| Option | Net cost | EUR/day | Payback days | Earliest |
|---|---|---|---|---|
| Bus depot 3 level 3 (paid): 2 Stadtbus | 30,000 | 7,000-13,000 | 2-4 | Dec 20 05:31 |
| Depot 7 level 3 (paid): 2 Cityliner | 15,000 | 4,000-8,000 | 2-4 | Dec 19 21:35 |
| Bus depot 3 level 4 + 3 Stadtbus | 69,000 | 10,000-20,000 | 3.5-7 | about Dec 21 05:31 |
| Depot 7 level 4 + 3 Cityliner | 46,500 | 6,000-12,000 | 4-8 | about Dec 20 21:40 |
| One bus stop (20/day upkeep) | 15,000 | 0-2,900 | 5 at best | hours |
Stops rank last: bus slots are full and 1,435 people wait, so buses limit fares, not demand.
