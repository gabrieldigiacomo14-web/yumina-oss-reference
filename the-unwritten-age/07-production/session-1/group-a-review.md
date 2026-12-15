---
id: PRD-S1-A-REVIEW
title: Session 1, Group A — Critical review of the director's refinements
status: review (feeds DEC-0001 to DEC-0004 and Group B)
version: 0.1
date: 2026-12-15
depends_on: [PRD-S1-A, TEC-SAVESTATE, TEC-AUDIT, GOV-REFS]
---

# Critical review of the Group A refinements

The director refined A1 to A5 and asked for a critical review before anything is recorded. This document gives that review: contradictions, implications, exploits, unintended consequences, opportunities and comparable games. It also gives the two technical checks that were asked for:

- **Part 2:** whether live movement can coexist with a deterministic simulation on hosted Yumina
- **Part 3:** the exact scope of the 5 MiB and 10 MiB limits

Evidence codes, as elsewhere: **S** = read in source, **R** = observed at runtime, **D** = documentation, **H** = hosted test (none yet), **I** = inference.

---

## Part 1 — Review, decision by decision

### A1. Four layers: fundamental canon, established world, variable content, emergent history

**What is strong.** The four-layer split is better than the original option d. "The past is established; the future is unwritten" is a clear rule that tools, writers and the AI narrator can all follow. It also fits the game's theme, a world whose age is not yet written.

**Contradictions and tensions.**

1. **Authored characters against emergent history.** Layer 2 contains important authored people (a queen, an archmage, a prophet). Layer 4 lets wars, plagues and politics run freely. Either the simulation may kill or depose authored characters, which weakens any story written around them, or they are protected, which makes the world feel staged (the "essential NPC" problem known from Bethesda games). **A rule is needed for each authored entity:** *protected*, *protected until the game has started*, or *fully mortal*. Crusader Kings III starts from an authored map and authored rulers and then lets everything change. That works because nothing is written to depend on any one ruler surviving.
2. **Authored mysteries against a changing world.** Pillar V's mysteries (the Greyfen ruin) are layer 1 and 2 truths, but their *locations* are layer 2 places that layer 4 events can change. A war can burn the library that holds the key text. Either some knowledge sources must be indestructible, or every essential truth must be reachable from more than one source. **Proposal: redundancy, at least two independent routes to every essential truth.** This is common practice in immersive sims (Deus Ex designs several routes to the same goal).
3. **Lore that goes out of date.** Yumina's AI narrator reads lore entries. If an entry says "House Varn rules the valley" and the simulation has since removed House Varn, the narrator will contradict the game. **Therefore lore about anything in layers 3 and 4 cannot be static text.** It must be written from game state as the game runs (a short "current situation" summary), and static lore entries must keep to layers 1 and 2. This strengthens the existing rule that the engine is the authority.
4. **"The past is established" against future time magic.** The temporal exchange (future selves) is about the future, so there is no conflict today. But if later sessions ever let exchanges or magic change the *past*, this rule breaks. It is worth stating the rule now as "the past *before the game begins* is fixed", and leaving open what the player's own past can become (Q-0015 and the reachability questions remain open).
5. **Where layer 3 ends and layer 4 begins.** A wolf population is generated at the start (layer 3) and then grows, shrinks and migrates (layer 4). The boundary is *time*: layer 3 is the state when the game starts, and everything after belongs to layer 4. This should be written down so the save system can tell them apart. It matches save-state kinds 2 (procedural) and 4 (persistent changes).

**Gameplay implications and opportunities.**

- Different players experience different histories, which makes the world worth discussing between players ("in my world the Salt League won").
- The player becomes a cause of history. Their deeds should appear in the world's chronicle and be remembered by institutions, much as Dwarf Fortress records an adventurer's deeds in its legends.
- A *world chronicle* screen would make emergent history visible. Without one, players never notice most of what the simulation did.

**Risks and exploits.**

- **Runaway outcomes.** Simulations drift to dull or broken states, such as one kingdom conquering the map (a well-known complaint about Mount & Blade II: Bannerlord) or an economy collapsing. Layer 4 needs *stabilising pressures*: overextension, rebellion, succession crises, plague and famine. It also needs automated long-run tests that simulate many centuries from many seeds and flag degenerate worlds (the testing role of the planned testkit). RimWorld's storyteller is the extreme example of directed pressure. We want something milder, built from the world's own causes.
- **Players steering history mechanically.** If the player learns that assassinating one figure always triggers a war that makes weapons valuable, they can farm it. This is acceptable as emergent play, but outcomes should vary with circumstances.
- **Deliberately degenerate worlds.** A player could wreck the world for fun. That is their right in a sandbox, provided the game stays playable.

