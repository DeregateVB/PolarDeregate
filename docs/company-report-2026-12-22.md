# Whole-company comparison, Dec 22 2026

Proposals only; nothing was changed. Data of 15:10, buyers read at 16:47. Full output: docs/company-report-2026-12-22.txt. How it is calculated: docs/company-model.md. All gains are EUR a day after loan interest and after what the trucks earn today (C/E); none is measured.

## One plan, in this order
| # | Package | Cost | Gain a day | Rests on |
|---|---|---|---|---|
| 1 | **Wood:** timber from Sawmills 1 and 2 on two routes of their own (two Schwerzug rigs in the place of #148 and #38), Route 65 also brings logs to Sawmill 2 | 42,000 | **+32,820** | two new timber sites taking 58 and 34 t an hour (sites read take 60) |
| 2 | **Concrete plants 2 and 3:** Quarries 2 and 4 make the gravel-sand mix, Route 67 brings both goods to plants 2 and 3, Route 68 without its two dead stops | 0 | **+16,460** | the Route 67 buyer taking 9 t gravel an hour |
| 3 | **Cement works 2** beside Quarry 3 with one small tipper that brings limestone and sells the cement (in the place of #108) | 39,500 | **+7,302** | a site taking 16 t an hour (two sites read take 24); place and land price |
| 4 | Route 137 without its third stop | 0 | +814 | nothing |
| 5-7 | Mill 3 level 2, Mill 4 level 2, Quarry 5 deep face | 220,000 | +926 together | nothing, but far too little for the money |

Together +58,322 for EUR 301,500. Steps 1-4 bring 57,396 of it for EUR 81,500. The simpler form of step 1 (one timber route from Sawmill 1, one more rig on Route 65) brings +20,494 for the same EUR 42,000.

## The seven questions
1. **Other recipes?** Yes for Quarries 2 and 4 (the mix). Milk: at best +716 a day for EUR 169,700 (Farm 4 or 1, tank trailer, reefer, Dairy 1 level 2). Not worth it now.
2. **Are the routes optimal?** No. Routes 60, 62, 67, 68, 100 and 137 have stops where nothing changes hands. Route 62 has a box truck for refrigerated goods, so it could not carry dairy products even with milk. Routes 60 and 62 wait for their factories.
3. **Do upgrades need more trucks?** Forestry 1 and Sawmill 1 (level 2 under way) do: without another rig Forestry 1 runs at 37 % and Sawmill 1 at 38 %. Sawmill 4 (42 %) lacks logs.
4. **Skill unlocks?** None is better than what the free recipes give. Big mixer at plant 3 helps only while gravel is short.
5. **Concrete plants 2 and 4?** Plant 2 yes, plant 4 no. See below.
6. **Cement works 2?** Still attractive with its own truck: +8,103 alone, +7,302 after the wood package.
7. **Trucks better used elsewhere?** Yes: #148, #38 and #108 earn least on contracts and would give their slots to rigs. #130 (Route 69) is not needed there.

## Concrete plants 2 and 4
| | Plant 2 | Plant 4 |
|---|---|---|
| Recipe an hour (C) | 17.1 gravel + 11.4 sand -> 28.6 concrete, EUR 86 | 14.4 + 9.6 -> 24.0, EUR 72 |
| State (M) | stands, sand 1 of 200, gravel full | stands, no sand, gravel full, never produced |
| Sand left at Quarry 2 after plant 3 (C) | about 49 an hour with level 3 | after plant 2 about 38 |
| Cause | Route 67 passes it but unloads only gravel | no sand route and nobody fetches its concrete |
| Its buyer | Route 60, Wülfrath, 36 an hour at 30.31 (M) | none; Gevelsberg pays 22.96, near Wetter about 30 |

| Option | Cost | Gain a day | Loses |
|---|---|---|---|
| Route 67 alone brings sand | 0 | **-3,621** | plant 3 falls to 3 %: gravel is short |
| Route 68 alone without dead stops | 0 | +2,679 | 1.2 t sand an hour |
| Routes 67 and 68 load what is needed | 0 | +9,512 | 9.4 t concrete of plant 3 and 14.6 t sand an hour |
| **Mix at Quarries 2 and 4 + both routes** | 0 | **+16,460** | 27.3 t raw sand an hour |
| Plant 4: mix at Quarry 5 + a truck for its concrete | 12,000 | +1,196 | 31.4 t gravel sales an hour |
| Plant 4 on Route 100 alone | 0 | -8,723 | the small tippers cannot do both |

**Proposal:** the mix package, both routes and both quarries together, never Route 67 alone. All of it can be taken back at no cost. Leave plant 4 as it is. Risks: 15 % lap error; the 9 t gravel an hour at Wuppertal were not read; the mix must arrive in the right proportion.

The earlier hand estimate (+7,800 for Routes 67 and 68, +4,200 for plant 4) used a flat 15 % for costs and shorter laps. This table replaces it.

## Buyers read at 16:47 (M) and what they changed
Jobs were paused for 20 s. Nothing was saved. No refused request.
| Route | Good | An hour | Before -> after |
|---|---|---|---|
| 60, 61 | concrete | 36 | plants 2 and 3 can sell all they make (28.6 and 34.3) |
| 63 | flour | 30 | Mill 2 level 3: unread -> rejected, the buyer is full |
| 65, 66 | timber | 60 | Sawmill 2 level 3: too few logs -> rejected, the buyer is full |
| 70 | cement | 24 | Cement works 1 level 2 makes about 25: just full |
| second cement site near Velbert, 38.50, 5.1 km | cement | 24 | Cement works 2: unresolved -> **first in the expansion planner**, 12,467 a day |

The expansion planner's 12,467 assumes that trucks #128 and #33 have time to spare and serve two buildings each, which needs route changes. With a truck of its own the whole-company model gives 8,103. Use the lower figure.
Other existing upgrades (Concrete plant 1, Mills 1, 3, 4, 5, Farms, Quarries): unchanged, not worth it.
