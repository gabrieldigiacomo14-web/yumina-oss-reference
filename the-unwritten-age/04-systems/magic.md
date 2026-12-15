---
id: SYS-MAGIC
title: Magic system
status: decision (structure); specified for P1 scope; numbers tunable
version: 1.0
authority: delegated (DEC-0014, DEC-0022)
depends_on: [FND-META, FND-SIM, FND-PHYS]
affects: [SYS-COMBAT, SYS-ITEMS, SYS-PROG, SYS-KNOW, SYS-EXCHANGE]
---

# Magic system

Magic is choosing an outcome and paying for its unlikelihood (`02-foundations/metaphysics.md`). In play, a working **emits verbs into the world** through the simulation grammar. There is no separate "spell effect" system: a flame working heats a cell, and whatever heat does there, happens.

## 1. A working has five parts

| Part | Question | Options (v1) |
|---|---|---|
| **Source** | Where does the mana come from? | Own reserve · the place (ambient) · a store (a charged crystal or vessel) · an exchange |
| **Principle** | Which law of nature is steered? | Heat · Motion · Cohesion · Light · Flow · Charge · Life · Mind · Binding |
| **Control** | How is the outcome specified? | Gesture · Voice · Focus object · Drawn figure · Bare will |
| **Form** | Where and how does it appear? | Touch · Bolt · Field · Ward · Infusion (into an object or body) |
| **Modifiers** | How far, how long, how strong, how exact? | Range · Duration · Intensity · Precision · Delay |

A **technique** is a named, practised combination with fixed parts ("Ember Hand": own reserve, Heat, gesture, touch). Techniques are learned from teachers, texts and experiment, and can be taught onwards. A character who knows the principles can also **compose** a working part by part, at higher cost and risk, and can refine a composition into a new technique through research. Original techniques are data like any other and can spread through the world.

## 2. The principles

| Principle | Steers | Typical verbs emitted | Everyday uses |
|---|---|---|---|
| Heat | Warmth and cold | heat, chill | Cooking, forging, preserving food, surviving winter |
| Motion | Movement and force | push, lift, still | Hauling, building, shielding from arrows |
| Cohesion | How matter holds together | bind, loosen, harden | Mending, quarrying, sealing, shaping |
| Light | Light and sight | light, dim | Lamps, signals, concealment |
| Flow | Liquids and air | wet, dry, gust | Irrigation, sailing, clearing smoke |
| Charge | Lightning and attraction | charge | Rare, dangerous, prized |
| Life | Growth and healing | mend, quicken, wither | Medicine, crops, husbandry |
| Mind | Attention and feeling | calm, alarm, press | Teaching, persuasion; contested by the target's will |
| Binding | Terms and promises | bind-terms | The principle behind exchanges; advanced and restricted |

Each principle is a body of **knowledge** (understood in stages) and a **skill** (practised). Knowing a principle well lowers cost (the Law of Tendency: you choose the likelier path). Time has no principle: see `02-foundations/time-and-causality.md`.

## 3. Cost

```
cost = base(verb, intensity) × reach(form, range) × hold(duration) × exactness(precision)
       × unlikelihood(target conditions) ÷ understanding(principle knowledge)
```

- **Unlikelihood** comes from the grammar: heating dry tinder is ×1; heating soaked wood is ×4; freezing a lake in summer is far more. The interface shows the multiplier and its reason once the character understands the principle.
- **Control** decides waste and safety. Each control method has a speed, a precision limit and a tell (voice is fast and loud; a drawn figure is slow, exact and stable; bare will is instant and wasteful).
- A working takes **time to perform** (DEC-0007) and can be interrupted.

## 4. Sources and their prices

| Source | Advantage | Price |
|---|---|---|
| Own reserve | Always with you | Limited by capacity; recovery depends on rest and on the place |
| The place | Large workings | Drains ambient mana locally; it recovers over days to years. Over-drawn land sickens, and neighbours notice |
| A store | Prepared power | Stores are made, bought and guarded; they leak |
| An exchange | Beyond your means | The Law of Exchange |

**Overdraw.** Spending past an empty reserve spends your own future: *strain* (a condition), then lasting harm, and at the extreme the closing of future selves. It is never forbidden and always disclosed.

## 5. Mishaps

A working is resolved on the five-band scale (DEC-0010) using the principle's skill against the working's difficulty. Partial success wastes mana or weakens the effect. Failure loses the mana. Critical failure emits the verb somewhere unintended, at reduced strength. Mishaps are physics, not a random-effects table.

## 6. Enchantment, ritual, artifacts

- **Enchantment** is a working held in an object by Infusion and fed from a store or the surroundings. It runs down.
- **Ritual** is a working performed slowly by one or many, trading time and participants for power and exactness.
- **Inscription** (fixing an outcome permanently) is lost, feared and forbidden in most lands. Rediscovering any part of it is end-game material with world-scale consequences. **Artifacts** are Inscribed objects (`02-foundations/metaphysics.md`, section 8).

## 7. Society

Because place-drawn magic depletes land, magic is a **commons problem**: guilds license it, farmers resent it, states tax it, and an academy that over-draws its valley makes enemies. This ties magic to law, economy and institutions without any special rule.

## 8. Scope

- **P0:** Heat only, two techniques (Ember Hand, Chill Touch), own reserve, cost and unlikelihood shown.
- **Built so far in P1 (2026-12-15, `game/src/magic.ts`):** two principles (Heat, Flow), four verbs, three forms, three intensities, composition and refinement, mishaps, overdraw. See DEC-0035. Then Light (light, dim) with darkness as a property of places, learned from the fen lights, and the store (a glass phial) with leakage, drawing at a Threshold and thin ground (DEC-0044).
- **P1:** four principles (Heat, Motion, Flow, Light), composition, mishaps, one store type.
- **Later:** research into new techniques, teaching, ritual, enchantment, place-drawing politics, Life and Mind.

## Interactions

Combat (workings are timed actions), items (focus objects, stores), knowledge (principles as disciplines), economy and law (licensing, depletion), exchange (source of last resort).

## Open questions

- Affinities between individuals and principles (talent): specified with progression.

## Motion in P1 (DEC-0048)

Motion's one P1 verb is *Shove*: it pushes what stands in the target tile away from the caster, by an amount of effective weight per intensity step, against the thing's drag (its mass, its wheels, the ground, and whether water bears it). Its Tendency follows the rule that a thing at rest stays at rest unless the place makes it apt to slide: cheap on ice or by water, double elsewhere. The principle is learned untaught by straining, on three days, against a weight too great to move, by someone who already steers another principle.
