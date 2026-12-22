# PolarDeregate - Dispatch Advisor for polarlogix.de

A Tampermonkey userscript for the browser game [polarlogix.de](https://polarlogix.de) that keeps your idle trucks busy:
it accepts the best-paying offer that arrives on time and sends the truck, runs recurring contracts on night routes while you sleep, with a random 2-4.5 s pause between clicks that load its server
(the game's developer allows scripts as long as they are not hyper-automated).

## Install (your own browser, Chrome or Edge)
1. Install the **Tampermonkey** extension.
2. Allow it to run scripts: right-click its icon -> Manage extension -> turn on **Allow User Scripts** (older Chrome: turn on **Developer mode** on `chrome://extensions`).
3. Tampermonkey icon -> **Create a new script** -> delete the template -> paste all of `polarlogix-dispatch-advisor.user.js` -> Ctrl+S.
4. Log in at https://polarlogix.de, open the map and the **Contracts** tab. The panel appears top-left (reload once if not).
5. Press **Start**, once. The browser remembers it: after a reload or a restart just open the game. **Stop** puts everything off. "Details" shows the single buttons; leave director and routes off there.

Update: paste the new file over the old script and save, then reload the game. The panel title shows the version (current: **0.83.0**).

**Spending and service limits (v0.34.20):** the routes button buys a rig only if cash stays at or above EUR 20,000 (`ROUTING.cashReserve`), at least half of the rig would be in use and it covers its running costs (v0.57.0, growth first), and at most 4 per check (`buyPerPass`, was 2 until v0.34.38) and 12 per 24 h (`buyPerDay`, was 4); one route may get up to 6 vehicles (`maxVehicles`, was 3). The jobs button leaves a truck whose service costs more than EUR 1,500 (`S.serviceMaxEur`) to its own auto-service rule and skips it for 6 h.

**Moving from another browser:** stop every button there first. Button states, journal and offer log are per browser; press **Start** in the new one. Night routes, bus lines and goods routes keep running in the game.

Run it in **one browser only**: two browsers would accept and send everything twice. Keep the tab open; if the browser puts idle tabs to sleep, exclude polarlogix.de (Chrome: Settings -> Performance).

## Use
**Start jobs**: every idle truck gets a one-off job: general cargo for box trucks, bulk for tippers (not buses). Tippers on a route stay there. It also **services trucks by itself** below 40 % condition (costs money, about EUR 750 a truck). **Start recurring**: recurring contracts and their night routes. **Start bus**: checks every bus line about every 30 minutes (both ways, every stop served, new stops placed in map order, how often it runs); it may edit or pause any line, creates `PLA` if there is none, and buys nothing. Each has its own Stop. Stop does not remove night routes or the bus line: they keep running in the game. Keep the game on the **Contracts** tab.

**Start routes** manages the routes of your production buildings: best buyer, or your own factory first when that pays more.

An **Advisor** window (bottom left) acts when you click "check now": it learns free skill points (order in `docs/skills.md`) and lists production stock above 30 t on the market at the highest price, then says what to improve and what to spend money on next. It never buys or builds. What each feature is for: `docs/features.md`.

With **Start recurring** on, it accepts recurring contracts it can serve at night and keeps a route named `PLA ...` for each; it never edits your own routes. What can go wrong: `docs/failure-cases.md`.

The status line says what it is doing. A red frame means something needs you (read the `!!` line).

## Develop
`npm test` runs the parser tests against the text fixtures in `fixtures/` (Node 22, no dependencies).
See `docs/game-knowledge.md` (everything verified about the game), `docs/roadmap.md` (next steps) and `CLAUDE.md` (rules for Claude sessions).

Not affiliated with polarlogix.de. Use at your own risk and in line with the developer's rules.