**Technical implications.**

- Emergent history grows without limit. It must be stored as save-state kind 5 (historical summaries): old events compressed into chronicle entries with lasting effects, not kept as full event logs.
- Every distant civilization must run at an aggregated scale (regional and global tiers). A full lifetime of history must fit both the CPU budget of a phone and the save budget.
- The world generator and the history simulation must be versioned together. A save from simulation version 3 loaded into version 4 must either migrate or keep running its old rules (see generator versioning in `save-state-architecture.md`).

**Assessment: approve, with three additions:**

- a protection status for each authored entity
- redundant routes to essential truths
- lore for layers 3 and 4 generated from state, never static

These are recorded as **proposed amendments**, not adopted. See open questions Q-0033 to Q-0035.

---

### A2. Mixed control, with the time and movement architecture left open

**What is strong.** Keeping combat and movement architecture open is right. The earlier recommendation (step time everywhere) was made before the live-movement evidence below was examined.

**Tensions.**

1. **Live movement against Act → Resolve → Commit → Narrate.** That pipeline assumes discrete actions. Continuous movement produces no "turns" to narrate. **Resolution:** movement is a stream of small engine-checked *moves* (crossing a tile boundary, opening a door, entering a zone) that never call the AI. Only *meaningful events* (meeting someone, discovering something, a fight starting, an activity finishing) pass through the narrate step. This is how STGAAB already works (Part 2).
2. **Free text against mechanical integrity.** Optional typed input is fine as long as typed text is always turned into a *proposed* action that the engine validates. AI-judged outcomes are discussed under A4, since they break reproducibility.
3. **"Specialized interfaces for institutions" against "not a management interface".** The danger is that late-game play drifts into menus, as in many life sims once the player owns a business (Kenshi's base-building and Mount & Blade's fief management both fall into this). **Proposal:** every management action has a *place* and a *person* in the world. You walk into your guild hall to give an order, and a steward reports to you in person. Menus are shortcuts, not the only way. An approach worth studying is Kingdom Come: Deliverance II's town management through characters.
4. **Mobile controls.** A phone is the primary target. Direct control on a small touchscreen means tap-to-move with pathfinding, or a virtual stick (STGAAB offers both a live mode and a "classic" step mode, see Part 2). Precise real-time tactics on a phone are hard; this weighs on combat (Group B).

**Opportunities.** A clock that can run fast, slow or stopped allows *the same place to be played at different speeds*: walking a market in near real time, crossing it in seconds during travel, or stopping time entirely for a delicate decision. Very few RPGs do this well. Kenshi (real time with pause plus fast-forward) and Mount & Blade (a live campaign map with separate battles) are the closest examples.

**Assessment: the general direction is sound and can be recorded.** Time and movement architecture moves to Group B.

---

### A3. Serious, mature high fantasy with emotional variety

**What is strong.** Requiring celebration, family life and peaceful accomplishment alongside war and suffering avoids a known weakness of "mature" fantasy: unrelenting grimness that makes consequences feel arbitrary.

**Tension and an unintended consequence.** Tone is not only writing. Peaceful accomplishments only feel meaningful if there are *mechanics* for them: festivals that change relationships, marriages that change households, craftsmanship that earns reputation, children who grow up. Otherwise the peaceful parts become text that is read and then forgotten, and the game's actual play becomes mostly combat. **Implication:** the systems list should give "ordinary life" mechanics the same weight as combat. Stardew Valley and The Sims show peaceful mechanics carrying a whole game, and Crusader Kings shows family life carrying political weight.

**Technical note.** On hosted Yumina, rating is a platform setting checked by the platform's own review. The OSS source does not show the hosted review rules, so platform restrictions are recorded as **to verify** (H), as the director asked. A standalone release will have its own rating process (app stores, ESRB/PEGI), and mature themes with violence typically land in a teen or mature bracket. This is noted, not researched yet.

**Assessment: approve as written.**

---

### A4. Ordinary saving; benefit and cost restored together; reproducible outcomes

**What is strong.** It is player-friendly, and "change your preparation, not your luck" is a good design principle.

