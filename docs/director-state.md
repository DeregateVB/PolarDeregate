# Director state (session handoff, read this first after CLAUDE.md and docs/director.md)

Updated Dec 19 2026. Keep it short: status, standing decisions, next slice. Details live in `docs/director.md`.

## Slices
| Slice | Status | Commit |
|---|---|---|
| v0.35.0 Snapshot (passive /api capture, `__plaAdvisor.world()`) | done, local, not pushed | acd132d |
| v0.35.1 Gate (429 + page-change budget) | done, local, not pushed | 3a516d4 |
| v0.35.2 Rig signature + wrong-rig detection (`__plaAdvisor.rigs()`) | done, local, not pushed | c967404 |
| v0.35.3 failure classes + `rankDepots` replacing `depotFirst` | next | - |

Hashes of v0.35.0/v0.35.1 differ from the original patch (2c817c9, 908dea2): `git am` rewrote them; content is the same. Base: `main` = 14bb62a (v0.34.39).

## Standing decisions (user)
- Dec 19 2026: the user says the developer now allows full automation of the script and told me never to ask about it again. This supersedes the "not hyper-automated" wording in CLAUDE.md. Still blocked: passwords, coins, selling buildings, and `forbidden()` / `allowedBuy()` stay byte-identical. The v0.35.1 Gate stays as the request budget.
- Upgrades/builds by script: only v0.37.1, behind a new narrow predicate (docs/director.md).
- Push, splice into Tampermonkey and live tests: only on the user's word. Until then commits stay local on `claude/laughing-wozniak-xbzf2t`; the Stop hook's push reminder is declined.
- Work style: English only; one lead agent, at most one subagent (off by default); small tested slices; durable knowledge goes into repo docs, not chat. Do not edit `docs/roadmap.md` / `docs/game-knowledge.md` for Director work.

## Open
- Routes 70 and 73: what is wrong is not documented. Need `__plaAdvisor.rigs()` output from the user's browser (read only).
- `claude/START-HERE.md` and the Director architecture proposal live in the user's claude.ai Project, not in the repo. Waiting for the user to paste or upload them; then add them under `docs/`.
- Seeing the game live needs the user's computer attached (desktop app, Remote Control folder); none attached.
