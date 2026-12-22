# Expansion candidates, state of Dec 22 2026, 15:10

From saved data; the game was not touched. Produced by `tools/expansion-report.js`. M measured, C calculated, E estimated, U unknown.
Idle trucks: 0 (M, 15:46-15:52). Cash EUR 316,938, loan room EUR 264,689, debt EUR 2,108,499 (M).

**Update 16:47: the seven buyers were read. Cement works 2 moved from unresolved to first; Mill 2 and Sawmill 2 are rejected because their buyers are full. New figures: docs/company-report-2026-12-22.md. The text below is the state before.**

## Ranking
**Nothing is proven enough to buy.** One candidate is unresolved, all others are rejected. This says "not proven", not "nothing is worth doing".

## Unresolved: Cement works 2
| Question | Answer |
|---|---|
| Is limestone the input? | Yes: 10 t limestone -> 8 t cement, 25 min, EUR 26 a cycle; not locked (M) |
| Limestone needed | 24 t an hour (C) |
| Spare at Quarry 3 | 23.7: it makes 55, Cement works 1 takes 31.3 once its level 2 is done (C). The 783 t in store are a one-off and not counted |
| Extra cement | 19 t an hour, 455 t a day (C) |
| Buyers | 50 sites with a price, EUR 29.17-39.06, middle 34.04 (M, 07:48) |
| What a buyer takes an hour | **U**. Other goods show 30-60 an hour (M). Under about 10 the project fails |
| Competition with Cement works 1 | It must sell to a different site: ours already gets about 21 t an hour. Effect on the price: U |
| Place | about 5.6 km from Quarry 3, because two of a kind must stand apart (E). Must be confirmed in the preview |
| Cost | EUR 27,500 (M) + land about EUR 2,800 (E); upkeep EUR 140 a day (M) |
| First earnings | about 13.5 h (E) |

**What it would earn a day, if a buyer takes all of it (E)**
| | Best price 39.06 | Middle price 34.04 |
|---|---|---|
| Sales | 17,774 | 15,490 |
| After 15 % for costs, cycle cost and upkeep | 13,486 | 11,545 |
| Net, sharing trucks #128 and #33 | **12,574** | **10,915** |
| Net, with trucks of its own | **3,159** | **1,714** |

By buyer (best price, shared trucks): 6 t an hour = rejected, 10 t = 6,136, 14 t = 9,012, 19 t or more = 12,574.

So the earlier EUR 8,000-14,600 is **not established**. Transport decides: trucks 128 and 33 have time to spare, but would each have to serve two buildings on one route. A tipper taken from contracts costs what it earns there, about EUR 5,000 a day (C, #24).

## Rejected new capacity
| Candidate | Reason |
|---|---|
| Concrete plant 5 | Concrete plants 2 and 4 already stand for want of sand |
| Dairies 3-5 | nobody makes milk; Dairies 1 and 2 stand for the same reason |
| Quarry, farm | 5 of 5; next at level 24 |
| Forestry, sawmill | 4 of 4; next at level 24 |
| Mill | 5 of 5; next at level 25 |
| Depot 9, Bus depot 4 | limit reached; next at level 25 |

## Existing investments, judged by the same run
| Candidate | Reason |
|---|---|
| Concrete plant 1, Mills 1, 3, 4 | the buyer takes no more |
| Mill 2 | its buyer's amount was not read |
| Mill 5, Farm 5, Quarry 4 | their trucks cannot carry more |
| Farms 1-4, Forestry 2, Quarries 3 and 5 | the factories they feed are full |
| Sawmill 2 | too few spare logs (44 % usable) |
| Concrete plants 2, 4, Dairies 1, 2 | they lack input |
| Trucks for Depot 8 | level 1 does not park box trucks; level 2 is due at 21:06 |

Free skills: Mills 3 and 4 about EUR 2,061 a day each for 4 points (C), Mill 5 594 for 2 points. All depend on the skill data saved on Dec 22.

## Capacity that already stands idle
The factories stand still now (M). The amounts count every upgrade under way as finished (C).

| Building | Lacks (C) | Where it could come from |
|---|---|---|
| Concrete plant 2 | 11.4 t sand an hour | Quarry 2 makes enough, its route does not bring it |
| Concrete plant 4 | 9.6 t sand an hour | no supplier on its route; Quarry 2 has up to 38 beyond the factories' needs, Quarry 1 10.8 |
| Sawmill 4 | logs | its supplier makes enough on paper, the route does not bring it |
| Dairies 1, 2 | 24 t milk an hour each | nobody makes milk |

## Missing information
1. What a cement buyer takes an hour (blocks Cement works 2).
2. The same for routes 60, 61, 63, 65, 66, 70 (blocks upgrades).
3. An accepted place for Cement works 2 (free preview).
4. Whether one route with two buildings really carries the calculated amount.
5. What one more truck earns: Depot 8 at level 2, from Dec 23 evening.
6. Gain per bus stop, per warehouse and in other regions: never measured.

## Recommendation for the next phase
1. Read the cement buyer and the six others once; run the report again.
2. Get sand to Concrete plants 2 and 4: capacity that is already paid for.
3. Script: use `balance` in `upgradeLook`, so that a supplier is not promised twice.
4. Feed the report from the live data in memory, still report only.
5. Only then: site preview and building, behind its own permission.
