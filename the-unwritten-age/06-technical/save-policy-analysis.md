---
id: TEC-SAVE
title: Save, reload, Ironman and exchange persistence — technical analysis
status: proposal
version: 0.1
depends_on: [TEC-AUDIT]
affects: [SYS-EXCHANGE, Q-0012]
---

# Save, reload, Ironman and exchange persistence

Analysis only. **No anti-reload restriction is proposed for implementation** until the desired player experience is decided (Session 1, Group A).

## What Yumina does (source-verified, not yet hosted-tested)

| Player action | Effect on session state |
|---|---|
| Regenerate / swipe a reply | Restores the state from just before that reply, then re-runs the reply |
| Undo last turn / revert to a message | Restores that message's snapshot |
| Branch from a message | New session from that message's snapshot |
| Restore a named checkpoint | Restores the checkpoint; `persist: "player"` values keep their current values |
| New playthrough | Starts from defaults plus `persist: "player"` values |

No setting lets a card block any of these.

## The director's concern, confirmed

`persist: "player"` values survive reverts while ordinary run state does not. If an exchange's **cost** lived in a player-level value and its **benefit** in run state (or the reverse), a revert would restore one without the other. Additionally (source): player-level values are shared by every playthrough of the card, and a value set larger than 64,000 characters is silently not saved.

**Rule proposed:** an exchange's benefit, cost, timer and status are always stored together in run state, as one contract record. A revert then restores the whole contract to a consistent earlier moment, or removes it entirely if the revert goes back before acceptance.

## Player-experience options (for Session 1, Group A)

| Option | What the player experiences | Technical basis | Risks |
|---|---|---|---|
| **1. Free saves** | Any revert or reload is allowed; bargains are as binding as the player chooses | Yumina's default | Exchanges can be "scouted" (accept, see the outcome, revert) |
| **2. Free saves + design against scouting** | Same freedom, but exchange outcomes are decided *at acceptance* from a stored random stream, so reverting and re-accepting gives the same result | Seeded random streams in run state (core feature) | Players can still decline after seeing; the offer itself can be made to change on revert if desired |
| **3. Optional Ironman (honour mode)** | The player chooses a mode where reverts are *detected* and shown (e.g. a mark on the save), not prevented | Commit counter in run state + small per-run marker in player-level storage | Detection only; cannot be enforced on hosted Yumina |
| **4. Enforced Ironman** | Reverting is impossible | **Not available on hosted Yumina** | Only on standalone or self-hosted |

Option 2 is the recommended default design principle regardless of the choice, because it also makes outcomes reproducible for testing.
