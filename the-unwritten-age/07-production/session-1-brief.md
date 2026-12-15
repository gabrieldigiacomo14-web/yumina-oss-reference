---
id: PRD-S1
title: Session 1 brief — The Rules of the Rules
status: proposal
version: 0.1
depends_on: [VIS-ASSESS, TEC-ARCH, TEC-CAPS, TEC-SAVE]
---

# Session 1 brief — The Rules of the Rules

> Session 1 has started (2026-12-15). Group A: proposal in [`session-1/group-a-product-frame.md`](session-1/group-a-product-frame.md), director's refinements and critical review in [`session-1/group-a-review.md`](session-1/group-a-review.md), decisions DEC-0001 to DEC-0004 (A5 open). Group B is worked out in [`session-1/group-b-time-and-resolution.md`](session-1/group-b-time-and-resolution.md), which supersedes the Group A and B sections below.

For the director's review. Decisions come in four groups. For each decision: options, effects, and a recommendation. **Nothing is canon until approved and logged in the decision log.** Approve, revise or reject each item; groups can be taken one at a time.

## 0. Technical findings that shape this session

From the source audit and runtime test (details in `06-technical/`):

| # | Finding | Effect on Session 1 |
|---|---|---|
| F1 | The game can only advance while it is open; logic runs on the player's device | Time must be game time with catch-up (B1). Long time skips have a computing cost (B1, D-scale choices) |
| F2 | Saves are capped at 5 MiB per request; target ≤ 1 MB of state | The canonical world can be large, but stored detail must be small: seed + changes, levels of detail (A1) |
| F3 | Regenerating a reply restores the state from before it | Committing outcomes before narration makes rerolling by regeneration impossible (B2) |
| F4 | Revert and undo cannot be blocked by a card | Save-policy choice is about player experience, not enforcement (A4) |
| F5 | Each AI call costs the player money | No core loop step may require AI (A2) |
| F6 | PixiJS 2D rendering works inside the card sandbox (not yet tested on hosted Yumina or iPhone) | A visual, sprite-based 2D world is realistic, which affects the core loop's feel (A2) |
| F7 | A reusable framework is now a goal | The simulation grammar must split into a genre-neutral engine (framework) and fantasy-specific rules (game) (C4) |

---

## Group A — Product frame

### A1. Who writes the world? (Q-0001)

| Option | Gameplay | Worldbuilding | Technical | Balance | Long-term |
|---|---|---|---|---|---|
| **a. Fully authored** | Same world for every player; strong secrets and set pieces | Huge writing load; slow to grow | Small state (fixed content ships in the card) | Easiest to tune | Bottlenecked by writing time |
| **b. Layered canon** (authored skeleton; generated detail, reviewed into canon) | Same world for every player; deep detail everywhere | Director writes the important things; generators fill gaps following the rules | Detail generated at build time ships as data; fits F2 | Generator outputs reviewed before canon | Scales with tools, not only writing |
| **c. Generated per playthrough** | New world each game; high replay value | World is mostly the rules, little authored canon; weaker set pieces | Seed + changes; fits F2 well | Hardest: every world must be fair | Becomes a different kind of game |
| **d. Hybrid** (authored skeleton + per-playthrough variation of local detail) | Familiar world, surprising details | Like b, plus variation rules | Seeds per region | Moderate | Flexible |

**Recommendation: b**, keeping **d** open as a later addition. Generated detail is created by our tools during development (not by AI during play) and frozen into canon after review.

### A2. The core loop (Q-0002)

Proposed three scales (to approve or revise):

- **Moment (minutes of play):** choose an action in a place → the engine resolves it → time passes → see the result (narration optional).
- **Day / season (one play session):** plan the day in time slots (work, train, study, explore, socialize, rest) → events and opportunities arise from the simulation → seasons change prices, travel and dangers.
- **Life (many sessions):** life stages open roles; skills, knowledge and relationships accumulate; exchanges and institutions shape the long arc.

**Key decision:** is the default interaction **(i) choice menus and map actions, with typed free text as an optional extra**, or **(ii) typed free text first**, interpreted into actions? Recommendation: **(i)**, because it needs no AI call to function (F5), works on a phone, and keeps mechanics exact; free text stays available for dialogue and unusual actions, parsed into validated commands.

### A3. Tone and content rating (Q-0013)

Options: **Limited** (all-ages-safe assets, mature themes handled with restraint) or **Limitless** (adult content allowed). Recommendation: **Limited**, mature in themes (war, loss, bargains, death) but not explicit. It keeps childhood play, app-store release and Yumina discovery open.

### A4. Saves and reloading — the player experience (Q-0012)

See `06-technical/save-policy-analysis.md`. Options: **1** free saves; **2** free saves, with exchange outcomes fixed when an offer is accepted (reverting and re-accepting gives the same outcome); **3** optional honour-mode Ironman that *detects* reverts; **4** enforced Ironman (impossible on hosted Yumina).

**Recommendation: 2 as the default, with 3 as an optional mode later.** No restriction is built until TE-03 confirms the technical behavior.

### A5. Starting age and childhood (Q-0005)

Options: short playable prologue then free play at about 15–16; full childhood stage; backstory choices only. Recommendation: **short playable prologue** (a few key moments of childhood that set traits and early skills). Can be deferred to a later session if the director prefers.

---

## Group B — Time and resolution

### B1. The time model (Q-0003)

