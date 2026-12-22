# Lead briefing 2: the decision engine (Dec 22 2026, 21:55, v0.83.1)

Labels: LIVE = seen in the game's data, TESTED = automatic tests, CODE = written only, ASSUMED.

## What it does alone
- Builds, borrows the shortfall, upgrades, learns skills, changes trailers and routes (LIVE). Recipe changes, new depot trucks, moving buses to a new line, putting back a half-done package (LIVE since Dec 22 evening). Relocation, bus swap, taking back a losing change (TESTED, not seen live).
- Reads its own figures every 3 h and judges each step after 23 h on the all-time totals of its buildings and routes (TESTED; first results Dec 23 evening).

## How a truck's value is computed
Profit of its own kind without a route, weakest quarter, per day; times measured trucks / all trucks of the kind sharing the contracts; times (1 - share of time the kind stands idle). Unknown stays unknown, never 0.
- #160, #161, #166 were 0 because they were owned for under a day and the kind had no other figures.
- Tippers were 15,287 a day from two trucks; now 2,493. Cityliner 1,077, box semi 2,503, Kiesel 4,718, reefer Cityliner 4,788.

## One scale
EUR a day for the whole company: sales minus production, driving and upkeep, minus what the trucks used would earn on contracts, minus 1.5 % a day interest on the price. Build time discounts the value. Night contracts are compared with the truck's best other use, day and night together. Buses, bigger buses and stops are on this scale since v0.69; the engine moves buses and opens lines, stops are ranked only. Single day jobs take the trucks no route needs.

## Wood: 33,322, 42,000, 48,196
33,322 was calculated without the skill trees and took #111 off route 66. With the skills of Sawmill 2 and Forestry 1 and a free low-loader: 42,000 to 46,082. The 48,196 of the acceptance test counts #166 as earning nothing elsewhere, so it is the upper end. Route 149 runs since 19:30; nothing is measured yet.

## Acceptance test, state of 15:10 (Depot 8 upgrade taken out of the data, it had been started by hand at 15:06)
Wood rank 1, concrete ranks 2 and 3, Depot 8 found with +8,373 a day (rank 7). Data and script are kept outside the repo in history/acceptance.

## Mistake of the evening
Cement works 3, 4 and 5 (EUR 95,997) were built for one quarry: 49.5 t of limestone an hour, Cement works 1 and 2 need 58, all five 130. Works under construction counted as needing nothing. Fixed in v0.64.1. Way out: another quarry on limestone (cement pays about 31 a tonne of limestone, gravel 15), to be judged by the engine when they stand.

## Needs a person
Signing in, the switchover steps (docs/switchover.md), anything with coins.

## Mistakes found on the evening of Dec 22 (v0.77-v0.82)
| Seen | Cause | General fix |
|---|---|---|
| Two flour routes sent to a shop another own route fills | buyer picked by price only | the planned buyer by name, never one an own route fills |
| Route 63 "moved" from Penny to Penny, Route 64 planned to its own buyer | own buyers not recognised in the list | name and distance; nothing is saved when it is the same |
| The milk package was to be undone 3 minutes after it was finished | "collect" at a farm lists grain and milk; owned frost trucks had no load size | a route carries what its stops take; one table of load sizes |
| Route 64 with several buyers in half an hour | every small price difference was followed | 24 h rest, further changes from EUR 1,000 a day |
| Bus #158 sold, Gelenkbus not payable for 6 minutes | money was checked after the sale, with a remembered loan room | cash alone must pay before a sale; an owed purchase is never dropped |
| Route 149 "moved" to the same site three times | several sites have the same name, the nearest was taken | the one as far away as planned |
