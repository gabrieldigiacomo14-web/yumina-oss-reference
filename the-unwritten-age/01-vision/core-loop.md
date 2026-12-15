---
id: VIS-LOOP
title: Core loop and session structure
status: decision (delegated); specified for P0–P1
version: 1.0
authority: delegated (VIS-AUTONOMY)
depends_on: [VIS-GDD, PRD-S1-B-DEC, GOV-DECISIONS]
affects: [all systems]
---

# Core loop and session structure

**Scope:** what the player does in a minute, a day, a season and a life, and how the five pillars and the three exchanges appear at each scale. Answers Q-0002. All numbers here are tunable placeholders; the structures are decisions.

## 1. One loop, four scales

The same four steps repeat at every scale. Only the size of the step changes.

| Step | Meaning | Engine mechanism |
|---|---|---|
| **Perceive** | The world shows its state, as far as the character can judge it | Numbers inside, words outside; odds shown by knowledge (DEC-0010) |
| **Choose** | The player commits time to something | A command with a duration (DEC-0007, DEC-0008) |
| **Resolve** | The engine applies rules and, if uncertain, one keyed draw | Simulation grammar, five-band scale (DEC-0010, DEC-0011) |
| **Change** | Something persists: a wound, a skill gain, a price, a memory, a debt | Committed state, receipt, then optional narration (DEC-0012) |

Because every choice costs time on the one clock (DEC-0005), time is the currency of all four scales. A minute spent fighting, a day spent at the forge, a season spent on a journey and a decade spent raising an heir are the same kind of decision at different sizes.

| Scale | Clock mode (DEC-0005) | Real time, typical | What the player decides | What changes |
|---|---|---|---|---|
| **Minute** | Stopped or live (×12) | 10 s to 5 min | Where to step, what to touch, whom to strike or speak to | Position, wounds, items, a cell on fire, a first impression |
| **Day** | Live and fast | 10 to 25 min | How to spend six time slots: work, study, people, errands, rest | Needs, coin, skill and knowledge progress, relationships |
| **Season** | Fast and leap | 2 to 6 hours over several sittings | Which project, which journey, which contract, which household matters | Prices, reputation, a finished masterwork, a founded workshop, a wound healed |
| **Life** | Leap between seasons that matter | Tens of hours | What to become, whom to bind yourself to, what to leave | Titles, offices, institutions, heirs, entries in the chronicle |

A **session** on a phone is expected to be 10 to 30 minutes: one game day played attentively, or one week played through activities. The game always offers a natural stop: every sleep commits a save and writes the day's journal summary.

## 2. The minute: move, perceive, act

1. **Move.** Tap a destination or hold a direction. Each step is an action of 7 ticks per metre-tile (DEC-0006). The clock runs live.
2. **Perceive.** The map shows what the character's senses give: light, sound rings, steam, a stranger's stance, words for quantities ("searing", "damp"). The clock stops by itself when a decision is due (danger assist, a conversation, an aimed action).
3. **Act.** One tap opens the context actions of the thing tapped (at most six, the most likely first). Each shows its duration and, when uncertain, its odds. The action is scheduled at now + duration; the world moves until the character is ready again.

At this scale the player is playing with the **simulation grammar**: light the tinder, soak the strip of grass, stand in the steam, bar the door, strike, yield, run. Nothing at this scale needs a paid AI call (DIR-21).

## 3. The day: needs, work, study, people

A day has six slot labels (dawn, morning, midday, afternoon, evening, night). Slots are labels for schedules; activities are measured in **parts of 10 game minutes** (`04-systems/character-progression.md`).

| Thread of the day | Mechanism | Document |
|---|---|---|
| Needs: nourishment, rest, warmth, spirits | Four quantities with thresholds that interrupt activities | SYS-PROG §7 |
| Work: a job shift, a craft, a field | Activity with pay or product per part | SYS-ECON, SYS-ITEMS |
| Study and training | Activity with learning units per part, diminishing per day | SYS-PROG §3, SYS-KNOW |
| People: a meal shared, a favour, a courtship walk, a lesson given | Conversation and social activities | SYS-SOCIAL |
| Errands: market, repair, a visit to the hall | Short actions at places | SYS-ECON, SYS-INST |

The **daily budget** is the design centre of ordinary life. Diminishing returns make the third hour of the same training worth a quarter of the first, so a good day is a varied day: some work, some study, some company, enough sleep. This is deliberate. It makes peaceful life a set of real choices and removes "train one skill for 24 hours".

## 4. The season: prices, weather, opportunities, projects

