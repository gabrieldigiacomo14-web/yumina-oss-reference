---
id: PRD-CONTINUE
title: Continuation plan (exact state and next steps)
status: live
updated: 2026-12-15
---

# Continuation plan

Branch: `claude/unwritten-age-autonomous` (the human-directed branch `claude/gallant-maxwell-nsgltl` is untouched). Authority: `01-vision/autonomous-handoff-directive-2026-12-15.md`.

## Done and committed

| Area | State | Where |
|---|---|---|
| Group B (time and resolution) | Decided: DEC-0005 to DEC-0012 | `07-production/session-1/group-b-decisions.md` |
| Foundations: metaphysics, time, life and death, simulation grammar, physical rule set v1 | Decided: DEC-0013 to DEC-0018 | `02-foundations/` |
| Magic system, Law of Exchange system | Decided (structure) | `04-systems/magic.md`, `law-of-exchange.md` |
| Emergent-world rules | Decided: DEC-0019 | `00-governance/decision-log.md` |
| UWE core v0.1 | Implemented, 15 tests pass | `uwe/` (`cd uwe && npm test`) |
| Experiment TE-11 | Run locally, passed | `06-technical/experiments/te-11-live-clock/README.md` |
| Build and sandbox tools | Working | `tools/` (`tools/setup.sh` once) |

## Interrupted work (two writing agents stopped when usage credits ran out)

| File | State |
|---|---|
| `03-world/world-bible.md`, `geography.md`, `history.md` | Written by the world agent; **not yet reviewed** against canon |
| `03-world/races.md`, `civilizations-and-cultures.md`, `languages-and-religions.md`, `ecology-and-bestiary.md` | Still stubs |
| `01-vision/core-loop.md`, `04-systems/character-progression.md` | Written by the systems agent; **not yet reviewed**; check the end of each file for truncation |
| `04-systems/` combat, items, knowledge, social, economy, institutions, law, world-simulation | Still stubs |

The briefs given to those agents are reproduced in `07-production/agent-briefs.md` so the work can be resumed exactly.

## Next steps, in order

1. **Review the five agent-written files** for consistency with `02-foundations/` and the decision log (names, dates, the 812 UA start year, Hollin and the Greyfen). Fix or mark sections.
2. **Finish the stubs** listed above, using the briefs. World files first for the starting region only; systems files for P0–P1 scope only.
3. **Build prototype P0** in `game/`:
   - a game layer on `uwe/src`: one map (the edge of Hollin and the Greyfen shore), terrain and fuel tables, a player with attributes and skills, 3–5 NPCs with schedules, items and inventory, one activity (a work shift), the Ember Hand working (Heat principle, cost with the unlikelihood multiplier), one Binding Bargain and one Trial as contracts, log lines for every event (AI off);
   - a React interface for the card (`useYumina()`): canvas map with interpolated movement, tap to move, a context menu, clock controls (stop, live, step, fast), character, inventory and exchange panels;
   - the Yumina adapter: state split into save domains by volatility (TE-11 conclusion 5), loaded from variables, saved with `api.patchVariables` about every 4 s, at once after a committed outcome, and when the page is hidden;
   - a build script that writes an importable card JSON (variables with `aiAccess: "none"`, `rootComponent.files` from `uwe/src` and `game/src`). Model the JSON on Yumina's `docs/world-spec/schema.md`; validate with Yumina's validator if it can be run locally.
   - tests in Node (game rules) and in the local sandbox (`tools/sandbox.mts`), with a screenshot.
4. **Prepare hosted tests for the director**: an importable P0 card plus step-by-step instructions for TE-01 (import and size), TE-02 (save traffic and limits), TE-03 (regenerate, revert and branch behaviour) and TE-07 (iPhone frame rate and touch). These need the director's Yumina account and phone.
5. **Engine follow-ups from TE-11:** a per-map position index (crowds), bounded batches and a worker for long leaps, a `live` save domain for positions and the clock.
6. Then P1 "The First Week" per `06-technical/architecture.md` §7: progression, combat (DEC-0007), four magic principles, all three exchanges, schedules, level of detail.

## Known gaps and risks

- Nothing has run on hosted Yumina or an iPhone.
- Safari's JavaScript engine is untested for determinism (integer-only arithmetic is the safeguard).
- The card JSON format has been read in the documentation but no card has been built yet.
- Numbers everywhere are placeholders awaiting playtests.
- `06-technical/architecture.md` still describes Zod and a fixed cadence in places; DEC-0005 and DEC-0021 supersede those lines.
