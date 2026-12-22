# Growth-first investment policy (v0.57.0, user Dec 22 2026)

Productive investment and development come before voluntary repayment. Construction time is the scarce thing: level 2 takes 36 h, level 3 72 h, and the building keeps producing meanwhile.

## Order in one investment pass (capitalPlan)
1. Building upgrades that are ready, best return per euro first, all of them (upgradeQueue).
2. One depot level, if what it would park is wanted (trucks busy, or passengers waiting).
3. Vehicles for free slots, under the same demand test.
4. Repayment of what is left (repayPlan); money for ready investments that could not start is kept.

## When an upgrade is ready (upgradeLook)
- not stalled, a working route carries its output, the price of the sold good is known;
- at least half (GROWTH.usable, a judgement, change it there) of the added output has inputs, transport and a taker;
- the added value covers the added upkeep. Loan interest and payback days do not reject it.
Other states, said in the journal: complement (trucks or a taker first), blocked (inputs, room, running test, last upgrade added nothing), unknown (no price). A producer and its factory that only work together are one item, both or neither.

## Borrowing
Only the shortfall of a ready item; only while yesterday's operating profit exceeds a day's interest on everything then owed; never to the limit for its own sake. CAPITAL.perDay (at least one day's profit a day) and the EUR 20,000 floor stay.

## Not proven, to measure
- Buyer demand is assumed for a selling route. Unknown lap time counts as enough transport.
- The 20 % batch and the upkeep of EUR 70 are assumed for every type; the factor 0.85 covers costs.
- judgeActions scales later gains by what earlier upgrades really delivered; none has been measured yet.
- Rates of a building under construction are counted at +20 % so demand is not used twice.

## Not automated (proposals only)
- New production buildings: cheap (EUR 17,500-27,500 plus land, 8-12 h) against measured chain results of roughly EUR 2,000-19,000 a day per chain; needs the build limit per level, a site, inputs, rigs and a buyer. The best next category to assess.
- New depots: limited by company level; value depends on unused job or route demand, not yet measured.
- Bus stops: EUR 15,000, no measured gain per stop; insufficient evidence.