A season is 90 days. Most days in a season are played fast or as leaps over repeated routines ("work at the forge until the fair"), with the engine stopping for interruptions and for the days the player chooses to live closely.

- **Prices and weather** move in the daily regional event (SYS-SIM, SYS-ECON). The player reads them at the market and in rumours.
- **Opportunities** are contracts the world posts from its own state: an escort wanted because bandits follow dear grain, a harvest hand, a guild examination at the autumn fair, a teacher passing through.
- **Projects** are multi-day activities with stored progress: a masterwork, a research question, a house, the founding steps of a workshop, a long wound healing.
- **Festivals** mark the season's turn and are playable days with their own mechanics (SYS-SOCIAL §9).

The seasonal question is "what am I building by the next fair?" The steward's report, the tax collector and the harvest all arrive on season boundaries, which gives each season an ending.

## 5. The life: stages, roles, institutions, legacy

- **Stages** are defined by race, not by human years (SYS-PROG §8). Childhood is played as accelerated chapters with a few formative episodes, or skipped by a questionnaire. Free play opens at independence.
- **Roles** are derived titles and held offices: what the character has become and what the world has entrusted to them.
- **Institutions** carry work beyond one person's reach and one person's lifetime (SYS-INST).
- **Legacy** is what remains when the character's Thread stops: an heir raised, an apprentice taught, an institution with living offices, texts written, entries in the chronicle. Play continues through a successor, who inherits by the world's laws and not by default (SYS-PROG §10).

## 6. Pillars at each scale

| Pillar | Minute | Day | Season | Life |
|---|---|---|---|---|
| **I. The Unwritten Path** | The action chosen is practice in its skill; deeds are tagged for traits | The mix of work, study and company; skill and knowledge progress | A rank band crossed; a trait named; a title recognised | What the character became; stages; what a successor inherits |
| **II. The Laws of Creation** | A working emits verbs into real cells; cost shows the unlikelihood | Practising a technique; an experiment at the bench | A research project resolved; a technique composed and named | A principle understood deeply; techniques taught onwards; land kept or drained |
| **III. The Price of Ascension** | A bargain offered at the moment of risk | A trial's handicap shaping the day's choices | A borrowing's consequence falling due; a trial completed | The sum of paths taken; closed futures; debts that outlive their debtor's plans |
| **IV. The Age of Founders** | Walking into the hall; giving an order to a person | A shift in your own workshop; hearing a steward | Founding steps; a season's ledger; a rival's move | Growth from workshop to house to guild; succession; the institution in the chronicle |
| **V. The World Beneath** | Reading a wall of unknown script; testing an unknown object | A day's dig; a text studied; a rumour followed | An expedition planned around weather and supplies | A lost fact recovered or lost for good; a language revived; a place put on the map |

## 7. The three exchanges at each scale

Exchanges are contracts (`04-systems/law-of-exchange.md`). They are optional at every scale; the table shows where each one is *felt*.

| Exchange | Minute | Day | Season | Life |
|---|---|---|---|---|
| **Binding Bargain** | Offered before an uncertain attempt: better odds, a certain loss. Accepted or refused with one tap after full disclosure | The certain loss is lived with (a dulled sense for a day, coin gone, a favour owed) | Bargains with rivals and Unbegun accumulate as relationships and obligations | A pattern of bargains shows in traits and reputation |
| **Trial of Ascension** | The handicap applies to every qualifying action; a counter shows what qualified | The vow shapes the plan ("no blade today") | Most trials complete or fail on a seasonal horizon | Lifetime ceilings per reward kind; a trial completed is a lasting change of the sheet |
| **Temporal Borrowing** | A borrowed capability is used and its uses count down | The grant is held; the consequence is scheduled | The consequence arrives and plays out through ordinary cause and effect | Open futures narrow as choices are written; a closed future goes dark; debts stand |

## 8. A worked example day (P1 scale)

Teren is nineteen, an apprentice smith in a river town, in early autumn. Skills: Smithing 31, Blades 22, Bargaining 14. Materials knowledge 18. He is under a small Trial of Ascension: *work without gloves until twelve qualifying forge tasks are done; reward +2 Endurance* (9 done). Numbers follow the linked system documents.

