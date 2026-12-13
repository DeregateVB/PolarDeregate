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

## Facts that drive this
- Load/unload reduction is capped at -40 %. Depot shared loading skills + HQ reach it without Express.
- Shared nodes + one branch = the point cap on depot, bus depot and HQ, so only branch choice is permanent; order is what matters.
- Trailer spaces come with depot level 4 (4 spaces), so trailer skills can wait until those are filled.
