---
id: GOV-DECISIONS
title: Decision log
status: decision
version: 0.1
---

# Decision log

Entries are never deleted. A changed decision is marked `superseded` and links to its replacement.

Format:

```
## DEC-0000 — Title
- Status: decision | superseded by DEC-xxxx
- Date: YYYY-MM-DD
- Decided by: director
- Decision:
- Alternatives considered:
- Reason:
- Affects: [document IDs]
```

## Established directions from Master Directive v0.1 (2026-12-15)

These are the director's stated directions. They are recorded as `direction`, not as specified decisions.

| ID | Direction |
|---|---|
| DIR-01 | Original open-world fantasy sandbox RPG; Yumina first, standalone possible later |
| DIR-02 | Five pillars: The Unwritten Path, The Laws of Creation, The Price of Ascension, The Age of Founders, The World Beneath |
| DIR-03 | Law of Exchange with Temporal Borrowing, Trials of Ascension and Binding Bargains; combined exchanges allowed |
| DIR-04 | Exchange terms are disclosed before acceptance; exchanges are optional; traditional progression stays viable; consequences persist |
| DIR-05 | No mandatory class; classes describe what a character has become |
| DIR-06 | The engine owns all mechanical state; the AI narrates and never changes it through narration |
| DIR-07 | The world exists before the player and develops on its own; the player is not a chosen one |
| DIR-08 | Mobile-first, with visual interfaces beyond a chat window |
| DIR-09 | Inspirations are mechanical references only; all fictional expression is original |
| DIR-10 | No coding until the design foundation is approved |

## Directions approved in the Continuation Directive (2026-12-15)

Approved in general by the director. Individual recommendations, numbers and metaphysical explanations inside them are **not** finalized by this approval.

| ID | Direction |
|---|---|
| DIR-11 | Seven-volume documentation structure and governance system |
| DIR-12 | Mechanical rules separated from content catalogs |
| DIR-13 | A simulation grammar will be established |
| DIR-14 | Explicit resolution and time models will be developed |
| DIR-15 | AI narration separated from mechanical authority; Act → Resolve → Commit → Narrate; outcomes stay valid if AI fails, is regenerated or interrupted |
| DIR-16 | Platform-independent TypeScript simulation core, with a platform adapter for Yumina |
| DIR-17 | Local, regional and global simulation layers |
| DIR-18 | Decision logs, source references and unresolved-question registers are maintained |
| DIR-19 | Important mechanics are tested before full-scale implementation |
| DIR-20 | A reusable RPG simulation framework is a long-term objective; The Unwritten Age is its flagship; it is built incrementally with the game, not in advance |
| DIR-21 | Routine movement, inventory, training, crafting and combat must not require paid AI calls |
| DIR-22 | All three exchanges remain optional; full progression without supernatural exchanges stays possible |
| DIR-23 | Prototype ladder proposed: P0 Technical Sandbox → P1 The First Week → P2 The First Year (names and scopes still proposals) |
| DIR-24 | Yumina's upstream files are never modified; the four related repositories are not changed without approval |

## Architectural directions approved in the Architecture Review (2026-12-15)

Working direction, subject to validation. Implementation details, numbers, individual ADRs and world laws are **not** finalized by this approval.