| Time | What the player does | Scale and mechanism | Result |
|---|---|---|---|
| 05:40 (dawn) | Wakes. Fatigue 0, Nourishment 48. Eats bread and cheese (10 min) | Day: needs | Nourishment 78 |
| 06:00 | Walks to the smithy through the market. Stops at the grain stall: the price word is "dear" (index 140). A carter says the upriver road has been raided | Minute: move, perceive. Rumour recorded with its source | Journal: one rumour, reliability "second-hand" |
| 06:30–11:30 (morning) | Job shift, 30 parts, played fast. Task difficulty 30. The engine stops once: the master asks him to draw out a bar alone. It is a qualifying task for the trial (difficulty within 5 of skill), odds shown to the nearest 5 at his rank: 0 / 30 / 35 / 30 / 5 | Day: job contract. One keyed draw for the shift's notable task | Success. Wage 45 grains accrued. Smithing +2,622 learning units (his master teaches as he works). Trial 10 of 12. Bare hands: a minor burn (pain 5) |
| 11:30 (midday) | Meal at the cookshop with Ilse, the potter's daughter (30 min). With AI on, free talk; with AI off, a topic menu. He asks about the raid | Day: people. Conversation billed as time | Familiarity +3, affection +2. The rumour gains a second source: now "likely" |
| 12:10–14:10 (afternoon) | Reads the master's forge-book (12 parts). The text teaches Materials from 10 to 35 | Day: study | Materials +990 learning units; a fact learned: *iron works best at a bright orange heat* (state: claimed) |
| 14:10–15:00 | Tests the claim at the forge: heats two bars to different colours and strikes each | Minute and day: an experiment in the real grammar | Fact confirmed. Smithing tasks on iron show their true difficulty from now on |
| 15:10 | The market. Sells two knives he made on his own account. The stall wants few knives (shallow market): 38 grains for the first, 34 for the second | Day: economy, market depth | +72 grains |
| 15:40–17:10 (evening) | Spars with the watch sergeant (9 parts). A teacher 10 points or more above him | Day: training with a teacher | Blades +585 learning units; fatigue 66 |
| 17:30 | On the way home a stranger blocks the lane and demands his purse. Danger assist stops the clock. Options shown: hand over, talk, shout for the watch, fight, run. A bargain is offered by the old ring he carries: +25 to one attempt, and the ring's warmth is gone for a season. He declines and shouts. Noise radius 20: two watchmen are in range | Minute: encounter, non-combat resolution | The stranger runs. A crime report exists with one witness. Trait tally: composure +2 |
| 18:00–21:00 | Supper at home; mends the burn (Medicine untrained, certain for a minor wound with clean cloth); writes the day into his journal | Day: needs, healing | Healing time set to 3 days. Spirits 61 |
| 21:00 (night) | Sleeps 8 hours | Day ends: save, journal summary | Fatigue 0 by dawn. The daily regional event runs at 00:00: grain index moves from 140 to 150; the raid becomes a public report |

In 25 minutes of real time the player touched all four scales: steps and a confrontation (minute), a budget of slots (day), a trial two tasks from completion and a rising grain price (season), and a relationship and a trade that are slowly becoming an identity (life). No step needed the AI; with the AI on, the midday talk and the evening journal read better.

## 9. Session shapes

| Player intent | What the game offers |
|---|---|
| "Ten minutes on the bus" | One day played through activities; automatic stop on interruptions; save on sleep |
| "An evening of adventure" | A journey: regional travel as an activity, local maps at each notable place, encounters at minute scale |
| "Advance my project" | Repeat the last day's routine until an interruption or a chosen date (leap), then play the day that matters |
| "See what the world did" | The chronicle and the market as reading; rumours to follow |

## Interactions

- **Time and resolution** (PRD-S1-B-DEC): every scale uses the one clock and the one draw.
- **Progression** (SYS-PROG): the day's diminishing returns and needs; stages and succession for the life scale.
- **Economy, social, institutions, world simulation:** the season's content comes from the daily regional and monthly global events.
- **Law of Exchange:** contracts span scales by design; a minute's acceptance can fall due a season later.
- **Narration** (DEC-0012): minute actions are log only; days end in a summary; first sights, exchanges and life events are always narrated when the AI is on.

## Open questions

- Real-time length of a played day needs phone testing (target 10 to 25 minutes); the live speed range of DEC-0005 may need a wider top end for quiet days.
- Activity queues (DEC-0008, later convenience) would shorten routine days further; whether P2 needs them is a playtest question.
- How much of a season should be leapt by default before players feel they are skipping their own life (playtest, P2).

## Prototype scope

- **P0 (technical sandbox):** the minute loop only, in one small area, with time, items, the grammar and one exchange.
- **P1 (The First Week):** the minute and day loops in a small region: needs, one job, study, training, a few people, combat, magic basics, sleep-and-save. Seven game days are the test of the day loop.
- **P2 (The First Year):** the season loop: prices and weather, festivals, projects, professions, founding a first workshop. The life loop appears only as stage data and the quick-start questionnaire.
