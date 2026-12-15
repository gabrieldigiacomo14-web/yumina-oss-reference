---
id: TEC-REPOS
title: Related repositories — inspection and reuse
status: proposal
version: 0.1
date: 2026-12-15
---

# Related repositories — inspection and reuse

All four were cloned read-only. **Nothing was modified, moved or consolidated.** Recommendations below need the director's approval.

## Summary

| Repository | What it is | State | Reuse value |
|---|---|---|---|
| **UWE-universal-world-engine** | A README containing only its title | Empty | None yet. The name fits the reusable framework; see recommendation |
| **Yumina-Game-Foundry** (v0.3.0) | A multi-game workspace: discovery interview → design lock → isolated game folder → export to a Yumina card with schema validation | Infrastructure only; no game created | **High** for tooling: card build and validation, Yumina runtime profile, asset catalog, PixelLab art integration |
| **yumina-life-simulator** | "Living Earth" v23: a complete modern-Earth life simulation built as a Yumina card. 47 TSX modules (2.6 MB of source), 56 variables, test harness | Mature, validated outside hosted Yumina | **Very high** for architecture patterns and lessons; **none** for content (modern Earth) |
| **UGDL** (Universal Game Development Library, v0.26.0) | A research library: about 700 structured records of game mechanics and content from source works, an engine-capability registry, process documents and validators | Large; its own validation currently reports BLOCKED; code layer intentionally dormant | **Medium** as a research reference; **content must not enter our canon** |

## 1. yumina-life-simulator — the most relevant prior work

It already solved, on Yumina, most problems this project faces. Read from its `ARCHITECTURE.md`, `VALIDATION.md` and `KNOWN-LIMITATIONS.md` inside the release archive.

**Patterns to adopt (they match our proposed architecture):**

| Pattern | How it works there | Where it goes in our framework |
|---|---|---|
| One authoritative pipeline | `sim.runWith`: clone state → validate → run a deterministic function → reconcile indexes → record result → commit changed variables | Core command pipeline |
| Committed action receipts | Each action stores a receipt (actor, intent, deltas, success, narration status) **before** narration | Core receipts + narration queue |
| Narration queue with fallback | Narration requests carry the action ID; late or failed replies are ignored or retried; gameplay continues without AI | Yumina adapter |
| Tiered simulation cadence | Minute-level actions; daily people and businesses; monthly markets and policy; "last-day watermarks" prevent replay on load | Core scheduler |
| Promotion of aggregates | Population exists as cohorts; a person becomes a detailed record only when needed | Core level-of-detail system |
| Double-entry economy | Every transfer is a balanced debit and credit; stocks never go negative | Economy module |
| Additive save migration | `schemaRevision` with additive migrations from v22 to v23 | Core migrations |
| Invariant checks | Finite numbers, non-negative stocks, unique indexes, balanced ledgers at every checkpoint and reload | Core test kit |
| Build and test harness | Vendored Yumina compiler and schema; builds the card, runs tests and headless-browser checks | Tooling |

**Lessons (its measured limits):**

- Its state reached **13.88 MB** after a heavy campaign and 4.81 MB for a complete life. Yumina's 5 MiB request cap (source-verified in our audit) means this would not save in one request. → We set a 1 MB budget from the start and store regenerable detail as seeds.
- A simulated year of 30 detailed cities took **20–34 seconds** of synchronous catch-up on a server CPU. → Catch-up must be bounded, resumable, and can use a Web Worker (available in the sandbox, per our test).
- It never ran on hosted Yumina, with live AI, or on an iPhone. → Same gaps as ours; the same experiments apply.
- It is genre-specific throughout (real countries, currencies, schools). → We take patterns, not code.

**Licence:** the repository has no licence file. It is the director's own work, so reuse is the director's decision. Its build tool vendors Yumina's AGPL compiler; that must not end up in a proprietary product.

## 2. Yumina-Game-Foundry — tooling to reuse

- `tools/yumina/build-world.ts` and `validate-export.ts`: build a Yumina card and validate it against Yumina's schema and validator. → Basis of our card build step.
- `yumina/CURRENT_RUNTIME_PROFILE.json`: a pinned record of verified Yumina limits per commit, with a rule to re-check when Yumina changes. → Adopt the idea; our capability matrix should carry the audited commit the same way. (Its profile is pinned to an older Yumina, 0.0.66, so its numbers need refreshing.)
- `.agents/skills/pixellab/`: integration with PixelLab for pixel-art generation (this session has PixelLab access). → Candidate for the art pipeline once art direction is decided; check PixelLab's commercial terms first.
- Process: discovery → design lock → isolated games; cross-game reuse recorded under `transfers/` and `ugdl_handoffs/`. → Compatible with our governance; overlaps with our decision log.

**Overlap/conflict:** the Foundry assumes each game is isolated and that sharing is explicit. Our reusable framework is deliberate sharing. Both can coexist if the framework is a dependency the game names, not code copied between games.

## 3. UGDL — research reference, handled with care

- Useful: an engine-capability registry with implementation patterns from Godot, Bevy, Defold, Phaser and others; persistence, scheduling and migration patterns; "Architecture Guardrails" (normalize capabilities, not engine paradigms; prefer the least powerful representation that works) that agree with our approach.
- Caution: most records describe mechanics and content extracted from specific existing fictional works. Mechanics may inform design; **names, settings, characters and text from those works must not enter The Unwritten Age** (originality register).
- It is heavy on process and its own validation is blocked. Treat it as a library to consult, not a dependency.

## 4. UWE-universal-world-engine

Empty. Its name describes the reusable framework the director now wants.

## Overlaps and conflicts across all four

| Topic | Life simulator | Foundry | UGDL | This project |
|---|---|---|---|---|
| Simulation core | Inside the card, genre-specific | None | Dormant code layer | Platform-free core, genre-neutral foundations |
| Card build | Own harness | Own build + validate | — | Reuse Foundry's |
| Capability tracking | Docs per release | Runtime profile | Registry | Capability matrix |
| Governance | Release docs | Design lock | Heavy protocols | Decision log, ADRs |

## Recommendations (for approval)

1. Treat the **life simulator as the reference implementation** for the core pipeline, scheduler and economy patterns; re-implement them genre-neutrally rather than copy.
2. Reuse the **Foundry's card build and validation** tools as the starting point of our Yumina packaging step.
3. Use **UGDL** as a read-only research reference only.
4. Consider making **UWE-universal-world-engine** the eventual home of the reusable framework (see `repository-organization.md`). Not to be done without approval.
