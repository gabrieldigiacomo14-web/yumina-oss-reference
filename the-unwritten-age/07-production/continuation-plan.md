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
3. ~~Build prototype P0~~ **Done.** `game/` holds the rules (`src/rules.ts`, `src/data.ts`), the save adapter (`src/store.ts`), the phone interface (`src/index.tsx`), the card builder (`build.mts`) and a sandbox play-through (`run-sandbox.mts`). Results: 6/6 rule tests; card is 85 KB and passes Yumina's `worldDefinitionSchema` (checked against a scratch copy of `packages/engine/src`); in the local sandbox the interface mounts with real React, walking, Ember Hand, rest and the sheet work, saves are ~15 KB at most, and a second run started from the saved variables resumes at the same clock time. Local sandbox only — not hosted Yumina, not iPhone. Not yet exercised in the sandbox: the forge shift panel, the Leaning Stone panels, a spreading fire (all covered by rule tests in Node).
4. ~~Prepare hosted tests~~ **Done:** `07-production/hosted-tests/README.md` with the importable card. **Waiting on the director**; do not wait for it — continue.
5. **Engine follow-ups from TE-11:** a per-map position index (crowds), bounded batches and a worker for long leaps, a `live` save domain for positions and the clock.
6. Then P1 "The First Week" per `06-technical/architecture.md` §7: progression, combat (DEC-0007), four magic principles, all three exchanges, schedules, level of detail.

## Known gaps and risks

- Nothing has run on hosted Yumina or an iPhone.
- Safari's JavaScript engine is untested for determinism (integer-only arithmetic is the safeguard).
- The card JSON format has been read in the documentation but no card has been built yet.
- Numbers everywhere are placeholders awaiting playtests.
- `06-technical/architecture.md` still describes Zod and a fixed cadence in places; DEC-0005 and DEC-0021 supersede those lines.
