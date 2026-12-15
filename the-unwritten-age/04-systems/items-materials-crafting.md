---
id: SYS-ITEMS
title: Items, materials and crafting
status: decision (delegated)
version: 1.0
depends_on: [FND-PHYS, FND-SIM, SYS-PROG, SYS-MAGIC, DEC-0008, DEC-0010]
affects: [SYS-COMBAT, SYS-ECON, SYS-KNOW, TEC-ARCH]
---

# Items, materials and crafting

**Scope:** what a thing is, what it is made of, how its usefulness follows from that, and how people make, mend and enchant things.

**Position.** There is no item database of thousands of hand-written entries. An item is a **form** made of **materials** at some **quality** and **condition**, perhaps with an **enchantment**. Everything it does is derived from those five facts by rules. A new material or a new form multiplies content without new code. Numbers are placeholders.

## 1. The five facts

```
item = { form, parts: [{ role, material }], quality, condition, enchant?, maker?, history? }
```

| Fact | Meaning | Example |
|---|---|---|
| **Form** | What it is shaped to do: a template with part roles, size, base handling and uses | `short-sword`: blade (edge material), grip, guard |
| **Materials** | What each part is made of | blade: bloomery steel; grip: ash wood, leather wrap |
| **Quality** | How well it was made, 1–5: poor, plain, good, fine, superb | good (3) |
| **Condition** | How worn it is, 0–100 | 82 |
| **Enchantment** | An optional bound working (§7) | none |

`maker` and `history` (who made it, notable deeds done with it) are kept for named items only. They cost nothing mechanically and give objects a past: "Dorn's first good blade".

## 2. Materials

A material is a row of physical properties, the same ones `physical-laws.md` uses. Scale 0–100 unless stated.

| Material | Hardness | Toughness | Edge | Density (kg/L) | Burns? (fuel) | Melts/chars at | Conducts heat / charge | Rots / rusts | Mana affinity | Source |
|---|---|---|---|---|---|---|---|---|---|---|
| Ash wood | 20 | 45 | 5 | 0.7 | yes (60) | chars 300° | low / none | rots (slow) | 10 | Hangerwood |
| Blackmast oak | 30 | 50 | 5 | 0.9 | yes (55) | chars 320° | low / none | rots (very slow) | 15 | Hangerwood |
| Sallow withy | 8 | 60 | 0 | 0.5 | yes (50) | chars 280° | low / none | rots | 10 | Greyfen |
| Reed | 3 | 20 | 0 | 0.2 | yes (90, when dry) | chars 250° | low / none | rots (fast) | 5 | Greyfen |
| Linen / wool | 2 | 30 | 0 | 0.3 | yes (40) / poor (15) | chars | low / none | rots / moths | 5 | Farms |
| Leather | 10 | 55 | 0 | 0.9 | poor (15) | chars | low / none | rots if wet | 10 | Hides |
| Bone, antler, tusk | 35 | 25 | 25 | 1.8 | no | chars | low / none | slow | 20 | Animals |
| Flint | 60 | 5 | 55 | 2.6 | no | — | low / none | — | 5 | Chalk downs |
| Copper | 30 | 60 | 20 | 8.9 | no | melts 1085° | high / high | greens | 25 | Kelder mines |
| Bronze | 45 | 55 | 40 | 8.8 | no | melts 950° | high / high | slow | 25 | Trade |
| Bog iron (wrought) | 45 | 70 | 35 | 7.8 | no | works at 1100° | medium / high | rusts | 5 | Greyfen ore, Hollin forge |
| Bloomery steel | 65 | 55 | 65 | 7.8 | no | works at 1100° | medium / high | rusts | 5 | Skilled smith |
| Silver | 25 | 50 | 10 | 10.5 | no | melts 960° | very high / very high | tarnishes | 55 | Trade |
| Stone (grit) | 55 | 15 | 10 | 2.5 | no | — | low / none | — | 10 | Quarry |
| Glass | 50 | 3 | 60 | 2.5 | no | softens 700° | low / none | — | 30 | Lantern League |
| Peat / charcoal | — | — | — | 0.4 / 0.2 | yes (45 / 75, hot, little smoke) | — | — | — | 0 | Fen / colliers |
| Lantern-eel skin | 5 | 40 | 0 | 0.9 | poor | chars | low / none | slow | 70 (Light) | Deep fen |
| Hob-badger claw | 55 | 40 | 50 | 2.0 | no | — | low / none | — | 65 (Cohesion) | Hangerwood |

- **Mana affinity** is how well a material holds a bound working. Iron holds almost none (which is why iron tools are trusted and iron doors are used against workings); silver, glass and Quickened materials hold much.
- **Unknown properties are hidden** until learned (`knowledge-and-discovery.md`): a newcomer sees "a grey metal", a smith sees bloomery steel and its numbers.

## 3. Derived properties

Rules, not entries. Examples:

