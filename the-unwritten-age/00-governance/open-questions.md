---
id: GOV-QUESTIONS
title: Unresolved questions register
status: proposal
version: 0.2
updated: 2026-12-15 (after source audit)
---

# Unresolved questions register

"Recommended default" is the designer's suggestion only. Nothing here is decided until it moves to the decision log.

| ID | Question | Blocks | Recommended default (proposal) | Session |
|---|---|---|---|---|
| Q-0001 | Is the world fully authored, layered (authored skeleton plus generated detail that is reviewed into canon), or generated for each playthrough? | All worldbuilding scale | Layered | 1A |
| Q-0002 | What is the core loop at three scales: one session, one season, one lifetime? | Every system | Plan the day → act (explore, work, train, talk, fight) → time passes → the world responds; seasons bring events; life stages open new roles | 1A |
| Q-0003 | Time model: base unit, the scales (encounter, day, season, year), and what advances time | Exchange durations, aging, simulation | Encounter rounds; days split into time slots; multi-day activities resolved in summary; time advances only through engine actions | 1A |
| Q-0004 | Resolution model: dice, deterministic thresholds, cards, or mixed; number ranges | Attributes, skills, combat, trials | Mixed: shown odds from skill vs. difficulty, seeded randomness stored in the save, so the same action never rerolls on regenerate | 1A |
| Q-0005 | How is childhood played (prologue, full stage, or backstory only), and at what age does free play start? | Progression, content rating, slice scope | Short playable prologue; free play from about 15–16 | 1A or 3 |
| Q-0006 | What happens when the player character dies? Heir or successor play? | Legacy, institutions, exchange | Successor play (heir, apprentice or member of your institution) plus game-over option | 3 |
| Q-0007 | What is mana? | Magic, ecology, races, economy | Two-stage: drawn from the world, refined by the body | 1C |
| Q-0008 | What are the possible futures, and are they real? Distinguish possibility, probability and actuality | Law of Exchange, time, religion | Open by the director's request; decide the mechanical interface first (Q-0023) | 1D / metaphysics session |
| Q-0009 | Why is this age "unwritten"? | Title, history, long-term mystery | Open. The "fate once fixed, then broken" idea is one candidate only, **not canon** (director, 2026-12-15) | 1D |
| Q-0010 | Do souls exist, and what happens at death (ground truth)? | Resurrection, undead, religion, exchange | Discuss | 2 |
| Q-0011 | Limits of resurrection and of altering reality | Magic ceiling, bargains, death | Discuss | 2 |
| Q-0012 | Save, undo and Ironman policy: what should the player experience? | Law of Exchange | Free saves, outcomes fixed at acceptance from seeded streams; optional honour-mode Ironman later. Revert cannot be blocked on hosted Yumina; `persist: "player"` is unsuitable for exchange data (see `06-technical/save-policy-analysis.md`). No restrictions until decided and TE-03 is run | 1A |
| Q-0013 | Tone and content rating | Childhood, violence, bargains; publishing | Mature but not explicit (Yumina "Limited" rating) | 1A |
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
| Q-0024 | Default interaction: choice menus and map actions, or typed free text first? | Core loop, AI cost | Menus and map first; free text optional, parsed into validated commands | 1A |
| Q-0025 | Time slots per day; length of the year and seasons | Time model | 6 slots; year length placeholder until world sessions | 1B |
| Q-0026 | Number scales for attributes and skills (e.g. 0–100 with rank thresholds) | Progression, resolution | Decide placeholders in Session 1 Group B | 1B |
| Q-0027 | Approve PixiJS (bundled locally) as the 2D renderer? | Presentation, P0 | Yes, after TE-01 and TE-07 | Before P0 |
| Q-0028 | Where should the project live: new private repository, or an existing one (e.g. UWE-universal-world-engine)? | Repository organization | New private monorepo; see `07-production/repository-organization.md` | Director |
| Q-0029 | Name of the reusable framework | Framework, trademark | Provisional: **UWE — Universal World Engine** (DIR-32). Trademark check before any public use | Later |
| Q-0030 | Access for hosted experiments: the director's Yumina account and an iPhone | TE-01, TE-02, TE-03, TE-06, TE-07 | Director plays prepared test cards, or grants access | Before P0 |
| Q-0031 | Can the life simulator's patterns (and possibly code) be reused in the framework? It is the director's own work without a licence file | Framework | Reuse patterns, re-implement genre-neutrally | Director |
| Q-0032 | Licence of the framework if ever shared (proprietary, source-available, open) | Commercial | Keep proprietary until there is a reason to change (L-07) | Later |
