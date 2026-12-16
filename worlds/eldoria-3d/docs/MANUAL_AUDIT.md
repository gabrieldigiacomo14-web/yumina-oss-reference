# Audit against the development manual (16 December 2026)

[GAME_DEVELOPMENT_MANUAL.md](../GAME_DEVELOPMENT_MANUAL.md) was added to this folder on 16 December 2026. Its Appendix B says
what to do in a project that already exists: do not restart; audit the project against all 38 steps with real evidence; name
the unresolved gates; and use the result to pick the earliest unresolved high-impact risk. This is that audit.

It changes no design, scope or code. Where a step needs a decision, it says whose decision it is.

## How to read it

**Status** uses the manual's own words (section 3.4): Planned, Researching, Designed, Prototyped, Implemented, Integrated,
Technically verified, Experience validated, Release ready. "Missing" means no evidence exists.

**Evidence** is one of four kinds, never mixed:

| Kind | What it is | What it cannot show |
|---|---|---|
| **Harness** | Headless Chromium, software WebGL, with shims that imitate Yumina's sandbox (`tools/browser-test.mjs`) | The real sandbox, a GPU, a phone, a person's judgement |
| **Hosted Yumina** | The card run in Yumina's own player through the connector's `screenshot_ui` | A GPU, landscape phones, reloads, minutes of play |
| **Device** | A person playing on a physical iPhone | — |
| **Self-hosted Yumina** | A local Yumina server running the card | Not set up; nothing has been run this way |

**No evidence of the Device kind exists for anything in this project.** No human playtest is recorded in this repository.

## Summary

| Phase | State | What holds it open |
|---|---|---|
| I. Concept and discovery | Decided in practice, not written down | No concept, experience statement, pillars or scope document. These are the creator's to state |
| II. Research and pre-production | Technology and platform research are strong; game and mechanic research are thin | No reference-game catalog; no risk register until this audit |
| III. Prototyping and validation | A complete playable loop exists | **The gate is not passed: no playtest by a person, on any device, is recorded** |
| IV. Vertical slice | Aurelia City serves as the visual slice | No slice specification, no feasibility review, no recorded creator approval |
| V. Full production | Most essential systems are implemented and technically verified in the harness | Entered before gates III and IV were passed. No tutorial, no accessibility options, creatures and six realms' architecture are procedural placeholders |
| VI. Alpha, beta, refinement | Not reached | Needs a release scope to be complete against |
| VII. Release preparation | Not reached | The card is published on Yumina with "Beta" in its name. By the manual's definition the beta gate is not evidenced |
| VIII. Post-release | Not applicable yet | — |

The project went from an existing text RPG straight into production code. The engineering evidence is extensive. The
experience evidence is close to none.

## Phase I — Concept and discovery

| Step | Status | Evidence | Gap |
|---|---|---|---|
| 1. Game concept | Implemented, not documented as such | README's opening paragraph states the premise, role and activities. The setting is the original world's lorebook (155 entries in `dist/eldoria-3d.json`) | No one-page concept. Intended audience and "why this game" are not written anywhere |
| 2. Player experience | Missing | — | No statement of what the player should feel. Features cannot be judged against it |
| 3. Design pillars | Missing as pillars | AGENTS.md "Preserve" lists design locks: seven realms, canonical geography, 3d6, real-time exploration with turn-based combat, mobile landscape controls, save compatibility | Locks say what must not change. They do not say what the game is for, or how to tell whether a feature serves it |
| 4. Format and platform | Designed and implemented | README and AGENTS.md: third-person 3D RPG, semi-realistic dark fantasy, real-time exploration, turn-based combat, hosted in Yumina, phone landscape first with desktop and portrait | Not in one specification. Sufficient as it is |
| 5. Preliminary scope | Missing | README's Status table lists what is not implemented | Nothing classifies features as essential, important, optional, future or excluded. There is no definition of the first complete release |

**Whose decision:** the creator's (manual section 4.4). A draft can be written from the existing material for the creator
to correct, but it must not be invented and then treated as approved.

