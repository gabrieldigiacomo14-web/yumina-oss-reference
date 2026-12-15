# Design session log

## Session 0 — 2026-12-15 — Initial assessment
- Input: Master Design Directive v0.1.
- Output: `01-vision/initial-assessment.md`, governance registers, document skeleton for all volumes.
- Decided: nothing yet (directions DIR-01 to DIR-10 recorded).
- Next: Session 1, "The Rules of the Rules" (Volume I, Part A–D), awaiting the director's go-ahead.

## Session 0b — 2026-12-15 — Source audit and architecture
- Input: Continuation Directive (preserved in `01-vision/continuation-directive-2026-12-15.md`).
- Output: full Master Directive text preserved; source audit; capability matrix (with evidence levels); rendering/library report with runtime test TE-00; related-repository review; framework architecture; deployment and licensing comparison; save-policy analysis; experiments plan; ADR-0001 to ADR-0005; repository organization proposal; Session 1 brief.
- Decided: directions DIR-11 to DIR-24 recorded. No game decisions.
- Next: director reviews the Session 1 brief and the architecture proposals; Session 1 proceeds group by group.

## Session 0c — 2026-12-15 — Architecture review; Session 1 opened
- Input: Architecture Review directive (preserved in `01-vision/architecture-review-directive-2026-12-15.md`).
- Recorded: DIR-25 to DIR-38 (architectural working direction; UWE provisional name).
- Added: reference register; save-state architecture (six kinds of data; Living Earth 13.9 MB figure verified); clarifications to ADR-0002/0003/0005, licensing wording, rendering status; experiment TE-10.
- Finding: Yumina's `setVariable` sends the whole variable set in each save request; `patchVariables` sends only what is given (source).
- Session 1 Group A prepared in `07-production/session-1/group-a-product-frame.md`; Part 1 (A1, A2) presented to the director. No decisions yet.
