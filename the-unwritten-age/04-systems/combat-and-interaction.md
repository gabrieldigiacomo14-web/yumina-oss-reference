---
id: SYS-COMBAT
title: Combat and physical interaction
status: decision (delegated)
version: 1.0
depends_on: [FND-PHYS, FND-SIM, SYS-PROG, SYS-ITEMS, DEC-0007, DEC-0010, DEC-0011]
affects: [SYS-MAGIC, SYS-SOCIAL, SYS-LAW, SYS-WORLD, TEC-ARCH]
---

# Combat and physical interaction

**Scope:** what happens when bodies, weapons and intentions meet: personal fights, hunting, restraint, stealth, and the ways a confrontation ends without a death. Mass battles are aggregated in `institutions.md`.

**Position.** Combat is not a separate mode. It is the ordinary world with the clock stopping more often. The same map, the same physics, the same resolution scale, the same magic. Fights are short, dangerous and expensive, and most sensible people and animals avoid them. All numbers are placeholders for balancing in P1.

## 1. Time

- **No rounds** (DEC-0007). Every action has a duration in ticks (1 tick = 0.1 s). The clock runs until the player's character is ready, then stops for a choice. Others act when *they* are ready.
- **An encounter begins** when any party within perception takes or declares a hostile action, or when the player asks for step-by-step time. It ends when no hostile intent remains within perception for 10 seconds; the clock returns to live.
- **Action durations** (base; multiplied by `100 / (75 + Agility/2)` and by encumbrance):

| Action | Ticks | Notes |
|---|---|---|
| Step one tile | 7 | 10 in mud, 14 in water (terrain cost) |
| Turn, draw a sheathed weapon, drop an item | 5 | |
| Quick strike | 10 | −10 to hit, −25% force |
| Strike | 15 | |
| Heavy strike | 24 | +10 force band, +25% force; interruptible |
| Thrust with reach weapon | 15 | Reach 2 tiles |
| Loose a drawn bow | 6 | |
| Nock and draw | 20 | Long bow 28 |
| Guard (hold a defence) | until next action | +15 to the next defence; no attack |
| Grapple, shove, trip | 15 | Opposed checks |
| Shout, command, demand surrender | 5 | Social action in a fight (§8) |
| Working | its casting time | Interruptible (§7) |

- **Interruption.** Being hit for more than a graze during an interruptible action forces a Concentration check (difficulty 30 + severity × 15). Failure cancels the action; time spent is lost.
- **Reactions.** Defending is not an action and costs no time, but each defence after the first before one's next action is at −15, cumulative. Three opponents are far worse than three times one.

## 2. Attack and defence

One opposed check on the five-band scale (DEC-0010).

```
margin = attack skill + attrMod + weapon handling + situation
       − (defence skill + attrMod + shield/parry bonus + situation)
       + spread
```

- **Attack skill:** the weapon group (Blades, Hafted, Polearms, Bows, Thrown, Unarmed).
- **Defence**, chosen by the defender or automatically the best available: **Evade** (Evasion; halved in heavy armour; needs a free adjacent tile for full value), **Parry** (weapon skill − 10; cannot parry arrows), **Block** (Shield skill + shield size bonus 10/20/30; works against arrows).
- **Situation modifiers** (each from the simulation, not from a fight-only rule):

| Circumstance | Modifier |
|---|---|
| Target unaware | Defence counts as 0; result band +1 |
| Attacking from behind or the flank | +15 / +8 |
| Higher ground | +5 |
| Poor footing (mud, water, ice, rubble) | −10 to both attack and Evade for whoever stands in it |
| Darkness without night sight | −20 attack; −20 defence against the unseen |
| Wounded, exhausted, afraid | From conditions (§5, §6) |
| Reach advantage on first exchange | +10 to the longer weapon; lost once inside its reach |
| Cramped space | −15 for weapons longer than the space |

- **Result bands for the attacker:**

| Band | Result |
|---|---|
| Critical failure | Miss, and exposed: off balance (next action +50% time) or weapon mishap by condition |
| Failure | Miss or clean defence |
| Partial | **Graze:** force halved; hits the armour's best-covered part of the zone |
| Success | Solid hit |
| Great success | Hit to a chosen or vulnerable part: bypasses partial coverage, force +25% |

