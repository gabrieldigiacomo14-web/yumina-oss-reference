---
id: WLD-ECOLOGY
title: Ecology and bestiary
status: decision (delegated)
version: 1.0
depends_on: [FND-META, FND-LIFE, FND-PHYS, WLD-GEO]
affects: [SYS-COMBAT, SYS-ECON, SYS-ITEMS, SYS-SIM, SYS-KNOW]
---

# Ecology and bestiary

**Scope:** how living things fit together on Ennoth, how ambient mana shapes them, the species of the starting region as structured entries, and the things that are not quite alive. Creatures here are neighbours, food, livestock, hazards and resources before they are opponents.

Numbers are placeholders. "GT" is ground truth.

## 1. Principles

1. **Animals are simulated populations first.** Each region tracks a number per species (`world-simulation.md`). Individuals exist only near the player. Hunting, disease, hard winters and habitat change move the numbers; numbers move prices, predators and people.
2. **Nothing exists to be fought.** Every species has a diet, a habitat, an activity pattern and a reason to avoid or approach people. Most flee. A few defend young or territory. Very few hunt people, and only in stated conditions (winter hunger, injury, thin ground).
3. **Ordinary life is mostly ordinary.** About four species in five are close kin of real-world animals with original names where the form differs. Strangeness comes from mana.
4. **No level scaling.** A marsh boar is as dangerous on the first day as on the thousandth. What changes is the player's skill and preparation.
5. **Everything dead leaves something.** Carcasses feed scavengers, rot, and can be butchered into materials with real properties (`items-materials-crafting.md`).

## 2. Mana and life

GT (`metaphysics.md`): mana is unspent possibility. Life both needs it and makes it.

| Ambient mana | Name | Effect on living things |
|---|---|---|
| 0 | **Written** | Nothing changes. Nothing can live, die, rot or heal. Entry is fatal to open futures within hours to days |
| 1–15 | **Dead ground** | Seeds do not sprout; wounds do not heal; no births. Residents lose Spirits daily; workings cost ×4. Only Sett are unaffected |
| 16–30 | **Thin** | Poor harvests (−40%), low fertility, slow healing (×0.5), few insects, quiet. Workings cost ×2. Animals leave |
| 31–60 | **Ordinary** | The world as described elsewhere |
| 61–85 | **Rich** | Fast growth (+30%), more twins and more monsters, vivid colours, healing ×1.5. Workings easier; mishaps larger. **Quickened** forms appear |
| 86–100 | **Threshold** | Small places only. Bindings set easily. The Unbegun gather. Plants and animals here are often individually strange |

**Quickening.** GT: generations bred on rich ground accumulate small expressions of one principle: a heron that chills the water it stands in, a moss that glows. A Quickened lineage has **one** minor effect drawn from one of the nine principles (`magic.md`), paid for from ambient mana. On thin ground the effect fails and the animal weakens. Quickened species are the world's only "magical creatures", and each follows the same rules a mage does.

**Feedback (a stabilising pressure).** Life raises ambient mana a little; routine and extraction lower it. Abandoned land recovers by about 1 point a year toward its biome's value (`geography.md` §1.4). Over-hunted, over-farmed or over-drawn land declines. This is the mechanism behind the Fallow Doctrine and the Kheld rotations.

## 3. Biomes of the starting region

