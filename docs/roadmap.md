# Roadmap

## Done (v0.7.1, Dec 12)
- Two independent buttons: **jobs** (one-off contracts, fills idle trucks) and **recurring** (accepts recurring contracts, keeps night routes). History in CHANGELOG.md.
- Verified live: one-off accept/dispatch; recurring Accept and Save route (3 accepts, 6 routes).

## Next
- A new feature the user brings to the next chat: ask what it is before building.

## Check soon
- First night (Dec 13): did all 6 recurring contracts get delivered? (`/play/ledger?contract=<id>`, open in a new tab; route missed departures.)
- `Resume route` / `Delete route` have never run live: watch the first ones.
- #6 was at 47 % (auto-service below 50 % can make it miss a departure).
- Possible improvement: offers whose pickup and drop-off have the same name are skipped (e.g. Dortmund -> Dortmund, 41 pallets).

## Open points from dispatching
- Not proven: behaviour in a truly hidden tab (the built-in browser always reported it visible).
- The script pauses while another in-game view replaces the Contracts list.
- Constant use wears trucks; trucks below 30 % are not sent. Service costs money: only when the user asks.
- 3 gravel market test listings may still be open: check /play/market.

## Later ideas
- Market/gravel, maintenance, buses, loans.
- Chain contracts: dispatch a RETURNING truck to the next pickup only if the picker row proves it arrives in time (and it has no route departure first).
- Bulk (tipper) and refrigerated offers once a free vehicle can carry them.
- Explore other pages in a NEW browser tab: loading another page in tab "seed" removes the running script.
