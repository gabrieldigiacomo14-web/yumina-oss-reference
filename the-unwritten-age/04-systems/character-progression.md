---
id: SYS-PROG
title: Character progression
status: decision (delegated); specified for P0–P1
version: 1.0
authority: delegated (VIS-AUTONOMY)
depends_on: [FND-SIM, FND-TIME, FND-LIFE, PRD-S1-B-DEC, SYS-EXCHANGE]
affects: [all activity systems]
---

# Character progression

**Scope:** identity, attributes, skills and rank bands, learning by doing and by study, talents, traits, titles, conditions and needs, life stages, childhood, aging, death and successor play. Answers Q-0005, Q-0006 and Q-0016.

Every number in this document is a tunable placeholder. The structures (what is stored, what feeds what, the order of operations) are decisions. All arithmetic is in whole numbers; division truncates toward zero unless stated.

The same sheet and the same rules apply to the player's character and to every fully detailed NPC.

## 1. Identity

Stored once, changed only by events: name, race, birth day (clock time), sex, appearance seed, birthplace, culture, family links (SYS-SOCIAL §6), household, native language. Age is always derived from the birth day and the clock.

## 2. Attributes

Fifteen attributes in the directive's three groups, each 0–100. 50 is an ordinary adult of the race; 70 is notable; 85 is famous. The groups are kept because each attribute has a distinct mechanical job (below) and because three groups of five fit a phone screen as three cards.

| Group | Attribute | Main mechanical jobs |
|---|---|---|
| Physical | Strength | Blow force, carrying capacity, heavy labour output |
| | Agility | Movement and action durations, dodging, balance |
| | Dexterity | Fine work, aimed strikes, crafts, lockwork |
| | Endurance | Stamina pool, fatigue rate |
| | Vitality | Blood loss tolerance, healing time, illness, frailty in age |
| Mental | Intelligence | Theory learning rate, research, composing workings |
| | Memory | Study rate, daily learning capacity, languages |
| | Perception | Detection, identification, judging people and odds |
| | Concentration | Holding long actions under interruption, precise work |
| | Willpower | Pain tolerance, Resolve, resisting pressure and Mind workings |
| Magical | Capacity | Size of the personal reserve (reserve maximum = Capacity) |
| | Control | Waste and mishap rate of workings |
| | Recovery | Reserve refill rate, scaled by ambient mana |
| | Sensitivity | Perceiving mana, workings, Traces, enchantments |
| | Resistance | Opposing workings that target the character |

**Attribute modifier on a check.** Each skill names a primary attribute P and a secondary S:

```
attrMod = (2 × P + S − 150) / 15          range −10 … +10
```

**Potential.** Each attribute has a hidden potential (race range, seed, talents; humans 55–90). Raising an attribute above its potential costs four times as much.

**Growth.** Attributes grow from use. Every learning unit (LU, §4) earned in a skill gives 1/4 LU to the skill's primary attribute and 1/8 to its secondary, as attribute units (AU). Cost of the next point at value v: `1,000 + 20 × v²` AU. At 50 that is 51,000 AU, about 100 days of varied adult work; at 70 about 200 days.

**Derived values** (recomputed when inputs change):

| Value | Formula |
|---|---|
| Stamina maximum | 50 + Endurance / 2 |
| Comfortable load (kg) | 10 + Strength / 2 |
| Reserve maximum | Capacity |
| Reserve recovery per hour | Recovery × ambient mana / 500, at least 1 where ambient mana > 0; doubled while resting |
| Pain tolerance | Willpower / 5 |
| Resolve (morale base) | Willpower / 2 + 25, plus trait and cause modifiers (SYS-COMBAT §8) |
| Daily learning capacity | 36 full-value parts (§4), plus Memory / 10 parts |

## 3. Skills

A skill is a practised capability, 0–100, with the seven rank bands of DEC-0010 (Untrained 0–9, Novice 10–24, Apprentice 25–39, Practitioner 40–54, Expert 55–69, Master 70–84, Grandmaster 85–100). Each skill stores its value and its progress in LU toward the next point.

