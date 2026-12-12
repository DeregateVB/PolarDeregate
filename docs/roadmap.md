# Roadmap

## Done (v0.5.1, Dec 12)
- Dispatch Advisor: one Start/Stop button, fills every idle truck, opens offers only when it can change the decision, 2-4.5 s between server clicks. Verified live. History in CHANGELOG.md.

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
