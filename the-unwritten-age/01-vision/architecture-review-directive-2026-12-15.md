---
id: VIS-DIRECTIVE-C2
title: Architecture Review, Expanded References, and Authorization to Begin Session 1
status: direction
received: 2026-12-15
supplements: VIS-DIRECTIVE
---

# Architecture Review, Expanded References, and Authorization to Begin Session 1

The director's third brief, preserved unchanged (Markdown heading markup added). It supplements the Master Directive v0.1 and the Continuation Directive.

---

THE UNWRITTEN AGE

Architecture Review, Expanded References, and Authorization to Begin Session 1

I have reviewed your second assessment, technical findings, proposed architecture, deployment comparison, experiments plan, and Session 1 brief.

I approve the general technical direction, subject to continued validation and individual design approval.

## 1. Preliminary Architectural Approval

I approve the following as our working architectural direction:

* A portable, platform-independent RPG simulation core written in TypeScript.
* A dedicated Yumina integration adapter.
* Separation of simulation, presentation, narrative, game-specific rules, and world content.
* Reuse of Yumina’s existing infrastructure wherever appropriate.
* Development of specialized simulation systems where Yumina’s built-in functionality is insufficient.
* The six-layer architectural model.
* Shared foundations for entities, effects, contracts, quantities, scheduling, events, validation, and persistence.
* The Act → Resolve → Commit → Narrate pipeline.
* Deterministic mechanical authority with controlled randomness.
* Local, regional, and global simulation levels.
* Data-driven content catalogs.
* Versioned saves and migrations.
* Hosted Yumina as the initial deployment target, while preserving a future standalone path.

Use UWE — Universal World Engine as the provisional name for the reusable framework. I already have an empty repository with this name, although I have not yet authorized moving the framework into it.

Do not interpret these approvals as final approval of every implementation detail, numerical value, individual ADR, or proposed world law.

## 2. Expanded Repository References

A separate inventory of my GitHub account has identified 68 repositories, many of which could provide valuable design inspiration, existing implementation patterns, development tools, and technical references.

In addition to the repositories you have already investigated, prioritize:

Existing personal projects

* STGAAB-Visual-RPG
* tasuketsu
* evolution_world
* classroom-of-the-elite
* Yumina-Image-references

RPG engines and systemic gameplay

* RPG-JS
* RPGAtlas
* Cataclysm-DDA
* DCSS
* KeeperRL
* BrogueCE
* shattered-pixel-dungeon
* flare-engine
* flare-game
* The-mana-World-client-data
* Barony
* dungeon-crawler-now
* kabam-game

Geography and procedural generation

* Fantasy-Map-Generator
* mapgen4
* FastNoiseLite
* noisejs
* Procedural-Cities
* MapGenerator
* THREE.Terrain
* tiled
* rot.js

Rendering and asset production

* pixijs
* tilemap
* pixi-viewport
* three.js
* three-mesh-bvh
* recast-navigation-js
* makehuman
* glTF-Blender-IO
* glTF-Sample-Assets
* glTF-Transform-iphone-version
* meshoptimizer
* Tone.js

NPC behavior and state management

* yuka
* mistreevous
* xstate
* LoreReactor

Development and testing

* vitest
* fast-check
* superpowers
* serena
* graphify
* context7
* Codex-Environment-Skills
* The game development and agent skill repositories available in my account.

Create a reference register that classifies these repositories according to their relevance, licensing, implementation evidence, and potential uses.

Do not conduct another exhaustive account-wide audit before beginning Session 1. Use progressive research: investigate the appropriate repositories when designing the systems to which they are relevant.

## 3. Particularly Important References

The STGAAB-Visual-RPG repository contains an established gameplay baseline and extensive plans for a visual RPG engine inside Yumina.

The Tasuketsu repository contains 12 complete Yumina reference-world exports, including:

* Black Clover: A Mage’s Tale
* The System: A Hunter’s World
* DanMachi: Orario, the Labyrinth City
* STGAAB: Labyrinth Survival
* Living Earth

Read tasuketsu/references/README.md for their locations.

These exports may contain useful implementation patterns for magic, character progression, visual interfaces, combat, inventory, NPC behavior, persistent simulation, and procedural generation.