| Group | Skills (primary / secondary attribute) | Governing discipline (§5) |
|---|---|---|
| Arms | Blades (Agi/Str), Hafted (Str/Agi), Polearms (Str/Agi), Bows (Dex/Per), Thrown (Dex/Str), Unarmed (Agi/Str), Shield (Str/End), Evasion (Agi/Per) | none; Warcraft for Leadership in battle |
| Body | Athletics (End/Str), Stealth (Agi/Per), Riding (Agi/Wil), Awareness (Per/Con) | none |
| Craft | Smithing (Str/Dex), Woodwork (Dex/Str), Textiles (Dex/Con), Leatherwork (Dex/Str), Building (Str/Int), Cooking (Dex/Per), Preparations (Dex/Int), Scribing (Dex/Mem) | Materials; Herb-lore for Preparations |
| Land | Farming (End/Per), Husbandry (Per/Wil), Hunting (Per/Agi), Fishing (Per/Con), Foraging (Per/Mem), Mining (Str/End) | Beasts, Herb-lore, Weather, Materials |
| People | Persuasion (Wil/Int), Bargaining (Int/Per), Intimidation (Wil/Str), Deception (Int/Wil), Insight (Per/Int), Teaching (Int/Wil), Leadership (Wil/Per), Performance (Dex/Mem) | Law and custom, Commerce |
| Practice | Medicine (Dex/Int), Navigation (Per/Int), Advocacy (Int/Mem), Research (Int/Con), Command (Int/Wil) | Anatomy, Geography, Law and custom, Mathematics, Warcraft |
| Magic | One skill per principle: Heat, Motion, Cohesion, Light, Flow, Charge, Life, Mind, Binding (Control/Concentration); Enchanting (Control/Dex) | The matching principle |

The list is data and can grow. P1 uses about fourteen of these.

## 4. Learning: one formula for doing and studying

Activities run in **parts of 10 game minutes** (6,000 ticks; DEC-0008). Each completed part of practice or study yields learning units for one skill or discipline:

```
LU = 100 × challenge% × day% × (100 + teacher + tool + talent + theory + spirits)% × body% × cap% × stage%
     (multiply all, divide by 100 for each percentage, truncate once at the end)
```

Cost of the next point at value v, for skills and disciplines alike: **`200 + 10 × v²` LU**.

| Reached | Total LU from 0 | At 1,200 LU a day (2 good hours) |
|---|---|---|
| Novice 10 | 4,850 | 4 days |
| Apprentice 25 | 54,000 | 45 days |
| Practitioner 40 | 213,400 | 178 days |
| Expert 55 | 550,550 | 1.3 years |
| Master 70 | 1,132,950 | 2.6 years |
| Grandmaster 85 | 2,028,100 | 4.7 years |
| 100 | 3,303,500 | 7.6 years |

Real progress is slower than the table, because full challenge is hard to find at high skill.

### Factors

| Factor | Rule |
|---|---|
| **challenge%** | d = task difficulty − skill. d below −30: **0** (trivial, nothing learned). −30 to −16: 25. −15 to −6: 60. −5 to +15: 100. +16 to +30: 60. Above +30: 25. A *certain* outcome (no draw) always gives 0 |
| **day%** | Two counters reset at the character's sleep (four hours of it, at least twelve hours after the last reset: DEC-0040). s = parts today in this skill: 1–12 → 100, 13–24 → 50, 25–36 → 25, beyond → 0. t = learning parts today in all skills: up to capacity (36 + Memory/10) → 100, the next 24 → 50, beyond → 25. day% = the lower of the two |
| **teacher** | A teacher whose skill is at least 10 above the learner adds 20 + teacher's Teaching / 2 (20 to 70). A text adds its clarity (0 to 30) |
| **tool** | Poor −20, standard 0, fine +10, superb +20 (SYS-ITEMS quality) |
| **talent** | 15 × affinity, affinity −2 to +3 (§6) |
| **theory** | If the governing discipline K is above the skill: + (K − skill), at most +50 |
| **spirits** | Spirits 70 or more: +10. Below 30: −25 (§7) |
| **body%** | Fatigue 60–79: 75. 80–94: 40. 95 or more: the activity stops. Nourishment below 30: a further ×75% |
| **cap%** | If the skill has a governing discipline K and skill ≥ K + 30: 25. Otherwise 100 (§5) |
| **stage%** | Life stage learning rate (§8) |

