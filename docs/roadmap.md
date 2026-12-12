# Roadmap

## Done (v0.2.0)
- Offer ranking by profit per truck-minute from the exact Calculation block, one-click Accept + dispatch, slow optional auto mode with hard caps.
- Parsers isolated in one block with unit tests + fixtures; self-check button; auto mode switches itself off if offer rows can't be read.

## First thing next session
- v0.4.0 verified live on Dec 12: "Fill idle trucks" dispatched 4 jobs and stopped at the 10/h cap (3 trucks still free). Ask the user whether to raise maxPerHour (e.g. 20).
- Not yet tested live: Auto mode's triggers (truck came free / new offer).
- Compare predicted vs actual delivery in /play/fleet/trips?view=list (use document.body.innerText).
- 3 gravel market test listings may still be open: check /play/market.

## Next: truck state memory (user requirement)
Every dispatched truck changes what is available for the next contract: the next-nearest truck may be farther away, in the other
depot (slower loading: x0.81 vs x0.6), or on a route departure. So:
- Track per truck: id, depot, position/last drop-off, busy-until time (from the picker rows: "minutes to pickup", "Loads in", RETURNING, ROUTE n next departure).
- Never rely on the offer's Calculation after dispatching another truck - it assumes the nearest truck at that moment. Re-read the picker for
  the next job and recompute delivery/spare time for the ACTUAL ticked trucks before accepting.
- Reject (or at least warn about) a second offer if its time-to-spare with the truck that would really be used drops below minSpare.
- Never accept two offers that compete for the same last free truck.

## Next: chaining contracts (user requirement)
Idea: while a truck is on its way home (RETURNING), it can already be dispatched to the next pickup, cutting downtime.
Only chain when we are completely sure it works:
- A truck is eligible only if its minutes-to-pickup from its CURRENT position (picker row) + load + drive + unload fits inside the deadline with margin (minSpare), counted from the moment of accept.
- Do not pull a truck that is reserved for a route departure (picker shows ROUTE n next departure) unless it is back before that departure.
- Chain decision per job: after dispatch, read picker rows for the next best offer; accept only if a returning/idle truck passes the check above.
- Log predicted vs actual delivery time per job (see test plan below) so the margin can be tuned from data.

## Other ideas
- Prediction log: store predicted delivery minutes per accepted job, compare with the trip log, tune minSpare.
- Config block for UI strings (German UI?) if the language is ever switched.
- Bulk (tipper) and refrigerated offers once those vehicles exist.
- Bus line planner once the first bus runs (needs real revenue data).
