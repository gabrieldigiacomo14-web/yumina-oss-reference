---
id: TEC-ARCH
title: Technical architecture and the reusable RPG simulation framework
status: proposal
version: 0.1
depends_on: [TEC-AUDIT, TEC-CAPS, TEC-RENDER, TEC-REPOS]
affects: [all systems]
---

# Technical architecture and the reusable RPG simulation framework

> **Status on 2026-12-15 (autonomous session 2).** This document was written before the engine existed. Where it differs from the list below, the list is correct and the code in `uwe/` and `game/` is the reference.
>
> | This document says | What was decided and built |
> |---|---|
> | Schemas declared with Zod | **No runtime dependencies** (DEC-0021). Plain TypeScript types; commands validate themselves; state is plain JSON. Zod stays out of the card to keep it small and auditable |
> | A clock with fixed cadences per tier | **One event-scheduled integer clock** (DEC-0005): 1 tick = 0.1 game second, a queue of dated events in state, recurring events for the daily and monthly tiers. No fixed step |
> | PixiJS map and combat views | **Canvas 2D** in the prototypes. A larger renderer is decided only after the hosted import test (TE-01) and the iPhone test (TE-07) |
> | Framework and game layers as packages | Two folders: `uwe/` (framework: clock, commands, resolution, space, environment, effects, contracts) and `game/` (The Unwritten Age: data, rules, character, market, combat, encounters, people, interface, card builder) (DEC-0022) |
> | Saves as one state object | **Save domains**: each top-level part of the world is its own card variable and only changed ones are sent (`game/src/store.ts`). Measured in the local sandbox: 15–16 KB for the largest save of the current prototype |
> | AI proposes, engine validates | Unchanged in intent, simpler in practice so far: the narrator reads one engine-written summary variable and has no write access to anything (DEC-0012) |

Nothing here is implemented. It is the proposed shape, to be validated by the experiments in [`experiments.md`](experiments.md) and decided through the ADRs in [`adr/`](adr/).

The framework's provisional name is **UWE — Universal World Engine** (director, 2026-12-15). Moving it into the `UWE-universal-world-engine` repository is not yet authorized.

## 1. The six layers

```
┌──────────────────────────────────────────────────────────────────────────┐
│ 6  PRESENTATION   React screens · PixiJS map/combat views · text & audio │  game-owned (uses framework UI kit later)
├──────────────────────────────────────────────────────────────────────────┤
│ 5  CONTENT        catalogs (data) · lore · art · audio · localisation    │  game-owned, proprietary
├──────────────────────────────────────────────────────────────────────────┤
│ 4  GAME RULES     The Unwritten Age: magic grammar · Law of Exchange     │  game-owned, proprietary
│                   specifics · races · cosmology-driven rules             │
├──────────────────────────────────────────────────────────────────────────┤
│ 3  ADAPTERS       Yumina adapter (card) · later: standalone adapter      │  framework-owned
├──────────────────────────────────────────────────────────────────────────┤
│ 2  FRAMEWORK      core foundations + genre-neutral modules               │  framework-owned, reusable
├──────────────────────────────────────────────────────────────────────────┤
│ 1  YUMINA         engine (Apache) · app & server (AGPL) · hosted service │  third party, never modified
└──────────────────────────────────────────────────────────────────────────┘
```

Dependency rule: each layer may use only the layers below it, **except** that the framework (2) never depends on Yumina (1). Only the adapter (3) talks to Yumina. The framework never imports React, PixiJS, Yumina, or anything about The Unwritten Age's fiction.

## 2. What we take from Yumina, extend, supplement or replace

