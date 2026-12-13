# Where to build (hub plan, Dec 13 2026 ~17:40; all spots checked with the free build preview)

## Rules and caveats (verified unless marked)
- **Land type:** quarry -> quarry land, farm -> farm land, forestry -> forest (outlined on the map while building). Concrete plant, mill, dairy, sawmill, cement works: anywhere with a truck road.
- **Spacing between two of your buildings of the SAME kind** (quarry tested): refused at 2.21 km, accepted at 5.67 km. The exact limit is unknown (likely 5 km, not verified): keep same kinds **>= 6 km apart**. Error text does not name the minimum. So a hub holds ONE of each kind; second and third copies need their own hub. Different kinds: no limit seen (not tested closely).
- The server checks land type before spacing. Bus stops: >= 250 m. Depots and warehouses have their own spacing.
- **Max now (company level 15):** quarry 3, farm 3, mill 3, concrete 3, cement 3 (shown 0/3), dairy 3 per the game's type list (menu said 0/3), forestry 2, sawmill 2, warehouse 2. More at level 16 (quarry, farm, forestry, sawmill), 17 (concrete, mill), 18 (dairy, cement).
- **Moving a building:** instant, keeps stock and skills, you pay or get back the land price difference, only until 48 h after placing (not offered while under construction). Refused while a route stops there (`route_stop`; after deleting a route this lasts until its vehicle has finished the lap, up to ~20 min) and while goods are listed or bought on the market (`production_building_reserved`; withdraw listings first, relist after).
- Level-1 build: quarry 20,000 + land, 8 h; farm 17,500 + land, 8 h; forestry 20,000 + land, 8 h; concrete 25,000, 12 h; mill 22,500, 10 h; sawmill 25,000, 10 h; dairy 27,500, 12 h; cement works 27,500, 12 h.

## The hubs (lat/lon as lon,lat)
Order of counts = construction / retailers / industrial within 30 min truck drive.
| Hub | Why | Counts | Land factor |
|---|---|---|---|
| **A Erkrath** (main) | quarry, forest, farm within 0.7 km; 12 km from Depot 1 | 731 / 1307 / 2759 | x1.13 |
| **B Dornap** (Wuppertal west) | 2.4 km2 quarry land (limestone area), forest, farm; 7.3 km from A | 785 / 1424 / 3234 (at 7.036,51.239), 599 / 1132 / 2573 (at 7.041,51.243) | x1.0-1.03 |
| **C Kaarst** (third) | quarry + farm + forest; 10 km from Duesseldorf | 571 / 952 / 2321 | x1.09 |
| D Dormagen (spare) | most construction sites, only a tiny quarry patch (0.08 km2) | 972 / 1715 / 3560 | x1.04 |

| Hub | Quarry | Farm | Forestry |
|---|---|---|---|
| A Erkrath | 6.951,51.232 (**Quarry 1, moved here Dec 13 17:35**) | 6.956,51.2302 (EUR 20,335) | 6.9423,51.2289 (EUR 22,678) |
| B Dornap | 7.0525,51.2485 (**Quarry 2, built Dec 13, ready Dec 14 01:18**) | 7.0363,51.2543 (EUR 20,090) | 7.06,51.2458 (EUR 22,568) |
| C Kaarst | 6.633,51.245 | 6.6402,51.245 (EUR 20,008) | 6.6504,51.2513 (EUR 22,533) |
| D Dormagen | 6.79,51.101 (not previewed) | 6.7961,51.0972 (EUR 20,090) | - |

Spacing check between hubs: A-B 7.3 km, A-C 22 km, B-C 29 km, A-D 18 km: all fine.

## What goes where (maximise cash per km: plant next to its supplier, sell close)
- A: Quarry 1 (aggregate mix = exactly the concrete recipe) -> concrete plant next to it; farm -> mill; forestry -> sawmill; later dairy.
- B: Quarry 2 (gravel/sand; later limestone -> cement works -> cement binder for a concrete plant); farm 2; forestry 2.
- C: quarry 3, farm 3, mill 3.
- Plants: place on any road spot within ~200 m of the supplier's access point (preview first).
- Logs and timber are heavy cargo (low-loader, level 4 depot); milk needs a tank trailer; dairy products a reefer; flour goes by box truck.

## Rejected
- Muelheim (old Quarry 1 spot): patch holds one quarry, farm land 2.7 km, 538 construction sites, land x1.50.
- Wuelfrath (7.028,51.312): huge quarry land but only 131 construction sites within 30 min.
- Garzweiler pit (6.477,51.066): no road near the pit centre. Cologne ring: 76-672 construction sites.
- Moers (6.563,51.481) 566 / Rheinhausen (6.575,51.427) 631: fine, but farther from the depots.

