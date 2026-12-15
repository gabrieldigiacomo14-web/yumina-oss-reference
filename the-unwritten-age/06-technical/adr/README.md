# Architecture decision records

One file per technical decision: context, options, decision, consequences. Status follows the governance labels (`proposal` until the director approves; then `decision`, later `superseded`). Design decisions about the game itself go in `00-governance/decision-log.md`; ADRs are for technical structure.

| ADR | Title | Status |
|---|---|---|
| [ADR-0001](ADR-0001-platform-free-core.md) | Platform-free simulation core with platform adapters | proposal (direction approved 2026-12-15) |
| [ADR-0002](ADR-0002-libraries-as-local-modules.md) | Third-party libraries as pre-built local modules; PixiJS for 2D | proposal |
| [ADR-0003](ADR-0003-state-storage-on-yumina.md) | Run state in domain-split Yumina variables, 1 MB budget | proposal |
| [ADR-0004](ADR-0004-commit-before-narrate.md) | Commit before narrate; AI output is a validated proposal | proposal (principle approved 2026-12-15) |
| [ADR-0005](ADR-0005-shared-foundations.md) | Shared foundations: effects, contracts, grammar rules, seeded streams | proposal |
