---
id: TEC-YUMINA
title: Yumina feasibility assessment
status: proposal
version: 0.2
depends_on: [TEC-AUDIT, TEC-CAPS]
---

# Yumina feasibility assessment

**Verdict (2026-12-15):** The Unwritten Age is feasible on hosted Yumina as a full-screen custom-interface card whose own TypeScript is the rules engine, with PixiJS for 2D rendering and AI used only for narration and validated judgments. Nothing is yet confirmed on hosted Yumina or an iPhone.

| Document | Content |
|---|---|
| [`source-audit.md`](source-audit.md) | What the Yumina source actually does |
| [`capability-matrix.md`](capability-matrix.md) | Every capability with its evidence level (documented, source, runtime, hosted) |
| [`rendering-and-libraries.md`](rendering-and-libraries.md) | Libraries and rendering in the sandbox, with a runtime test |
| [`save-policy-analysis.md`](save-policy-analysis.md) | Saving, reverting, Ironman and exchange consistency |
| [`experiments.md`](experiments.md) | Tests still needed, most on hosted Yumina and iPhone |

Limits that shape the design: no logic while the game is closed; 5 MiB per save request (budget 1 MB); player pays per AI call; reverts cannot be blocked; no network from the card.
