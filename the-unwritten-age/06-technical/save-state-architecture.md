---
id: TEC-SAVESTATE
title: Save-state architecture — what is stored, what is rebuilt
status: proposal
version: 0.1
depends_on: [TEC-AUDIT, TEC-ARCH]
affects: [ADR-0003, SYS-SIM, WLD-GEO]
---

# Save-state architecture

Principle (director, 2026-12-15): **the canonical world is not the save.** A save stores stable identifiers and meaningful changes; everything else is shipped with the game or rebuilt.

## 1. Six kinds of data

| Kind | Example | Where it lives | In the save? |
|---|---|---|---|
| **1. Static definitions and catalogs** | "Iron longsword" template, the species list, the map skeleton, interaction rules | Shipped with the game (card code/data), versioned | **No**: referenced by ID and content version |
| **2. Procedurally reproducible content** | The rocks and trees of a forest, a village's minor residents before the player meets them, ruin layouts | Regenerated from a seed + generator version | **Only the seed** (usually derived from the world seed and a location ID) |
| **3. Dynamic entity instances** | The player's sword (with its wear and its owner), a named NPC the player knows, a caravan on the road | Created at runtime | **Yes**: full record, compact |
| **4. Persistent changes to the world** | A burned barn, a looted chest, a new trade agreement, an NPC who died | Stored as changes against types 1–2 ("deltas") | **Yes**: as deltas keyed by stable ID |
| **5. Historical summaries** | "In spring of year 3 the player saved the mill", reputation evidence, journal | Bounded event log; old detail compressed into summaries; meaningful facts kept forever | **Yes**, bounded |
| **6. Temporary caches** | Path-finding caches, rendered map tiles, the current view's sprites | Memory only | **Never** |

## 2. Rebuilding the world on load

```
load save → check content version → migrate save if needed
→ build world from catalogs (1)
→ regenerate procedural content from seeds (2), for areas currently materialized
→ apply deltas (4) in order
→ attach dynamic instances (3)
→ attach history (5)
→ run invariant checks (ownership, references, ledgers)
```

**What reconstruction must preserve** (to verify in TE-10):

| Must survive | How |
|---|---|
| Important consequences | Deltas and contract records are type 3/4, never regenerated |
| Unique entities | Any entity that has been *touched* (met, owned, harmed, named) is "promoted": it becomes a type-3 record with a stable ID and is never regenerated again |
| Ownership | Ownership is stored on the instance and in a ledger; checked by invariants |
| Relationships | Stored between stable IDs; a relationship to a never-promoted NPC promotes that NPC |
| Discoveries | Character knowledge and map discoveries are type-3 records |
| Historical events | Type-5 log; meaningful events (deaths, foundings, wars, the player's deeds) are never compressed away |

**The one danger:** if a generator changes between game versions, regenerating type-2 content from an old seed gives a different result. Rule: every generator has a version; a save records the versions it used; a changed generator either keeps the old version available or the migration promotes affected content to type 3/4 before switching.

## 3. The Living Earth 13.9 MB figure, verified

From the life simulator's `VALIDATION.md` and `tools/benchmark.mjs`:

- **What it measures:** `Buffer.byteLength(JSON.stringify(S))` — the byte length of the *entire* in-memory game state, serialized once, in Node.
- **Under what conditions:** a deliberate stress campaign: 30 detailed cities, 340 social contacts, 14 owned parcels, 3 companies, a 25-million-credit test endowment, about 1,931 simulated days. Initial state was 1.75 MB; a complete ordinary life ended at 4.81 MB.
- **What it does not measure:** a request to a Yumina server, the size of any single variable, or a hosted save.

How it compares with the 5 MiB request cap (source-verified in Yumina's app, `stores/chat.ts`):

- Living Earth saves through `api.setVariable`, one call per changed top-level key.
- **For the session owner, `setVariable` sends the whole variable set (`gameState`) in each save request**, coalesced, not just the changed variable.
- Therefore every save Living Earth makes carries its entire state. Under this Yumina version, a state above 5 MiB would be rejected (HTTP 413). The 13.88 MB stress state, and probably states from about 5 MiB upward, would fail to save. **This is inferred from source; it has not been observed on hosted Yumina.**
- `api.patchVariables`, by contrast, sends only the variables passed to it (source-verified). A card that uses `patchVariables` for domain-split variables sends only changed domains, so the per-request size depends on the largest changed domain, not the whole state.

## 4. Budget

The **1 MB total** figure is an initial engineering target, not a design limit. What actually constrains us, per source:

| Constraint | Source | Effect |
|---|---|---|
| 5 MiB per save request | S | Hard: no single `patchVariables` call above it. Never use `setVariable` for large state |
| A full state snapshot stored with every narrated reply | S | Soft: storage and load time grow with state size × narrated turns |
| Load and save time on iPhone | untested | Unknown until TE-02 |

The budget will be revised from TE-02 evidence.