## Phase II — Research and pre-production

| Step | Status | Evidence | Gap |
|---|---|---|---|
| 6. Comparable games | Researching | Baldur's Gate 3 is named as the benchmark for combat structure and visual quality (README) | No catalog. No recorded observations of any reference game, and none of unsuccessful ones |
| 7. Mechanic analysis | Designed, for combat | README "Tactical combat": inputs, turn economy, resolution rules, AI behaviours. The rules are Eldoria's own 3d6 system; no D&D rules or proprietary code were taken | Not written as mechanic analyses. Exploration, dialogue hand-off and progression have no equivalent |
| 8. Technologies | Technically verified | `docs/research/`: an 18-repository source audit, integration candidates, graphics techniques, `docs/oss-evaluation.md`. Licence rules in AGENTS.md | — |
| 9. Target platform | Verified for Yumina; **unverified for the device** | Yumina's runtime read in source (AGENTS.md "Yumina runtime facts", `docs/research/ASSET_ARCHITECTURE.md` section 1). Hosted Yumina run: `docs/YUMINA_VALIDATION.md` | iPhone memory limits, real safe areas, interruptions and suspension, audio start, thermal behaviour: none measured |
| 10. Documentation | Partly | See the mapping below | Vision, pillars, scope, roadmap, acceptance criteria, playtest reports and a changelog do not exist |
| 11. Risks | Prototyped | `docs/research/INTEGRATION_CANDIDATES.md` ranked production-correctness faults first ("P0") and they were fixed in milestone Y1 | No risk register. One is given at the end of this audit |

### Step 10: the manual's files and what exists