- **Odds are shown** as five percentages before the player commits, when the character can see the opponent and has fought or studied that kind of weapon or creature. Otherwise a range is shown.

## 3. Force, damage types and materials

Damage is not a hit-point subtraction. A hit delivers **force** of a **type** to a **body zone**, through whatever covers it.

- **Force** = weapon base × (75 + Strength/2)% × strike type × band factor. Bows use draw weight instead of Strength.
- **Types:** **cut**, **pierce**, **crush** (weapons, teeth, falls) and **heat**, **chill**, **charge** (fire, frost, lightning; from the physical rules and from workings). There is no "magic damage": a working that burns does heat.
- **Weapons** (examples; full table in `items-materials-crafting.md`):

| Weapon | Base force | Type | Time | Reach | Notes |
|---|---|---|---|---|---|
| Knife | 8 | cut/pierce | fast (−3) | 1 | Concealable; best in a grapple |
| Hand axe | 14 | cut | 0 | 1 | A tool first |
| Short sword | 13 | cut/pierce | 0 | 1 | |
| Spear | 14 | pierce | 0 | 2 | The common soldier's weapon |
| Quarterstaff | 10 | crush | 0 | 2 | Parry +5 |
| Maul | 22 | crush | slow (+6) | 1 | Two hands |
| Short bow | 12 | pierce | — | 20 tiles | −1 force per 4 tiles |
| Fen boar's tusks | 16 | pierce/cut | 0 | 1 | Charge: +50% after 3 tiles' run |

- **Protection.** Each covering has a value against each type. Force that exceeds protection gets through; the remainder decides the wound. Blunted force still bruises: half of the stopped force from **crush** passes through flexible armour.

| Covering | Cut | Pierce | Crush | Heat | Chill | Charge | Weight (full) | Notes |
|---|---|---|---|---|---|---|---|---|
| Wool clothing | 1 | 0 | 1 | 1 | 4 | 1 | 2 kg | Wet wool still warms |
| Padded jack | 5 | 3 | 5 | 2 | 5 | 2 | 4 kg | Hot in summer |
| Boiled leather | 7 | 5 | 4 | 3 | 2 | 2 | 6 kg | |
| Mail over padding | 14 | 8 | 7 | 2 | 1 | −4 | 14 kg | Conducts charge; rusts |
| Plate harness | 18 | 14 | 10 | 3 | 0 | −6 | 25 kg | Rare; Vessarine knights |
| Fen boar hide | 6 | 5 | 6 | 2 | 3 | 1 | — | Natural |

Material properties come from the materials table, so a bronze blade, a bone point and a steel edge differ by the same rules as everything else.

## 4. Body zones and wounds

**Zones** (humanoid): head, chest, abdomen, right arm, left arm, right leg, left leg. Hit location is drawn (keyed), weighted by posture and attack direction; a great success may choose. Other body plans (boar, bird, Tirrik membranes) define their own zones as data.

**Severity** from penetrating force relative to the target's size and Vitality:

| Severity | Penetrating force (human-sized) | Effect | Typical healing |
|---|---|---|---|
| 1 Graze | 1–3 | Pain +5; no lasting effect | 2 days |
| 2 Light | 4–7 | Pain +15; bleeding 1; −5 to actions using the zone | 1–2 weeks |
| 3 Serious | 8–13 | Pain +30; bleeding 2–3; zone impaired (arm: drop item; leg: half speed; head: stunned 3–10 s) | 4–8 weeks; may scar |
| 4 Grave | 14–20 | Bleeding 4+; zone useless; shock check; chest/abdomen/head: dying without treatment | Months; lasting impairment likely |
| 5 Mortal | 21+ | Head, chest: death in seconds to minutes. Limb: maimed or severed | — |