| Need | Decision | Yumina part |
|---|---|---|
| Card packaging, schema, validation | **Reuse** | `engine/world/schema.ts`, `validation/world-validator.ts` (Apache) |
| Narration turn, prompt assembly, lore matching | **Reuse** (hosted: through the platform; standalone: engine `runTurn`) | engine runtime (Apache) |
| Narration memory over long play | **Reuse** | engine `memory/` (Apache) |
| Validated AI judgments (persuasion, NPC intent) | **Reuse** `callAi` workers on hosted; equivalent schema-checked call standalone | card AI workers |
| Saving, checkpoints, branching | **Reuse** as the storage envelope | session state, checkpoints |
| Distribution, accounts, payment for AI | **Reuse** (hosted) | yumina.io |
| 3D view if ever needed | **Reuse** `loadThree()` | app (hosted service) |
| Card-level glue (button → action, notifications) | **Reuse** behaviors sparingly | engine reactions |
| Game state model (entities, components) | **Supplement**: our own, stored inside Yumina variables | — |
| Rules, simulation, time, effects, contracts | **Build** | Yumina's combat, spatial, timer and social modules are too small or specialized |
| Seeded randomness | **Build** | none for single player |
| 2D rendering | **Bundle PixiJS** | — |
| Save migrations of our state | **Build** | Yumina migrates its card format, not our state |

## 3. Framework core: the shared foundations

These are what keep twenty systems from being twenty disconnected features. Every module is built from them.

