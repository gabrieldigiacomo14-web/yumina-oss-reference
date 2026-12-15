---
id: PRD-CONTINUE
title: Continuation plan (exact state and next steps)
status: live
updated: 2026-12-15
---

# Continuation plan

Branch: `claude/unwritten-age-autonomous` (the human-directed branch `claude/gallant-maxwell-nsgltl` is untouched). Authority: `01-vision/autonomous-handoff-directive-2026-12-15.md`.

## Done and committed

- **All design documents in `02-foundations/`, `03-world/` and `04-systems/` are written** (status "decision (delegated)"). None is a stub.
- **Prototype P0** is built and tested locally; importable card and director instructions in `07-production/hosted-tests/`.

| Area | State | Where |
|---|---|---|
| Group B (time and resolution) | Decided: DEC-0005 to DEC-0012 | `07-production/session-1/group-b-decisions.md` |
| Foundations: metaphysics, time, life and death, simulation grammar, physical rule set v1 | Decided: DEC-0013 to DEC-0018 | `02-foundations/` |
| Magic system, Law of Exchange system | Decided (structure) | `04-systems/magic.md`, `law-of-exchange.md` |
| Emergent-world rules | Decided: DEC-0019 | `00-governance/decision-log.md` |
| UWE core v0.1 | Implemented, 15 tests pass | `uwe/` (`cd uwe && npm test`) |
| Experiment TE-11 | Run locally, passed | `06-technical/experiments/te-11-live-clock/README.md` |
| Build and sandbox tools | Working | `tools/` (`tools/setup.sh` once) |

## Next steps, in order

1. **Engine follow-ups from TE-11** (`uwe/`): a per-map position index (occupant lookup is O(N)); leaps in bounded batches with a progress callback; a separate `live` save domain for positions and the clock so the frequent save stays small. Keep all 15 tests passing; add tests for each.
2. **Prototype P1, "The First Week"** in `game/`, built in this order, each step with Node tests and a sandbox run:
   1. Needs (nourishment, fatigue, spirits, warmth) and the learning formula of `character-progression.md` §4 replacing P0's simple practice counter.
   2. Items as form + materials + quality + condition (`items-materials-crafting.md`), carrying, clothing warmth and wet; the forge shift as a full crafting activity.
   3. Money and a ten-good market with stock-based prices and a sixth-day market (`economy-and-professions.md` §2); food and lodging.
   4. About 20 people with traits, schedules, five relationship dimensions, remembered deeds, and the ask / tell / request / offer conversation with the persuasion check (`social-systems.md`).
   5. The encounter clock and combat of `combat-and-interaction.md` (fen boar, wolf, one human); target: the worked example's outcome distribution within ±5 points over 1,000 keyed repeats.
   6. Four magic principles (Heat, Flow, Light, Life) with the cost formula; all three exchanges at the Leaning Stone.
   7. The daily regional event for one region (weather, market, health) and the L0/L1 split with deterministic household expansion (`world-simulation.md` §3).
   8. Facts with stages and the journal (`knowledge-and-discovery.md`).
   - A larger map (Hollin, Withy End, the fen edge) and the people named in `civilizations-and-cultures.md` §10.
3. **When the director reports hosted results** (`07-production/hosted-tests/README.md`): record them in `06-technical/experiments.md` (TE-01, TE-02, TE-03, TE-07) and adjust save cadence and size budgets.
4. **Housekeeping:** update `06-technical/architecture.md` where DEC-0005 and DEC-0021 supersede it; give `01-vision/` a short pitch that reflects the finished design documents.
5. **P2** per `world-simulation.md`, `institutions.md` and `law-crime-authority.md` prototype scopes: three to five regions, offices and succession, news, event rules, carriers, the three-routes check, and the first headless stability run.

## Known gaps and risks

- Nothing has run on hosted Yumina or an iPhone.
- Safari's JavaScript engine is untested for determinism (integer-only arithmetic is the safeguard).
- The P0 card passes Yumina's schema from source and mounts in the local sandbox, but has not been imported into hosted Yumina. The greeting entry's placement and the narrator entry are untested with a real model.
- In the sandbox play-through the forge shift, the Leaning Stone panels and a spreading fire were not driven through the interface (they are covered by rule tests).
- The twelve documents written in autonomous session 2 have had no second review; cross-document numbers (prices, populations, ages) need one consistency pass.
- Numbers everywhere are placeholders awaiting playtests.
- `06-technical/architecture.md` still describes Zod and a fixed cadence in places; DEC-0005 and DEC-0021 supersede those lines.