- **Wounds are records, not a number.** Each wound stores zone, type, severity, time, treated or not, infected or not. The character sheet shows them in plain words.
- **Bleeding** drains Blood per minute; low Blood causes weakness, then unconsciousness, then death. Pressure, bandage, cautery (heat!) or a Life working stops it.
- **Type consequences:** cut bleeds most; pierce infects most and reaches organs; crush breaks bone and concusses; heat burns (pain, infection, scarring; cauterises); chill numbs and stiffens (frostbite); charge stuns and can stop a heart.
- **Pain** reduces all checks by Pain/5, resisted by Willpower. **Shock** at grave wounds can end a fighter's part in the fight without killing them.
- **Infection** is checked daily for untreated wounds (dirt, water, type). Fever kills more fighters than blades do. Medicine and clean dressing matter.
- **Healing** takes weeks and needs rest and food; ambient mana changes the rate (`ecology-and-bestiary.md` §2). Life workings speed natural healing and close fresh wounds at a price; they do not regrow limbs or undo the Setting.
- **Death** follows `life-and-death.md`. The player's death is real within the save rules of DEC-0004; succession is in `character-progression.md` §10.

## 5. Stamina and fatigue

- **Stamina** (short-term, 0–100, from Endurance) is spent by strikes (2–5), defences (1–2), running, grappling, and carrying. It recovers 1 per second when not acting, less when wounded.
- At Stamina below 30: −10 to checks. At 0: only Guard and walking; the fight is effectively lost.
- Long-term **Fatigue** caps Stamina. A tired traveller starts a fight already weak.
- Armour costs Stamina with every action in proportion to its weight over capacity. Heavy armour wins short fights and loses long ones.

## 6. Morale, fear and the end of a fight

- Every combatant with a mind has **Resolve** (from Willpower, traits, cause, leadership, numbers, wounds). Events test it: first wound, a grave wound, an ally falling, being outnumbered, a leader's death, fire, an unknown working.
- Failing a test steps down: **steady → shaken → breaking → routed/surrendering**. Animals mostly break at their first serious wound; mothers with young do not.
- **Most fights end by someone leaving or yielding, not by death.** NPCs value their lives according to their traits and stakes. A robber wants a purse, not a murder charge.
- **Surrender and mercy** are actions. Accepting creates obligations in law and relationships (ransom, parole, grudges, gratitude). Killing someone who yielded is a distinct deed that witnesses remember.
- **Player Resolve** is not enforced as loss of control. It appears as penalties (shaking hands: −10) and as information ("you want to run"), and the player decides.

## 7. Magic in a fight

- A working is an action with a casting time (`magic.md`), nearly always **interruptible**, costing mana and Stamina. It resolves on the same scale; mishaps under pressure are likelier (Concentration check at −10 if struck during the last 3 seconds).
- Workings act through the physical rules: heat ignites what has fuel; water conducts charge; ice makes footing poor for everyone. Terrain and weather are part of every magical fight.
- **Resistance** opposes workings that target a mind or living body directly. Workings on the environment are not resisted: you cannot "resist" the floor being on fire.
- Prepared positions, enchanted items and patience beat raw power. A mage caught unprepared at arm's length is in serious danger.

## 8. Not fighting

Every confrontation offers ways out that use the same clock:

| Way | Resolution |
|---|---|
| **Avoid** | Stealth vs Awareness (light, cover, noise from armour and ground, wind for scent). Being unseen is a state per observer, not a mode |
| **Leave** | Movement; pursuit compares speed, Stamina and terrain. Dropping loot or food distracts animals and some people |
| **Talk** | Persuasion, Intimidation, Deception, Bargaining as 5-tick actions during the encounter; opposed by Insight and Resolve; modified by relationship, reputation, visible strength |
| **Yield or pay** | Always available against anything that wants something other than your death |
| **Restrain** | Grapple, pin, bind, disarm: opposed checks; ends a fight without wounds; lawful where killing is not |
| **Call authority or help** | Shouting brings whoever would really hear and care |
| **Change the ground** | Close a door, cut a rope, flood, light, darken: the grammar of `simulation-grammar.md` |

## 9. Hunting and animals

Animals use the same rules with body plans, natural weapons and temperaments from `ecology-and-bestiary.md`. Hunting is mostly tracking, approach (wind, cover) and one good shot; a wounded animal flees and must be followed by blood trail, or it dies somewhere else and is wasted.

