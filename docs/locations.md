# Where to build (researched Dec 12 2026, nothing built)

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
- Quarry: rare. Patches seen: Muelheim (Quarry 1), large ones at Wuelfrath/Velbert, small ones W of Kaarst.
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
