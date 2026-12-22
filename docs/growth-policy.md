# Growth-first investment policy (v0.57.1, user Dec 22 2026)

Productive investment and development come before voluntary repayment. Construction time is the scarce thing: level 2 takes 36 h, level 3 72 h, and the building keeps producing meanwhile.

## Order in one investment pass (capitalPlan)
Every candidate competes by return per euro (a day's gain / cost), whatever its kind: building upgrades (upgradeQueue), vehicles for free slots, one depot level.
- One that is payable within an hour of profit is waited for; one that is hours away is not.
- Trucks: only if at most 2 stand idle, and at most (3 - idle) a pass, then the idle trucks are counted again. A depot level only when no slot stays empty.
- Repayment gets what is left (repayPlan); the cost of ready investments that could not start is kept.

## When an upgrade is ready (upgradeLook)
| Question | Source | Unknown? |
|---|---|---|
| Added output, added upkeep | nextLevel.batchBp, upkeepCentsPerDay; yield and savings from cycleTerms | not bought |
| Every input spare | rates of all makers and takers, works under way included | not bought |
| Trucks in and out | lap time of the game x load of the suitable trucks, minus all that rides along | not bought |
| Buyer | "+30 pallets an hour" at the sell stop, minus everybody who sells there; valid 3 days | not bought, read at most 2 a pass |
| Value | price of the good x 0.85 for costs (probable) | not bought without a price |
At least half (GROWTH.usable, a judgement) of the added output must be usable, and only the usable part is counted as gain. Free speed skill points come first (Mill 3, Dec 22: 8 free points = up to +39 % for nothing, the level = +20 % for EUR 110,000).
Evidence is logged per item: confirmed (read or seen in the stock) or probable (calculated).

## Borrowing
Only the shortfall of a ready item; only while yesterday's operating profit exceeds a day's interest on everything then owed; never to the limit for its own sake. CAPITAL.perDay (at least one day's profit a day) and the EUR 20,000 floor stay.

## Not proven, to measure
- 0.85 for production cost and raw material: Mill 3 works out at 0.87; transport cost of extra laps is not in it.
- What a depot slot earns (EUR 2,500 a day truck, 3,400 bus) is an estimate; the demand test is idle trucks / waiting passengers.
- judgeActions scales later gains by what earlier upgrades really delivered; none has been measured yet.
- For a quarry with two products only the first one's value counts (too low rather than too high).
- The EUR 20,000 floor is the user's operating buffer, not a calculated need: a loan can be up to that much higher (EUR 300 a day).

## Not automated (proposals only)
- New production buildings: cheap (EUR 17,500-27,500 plus land, 8-12 h) against measured chain results of roughly EUR 2,000-19,000 a day per chain; needs the build limit per level, a site, inputs, rigs and a buyer. The best next category to assess.
- New depots: limited by company level; value depends on unused job or route demand, not yet measured.
- Bus stops: EUR 15,000, no measured gain per stop; insufficient evidence.