| Biome | Mana | Producers | Grazers and small things | Predators | People take |
|---|---|---|---|---|---|
| **The Greyfen** (marsh) | 65–80 | Reed, sallow willow, fenbloom, duckweed, peat moss | Eels, marsh carp, frogs, midges, waterfowl, marsh hare, fen vole | Grey heron, pike, otter, marsh harrier, fen boar (omnivore), lantern eel | Reeds, withies, eels, fowl, peat, fenbloom; the ague |
| **River and meadow** | 45–55 | Grass, sedge, alder | Cattle, sheep, geese, voles, trout | Fox, stoat, kite | Hay, milk, wool, fish |
| **Farmland** | 40–50 | Barley, oats, beans, flax, orchard fruit | Rats, sparrows, deer at the margins | Cats, owls, foxes | Grain, flax, fruit |
| **The Hangerwood** (old oak) | 55–65 | Blackmast oak, hazel, holly, fungi | Deer, wood pig, squirrel, dormouse, woodpecker | Wolf (few), lynx, goshawk, hob-badger | Timber, charcoal, mast for pigs, game, fungi |
| **Upland heath** (toward the Fells) | 35–45 | Heather, bilberry, rough grass | Sheep, hare, grouse | Eagle, wolf, hill fox | Wool, peat, honey |

**Food chain example (Greyfen).** Sun and peat feed reed and weed; midges and snails feed frogs and carp; eels eat both; herons, pike and otters eat eels; people take eels and fowl; boar root everything. If eels are over-fished: otters decline within two years, midges rise, the ague rises in Withy End, eel prices rise in Hollin. Each of those is a number the regional update moves.

## 4. Species entry format

```
id, name, kin (what real animal it resembles), biome, size (kg), diet,
active (day/night/dusk), temperament (flees / wary / defends / hunts-when),
senses, movement, body (zones, hide, natural weapons with damage type),
yields (butchery and gathering products), population per region (start),
breeding (per year), mana (ordinary | Quickened: principle, effect), notes
```

## 5. Bestiary of the Sallow Vale

Twenty-four entries. Temperament codes: **F** flees, **W** wary (flees unless cornered), **D** defends young, den or territory, **H** hunts people only in the stated condition.

### 5.1 Ordinary animals

| Name | Kin | Biome | kg | Diet | Temper | Natural weapons | Yields | Notes |
|---|---|---|---|---|---|---|---|---|
| **Fen eel** | Eel | Fen, river | 1–3 | Small fish, carrion | F | — | Meat (rich), skin (waterproof cord) | Runs to the sea in Windfall and Mast; the Vale's cash catch |
| **Marsh carp** | Carp | Fen | 2–8 | Weed, snails | F | — | Meat | Poor eating; famine food |
| **Greyfen pike** | Pike | Fen, river | 5–15 | Fish, ducklings | W | Bite (pierce, light) | Meat; teeth | Takes fingers from careless eel-men |
| **Grey heron** | Heron | Fen | 2 | Fish, frogs | F | Beak (pierce, light) | Feathers (fletching) | Its presence marks good fishing water |
| **Mallard, teal, grey goose** | Waterfowl | Fen, meadow | 0.5–4 | Weed, grain | F | — | Meat, down, quills | Geese are kept; they are also the best watch-animals in the Vale |
| **Marsh hare** | Hare | Fen edge | 3 | Grass, bark | F | — | Meat, fur | Swims |
| **Otter** | Otter | River, fen | 9 | Fish, eels | W | Bite (pierce, light) | Fur (valuable) | Competes with eel-fishers; killing them is argued at every moot |
| **Fen boar** | Wild boar | Fen, wood edge | 80–150 | Roots, eels, carrion, crops | **D** | Tusks (pierce/cut, heavy), charge (crush) | Meat, hide (tough leather), tusks, bristle | The most dangerous ordinary animal in the Vale. Sows with young attack on sight within 6 tiles |
| **Red deer** | Deer | Wood, margin | 90–180 | Browse, crops | F; stags **D** in Windfall | Antlers (pierce) | Meat, hide, antler, sinew | Taking them is the Weir's right, licensed |
| **Wood pig** | Feral pig | Hangerwood | 50 | Mast | W | Tusks (light) | Meat, hide | Pannage rights are property |
| **Grey wolf** | Wolf | Wood, heath | 40 | Deer, sheep | W; **H** in hard winters, in packs of 4+, against lone travellers | Bite (pierce/cut, medium) | Pelt | About thirty in the whole middle vale. A bounty exists; so does the argument that deer strip the woods without them |
| **Lynx** | Lynx | Hangerwood | 20 | Hare, roe | F | Claws (cut), bite | Pelt (valuable) | Almost never seen |
| **Fox, stoat, polecat** | Small predators | All | 0.3–7 | Rodents, poultry | F | — | Fur | Henhouse raiders |
| **Kite, harrier, goshawk, eagle** | Raptors | Various | 1–5 | Small animals, carrion | F | Talons (light) | Feathers | Goshawks are trained by Tirrik falconers |
| **Adder** | Viper | Heath, fen edge | 0.1 | Rodents | W | Bite (venom: pain, swelling, 2–5 days; rarely fatal to the healthy) | Venom (preparations) | The usual cause of "a bad foot" in summer |
| **Midge and marsh fly** | Biting insects | Fen | — | Blood | — | — | — | Carry **the ague** (marsh fever) from Fenbloom to Windfall. Smoke, oil of bog-myrtle and wind reduce exposure. A hazard, not a creature to fight |
| **Honey bee** | Bee | Farm, heath | — | Nectar | D (hive) | Sting | Honey, wax | Skeps are moved to the heather in Haying |

