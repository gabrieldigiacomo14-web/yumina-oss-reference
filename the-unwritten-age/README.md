# The Unwritten Age — Design Repository

An original open-world fantasy sandbox RPG, designed first for Yumina and kept portable to a future standalone release.

**Current state (branch `claude/unwritten-age-autonomous`):** decisions DEC-0001 to DEC-0031; all foundation, world and systems documents written; the UWE simulation core (`uwe/`, 15 tests) and prototype P0 (`game/`, 6 tests) pass locally; an importable P0 card and the director's hosted and iPhone test steps are in `07-production/hosted-tests/`. Nothing has yet run on hosted Yumina or an iPhone. **Read [`07-production/continuation-plan.md`](07-production/continuation-plan.md) first.**

## Start here

1. [`01-vision/initial-assessment.md`](01-vision/initial-assessment.md): the full analysis of Master Directive v0.1. It covers the systems map, contradictions, the order of decisions, Yumina feasibility, the prototype and the proposal for the first design session.
2. [`00-governance/conventions.md`](00-governance/conventions.md): how documents, status labels, decisions and versions work.
3. [`00-governance/open-questions.md`](00-governance/open-questions.md): everything not yet decided.
4. [`00-governance/decision-log.md`](00-governance/decision-log.md): everything that has been decided, and by whom.
5. [`06-technical/architecture.md`](06-technical/architecture.md) and [`06-technical/capability-matrix.md`](06-technical/capability-matrix.md): the proposed framework architecture and what Yumina can really do.
6. [`07-production/session-1-brief.md`](07-production/session-1-brief.md): the decisions prepared for Session 1.

Founding references: [`01-vision/master-directive-v0.1.md`](01-vision/master-directive-v0.1.md) (original wording) and [`01-vision/continuation-directive-2026-12-15.md`](01-vision/continuation-directive-2026-12-15.md).

## Layout

| Folder | What lives here |
|---|---|
| `00-governance/` | Conventions, decision log, open questions, glossary, originality and rights register |
| `01-vision/` | Master directive (source), master design document (hub), assessment, pillars, core loop |
| `02-foundations/` | Volume I: the Fundamental Laws of Reality (simulation grammar, physics, metaphysics, time, life and death) |
| `03-world/` | Geography, history, races, ecology and bestiary, civilizations, languages and religions |
| `04-systems/` | Progression, knowledge, magic, the Law of Exchange, combat, items and crafting, economy, institutions, social systems, world simulation |
| `05-presentation/` | Interface and experience, art direction (including apparel), audio |
| `06-technical/` | Architecture, data model, AI authority contract, Yumina feasibility, portability |
| `07-production/` | Roadmap, prototype plan, testing and balancing, content pipeline |
| `data/` | Later: catalogs of concrete things (items, creatures, materials) as structured data, not prose |

Rules are written once, in the system documents. Concrete instances (one sword, one creature) go in `data/` catalogs that follow those rules. This keeps the 28 requested documents from repeating each other.
