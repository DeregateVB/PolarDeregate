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

## The one forecast, fixed Dec 22 17:35, before any result (C)
**+EUR 15,700 a day**, measured from 21:02 on (plant 3 at level 2, the other works still running). Every earlier figure (+16,460, +13,300, +14,300) is withdrawn.

| Goods sold by Routes 60, 61, 67, 68, a day | Without the package | With it |
|---|---|---|
| Concrete | 30.4 t/h x 30.18 | 28.6 x 30.31 + 34.3 x 30.18 |
| Sand | 33.4 t/h x 9.77 | 3.3 x 9.77 |
| Gravel | 0 | 5.0 x 11.35 |
| **Sum** | **29,850** | **47,750** |
| Extra production cost less saved driving | - | 2,200 |

"Without" is a calculation too: the state right before the change (plant 2 standing) held for a day. Model error on laps is about 15 %.

## Keep / roll back rule, fixed at the same time
**Measure:** the game's statistics, "All time", sales of Quarry 2, Quarry 4, Concrete plants 2 and 3 together, read at 21:26 on Dec 22 and at 17:23 on Dec 23. The difference scaled to 24 hours = S. **Gain G = S - 29,850 - 2,200.** Plus the minute samples: share of samples in which each plant runs.

| When | Condition | Verdict |
|---|---|---|
| Dec 22, 21:26 | plant 2 has made less than 20 t of concrete since 17:12 (planned about 120 t), or plant 3 stood without inputs for more than 1 hour | ROLL BACK: the mix does not arrive |
| Dec 23, 17:23 | G >= 7,850 (half the forecast), plant 2 runs in >= 70 % of the samples and plant 3 in >= 85 % | KEEP |
| | G < 0 | ROLL BACK |
| | anything between | one more day, unchanged; then KEEP if G over the whole time is >= 3,000 (less cannot be told from error), else ROLL BACK |
| any time | another production route or factory loses input because of Quarries 2 or 4 | ROLL BACK |

The window does not count if a switch other than Jobs was on, a recipe, route or level of the four buildings changed by hand, or the game was not readable at one of the two times. The game keeps producing and driving with the page closed; then only the samples are missing.
The rule gives the verdict. The restore steps above are carried out only when the user or the lead says so.

**Known risk, seen 17:27 (M):** Quarry 4 stood "output full: gravel" at 337 of 338; #36 then took 27 t of gravel (310 left). A quarry on the mix stops when one of its stores is full, so Quarry 4 may deliver little sand for many laps. The forecast assumes it runs all the time.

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
`docs/trials/data/concrete-baseline.json` (17:09, complete) and `docs/trials/data/concrete-samples.json` (each minute; saved again at every check). Both come from page storage (`trial6768.*`), taken out with `tools/receive.js`. Sampling is passive and stops when the page is reloaded.

## Checks
| When | State |
|---|---|
| Dec 22 18:27 (read 18:30, 65 samples since 17:12) | **Goes on, nothing to roll back.** Plant 2 stood without sand until 18:17, runs since then (16 % of the time so far, 0 t sold yet); plant 3 ran 100 %. Quarry 2 ran 100 %, Quarry 4 91 % (gravel full 17:21-17:28, now 331 of 338). The first laps put the sand into plant 3 first, whose store was nearly full, so plant 2 got its first 12 t only after an hour. Sold concrete is judged from 21:26 on. The engine leaves the plants, quarries and routes of the trial alone until Dec 23 17:30 |
| Dec 22 21:26 | planned |
| Dec 23 17:23 | planned |

## Check of Dec 22, 21:25: PASSED, the trial goes on (M)
| Rule | Measured |
|---|---|
| Plant 2 made at least 20 t since 17:12 | sales rose by EUR 909 = about 30 t by 19:53 (ledger). It stood without sand until about 18:05 (53 of 157 minute samples) and ran in all 104 samples after that, up to 20:16; at 21:24 it runs with 200 gravel and 88 sand |
| Plant 3 never without inputs for more than 1 hour | ran in 157 of 157 samples; level 2 since 21:02; at 21:24 207 gravel, 195 sand |
| The known risk at Quarry 4 | "output full: gravel" in 5 of 157 samples; gravel 326 -> 302, sand 0 -> 43 |

The minute samples end at 20:16 (the browser tab lost its page). The verdict on Dec 23 rests on the game's statistics. Other switches than Jobs were on; the engine holds Quarries 2 and 4, Plants 2 and 3, Routes 67 and 68 until Dec 23 17:30.
