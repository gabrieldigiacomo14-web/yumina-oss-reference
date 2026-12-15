---
id: GOV-QUESTIONS
title: Unresolved questions register
status: proposal
version: 0.3
updated: 2026-12-15 (after Group A)
---

# Unresolved questions register

"Recommended default" is the designer's suggestion only. Nothing here is decided until it moves to the decision log.

| ID | Question | Blocks | Recommended default (proposal) | Session |
|---|---|---|---|---|
| ~~Q-0001~~ | ~~World authorship~~ **Decided:** DEC-0001 (four layers). Follow-ups: Q-0033 to Q-0035 | — | — | Closed |
| Q-0002 | What is the core loop at three scales: one session, one season, one lifetime? | Every system | Direction set by DEC-0002 (mixed-control interactive RPG). The loop at each scale depends on the time model (Group B) and childhood (Q-0005) | 1B, then core-loop document |
| Q-0003 | Time model: one common clock; how local movement, tactical encounters, travel, long activities and aggregated simulation share it | Exchange durations, aging, simulation, movement, combat | See Group B (B1 to B3). Activities have durations; time slots only for schedules (director, 2026-12-15) | 1B |
| Q-0004 | Resolution model: dice, deterministic thresholds, cards, or mixed; number ranges; what an outcome is keyed to | Attributes, skills, combat, trials, saving | See Group B (B4 to B6) | 1B |
| Q-0005 | How is childhood played? Compare: detailed playable childhood, accelerated childhood, selectively playable formative years, optional accelerated character creation. Development defined by stages per race, not human ages | Progression (Pillar I), races, content safety, slice scope | Open by the director's decision (2026-12-15). Proposed: a dedicated "Childhood and Development" group after races and the time model; see group-a-review.md A5 | Later group |
| Q-0006 | What happens when the player character dies? Heir or successor play? | Legacy, institutions, exchange | Successor play (heir, apprentice or member of your institution) plus game-over option | 3 |
| Q-0007 | What is mana? | Magic, ecology, races, economy | Two-stage: drawn from the world, refined by the body | 1C |
| Q-0008 | What are the possible futures, and are they real? Distinguish possibility, probability and actuality | Law of Exchange, time, religion | Open by the director's request; decide the mechanical interface first (Q-0023) | 1D / metaphysics session |
| Q-0009 | Why is this age "unwritten"? | Title, history, long-term mystery | Open. The "fate once fixed, then broken" idea is one candidate only, **not canon** (director, 2026-12-15) | 1D |
| Q-0010 | Do souls exist, and what happens at death (ground truth)? | Resurrection, undead, religion, exchange | Discuss | 2 |
| Q-0011 | Limits of resurrection and of altering reality | Magic ceiling, bargains, death | Discuss | 2 |
| ~~Q-0012~~ | ~~Save and reload experience~~ **Decided:** DEC-0004 (principles). Keying model: Q-0004 / Group B. Honour or Ironman mode: Q-0036 | — | — | Closed |
| ~~Q-0013~~ | ~~Tone and rating~~ **Decided:** DEC-0003. Platform content restrictions: Q-0037 | — | — | Closed |
| Q-0014 | Yumina terms of service: who owns card content and assets; can a card later become a standalone product? | Commercial path | Legal reading before publishing anything | Before publishing |
| Q-0015 | Must a future be reachable to be borrowed from? Can impossible futures exist? Can borrowing diminish a future? | Temporal borrowing | Open by the director's request | Metaphysics session |
| Q-0016 | Caps and diminishing returns for permanent trial rewards | Balance | Reward breadth more than height; per-trial-type caps | Exchange session |
| Q-0017 | Challenge rating for encounters ("qualifying" encounters for trials) | Trials, combat, difficulty | Derived from enemy strength vs. character strength at the time | Combat session |
| Q-0018 | Player character control of companions | Combat, social | Discuss | Combat session |
| Q-0019 | Starting race options for the player | Races, character creation | Humans only in the first slice | World sessions |
| Q-0020 | Visual perspective (top-down, side, isometric 2.5D) and art style | Interface, assets, performance | Now an art decision more than a technical one: PixiJS 2D works in the sandbox (R); 3D/2.5D available through Yumina's built-in Three.js. Pending iPhone test TE-07 | Presentation session |
| Q-0021 | Monetization on Yumina and standalone; who pays for AI in each | Product, AI budget | Discuss after the slice | Production |
| ~~Q-0022~~ | ~~Can a card send network requests?~~ **Answered:** no. `connect-src 'none'` (S), fetch blocked in our sandbox test (R). Playtest data must be exported by the player or gathered another way | — | — | Closed |
| Q-0023 | The mechanical interface of a future self (offer, cost, availability), independent of the metaphysics | Law of Exchange design | Define in Session 1 Group D | 1D |
| ~~Q-0024~~ | ~~Default interaction~~ **Decided in direction:** DEC-0002 (direct control locally, map travel, structured actions, optional free text turned into validated actions) | — | — | Closed |
| Q-0025 | Schedules: are time slots used for NPC and institution schedules (not as the unit of time)? Length of the year and seasons | Time model, NPC routines | See Group B (B1); year length placeholder until world sessions | 1B |
| Q-0026 | Number scales for attributes and skills (e.g. 0–100 with rank thresholds) | Progression, resolution | Decide placeholders in Session 1 Group B | 1B |
| Q-0027 | Approve PixiJS (bundled locally) as the 2D renderer? | Presentation, P0 | Yes, after TE-01 and TE-07 | Before P0 |
| Q-0028 | Where should the project live: new private repository, or an existing one (e.g. UWE-universal-world-engine)? | Repository organization | New private monorepo; see `07-production/repository-organization.md` | Director |
| Q-0029 | Name of the reusable framework | Framework, trademark | Provisional: **UWE — Universal World Engine** (DIR-32). Trademark check before any public use | Later |
| Q-0030 | Access for hosted experiments: the director's Yumina account and an iPhone | TE-01, TE-02, TE-03, TE-06, TE-07 | Director plays prepared test cards, or grants access | Before P0 |
| Q-0031 | Can the life simulator's patterns (and possibly code) be reused in the framework? It is the director's own work without a licence file | Framework | Reuse patterns, re-implement genre-neutrally | Director |
| Q-0032 | Licence of the framework if ever shared (proprietary, source-available, open) | Commercial | Keep proprietary until there is a reason to change (L-07) | Later |
| Q-0033 | A1 follow-up: does each authored person, place and institution have a protection status (protected, protected until play starts, fully mortal)? | Emergent history, authored story | Proposed in group-a-review.md; not adopted | World sessions |
| Q-0034 | A1 follow-up: must every essential truth be reachable by at least two independent routes, so emergent history cannot lock out a mystery? | Pillar V, history | Proposed: yes | Knowledge session |
| Q-0035 | A1 follow-up: lore for layers 3 and 4 is generated from game state for the narrator; static lore keeps to layers 1 and 2 | AI narration, data model | Proposed: yes | AI authority contract |
| Q-0036 | Optional honour or Ironman mode: what form (recorded rewinds, enforced on standalone only)? | Saving, Law of Exchange | Investigate later (DEC-0004) | Later |
| Q-0037 | Hosted Yumina content rules for the chosen tone (rating category, review rules); app-store ratings for a standalone release | Publishing, A3 | Verify on the hosted service; not in the OSS source | Before publishing |
| Q-0038 | Run TE-11 (fixed-step live movement sandbox: tick cost, replay equality, save traffic)? It is a technical experiment, not game implementation | Movement and time architecture | Recommended before deciding B2 | Director |