| ID | Direction |
|---|---|
| DIR-25 | Portable, platform-independent TypeScript simulation core; dedicated Yumina adapter; six-layer model |
| DIR-26 | Separation of simulation, presentation, narrative, game-specific rules and world content |
| DIR-27 | Reuse Yumina's infrastructure where appropriate; build specialized simulation where it is insufficient |
| DIR-28 | Shared foundations: entities, effects, contracts, quantities, scheduling, events, validation, persistence |
| DIR-29 | Deterministic mechanical authority with controlled randomness; Act → Resolve → Commit → Narrate |
| DIR-30 | Data-driven content catalogs; versioned saves and migrations |
| DIR-31 | Hosted Yumina is the initial deployment target; the standalone path is preserved |
| DIR-32 | **UWE — Universal World Engine** is the provisional name of the reusable framework (moving it to its repository is not yet authorized) |
| DIR-33 | The simulation grammar is investigated; it supports declarative rules and specialized algorithms where justified |
| DIR-34 | The canonical world size is not the save size; saves store stable IDs and meaningful changes; 1 MB is an initial engineering target only |
| DIR-35 | PixiJS is a leading rendering candidate; HD-2D, 2.5D and isometric 3D remain possible; rendering and art direction are not finalized |
| DIR-36 | Gameplay must be substantially interactive: exploration, combat, magic, experimentation, progression, discovery, ordinary life and institutions are all meaningful play; not a chatbot and not only management menus |
| DIR-37 | Consequences of exchanges are not assumed to be commitments or promises |
| DIR-38 | Progressive research: reference repositories are investigated when their systems are designed |

## Decisions

Each entry is approved by the director. "Notes" record limits on what was approved; proposed amendments stay in the open-questions register until approved.

### DEC-0001 — World authorship: four layers (Session 1, A1, 2026-12-15)
- **Decision:** Layered canon with designated variation, organized in four layers:
  1. **Fundamental canon:** laws of reality, metaphysics, magic, cosmology and other objective truths.
  2. **Established world:** continents, major civilizations, races, historical events, foundational lore.
  3. **Variable world content:** selected minor NPCs, resource distributions, creature populations, dungeon interiors and local circumstances, generated within established rules.
  4. **Emergent history:** political, economic, ecological, institutional and personal developments that arise during each playthrough through interacting simulation systems.
- **Principle:** "The world's past is established. Its future remains unwritten." Different players may experience different wars, discoveries, political developments, institutional growth and historical events.
- **Notes:** the content of layers 1 and 2 (what mana is, what futures are, why the age is unwritten) is not decided. Proposed follow-ups Q-0033 to Q-0035 are not adopted. Review: `07-production/session-1/group-a-review.md`.
- **Supersedes:** Q-0001.

### DEC-0002 — Player interaction: mixed-control interactive RPG (Session 1, A2, 2026-12-15)
- **Decision (direction):** direct character control and visual exploration in local environments; regional and world-map travel; structured gameplay actions; optional free-text interaction; AI dialogue where appropriate; specialized interfaces for combat, magic, inventory, progression, research and institutional management. The game must feel like an interactive RPG, not a chatbot or a management interface.
- **Explicitly not decided:** step-by-step movement, turn-based combat, fixed time slots, and the movement and combat architecture. All systems use one common game clock; activities have durations; time slots may serve schedules. These are investigated in Group B.
- **Supersedes:** Q-0024 (direction); Q-0002 and Q-0003 remain open.

### DEC-0003 — Tone (Session 1, A3, 2026-12-15)
- **Decision:** serious, immersive, mature high fantasy, without requiring explicit sexual content or gratuitous violence. The world supports war, political intrigue, religion, philosophy, moral conflict, suffering, relationships, family life, friendship, exploration, celebration and peaceful accomplishment, with emotional and cultural variety rather than relentless darkness.
- **Notes:** platform content restrictions are verified separately (Q-0037).
- **Supersedes:** Q-0013.

### DEC-0004 — Saving and reloading (Session 1, A4, 2026-12-15)
- **Decision:** ordinary saving and reloading are allowed. Benefits and consequences are always restored together. Repeating an identical action from an identical game state should generally produce a reproducible outcome through controlled randomness; changing preparation, approach, equipment or other relevant circumstances may produce a different result. An optional honour or Ironman mode may be investigated later. No unnecessary restrictions on ordinary single-player saving.
- **Notes:** what counts as "identical", the waiting and irrelevant-change exploits, and AI-judged outcomes are treated in Group B (B5, B6). No anti-reload restriction is built.
- **Supersedes:** Q-0012.

### Not decided in Group A
- **A5, childhood:** open by the director's decision (Q-0005).