| Property | Derivation |
|---|---|
| Weight | Form volume × material density, per part |
| Weapon base force | Form's force factor × (edge for cut/pierce, density for crush) × quality factor |
| Edge retention | Hardness; condition falls with use in proportion to (100 − hardness) |
| Breakage | Chance on critical failure or on striking harder material, from toughness |
| Armour values | Form coverage × material (hardness → cut, toughness → pierce/crush, conductivity → heat/charge penalties) |
| Warmth, wetting | Material insulation, changed by the `wet` state (wool keeps half its warmth wet; linen none) |
| Flammability | From `burns` and fuel; a wooden shield can catch fire |
| Tool bonus | Quality: poor −20, plain 0, good +5, fine +10, superb +20 on checks made with it |
| Value | Material cost + labour time × maker's wage × quality factor, then the market (`economy-and-professions.md`) |
| Enchantment capacity | Lowest mana affinity among load-bearing parts × quality factor |

**Quality factor:** 0.8, 1.0, 1.1, 1.2, 1.35 for qualities 1–5.

**Condition:** at 50, a −5 penalty; at 25, −15 and a chance to fail in use; at 0, broken. Maintenance (whetting, oiling, patching) restores condition up to a ceiling that itself falls slowly; things wear out for good eventually.

## 4. Forms

Forms are grouped by use. Each lists part roles, the skill and tools to make it, base labour, and what it enables.

| Group | Examples (P1) | Notes |
|---|---|---|
| Tools | Knife, axe, hammer, tongs, sickle, spade, needle, eel-spear, tally-rod | Required for activities; tool quality enters checks and learning |
| Weapons | Short sword, spear, staff, maul, short bow, arrows, sling | `combat-and-interaction.md` §3 |
| **Clothing** | Shirt, hose, kirtle, cloak, hood, shoes, mittens | A separate layer from armour: warmth, wet protection, social signal (status, trade, faith, mourning). Worn in up to three layers per zone |
| **Armour** | Padded jack, leather cap, mail shirt, shield | Worn over clothing; weight, heat load, noise; unlawful or rude in some places |
| Containers | Sack, basket, cask, jar, waterskin, purse | Capacity by volume and weight; what leaks, what keeps food |
| Furniture and fittings | Bed, chest, door, lock, loom, forge, oven | Placed in the world; enable activities |
| Materials in trade form | Bar iron, plank, hide, bolt of cloth, bundle of reeds | Inputs |
| Food and preparations | Bread, smoked eel, pottage, ale; poultice, tincture, midge oil | Spoilage by time, temperature and wet |
| Writings | Letter, ledger, book, map, tally-stick | Carriers of knowledge; can burn, rot, be copied |
| Reagents and stores | Dried fenbloom, storm-crow feather, a sealed **store** of mana | Used in workings and enchanting |

**Carrying.** Capacity by weight (from Strength and people) and by slots (hands, belt, back, containers). Encumbrance slows actions and drains Stamina. A cart, a boat or a pack animal is the answer to bulk, and each is an item too.

## 5. Crafting

Crafting is an **activity** (DEC-0008): time passes in parts of 10 game minutes; it can be interrupted and resumed; outcomes are resolved on the five-band scale.

**A recipe** is: form + allowed materials per part + tools + station + skill and difficulty + labour in parts + steps.

| Step | What happens |
|---|---|
| 1. Plan | Choose form, materials, and **intent**: *quick* (−10 difficulty, −1 quality cap, 70% time), *careful* (standard), *masterwork* (+15 difficulty, +1 quality cap, 200% time) |
| 2. Preconditions | Certain checks from the world: is the forge hot enough for this metal (1100° for iron: needs charcoal and bellows), is the wood seasoned, is the clay dry? Failures here are known in advance, not rolled |
| 3. Critical operations | One to three uncertain checks at the points that matter (the weld, the quench, the fit). Each is a keyed draw with odds shown |
| 4. Result | Quality from the worst critical operation and the maker's skill band |

**Quality from outcome:**

| Worst operation | Quality | Notes |
|---|---|---|
| Critical failure | Ruined: materials partly lost (half recoverable for metals, none for cloth cut wrong); possible injury (burn, cut) | |
| Failure | Poor (1), or stop and redo the step at half its time | The maker chooses |
| Partial | Plain (2) | |
| Success | Good (3) | Capped by skill band: Apprentice 3, Practitioner 4, Expert and above 5 |
| Great success | One above success, to the cap | A superb item needs Expert skill, masterwork intent and luck |

**Why it is not a menu click.** Preconditions come from the simulation (fire temperature, material state, light, a steady hand when unhurt). Help matters (a striker at the anvil: +10 and 30% less time). The shift at Dorn's forge in P0 is this model in small: the bellows check is a critical operation.

**Other making activities** use the same model: cooking, brewing, tanning (weeks, smell, water), weaving, building (many workers, stages, weather), preparations (herbs: Preparations skill and Herb-lore; dose matters), copying a book (Scribing; errors propagate into the copy).

