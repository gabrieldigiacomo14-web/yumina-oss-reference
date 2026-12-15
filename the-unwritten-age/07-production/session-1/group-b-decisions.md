---
id: PRD-S1-B-DEC
title: Session 1, Group B — Decisions (delegated authority)
status: decision
version: 1.0
date: 2026-12-15
authority: delegated (VIS-AUTONOMY)
depends_on: [PRD-S1-B, PRD-S1-A-REVIEW]
affects: [TEC-ARCH, SYS-COMBAT, SYS-WORLDSIM, SYS-PROG]
---

# Group B decisions: time and resolution

The proposals in `group-b-time-and-resolution.md` were reviewed critically. Six are adopted, and two are changed in substance (B1 and the mechanism under B2/B7). Numbers are **tunable placeholders** unless stated; the structures are decisions.

## The main change: an event-scheduled clock, not a fixed-step loop

The proposal assumed a fixed-step loop: the simulation advances one small step at a time, many times per second. Reviewing it against the requirements showed a better fit.

**Decision.** The engine keeps **one integer clock** and **one queue of scheduled events**. Nothing happens "every tick". Each actor, fire, crop, market and kingdom schedules its *next* event at a future time. Advancing time means: take the earliest event, set the clock to its time, run it, repeat until the target time is reached.

Why this is better than a fixed step:

| Requirement | Fixed-step loop | Event-scheduled clock |
|---|---|---|
| Time acceleration (a work shift, a season) | Must run every small step, or switch to a different "fast" simulation | Jumps from event to event; an empty hour costs nothing |
| Same result however time is chopped up | Only if every tier uses the same step everywhere | Holds by construction: events run in (time, sequence) order whether you advance by 1 second or 1 year |
| Time-cost encounters (B3) | Needs a second mechanism | The same mechanism: an action is an event scheduled at "now + its duration" |
| Local, regional and global tiers | Three loops to keep in step | Three kinds of recurring event in one queue |
| Cost on a phone | Proportional to elapsed time | Proportional to what actually happens |

Live movement stays smooth because the *screen* interpolates between events; the simulation never depends on the frame rate. Verified in experiment TE-11 (`06-technical/experiments/te-11-live-clock/`).

---

## DEC-0005 — B1 The common clock

- Time is a whole number of **ticks; 1 tick = 0.1 game seconds**. One year of 360 days is 311,040,000 ticks; ten thousand years stay exactly representable.
- The clock has no speed of its own. The *presentation* chooses how fast to advance it: stopped, live (default ×12, range ×4 to ×30), fast (until the current activity ends or is interrupted), or leap (large jumps for aggregated periods).
- **Time slots are schedule labels only** (dawn, morning, midday, afternoon, evening, night). They never measure duration.
- The calendar is content. Placeholder: 12 months of 30 days, 24-hour days, four seasons.
- *Changed from the proposal:* "fine fixed ticks" kept as the unit, but the fixed-step loop is replaced by event scheduling.

## DEC-0006 — B2 Local movement

- The world is a tile grid. A step is an **action with a duration** (base: 0.7 s per metre-tile walking; terrain, load, injury and stance scale it). The screen slides the character smoothly across the step.
- **Live mode is the default:** hold a direction or tap a destination and the clock runs. The clock **stops automatically** whenever the player must decide something: a menu, a conversation, an aimed action, a danger alert.
- **Step mode** is always available as a setting: the clock advances only while the player's own action is under way.
- **Danger assist** (on by default, can be turned off): when a hostile or a hazard is first perceived, the clock stops and the game says why.
- *Rejected:* forced automatic mode switching by area (option d as a rule). It hides the reason and takes control from the player.

## DEC-0007 — B3 Personal encounters

- **Time-cost encounters on the same map.** Every action has a duration. The world advances until the player's character is ready to act again, then stops for the player's choice. Quick actors act more often. There are no rounds.
- Interruptions are events: being struck can delay or break a long action (a spell with a 3-second casting time can be interrupted).
- Live-with-pause in fights is **not** offered at first: it is poor on phones and doubles testing. It remains possible because the engine is the same.
- **Mass battles** (institutions and armies) are resolved by an aggregated model at regional scale, with the player's own part playable as a personal encounter. Specified with the institutions system.
- This is a decision for the prototypes; the combat design document owns the detail.

## DEC-0008 — B4 Activities

