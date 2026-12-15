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

None yet. The first entries are expected from Design Session 1.