## 10. Worked example

*A second-month character (Blades 22, Evasion 18, Strength 52, Agility 55, padded jack, short sword) surprises a fen boar sow (attack 35, defence 20, hide 6/5/6, 110 kg, Resolve high because of her young) at 4 tiles in reed mud.*

1. **Tick 0.** The sow charges: 4 tiles at 5 ticks each in mud for her (10 for the player). The clock stops for the player. Options shown with odds: *stand and strike as she arrives*, *step aside* (Evade), *climb the willow* (2 actions, not enough time), *drop the eel basket* (distraction: animals with young ignore it).
2. The player chooses **Guard, then strike**. Tick 20: the sow arrives with her charge bonus. Her attack 35 against Evade 18 + Guard 15 − mud 10 = 23, so her base margin is +12. The odds panel showed, for her: critical failure 0%, failure 16%, partial 30%, success 44%, great success 11%. Draw: spread −9, margin +3: **partial, a graze**. Force 16 × 1.5 (charge) × 0.5 (graze) = 12 pierce against the padded jack (3): 9 penetrating, a **serious wound** to the left leg: bleeding 2, Pain +30, half speed. Even a graze from a charging boar is a bad wound.
3. **Tick 20.** The player strikes (15 ticks): Blades 22 + attrMod 1 − mud 10 − pain 6 = 7 against her defence 20, base margin −13. Odds shown: critical failure 11%, failure 44%, partial 30%, success 16%, great success 0%. Draw: spread +24, margin +11: **success.** Force 13 × (75 + 26)% = 13 cut against hide 6: 7 penetrating, a **light wound** to her shoulder.
4. **Tick 35.** Her Resolve test for a first wound: she passes (young nearby). She turns (5 ticks) and gores again (15). The player, with the odds visibly against them and one leg failing, chooses between **dropping the eel basket and backing toward the dry bank** (animals defending young do not take bait, but she may not pursue beyond 6 tiles from her litter) and **guarding where they stand**.

The fight continues a few more seconds. Likely outcomes from 1,000 simulated repeats of this setup (target for tuning): player gets away with a light or serious wound 55%; drives her off 15%; kills her 3%; is gravely wounded 22%; dies 5%. The lesson the game intends: the rootings and the wallow thirty tiles back were the warning, and a spear, a companion, a dog or a different path was the answer.

## 11. Limits and fairness

- **No level scaling** and no enemy health bars beyond what the character could see (bleeding, limping, breathing hard).
- **Draws are keyed** (DEC-0011): reloading does not change this strike's result; a different action or better circumstances do.
- **Lethality is honest and signposted.** Dangerous places and creatures are learnable as dangerous before they are met. With ordinary saving allowed (DEC-0004), the cost of a lost fight is the player's choice to accept.
- **Anti-exploits:** no skill gain from certain outcomes or helpless targets; sparring uses blunted weapons and learning caps (`character-progression.md` §4); killing has legal, social and Trace consequences that make it a poor way to get rich.

## Prototype scope

- **P0:** none.
- **P1:** encounter clock; strike/guard/step/quick/heavy; Evade/Parry/Block; three weapon types, bow; four coverings; zones and wound records with bleeding, pain and healing; Stamina; morale and surrender; talk and flee; the fen boar, wolf and one human opponent; odds panel. Target: the worked example reproduces its outcome distribution within ±5 points.
- **Later:** grappling detail, mounted combat, formations, siege, the aggregated battle model.

## Interactions

- **Physical laws and grammar:** all environmental effects come from there.
- **Items:** weapon and armour values derive from form, material, quality and condition.
- **Progression:** skills, attributes, learning limits, aging.
- **Law and social:** violence is a deed with witnesses, penalties, feuds and reputation.
- **Life and death:** Threads, Traces, the Setting; killing leaves a Trace that can be read.

## Open questions

- Whether hit location should be shown before the strike (as odds) or only after.
- How much of the encounter clock is automated for trivial fights (a rat).
- Balance of ranged weapons against the short sight lines of a phone-sized map view.