I want The Unwritten Age to retain the mechanical depth and freedom that attracted me to these previous projects, without copying their franchise-specific content.

Evolution World contains relevant specifications for ecosystems, anatomy, biological progression, mutations, creature intelligence, and population simulation.

Cataclysm-DDA should become a particularly important reference when designing our simulation grammar, physical laws, materials, biology, injuries, crafting, environmental interactions, and item systems.

DCSS, BrogueCE, KeeperRL, RPG-JS, and RPGAtlas should also become major technical and gameplay references.

Preserve originality and distinguish reusable implementation from design inspiration. Verify licenses before incorporating code or assets.

## 4. Technical Clarifications

### Save-State Architecture

Investigate a distinction between:

* Static world definitions and catalogs.
* Procedurally reproducible content.
* Dynamic entity instances.
* Persistent changes to the world.
* Historical summaries.
* Temporary simulation and rendering caches.

The size of the canonical world should not be equivalent to the size of an individual save.

Store stable identifiers and meaningful changes rather than unnecessarily duplicating immutable definitions.

Verify that world reconstruction preserves important consequences, unique entities, ownership, relationships, discoveries, and historical events.

The proposed 1 MB state budget is an initial engineering target, not an absolute design limitation unless runtime evidence requires it.

Verify the exact meaning of the Living Earth 13.9 MB measurement before comparing it with Yumina’s save-request limit.

### Simulation Grammar

I approve investigating the shared simulation grammar.

However, do not assume every system must be expressed exclusively through simple interaction tables.

The architecture should support both declarative rules and specialized algorithms where justified.

The goal is coherent world behavior, not forcing every mechanic into one computational pattern.

### Rendering

The PixiJS experiment is encouraging.

Keep PixiJS as a leading rendering candidate while preserving the possibility of HD-2D, 2.5D, and genuine isometric 3D.

Do not finalize art direction or rendering architecture until we understand the gameplay requirements and have tested realistic workloads.

The successful Chromium sandbox experiment must not be represented as hosted Yumina or physical iPhone verification.

### Licensing

Preserve the distinction between commercial use and proprietary licensing compatibility.

AGPL software is not categorically prohibited from commercial use, but its obligations may conflict with our intended proprietary architecture.

Retain conservative dependency boundaries and record matters requiring professional legal review.

## 5. Game Design Priorities

Preserve all five foundational gameplay pillars:

1. The Unwritten Path
2. The Laws of Creation
3. The Price of Ascension
4. The Age of Founders
5. The World Beneath

Preserve all three exchange mechanics:

1. Temporal Borrowing
2. Trials of Ascension
3. Binding Bargains

Combined exchanges also remain a potential feature.

Do not assume that consequences must take the form of commitments or promises.

Do not finalize future reachability, the metaphysics of temporal borrowing, the nature of mana, the broken-fate explanation, or the precise origin of the Law of Exchange.

These are subjects for our design sessions.

The game must offer substantial interactive gameplay, not merely narrative choices presented through a chatbot or a collection of management menus.

Exploration, combat, magic, experimentation, character progression, discovery, ordinary life, and institutional development should all become meaningful forms of play.

## 6. Authorization to Begin Session 1

You may now begin Session 1 — The Rules of the Rules.

Start with Group A: Product Frame.

Present the decisions individually or in small related groups.

For each decision:

* Explain the available options.
* Explain what the options would actually feel like during gameplay.
* Provide concrete examples.
* Discuss their effects on other systems.
* Explain technical implications where relevant.
* Identify meaningful tradeoffs.
* Recommend an approach and explain why.
* Allow me to approve, reject, combine, or revise the options.

Do not automatically treat your recommended defaults as approved.

Where helpful, present miniature hypothetical gameplay scenarios so I can understand a mechanic as a player rather than only as a game designer.

Record my approved decisions in the project documentation and decision log.

Continue to use the additional repositories as references when relevant, without allowing research to become an indefinite substitute for designing the game.

Do not begin implementing the actual game or framework yet.

Keep the Yumina reference repository and unrelated projects unchanged.

Begin with Group A.
