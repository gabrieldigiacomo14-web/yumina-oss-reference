---
id: VIS-DIRECTIVE-C1
title: Continuation Directive — Technical Architecture and Foundational Design
status: direction
received: 2026-12-15
supplements: VIS-DIRECTIVE
---

# Continuation Directive — Technical Architecture and Foundational Design

The director's second brief, preserved unchanged (Markdown heading markup added). It supplements the Master Directive v0.1 and does not replace it.

---

THE UNWRITTEN AGE

Continuation Directive — Technical Architecture and Foundational Design

I have reviewed your initial assessment and documentation structure. I approve the general direction, particularly:

* The seven-volume documentation structure and governance system.
* Separating mechanical rules from content catalogs.
* Establishing a simulation grammar.
* Developing explicit resolution and time models.
* Separating AI narration from mechanical authority.
* Maintaining a platform-independent TypeScript simulation core.
* Using a platform adapter for Yumina.
* Establishing local, regional, and global simulation layers.
* Maintaining decision logs, source references, and unresolved-question registers.
* Testing important mechanics before implementing them at full scale.

This approval does not automatically finalize every individual recommendation, numerical value, metaphysical explanation, or proposed gameplay mechanic.

Before beginning Session 1, I want to introduce an additional long-term project objective.

## 1. Reusable RPG and World Simulation Engine

I want to investigate developing our own reusable RPG simulation framework that integrates with Yumina’s existing open-source engine.

The Unwritten Age will be the flagship game that drives the development of this framework.

However, the underlying framework should potentially support other fantasy, science-fiction, historical, modern, survival, and simulation RPGs in the future.

I do not want to unnecessarily recreate systems that Yumina already provides.

Instead, investigate which existing systems can be reused, extended, supplemented, or replaced.

The preliminary architecture should distinguish between:

1. Yumina’s existing engine and infrastructure.
2. A platform-independent RPG simulation framework.
3. A Yumina-specific integration adapter.
4. Game-specific mechanics belonging to The Unwritten Age.
5. World content, catalogs, lore, and assets.
6. Rendering, interface, and presentation systems.

The reusable framework should not become unnecessarily dependent on the lore, magic, terminology, or fictional universe of The Unwritten Age.

At the same time, do not overengineer an abstract universal engine before establishing actual gameplay requirements.

Develop the framework incrementally alongside the game.

## 2. Source-Code Audit

Your initial assessment primarily establishes capabilities through documentation. I now want a deeper source-code audit of:

https://github.com/gabrieldigiacomo14-web/yumina-oss-reference

Investigate the actual source files, public interfaces, schemas, runtime implementations, tests, extension points, and restrictions.

Pay particular attention to:

* packages/engine
* packages/shared
* packages/app
* packages/server
* packages/games
* State management
* Runtime execution
* Rules and reactions
* Spatial systems
* Combat systems
* Timer systems
* Social simulation
* Multi-agent systems
* Persistence
* Checkpoints and branching
* Custom interface sandboxing
* AI functions and permissions
* UI-to-engine communication
* Bundles and extensions
* Validation and security

Determine which components our framework can reuse directly and which require custom implementation.

Distinguish the capabilities of the open-source engine from the capabilities actually available to ordinary creators on hosted Yumina.

Do not classify a capability as practically verified merely because documentation describes it. Distinguish documentation, source-code verification, and actual runtime testing.

## 3. Existing Related Repositories

I also have the following repositories that may contain relevant previous work:

https://github.com/gabrieldigiacomo14-web/UWE-universal-world-engine

https://github.com/gabrieldigiacomo14-web/Yumina-Game-Foundry

https://github.com/gabrieldigiacomo14-web/yumina-life-simulator

https://github.com/gabrieldigiacomo14-web/UGDL

Inspect these repositories and identify any reusable architecture, systems, assets, documentation, or development tools.

Identify overlapping responsibilities, incomplete systems, architectural conflicts, and opportunities for reuse.

Do not modify, delete, consolidate, or restructure these repositories without my approval.

## 4. Rendering and External Libraries

I want to investigate the possibility of creating a visually substantial 2D or 2.5D RPG inside Yumina.

Your assessment states that external libraries are not installed in the custom interface environment. However, it also mentions that code may be bundled into the interface files.

Investigate the distinction between:

* Directly importing external npm packages.
* Importing locally bundled JavaScript or TypeScript.
* Precompiling third-party libraries into compatible interface modules.
* Loading external scripts.
* Using Canvas and WebGL directly.
* Using Yumina’s existing rendering capabilities.

Determine whether compatible versions of libraries such as PixiJS, Three.js, ROT.js, XState, Yuka, and procedural generation libraries could potentially be bundled or otherwise integrated.

Do not assume that any of these libraries are compatible. Verify their feasibility against the actual source code and sandbox restrictions.

Also investigate mobile memory usage, rendering performance, asset handling, code size, and iPhone compatibility.

We should not build custom graphics infrastructure unnecessarily if existing libraries can satisfy the requirements.

