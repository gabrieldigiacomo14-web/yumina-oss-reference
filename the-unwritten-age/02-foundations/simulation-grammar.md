---
id: FND-SIM
title: The simulation grammar
status: decision
version: 1.0
authority: delegated (DEC-0013)
depends_on: []
affects: [FND-PHYS, SYS-MAGIC, SYS-COMBAT, SYS-ITEMS, SYS-WORLDSIM, TEC-ARCH]
---

# The simulation grammar

One shared form for every rule of the world, so that physics, magic, crafting, weather and biology meet through the same parts instead of through hand-written special cases.

## 1. The parts

| Part | What it is | Examples |
|---|---|---|
| **Quantity** | A measured whole number on a thing or a map cell | temperature (°C), moisture (0–100), fuel (0–100), light (0–100), integrity (0–100), ambient mana (0–100) |
| **Material** | A catalog entry giving a thing its physical nature | oak, iron, wool, water, granite |
| **Tag** | What a thing is, derived from its material and form | flammable, conductive, liquid, living, brittle |
| **State** | A condition with a clear start and end | burning, wet, frozen, lit, broken |
| **Verb** | A push applied to a target, with a strength | heat, chill, wet, dry, push, cut, crush, light, charge |
| **Rule** | *When* a verb or a threshold meets given tags, states and quantities, *then* change quantities, set or clear states, emit verbs or events | "temperature ≥ ignition point and fuel > 0 and not wet → burning" |
| **Spread rule** | How a state or quantity moves to neighbouring cells over time | fire to neighbouring fuel; heat evening out; steam drifting with wind |
| **Event** | A named fact other systems react to | `ignited`, `extinguished`, `froze`, `shattered` |

Everything that acts on the world does so by **emitting verbs**. A torch emits *heat* and *light*. Rain emits *wet*. A fire spell emits *heat* at a chosen place and strength. A sword emits *cut*. Nothing writes "this is now burning" directly. That is why a fire spell, a dropped lantern and a lightning strike all light dry grass by the same rule, and why none of them lights it in the rain.

## 2. Precision

**Numbers inside, words outside.** The engine keeps whole numbers. The interface shows levels (freezing, cold, mild, warm, hot, searing) and shows the number when the character has the knowledge or tools to measure it.

## 3. Rules as data, algorithms where needed

- Rules are data tables that designers can edit and tests can enumerate.
- Three things are specialised algorithms because tables do them badly: **spreading on the grid** (fire, heat, gas), **line of sight and light**, and **pathfinding**. They read the same quantities and tags.
- Every rule has an ID and a version, so old saves and replays stay valid.

## 4. Where it runs

- Rules run on **local maps**, on the cells that are active (something there is hot, burning, wet and drying, or moving). A quiet map costs nothing.
- Each active map schedules an environment event every **5 game seconds** (placeholder) on the common clock (DEC-0005).
- Regional and global tiers do not simulate cells. They use aggregate rules built from the same vocabulary (a dry season raises fire risk for the region's forests).

## 5. What is simulated and what is abstracted

| Simulated on local maps from the first prototypes | Abstracted (a simple rule now, more later if play needs it) | Out of scope |
|---|---|---|
| Heat and cold; ignition, burning, burning out | Momentum and collisions (push distances) | Continuous rigid-body physics |
| Water: wet, drying, freezing, boiling to steam | Fluid flow (water levels per cell, no currents yet) | True fluid dynamics |
| Steam and smoke as visibility loss; wind moving them | Electricity (conductive tag, chains through wet and metal) | Circuit simulation |
| Light and darkness; sound as noise radius | Pressure | Ballistic trajectories |
| Material hardness against cutting, crushing; integrity | Weather fronts (regional values feed local cells) | |
| Weight and carrying | | |

## 6. Framework and game split

The rule engine, the generic quantities and the everyday physical rules belong to the reusable framework. Mana, magical verbs (for example *still*, the deadening of the Written Lands) and fiction-specific materials belong to the game and plug in as extra quantities, verbs and rules.

## Interactions

- **Physical laws** lists the concrete rules (`physical-laws.md`).
- **Magic** emits verbs (`04-systems/magic.md`).
- **Combat** uses *cut*, *crush*, *pierce* against materials and bodies.
- **Crafting** uses the same material properties.

## Open questions

- Regional aggregate rules: specified with the world simulation.
