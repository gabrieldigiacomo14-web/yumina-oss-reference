# ADR-0005 — Shared foundations: effects, contracts, grammar rules, seeded streams

- **Status:** proposal
- **Context:** The directive lists twenty systems. Built separately, they would not interact consistently.
- **Decision:** Every module is built on shared core foundations: one world store, one command pipeline, seeded random streams, one game clock and scheduler, one effects/modifier mechanism, one obligations/contracts mechanism, one data-defined interaction-rule engine (the simulation grammar), one condition language, one level-of-detail mechanism, one event log. Game-specific concepts (mana, future selves) are built on these, not added beside them.
- **Amendment (director, 2026-12-15):** the grammar is one foundation, not the only computational pattern. Declarative rules are the default; specialized algorithms (path-finding, economic clearing, population dynamics, combat resolution, fluid spread) are allowed where justified, as long as they read and write the same world store through the command pipeline and emit the same events.
- **Consequences:** Exchanges, injuries, blessings, loans and quests share code and behave consistently; the framework stays genre-neutral; each foundation must be designed with care before P0.