## 5. Architectural Requirements

The proposed RPG framework should eventually support modular systems for:

* World state and persistence
* Time, calendars, and scheduling
* Entities and characters
* Attributes, skills, knowledge, and progression
* Physics and environmental interactions
* Spatial systems and movement
* Combat
* Magic and ability construction
* Temporary and permanent effects
* Exchanges, bargains, trials, and deferred consequences
* Items, inventory, equipment, and apparel
* Materials and crafting
* Ecology and biology
* NPC behavior
* Relationships and reputation
* Economy and trade
* Professions
* Organizations and institutions
* Politics and civilization
* World events and history

Not all these systems need to be implemented in the first version.

Investigate how they could share consistent foundations rather than operating as disconnected systems.

The architecture should ideally support deterministic simulation, controlled randomness, state validation, reproducible outcomes, schema migrations, and independent testing.

## 6. Clarifications to the Initial Assessment

### Future Selves

An authored possible future does not necessarily imply predetermined destiny.

We should distinguish possibility, probability, and actuality.

I have not yet decided whether future selves must remain reachable based on the player’s current circumstances, whether impossible futures can still exist, or whether borrowing can diminish future possibilities.

Keep these questions open for our metaphysical design session.

Do not finalize the proposed explanation that fate was previously fixed and subsequently broken. It is an interesting possibility, not established canon.

### Save Policy

Investigate ordinary saving and reloading, optional Ironman gameplay, and persistent exchange consequences.

Be especially careful with player-level variables that survive reverting a session. These could produce inconsistencies if the associated benefit and consequence are restored independently.

Do not implement anti-reload restrictions until we have established the desired player experience and verified the technical implications.

### AI Authority

Retain the principle:

Act → Resolve → Commit → Narrate.

Mechanical outcomes must remain valid even when AI generation fails, is regenerated, or is interrupted.

Routine movement, inventory management, training, crafting, and combat should not inherently require paid AI calls.

AI-judged outcomes, where appropriate, must be constrained by validated inputs and outputs.

### Exchange Systems

Retain all three established exchange mechanics:

* Temporal Borrowing
* Trials of Ascension
* Binding Bargains

All remain optional. A player who rejects every supernatural exchange should still be capable of meaningful progression and extraordinary achievements.

### Prototype Scope

Retain The First Year as a potential first substantial playable release, but establish smaller milestones before it.

Prototype 0 — Technical Sandbox

Verify authoritative state, movement, time, inventory, persistence, basic environmental interactions, and one exchange.

Prototype 1 — The First Week

Test the core gameplay loop through a small region, basic progression, combat, magic, relationships, exploration, and all three exchange mechanics.

Prototype 2 — The First Year

Expand into seasonal simulation, professions, economic interactions, longer-term development, and early institutional progression.

These milestone names and scopes remain proposals until reviewed.

## 7. Documentation and Repository Organization

Retain the documentation structure you established.

Add technical audit documents, architecture decision records, capability matrices, integration specifications, and testing requirements where necessary.

Please ensure the complete original Master Game Design Directive is preserved in its designated document rather than leaving it as an empty placeholder. It should retain the original wording and remain identifiable as the project’s founding design reference.

For now, keeping the documentation in the self-contained the-unwritten-age directory is acceptable.

Do not modify Yumina’s upstream engine files.

Eventually, I want the game’s documentation, game content, reusable simulation framework, and platform integration to have a coherent repository structure with clear ownership and licensing boundaries.

Recommend an appropriate organization.

## 8. Commercial and Licensing Considerations

Verify the licensing of Yumina’s engine, server, application, documentation, and any third-party dependencies.

Investigate the differences between:

* Publishing a game on hosted Yumina.
* Running a self-hosted Yumina installation.
* Developing a standalone application incorporating compatible portions of Yumina’s engine.
* Maintaining a portable framework with multiple platform adapters.

Preserve the possibility of future proprietary commercial development.

Flag licensing and platform terms that require further legal review.

## 9. Immediate Assignment

Before proceeding into extensive foundational worldbuilding:

1. Complete the deeper Yumina source-code audit.
2. Inspect the related repositories.
3. Establish a verified capability and limitation matrix.
4. Compare hosted, self-hosted, standalone, and portable-adapter architectures.
5. Recommend the preliminary architecture of our RPG simulation framework.
6. Identify the minimum technical experiments necessary to validate the architecture.
7. Update the technical documentation and unresolved-question register.
8. Identify architectural findings that could affect Session 1.

Do not begin implementing the game or framework yet.

Do not treat this audit as an indefinite research project. Focus first on architectural decisions that materially affect our foundational game design.

Once this assessment is complete, proceed to prepare Session 1 — The Rules of the Rules — for my review.

During Session 1, present decisions in manageable groups. Explain the alternatives, recommend an approach, and allow me to approve or revise each major decision before recording it as canon.

Our goal remains to develop The Unwritten Age as an ambitious, original, mechanically substantial RPG, while also establishing reusable simulation infrastructure that may support future games.