### Drills, tasks and teachers

- A **real task** (a commission, a fight, a patient) has its own difficulty.
- A **drill** has no stakes. Alone, its difficulty is the character's skill, capped at **40**. With a teacher or partner it is the partner's skill − 10. Solitary drilling therefore carries a character to Practitioner and no further. Beyond that, growth needs harder real tasks, better partners or study.
- **Outcome bonus:** when a part contains a resolved draw, a critical failure halves that part's LU and a great success adds 20%.

### Worked example

Teren, Smithing 31, works a morning shift of 30 parts at difficulty 30 under a master (Smithing 60, Teaching 30). challenge 100. Teacher 20 + 15 = 35. Fatigue below 60.

| Parts | day% | LU per part | Subtotal |
|---|---|---|---|
| 1–12 | 100 | 100 × 135% = 135 | 1,620 |
| 13–24 | 50 | 67 | 804 |
| 25–30 | 25 | 33 | 198 |
| | | **Total** | **2,622** |

The next point costs 200 + 10 × 31² = 9,810 LU, so the shift is about a quarter of a point. Strength gains 655 AU and Dexterity 327.

## 5. Knowledge is separate from skill

Knowledge disciplines (history, Materials, Anatomy, each magical principle, each language) are stored as **understanding 0–100** with five stages, specified in SYS-KNOW. They are learned by study, teaching and research with the formula above. Their link to skill:

1. **Cap.** A skill with a governing discipline K learns at 25% once it reaches K + 30. A smith with no grasp of Materials stalls in the Apprentice band; a physician ignorant of Anatomy stalls likewise.
2. **Acceleration.** While K is above the skill, practice gains up to +50%.
3. **No substitution.** Understanding never rolls in place of a skill. A scholar of Anatomy (70) with Medicine 5 sees accurate odds for a surgery and performs it as an untrained hand.
4. **Display.** Understanding sets how exactly odds, materials and magic costs are shown (SYS-KNOW §3).

## 6. Talents and affinities

At birth every character receives an **affinity** from −2 to +3 for each of the seven skill groups and each of the nine principles. Affinities come from the seed and, for children born in play, from the parents (average of both, ±1 by a keyed draw). The sum of all sixteen is fixed at +4, so nobody is gifted at everything.

- Effect: ×(100 + 15 × affinity)% on LU, and +5 × affinity on the potential of the group's main attributes.
- Affinities start **hidden**. One is revealed when the character has earned 20,000 LU in that group, when a teacher with Teaching 40 or more has taught them for a full day, or in a formative episode (§9).
- Affinity for a principle answers the open question in SYS-MAGIC: talent changes how fast a principle is learned and nothing else. An untalented character can still reach mastery, more slowly.

## 7. Needs and conditions

**Needs** are four quantities the day revolves around.

| Need | Range | Change | Thresholds |
|---|---|---|---|
| Nourishment | 0–100 | −1 per 2 parts awake, −1 per 6 parts asleep (about −56 a day). Snack +15, plain meal +30, good meal +40 | Below 30 *hungry* (learning ×75%, stamina recovery halved). Below 10 *starving* (condition; physical checks −10; interrupts activities). At 0 the *wasting* condition deepens weekly and ends in death in about three weeks |
| Fatigue | 0–100 (whole points; the rates below are met per thirty-minute activity part, DEC-0040) | Per part: light 0.3, work or study 0.7, heavy labour, training or combat 1.3. Sleep −2.0 per part | 60, 80, 95 as in §4; at 100 the character collapses into sleep |
| Warmth | felt temperature | Clothing, shelter, fire, weather (SYS-ITEMS §6) | *Chilled* and *overheated* conditions |
| Spirits | 0–100 | Drifts 1 a day toward 50. Raised by good food, company, festivals, rest days, music, great successes, a comfortable home. Lowered by hunger, cold, pain, grief, three days without company, ten days without a rest day, acting against a named trait | 70 or more: learning +10%, social checks +5. Below 30: learning −25%, Resolve −10. Below 10: *despondent* (activities may be interrupted) |