**Problems to solve. These are real, not hypothetical.**

1. **"An identical game state" almost never recurs.** In a living world with live movement, two attempts are never from *exactly* the same state: an NPC has taken one more step, a second of game time has passed. If the random draw depends on the whole state, every reload rerolls anyway and the rule means nothing. If it depends on almost nothing, the same lock fails forever whatever you do, which feels broken. **The real design question is what an outcome is keyed to.** Proposal for Group B:
   - each outcome draws from a stream keyed by **actor, verb, target, and an attempt counter**, plus a **coarse time window**
   - all *relevant* circumstances (skill, tools, light, weather) change the **odds**, not the draw
   - so a reload changes the result only if circumstances or the time window change, or after a genuine retry
2. **The waiting exploit.** If time is part of the key, a player can reload, wait one minute and try again. A coarse window (an hour or a day, varying with the action) limits this. Fully preventing it is not desirable: the director has said not to impose unnecessary restrictions. **Proposal: accept mild rerolling through time and preparation; prevent only the free "reload, repeat the same action" loop.**
3. **The irrelevant-change exploit.** If *any* change to equipment re-keys the draw, the player swaps a ring and rerolls. Hence: circumstances change odds, not the key.
4. **Retries.** Trying to pick the same lock again a moment later should be a *new* attempt, which is the attempt counter. But on reload the counter is restored too, so the first attempt after reload repeats the original first attempt, as intended.
5. **AI-judged outcomes cannot be reproduced.** A language model gives different answers to the same question. If the AI decides whether a guard believes a lie, reloading rerolls the AI. **Therefore any outcome with mechanical effects must be decided by the engine**, for example a persuasion check whose odds the AI may *inform* (by classifying the argument into declared categories) but not decide. Otherwise those outcomes are explicitly rerollable. This strengthens the existing AI-authority contract.
6. **Yumina's "regenerate" (swipe).** It restores the state from before the reply and asks the AI again (S). If our engine commits *before* narration, regenerating changes only the prose, which is correct. If anything mechanical were decided inside the AI reply, a swipe would reroll it. The commit-before-narrate rule already prevents this.
7. **Debounced saving and reverts.** In live movement the state is written every few seconds (STGAAB: 0.7 s after the last change, at least every 4 s). A crash or revert can lose up to a few seconds of movement. This is harmless, but the latest *committed* outcome must be saved immediately, not after a delay; otherwise a player could close the tab during the delay to escape a result.
8. **Benefit and cost together.** This is already guaranteed by keeping both in run state, never in `persist: "player"` variables (ADR-0003).

**Comparable games.** XCOM (2012) and XCOM 2 fix the random seed per save, so a reload repeats outcomes. Players disliked it when the same shot kept missing, and XCOM 2 made "Save Scum" a toggle. Divinity: Original Sin 2 and Baldur's Gate 3 reroll freely. Into the Breach shows outcomes in advance and has no randomness in core actions. **Lesson:** reproducibility needs to be *visible* (show the odds, and say what changing preparation will alter), or players read it as a bug.

**Assessment: approve the principles.** The keying model and the AI-judgement rule go to Group B.

---

### A5. Childhood and lifetime development: not yet decided

**Agreement.** Lifetime development is a pillar, and a five-scene prologue undersells it. Keeping this open is reasonable.

**Honest counterweights.**

1. **Pacing at the start.** The first hour decides whether players stay. Long playable childhoods are rare because players want agency, danger and the open world early. I Was a Teenage Exocolonist succeeds because childhood *is* the whole game. Fable kept childhood to a short prologue. Crusader Kings III makes childhood a few education choices and events, played as a parent rather than as the child.
2. **Scope.** Childhood needs its own content: child-appropriate activities, schools, games, family scenes. Much of it is used once per playthrough. Accelerated play with selected formative moments gives most of the value for a fraction of the content.
3. **Content safety.** Mature themes (A3) and playable children require care: what dangers a child can face and how harm is shown. This needs explicit rules.
4. **Long-lived races multiply the problem.** If an elf-like race matures over a century, *childhood length* cannot be played at human pace. Development stages must be defined **by stage, not by years**. Time compression must scale with the race, and the world simulation must handle a child whose childhood spans several human generations of history. This also affects how much history happens in one character's lifetime, which in turn affects layer 4 and save size.
5. **Balance between races.** A long childhood means more formative experiences, so more traits and skills. Either development is normalised per stage or races differ deliberately. This is a balance decision for the races session.
6. **Replays.** Experienced players need the accelerated option, which the director has already listed.

