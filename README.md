# PolarDeregate - Dispatch Advisor for polarlogix.de

A Tampermonkey userscript for the browser game [polarlogix.de](https://polarlogix.de) that keeps your idle trucks busy:
it accepts the best-paying offer that arrives on time and sends the truck, runs recurring contracts on night routes while you sleep, with a random 2-4.5 s pause between clicks that load its server
(the game's developer allows scripts as long as they are not hyper-automated).

## Install
1. Install the Tampermonkey browser extension.
2. Tampermonkey -> Create a new script -> paste the content of `polarlogix-dispatch-advisor.user.js` -> save.
3. Open https://polarlogix.de/play, open the **Contracts** tab. A small panel appears top-left on the map.
4. (Optional, only while the repo is public) move the two `@updateURL` / `@downloadURL` lines into the `==UserScript==` header for automatic updates.

## Use
**Start jobs**: every free truck gets a one-off job. **Start recurring**: handles recurring contracts and their routes. The two work independently; each has its own Stop. Keep the game open on the **Contracts** tab.

With **Start recurring** on, it accepts recurring contracts it can serve at night and keeps a route named `PLA ...` for each; it never edits your own routes. What can go wrong: `docs/failure-cases.md`.

The status line says what it is doing. A red frame means something needs you (read the `!!` line).

## Develop
`npm test` runs the parser tests against the text fixtures in `fixtures/` (Node 22, no dependencies).
See `docs/game-knowledge.md` (everything verified about the game), `docs/roadmap.md` (next steps) and `CLAUDE.md` (rules for Claude sessions).

Not affiliated with polarlogix.de. Use at your own risk and in line with the developer's rules.
