# Recurring contracts + night routes: what can go wrong (v0.6.0)

Design: every pass compares what the game shows with what should be there and fixes the difference, so a reload,
a crash or a deleted route is repaired next time. Anything it cannot read or does not understand: do nothing, show it in red.

## Goods routes (button "routes", v0.15.0)
| Case | What the script does |
|---|---|
| Buyer listed by name only (also a contract/project site) | Distance from the Ship panel; picked by name, then the price is checked |
| Many buyers with the same name | Told apart by distance and prices; after saving the sell price is read back |
| Saved route differs from the plan | Button turns itself off, red warning |
| Route with another shape (several buyers, warehouse, project) | Left alone |
| No idle vehicle for a new route | Nothing created, says so |
| Recipe or price not readable | Nothing changed |
| Factory without a source for every input | Not fed |

Open: Supply stops and factory recipes never seen live; new route never saved for real; a route the user paused is resumed while the button is on.

## Handled
| Case | What the script does |
|---|---|
| Contract ends (limited number of days) | Game pauses its route; the script deletes its own `PLA` route once no contract or renewal offer uses it |
| Contract renewed, same pickup and drop-off | Resumes the paused `PLA` route, fixes departures if the amount changed |
| Route deleted or never saved | Creates it again on the next pass |
| One departure sends only one truck | One departure per truck load; checks departures x trucks, not just trucks |
| Truck on two routes | Simulated with the game's rule (lowest-numbered ready truck); a departure left without a truck shows red and blocks new accepts |
| Not enough free trucks or night too short | Offer is not accepted; an uncovered contract shows in red and blocks new accepts |
| Route truck busy on a one-off job at departure | Per truck, from the game's answer: home 10 min before its next departure or no job (0.23.0); the picker drops trucks that would not be. Unreadable answer: box trucks only take jobs home by 00:30 |
| Truck on no route still out when a route is built at night | Not used until it is back (`plaAdvisor.away`, per browser; a job sent by hand is not noted) |
| Worn or workshop truck | Day jobs skip trucks below 30 %; see Open for the night |
| Night already too late / clock change | All trucks home by 05:45, no departure 02:00-03:00, offers accepted only 07:00-22:00 Berlin time |
| Period would end short | Red `SHORT x/y ... send by hand` |
| Depot already at its contract limit | Accept is disabled: offer skipped |
| Offer expires while working | Skipped; "accept not confirmed" is logged; Accept is pressed once, never repeated |
| Accepted but route fails | Red `NO ROUTE`; retried 3 times, then "set up by hand"; no further accepts |
| Depot or cargo filter hides entries | Heading count must match the list, else nothing is done |
| Route list half loaded | Must read the same twice |
| Two sites with the same name | Offer skipped; editor needs exactly one matching stop |
| Your own routes (no `PLA` prefix) | Used if they cover the contract; never edited or deleted |
| You are in a route editor or another tab | Right after a button press it closes it and goes to Contracts; otherwise it waits until you have been idle 1 min (editor or picker: 5 min) |
| Game's lap longer than the estimate | New route planned with the editor's lap; if the night is then too short, red `NO ROUTE` (the contract is already accepted) |
| Refrigerated / bulk | Skipped (no reefer, tipper not planned) |
| Runaway | Max 6 night accepts a day; Terminate, coins, Sell, Buy, Upgrade can never be clicked |

## Open (not solvable or not yet proven)
- Sharing a truck between routes is unproven live (0.18.0): check the first night in the ledger.
- National offers (seen Dec 12: 184 and 368 km, EUR 6,000-15,700 a day): the drive from the depot to the pickup is not known before accepting, and the editor offers contract stops only after accepting, so the real lap cannot be checked first. Short at a period end costs 0.5 x unit pay; terminating costs one period. User asked on Dec 12 whether to limit the distance.
- A truck below 50 % goes to the workshop when it gets home and may miss a departure; there is no spare truck per route.
- Game server maintenance or a game update at night can stop the routes.
- Renewals are only taken while the game tab is open and Start recurring is on; renewals that appear and expire at night are lost.
- Editing the game's wording can break reading; the script then stops itself instead of guessing.
- To stop a `PLA` route, press Stop recurring first, else the script resumes it.
- Verified live Dec 12: `Accept`, `Save route`, `Resume route` (Route 4) and `Delete route` (throwaway `PLA Test`).
- The game marks paused routes with an icon only (fixed 0.20.0). If the icon label changes, paused routes look active again.
- A run whose pickup and drop-off have the same name (e.g. two `Warehouse near Dortmund`) is always skipped.

## Added in 0.33.0 (Dec 17 2026)
| Case | What the script does |
|---|---|
| Routes list shorter than the last one (page glitch) | does not believe it; waits and re-reads, then stops with "route list not readable" |
| Truck ticked while out on a job | never planned; the game would refuse to save |
| Route would need more than 5 trucks | that plan is not used |
| Conflict that no spare truck can fix | repaired once, then shown (soft warning), not repaired again for 3 h |
| Accepted contract but no route (reload mid-way) | the next pass builds the route (every running contract is checked) |