| Foundation | What it is | Why everything shares it |
|---|---|---|
| **World store** | All state as plain JSON: entities with typed components, plus world-level tables. Stable IDs. No functions or classes in state | One serializable truth; saves, tests, diffs and replays all work on it |
| **Schema registry** | Every component, catalog entry and command declares a schema (Zod, as Yumina's engine uses) | Validation at every boundary: content load, commands, AI proposals, saves |
| **Command pipeline** | `Command → validate → resolve (pure function, seeded RNG) → events + changes → check invariants → commit → receipt`, then optional narration | Implements **Act → Resolve → Commit → Narrate** once, for every system |
| **Random streams** | Counter-based seeded random numbers. The seed and counters live in state | The same action with the same state always gives the same result; regenerating narration never rerolls |
| **Clock and scheduler** | One game-time clock; a calendar supplied by the game; a queue of scheduled events; cadences per tier (e.g. hourly local, daily regional, monthly global); watermarks so nothing runs twice | Time advances only through commands; all durations (effects, trials, training) use it |
| **Quantities, tags and states** (the simulation grammar engine; declarative rules by default, specialized algorithms where justified — see ADR-0005 amendment) | Typed quantities (mass, temperature, charge…), tags (flammable, conductive…), states (wet, burning…) and **interaction rules as data** (verb + conditions → state changes) | Physics, magic, crafting, weather and biology all express their behavior as rules in one table |
| **Effects and modifiers** | Anything that changes a value for a time: source, target, modifier, duration, stacking rule, expiry trigger | Injuries, blessings, buffs, curses, borrowed skills, trial handicaps, clothing warmth — one mechanism |
| **Obligations and contracts** | A deferred consequence: parties, terms, trigger (time, event, condition), what happens on fulfil or breach, disclosure text | Exchanges, bargains, trials, loans, oaths, debts, jobs, quests — one mechanism |
| **Condition and query language** | Typed, data-defined conditions over state ("skill ≥ Practitioner and has knowledge X") | Requirements, trial completion, opportunity triggers, title recognition |
| **Level of detail** | Each entity is *detailed*, *summarized* or *aggregate*; promote on approach, demote when far; generated detail from seeds | Keeps state under budget while the canonical world stays large |
| **Event log and history** | Committed events with IDs; bounded recent detail; permanent record of meaningful facts | Journal, reputation spread, history, narration context, "already applied" checks |
| **Migrations** | Versioned state schema with ordered migration steps | Old saves keep working as the game grows |
| **Invariants and test kit** | Declared invariants (no negative stock, balanced ledgers, valid references); replay tests; property tests | Every module tested alone, without a browser or AI |

## 4. Framework modules (genre-neutral)

Built on the core, added only when a prototype needs them (section 7).

| Module | Covers (from the directive's list) |
|---|---|
| `actors` | Entities and characters; attributes; life stages |
| `progression` | Skills, mastery ranks, knowledge disciplines, traits, derived titles |
| `space` | Places graph, maps at several scales, movement, travel time, line of sight |
| `environment` | Physics and environmental interactions (uses the grammar engine), weather, hazards |
| `effects` | Temporary and permanent effects; conditions |
| `contracts` | Exchanges, bargains, trials, deferred consequences (generic forms) |
| `items` | Items, inventory, equipment, apparel, materials and derived properties |
| `crafting` | Recipes as data: inputs, tools, knowledge, skill, time, quality |
| `combat` | Turn-based tactical encounters on a grid (data-defined actions) |
| `abilities` | Ability construction from components (the generic part of a spell grammar) |
| `life` | Biology, health, injury, disease, aging; populations and ecology |
| `agents` | NPC needs, schedules, goals and decisions |
| `social` | Relationships, reputation, information spread |
| `economy` | Ledgers, markets, prices, production, professions |
| `organizations` | Institutions with finances, members, policies, goals |
| `polities` | Territories, laws, factions, diplomacy, war (late) |
| `history` | World events, eras, generated past |

**Genre-neutral test:** each module must make sense in a science-fiction or modern game. "Contracts" passes (loans, warrants, cybernetic debts); "mana" does not, so mana is game-specific.

## 5. The Unwritten Age layer (game-specific)

- Magic: the actual principles, mana model and spell grammar numbers, built on `abilities`, `environment` and `effects`.
- Law of Exchange: future selves, specific trials and bargains, their fiction and presentation, built on `contracts` and `effects`.
- Races, cultures, cosmology, calendar, currencies, the world map.
- Content catalogs: items, materials, creatures, techniques, NPCs.

## 6. The Yumina adapter (hosted card)

```
React/PixiJS screens ──commands──► framework core (in the card, pure TS)
        ▲                                   │ receipt + changed domains
        │                                   ▼
   render state ◄──────── adapter: await api.patchVariables({changed domain variables})
                                            │ after commit only
                                            ▼
                           narration request (sendMessage / callAi), optional
```

- **State storage:** a handful of JSON variables split by domain (e.g. `uw_world`, `uw_actors`, `uw_ledger`, `uw_meta`), all `aiAccess: "none"`. A short, read-only `uw_ai_view` variable gives the narrator a summary of what it may know. Budget ≤ 1 MB total.
- **Narration:** only after commit; carries the receipt ID; failure leaves gameplay intact; the narrator cannot write mechanics.
- **AI judgments:** `callAi` with typed fields; the core treats the answer as one more input to a validated command.
- **Catch-up:** long time skips run in a Blob Web Worker in bounded batches; partial batches never commit half a transfer.
- **Saves:** Yumina's checkpoints and branching are the save system. Our state carries a schema version and migrates on load.

A later **standalone adapter** replaces only this layer: own save files, own AI calls through the Yumina engine's `runTurn` (Apache) or another service, own app shell. The core and game layer do not change.

## 7. Incremental build plan (tied to the prototypes)

| Prototype | Framework parts built | Game parts built |
|---|---|---|
| **P0 Technical Sandbox** | World store, schemas, command pipeline, random streams, clock, effects (basic), contracts (one form), grammar engine (a few rules), migrations, test kit; `space` and `items` minimal; Yumina adapter | One room or small area, a few items, one exchange |
| **P1 The First Week** | `progression`, `combat`, `abilities`, `social` (basic), `agents` (schedules), level of detail | Small region, magic basics, all three exchanges, a few NPCs |
| **P2 The First Year** | `economy`, `organizations` (small), `life` (seasons, populations), scheduler tiers at scale | Seasons, professions, early institution |

Nothing is built "for the future" without a prototype needing it. A module becomes reusable when a second game, or a non-fantasy test scenario, uses it.

## 8. Requirements the architecture meets

| Requirement (continuation directive, section 5) | How |
|---|---|
| Deterministic simulation | Pure resolve functions; no clock or `Math.random` in the core |
| Controlled randomness | Seeded counter-based streams stored in state |
| State validation | Schemas at every boundary; invariants after each command |
| Reproducible outcomes | Same state + same command ⇒ same result; replay tests |
| Schema migrations | Versioned state and ordered migrations |
| Independent testing | Every module runs in Node without a browser, Yumina or AI |