**Conditions** use the shared effect record: `{id, kind, source, severity 1–4, zone?, start, end?, modifiers[], visible, cure}`. Wounds, illnesses, strain from overdraw, grief, a trial's handicap, a borrowed capability, a blessing and a curse are all conditions. Anything that changes a number on the sheet for a time is a condition with a source the player can read.

## 8. Life stages

Each race defines an ordered list of stages as data. A stage has: name, start age, which systems are open, learning rate, skill ceiling, attribute drift, and whether the character is independent. Ages below are the human placeholder; other races give their own ages and may name stages differently. **Rules refer to stages, never to years.**

| Stage (human ages) | Learning rate | Skill ceiling | Systems open | Notes |
|---|---|---|---|---|
| Infancy (0–3) | — | — | none | Never played |
| Childhood (4–10) | 150% | 20 | Chapters and episodes | Not independent |
| Youth (11–15) | 125% | 35 | Chapters and episodes | Not independent |
| Early adulthood (16–24) | 110% | none | **All. Free play opens here** | Independence |
| Prime (25–44) | 100% | none | All | |
| Later years (45–59) | 90% physical, 100% other | none | All | Physical decline begins; Control is cheaper to raise |
| Old age (60+) | 75% physical, 100% other | none | All | Yearly Thread check (§10) |

## 9. Childhood (decision for Q-0005)

**Decision.** Childhood is played as **accelerated chapters with one playable formative episode per chapter**, with an optional **quick start** that replaces it with a short questionnaire. Free play opens at the first independent stage.

**Childhood lies in the Written.** A new character's early stages take place *before the world's start date*. The emergent simulation does not run during them. The home settlement's recent past is established content plus seeded variation (DEC-0001 layers 2 and 3). This follows the game's own rule (the past is established, the future is unwritten), makes a long-lived race's century of childhood cost nothing, keeps saves small, and gives the played childhood and the quick start the same world on the first free day. Children born *during* play grow up inside the running world as NPCs (§10).

**Structure.** Every race has exactly **eight chapters** before independence, split across its early stages (humans: four in Childhood, four in Youth). A chapter covers an equal share of the stage, whatever its length in years.

Each chapter, in order:

1. **The card.** One screen: the season, the household's situation, who is around.
2. **Three focus tokens.** The player places three tokens on the pursuits available in that home (typically six to eight: the parent's trade, chores, lessons, play with friends, roaming, the temple, a neighbour's workshop). At most two on one pursuit.
3. **The leap.** Time passes. Each token gives a fixed gain: in Childhood +2 points in the pursuit's skill or discipline and +1 in its primary attribute; in Youth +3 and +1. Stage ceilings apply.
4. **One formative episode.** The player picks one of three offered and **plays it**: 5 to 10 minutes on a real local map under the ordinary rules, scaled to a child (the flood year, the fair, the day in the workshop when something went wrong, a first sight of a working). Episodes teach the systems in miniature. By content rule they carry no lethal stakes for the child; they can leave a scar, a loss or a debt.

**What an episode can give** (fixed slots, so episodes vary *what* and never *how much*): one named relationship that persists into adult play; +20 on one trait axis, chosen by how the player actually behaved; one revealed affinity or one known fact; optionally a keepsake item.