## How this was measured
Game landuse layer (quarry/farmland/forest) swept over Cologne - Duisburg - Hagen; reach counts from the build preview. Farm and forestry skills/buyers are unknown until one is owned.

## Older background

### Dec 12 research

## What surroundings change - and what they don't
- **Land price** only: `2,500 x (1 + 0.001 x buildings + 0.005 x businesses)` in that square km (the game caps the factor; cap value not read).
- Buyer price = base x state x distance x demand today (x buyer share). **No land or density term** (the game's own price breakdown rows).
- Production speed, recipe cost, upkeep: no location effect seen.
- Buyers are real sites (OpenStreetMap). The build preview lists sites a truck reaches in 30/60 min from the access point.
- **Depots** bring contract offers from around them ("brings offers from around it"), so surroundings matter for depots (denser = more/closer offers: inferred).

## Measured spots (land EUR; construction sites within 30 / 60 min)
| Spot | Buildings/businesses | Land | Constr. 30 | Constr. 60 | Retailers 30 |
|---|---|---|---|---|---|
| Duesseldorf centre | 1,762 / 633 | 14,818 | 1,048 | 2,622 | 2,103 |
| Ratingen | 2,243 / 341 | 12,370 | 976 | 2,427 | 2,063 |
| Huenxe | 1,149 / 28 | 5,723 | 364 | 2,210 | 1,092 |
| Meerbusch | 142 / 7 | 2,943 | 757 | 2,274 | 1,344 |
| Meerbusch forest | 330 / 2 | 3,350 | 757 | 2,265 | 1,336 |
| Kaarst quarry land | 3 / 0 | 2,508 | 510 | 1,947 | 842 |
| Wuelfrath quarry land | 0 / 0 | 2,500 | 122 | 1,718 | 261 |
Brilon town centre land: 10,120. Wuelfrath town: 5,398. Farm spot SW of Kaarst: 2,818.
Conclusion: cheap land near the Rhine-Ruhr core still reaches hundreds of buyers. Road access matters more than land price (Wuelfrath quarry: few within 30 min). Expensive land buys little.
Forestry (Meerbusch): 76 quarries, 0 timber yards within 30 min, 8 within 60.

## Land-bound buildings (outlined on the map while building)
- Quarry: rare. Patches seen (Dec 12): Muelheim (Quarry 1), large ones at Wuelfrath/Velbert, small ones W of Kaarst.
- Farm and forest land: plentiful west of Duesseldorf.
- Plants (mill, concrete, sawmill, dairy, cement), warehouses, depots: anywhere with a truck road in a licensed state (NRW = home).

## Distance
- Price rises about 0.4 % per km (0.5 km x1.0021, 7.1 km x1.0285). "A longer way pays more", but for gravel that is ~EUR 0.50 per 10 t per km against ~EUR 1.50 of round-trip running cost, and longer laps. **Sell close; choose buyers by demand.**
- A tipper serving one level-1 quarry needs a lap <= 20 min.
- Chains: put the plant next to its supplier, buyers nearby.

## Depot distance
Loop routes can "skip the depot between laps": vehicles wait at stop 1 and go home only for service or edits. So a production building need not be near a depot. Depot distance matters for hand shipping, service trips and non-loop routes.

## Depots (from the ledger and depot panel)
- Level 1 = land only (first free; Depot 2 land EUR 15,000). Level 2: 7,500. Level 3: 15,000 (rigid trucks/tippers). Level 4: 30,000, 24 h (semis, 4 trailer spaces, slots 11 -> 13, offers 10 -> 13, upkeep 120 -> 180).
- Level 4 is needed for tank/tipper/low-loader trailers. A depot can be moved only briefly after building.
- Dec 12: Depot 1 has 1 free slot, Depot 2 has 5 free (9 slots). No new depot needed for more quarries.

## Which sites buy which good
Verified: construction sites take gravel, sand, limestone (ports too: Kanalhafen gravel). Others NOT verified (readable only once a building makes the good): flour/dairy likely retailers (project examples), logs maybe timber yards (scarce - check before building forestry).

## Open idea
Cluster quarries + concrete plant in one quarry patch (Kaarst: close to Duesseldorf, land ~2,500; check how many separate spots fit and buyer prices there). Quarry 1 can be moved until Dec 14 00:49 for the land price difference; stock moves with it.
