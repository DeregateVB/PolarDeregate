# Trial: Concrete plants 2 and 3, gravel-sand mix (started Dec 22 2026)

Authorised by the user: recipes of Quarries 2 and 4, Routes 67 and 68. Nothing else. All times local. M measured, C calculated.

## State of the change
| Step | State |
|---|---|
| 1. Quarry 2: sand -> mix | DONE 17:11:28, confirmed by the game |
| 2. Quarry 4: gravel -> mix | DONE 17:11:28, confirmed by the game |
| 3. Route 67 | DONE 17:12:06, read back as planned |
| 4. Route 68 | DONE 17:12:15, read back as planned |

**If this list is not finished (all DONE or all UNDONE), the package is incomplete: look at the four items in the game, then restore as below. Route 67 must never run changed alone, plant 3 would lack gravel.**
Do not switch on Routes or the Director during the trial: they may rewrite Routes 67 and 68.

## How to restore (free; the running quarry cycle finishes first)
- **Quarry 2:** Buildings -> Quarry 2 -> "Make Sand instead". **Quarry 4:** "Make Gravel instead".
- **Route 67** (Goods Quarry 2, depot 1, #34 and #35, skips the depot between laps), stops before:
  1 Quarry 2 Collect only Sand; 2 Concrete plant 3 Supply all; 3 Quarry 2 Collect only Gravel; 4 Concrete plant 2 Supply only Gravel; 5 Concrete plant 3 Supply only Gravel; 6 Construction site near Wuppertal Sell all, drive on with the rest.
- **Route 68** (Goods Quarry 4, depot 1, #36), stops before:
  1 Quarry 4 Collect only Sand; 2 Concrete plant 2 Supply only Sand; 3 Quarry 4 Collect all; 4 Concrete plant 2 Supply all; 5 Concrete plant 3 Supply all; 6 Am Felder Hof 18-26, Nievenheim Sell all, drive on with the rest.

## The change
- Quarries 2 and 4 make the mix (6 gravel : 4 sand).
- Route 67: stops 1 and 3 collect Gravel + Sand; stops 4 and 5 supply Gravel + Sand. Stops 2 and 6 as before.
- Route 68: stops 1 and 2 removed. The rest as before.

## Preflight, 17:08 (M)
| Question | Answer |
|---|---|
| Works under way | Plant 3 to level 2, ready 21:02 today. Quarry 1 and Quarry 2 to level 3, ready Dec 24 21:47. **The report had counted them as finished** |
| Who else uses Quarry 2 or 4 | nobody: only Routes 67 and 68 load there |
| Enough material | both plants need 33.4 gravel + 22.3 sand an hour now, 36.6 + 24.4 after 21:02; the quarries make 47.7 + 31.8 (C), Route 68 carries 26.6 of Quarry 4's 36.7 |
| Trucks | #34, #35, #36: tractor with 27 t tipper, condition 61-74 % |
| Buyers | Wuppertal and Nievenheim take 40 gravel and 40 sand an hour each; Wülfrath (Route 60) and Flandersbach (61) 36 concrete each |
| Pending | one old record "unfinished route Farm 4"; touches neither route |

## Forecast on live levels (C)
| From | Gain a day |
|---|---|
| now | +14,300 |
| 21:02 (plant 3 level 2) | +15,700 |

The first report said +16,460 (all works finished, average prices). The gain would come from plant 2 (0 -> 28.6 t an hour) minus about 29 t raw sand an hour. Raw prices at Wuppertal today: gravel 11.35, sand 9.77.

## Baseline, 17:09 (M)
Cash EUR 433,160.59. Loans: last read EUR 2,108,499 (15:10).
| Building | Level, recipe | Cycle | Store |
|---|---|---|---|
| Quarry 2 | 2, sand | 14.64 sand / 984 s = 53.6 an hour | sand 282, gravel 0, limestone 7 of 900 |
| Quarry 4 | 1, gravel | 11 gravel / 864 s = 45.8 an hour | gravel 326 of 338 (nearly full) |
| Plant 2 | 1 | 6 gravel + 4 sand -> 10 / 1260 s | gravel 200, sand 1, concrete 0 of 200: **stands** |
| Plant 3 | 1 | 5.7 + 3.8 -> 10 / 1260 s | gravel 200, sand 196, concrete 10 of 200: runs |

Last 7 days (game statistics, read Dec 22 07:43):
| | Worked | Without input | Full | Sales | Costs |
|---|---|---|---|---|---|
| Plant 2 | 37.9 % | 45 h | 0 | 19,383 | 2,304 |
| Plant 3 | 81.8 % | 13.2 h | 0 | 43,009 | 4,786 |
| Quarry 2 | 91.2 % | - | 13.4 h | 58,537 | 7,565 |
| Quarry 4 | 80.1 % | - | 30.2 h | 50,797 | 7,707 |

| Route | Lap | Trucks | Sales | Costs | Profit | Fill |
|---|---|---|---|---|---|---|
| 60 | 1004 s | #18 | 18,764 | 1,040 | 17,724 | 53 % |
| 61 | 1356 s | #33 | 43,009 | 879 | 42,130 | 33 % |
| 67 | 4285 s | #34 #35 | 20,125 | 6,526 | 13,599 | 61 % |
| 68 | 5468 s | #36 | 15,743 | 8,961 | 6,782 | 40 % |

These seven days contain earlier recipes and stands, so they are background, not the comparison. **Compared is the state right before the change: plant 2 stands, plant 3 runs, Quarry 2 sells raw sand.**

## Open point found before the change
How a truck loads several goods at one stop is not known; the model loads in proportion to stock. Quarry 4 starts with 326 of 338 gravel: if gravel goes first, little sand leaves Quarry 4 until that is worked off, and a full gravel store stops the mix. Decided by the first load of #36.

## Comparison after the change (17:12:42)
All other routes, vehicles, recipes and levels equal to the baseline.

## Where the measurement is
Page storage of the game browser: `trial6768.baseline`, `trial6768.samples` (stocks each minute, passive, from data the page loads anyway), `trial6768.state`. The samples stop when the page is reloaded.
