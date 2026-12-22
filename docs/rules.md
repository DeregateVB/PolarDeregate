# Standing rules (user, Dec 22 2026)

These rules come before every other text in this repository. Where something else differs, this file is right.

## Never
- use coins
- demolish buildings (and never sell one)
- repay loans
- sell a vehicle without replacing it
- accept a contract it might not fully deliver (reputation)
- write to other players, or change account settings or the alliance contribution
- send requests the game's own page would not send
- go past the request limit
- enter a password; read or store tokens, headers or credentials

## Allowed without asking
- build, upgrade, and relocate to the best location while still possible
- borrow up to the limit for buildings, vehicles and upgrades
- sell a truck or bus to replace it with a better one
- pay any service price the vehicle earns back
- move buses, change or delete bus lines, build stops
- change or delete routes, including ones made by hand
- change recipes and what buildings supply or sell
- spend skill points
- read all data the game sends to the browser
- update itself after tests, with automatic rollback
- message the user's phone when it needs them or has stopped

## Priorities
1. **Own goods.** Use what we produce to feed our own buildings and earn the most from it. Do not rely on market listings.
2. **Trucks: production comes first.** Plan ahead for upgrades that are finishing and the extra trucks they need.
3. **Recurring contracts** only get trucks that production will not need for the whole contract period, and only if they pay more than that truck's best other use, day and night together.
4. **Cancelling a running contract** only if the gain over its remaining days clearly beats the penalty and it costs no reputation. Find out what cancelling costs first. Otherwise let it run out and do not renew it.

## Further orders that stay
- Nothing that can usefully be building stands idle, also overnight.
- Keep enough cash for the next midnight bills.
- No hand-made fixes: every time a person or a session has to step in, an ability is missing and gets built.
- The repository is public: no personal or secret data in it.

## Where each rule is enforced
| Rule | In the script | Test |
|---|---|---|
| coins, demolish, sell, relocate by accident | `forbidden()` blocks the buttons for every normal click; own narrow predicates for build, upgrade, move, buy | rules, guards, engine |
| no repayment | the code is removed | rules |
| midnight cash | `ENGINE.midnightNeed` | engine |
| service price | `serviceLimit`: up to what the vehicle earns in 10 days, at least EUR 1,500 | rules |
| request limit | `BUDGET`, `budgetWait`, the Gate | world |
| works never idle | `ENGINE.agenda` | engine |
| production before contracts, recurring contracts against the best other use | open: stage 3 of docs/engine-design.md | |
| replace, never just sell | open: stage 2 (sale and purchase are one operation) | |
| own update with rollback, phone | open: stage 4 | |