**Repair** restores condition up to the item's ceiling: 20% of making time, same tools, difficulty −10.

**Salvage** returns materials by rule (metal mostly, wood partly, cloth as rag).

**Invention.** A recipe is knowledge. New recipes come from teachers, writings, taking an item apart (Research + the craft), or experiment: any form may be attempted in any physically suitable material without a recipe at +20 difficulty, and success writes the recipe. The player can therefore discover that hob-badger claw makes a fine burin without the game listing it anywhere.

## 6. Ownership, marks and theft

Every item has an **owner** (a person, household or institution) and a location. Taking is theft when the owner has not consented, whether or not anyone sees; being caught depends on witnesses, and being suspected depends on marks, rarity and gossip (`law-crime-authority.md`). Makers' marks, charter seals and brands exist as item facts. Stolen distinctive goods are hard to sell near home.

## 7. Enchanted items, stores and artifacts

Three different things, deliberately distinct:

| | What it is | Made by | Limits | Price paid |
|---|---|---|---|---|
| **Store** | A sealed vessel holding mana for later use | Drawing at a rich place into a prepared vessel (glass, silver); a League trade | Leaks 1–5% a month by material and quality; thins the ground it was drawn from | The land's |
| **Enchanted item** | An ordinary item carrying one bound working of the Binding principle, drawing on its own small reserve or on ambient mana | Enchanting (skill) + the principle skill, at the item's making or after, as a long crafting activity with a working as its critical operation | Capacity from material affinity and quality; effect sizes are those of a modest working; runs down and must be renewed; fails on thin ground; can be dispelled or broken | The maker's mana and time; reagents |
| **Inscribed artifact** | An object with one outcome fixed for good (GT: Inscription) | Lost Ivathi technique | Does one thing, exactly, always, anywhere, without upkeep, and deadens the ground around it permanently | Possibility, taken once and for ever from wherever the terms foreclosed it |

- **Enchantment examples at P1 scale:** a lamp of lantern-eel skin and glass that glows a night per day of light; a whetstone that keeps an edge (Cohesion); a wool cloak that sheds water (Flow); a wight-withy snare.
- **Enchanted items are tools, not stat bonuses.** Each effect is a working with the usual verbs and limits, so it interacts with the world like any working.
- **Inscribed artifacts are history, not loot.** There are few; each is unique, named, placed by the world's history, and dangerous to own because of what it does to land and what states and faiths will do to get or destroy it. They cannot be made in the game as it starts. Whether anyone ever learns to make one again is an emergent question the world's factions are actively pursuing (`history.md`, revivalism).
- **Identification** is knowledge: a character with low Sensitivity and no instruments sees a lamp. One with mana-sight sees that it is bound, and how strongly. Understanding *what* it does needs study or use.

## 8. Limits against exploitation

- Making the same item repeatedly gives no learning once it is trivial for the maker (challenge rule in progression).
- Markets are finite: a village will not buy a hundred knives (`economy-and-professions.md`).
- Materials are finite per region and season; ore, timber and game are counted.
- Masterworks need rare skill and time; enchantments run down; stores leak.

## Prototype scope

- **P0:** items as simple counts (tinder, coppers); the forge shift as an activity with one critical operation.
- **P1:** the five facts; about 12 materials and 25 forms; derived weight, force, armour, warmth, value; carrying; smithing, cooking and one preparation as full crafting activities; repair; clothing layers with warmth and wet; one enchanted item.
- **Built so far in P1 (2026-12-15, `game/src/items.ts`):** the five facts without enchantment; 12 materials; 18 forms (8 tools and weapons, 6 clothes, 4 armours); derived weight, force, zone protection, warmth with wetting, value; carrying with an easy load of 25 kg at Strength 50 and a refusal at twice that; wear from use; smithing of seven forms at Dorn's second anvil with three intents, two critical operations, quality capped by rank, leaving and taking up a piece, and mending with a falling ceiling. **Simplified for now:** a failed operation gives a poor piece (the choice to redo the step is not offered); wood for hafts is included in the forge fee; only knives and cloaks trade at the stall as items; no containers, cooking, preparations or enchanted item yet.
- **Later:** building, invention by experiment, books and copying, the store trade, Inscribed artifacts in the world.

## Interactions

- **Physical laws:** material properties are the physics table; items burn, rust, soak and conduct.
- **Combat:** force and protection derive from here.
- **Economy:** value and production chains.
- **Knowledge:** hidden properties, recipes, identification.
- **Magic and exchange:** enchantment is a Binding working; Inscribed artifacts are the canon's central danger.

## Open questions

- Number of quality steps shown to the player (five words, or words plus a number for experts).
- Whether per-item condition is tracked for all items or only durable goods (proposal: durable goods; consumables stack).
- State size: a full household inventory per NPC is too large; proposal is household wealth plus a short list of notable items for NPCs outside the local map.
