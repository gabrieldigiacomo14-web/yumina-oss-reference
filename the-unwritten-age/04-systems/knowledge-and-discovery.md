---
id: SYS-KNOW
title: Knowledge and discovery
status: decision (delegated)
version: 1.0
depends_on: [FND-META, FND-SIM, SYS-PROG, DEC-0001, DEC-0019]
affects: [SYS-MAGIC, SYS-ITEMS, SYS-SOCIAL, SYS-SIM, WLD-HIST]
---

# Knowledge and discovery

**Scope:** what a character knows as distinct from what the player has read; how knowing changes what the game shows and allows; how things are learned, tested, recorded, taught and lost; and how the game guarantees that essential discoveries stay reachable in a world where anyone can die and any book can burn.

## 1. Two kinds of truth

- **Laws** are how the world works: physics, the Law of Tendency, the Law of Exchange, what Inscription costs. They are the engine's rules. They cannot be lost, because anyone can test them. They can be *unknown*.
- **History** is what happened: who sealed the Sunk Hall, the terms of the Unfailing Crown. It exists only in **carriers** (people's memories, writings, objects, places, Traces). If every carrier is gone, it is gone from the world for good (DEC-0019 rule 3). The game does not keep a hidden copy for the player.

The player may know ground truth from outside the game. The *character* does not, and the interface shows the character's knowledge. This is not enforced as a lock on player choices; it is enforced in what the game displays, what odds it can show, what recipes exist, and what other people will believe.

## 2. Facts

Knowledge is stored as **facts**, small records the character holds:

```
fact = { id, topic, stage, source, learnedAt, confidence }
```

| Kind of fact | Examples | Used by |
|---|---|---|
| **Property** | "Bloomery steel: hardness 65", "wet ground quadruples the cost of Ember Hand" | Odds display, item sheets, planning |
| **Identification** | Species, plants, materials, script, a person's office | Names and descriptions shown |
| **Recipe / method** | A crafting recipe; a working's composition; a rite's terms | What can be attempted without the +20 "untaught" penalty |
| **Place** | A path through the fen; where the Threshold is | Map display, travel |
| **Person** | What someone wants, fears, did | Social options |
| **History** | "Thessane sealed the Ledger-house in 9 BU" | Dialogue, mysteries, law, institutions |
| **Law of the world** | "A Binding needs a price paid at once or a term" | Understanding offers; designing workings |

**Disciplines** (the theory skills in `character-progression.md` §5: Materials, Anatomy, Herb-lore, the nine principles, Law and custom, and so on) are broad competence; **facts** are specific. A discipline sets how fast and how far facts in its field can be learned and lets a character infer unlisted properties.

## 3. Stages of understanding

Every topic moves through the same five stages. What the interface shows depends on the stage.

| Stage | Meaning | Shown to the player | Typical source |
|---|---|---|---|
| 0 **Unknown** | Never met | Generic appearance: "a grey metal", "a marsh flower", "a carved stone" | — |
| 1 **Noticed** | Seen or heard of | A name, maybe wrong; "people say…" | Hearsay, a glance |
| 2 **Familiar** | Recognised and used by rule of thumb | Correct name; qualitative properties ("hard, rusts"); odds shown as a range | Use, being told |
| 3 **Understood** | Knows the rule | Numbers and exact odds; can teach it; can plan with it | Study, experiment, a teacher |
| 4 **Mastered** | Knows why, and its limits | Derives related facts; can design variations; sees others' errors | Long practice plus theory |

Belief can be **wrong**. A fact carries a confidence and may be false (a folk remedy that does nothing; "the Stone's keeper is kindly"). False facts display like true ones until contradicted by experience or a better source. The journal marks facts as *told*, *read*, *seen* or *tested*.

## 4. Ways of learning

| Way | How it works | Limits |
|---|---|---|
| **Experience** | Doing and observing raises a topic's stage slowly; outcomes reveal properties ("it cost four times as much in the wet") | Reaches Familiar; rarely Understood |
| **Teaching** | A teacher at stage 3+ and the Teaching skill passes facts as an activity | Teachers must exist, be willing, be paid or owed; they die |
| **Reading** | A writing carries facts up to its author's stage, minus copying errors; needs literacy and the language | Writings burn, rot, are forbidden, are wrong |
| **Experiment** | See §5 | Costs time, materials and risk |
| **Reading Traces** | A Mind or Light working (or Vesh sight) on a fresh Trace shows moments of what happened there (`life-and-death.md`) | Hours to days; restricted by law |
| **Exchange** | An Unbegun may know what no one living does; knowledge is a lawful object of a Bargain | The price; they answer exactly what was asked |
| **Inference** | With a discipline high enough, related facts are derived automatically | Only within the discipline |

## 5. Research by experiment

The world's laws are the engine's real rules, so they can be found out by trying things.

1. **Question.** The character frames what is varied and what is measured: "Does Ember Hand cost more on wet ground?" The interface offers question templates from what the character has noticed.
2. **Trials.** The character performs the action under different conditions. Each trial is a real action with real costs and risks.
3. **Record.** With Research skill and writing materials, results go into a notebook (an item). Without, into memory with less precision.
4. **Conclusion.** After enough trials (fewer with higher Research and the governing discipline), the fact advances to **Understood** and the interface starts showing the rule ("cost ×4 on soaked ground").
5. **Publication.** The notebook can be copied, taught from, sold, stolen, suppressed. Once written, the discovery has a carrier other than the discoverer.

**Why this is not busywork.** The player may already suspect the rule. The character's reward for confirming it is mechanical: exact odds, the ability to teach, a recipe, standing with scholars, and facts nobody else in the world has. Some real rules are known to no one alive at the start: for example that an Inscription's price is taken from *where its terms foreclose possibility*, or the exact leak rate of stores. A player-scientist can become the first to know them.

**Dangerous research is dangerous.** Experiments with Binding, overdraw or the Unbegun use the real mishap rules.

## 6. Carriers and loss

A carrier is anything that holds facts:

| Carrier kind | Examples | How it is lost | How it spreads |
|---|---|---|---|
| **Living memory** | A Sett line-elder's recitation; a smith's method | Death without teaching; dementia in old age | Teaching, apprenticeship |
| **Writing** | The Charter Roll; *On the Spent Field* | Fire, flood, rot, mice, censorship, theft | Copying (with errors) |
| **Object** | A boundary stone with a bilingual text; an artifact's maker's mark | Destruction, burial, being carried off | Rubbings, descriptions |
| **Place** | The Sunk Hall itself; a ring-cairn's alignments | Flooding, quarrying, collapse | Visiting |
| **Trace or Echo** | A replay of Thessane's last hour at the pumps | Time, running water, disturbance | Not at all |
| **Custom** | A rite whose words preserve terms no one understands | The community dispersing; reform | Participation |
| **An Unbegun's knowledge** | What the thing under the fen witnessed | Its starvation or its silence | Exchange only |

The world state tracks, for each **major mystery** and each **gated capability**, its list of live carriers. The regional update can destroy carriers (the library at Thornwick burns in a raid; Anwe dies at 104 having taught no one) and create them (a Lector copies a roll; the player writes a book).

## 7. The three-routes rule

DEC-0019 rule 4: **every capability the game treats as essential or major must be reachable by at least three routes of different kinds**, so that no death, fire or closed door ends a line of play.

**Kinds of route:** (a) a person teaches it; (b) a writing or object holds it; (c) it can be rediscovered by experiment because it is a law; (d) a place reveals it; (e) an exchange can supply it; (f) an institution grants it by office.

**Classes of knowledge:**

| Class | Rule | Examples |
|---|---|---|
| **Essential capability** (needed for a main branch of play) | Must include route (c), experiment, so it can never be permanently lost. Checked: always at least one live route | Basic workings of each principle; reading; smithing iron; the forms of exchange; how to find a Threshold |
| **Major capability** | At least three routes of different kinds at start; may be lost if all are destroyed, with warnings | Classical Ivathi; enchanting; reading Traces; the tide-well method |
| **Major mystery** (history) | At least three carriers of different kinds at start (`history.md` §6); may be lost for ever | What caused the Closing; what is under the Greyfen; the Sett's origin; the Crown's terms |
| **Secret** | No guarantee | Who robbed the mill |

**Automated check.** A test walks the starting data and every 10 simulated years of the headless runs: for each listed item, count live routes by kind; fail the build if any essential capability has no experiment route defined, or if any major item starts with fewer than three kinds. During play, when a major item falls to **one** remaining carrier, the news model generates a sign ("the last who can recite the Warden lines is ill"), and the player's journal notes it if their character would hear.

**Worked example: Classical Ivathi in the Sallow Vale.** Routes at start: (a) Anwe, clerk of the Charter Roll, could teach it but is forbidden by Oath law and will need persuading; (a′) Lector Sione teaches it to those who serve the Recovery; (b) the bilingual boundary stone at Tolbridge plus the Charter Roll's glosses allow slow self-study; (e) the Leaning Stone's Unbegun understands every language spoken at it, at a price. If Anwe dies and Sione is expelled, (b) and (e) remain. If the stone is broken for road-metal too, one route remains and the world says so.

## 8. Knowledge in society

- **Knowledge is property and power.** Guilds keep methods secret; the Quire sells measurements; Ilethen licenses Lectors; the Oath forbids some reading. Laws about knowledge are data (`law-crime-authority.md`).
- **Teaching is an economy:** tuition, apprenticeship contracts (terms of years, sworn as bindings in some cultures), patronage.
- **Reputation as a knower** opens offices and commissions, and draws rivals, thieves and inquisitors.
- **NPCs learn too.** Named scholars pursue research goals; the revivalists' progress toward small Inscriptions is a tracked quantity that moves with their funding, texts and safety.

## 9. The journal

The player-facing record of what the character knows: facts by topic with their stage and source; signs noticed; people; open questions the character has framed; experiments and results. It never contains ground truth the character lacks. It is the main reading interface on a phone and is searchable. With narration on, the AI may be given journal facts to phrase; it may not add any.

## Prototype scope

- **P0:** implicit only (the odds panel shows exact odds; the sheet shows the wet-ground multiplier once experienced).
- **P1:** facts with stages for about 60 topics (materials, plants, species, the Heat rules, three people); the stage-dependent item and species displays; teaching as an activity; one experiment template (cost of a working against ground wetness); the journal.
- **Built so far in P1 (2026-12-15, `game/src/knowledge.ts`):** 26 topics, not yet 60; stages 1–3 in use; told / seen / tested; one experiment (the Ember Hand against ground wetness) and learning by repeated observation (weather signs); the journal. See DEC-0034.
- **P2:** carriers in world state with loss and copying; the three-routes check in the build; Classical Ivathi as the first gated capability; the first mystery (what lies under the Greyfen) with its carriers.

## Interactions

- **Progression:** disciplines and Research; learning time competes with everything else.
- **Items:** hidden properties, recipes, writings as items.
- **Magic:** composing new workings needs Understood facts about their parts.
- **World simulation:** carriers are destroyed and created by regional events; routes are counted in tests.
- **Social and law:** who will teach, who forbids, who reports.

## Open questions

- Granularity: how many facts a long-lived character holds before the save grows too large (budget 2,000 facts × about 12 B).
- How wrong a false fact may be before it feels like the game lying to the player; current rule is that the journal always shows the *source*, so "told by a pedlar" is a fair warning.
- Whether the player can deliberately write false books (yes in principle; needs the social system's belief model).
