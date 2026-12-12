# Roadmap

## Done (v0.5.1, Dec 12)
- Dispatch Advisor: one Start/Stop button, fills every idle truck, opens offers only when it can change the decision, 2-4.5 s between server clicks. Verified live. History in CHANGELOG.md.

## Done (v0.6.0, Dec 12)
- Recurring contracts + night routes, Accept / Save route verified live (v0.7.1). Next: check the first night (Dec 13, ledger?contract=), then the first Resume / Delete route.
- Old routes 5-7 were deleted by the user; the script rebuilt them as PLA routes 8-10 (11-13 for the new contracts).

## Next: extend the script to other parts of the game (user, Dec 12)
- The user has not said which parts yet: ask first (candidates: routes/standing orders, market/gravel, maintenance, buses, loans).
- Keep the user's rules in CLAUDE.md: minimal panel, resource-efficient, no extra buttons unless asked.
- Explore other pages in a NEW browser tab: loading another page in tab "seed" removes the running script.

## Open points from dispatching
- Not proven: behaviour in a truly hidden tab (the built-in browser always reported it visible). Ask the user whether it kept working.
- The script pauses while another in-game view replaces the Contracts list.
- Constant use wears trucks (#6 was at 48 %, service due); trucks below 30 % are not sent. Service costs money: only when the user asks.
- Compare predicted vs actual delivery in /play/fleet/trips?view=list.
- 3 gravel market test listings may still be open: check /play/market.

## Later ideas
- Chain contracts: dispatch a RETURNING truck to the next pickup only if the picker row proves it arrives in time (and it has no route departure first).
- Prediction log to tune minSpare. Bulk (tipper) and refrigerated offers once a free vehicle can carry them.

## Next feature: recurring contracts + night routes (user decisions, Dec 12)
- Goal: trucks work while the user sleeps (00:00-06:00, PC off) via server-side routes.
- The script acts fully on its own (accepts offers, sets up routes); contracts of any length are fine.
- Recurring pallets are delivered at night only; by day trucks stay on one-off jobs.
- Design points: accept only what the night carries with margin; ceil(pallets/15) departures; route trucks must be home before departure (auto-service below 50 % can break this); no reefer yet.
- Open check: after a period rolls over, does the delivered counter reset to 0? (User hand-sent only on day one; night runs drove empty.)
