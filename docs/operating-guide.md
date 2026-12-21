# Operating guide (no Claude Code needed)

What this is: a script (`polarlogix-dispatch-advisor.user.js`, version in the panel title; expected **0.54.2** or newer) that plays polarlogix.de for you from one browser tab. Everything it does is also kept by the game itself: bus lines, goods routes and night routes keep running in the game when the tab is closed. If the tab is closed, only new decisions stop (jobs, repairs, planning).

## The one rule
**Run it in ONE browser only.** Two copies accept and send everything twice. Before you start it anywhere new, make sure the old place is stopped (see "Stopping").

## Two ways it can run
- **A. Your own Chrome/Edge with Tampermonkey (use this while travelling).** Setup is in `README.md` ("Install"). It starts by itself whenever the game page is open. No Claude needed.
- **B. The Claude desktop app's built-in browser (how it ran so far).** It needs Claude to load it. **If the PC restarts or the app closes, it does NOT come back by itself.** Do not rely on it while you cannot use Claude Code.

## Setup on the laptop (A), once
1. Install Tampermonkey, allow user scripts (README step 2), create a script, paste the whole file `polarlogix-dispatch-advisor.user.js` from this repository (`main`), save.
2. Log in at https://polarlogix.de, open the map. The panel appears top-left; the title shows the version.
3. In the panel press **director** (it turns on jobs, recurring, bus and routes together). The button stays on after reloads and restarts of that browser.
4. Exclude polarlogix.de from tab sleeping (Chrome: Settings, Performance, "Always keep these sites active") and keep the laptop awake with the tab open (power settings: never sleep on mains). A sleeping laptop = nothing runs, which is safe.

## History server (optional but recommended)
It keeps a copy of the Director's memory on the PC, so a cleared browser does not lose it (cooldowns, prices, history).
1. Install Node 22+. Open a terminal in the repository folder.
2. `node tools/history-server.js` (leave the window open). It prints "history server on 127.0.0.1:8765".
3. In the game panel's log you should see "Director: history is backed up". If you see "history backup not reachable", the server is not running; the script still works (see below).
4. Start it **before** the browser when you restart the PC. Chrome may ask to allow access to local devices for polarlogix.de: allow it.

## How to check it is healthy (30 seconds)
- Panel title shows the expected version; the status line moves (a changing job or "choosing a job"); no red frame.
- Log: lines like "Sent: ... (+EUR ...)" within the last hour while the tab was open.
- `Routes: memo - ...` and `Routes: time - ...` lines appear about hourly (a full pass takes 3-12 minutes).
- Cash (top bar) is not falling steadily; loans: the script repays surplus automatically.

## Common situations
| What you see | What it means | What to do |
|---|---|---|
| Red frame, a line starting `!!` | The script stopped itself on purpose (game changed, unreadable page) | Read the line. Reload the page once. If it comes back, press **director** again; if it repeats, leave it off |
| Panel missing | Script not running in this tab | Reload the game page (Tampermonkey enabled, user scripts allowed) |
| "history backup not reachable" | History server not running | Start it (above). Nothing else is needed; the script works without it |
| "this browser has no history and the backup is not reachable: only jobs run for up to 10 min" | Fresh browser and no server | Start the server within 10 minutes, or leave it: after 10 minutes it goes on without the backup |
| "Director: N part(s) of the history restored from the backup" | Browser was cleared and memory came back from the server | Fine |
| "Recurring: reloading the game ..." every few minutes | A night route was repaired; the game must reload | Fine if it stops after a few; if it repeats for an hour, turn **director** off and on once |
| "Routes: planner waits: ..." | Request budget is full for seconds | Fine; ignore |
| Several `Service: ... too dear` lines | Some trucks need manual auto-service | Optional; set auto-service on those vehicles |

## Leave alone / needs you
- **Leave alone:** occasional reloads, "planner waits", "left, the free trucks would miss...", "no job right now that pays", failed single attempts. All retried by itself.
- **Needs you:** a red frame that comes back after one reload; cash below EUR 20,000 for days together with rising loans (turn **director** off and look at the game); a login page (the game logged you out: sign in again, the script resumes by itself).
- The script never spends coins, never sells buildings, never types passwords.

## After a PC restart or browser restart (A)
1. Start the history server (terminal: `node tools/history-server.js`).
2. Open the browser, open https://polarlogix.de/play, log in if asked. The Director resumes by itself (its button state is stored). Check the panel title and the log line "history is backed up".

## Stopping
Press **director** off in the panel (stops all four). To move to another browser: stop there first, wait until the status line says Stopped, then start in the new one.

## Updating the script
Paste the new file over the old one in Tampermonkey, save, reload the game. Do not update while a pass is running if you can avoid it (watch for "Routes: checking" without a "full pass took" yet; wait for it).

## Duplicate copy check
If the log shows each line twice or "Sent" twice for one job, a second browser or profile is running it. Stop that one. (Inside one browser a lock prevents a second tab from running.)

## For Claude sessions (built-in browser, B)
Safe deployment: with the history server running, open https://polarlogix.de/en/imprint and run `(0,eval)(await (await fetch('http://127.0.0.1:8765/deploy',{credentials:'omit'})).text())`, then read `window.deployResult` (`OK:` = verified running). Details in `docs/dev-notes.md`. State and decisions: `docs/director-state.md`.