| Manual file | Exists as | State |
|---|---|---|
| VISION.md, DESIGN_PILLARS.md | — | Missing (creator's decision) |
| GAME_DESIGN.md | README "What is in the game" and "Tactical combat"; the world's own rule entries | Present, spread out |
| REFERENCES.md | `docs/research/REFERENCE_REPOSITORIES.md` and the audit beside it | Present for code, missing for games |
| TECHNICAL_DESIGN.md | README "World geometry", "Character model pipeline"; `docs/research/ASSET_ARCHITECTURE.md` | Present |
| PLATFORM.md | AGENTS.md "Yumina runtime facts"; `docs/YUMINA_VALIDATION.md` | Present |
| ART_DIRECTION.md | README "Graphics milestone: Aurelia City" | Present as a milestone record, not as a standard |
| UI_UX.md | README "Mobile layout" and the HUD paragraph | Partial |
| CONTENT_PLAN.md, ROADMAP.md, ACCEPTANCE_CRITERIA.md | Milestone tables in `docs/research/INTEGRATION_CANDIDATES.md` | Partial; no release-level plan |
| TESTING.md | README "Building" and "Browser test harness"; AGENTS.md "Working conventions" | Present |
| PLAYTEST_REPORTS.md | — | Missing: no playtest has been recorded |
| DECISIONS.md | AGENTS.md records the binding ones with reasons | Partial |
| KNOWN_ISSUES.md | README Status table; `docs/YUMINA_VALIDATION.md` section 6 | Partial |
| CHANGELOG.md | Git history (34 commits to this folder since October 2026) | Not kept as a file |
| AGENTS.md | `AGENTS.md` | Present |

The manual asks for documentation "proportional to the project". Splitting the existing files into seventeen would add
no information. The missing ones are the ones worth writing.

## Phase III — Prototyping and gameplay validation

| Step | Status | Evidence | Gap |
|---|---|---|---|
| 12. Gameplay loop | Integrated | Explore, meet a hostile, fight in turns, harvest, gain XP and skill progress, return to the GM for trade, quests and training (README) | No loop specification with timescales. Whether the loop is engaging has not been observed |
| 13. Low-fidelity prototypes | Not done, and not recoverable | The project converted an existing text RPG directly into the 3D client | Not worth doing after the fact (Appendix B: do not restart). Future uncertain mechanics should get one |
| 14. Controls, camera, interaction | Technically verified (Harness); partly seen in Hosted Yumina | Harness scenarios `movement`, `touch-gestures`, `landscape-layout`, `camera`, `spawn`. Hosted Yumina: WASD, camera drag, joystick and swipe in portrait | Comfort, reach and obstruction on a real phone: no evidence. Landscape not seen in Hosted Yumina |
| 15. Game feel | Implemented | Hit-stop, camera shake, impact frames on clips, camera easing (README "Animation and effects") | Never evaluated by a person. The tunable values are not listed anywhere |
| 16. First playable | Integrated (Harness); partly in Hosted Yumina | Harness covers creation, exploration, combat, loot and reload. Hosted Yumina covers creation, the opening GM turn and exploration | Combat and persistence have not been seen in Hosted Yumina |
| 17. Playtesting | **Missing** | — | No playtest by anyone is recorded. Not by the creator, not by representative players |

**Phase III gate: not passed.** Four of its five conditions can be argued from harness evidence. The fourth,
"representative playtesting supports the intended experience", has none, and the intended experience (step 2) is not
written down to test against.

## Phase IV — Vertical slice

| Step | Status | Evidence | Gap |
|---|---|---|---|
| 18. Define the slice | Implemented without a specification | README: Aurelia City is "a playable slice" for the visual direction | No quality targets for controls, audio, performance or persistence. A triangle budget now exists (`perf` scenario) |
| 19. Produce the slice | Integrated (Harness) | Aurelia City with the realistic humanoid, generated surfaces, lighting, stalls, crowd detail, camera collision. Pipelines exist: `tools/character/`, the asset manifest and store | Creatures are procedural. Accessibility is absent. Not at release quality by the README's own table |
| 20. Feasibility | Missing | — | No second content unit at Aurelia's standard (the other six realms keep "unchanged procedural geometry"). No estimate of the work to finish. No recorded creator approval of the slice |

**Phase IV gate: not passed.**

## Phase V — Full production

Production work was done before gates III and IV. Its technical state is good; this table records it without implying
the earlier gates are met.

| Step | Status | Evidence | Gap |
|---|---|---|---|
| 21. Architecture | Technically verified | 31 source files in `src/`, by responsibility (world generation, terrain, settlements, rig, assets, combat, AI, HUD and so on); one build (`tools/check.mjs`, `tools/build.mjs`); authoritative state in Yumina variables, with the "3D Client Contract" entry telling the GM what the client already applied; diagnostics panel | Tests are run by hand in a session. Nothing runs them automatically on a commit |
| 22. Player and gameplay systems | Technically verified (Harness) | Spells, items, techniques, party, progression: browser scenarios and `tools/unit.mjs` (122 checks) | README lists what is simplified or absent: counterspell, concentration, summon duration. Whether they are essential waits on a scope (step 5) |
| 23. World and level systems | Technically verified (Harness) | Deterministic generation from canonical coordinates; `tools/world-test.mjs` (14 checks), `world` and `layout` scenarios; 85 canonical places | The manual asks that a generated world be judged for gameplay quality, not only for valid generation. That has not been done. The empty central square found on 16 December is an example of what only looking finds |
| 24. NPCs, AI, simulation | Integrated | Enemy AI (kiting, flanking, fleeing), wandering townsfolk, persistent monster populations. Narration follows authoritative state through the contract entry | The intended simulation depth is not defined. Whether GM narration ever contradicts client state has not been tested in Hosted Yumina |
| 25. Interface and experience | Technically verified (Harness); partly Hosted Yumina | Desktop, portrait and landscape layouts; safe-area handling; `landscape-layout` (six phone sizes), `creator-layout` | **No tutorial or first-time guidance. No accessibility options** (text size, contrast, reduced motion, control remapping). Settings has Graphics, Game Master, Sound and Controls only. Nothing verified on a device |
| 26. Art, animation, audio | Mixed | Humanoids: CC0 MakeHuman-based model, licence recorded in `assets/manifest.json`. Surfaces: generated at runtime. Audio: 47 tracks and 21 conditional music rules carried over from the original world | Creatures and six realms' buildings are procedural placeholders. **The origin and licence of the 47 audio tracks are not recorded in this folder.** No in-world positional sound |
| 27. Narrative and content | Integrated | The original lorebook, bestiary, trainers and gazetteer drive the 3D world | No content plan. Quests exist only through the GM |
| 28. Persistence, continuous verification | Technically verified (Harness) | `persistence` scenario; battle snapshots; flush on page hide; context-loss recovery | No migration test from an older save. Not seen in Hosted Yumina or on a device. No automated run on commit |

## Phases VI to VIII

Not reached. Alpha and beta are defined against a release scope, and there is none (step 5). Two notes:

- **Optimisation (step 33)** says to profile the actual game first. The only profile so far is triangle and draw-call
  counts in software rendering. They led to a real saving (a Low-tier frame went from 1.05 million triangles to
  371,000–539,000), but no frame time from any real GPU exists.
- **The published card's name says "Beta".** The label is the creator's to choose. By the manual's definition, beta means
  content complete with required placeholders replaced, which the evidence does not yet support.

## Section 3 benchmarks, as they stand

| Benchmark | State |
|---|---|
| All automated scenarios pass | See the README Status table for the current count (Harness) |
| Zero known critical or major defects | None known in the harness. Unknown in Hosted Yumina for combat and persistence. Unknown on a device |
| Save and load scenarios pass | Harness: yes. Elsewhere: not run |
| No inaccessible essential controls | Harness emulation at six phone sizes: yes. Device: not run |
| Sustained 30 fps | **Not measured anywhere real** |
| No progressive memory or performance loss in long sessions | **Not measured**. The asset store's accounts are tested; a 15-minute session on a phone is not |
| Players understand controls without help | **Not tested with anyone** |

## Risk register

Ordered by how early in the manual the gap sits, then by impact.

| # | Risk | Likelihood | Impact | What resolves it | Who |
|---|---|---|---|---|---|
| 1 | The game runs poorly, overheats or is reloaded by Safari on an iPhone | Unknown; the Low-tier frame was three times heavier than intended until this week | High: the target platform | The checklist in `docs/YUMINA_VALIDATION.md` section 5, with diagnostics reports | Creator, on the device |
| 2 | The loop is not enjoyable, or touch controls are uncomfortable, and more features hide it | Unknown: never observed | High | A recorded play session against a written experience statement | Creator; then other players |
| 3 | There is no agreed first release, so work has no finish line and polish competes with essentials | High: already the case | High | Steps 2, 3 and 5 written and approved | Creator decides; a draft can be prepared |
| 4 | Combat or saving behaves differently in Hosted Yumina than in the harness | Low to medium: the harness imitates the sandbox, and creation and exploration matched | High: data loss is P0 | A manual pass in Yumina after re-import (checklist 5.5 and 5.6) | Creator, or an agent on a draft card |
| 5 | Audio tracks without recorded licences | Unknown | Medium at release | List each track's source and licence | Creator knows the sources |
| 6 | New players cannot work out what to do | Medium: there is no tutorial | Medium | A first-time guidance design, then a playtest | Design decision, then implementation |
| 7 | Six realms and all creatures stay at placeholder quality | Certain without an asset plan | Medium, depends on scope | Scope (step 5) decides how much of the continent the first release shows at full quality | Creator |

## What this means for the order of work

The manual says the next activities should address the principal uncertainties, not the easiest or most impressive
features (step 11), and not to substitute more implementation for evaluation (section 2.2).

1. **Evaluation on the device comes first.** It is the earliest unresolved gate with the highest impact, and it only
   needs the re-imported build and the checklist.
2. **Writing down the experience, pillars and first-release scope comes next.** Without them nothing later can be called
   complete.
3. **Implementation that was already asked for** (character identity, the asset system) can go on meanwhile, because it
   does not depend on the answers. Under the manual it counts as pipeline validation: a second kind of content through
   the asset store (step 20). It should not grow into new systems until gates III and IV have evidence.

Nothing here authorises a change of scope. Items 1 and 2 are the creator's.
