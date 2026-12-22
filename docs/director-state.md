# Director state (session handoff, read this first after CLAUDE.md and docs/director.md)

## Decision engine: where it stands (Dec 22 2026, 21:55, v0.83.2)
On in the built-in browser: engine, jobs, recurring, bus. Director and routes off. Overview: docs/lead-briefing-2.md.
**Done this evening (v0.65-v0.75):** midnight cash from real PC-off income and the services really due; every step judged in the whole planned company with limited buyers (read live: concrete 36, flour 30, timber 60, dairy 24, gravel 40, limestone 40 an hour); idle movable buildings tried beside every supplier; buses, bigger buses and stops ranked; workshop visits for buses and route trucks; steps survive an interruption (test/interrupt.test.js); offers known to be good are taken at once; request limit as measured (v0.76, v0.78.1); a new route takes the planned buyer and an existing one can change its buyer (v0.77, v0.78).
**Line change of 20:29:** 5 buses (#46, #47, #104, #105, #164) from Line 8 to new Line 11 on the stops of Line 10. Forecast +24,615 a day. Judged by the engine after the first whole day (Dec 23, 22:00); a loss is taken back. Lines 8, 10 and 11 rest until then.
**Next times:** Depot 8 level 2 21:06; concrete trial check of 21:26 passed; buses home and into the workshop from 22:00; Cement works 2 stands and can be moved from 05:54, works 3 07:10, Concrete plant 5 07:17, works 4 07:43, works 5 07:45 (each for 48 h); trial verdict Dec 23 17:23, hold until 17:30. The check timers live only in the Claude session.
**Best use of an idle cement works (calculated):** Cement works 3 beside Quarry 4, Quarry 4 to limestone: +14,768 a day for 3,000. Waits for the trial. For works 4 and 5 no limestone source is found; Concrete plant 4 lacks sand, Dairy 2 milk.
**Seen live on Dec 22:** recipe change (Farm 1 to milk, 21:22), a half-done package put back (21:29), going on after a restart in the middle of a step.
**Not seen live yet:** relocation, a bus swap, the judgement after 24 h and taking back a losing step. Stops are ranked, not built by the engine (+303 a day for 15,000).
**Late evening (v0.79-v0.82):** the saved route is confirmed from the game's answer; own buyers are recognised by name and distance; prices seen in the list are kept; a route carries only what its stops take (a farm lists grain and milk); no taking back of own changes within 24 h, further changes from EUR 1,000 a day. Milk package: Routes 156-159, forecast +14,314 a day.
**21:45, bus #158 sold without a replacement (own fault, repaired 21:51 with #183 on Line 9):** the loan room was smaller than remembered. Since v0.83.1 nothing is sold unless the cash alone pays for the new one, and an owed purchase is never given up. The panel has one Start/Stop button (v0.83.0).
**Milk:** Farm 1 was set to milk at 21:22; the grain batch under way was finished first. Milk store seen 22:09, already emptied; the arrival at Dairy 1 is still to be confirmed.
**Deploy:** only a script that passed tools/check.js (fingerprint in tools/deploy.js); the commit hook needs `git config core.hooksPath .githooks` once per clone. `switches({...})` turns everything off that is not named: always give the full set.

## Lead engineer, Dec 22 17:40
- A lead engineer reviews the reports and writes the tasks. It sees only the reports and the repo. Overview of everything: docs/lead-briefing.md (open decisions in its section 10).
- Running: concrete trial, docs/trials/concrete-plants-2-3.md. Checks 18:27, 21:26 and Dec 23 17:23, set in this Claude session only: if it ends, do them by hand.

## STATE Dec 22 17:05: v0.58.2 runs LIVE with ONLY jobs on (replaces the state of 15:30 below)
- Deployed 17:04:44-17:04:48 with tools/deploy.js between two jobs, from commit 6f8ffbf (tests 547/547 in a fresh clone). Director, recurring, bus, routes off; every spending permission off. forbidden() and allowedBuy() unchanged.
- The checkout D:/ClaudeCOde is on main again.

## Whole-company planner, Dec 22 17:00: report-only tool on main, NOT part of the script
- docs/company-model.md (how, roadmap, unknowns), docs/company-report-2026-12-22.md (result). Best packages: wood +32,820 a day for EUR 42,000, concrete plants 2 and 3 +16,460 for nothing, Cement works 2 +7,302 for EUR 39,500. All calculated, none measured.
- Open for the user: the concrete package (Quarries 2 and 4 to the mix, Routes 67 and 68). Never change Route 67 alone: plant 3 would stand.
- Seen live 16:47: opening the Routes tab does not load the route list again (0 requests). So `freshLedger` in v0.58.2 may not get a newer list that way; then everything stays "unknown", nothing is bought. The list also reloads by itself while jobs run (1-2 min old).

## STATE Dec 22 15:30: v0.58.0 runs LIVE with ONLY jobs on; v0.58.2 is on main, NOT deployed
- Live since 15:17 (in-app browser, Imprint page, loaded with `/resume`, then `G().start()`). Director, recurring, bus, routes off. First 10 minutes: 22 jobs accepted and sent, 0 refused requests, no service paid, no loan, skill, purchase or route change.
- Service: semis cost EUR 30 a point, so #38, #53, #102 (idle, below 40 %, get no jobs) and #130 are refused by the EUR 1,500 limit. The estimate of EUR 9,590 in the check below was wrong for semis. Open decision for the user: a higher limit for semis.
- v0.58.1 (CHANGELOG): permissions off by default, no repayment on unknowns, whole-chain skills, budgeted skill pages, depot parking. Tests 494/494; forbidden() and allowedBuy() unchanged. The new fetch sharing of equal skill-tree reads and the permissions were never run live.
- The checkout D:/ClaudeCOde stays on the commit before v0.58.1 so that `/resume` cannot load it by accident. To deploy, on the user's word: `git pull` there, then `/deploy` (brings back only the switches that were on).
- First test after that: Director on, routes/bus/recurring as wanted, `permit('skills', ['Mill 3'])` only. It reads Farm 3 and Mill 3, needs the buyers of routes 72 (and 69's chain), then learns; note it may go past the 4 planned points to Grain contract (+69/day).

## Expansion planner, Dec 22: report-only tool on main, NOT part of the script
- docs/expansion-planner.md (how), docs/expansion-report-2026-12-22.md (first result: Cement works 2 unresolved, EUR 1,700-12,600 a day depending on price and trucks if a buyer takes 19 t an hour; nothing ready).
- Next: read what the cement buyer and routes 60, 61, 63, 65, 66, 70 take an hour; sand for Concrete plants 2 and 4.

## Activation check v0.58.0, Dec 22 15:15: jobs switch alone GO, full Director NO-GO (nothing started)
- `/deploy` ends with startDirector() = every switch on. For a controlled start use `/resume`, then `G().start()` (jobs only). Skills, investment, borrowing for them and repayment run only with the Director flag; the "check now"/advise() call also learns skills. The routes switch alone can buy rigs.
- Stop never cuts a running step: an investment or skill pass finishes everything it planned. Skills and repayments leave no operation record.
- Dry run on live data: the first Director pass would repay EUR 204,000 of EUR 317,000 (bank 2,108,499 open, last loan Dec 21 22:41; borrowedAt not in the backup) because buyers and trees are unread, and buy nothing. The skill step runs before the jobs (keptPlan changed) and has no per-building limit: about 83 points in 17 buildings within 5 passes, plus depot points by the fixed list.
- Needed before the Director (proposed fix, not built): (1) no repayment while candidates are unread/unknown, and only after several full passes agree; (2) stored permissions per function (skills with a building list, investment, repayment), all off by default; (3) /deploy starts what was on before, not everything; (4) small cost skills wait while the building's output skills are unknown for an unread buyer (Mill 5 would lose its +594 chain); (5) skill pages go through the request budget; (6) no box truck for a depot that only parks vans.
- Mill 3 rechecked: Milling rhythm 1, Stone dressing 1, Roller speed 2 = 4 of 8 points, 24.0 -> 28.6 flour/h; grain 35.7/h needed, Farm 3 makes 55.6; truck 41/h; buyer +30/h (read 14:35). Calculated +EUR 2,061/day at full running, not measured. Mill 4 the same. Reset EUR 3,000 a point, 24 h cooldown.
- 429 measured without the Director: a skill page asks for its tree about 43 times. 5 pages in 7 s went through, from the 6th on 1,098 refusals in 20 s (232 calls in the 10 s before the first), the page's retries doubled the calls. Quiet again within 5 s. Map page alone: 90-160 calls a minute, 0 refusals.
- 11 trucks under 40 % condition: the jobs switch pays about EUR 9,590 for service.

## Depot 8: level 2 building, baseline Dec 22 15:06 (user decision: stays in Essen; level 3 only on evidence)
- Started 15:06:29 local, EUR 7,500 from cash, ready 21:06:29. Site 7.0137/51.4512, chosen over Krefeld, Kaarst, Dormagen, Hagen, Dortmund W (empty km over 417 finished jobs). Movable until Dec 24 09:45. Relocate is NOT offered while an upgrade runs (seen live).
- Level 1 -> 2: slots 6 -> 8, one-off offers 6 -> 8, recurring offers 1 -> 2, recurring contracts 2 -> 3, upkeep EUR 50 -> 80 a day, box trucks allowed (no trailer spaces).
- Measured, Depot 8's own offers from its opening (Dec 22 09:45) to the last finished job (12:03): 16 delivered (12 general, 4 refrigerated), EUR 8,623 pay, average EUR 539, 42.1 loaded km; all driven by other depots' trucks. Open at 15:06: 5-6 of 6 one-off, 0 of 2 recurring running, 0 vehicles.
- Measured, company at 15:06 with nobody dispatching: 95 of 95 slots full in Depots 1-7; 31 vehicles busy, 31 reserved, 0 one-off contracts running, 18 recurring running, 82 one-off offers open; 37 vehicles free (no job, no route, not reserved): 15 general box trucks, 5 refrigerated box trucks, 3 rigid tippers, 14 semis.
- Earlier samples: idle share per depot 29-54 % (710 min, script running); 7-day contract revenue per depot in the Dec 22 depot report; 500 finished jobs Dec 21 18:21 - Dec 22 10:35 UTC.
- Evaluate after 24 h of dispatching at level 2, not before: Depot 8 jobs offered / accepted / delivered per dispatching hour, pay minus running costs and empty km, and whether company-wide jobs rose and idle share fell (else the offers only replaced others). Extra upkeep to cover: EUR 30 a day plus the EUR 7,500. Without dispatching (Director off) nothing is measured.

## STATE Dec 22 afternoon: v0.58.0 on main, NOT deployed (docs/building-model.md)
- Generic production buildings and skill trees. Never run live: the learning step is tested on a fake page only. First run: watch one building learn before leaving it alone.
- Dry run on the 14:30 data with 9 of 30 trees read: Mill 3 best (Milling rhythm, Stone dressing, Roller speed: 4 points, about +EUR 2,060/day); no level upgrade is feasible, buyers and raw material are the limit.

## STATE Dec 22 ~14:45 (v0.57.1 on main, NOT deployed; Director NOT running)
- PC restarted 14:18: no history server, the in-app tab has no script, no switches and an empty browser storage. Last history save 08:30:31 (rev 922). Restore the history before any start (idle count, purchases, Farm 4 record).
- v0.57.1 = audit corrections of growth first (docs/growth-policy.md). On live data it buys no building upgrade: Mills 3/4/5 have free skill points first; after them the buyer (+30 pallets an hour) is the limit, so a second flour buyer per mill comes before a mill level.
- Buyers read by hand Dec 22 14:35: flour +30/h (routes 64, 71, 72, 142), timber +60 t/h (66), concrete +36 t/h (59).
- Depot 8 ready: level 1, 0 of 6 slots used.
- 429: 0 of 1,671 API answers in 13 min without the Director; the page alone makes about 138 API calls a minute (56 % lessons/tutorial); one route editor opening adds about 8-15 in 2 s. Which endpoints are refused with the Director on: measure from outside with a page listener at the next run.
- Open: route record Farm 4 (game refused the save, #113/#172 were busy).

## STATE Dec 22 ~09:00 (v0.57.0 growth-first on main, NOT deployed; docs/growth-policy.md)
- Live: v0.56.1, Director running in the in-app browser since 07:41, started from the restored backup.
- v0.56.2: an unknown, stale or unread idle-truck count never buys (live: 6 Cityliners bought with 33 free after a browser wipe). v0.56.3: no night route for a last-period contract that cannot be delivered in time (Maple Ranch). Both await review before deploy.
- Open: route record Farm 4 unresolved (game refused the save); HTTP 429 about 33/min (683 in 21 min), bursts in the route editor, cause not established; Depot 8 ready about 09:45.

## STATE Dec 21 ~12:50 local (user order: Director started again at 12:28, running v0.54.8 in the in-app browser)
- Changes today: 0.54.3 burst dispatch inside planner passes (17 jobs in one 7.5 min pass, was 6-12), 0.54.4 request budget plan 300 / run 340, 0.54.5 idle-rig count in the memo key capped at 6 (only the memo key uses it; memos are saved only for no-change decisions), 0.54.6 a starved full pass runs before the bus check (source-verified; no natural bus-vs-pass collision seen yet), 0.54.7 the memo (`routeSeen`) is in the backed-up history, 0.54.8 a memo entry without taken/reserve is never reused.
- Measured pass (Dec 21 11:38-11:45 UTC, cold memo): total 450 s = buildings 65 s + routes 5 s + planning 375 s + trucks 4 s; dispatch turns 216 s inside planning, so about 159 s of non-dispatch planning for 12 re-evaluated buildings. Open: first pass with the persisted memo (reuse count, duration).
- Bought/built today with the user's order: Depot 7 two Zugpferd + box trailer rigs (dispatched), Concrete plant 3 level 2 (EUR 125k), about 90 skill points. Left: Cement works 1 and Mills 3/4/5 upgrades, replacing weak Cityliners (#150, #151, #119, #146), skill points on Depot 2, Bus depot 3, HQ.

## Release readiness, Dec 21 (old state)
- Operating guide for the user without Claude: docs/operating-guide.md. Safe deploy: tools/deploy.js via the history server (/deploy).
- Live: v0.54.2 from the last pushed commit on main (see git log); Director runs in the Claude in-app browser, which does NOT restart by itself after a PC restart: the user should run it in their own browser with Tampermonkey (guide section A).
- Safeguards added Dec 21: backup now mirrors switched, seenPrices, rigsBought, svcSkip, repaired, reservedOk; damaged backup entries are ignored; an empty browser without backup runs only jobs for 10 min; planner work waiting 2 min makes the jobs idle until the request budget has room; journal lines Routes: memo, planner waits.
- Open (unverified live): memo reuse (first full pass since the key repair had not finished), second Mill 5 / Route 137/142 reading, how often the budget holds the planner.

Updated Dec 19 2026. Roadmap and priorities: `docs/director-assessment.md`; v0.44.0 stabilised the request load (shared budget, BUDGET in the script). v0.46.0 adds the allocation report (`allocation()`). Next: (1) after 72 h watched and 7 days measured, let the allocator propose moves as actions; (2) Forestry 1 is short of one heavy rig (#126 on contracts); (3) Farm 5 buyer lookup returns empty; (4) night routes judged from the sent route list.

## Start the Director in the in-app browser (every session)
1. `preview_start` name "history" (close the 403 tab it opens).
2. `preview_start` url https://polarlogix.de/en/imprint.
3. In that tab: `(0,eval)(await (await fetch('http://127.0.0.1:8765/resume',{credentials:'omit'})).text())`
4. Wait about 10 s, then `G().startDirector()`. History is restored by itself. No Windows autostart is needed: the Director only runs in this browser when Claude starts it.
The resume hands out the working tree's script, so keep it on the pushed commit.

## Slices
| Slice | Status | Commit |
|---|---|---|
| v0.35.0 Snapshot (passive /api capture, `__plaAdvisor.world()`) | done, local, not pushed | acd132d |
| v0.35.1 Gate (429 + page-change budget) | done, local, not pushed | 3a516d4 |
| v0.35.2 Rig signature + wrong-rig detection + swap plan (`__plaAdvisor.rigs()`) | done, local, not pushed | c967404 + swap plan commit after e722091 |
| v0.35.3 `rankDepots` (snapshot orders depots when fresh, `depotFirst` stays as fallback) | done, on main | see git log |
| v0.35.3b failure classes + next-depot retry | blocked: needs the real refusal texts from `__plaAdvisor.journal()` | - |
| v0.35.4 bus exclusion | done, on main; editor seen live, save not yet | see git log |
| v0.35.5 bus interval from fleet and lap time | done, on main; not yet seen live | see git log |
| v0.36.0 planner, observe mode (`__plaAdvisor.observe()`) | done, on main | see git log |
| v0.37.0 Director loop + `director` button (start fixers on findings, timeline wake) | done, on main; loads live, Director not yet run | see git log |
| Director run live Dec 19 18:11-18:36 (built-in browser, `tools/keep-running.js`): v0.37.1-3 fixed recurring; 8 of 9 night routes made | done | see git log |
| v0.38.0 recipe switching + 429 flood brake | done, on main; live Dec 19 18:46: Quarry 2 switched to sand; game does not offer milk on Farm 1 | f9c1a43 |
| v0.38.1 wait for data after reload; milk not haulable | done, on main; live Dec 19 | ff58aa5 |
| v0.38.2 open only what changed (skills, buildings, buyers, routes); depot-list retry | done, on main; live Dec 19 18:57: 11.0 % refused in the first 6 min with empty caches (before: 15.3 % over 30 min, 7.0 % over the last 10), not proven | 8688667 |
| v0.38.3 pacing, purchase ranking; live Dec 19 19:15: 15.5 % refused over 5.5 min (3.6 % in the 10 min before), pacing did not help; remaining refusals: tutorial, lessons (every page load), route vehicles | done, on main | a1d5ca8 |
| Fleet (Dec 19 19:10): 8 reserved trucks on no route released ("Use" is a radio group: All trips / Part of the day / Reserved); sold #11 (5,346), #30 (9,466.80), #14 (5,781); bought 1 heavy rig, 2 semi rigs, 7 Cityliner; freight slots full | done | - |
| v0.38.4 editor reuse, duplicate night routes; live Dec 19 19:27-19:43: 0 % refused in the first 4.4 min, 8.0 % over 15.7 min while 12 routes were created; night warnings empty; routes set for Farm 5, Forestry 3 and 4, Quarry 5 | done, on main | 75db938 |
| Dec 19 19:50 by hand: routes 67 and 73 changed for sand (concrete plant 3); #85 sold 7,042.50, semi #148 bought 14,500; Depot 7: buy 2 Cityliner when level 3 is done (~21:35) | done / pending 21:41 | - |
| v0.38.5 supply diagnosis (no source, no route, no pickup, crowded, waiting, overdue) and stall-end log | done, on main | d411544 |
| v0.38.6 supply repair (dedicated pickup, lap guard 1.7x/180 min) and slow-chain flag; editor repair not yet exercised live | done, on main | 555576a |
| v0.39.x capital executor stage 1 (vehicles for free slots, depot upgrades, bus assignment); not built: production upgrades, new buildings, relocating | done, on main | see git log |
| v0.40.1 placement check and automatic moves (move window = end of construction + 48 h; move refused while a truck is still on the deleted route's lap; goods planner held meanwhile). Not built: constructing new buildings | first move (farm 5) under way, Dec 19 21:02 | verify rebuild of its route |
| next: 429 source (Advisor/routes open every building page back to back: plan from the snapshot, open only buildings that need a change); then wrong-rig swap, milk rig | next | - |

Hashes of v0.35.0/v0.35.1 differ from the original patch (2c817c9, 908dea2): `git am` rewrote them; content is the same. Base: `main` = 14bb62a (v0.34.39).

## Standing decisions (user)
- Dec 19 2026: the user says the developer now allows full automation of the script and told me never to ask about it again. This supersedes the "not hyper-automated" wording in CLAUDE.md. Still blocked: passwords, coins, selling buildings, and `forbidden()` / `allowedBuy()` stay byte-identical. The v0.35.1 Gate stays as the request budget.
- Upgrades/builds by script: only v0.37.1, behind a new narrow predicate (docs/director.md).
- Push: the user pushed v0.35.0-0.35.2 to the branch and then gave the lead agent the decision about `main` (Dec 19): small tested slices go straight to `main`, alone, no tags. Splicing into Tampermonkey and live tests stay on the user's word.
- Work style: English only; one lead agent, at most one subagent (off by default); small tested slices; durable knowledge goes into repo docs, not chat. Do not edit `docs/roadmap.md` / `docs/game-knowledge.md` for Director work.

## Open
- Live health Dec 19 18:44 (v0.37.3): 429 answers 208 of 972 requests in 5 min, 0 in the last minute; 817 in the hour. v0.38.0 needs a push before the live Director can load it.
- Routes 70 and 73: what is wrong is not documented. Need `__plaAdvisor.rigs()` output from the user's browser (read only).
- Saved Dec 19: `docs/START-HERE.md` (historical project handoff, stale versions) and `docs/director-proposal-2026-12-19.md` (the full architecture proposal). The other six Project documents (spree how-to, building review, top-player research, knowledge base, production hubs, playbook) are either already in the repo (`docs/playbook-big-tasks.md`, `docs/locations.md`) or not needed yet; the export file stays with the user.
- Seeing the game live: the user's PC `DESKTOP-9V3FHBH`, folder `ClaudeCode`, is in the Remote Control list but reported `not_available` for cloud sessions (cause unknown: app version, hidden folder, or cloud commands not allowed). Retry `list_computer_folders` after the user updates the app or picks a normal folder.

**v0.48.0 (Dec 20):** history is backed up outside the browser (start `tools/history-server.js` with every session, see docs/director.md "History"). Trial route 121 (#126) is running, judged on evidence. Next slice: let planners read the ledger; shorten the 7-day wait on action results.

## v0.55.0 (Dec 21): phase 1, interruption safety (not deployed, Director stopped)
Operation records and backed-up limits, see docs/features.md "Interruption safety". 337 tests pass; no live interruption test.
Next (phase 2): reconcile open records at startup before any action (night coverage first), an observe-only start mode, then decide what may be completed automatically (missing trailer). Open gaps: record intent for night routes and bus lines is not needed (re-read each pass); vehicle/relocation records that stay open need `resolveOp`; detailed route/economic ledger is phase 3.

## v0.56.0 (Dec 21): phase 2, read-only startup reconciliation (not deployed, Director stopped)
See docs/features.md "Interruption safety". No live run yet. To verify live: what the panel line says after a load, whether the contract list is on screen at load, and that stop names in the page data match contract places.
Open decision for later: which `completed` / `intent` records may close by themselves.

## v0.56.1 (Dec 21): matching fixes, live checked read-only (Director stopped)
20 night contracts: 5 matched by business name, 14 by town only (unnamed sites), 1 without a route (Maple Ranch, Rodau → Lidl, Herne; the planner had logged "no truck time left"). 0 operation records, so the record classifications are still unproven live.
