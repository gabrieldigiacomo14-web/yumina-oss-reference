---
id: FND-PHYS
title: Physical laws
status: decision (rule set v1; numbers are tunable placeholders)
version: 1.0
authority: delegated (DEC-0013)
depends_on: [FND-SIM]
affects: [SYS-MAGIC, SYS-COMBAT, SYS-ITEMS, WLD-ECO]
---

# Physical laws (rule set v1)

The concrete rules written in the grammar of `simulation-grammar.md`. The world is Earth-like in gravity, air, water and seasons, so that players' intuitions work. Where the world differs, the difference is mana.

## 1. Quantities per map cell

| Quantity | Range | Notes |
|---|---|---|
| Temperature | −60 to 1500 °C | Drifts toward the area's ambient temperature |
| Moisture | 0–100 | Surface wetness |
| Fuel | 0–100 | From the cell's ground and objects (dry grass 30, timber floor 70, stone 0) |
| Vapour | 0–100 | Steam, fog or smoke; reduces sight |
| Light | 0–100 | From sky, fire, lamps and magic |
| Mana | 0–100 | Ambient mana |

Things (items, creatures, structures) carry temperature, moisture and integrity, and take their tags from their material.

## 2. Core rules

| ID | When | Then |
|---|---|---|
| `heat.transfer` | Neighbouring cells differ in temperature | Each step, a share of the difference flows from hot to cold; conductive materials pass more |
| `heat.ambient` | A cell differs from ambient | It drifts toward ambient |
| `fire.ignite` | Temperature ≥ ignition point of the fuel present, fuel > 0, moisture below the fuel's damp limit | State *burning* starts; event `ignited` |
| `fire.burn` | Burning | Fuel falls; emits *heat* to itself and neighbours, *light*, smoke (vapour) |
| `fire.out` | Fuel reaches 0, or moisture rises above the quench limit, or no air | *Burning* ends; event `extinguished`; ash |
| `water.wet` | Verb *wet* (rain, a bucket, a spell) | Moisture rises |
| `water.dry` | Temperature above 30 °C, or wind | Moisture falls, faster when hotter |
| `water.boil` | Moisture > 0 and temperature ≥ 100 °C | Moisture becomes vapour (steam); the cell is cooled by the change |
| `water.freeze` | Moisture > 0 and temperature ≤ 0 °C | State *frozen* (slippery ground; ice bridges still water) |
| `water.thaw` | Frozen and temperature > 0 °C | *Frozen* ends; the cell is wet |
| `vapour.drift` | Vapour > 0 | It thins each step and moves with the wind |
| `vapour.sight` | Vapour ≥ 40 in a cell | Blocks line of sight through it |
| `light.cast` | A light source | Light falls off with distance; walls block it |
| `sound.noise` | An action with a noise value | Heard within a radius, reduced by walls; listeners may react |
| `charge.conduct` | Verb *charge* on a conductive or wet target | Passes to touching conductive or wet things, weakening each step |
| `force.cut / crush / pierce` | Verb strength against a material's hardness and toughness | Integrity falls; at 0 the thing is *broken* |
| `cold.brittle` | A brittle-when-cold material below its limit | Crush damage is multiplied |
| `weight.carry` | Load against carrying capacity | Movement and action durations lengthen |

## 3. Materials (examples; the full catalog is data)

| Material | Tags | Ignition (°C) | Hardness | Conductive | Notes |
|---|---|---|---|---|---|
| Dry grass | flammable | 220 | 1 | no | Burns out quickly |
| Oak | flammable | 300 | 4 | no | |
| Wool | flammable (poorly) | 570 | 1 | no | Warm even when wet |
| Linen | flammable | 250 | 1 | no | |
| Leather | flammable (poorly) | 400 | 2 | no | Stiffens after drying |
| Iron | conductive | — | 7 | yes | Rusts when kept wet |
| Bronze | conductive | — | 6 | yes | |
| Granite | — | — | 8 | no | Cracks under sudden cooling when very hot |
| Glass | brittle | — | 6 | no | |
| Water | liquid | — | 0 | yes | |

## 4. Worked interactions (each uses only the rules above)

- **Steam screen.** A heat source on a wet floor: `water.boil` makes steam; `vapour.sight` hides whoever stands in it; wind (`vapour.drift`) clears it.
- **Fire break.** Soaking a strip of grass raises moisture above the damp limit; `fire.ignite` fails there and the fire stops.
- **Ice crossing.** Chilling still water to 0 °C freezes it; it can be walked on, and is slippery. A fire nearby thaws it.
- **Cracked gate.** Heating a stone lintel, then dousing it: sudden cooling of very hot granite cracks it. A known siege trick becomes available to anyone who learns it, with or without magic.
- **Wet armour and lightning.** *Charge* on a soaked, iron-clad fighter spreads to those touching the same water.

## 5. Biology in the grammar

Living bodies are things with extra quantities (blood, warmth, hunger, fatigue) and the same verbs act on them: *heat* burns, *chill* slows and frostbites, *cut* opens wounds. Detailed health rules live in `04-systems/combat-and-interaction.md` and `04-systems/character-progression.md`.

## Interactions

- **Magic** supplies verbs at a chosen place and strength; mana pays (`04-systems/magic.md`).
- **Weather** sets ambient temperature, wind and rain for a map.

## Open questions

- Tuning of every number through the testkit and playtests.
