# Skill trees (spent all points Dec 13 2026, ~10:45; plan in game-plan.md)

Never press "Reset tree" (depot EUR 250/point, HQ 500, quarry 3,000; 24 h cooldown). Re-read a tree before learning: nodes need a learned neighbour.
Read a tree fast: the SVG nodes are `g[role=button]` with `aria-label="<name>, learned|can be learned|locked"`; click one, then `Learn · N point(s)`.
Pages: `/play/depots/<id>/skills`, `/play/production/<id>/skills`, HQ: `/play/company` -> link "HQ SKILLS".

## State after Dec 13
| Building | Spent/max | Next point | Learned |
|---|---|---|---|
| Depot 1 | 21/40 | 434 contracts (416) | Crew briefing, Pallet jacks, Loading lanes, Night shift; Tidy yard, Eco driving, Fleet tuning, Tyre service; Dispatch desk, Long bay row, Diesel contract, Yard lease, Mega yard. Load -40 % (cap), km -27 %, upkeep +6 % |
| Depot 2 | 9/40 | 114 contracts (108) | Crew briefing, Pallet jacks, Loading lanes, Dispatch desk, Long bay row, Diesel contract. Load -35 %, km -11 % |
| Bus depot | 3/12 (1 point free at 12:08; "check now" learns it) | re-read | Depot routine, Quick doors (City), All-door boarding (learned by the script, Dec 13 11:02) |
| HQ | 13/24 | company level 15 | Standard procedures, Service network, Handling academy, Central control, Bulk buying, Fuel cards, Route planning, Regional partners, Expansion plan |
| Quarry 1 | 9/40 | 1,200 units (1,090) | Crusher tuning, Drill pattern, Jaw crusher, Round-the-clock blasting, Loading ramp, Sand screening. 10 t / 14 min 24 s, EUR 16.20 a cycle |

## Order for future points (as paths allow)
- **Depot 1** (19 left): Quick checks -> Kerb markings -> Trailer yard -> Drop yard (when more than 4 trailer spaces are needed), then Bulk supplies, Grease pit, Spare parts, Workshop crew, Coupling drill. Leave Skeleton crew (+8 % load) and Overhaul bay (+8 % km) unless that drawback no longer matters.
- **Depot 2**: Yard lease (1) -> Night shift (3) -> Mega yard (3, +1 slot; its +10 % load is then inside the cap) -> Tidy, Eco, Fleet tuning, Tyre -> trailer skills after level 4.
- **Bus depot** (all 12 fit): All-door boarding -> Fuel cards -> Lean overheads -> Workshop shifts -> Wide yard (when the depot is full) -> Dense network, Rush-hour timetable (near the 25-stop limit).
- **HQ**: Customer desk (2, +1 offer every depot) -> Franchise network (3, +1 slot every depot, +8 % km) -> Treasury (2) -> Shift planning (1) -> Cost discipline only if load is far past the cap.
- **Quarry**: output (41.7 t/h) already exceeds what one tipper carries (~36 t/h), so more speed/yield adds nothing yet. Next: Site office (2, upkeep -6 %, gate to Loader fleet), stock skills. High output (Loader fleet -> Heavy stockpile -> Second loader) once hauling keeps up. Mixed face (1) only for a concrete chain.

- The script's `SKILL_ORDER` holds these paths for farm, mill, concrete_plant and forestry too (v0.54.0).

## Facts that drive this
- Load/unload reduction is capped at -40 %. Depot shared loading skills + HQ reach it without Express.
- Shared nodes + one branch = the point cap on depot, bus depot and HQ, so only branch choice is permanent; order is what matters.
- Trailer spaces come with depot level 4 (4 spaces), so trailer skills can wait until those are filled.

> v0.58.0: for production buildings the script no longer uses the lists below; it reads each tree from the game (docs/building-model.md). They stay as background; depots, bus depots and HQ still follow their list.

## Best paths per building type (Dec 16 2026, 22:40) - use `tools/skill-auto.js`
Fast way: open `/play/<depots|production>/<id>/skills` (ids: Buildings tab, click the building, link "skills"; read the link AFTER the page rendered, a stale link from the previous building shows up first), paste `tools/skill-auto.js`, run `await skillAuto()`. It spends every point by score. Check "N points to spend" first; every production building earns its own point (free ones: Quarry 1 had 14).
- **What pays (production):** cycle-time nodes first (-4, -4, -8, -12 % = -28 % cycle time = +39 % throughput), then output per cycle (+5 +5 % Loader fleet/Second loader or Harvester fleet/Extra acreage; keystone +12 % output costs +10 % cycle time: net small), then loading time (-10 %), recipe unlocks, stock room, upkeep. **Cost per cycle skills are nearly worthless** (quarry cost is EUR 16 a cycle): do not take Efficient loaders, Site fuel tank, Shift rota, Seed contract, Family labour, Skeleton site, Contract crews. Never take the "Lean operation" branch (it closes High output).
- **Quarry:** Crusher tuning, Drill pattern, Loading ramp, Jaw crusher, Round-the-clock blasting (3 pts, +8 % cost per cycle is trivial), then High output: Loader fleet, Second loader, Heavy stockpile, Full-face mining (3). Recipes: Sand screening (Sand), Deep face (Deep-face gravel), Limestone face (2 pts, Limestone: Cement works 1 stalls waiting for it), Mixed face (Aggregate mix). Quarry 2 and 3 took Heavy stockpile / Efficient loaders early (wasted); finish their speed chain with the next points.
- **Farm:** Crop rotation, Early sowing, Loading yard, Drainage plan (2), Double harvest (3); then Farm office (2, upkeep -6 %, it is the neighbour that opens Harvester fleet), Harvester fleet (+5 % output), Extra acreage, High-yield seed (3), Grain silos. Dairy herd (2 pts) unlocks the recipe Milk (sits next to Farm diesel tank / No-till farming): use it on Farm 3 or 4, which stall with full grain, to feed the stalled Dairy 1.
- **Mill:** Milling rhythm, Stone dressing, Roller speed (2), Round-the-clock milling (3).
- **Concrete plant (11 pts, done):** Batch timing, Mixer speed, Twin-shaft mixer (2), Continuous batching (3), Loading bay, Silo extension, Gravel bins, Plant yard.
- **Forestry:** Felling plan (-4 % cycle) and the same pattern; **Sawmill, Cement works, Dairy:** score script; no points were free on Dec 16.
- **Truck depot:** the loading chain (Crew briefing -4, Pallet jacks -4, Loading lanes -8, Night shift -15, + HQ nodes) caps at -40 %. Then Bulk supplies (upkeep -4 %), Grease pit (service time -6 %). Keystones left on a finished tree: Drop yard (+2 trailer spaces, +10 % upkeep, took it on Depot 1), Skeleton crew (breaks the -40 % cap), Overhaul bay (+8 % km): leave. New depot: Crew briefing first.
- **Bus depot (12 points):** Depot routine, Workshop shifts, Wide yard, Fuel cards, Lean overheads, then branch **City transport** (Quick doors, All-door boarding, Dense network, Rush-hour timetable; both depots now have it). Long distance branch (Padded seats +5 % comfort, Climate control, On-board service +7.5 %, Coach bay) is the alternative if only comfort matters.
- **HQ:** Treasury (-6 % upkeep) taken Dec 16; Franchise network (3 pts, +1 slot every depot, +8 % km) next, Shift planning (-3 % load, no use at the cap) last.
- **Points left Dec 16:** Depot 1 (1, no node it can use), Quarry 1 (1, Limestone face needs 2).
