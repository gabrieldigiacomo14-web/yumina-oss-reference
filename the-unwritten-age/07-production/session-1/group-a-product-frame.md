---
id: PRD-S1-A
title: Session 1, Group A — Product Frame
status: decided in part — see group-a-review.md and DEC-0001 to DEC-0004
version: 0.1
date: 2026-12-15
depends_on: [PRD-S1, TEC-SAVESTATE, TEC-SAVE, GOV-REFS]
---

# Session 1, Group A — Product Frame

> **Outcome (2026-12-15):** the director refined these proposals. A1, A3 and A4 were approved with refinements, A2 as a direction only, and A5 remains open. The critical review and exact decisions are in [`group-a-review.md`](group-a-review.md) and the decision log. This document is kept as the original proposal.

Five decisions, presented in two parts:

- **Part 1 (presented first):** A1 Who makes the world · A2 How the player plays
- **Part 2 (presented next):** A3 Tone and rating · A4 Saving and reloading · A5 Childhood and starting age

Nothing here is approved. Each decision ends with a recommendation and a line for the director's verdict. Names of places and people in scenarios are throwaway examples, **not canon**.

---

## A1. Who makes the world? (Q-0001)

### The options

| | Option | In one sentence |
|---|---|---|
| a | **Fully authored** | Every place, person and secret is written by hand and the same for every player |
| b | **Layered canon** | The important world is written by hand; its fine detail is produced by our generators during development, reviewed, and fixed as canon |
| c | **Generated per playthrough** | Each new game builds a new world from rules (as in Dwarf Fortress or Caves of Qud's history) |
| d | **Layered canon + designated variation** | Like b, but some declared layers (ruin interiors, minor residents, resource spots, small events) vary between playthroughs |

### What it feels like — "The ruin under the Greyfen"

You hear in a tavern that there is a sealed ruin under a marsh called the Greyfen.

- **a / b:** every player's Greyfen ruin is the same. The ruin's history, its inscription and the principle of magic you can learn there are the same for everyone. A friend can tell you where the hidden door is. The story of who built it is carefully written.
- **c:** your world might not have a Greyfen. Instead, a ruin somewhere else, built by a civilization your friend's world never had. No guide can spoil it, but the story is only as good as the generator.
- **d:** everyone's world has the Greyfen ruin and its history. But in your playthrough the collapsed corridor is on the east side, the archive room holds different minor texts, and a different beast nests in the outer halls. The *truth* of the ruin is shared; the *route* is yours.

### Effects on other systems

| System | a | b | c | d |
|---|---|---|---|---|
| History and lost knowledge (Pillar V) | Deep, consistent mysteries | Same | Shallow unless generators are very good | Deep mysteries, fresh exploration |
| "Knowledge is power" (assessment 4.14) | Wikis spoil discoveries | Same | Unspoilable | Truths can be spoiled; layouts and details can't |
| Replay value | Low | Low–medium | High | Medium–high |
| Writing load for the director | Very high | Medium (write the skeleton, review generated detail) | Low (write rules) | Medium |
| Balance | Easiest | Easy | Hardest (every world must be fair) | Moderate (variation within bounds) |
| Simulation grammar | Unaffected | Unaffected | Must drive everything | Drives the variable layers |

### Technical implications

- In **b**, generated detail is not stored as huge text inside the card. It is stored as *seed + generator version*, and rebuilt on load (save-state type 2). This keeps saves small: every save of game state is capped at 5 MiB per request (1 MB working target), and the card itself does not need to ship pre-generated detail (the card has its own 10 MiB save limit). *Corrected 2026-12-15; see group-a-review.md, Part 3.*
- **d** uses the same machinery with a per-playthrough seed for the designated layers.
- **c** is the most demanding: generators must produce good history, cultures and geography at play time on a phone.
- References to consult when the generators are designed: Fantasy-Map-Generator and mapgen4 (geography), Caves of Qud's approach (history), Living Earth's cohort promotion (people).

### Trade-offs

The central trade is **authored meaning vs. fresh discovery**. a/b give the strongest story and mysteries; c gives endless discovery but weaker meaning; d tries to keep the meaning and still surprise.

### Recommendation: **d** (layered canon + designated variation)

The world's cosmology, continents, civilizations, major history, important characters and great secrets are authored and the same for everyone. Generators fill detail during development (reviewed before it becomes canon). A small, explicit list of layers varies per playthrough: ruin and dungeon interiors, minor residents, resource locations, small local events. The list itself is a design decision made system by system.

**Why:** it protects Pillar V's authored mysteries, keeps discoveries surprising on a second life, fits the save architecture, and gives a director who doesn't code a manageable writing load.

**Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## A2. How the player plays (Q-0002, Q-0024)

This decides what the player's hands and eyes are doing, minute to minute. It is the most consequential decision in Group A.

### A2.1 Moving and acting in the world

| | Option | Feels like |
|---|---|---|
| i | **Direct control on a map** | You move your character tile by tile (or by tapping a destination) through streets, forests and ruins drawn on screen; you touch things, see NPCs walking their routes, and fights happen on the same map |
| ii | **Location nodes and scene cards** | You pick a place on a map; a scene opens with illustrated cards and choices (Roadwarden, Citizen Sleeper, Sir Brante) |
| iii | **Text first** | You type what you do; an AI interprets it into game actions |

**Hybrid recommendation:** **i** for everything *local* (inside a settlement, a forest, a ruin, a battle), **ii** for *large-scale travel and long activities* (crossing a region, a week of study), **iii** *available but never required*: typed text for conversation and unusual actions, always converted into a validated game action.

### A2.2 How time flows on the local map

| | Option | Feels like |
|---|---|---|
| α | **Step time** (the world moves only when you act; each step or action costs game time) | DCSS, Brogue, Cataclysm: you can think as long as you like; a fire spreads one step each time you act |
| β | **Real time with pause** | NPCs and fire move continuously; you pause to issue orders (Kenshi) |
| γ | **Pure real time** | Action-game feel |

**Recommendation: α (step time).** It matches deterministic rules, works on a phone held in one hand, needs no background processing while the player hesitates, and makes environmental interactions readable (you *see* the steam spread one step at a time). Movement can still be animated smoothly between steps.

### A2.3 The shape of a day and a life

- **Day:** the day is divided into time slots. Inside a settlement or wilderness you play in step time; when you choose a long activity (a shift at the smithy, a morning of study, a day's travel) the game resolves it in summary, interrupting if something happens.
- **Season:** prices, weather, travel conditions, festivals, harvests and dangers change; the simulation creates opportunities (escort contracts in a hungry winter).
- **Life:** life stages open new roles; skills, knowledge, relationships, exchanges and institutions accumulate.

### What it feels like — "A morning in the valley" (recommended hybrid)

> **06:00.** You wake in a rented room above the tannery. The map shows the lane outside; the baker's boy is already walking his delivery route.
> You walk (step time) to the smithy. On the way, a puddle by the well has frozen overnight; your character slips one step (cold + water → ice → *slippery*). No AI was needed to decide that.
> **07:00–11:00.** You choose *Work a shift: apprentice smith* (a time-slot activity). The game resolves it in summary: wage paid, smithing practice gained, and an interruption: *the bellows leather has split*. You can patch it (smithing check, odds shown: 62%), go buy leather (walk to the tanner), or tell the master. You patch it. Success; the master's opinion of you rises.
> **Noon.** You type: *"Ask Mira about the lights she saw over the Greyfen."* The conversation is narrated by the AI; the *information* she can give comes from the game state (she was there two nights ago; her schedule recorded it). A rumor is added to your journal.
> **Afternoon.** You walk to the marsh edge. Fog lies on the water (cold air over warm water). A wolf pack's tracks cross the path. You can follow them, avoid them, or prepare. You decide to come back tomorrow with a lantern and a spear.

### Effects on other systems

| System | Effect of the recommended hybrid |
|---|---|
| Rendering | Requires real map art and movement on the local scale: the heaviest art and engineering commitment of the project. PixiJS or a 2.5D option must be tested at this workload (TE-01, TE-07) |
| Combat | Fights happen on the same grid as exploration; terrain, weather and the environment carry into combat naturally |
| Simulation grammar | Step time is exactly the granularity at which spread rules (fire, gas, water, sound) are easy to simulate and to show |
| Time model (Group B) | Local step = seconds to minutes; time slots for activities; summaries for long spans |
| AI cost | Zero AI calls required to move, work, fight, craft or train; AI used for conversation, description and judgment calls |
| Living world | NPC schedules are visible on the local map; regional/global tiers advance per day/month |
| Institutions (Pillar IV) | Managed partly on the map (your workshop is a real place you walk into) and partly through management screens, so management is not *only* menus |

### Technical implications

- Turn-based local maps keep the simulation cheap: one "tick" per player action, not 60 per second.
- The map must be *chunked*: only the current settlement/area and its neighbours are materialized (save-state types 2–4).
- Direct control on a phone needs good touch input (tap-to-move with path-finding, plus a context menu on tap). STGAAB-Visual-RPG already explored direct movement, camera and controls in a Yumina card and is the first reference to study for this.

### Trade-offs

- **i + α** gives the most interactive play and the strongest systemic feel, at the highest art and engineering cost.
- **ii alone** would be cheapest but becomes "a collection of menus", which the director has ruled out.
- **iii first** would make every action depend on paid AI and on interpretation, which conflicts with mechanical integrity.

### Recommendation

**A2.1 hybrid (i local, ii large-scale, iii optional) + A2.2 α step time + A2.3 the day/season/life structure above.**

**Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## A3. Tone and content rating (Q-0013)

### The options

| | Option | Means |
|---|---|---|
| a | **Limited rating, mature themes** | No explicit sexual content or gratuitous gore; serious themes (war, death, grief, bargains, injustice) handled seriously |
| b | **Limited rating, lighter tone** | Adventure-forward, darker themes softened |
| c | **Limitless (adult) rating** | Explicit content permitted |

Tone, separately: **grounded** (injuries hurt for weeks, money is tight, people die) · **heroic** (setbacks are temporary) · **grim** (the world grinds you down).

### What it feels like — "The broken arm"

Your character breaks an arm falling from the ruin's ledge.

- **a, grounded:** the description is plain, not graphic. For six weeks you can't use a two-handed weapon; smithing is impossible; your savings shrink; a physician's skill decides how well it heals; you might borrow a healer's skill from a future self, at a price.
- **b, heroic:** a potion and a night's rest fix it.
- **c:** as a, with permission to describe it graphically.

### Effects

- Childhood (A5) and app-store rating favour **a/b**.
- The Law of Exchange and Pillar III need real costs → **grounded** tone gives costs weight.
- Yumina: "Limited" requires every asset to be non-suggestive and safe for work; covers are reviewed.

### Recommendation: **a, grounded**, with care for tedium (injuries and survival matter but are never busywork, per the directive). **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## A4. Saving and reloading — the player experience (Q-0012)

Technical facts (source-verified, not hosted-tested): Yumina lets players regenerate, undo, revert, branch and restore checkpoints, and a card cannot block any of them. See `06-technical/save-policy-analysis.md`.

### The options

| | Option | Feels like |
|---|---|---|
| 1 | **Free saves** | Reload whenever you like; every reload is a new roll of the dice |
| 2 | **Free saves, fixed fate per decision** | Reload whenever you like, but an outcome is fixed at the moment you commit to it: reloading and making the same choice gives the same result. Reloading lets you *choose differently*, not *re-roll* |
| 3 | **Optional honour mode** | The player opts into a mode where reloads are allowed but recorded in the character's chronicle (and could, if wanted, affect something cosmetic) |
| 4 | **Enforced Ironman** | Reloading impossible. **Not possible on hosted Yumina**; only standalone or self-hosted |

### What it feels like — "The guardian's bargain"

At the ruin's door a stone guardian blocks the way. You are offered a Binding Bargain: *your odds of winning rise from 40% to 65%, but whatever happens, the Ashen Society learns your name and the archive's location.* You accept. You lose the fight and are badly wounded.

- **Option 1:** you reload to before the bargain, accept again, and this time win. The bargain's cost still happens, but its risk was erased by reloading.
- **Option 2:** you reload, accept again, and lose again: the outcome was fixed when you first committed. You learned something real, so you decline, go back to town, train for a week and return with oil and fire (the guardian is stone, but its joints are bound with old resin…). Reloading became *information*, not a lottery.
- **Option 3:** as 1 or 2, but your chronicle notes "the thread was rewound here".

### Effects

- **Law of Exchange:** option 2 keeps bargains and trials meaningful even with free saves.
- **Testing:** option 2 is the same mechanism (seeded random streams) that makes outcomes reproducible for testing.
- **Player comfort:** some players find "same result on reload" frustrating (it is known from tactics games that fix outcomes per save). Being clear about it in the interface matters.
- **Consistency:** in every option, a bargain's benefit and cost live together in run state, so a reload restores both or neither (never using player-level values for them).

### Recommendation: **2 as the default; 3 as an optional mode later.** No anti-reload restriction is built until the director approves and hosted test TE-03 confirms the behavior. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## A5. Childhood and starting age (Q-0005)

### The options

| | Option | Feels like |
|---|---|---|
| a | **Backstory only** | A creation screen: choose birthplace, family, upbringing; free play begins at about 15–16 |
| b | **Short playable prologue** | Five or six short playable moments between about ages 6 and 14; each sets traits, early skills, relationships; free play at about 15–16 |
| c | **Full childhood stage** | Childhood is played in seasons over years (I Was a Teenage Exocolonist style), with school, chores, friendships and small adventures |

### What it feels like — option b, "The flood year"

> **Age 9.** The river floods your village. You have one scene: help your father save the grain store, run to warn the miller's family, or follow your older sister to rescue the goats. Each choice is played in step time on a small map.
> You run to the miller's. You arrive in time; their daughter, Anwe, remembers it all her life. Your character gains a little *courage* and *endurance*, and Anwe becomes a lasting relationship.
> Ten years later, Anwe runs the mill. In a hungry winter (the simulation), she sells you grain below market price, because of that night.

### Effects

- **Progression (Pillar I):** childhood moments seed talents and traits without a class choice.
- **Living world:** childhood friends and family are real NPCs who age, marry, move away or die. This is one of the strongest emotional hooks available.
- **Rating:** child characters in danger must be handled with care (A3).
- **Scope:** b is a few hand-made scenes; c is a whole game stage.

### Recommendation: **b**, with free play starting around 15–16 (the exact age depends on the cultures and races designed later), and **c** kept as a possible later expansion. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## After the director's verdicts

Approved items become DEC entries in the decision log, Q-0001/0002/0005/0012/0013/0024 are closed or updated, and the core-loop document (`01-vision/core-loop.md`) moves from `idea` to `direction`. Then Group B (time and resolution).
