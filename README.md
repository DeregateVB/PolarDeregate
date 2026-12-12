# PolarDeregate - Dispatch Advisor for polarlogix.de

A Tampermonkey userscript for the browser game [polarlogix.de](https://polarlogix.de) that ranks contract offers by
**profit per truck-minute** and does **one-click accept + dispatch** at a human pace. Auto mode exists but is **off by default**
and hard rate-limited (the game's developer allows scripts as long as they are not hyper-automated).

## Install
1. Install the Tampermonkey browser extension.
2. Tampermonkey -> Create a new script -> paste the content of `polarlogix-dispatch-advisor.user.js` -> save.
3. Open https://polarlogix.de/play, open the **Contracts** tab. A small panel appears top-left on the map.
4. (Optional, only while the repo is public) move the two `@updateURL` / `@downloadURL` lines into the `==UserScript==` header for automatic updates.

## Use
- **Rescan** reads the list rows (no clicking). **Deep scan** opens the top 4 offers and reads the exact Calculation block.
- **Accept best** accepts the best offer that passes your filters, opens the vehicle picker, waits until the nearest trucks cover the load, and dispatches (~18 s).
- **Self-check** tells you whether the game's text still matches what the script expects.
- **Settings**: min profit per truck-minute (default 8), min profit (150), min spare time (8 min), max trucks (2), condition floor (30 %), caps (10/hour, 60/day).
- Start with Deep scan and Accept best by hand before ever switching Auto on.

## Develop
`npm test` runs the parser tests against the text fixtures in `fixtures/` (Node 22, no dependencies).
See `docs/game-knowledge.md` (everything verified about the game), `docs/roadmap.md` (next steps) and `CLAUDE.md` (rules for Claude sessions).

Not affiliated with polarlogix.de. Use at your own risk and in line with the developer's rules.