| Scale | Proposed unit | Used for | Simulated as |
|---|---|---|---|
| Encounter | Round (a few seconds) | Combat, tense scenes | Exact |
| Day | Time slots (e.g. 6 per day) | Work, travel legs, study, social | Exact for the player; local NPCs on schedules |
| Season | Days | Training programmes, projects, journeys | Summarized, with interruptions for events |
| Year and beyond | Seasons | Life stages, institutions, history | Aggregated |

Rules proposed: time advances only through engine actions; narration never advances time; long activities can be interrupted by events; catch-up runs at tiered cadences (local hourly, regional daily, global monthly).

Decision points: number of time slots per day (4, 6 or 8); length of a year and number of seasons (fiction-dependent; can stay a placeholder until the world sessions).

### B2. The resolution model (Q-0004)

| Option | Feel | Effects |
|---|---|---|
| **a. Dice-style random rolls** | Drama, uncertainty | Familiar; needs visible odds to feel fair |
| **b. Deterministic thresholds** (skill ≥ difficulty succeeds) | Puzzle-like, plannable | Low drama; risk of trivial play |
| **c. Mixed: shown odds** (probability from skill vs. difficulty, displayed before acting; seeded) | Plannable and dramatic | The common choice in modern tactics RPGs |
| **d. Effort/resource spending** (spend stamina, focus or mana to shift outcomes) | Tactical | Combines well with c; exchanges fit naturally as "spend the future" |

**Recommendation: c + d.** Odds are shown before acting; randomness comes from seeded streams (F3: no rerolling by regeneration); players can spend resources to improve odds; Binding Bargains are a special case of d. Number scale (for example 0–100 skills, ranks at thresholds) is decided at the end of this group, with placeholders.

---

## Group C — The simulation grammar

### C1. How the world's laws are represented

Proposed elements:

- **Quantities:** measured values with units (mass, temperature, moisture, charge, light, sound, structural integrity).
- **Tags:** what something is (wood, metal, living, liquid, flammable, conductive).
- **States:** temporary conditions (wet, burning, frozen, electrified, dark).
- **Verbs:** actions or forces (heat, chill, wet, push, cut, charge, bind).
- **Interaction rules:** `verb + target tags/states + thresholds → state changes + new quantities + events`, written as data.
- **Spread rules:** how states move to neighbours (fire to adjacent flammable cells, heat through conductors).

Example (illustrative): *heat* on *water* above 100 → *steam* in the cell (visibility −2); *wind* on *steam* → steam moves or disperses.

### C2. Precision

| Option | Effect |
|---|---|
| **a. Discrete levels** (temperature: freezing / cold / mild / hot / searing) | Simple to read and balance; coarse |
| **b. Continuous numbers** | Precise; harder to read and balance |
| **c. Numbers inside, levels shown** | Precise rules, readable interface |

**Recommendation: c**, with few quantities and coarse thresholds at first.

### C3. Which laws are simulated and which are abstracted

Recommendation for P0–P1: **simulate** heat and fire, water and wetness, cold and freezing, light and darkness, sound and noise, wind, material hardness and durability, weight and carrying; **abstract** momentum, collisions, fluid flow, pressure and electricity into simple rules or later phases. Ballistics and true physics are out of scope.

### C4. Framework vs. game split

The rule *engine*, the units and the generic physical rules belong to the reusable framework. Magic principles and anything tied to the fiction (mana, specific materials, supernatural states) belong to the game layer and plug in as extra verbs, quantities and rules. **Recommendation: approve this split.**

---

## Group D — The metaphysical core (discussion; no canon in this session)

The director asked to keep these open. This group explores; it does not finalize.

### D1. What is mana? (Q-0007)

Options with effects:

- **Ambient field:** uneven across the world → geography, ecology and politics depend on it; strong exploration hook; risk of "mana-rich places win".
- **Inner energy:** produced by bodies → ties to health, age and training; strong progression hook; weaker link to the world.
- **Two-stage (drawn from the world, refined by the body):** both hooks; more rules to explain.
- **Not one thing:** several energy sources with different laws → rich but complex; fits the five-part spell model's "energy source".

What Session 1 can decide: which options stay on the table; the mechanical *interface* any answer must provide (capacity, recovery, control), so systems can be designed before the fiction is final.

### D2. Possible futures (Q-0008, Q-0015, Q-0023)

Framed with the director's distinction:

- **Possibility:** a future self that could exist.
- **Probability:** how likely the present character is to become it.
- **Actuality:** what actually happens.

Questions kept open: Must a future be reachable to be borrowed from? Can impossible futures still exist (and be borrowed from at a higher price)? Does borrowing change the probability or existence of a future? Are futures authored templates personalised by the present character?

What Session 1 can decide: the **mechanical interface** of a future self (what it offers, what it costs, how its availability is computed), with each metaphysical answer mapping onto that interface differently. This lets the Law of Exchange be designed before the metaphysics is final.

### D3. Why "Unwritten"? (Q-0009)

The "fate once fixed, then broken" idea stays one candidate among others, **not canon**. Other candidates for discussion: the title names the player's own unwritten life only (no cosmic premise); an age with no surviving written history (lost records); the world's gods or laws are still being decided by mortals' actions. Effects of each will be presented in the session.

---

## After the session

Approved items go into the decision log (DEC-0001 onward), the affected documents move from `idea` to `direction` or `decision`, and Session 2 (physical laws in the grammar, then life and death) is scheduled.
