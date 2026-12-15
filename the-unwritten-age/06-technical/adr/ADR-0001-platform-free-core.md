# ADR-0001 — Platform-free simulation core with platform adapters

- **Status:** proposal. The director approved the direction on 2026-12-15 ("platform-independent TypeScript simulation core", "platform adapter for Yumina"); the specifics below await approval.
- **Context:** The game must ship on Yumina first and keep a standalone commercial path. Yumina's AGPL packages cannot go into a proprietary product; its Apache engine can.
- **Decision:** All rules and simulation live in a pure TypeScript core with no imports from React, PixiJS, Yumina or the game's fiction. A Yumina adapter maps the core to card variables, `callAi` and narration. A standalone adapter can be added later.
- **Alternatives:** (a) write the game directly against `useYumina()` as the life simulator did: fastest start, hardest to move; (b) build on Yumina's behaviors/reactions: too limited for the simulation.
- **Consequences:** Slightly more structure at the start; core testable in Node; portability preserved; a second game can reuse the core.