**Opportunities.**

- Childhood as the place where the player *discovers the systems in miniature*: play-fighting teaches combat, chores teach crafting, a grandmother's stories teach history.
- Early relationships that become lifelong NPCs (A5's "flood year" example), and early magical sensitivity as the first hint of the exchanges.
- Mentors chosen in childhood who matter in adulthood.

**Technical implications.**

- A **stage model**: each race defines its stages, their durations, and which systems are open in each stage.
- **Larger time steps** during childhood, using the same common clock (Group B).
- A **formative-experience catalog** written as data.

**Assessment: keep open.** A focused "Childhood and Development" group is proposed for a later session, once the races and the time model exist. The approaches to compare there are the four the director listed:

- detailed playable childhood
- accelerated childhood
- selectively playable formative years
- optional accelerated character creation

Q-0005 is updated.

---

## Part 2 — Can live movement coexist with a deterministic, multi-scale simulation on hosted Yumina?

### Evidence

**STGAAB-Visual-RPG (S, read-only reference)** already runs live movement inside a Yumina card. In its baseline card (`Labyrinth_Survival_Living_World_RPG_11_35_0.json`):

| File | What it shows |
|---|---|
| `livewalk.js` | The body has a **floating-point position on a hidden tile grid**. Crossing into a new tile is an engine-checked *move* (stamina, exits, traps, noise). **One world clock** in time units (1 TU = 0.3 game seconds); the world runs at a chosen multiple of real time (default 7× in fights, 10× while travelling, chosen after a phone test the author reports). Player and monsters run on the same clock, "so their numbers stay fair" |
| `time.js` | Every action costs game time (a step, a swing, putting on armour, resting an hour). Several separate clocks for its own setting |
| `combat.js`, `rng.js`, `chronicle.js` | Seeded random numbers for combat and daily chronicle events |
| `save.js` | Engine state is written to one variable, **debounced** (0.7 s after the last change, and at least every 4 s while time keeps running), via `setVariable` |
| A "classic" movement option | Step-by-step movement remains available as a setting (`prefs.move`) |
| `index.tsx` | Saves immediately when the page is hidden, closed or unloaded |

This is evidence that live movement works in a Yumina card (S). The author reports an iPhone test in the code comments, which we have **not** verified (not H). It is a reference only: its code is not reused, and its licence is not yet checked (reference register).

### Analysis (I)

Live movement and determinism are compatible if the simulation separates **simulation time** from **screen time**:

1. **Fixed-step simulation.** The engine advances in fixed, whole-number ticks (say 0.1 or 0.25 game seconds), never by frame duration. Player input is sampled into *commands* at tick boundaries ("move toward tile X", "open door").
2. **Interpolated rendering.** The renderer draws positions between ticks for smooth movement. The frame rate never affects the outcome.
3. **One clock, many speeds.** The same tick loop runs at:
   - **0×** (paused, or step mode: advance only when the player acts)
   - **1× to 10×** (live movement)
   - **hundreds or thousands ×** (accelerated activities: a day of work in seconds, interrupted by events)

   Turn-based, real time with pause, and accelerated time are then *speeds of the same clock*, not different engines.
4. **Aggregated scales.** Regional and global tiers do not run per tick. They advance in their own fixed steps (a day, a month), on the same clock, with watermarks recording how far each has run.
5. **Step-size invariance (the hard requirement).** A region simulated from day 10 to day 40 must give the *same* result whether it is computed in one catch-up or day by day while the player watches. Otherwise **looking changes the world**, and a player can reroll a region by travelling back and forth. The method: each tier always computes in *its own* fixed steps (catch-up runs the same daily steps, only faster), and its random draws are keyed by (tier, entity, step index), never by when the computation happened.
6. **Determinism limits.** Floating-point maths can differ slightly between devices and JavaScript engines in rare cases (mainly transcendental functions). For outcomes that must replay exactly (tests, reproducible saves), the simulation core should use integer or fixed-point arithmetic for authoritative quantities, and keep floating point for presentation. This is a known practice in deterministic games, such as lockstep RTS engines.
7. **Hosted constraints (S and I):**
   - The card runs only while open, so there is no simulation while the app is closed. Elapsed time is computed on return by catch-up, if wanted.
   - Mobile browsers throttle hidden tabs, so the clock should **pause when hidden** and save at once. STGAAB does both: it writes its save immediately when the page is hidden or closed, and its live loop skips work while hidden (S, `index.tsx`).
   - Saving live state every few seconds with `setVariable` sends the *whole* variable set each time (S). At large state sizes, use `patchVariables` and save only the domains that changed. Narrative checkpoints are separate (each narrated reply stores a snapshot).

**Conclusion (I, supported by S):** yes, the combination is technically plausible on hosted Yumina, with the five design rules above. It is not yet verified on the hosted service or a physical phone. Proposed experiment **TE-11** (in `06-technical/experiments.md`): a fixed-step live-movement sandbox measuring tick cost, replay equality from recorded input, and save traffic at 1, 4 and 10 seconds. Running it would be a technical experiment, not game implementation, and still needs the director's go-ahead.

---

## Part 3 — The 5 MiB and 10 MiB limits, exactly

Source: Yumina at the audited commit (`a302f56`). All rows are **S** unless marked I. None are hosted-tested (H pending, TE-01/TE-02).

| Limit | Exact scope | Source | Applies to |
|---|---|---|---|
| **5 MiB** (5 × 1024 × 1024 bytes) | The raw HTTP request body of **every `/api/*` request** except the two world-save routes below. Counted in bytes as received, before JSON parsing, including requests without a declared length. Over the limit → HTTP 413 | `server/src/middleware/request-body-limit.ts`; `MAX_REQUEST_BODY_BYTES` in `shared/src/constants/limits.ts`; applied globally in `server/src/index.ts` | Saving **game state** (`PATCH /api/sessions/:id/state`, used by `setVariable` and `patchVariables`), sending messages, and all other API calls during play |
| **10 MiB** | The raw request body of **creating a world** (`POST /api/worlds`) or **saving a world** (`PATCH /api/worlds/:id`). The comment says these "contain the complete project JSON" | same files; `MAX_WORLD_SAVE_BODY_BYTES` | Saving the **card itself** in the editor: lore, variables, rules, behaviours and the **custom interface code, including bundled libraries** (so PixiJS's ~1 MB counts here) |
| Not covered by either | Image, audio and other **assets**, which are uploaded separately (images 10 MB, audio 25 MB, fonts 5 MB, other 10 MB per asset) | `limits.ts` | Art and sound |
| 64,000 characters | Values of `persist: "player"` variables; longer values are silently not saved | earlier audit | Player-level data shared across runs |
| Route limits shadowed (I) | Some routes declare larger limits (messages and completions: 24 MiB). Because the global 5 MiB middleware runs first on all `/api/*` paths, those larger limits appear never to be reached. Inferred from middleware order, not tested | `index.ts` order; `routes/messages.ts`, `routes/completions.ts` | Nothing we plan to send |
| Developer game API (different product path) | The engine's game-turn path declares an 8 MiB card limit and a 4 MiB session limit | `engine/src/game/world-turn.ts`, `server/src/lib/game-link/world.ts` | Only for a standalone game calling a Yumina server, not for a hosted card |

**Correction.** Group A's A1 text said generated detail "keeps the card under Yumina's 10 MiB card limit". That sentence was imprecise. The **10 MiB limit concerns the card** (definition and code), saved in the editor. The **5 MiB limit concerns every save of game state during play**. Seeds-instead-of-stored-detail helps *both*: the card does not have to ship pre-generated detail, and saves do not have to store it. But the binding constraint for a growing world is the **5 MiB state request**, with 1 MB as our working target. The A1 text has been corrected.

---

## What is recorded

| ID | Content | Status |
|---|---|---|
| DEC-0001 | A1: four-layer world authorship; past established, future unwritten | Approved by the director; amendments Q-0033 to Q-0035 proposed, not adopted |
| DEC-0002 | A2: mixed-control interactive RPG direction; time and movement architecture **not** decided | Approved (direction only) |
| DEC-0003 | A3: serious, mature high fantasy with emotional variety; no explicit content required | Approved; platform restrictions to verify |
| DEC-0004 | A4: ordinary saving; benefit and cost restored together; reproducible outcomes from controlled randomness; preparation can change results; optional honour or Ironman mode later | Approved (principles); keying model to Group B |
| — | A5: childhood | **Open** (Q-0005 updated) |