**Budget at independence** (identical for every route and every race): 24 tokens (60 skill or discipline points and 24 attribute points over the race's base values), 8 episode results, the native language at 45, and the household's standing and property as the world defines them.

**Quick start.** Eight questions, one per chapter, each with four answers. An answer is a prepared placement of tokens plus a prepared episode result ("In the flood year you: carried water with the men / minded the little ones / watched the river-warden work / slipped away to the ruin"). A "decide for me" button answers from the seed. The questionnaire takes about two minutes and produces a character with the same budget as a played childhood. Played childhood gives memories and people the player knows first-hand; it gives no extra numbers.

## 10. Aging, death and succession

**Aging** (life-and-death rule 8: capacity falls, control rises). Applied by an event on each birthday:

| Stage | Physical attributes | Capacity | Control |
|---|---|---|---|
| Prime | no change | −1 every third year | normal cost |
| Later years | each loses 1 every second year | −1 every second year | AU cost ×75% |
| Old age | each loses 1 a year | −1 a year | AU cost ×75% |

A physical attribute that earned at least 6,000 AU in the past year skips that year's loss. Staying active slows decline and never stops it.

**The Thread check.** From the first birthday in Old age, and on each birthday after:

```
risk (per thousand) = 15 × years into Old age + frailty − Vitality / 2      (minimum 0)
```

Frailty is the sum of lasting injuries, strain and wasting. A keyed draw of 0–999 below the risk gives the condition **Failing**, which is visible and lasts at least one season. A second such result while Failing ends the life. Death in old age therefore always gives a season's warning: time to name heirs, teach, write and settle debts. Violent death, illness and overdraw give no such courtesy (SYS-COMBAT §6).

**When the player's character dies** (decision for Q-0006), after the Setting has passed without revival, the player chooses:

| Choice | Who | Requirement |
|---|---|---|
| **Heir** | A child or other kin | In an independent stage. If the only heirs are minors, the player may take a guardian from the household or leap forward to the heir's independence while the world runs |
| **Apprentice** | Someone bound to the character by an apprenticeship contract | Contract active at death |
| **Member** | A named member of an institution in which the character held office | Familiarity 40 or more with the character |
| **Stranger** | A new character in the same world, at the same date | Always available; uses the quick start |
| **End** | Close the chronicle of this world | Always available |

**What carries over, and by what rule.**

| Thing | Rule |
|---|---|
| Attributes, skills, understanding, techniques | **Nothing.** The successor has what they are, which is what the dead character and the world made them. Teaching a successor in life is the way to hand skill on |
| Property and money | By the will and the inheritance law of the jurisdiction (SYS-LAW), less dues. Not automatic |
| Offices | By each office's succession rule (SYS-INST). An heir is a candidate, not an owner, unless the rule is hereditary |
| Relationships | People who knew of the tie start at one third of their trust and respect for the dead character. Enemies remember too |
| Debts and contracts | Contracts on the estate pass with it. Exchange contracts bound to the dead Thread end, except terms written on a bloodline, an object or an institution |
| Knowledge of the world | The successor's own codex. The dead character's journal and notes exist only if they were written (literate, with writing kit) and survive as items; reading them adds their entries as *claimed* (SYS-KNOW §9) |
| The Trace | Remains. Where Trace-reading is practised, a successor may learn from it, at that practice's price and legal risk |

## 11. Limits against exploitation

| Exploit | Rule that stops it |
|---|---|
| Training one skill all day | Per-skill day%: the third two-hour block is worth a quarter; beyond six hours, nothing |
| Training everything all day | All-skill counter t, fatigue, Nourishment, Spirits |
| Trivial repetition (whittling a thousand pegs) | challenge% is 0 when difficulty is more than 30 below skill; certain outcomes teach nothing |
| Repeating one identical task | The second and later identical tasks in a day (same recipe and material, same partner, same lock) lose 20% each, to a floor of 20% |
| Drilling to mastery alone | Solitary drill difficulty capped at 40 |
| Skill without understanding | cap% at K + 30 |
| Borrowed skill as free practice | A borrowed capability earns no LU (SYS-EXCHANGE). An *insight* gives +10% LU in that skill for the next 20,000 LU, at most three per skill in a lifetime |
| Farming trials (Q-0016) | Lifetime ceilings on trial rewards: +10 per attribute, +30 attribute points in all, three techniques, two resistances. Two trials active at most. Each further trial of the same reward kind needs a challenge ratio 10 higher (SYS-COMBAT §11). Abandoning costs a 30-day wait |
| Reload for a better gain | Gains follow keyed draws and stored counters (DEC-0011) |

## 12. Traits, and what a character has become

**Traits emerge from behaviour.** There is no morality meter. Ten axes, each scored −100 to +100, both poles named without judgement:

| Axis | Poles | Examples of tagged deeds |
|---|---|---|
| Courage | bold ↔ cautious | Stood when Resolve was tested; withdrew early |
| Discipline | disciplined ↔ impulsive | Finished planned activities; abandoned them |
| Patience | patient ↔ restless | Careful work chosen; rushed work chosen |
| Ambition | ambitious ↔ content | Sought office, hard commissions; declined them |
| Composure | composed ↔ volatile | Talked down a threat; struck first in anger |
| Curiosity | curious ↔ settled | Experiments, unknown paths; routine kept |
| Generosity | generous ↔ grasping | Gifts, fair prices; hard bargains, hoarding |
| Candour | candid ↔ guarded (deceiving at the extreme) | Truth told at cost; deceptions attempted |
| Mercy | merciful ↔ hard | Yields accepted, wounds tended; none spared |
| Fidelity | steadfast ↔ faithless | Contracts and promises kept; broken |

- Each tagged deed adds 1 to 10 toward a pole. At each season boundary every score moves 2 toward zero.
- At ±60 the trait is **named** and stays until the score falls inside ±40.
- A named trait gives +5 on checks in its direction and −5 against it, changes how people who know the character respond to approaches (SYS-SOCIAL §5), opens or closes some offers, and costs 2 Spirits when acted against.
- NPCs have the same axes, set at generation and moved by their lives.

**Titles** are derived from the sheet by rules held as data: `{id, name, conditions[], kind}`.

| Kind | Source | Example |
|---|---|---|
| Descriptive | Skills, understanding, deeds counted | *Spellblade*: Blades 40 or more, a principle skill 40 or more, and ten fights in which both were used |
| Recognised | A community's reputation (renown 30 or more with a matching known-for tag) | *The physician of Harrowford* |
| Conferred | Granted by an institution or office | *Master of the smiths' guild* |

The sheet shows up to three, strongest first. Titles never gate an action. They change how strangers address the character and what the world expects.

## Interactions

- **Activities (DEC-0008):** every gain is paid per completed part; interruption keeps what was earned.
- **Knowledge (SYS-KNOW):** understanding uses the same cost curve; caps and accelerates skill.
- **Combat (SYS-COMBAT):** wounds are conditions; stamina, pain tolerance and Resolve derive from attributes; challenge ratio for trials.
- **Items (SYS-ITEMS):** tool quality, load, warmth.
- **Social (SYS-SOCIAL):** traits, teaching, children's chapters filled by what the household did.
- **Exchange (SYS-EXCHANGE):** trials and borrowings are conditions with contracts behind them; ceilings set here.
- **World simulation (SYS-SIM):** summarised NPCs advance by a monthly life step that uses the same curve in aggregate.

## Open questions

- Race stage tables and attribute ranges wait for `03-world/races.md`; whether long-lived races receive a compensating limit in adult learning rate is a races decision.
- Whether the all-skill counter should exclude paid work (so labourers can still study at full value in the evening) needs playtest data.
- The catalogue of formative episodes per culture (content pipeline).
- Whether a guardian interlude is worth building, or the leap to the heir's independence is enough (P2 or later).

## Prototype scope

- **P0:** the sheet as data; Strength, Agility, Endurance in use; needs disabled except fatigue; one condition kind (a trial's handicap).
- **P1:** all attributes stored, about fourteen skills, the learning formula with teacher, tool, fatigue and day factors, needs, wounds as conditions, three trait axes, descriptive titles, quick start only.
- **P2:** talents revealed, all trait axes, recognised and conferred titles, aging events, playable chapters for one culture, succession by heir and apprentice.
