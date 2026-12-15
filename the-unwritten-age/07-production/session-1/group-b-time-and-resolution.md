---
id: PRD-S1-B
title: Session 1, Group B — Time and Resolution
status: proposal (awaiting the director's decisions)
version: 0.1
date: 2026-12-15
depends_on: [PRD-S1-A-REVIEW, DEC-0001, DEC-0002, DEC-0004, TEC-ARCH, TEC-SAVESTATE]
---

# Session 1, Group B — Time and Resolution

Group B decides **how time passes** and **how the game decides what happens**. Every other system depends on it: movement, combat, magic, training, aging, exchanges, the living world and saving.

Eight decisions in three parts:

| Part | Decisions | Theme |
|---|---|---|
| **1** | B1 The common clock · B2 Local movement and time flow · B3 Tactical encounters | How time flows |
| **2** | B4 Activities and durations · B7 Simulation scales and catch-up | How long things take, and how the world keeps up |
| **3** | B5 Resolving uncertain actions · B6 What an outcome is keyed to · B8 Where the AI fits | How outcomes are decided |

Nothing here is approved. Names and numbers are placeholders. Scenarios use throwaway names, **not canon**.

**What is already fixed by earlier decisions:**

- one common clock for all systems (DEC-0002)
- activities have durations, and time slots are at most for schedules (DEC-0002)
- deterministic engine authority with controlled randomness; Act → Resolve → Commit → Narrate (DIR-29)
- reproducible outcomes that preparation can change (DEC-0004)
- no paid AI for routine actions (DIR-21)

**Technical background** for this group: `group-a-review.md`, Part 2 (live movement on a deterministic clock is plausible on hosted Yumina if simulation time is separated from screen time; not yet hosted- or phone-verified; experiment TE-11 proposed).

---

# Part 1 — How time flows

## B1. The common clock

### What must be decided

1. The **base unit** of game time.
2. Whether the clock can run at **different speeds** (stopped, live, accelerated).
3. The role of **schedules** (time slots).

### Options for the base unit

| | Option | Means | Strength | Weakness |
|---|---|---|---|---|
| a | **Game seconds (whole numbers)** | Everything is counted in whole game seconds since the world began | Simple; fine enough for combat; a 60-year life is about 1.9 billion seconds, which still fits exactly in JavaScript numbers | Sub-second combat timing needs a finer unit |
| b | **Ticks of a fixed fraction** (e.g. 1 tick = 0.1 or 0.25 game seconds) | Like a, but finer | Smooth live movement and fine combat timing | A slightly larger number; still exact |
| c | **Minutes or time slots** | Coarse | Simple for life-sim play | Cannot express movement or combat, so needs a second clock, which contradicts DEC-0002 |

### Clock speeds

One clock, several speeds:

| Speed | Used for |
|---|---|
| **Stopped** | Thinking, menus, conversations, a turn-based decision |
| **Live** (×1 to ×10 real time) | Walking a town, exploring |
| **Fast** (×60 to ×10,000) | Working a shift, resting, travelling, studying: the world runs quickly until something interrupts |
| **Leap** (days to months in one step) | Aggregated simulation for long activities (B7) |

### Schedules

Time slots (dawn, morning, midday, afternoon, evening, night) are labels *on top of* the clock. A shop opens "in the morning slot"; an NPC's routine says "evening: tavern". The slots never measure how long an action takes.

### What it feels like

> At 14:32 you finish haggling (clock stopped while you chose). You walk out (live, ×5). You decide to study at the library until supper (fast). The clock spins to 17:10, when a messenger interrupts: the study gave 2 h 38 min of progress, not "one slot".

### Effects

- **Exchanges:** durations like "for seven days" or "until the next new moon" are exact.
- **Aging and history:** the same clock drives years and centuries.
- **Save size:** one number for the current time, plus each tier's watermark.

### Technical implications

- An integer clock is the foundation of determinism and of step-size invariance (B7).
- The calendar (year length, months, seasons) is **content**, decided in the world sessions. B1 only needs a placeholder.

### Recommendation: **b** (fine fixed ticks, whole numbers) with the four speeds, and time slots for schedules only. The exact tick length is set after TE-11. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## B2. Local movement and time flow

How does the world move while you walk through a town, a forest or a ruin?

### The options

| | Option | Feels like | Examples |
|---|---|---|---|
| a | **Step mode only** | The world moves only when you act. Each step costs game time | DCSS, Brogue, Cataclysm: Dark Days Ahead, Caves of Qud |
| b | **Live mode only** | The world moves continuously at a chosen multiple of real time; you move freely | Stardew Valley, Kenshi (with pause), STGAAB's live walk |
| c | **Live by default, with stop and step available** | Normally live. Opening a menu, starting a conversation or an aimed action stops the clock. A setting or key switches to step mode at any time | STGAAB (live walk plus a "classic" mode); Kenshi's pause; Pillars of Eternity's slow mode |
| d | **Context decides** | Live in safe places (towns, fields), automatic step mode in dangerous places (ruins, hostile land) | Many roguelike-adjacent games change pace by place |

### What it feels like

**c, "The market":**

> You walk through the market at ×5. Stalls open, a pickpocket drifts towards a merchant, rain begins (live). You tap the pickpocket: the clock stops and a context menu appears (*watch*, *shout*, *grab*, *ignore*). You choose *grab*; the engine resolves it, and live time resumes.

**a, the same market:**

> Every step you take, everyone else takes one too. You can count exactly how many steps the pickpocket is from the purse. It is precise and tactical, but walking through a city step by step is slow.

**d, "The ruin":**

> You walk to the ruin's mouth in live mode. As you cross the threshold, the game switches to step mode: "*Danger. The world now waits for you.*"

### Effects

| System | Effect |
|---|---|
| Simulation grammar | All options work with a fixed-tick engine. Spreading rules (fire, water, gas) advance per tick in every mode |
| Stealth and perception | Live mode makes timing feel natural; step mode makes it exact and exploitable (waiting one step at a time) |
| Mobile | Live mode with tap-to-move suits phones. Step mode needs many taps or a "walk until something happens" command |
| AI narration | None needed for movement in any option |
| Fairness | In all options, player and NPC actions cost time from the same clock (as in STGAAB), so speed and load matter equally for everyone |

### Technical implications

- On the engine side, all four options are the *same* engine. They differ only in **who advances the clock**: real time, or the player's actions. This is why the decision can partly wait for TE-11.
- Live mode needs smooth drawing between ticks, pause-when-hidden, and save debouncing with an immediate save for committed outcomes (group-a-review.md).

### Trade-offs

- **a** is the most precise and the cheapest, but the least "visual RPG".
- **b** feels best but loses precision in danger.
- **c** keeps both, at the cost of more interface work and two modes to test.
- **d** is elegant, but switching may surprise players, and *why* a place is dangerous must be clear.

### Recommendation: **c**, with **d** as an optional assist (the game *suggests* stopping when danger appears, and the player chooses). Final choice after TE-11. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## B3. Tactical encounters

What happens when a fight, a chase or another tense, precise moment begins?

### The options

| | Option | Feels like | Examples |
|---|---|---|---|
| a | **Turn-based on the same map** | Initiative order; each side acts in turn | XCOM, Divinity: Original Sin 2, Baldur's Gate 3 |
| b | **Time-cost (action-point) on the same map** | No rounds. Every action costs time (a dagger stab 0.8 s, a greatsword swing 2 s, drinking a potion 3 s); the world stops while you choose and resumes until it is your turn again. Fast actors act more often | Cataclysm: DDA, ToME, DCSS's action costs; STGAAB's time units |
| c | **Real time with pause on the same map** | Continuous fighting; pause to give orders | Baldur's Gate (1998), Pillars of Eternity, Kenshi |
| d | **A separate battle screen** | Leaving the world map for a dedicated battle | Mount & Blade's battles, older JRPGs |

### What it feels like: "Wolves at the ford"

Three wolves come out of the reeds while you cross a ford, knee-deep in water.

- **b (time cost):** the clock stops. Your options show their costs: *Spear thrust 1.2 s*, *Step back to the bank 1.8 s (water slows you)*, *Throw the torch 0.9 s*, *Shout 0.5 s*. You throw the torch, and it lands hissing in the shallows: water puts out fire. The wolves are quick (0.6 s per bite) and act twice before your next action. The water slows everyone, wolves included.
- **a (turn-based):** each wolf takes a full turn, then you do. It is clean, but the water's slowing is only a movement penalty, and speed differences are coarser.
- **c (real time with pause):** the fight runs live; you pause, order a retreat, unpause. It is very fluid on a keyboard, and hard on a phone.
- **d (separate screen):** the scene changes to a battle map of the ford. It is clear but breaks the "same world" feeling, and the environment must be copied into the battle.

### Effects

| System | b (recommended for study) | a | c | d |
|---|---|---|---|---|
| Physics and materials | Same map, same rules, same clock | Same map | Same map | Must copy the environment |
| Speed, agility, load, injuries | Directly change how often you act | Coarse (initiative) | Natural | Depends |
| Magic | Casting time is a real cost; interrupts possible | Per-turn | Natural | Depends |
| Groups and companions | Each actor has its own timing; many actors work | Clear | Hard to control on a phone | Clear |
| Large battles (an institution at war) | Too slow for hundreds; needs aggregation | Same | Same | Suits armies |
| Phone | Good (stopped clock while choosing) | Good | Poor | Good |
| Reproducibility (DEC-0004) | Exact | Exact | Exact only with fixed ticks and recorded input | Exact |

### Technical implications

- **b** is the natural form of a fixed-tick clock, since actions are scheduled events in game time. **a** can be built on top of the same engine (rounds of fixed length). **c** is b with the clock running live. **The engine for a, b and c can be one engine.** Choosing now mainly fixes the *design and interface*, not the architecture.
- Battles of armies (institutions at war) probably need a separate, aggregated resolution at regional scale, whatever is chosen here.

### Recommendation: study **b** (time cost on the same map) as the default for personal encounters, with an optional live-with-pause mode, and **aggregated resolution** for large battles. Do not finalize until the combat session, as the director asked. **Director's verdict:** ☐ approve as working direction ☐ reject ☐ combine ☐ revise — notes:

---

# Part 2 — How long things take, and how the world keeps up

## B4. Activities and durations

Working, studying, training, crafting, research, travel, recovery.

### The options for resolving a long activity

| | Option | Feels like |
|---|---|---|
| a | **Run it at fast speed** | The clock spins at a high multiple; you watch the world move (the sun sets, NPCs go home) until it ends or is interrupted |
| b | **Resolve in chunks with interruption checks** | The activity is split into chunks (say, 15 minutes or 1 hour). Each chunk applies progress, costs and the world's events; an interruption stops the activity and returns control |
| c | **Resolve in one step** | A summary appears at once: "You studied for 6 hours" |
| d | **Activity plans** | Queue several activities ("work till noon, train till evening, sleep") and let them run, interrupted by events (as in The Sims' queues, or Kenshi's jobs) |

### What it feels like: "Six hours at the forge"

> You choose *Forge a sword (about 6 h, skill 34 vs. difficulty 40)*. The clock spins (a, for atmosphere) while chunks resolve underneath (b). After 2 h 15 min: *your apprentice has burned her hand.* You stop and help (dressing a burn: a medicine check), then resume. The sword is finished at 21:40, an hour late. Its quality is decided by the forging check plus the interruption.

### Effects

- **Progression:** training and study gain skill per *time spent* under *conditions* (teacher, tools, fatigue). Durations give the five pillars real weight (a skill takes months).
- **The living world:** interruptions come from simulation (weather, NPC needs, threats), not random tables only.
- **Exploits:** the classic "train 24 hours a day" problem. Fatigue, hunger, sleep and diminishing returns per day must limit it. These are needs systems, decided later.
- **Childhood:** larger time increments use the same mechanism (A5, open).

### Technical implications

- Chunked resolution with interruption checks is cheap and deterministic. The chunk length can vary per activity.
- Activity progress is part of the state (an interrupted sword is a half-made blade, saved as a dynamic instance).

### Recommendation: **b** underneath, **a** as the visible presentation (skippable), and **d** (plans) as an opportunity for later. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## B7. Simulation scales and catch-up

### Three tiers on one clock

| Tier | What runs | Step (placeholder) | Detail |
|---|---|---|---|
| **Local** | The area around you: individuals, objects, fire, weather cells | Each tick | Full |
| **Regional** | Nearby settlements and wilderness: NPC routines summarised, markets, crops, wildlife populations | Hourly or daily | Aggregated, with "promotion" to full detail when you arrive |
| **Global** | Civilizations, wars, trade, religion, climate | Daily to monthly | Highly aggregated |

### What must be decided

1. **Step-size invariance:** must a region's history be the same whether it was computed day by day or in one catch-up? *(Recommendation: yes. Otherwise looking changes the world, and travelling back and forth rerolls regions.)*
2. **Time while the game is closed:** does game time pass in the real world's absence?

| | Option | Feels like |
|---|---|---|
| i | **No:** game time passes only while playing | Like most RPGs. Leaving for a week changes nothing |
| ii | **Yes:** real time adds game time on return | Like Animal Crossing. A long absence means the world moved on |
| iii | **Optional** per player | A setting |

### What it feels like: "Returning to Hollin after a season away"

> You return to Hollin after three months abroad. While you were away, the regional tier ran 90 daily steps: a poor harvest, bread prices up 40%, the smith's son married, the old miller died and his daughter Anwe took over the mill. None of it was decided when you arrived. It was computed as if you had been watching.

### Effects

- **Emergent history (DEC-0001, layer 4)** needs exactly this machinery.
- **Exploit prevention:** step-size invariance plus keyed randomness (B6) means you cannot reroll a region by leaving and returning.
- **Performance:** catching up a century for a long-lived character must be bounded. Global tiers run in coarse steps, and the history archive compresses old events (save-state kind 5).

### Technical implications

- Each tier keeps a **watermark** ("computed up to day 4,212"), and catch-up runs in each tier's own steps (save-state architecture).
- Heavy catch-up can run in a Blob worker inside the sandbox (TE-00 showed workers run; R).
- **Closed-game time (ii)** would rely on the device clock, which the player can change. It also conflicts with Yumina's reverts and branches. Recommendation: **i**.

### Recommendation: three tiers; step-size invariance required; **i** (no game time while closed). **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

# Part 3 — How outcomes are decided

## B5. Resolving uncertain actions

### The options

| | Option | Feels like | Examples |
|---|---|---|---|
| a | **Single roll against a shown chance** | "62% to patch the bellows" | XCOM, Fallout's V.A.T.S. |
| b | **Degrees of success** | One roll, several outcome bands: critical failure, failure, partial success, success, great success | Disco Elysium (two bands, plus criticals), Blades in the Dark and Powered by the Apocalypse (partial successes), Pathfinder 2e (four degrees) |
| c | **Deterministic thresholds** | No randomness: skill ≥ difficulty means success | Into the Breach; parts of Sir Brante |
| d | **Mixed** | No roll for trivial or impossible tasks; a degree-of-success roll for uncertain ones; deterministic rules for physics and materials | — |

### What it feels like: "The bellows leather", under d

> *Patch the split leather (skill 34, difficulty 30, good light, old leather −5).* Shown: *Great 12% · Success 48% · Partial 25% · Failure 13% · Critical failure 2%.* The result is Partial: the patch holds, but the bellows lose 20% strength until properly repaired. That is more interesting than pass/fail, and the next steps are clear.
>
> *Wet leather near an open forge* is not rolled at all: the materials rule says it dries in about 40 minutes. Physics is deterministic; skill is uncertain.

### Effects

- **Progression:** skills shift the bands, so improvement is felt in every action.
- **Transparency:** shown odds make reproducibility understandable (DEC-0004).
- **Number scales (Q-0026):** the bands need a skill scale. A placeholder of 0–100, with difficulty on the same scale, is proposed for the prototypes only.
- **AI narration:** the narrator receives the band and its declared consequences. It never decides them.

### Recommendation: **d** (mixed), with degrees of success for uncertain actions and odds always shown when the character could know them. The skill scale stays a placeholder. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## B6. What an outcome is keyed to (reproducibility and exploits)

DEC-0004 says the same action from the same state gives the same outcome, while different preparation can change it. In a living world, states are never *exactly* the same, so the design must say which details count. The problems are explained in `group-a-review.md`, A4.

### The options

| | Option | Reload, then repeat at once | Reload, wait a minute, repeat | Reload, change a ring, repeat | Reload, prepare properly (light, tools, help), repeat |
|---|---|---|---|---|---|
| a | **Global sequence** (one random stream for everything) | Same, unless anything else drew a random number first (often), so effectively a reroll | Reroll | Reroll | New odds and reroll |
| b | **Keyed to action** (actor + verb + target + attempt count) | **Same** | **Same** | **Same** | **New odds, same draw**: better preparation helps exactly as much as the odds say |
| c | **Keyed to action + coarse time window** (b plus the hour or day, varying per action) | Same | Same within the window; a new draw in the next window | Same | New odds, same draw within the window |
| d | **Free reroll** | Reroll | Reroll | Reroll | Reroll |

### What it feels like: "The guardian's bargain" again

Under **c**: you lose the fight, reload, and accept again: same loss. Waiting ten minutes gives the same loss (the window for a fight is, say, one day). Changing your ring changes nothing. Coming back tomorrow with oil and fire gives new odds *and* a new day, and the result changes. That is exactly "change your preparation, not your luck".

### Additional rules (proposed)

1. **Circumstances change odds, not keys.** Skill, tools, light, weather, injuries and help shift the bands; they never re-key the draw.
2. **Repeated attempts are new draws** (the attempt counter), within reason: some actions allow only one try ("the lock jammed").
3. **The world's own randomness is separate.** Weather, NPC decisions and regional events draw from their own streams keyed by tier, entity and step (B7). Player actions never shift them.
4. **AI judgements never decide mechanical outcomes.** If the AI is used to interpret a typed argument, it *classifies* it into declared categories that change the odds, and the engine rolls. This makes typed persuasion reproducible too.
5. **Committed outcomes save at once** (not after the movement debounce), so closing the app cannot dodge a result.

### Effects

- **Testing:** the same keys let the testkit replay any situation exactly.
- **Player experience:** must be explained in the interface. A small note such as "the same attempt gives the same result; change your approach" prevents frustration (the XCOM lesson in group-a-review.md).

### Recommendation: **c** with the five rules. Window lengths per action type are tuned in testing. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## B8. Where the AI fits in Act → Resolve → Commit → Narrate during continuous play

### The question

With live movement, most moments have nothing to narrate. When should the AI speak?

### The options

| | Option | Feels like | AI cost |
|---|---|---|---|
| a | **Every meaningful event** | Arriving somewhere new, a discovery, the start and end of a fight, finishing an activity, conversations | Medium |
| b | **Only when asked, plus conversations** | Mostly silent; a "describe" button and dialogue | Low |
| c | **Batched** | Events collect and are narrated together at a natural pause ("Evening falls…" summarising the afternoon) | Low to medium |
| d | **Mixed per event type, with a player setting** | Some events always narrated (first discovery of a place, story moments), others summarised, others only logged; the player chooses the verbosity | Adjustable |

### What it feels like: d, "The afternoon at the marsh"

> Walking to the marsh: no narration, just the world on screen and short log lines ("Fog over the water.").
> Finding the half-sunken shrine for the first time: a narrated description.
> Fighting the wolves: short engine log lines during the fight, then a short narrated aftermath.
> Evening: a two-sentence summary of the day in your journal.

### Effects

- **Cost:** routine play needs no AI (DIR-21); the narration budget is controlled per event type.
- **Consistency:** narration only ever describes committed state (commit before narrate). Yumina's regenerate then changes only prose.
- **Without any AI** (for example a player without credit, or the standalone version offline), the game still plays fully through log lines and authored text.

### Recommendation: **d**, and the game must be fully playable with narration turned off. **Director's verdict:** ☐ approve ☐ reject ☐ combine ☐ revise — notes:

---

## After the director's verdicts

Approved items become DEC entries. Q-0003, Q-0004, Q-0025 and Q-0026 are updated. If the director agrees, TE-11 is run before B2 and B3 are finalized (Q-0038). Then Group C (the simulation grammar), as planned in the Session 1 brief.