- An activity (work, study, training, crafting, travel, rest) is a scheduled sequence of **progress events** with a total duration. Progress, pay, fatigue and skill gain accrue per completed part, so an interrupted activity keeps what was done.
- The player sees the clock run fast, and can stop at any time. World events can **interrupt** (an injury, a visitor, a fire, hunger past a threshold).
- Diminishing returns per day and needs (sleep, food, fatigue) limit "train 24 hours a day". Their numbers belong to the progression document.
- Activity queues ("work till noon, then train") are a later convenience, not in the first prototypes.

## DEC-0009 — B7 Simulation scales

- **Three tiers in one queue:** local (individuals, cells; event-driven), regional (settlements, markets, populations; one event per game day per region), global (polities, wars, climate; one event per game month).
- **Order invariance is required and tested:** a region's history is identical whether computed while watched or in one catch-up.
- **No game time passes while the game is closed.**
- Away from the player, individuals are summarised into their settlement's aggregate and re-created on approach from seed plus recorded changes (level of detail).
- Catch-up work is bounded per frame; very long leaps show progress and can be interrupted between events.

## DEC-0010 — B5 Resolving uncertain actions

- **Three kinds of outcome:**
  1. *Certain:* trivial or impossible actions, and all physics and material rules. No roll.
  2. *Uncertain:* a single draw placed on a **five-band scale**: critical failure, failure, partial success, success, great success.
  3. *Opposed:* the same scale, with the other party's skill as the difficulty.
- **The draw.** Margin = skill + modifiers − difficulty + spread, where spread is the sum of two fair draws of 0 to 50, minus 50 (so −50 to +50, most often near 0). Bands by margin: below −40 critical failure; −40 to −11 failure; −10 to +9 partial; +10 to +39 success; +40 and above great success. All integers. Placeholder numbers.
- **Skill scale 0 to 100** with the seven mastery ranks as bands (Untrained 0–9, Novice 10–24, Apprentice 25–39, Practitioner 40–54, Expert 55–69, Master 70–84, Grandmaster 85–100). Placeholder.
- Odds are **shown as five percentages** whenever the character could judge them. When the character lacks the knowledge to judge (an unknown artifact), the display says so and shows a range. Knowing more shows more.
- *Why a two-draw spread, not a flat percentage:* results cluster near the expected one, so skill matters more than luck and a Master rarely fumbles a Novice task.

## DEC-0011 — B6 What a draw is keyed to

- Every draw is computed from a **key**, not taken from a running sequence: world seed, stream name, actor, verb, target, **attempt number**, and a **time window** index.
- **Circumstances change the odds, never the key.** Better tools or light shift the bands; swapping a ring does not re-key the draw.
- **Time windows by kind of action** (placeholders): combat blows have no window (each blow is its own attempt); a retryable task (a lock, a climb) has a one-hour window; a negotiation or a craft attempt has a one-day window.
- **Attempts are counted in state**, so a genuine second try is a new draw, and a reload restores the count. Some actions allow one attempt per window ("the lock is jammed until you change your approach").
- **The world's own randomness** uses separate keys (tier, entity, event index). The player's actions never shift the weather.
- **The AI never decides a mechanical outcome.** It may classify typed input into declared categories that alter the odds.
- **Committed outcomes are saved at once.**
- Mild rerolling by waiting for the next window or by changing approach is accepted (DEC-0004: no unnecessary restrictions).

## DEC-0012 — B8 Narration

- Each kind of event has a narration class: **always** (first sight of a notable place, story moments, exchanges), **summary** (collected into a journal entry at a natural pause), **log only** (routine actions).
- The player sets how much narration they want, down to none.
- **The game is fully playable with the AI off.** Every event has an authored log line built from the engine's own data. The AI improves the prose; it never carries information the game needs.
- Conversation uses the AI when available; without it, conversations fall back to topic menus driven by what the NPC knows.

---

## What changed against the earlier recommendations

| Item | Earlier proposal | Decision | Reason |
|---|---|---|---|
| Engine loop | Fixed-step ticking | Event-scheduled integer clock | Table above |
| B2 | Live default, context switch as optional assist | Live default, automatic stop for decisions, danger assist; no forced switching | Player control |
| B3 | "Study" time cost; optional live-with-pause | Time cost decided for prototypes; live-with-pause deferred | Phone play; test cost |
| B5 | "Shown chance" unspecified | Two-draw spread, five bands, integer maths | Skill should outweigh luck |
| B6 | Time window for all actions | Window length depends on the action; combat blows have none | A day-long window on a sword blow would be absurd |
| B7 | Fixed steps per tier | One recurring event per tier in the shared queue | Same mechanism everywhere |
