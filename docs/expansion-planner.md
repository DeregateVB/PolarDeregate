# Expansion planner (report only, Dec 22 2026)

Finds new productive capacity and ranks it together with everything the capital planner already knows. **It cannot act.** Not part of the userscript, not deployed.

```
node tools/expansion-report.js <capture.json> [history.json] [trees.json ...] [--json]
```
Files: `tools/expansion-planner.js` (pure logic), `tools/expansion-report.js` (reads saved files, prints), `tools/expansion-facts.json` (prices and times the game's lists do not carry, each with its source), `test/expansion.test.js` (19 tests).

## Why it cannot act
- It is a Node module and throws when a page (`document`, `window`) exists. The userscript never mentions it.
- It imports pure functions only: nothing that clicks, sends, stores or writes an operation record.
- It works on a frozen copy and returns frozen rows. There is no action list to hand to an executor.
- Tests check each of these points. The userscript is unchanged, so `forbidden()` and `allowedBuy()` are too.

## The idea
`upgradeLook` compares a building with "the same building afterwards". A new building is the same question: before = a millionth of its size, after = level 1. No second evaluator is needed.

| Step | Reused from the script | New |
|---|---|---|
| Read the game's answers | `PARSE.world`, `PARSE.skillTree` | upkeep, cycle cost and recipe lock per type |
| What is allowed | limits in the building and depot lists | `unlocks` |
| Inputs | rates with works under way, `routeFlows` | - (`PLAN.materials` since v0.58.2) |
| Trucks | `RIGS`, `canHaul`, `sizeOf` | `truckPool`: spare truck time, a truck's own earnings, new trucks and their slot |
| Lap times | real laps | `lapModel`, fitted to simple loop routes |
| Output, buyer, gain | `upgradeLook`, `chainOf` | - |
| Order of steps | `upgradeQueue` | each step is assumed done before the next is judged, old and new together |
| Money | `capitalPlan` (free slots, depot levels, loan rule) | new projects enter the same queue |
| Repayment | `repayPlan`, `repayEvidence` | - |

No building type is named in the planner.

## Rules
- **States:** ready / unresolved (something is unknown) / rejected (known to be no good). Unresolved never enters the ranking and holds repayment back.
- The figures of an unresolved project assume that all unknowns turn out well: an upper limit. If even that loses money, it is rejected.
- **Net a day** = evaluator's gain (15 % of sales kept back for costs, minus cycle cost and upkeep) - driving - what its trucks earn today - raw goods no longer sold.
- **Stock is not supply.** Only what is made and not used counts.
- **Idle factories first:** no new factory while one of ours stands for want of the same good.
- **Time:** gain / cost, discounted by the loan rate for each day until it runs. No payback limit. The order hardly depends on it, except for slow works.
- **Depots:** judged with the vehicles and levels they need; refused while trucks stand idle, slots are empty or no level parks a useful vehicle.

## Found on the way, fixed in v0.58.2
`upgradeLook` promised a supplier's rest to factories on separate routes. The script now has one ledger (`PLAN.materials`, docs/building-model.md) and this planner uses it too.

## Limits
- Lap times have a mean error of 15 % (16 routes).
- A truck can be on one route only. "Spare time" therefore needs a combined route; that such a route reaches the calculated tonnage is not proven.
- The buyer's distance is measured from an existing building of the same type.
- Effects of own sales on the price, HQ skills on a new building and the 2 % alliance share are not separate items.
- Existing upgrades carry no extra driving cost (they use trucks that already run), so they look slightly better than new buildings.
- Bus stops, warehouses and other regions are listed as not judged: no gain was ever measured.
- Company-level dates are not forecast; only the next level is named.

## Buyer readings
`buyerReadings` (sites on our routes) and `siteReadings` (other sites) in tools/expansion-facts.json hold what a buyer takes an hour. A site that was read is chosen before one that was not. For whole configurations (recipes, routes and trucks together) use tools/company-report.js, see docs/company-model.md.
