# Working in the game from a Claude session (learned Dec 12)

## Browser
- Use the desktop built-in browser (`mcp__remote-devices__Claude_Browser__*`), tab "seed", logged in by the user. If a tool says no browser pane is open, `navigate` to https://polarlogix.de/play first and check it worked before evaluating anything. Research in a second tab so the jobs script keeps running; close it afterwards.
- `navigate` reloads and removes the injected script; clicking the game's own links keeps it.
- Load it: `(0,eval)(localStorage.getItem('plaAdvisor.src'))`, then `__plaAdvisor.start()`. Button states persist in localStorage.
- Before a reload check `__plaAdvisor.state()`: `busy` false and `waiting` 0. A reload during a dispatch leaves an accepted job without a truck (happened once).
- The script runs in one tab only (lock); a second tab with it injected takes over when the first is reloaded.
- `javascript_tool` calls time out after about 45 s: start long work, store the result on `window`, poll. `const`/`let` do not survive between calls; use `window.x`.

## Updating the script in the browser
The stored copy cannot be fetched from the private repo. Send only the changed lines:
1. `python3 tools/deploy-ops.py <rev the browser has>` prints the line operations and the expected hash.
2. In the page: split `localStorage['plaAdvisor.src']` into lines, `splice` the operations in reverse order, compare SHA-256, store only on a match.
3. For large blocks use ``String.raw`...`.split('\n')`` so backslashes survive; a `${` inside it breaks the template (write a placeholder and replace it after). Keep trailing comments exactly (a dropped one broke the hash once; compare hashes per 40 lines, then per line, to find it).

## Clicking by hand
- "Send vehicles" exists on recurring contracts too: click the one inside the list item that says "Waiting for a vehicle". The picker pre-ticks suitable trucks; check "N pallets of N pallets" and condition >= 30 %.
- Read the visible `[role=tabpanel]`; text in capitals on screen may be CSS only, so match case-insensitively.
- Do not call the game's `/api/` directly (needs tokens; use the UI).

## Reading game data for research (Dec 13)
- `tools/game-helpers.js`: request recorder, map handle, free previews, page changes without reload, setting React inputs, bus editor lap time. Paste it, then e.g. `await preview(6.7925,51.2265)` with the bus stop build mode open.
- Stop the jobs button while using editors: it goes back to Contracts after 60 s without real user input.
- Journal, offer log, advice and button states live in that browser's `localStorage` (`plaAdvisor.*`). They do **not** move with the script to another browser; the Dec 13 findings are written down in `roadmap.md` and `economy.md`.

## Deploying a new script copy into the running in-app browser (Dec 21, replaces the old paste snippets)
Run the history server (`preview_start` name `history`), open https://polarlogix.de/en/imprint and run once:
`(0,eval)(await (await fetch('http://127.0.0.1:8765/deploy',{credentials:'omit'})).text())`, then read `window.deployResult` after a few seconds (it needs up to a few minutes while a pass ends). Answers: `OK: version ...` (verified running), `ABORT before stopping: ...` (nothing was touched), `WAITING: a pass is still running` (the old copy stops after it, nothing removed, the Director stays stopped until the line is run again: run it at once), `FAILED: ...` (the Director may be stopped: load by hand). Code: `tools/deploy.js`, failure paths in `test/deploy.test.js`. It needs no helper from an earlier page (the Dec 21 failure used a helper that was gone after the game reloaded). The history server must be restarted to serve a changed `tools/deploy.js` / `tools/history-server.js`.