Livestock (cattle, sheep, goats, pigs, geese, hens, horses, the heavy **dray ox**, and the Kheld's **long-wool steppe sheep** traded in at the fairs) follow the same format with the addition of fodder need, yield per season and price.

### 5.2 Quickened lineages (rich ground only)

| Name | Kin | Where | Principle and effect | Temper | Yields | Notes |
|---|---|---|---|---|---|---|
| **Lantern eel** | Eel, to 2 m | Deep Greyfen pools (mana 75+) | **Light:** glows at will; the "lights over the fen" | W | Skin that stores light for a night (lamps); slime (Light reagent) | Since the fen began rising in 806 there are more. Harmless unless handled. Fishing them out lowers the pool's mana |
| **Frost heron** | Heron | Fen Thresholds | **Heat (chill):** freezes a hand-width of water around its legs to trap fish | F | Feathers stay cold for weeks (food keeping; fever compresses) | Ice rings in summer water mean a Threshold is near |
| **Hob-badger** | Badger, 25 kg | Hangerwood, old setts | **Cohesion:** hardens the earth of its sett like fired clay | **D** (sett) | Claws (Cohesion reagent); the sett's walls | Farmers build on abandoned setts. Digging one out is a week's work and a real fight |
| **Storm-crow** | Crow | Carn Top, uplands | **Charge:** gathers on high ground before lightning and is not harmed by it | F | Feathers (Charge reagent, lightning rods) | Weather sign trusted by every drover. GT: they feed on the mana spike of a strike |
| **Mire-mother** | Fen boar sow, to 300 kg | Deep fen, one or two alive at a time | **Life:** wounds close in minutes on rich ground | **D**, over a wide range | Heart-blood (Life reagent, potent and short-lived); hide | Not a monster: a very old sow on very rich ground. On ordinary ground she heals like any boar. Killing her is possible, costly, and changes the fen's boar numbers for a decade |
| **Withy-wight** | *Plant:* sallow willow | Fen Thresholds | **Motion:** branches move slowly toward warmth and hold what they touch | — | Wight-withy (cord that tightens itself) | A hazard to sleepers and tethered animals. Cut back each spring by Withy End, by custom |
| **Fenbloom** | *Plant:* marsh flower | Greyfen, in Fenbloom month | **Mind (faint):** scent eases grief and dulls caution | — | Dried bloom (calming preparation; in excess, a habit) | The 779 failure of the bloom is still a date people use |

### 5.3 The not-quite-living

These follow `life-and-death.md` and `metaphysics.md` exactly. None is a species; none breeds.

| Name | What it is (GT) | Where | Behaviour | How it ends |
|---|---|---|---|---|
| **The Set dead** | A body whose Thread has Set but which a working, a binding or very rich ground keeps moving. It cannot learn, heal or change. It repeats one purpose from its last day | Battlefields on rich ground; places of failed resurrections | Carries out its purpose; ignores what is unrelated; does not tire | Destroying the body; ending the binding; carrying it onto thin ground, where it stops |
| **Fen-walker** | The Greyfen's local Set dead: drowned bodies preserved by peat on rich ground, moving since the fen began to rise | Deep fen, near the Sunk Hall | Walks its last errand. GT: several are Thessane's pumpmen, still walking to pumps that are not there | As above. Following one is a route to the Sunk Hall |
| **Echo** | A strong Trace on rich ground, replaying. Not a mind | Sites of violent death, for days; at Thresholds, for years | Repeats; cannot be spoken with; can be *read* (`knowledge-and-discovery.md`) | Fades as the Trace does; faster in running water or sunlight |
| **The Unbegun** | A being that never had a life: a stable knot of possibility at a Threshold. Party to exchanges. Indifferent, exact, bound by its own terms | Thresholds. In the Vale: the Leaning Stone (small), Ansel's Weir (small), something larger under the Greyfen (sealed with the Hall) | Offers and keeps contracts. Cannot leave its Threshold. Does not lie, and does not volunteer | Starves if the Threshold's mana is drained (the Quenchers' method, which ruins the land); its contracts end with it |
| **Thinling** | An animal born on dead or thin ground, with too little possibility in it: listless, sterile, sometimes dangerous from hunger without fear | The Quenched Hundred; toward the Pale | Does not flee; does not learn; eats until it dies | Short-lived. A sign on the map that ground is failing |

### 5.4 Plants and fungi worth knowing (P1 gathering list)

Reed (thatch, tinder when dry), sallow withy (baskets, hurdles), peat (fuel), bog-myrtle (midge oil, brewing), fenbloom (above), marsh-mallow root (soothing), willow bark (pain and fever), feverwort (the ague), comfrey (knitbone), woundwort, blackmast acorns (pig feed; flour in famine), hazel (nuts, rods), bilberry, heather (honey, bedding), penny-bun and chanterelle (food), death cap (poison; mistaken for food at Foraging below 25), ergot on rye (poison; visions).

## 6. Encounters

- An encounter is **two simulations meeting**: an animal is where its biome, time of day, season and population put it; the player is where they walked. No encounter is rolled from a table without a population behind it.
- Detection uses Awareness and the animal's senses (wind direction matters for scent). Most meetings end with the animal leaving before the player sees it; tracks and signs are the usual evidence.
- Fights with animals use `combat-and-interaction.md`. Animals have morale: most break off when hurt. Predators weigh risk.
- **Warning signs come first** (DEC-0019): boar rootings and wallows, wolf tracks near a fold, ice rings in summer water, storm-crows gathering.

## 7. Targets for the regional simulation

| Measure | Target over 100 simulated years with no player |
|---|---|
| No species in §5.1 goes extinct in the Vale | In at least 95% of seeds |
| Deer, wolf and woodland cover oscillate without runaway | Amplitude under 50% of mean |
| Eel catch, otter and ague rates stay within a band | Unless a declared shock occurs |
| Ambient mana of each biome stays within ±10 of its start | Except where people over-draw or abandon land |

## Interactions

- **Physical laws:** creatures obey the same heat, wet, fire and material rules as everything else; fur insulates, wet fur chills.
- **Combat:** bodies are zones with hide values; natural weapons have damage types.
- **Items:** every yield is a material with properties.
- **Economy:** populations set supply of game, fur, fish and reagents.
- **Knowledge:** identifying species, signs and uses is knowledge with stages; misidentification has consequences.
- **Magic:** Quickened effects are workings under the same cost rules.

## Open questions

- How many Quickened lineages the Vale should hold before it stops feeling like a real valley (current answer: seven, all rare).
- Disease model depth for the ague in P1 (proposal: exposure counter, one fever course, lasting immunity for a year).
- Sprites: which twenty species need art first.
