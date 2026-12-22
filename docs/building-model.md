# Production buildings and skills: one model (v0.58.0)

No code knows a building type by name. Everything comes from what the game page itself loads.

## Data
| What | Source |
|---|---|
| type, level, next level (batch, upkeep, cost, minutes), recipe, stock, stall, move window | `/api/production-buildings`, `PARSE.world('buildings')` |
| real speed, units and cost a cycle | `cycleTerms` of the same answer (`terms`) |
| cargo of each good, land a type needs, how many are allowed | `types[]` of the same answer |
| skill tree | `/api/production-buildings/ID/skills`, loaded when the skill page opens, `PARSE.skillTree`, kept in `trees` |

Facts measured Dec 22: value = batched x (1 +- modifier / 10,000), exact for 30 of 30 buildings; the modifiers are the sum of the learned nodes minus drawbacks, exact for 9 of 9 trees. `upkeepCentsPerDay` is shown **before** skills. Caps: cycle time, yield, input saving, upkeep 30 %, running cost and handling 40 %, storage 50 %. Resetting costs EUR 3,000 a point.

## Evaluation
An investment is the same building afterwards: `upgraded(b)` or `withSkills(b, steps)`. `upgradeLook` judges both with one function: what leaves the building before and after, held back by its speed, each input, the trucks in and out, the next factory and the buyer; plus running cost and upkeep. `upgradeQueue` ranks everything and assumes each step done before judging the next, so nothing is given out twice. Skills cost no money, so they come first, by EUR a day per point.

## Skills
- `EFFECTS` is the only table: effect type -> which figure it changes. It is per **effect**, not per building.
- Not priced (known, no EUR value can be derived): handling time, storage, recipe unlocks. They are learned only on the way to something that earns.
- Put off and reported: unknown effect, missing limit, incomplete entry, unknown branch, requirement or lock. A tree that cannot be read at all blocks its skills, not the level upgrade.
- An open branch (High output / Lean) stays the user's choice; the report names its gain.

## When the game adds something
- New building type or tree: nothing to do. New cargo: not carried until `CARGO_RIG` names a rig. New effect type: reported; add one line to `EFFECTS` once its meaning is known.
