# ADR-0003 — Run state in domain-split Yumina variables, 1 MB budget

- **Status:** proposal
- **Context:** Any save request is capped at 5 MiB (source). Each narrated reply stores a full state snapshot. `persist: "player"` is shared across runs, survives reverts and silently drops values over 64,000 characters. The life simulator reached 13.9 MB.
- **Decision:** Store run state in a few JSON variables split by domain, all `aiAccess: "none"`, plus one short read-only summary variable for the narrator. Budget ≤ 1 MB total. Distant detail is regenerated from seeds and stored only as changes. Exchange contracts live in run state. `persist: "player"` is used only for cross-run meta data (e.g. unlocked codex pages), never for anything a revert must keep consistent.
- **Consequences:** World representation must be seed-plus-deltas with level of detail; affects Q-0001 (world authorship) and simulation tier design. Validate with TE-02 and TE-03.
