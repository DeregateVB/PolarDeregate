# Changelog

## 0.2.1 - 2026-12-12
- Panel title shows the version from one constant (test checks it equals @version). Loans allowed in CLAUDE.md.

## 0.2.0 - 2026-12-12
- Parsers moved into one pure `PARSE` block (offer row, Calculation block, picker summary, condition) with unit tests and fixtures.
- Self-check button; script stops (and turns auto off) if offer rows can't be parsed.
- Picker fix: wait for "N pallets of N pallets" and a ticked truck before dispatching (v0.1.0 stopped at the picker once).
- Docs: README, CLAUDE.md, game knowledge, roadmap.

## 0.1.0 - 2026-12-12
- First version: offer ranking by profit per truck-minute, deep scan, accept + dispatch, optional slow auto mode.
