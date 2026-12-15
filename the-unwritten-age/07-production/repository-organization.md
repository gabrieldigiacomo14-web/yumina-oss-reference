---
id: PRD-REPOS
title: Repository organization (recommendation)
status: proposal
version: 0.1
---

# Repository organization (recommendation)

Nothing has been moved. The design stays in `the-unwritten-age/` on this branch until the director approves a change.

## Target structure

One private monorepo first, split later only when there is a reason (a second game, or sharing the framework).

```
unwritten-age/                      (private; all rights reserved unless marked)
├── design/                         ← today's the-unwritten-age/ folder, unchanged
├── framework/                      ← reusable framework; licence decided later (L-07)
│   ├── packages/core/              world store, pipeline, RNG, clock, effects, contracts, grammar engine
│   ├── packages/modules/*          progression, space, items, combat, economy …
│   ├── packages/adapter-yumina/    the card adapter
│   ├── packages/testkit/           invariants, replay, property tests
│   └── LICENSE
├── game/                           ← The Unwritten Age rules (proprietary)
│   ├── rules/                      magic, exchange specifics, races
│   ├── content/                    catalogs (validated data), lore, localisation
│   ├── presentation/               React screens, PixiJS views
│   └── assets/                     art, audio (each logged in the rights register)
├── tools/                          card build + validation (from Game Foundry), library pre-builds
└── vendor-notices/                 licences of bundled third-party code
```

Ownership and licence boundaries:

| Folder | Owner | Licence | May depend on |
|---|---|---|---|
| `design/` | Director | All rights reserved | — |
| `framework/` | Director | TBD (L-07); never AGPL-contaminated | Third-party MIT/BSD/Apache only |
| `game/` | Director | Proprietary | `framework/`, third-party permissive |
| `tools/` | Director | Private | May use Yumina AGPL code as private tools (L-03) |

## Mapping existing repositories (proposal only)

| Repository | Proposed future role |
|---|---|
| `UWE-universal-world-engine` | Home of `framework/` once it is worth separating |
| `Yumina-Game-Foundry` | Source of `tools/` (card build and validation); could remain the multi-game workspace |
| `yumina-life-simulator` | Stays as is; reference implementation for patterns |
| `UGDL` | Stays as is; research reference |
| `yumina-oss-reference` | Stays an unmodified reference copy of Yumina; the design folder moves out when a new repository exists |

## Why a monorepo first

- One place to review for a director who does not code.
- Changes that touch framework and game together (common early on) stay in one review.
- Splitting later is easy if the boundaries above are respected from day one.

## What is needed from the director

1. Create a private repository (this session could not create one: GitHub refused the request) or approve one of the existing ones.
2. Approve the structure, or change it.
