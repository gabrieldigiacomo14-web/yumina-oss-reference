---
id: GOV-DECISIONS
title: Decision log
status: decision
version: 0.1
---

# Decision log

Entries are never deleted. A changed decision is marked `superseded` and links to its replacement.

Format:

```
## DEC-0000 — Title
- Status: decision | superseded by DEC-xxxx
- Date: YYYY-MM-DD
- Decided by: director
- Decision:
- Alternatives considered:
- Reason:
- Affects: [document IDs]
```

## Established directions from Master Directive v0.1 (2026-12-15)

These are the director's stated directions. They are recorded as `direction`, not as specified decisions.

| ID | Direction |
|---|---|
| DIR-01 | Original open-world fantasy sandbox RPG; Yumina first, standalone possible later |
| DIR-02 | Five pillars: The Unwritten Path, The Laws of Creation, The Price of Ascension, The Age of Founders, The World Beneath |
| DIR-03 | Law of Exchange with Temporal Borrowing, Trials of Ascension and Binding Bargains; combined exchanges allowed |
| DIR-04 | Exchange terms are disclosed before acceptance; exchanges are optional; traditional progression stays viable; consequences persist |
| DIR-05 | No mandatory class; classes describe what a character has become |
| DIR-06 | The engine owns all mechanical state; the AI narrates and never changes it through narration |
| DIR-07 | The world exists before the player and develops on its own; the player is not a chosen one |
| DIR-08 | Mobile-first, with visual interfaces beyond a chat window |
| DIR-09 | Inspirations are mechanical references only; all fictional expression is original |
| DIR-10 | No coding until the design foundation is approved |

## Directions approved in the Continuation Directive (2026-12-15)

Approved in general by the director. Individual recommendations, numbers and metaphysical explanations inside them are **not** finalized by this approval.

| ID | Direction |
|---|---|
| DIR-11 | Seven-volume documentation structure and governance system |
| DIR-12 | Mechanical rules separated from content catalogs |
| DIR-13 | A simulation grammar will be established |
| DIR-14 | Explicit resolution and time models will be developed |
| DIR-15 | AI narration separated from mechanical authority; Act → Resolve → Commit → Narrate; outcomes stay valid if AI fails, is regenerated or interrupted |
| DIR-16 | Platform-independent TypeScript simulation core, with a platform adapter for Yumina |
| DIR-17 | Local, regional and global simulation layers |
| DIR-18 | Decision logs, source references and unresolved-question registers are maintained |
| DIR-19 | Important mechanics are tested before full-scale implementation |
| DIR-20 | A reusable RPG simulation framework is a long-term objective; The Unwritten Age is its flagship; it is built incrementally with the game, not in advance |
| DIR-21 | Routine movement, inventory, training, crafting and combat must not require paid AI calls |
| DIR-22 | All three exchanges remain optional; full progression without supernatural exchanges stays possible |
| DIR-23 | Prototype ladder proposed: P0 Technical Sandbox → P1 The First Week → P2 The First Year (names and scopes still proposals) |
| DIR-24 | Yumina's upstream files are never modified; the four related repositories are not changed without approval |

## Architectural directions approved in the Architecture Review (2026-12-15)

Working direction, subject to validation. Implementation details, numbers, individual ADRs and world laws are **not** finalized by this approval.

| ID | Direction |
|---|---|
| DIR-25 | Portable, platform-independent TypeScript simulation core; dedicated Yumina adapter; six-layer model |
| DIR-26 | Separation of simulation, presentation, narrative, game-specific rules and world content |
| DIR-27 | Reuse Yumina's infrastructure where appropriate; build specialized simulation where it is insufficient |
| DIR-28 | Shared foundations: entities, effects, contracts, quantities, scheduling, events, validation, persistence |
| DIR-29 | Deterministic mechanical authority with controlled randomness; Act → Resolve → Commit → Narrate |
| DIR-30 | Data-driven content catalogs; versioned saves and migrations |
| DIR-31 | Hosted Yumina is the initial deployment target; the standalone path is preserved |
| DIR-32 | **UWE — Universal World Engine** is the provisional name of the reusable framework (moving it to its repository is not yet authorized) |
| DIR-33 | The simulation grammar is investigated; it supports declarative rules and specialized algorithms where justified |
| DIR-34 | The canonical world size is not the save size; saves store stable IDs and meaningful changes; 1 MB is an initial engineering target only |
| DIR-35 | PixiJS is a leading rendering candidate; HD-2D, 2.5D and isometric 3D remain possible; rendering and art direction are not finalized |
| DIR-36 | Gameplay must be substantially interactive: exploration, combat, magic, experimentation, progression, discovery, ordinary life and institutions are all meaningful play; not a chatbot and not only management menus |
| DIR-37 | Consequences of exchanges are not assumed to be commitments or promises |
| DIR-38 | Progressive research: reference repositories are investigated when their systems are designed |

## Decisions

Each entry is approved by the director. "Notes" record limits on what was approved; proposed amendments stay in the open-questions register until approved.

### DEC-0001 — World authorship: four layers (Session 1, A1, 2026-12-15)
- **Decision:** Layered canon with designated variation, organized in four layers:
  1. **Fundamental canon:** laws of reality, metaphysics, magic, cosmology and other objective truths.
  2. **Established world:** continents, major civilizations, races, historical events, foundational lore.
  3. **Variable world content:** selected minor NPCs, resource distributions, creature populations, dungeon interiors and local circumstances, generated within established rules.
  4. **Emergent history:** political, economic, ecological, institutional and personal developments that arise during each playthrough through interacting simulation systems.
- **Principle:** "The world's past is established. Its future remains unwritten." Different players may experience different wars, discoveries, political developments, institutional growth and historical events.
- **Notes:** the content of layers 1 and 2 (what mana is, what futures are, why the age is unwritten) is not decided. Proposed follow-ups Q-0033 to Q-0035 are not adopted. Review: `07-production/session-1/group-a-review.md`.
- **Supersedes:** Q-0001.

### DEC-0002 — Player interaction: mixed-control interactive RPG (Session 1, A2, 2026-12-15)
- **Decision (direction):** direct character control and visual exploration in local environments; regional and world-map travel; structured gameplay actions; optional free-text interaction; AI dialogue where appropriate; specialized interfaces for combat, magic, inventory, progression, research and institutional management. The game must feel like an interactive RPG, not a chatbot or a management interface.
- **Explicitly not decided:** step-by-step movement, turn-based combat, fixed time slots, and the movement and combat architecture. All systems use one common game clock; activities have durations; time slots may serve schedules. These are investigated in Group B.
- **Supersedes:** Q-0024 (direction); Q-0002 and Q-0003 remain open.

### DEC-0003 — Tone (Session 1, A3, 2026-12-15)
- **Decision:** serious, immersive, mature high fantasy, without requiring explicit sexual content or gratuitous violence. The world supports war, political intrigue, religion, philosophy, moral conflict, suffering, relationships, family life, friendship, exploration, celebration and peaceful accomplishment, with emotional and cultural variety rather than relentless darkness.
- **Notes:** platform content restrictions are verified separately (Q-0037).
- **Supersedes:** Q-0013.

### DEC-0004 — Saving and reloading (Session 1, A4, 2026-12-15)
- **Decision:** ordinary saving and reloading are allowed. Benefits and consequences are always restored together. Repeating an identical action from an identical game state should generally produce a reproducible outcome through controlled randomness; changing preparation, approach, equipment or other relevant circumstances may produce a different result. An optional honour or Ironman mode may be investigated later. No unnecessary restrictions on ordinary single-player saving.
- **Notes:** what counts as "identical", the waiting and irrelevant-change exploits, and AI-judged outcomes are treated in Group B (B5, B6). No anti-reload restriction is built.
- **Supersedes:** Q-0012.

### Not decided in Group A
- **A5, childhood:** open by the director's decision (Q-0005).


## Decisions under delegated authority (from 2026-12-15)

The director transferred creative and technical authority (`01-vision/autonomous-handoff-directive-2026-12-15.md`). Entries below are made by the studio (Claude) under that authority. **The director may overturn any of them**; an overturned entry is superseded, not deleted. Numbers in the referenced documents are tunable placeholders unless an entry says otherwise.

| ID | Decision | Where specified |
|---|---|---|
| DEC-0005 | Common clock: integer ticks of 0.1 game second; **event-scheduled**, not fixed-step; time slots are schedule labels only | `07-production/session-1/group-b-decisions.md` |
| DEC-0006 | Local movement: tile steps with durations, smooth on screen; live by default; automatic stop for decisions; step mode and danger assist as settings | same |
| DEC-0007 | Personal encounters: time-cost actions on the same map; mass battles aggregated | same |
| DEC-0008 | Activities: scheduled progress events with durations; interruptible; partial progress kept | same |
| DEC-0009 | Three simulation tiers in one event queue; order invariance required; no game time while closed | same |
| DEC-0010 | Resolution: certain / uncertain / opposed; five-band scale from a two-draw spread; skill scale 0–100 | same |
| DEC-0011 | Draws are keyed (seed, stream, actor, verb, target, attempt, time window); circumstances change odds not keys; AI never decides mechanics | same |
| DEC-0012 | Narration classes (always / summary / log only); fully playable with AI off | same |
| DEC-0013 | Simulation grammar: quantities, materials, tags, states, verbs, rules, spread rules, events; numbers inside and words outside; rules as data plus three specialised algorithms; rule set v1 | `02-foundations/simulation-grammar.md`, `physical-laws.md` |
| DEC-0014 | Mana is unspent possibility (the Unwritten present in a place or being); magic chooses an outcome and pays for its unlikelihood (Law of Tendency); five hard limits | `02-foundations/metaphysics.md` |
| DEC-0015 | The Law of Exchange is conservation of possibility; three forms as three ways of paying; four kinds of binding; the Unbegun | `02-foundations/metaphysics.md`, `04-systems/law-of-exchange.md` |
| DEC-0016 | Future selves are real as possibilities, not as other worlds; open or closed; borrowing priced by distance, depth, thinness and repetition; debts survive a closed future; no time travel; the future is readable only as odds | `02-foundations/metaphysics.md`, `time-and-causality.md` |
| DEC-0017 | Threads and Traces; the Setting (about a day) as the only window for revival; no resurrection after it; undead cannot change or exchange; Trace-reading | `02-foundations/life-and-death.md` |
| DEC-0018 | Why the age is Unwritten: Inscription, the Ivathi, the Closing, the Written Lands, the survivors' oath. Supersedes the open "fixed fate, then broken" candidate: fate was never universal | `02-foundations/metaphysics.md` §8–9 |
| DEC-0019 | Emergent-world rules (below) | this entry; `04-systems/world-simulation.md` |
| DEC-0020 | Magic structure: five-part working, nine principles, techniques and composition, sources and overdraw, mishaps as physics | `04-systems/magic.md` |
| DEC-0021 | Technology: the UWE core is plain TypeScript with **no runtime dependencies** (own small validators instead of Zod), integer arithmetic for everything authoritative, tests on Node's built-in runner. Supersedes the Zod choice in the architecture proposal | `06-technical/architecture.md`, `uwe/README.md` |
| DEC-0022 | Workspace: framework code in `the-unwritten-age/uwe/`, game code and data in `the-unwritten-age/game/`, both outside Yumina's workspace packages. Yumina's files stay untouched. Moving UWE to its own repository still needs the director | `07-production/repository-organization.md` |
| DEC-0023 | Childhood (closes Q-0005): eight accelerated chapters before the start date, one playable formative episode per chapter, optional two-minute quick start with the same budget; childhood lies in the established past, so the emergent simulation does not run during it | `04-systems/character-progression.md` §9 |
| DEC-0024 | Seven peoples (humans, Oshen, Sett, Tirrik, Ummet, Vorren, Vesh): life stages per people, baselines sum to zero, each defined by capabilities and needs; all mortal | `03-world/races.md` |
| DEC-0025 | Six civilizations of Sundrel with every position of power an office with a succession rule; each has listed ways to end and pressures that hold it. The Unfailing Crown protects a lineage's claim to one throne, never a person, and lapses if the line ends | `03-world/civilizations-and-cultures.md` |
| DEC-0026 | No gods in the metaphysics; every faith is partly right and partly wrong against ground truth; rites work only where they are bindings | `03-world/languages-and-religions.md` |
| DEC-0027 | Combat: no rounds, opposed five-band attacks, force by type through coverings to body zones, wounds as records, morale ends most fights, no level scaling | `04-systems/combat-and-interaction.md` |
| DEC-0028 | Items are form + materials + quality + condition + optional enchantment; properties derived; stores, enchanted items and Inscribed artifacts are three distinct things | `04-systems/items-materials-crafting.md` |
| DEC-0029 | World simulation: four levels of detail for people with deterministic expansion and stored deltas; one mortality function for named and unnamed people; event rules instead of scripts; stability as measured targets tested by headless 200-year runs; state budget about 1 MB in eight save domains | `04-systems/world-simulation.md` |
| DEC-0030 | Knowledge: laws can be unknown but never lost; history lives only in carriers and can be lost; essential capabilities always keep an experiment route; major items start with three routes of different kinds, checked by an automated test | `04-systems/knowledge-and-discovery.md` |
| DEC-0031 | Social, economy, institutions and law adopted as written: directed multi-dimensional relationships and remembered deeds; stock-based regional prices; institutions as mortal entities with offices, factions and a life cycle; law as per-civilization data enforced only through witnesses and evidence | the four documents in `04-systems/` |
| DEC-0032 | Item numbers are derived, not listed: weapon force = form force × (65 + edge)% for edges or (70 + 0.4 × density)% for blunt blows × quality factor × condition factor; protection = form coverage × (hardness + toughness)/2 × quality × condition, zone by zone, layers adding; warmth = material warmth × form factor, less what the material loses wet. The calibrated combat values (sword 13, jack 5/3/5, mail 16/11/8) come out of these rules. Labour times follow the valley's price list (corrected in the consistency pass): a knife is six hours' work, a spear fourteen, a short sword ninety; an item's value is its materials plus about a farthing per ten minutes of a master's shop time, which gives knife 10c, cloak 2s, spear 2s, sword 12s as in `economy-and-professions.md` §1. Use of a forge costs 2 farthings an hour plus metal by weight. Measured over 300 knives: a Novice clears under 1 farthing an hour (a shift at the bellows pays 2), an Apprentice 2, a Practitioner 2.5 (a journeyman's wage), an Expert 3: wages first, self-employment later. Long pieces are set aside at night or when the arms give out and taken up again; one half-made piece at a time. Cold: comfort at 18° felt; death after six hours at the worst of it, with three warnings before | `game/src/items.ts`, `game/src/character.ts`, `game/test/items.test.ts` |
| DEC-0033 | Household level in practice: a household stores each member's day of birth and a permanent serial, so identity is (household, serial) and age is derived, never stored; names and traits come from keyed draws on that identity. Health uses one rate table for households, the crowd and named people: per 100,000 person-days, falling sick 80 (×3 in the fen's fever season, ×2 unheated in frost, ×2 hungry), death from age or mishap 4 / 1 / 22 for child / adult / old, and for the sick 12% recover and 0.3–1.5% die each day depending on age, hunger and whether a healer lives near. Measured: 31 deaths per thousand a year. Weather is one keyed draw a day with a 50% chance of staying as it was; the daily event changes ground moisture directly rather than simulating rain cell by cell | `game/src/region.ts`, `game/test/region.test.ts` |
| DEC-0034 | Knowledge in practice: a fact is (stage 1–4, how learned, from whom, when, the distinct observations behind it). Evidence counts only when it is new: the same trial repeated proves nothing. DEC-0010's promise that odds are shown before committing is kept for the character's own work (crafting, workings), where they are exact; against an opponent the display follows what is known of it: words when unknown, to the nearest ten when familiar, exact when understood. Weather signs are always true in the world, but the screen gives their meaning only once the character has seen one come true twice or has been taught it | `game/src/knowledge.ts`, `game/test/knowledge.test.ts` |
| DEC-0035 | Magic numbers for P1: cost = base (2 mana for heat, chill, drying; 2.5 for drawing water) × intensity (1, 2, 4) × reach (touch 1; thrown 1 + 0.25 per tile, to five tiles; spread 3) × Tendency (1–6 by verb and ground) × 1.5 if untaught, less a tenth per twenty points of the principle to four tenths; difficulty 5 + 5 per intensity step + 10 for thrown or spread + 20 untaught + 5 per Tendency step. Three clean successes refine a composition into a technique. Overdraw: 3 strain per mana short; above 30 strain each further ten closes one point of capacity for good; at 100 the caster dies; no mana returns until strain has mended (1 per 20 minutes awake, 1 per 5 at rest). The Ember Hand and the Quenching Palm are the compositions heat/touch/strong and water/touch/strong at exactly their old prices | `game/src/magic.ts`, `game/test/magic.test.ts` |
| DEC-0036 | People on the map from households (promotion): a member is shown when six or older and given a home tile, a day by trade and age, and an id built from (household, serial); a dead member leaves the map at the next daily event. Repute is not a stored number: it is counted from the weighty memories (weight 5 or more) people hold, once two days old, and colours a stranger's trust and respect at first meeting. Movement: an occupied tile costs about four steps in route finding instead of being impassable; two people waiting on each other change places; after two failed tries a person stays put until the part of the day changes; people at their destination are not re-planned until then. Measured: sixty days with 25 people in 1.3 s, state 52 KB | `game/src/folk.ts`, `game/test/folk.test.ts`, `uwe/src/space.ts` |
| DEC-0037 | First offices: the smith of the east end and the wise-woman of Withy End. An office carries its perks (lending; healing and teaching) and passes at the holder's death, read from the world at that moment: by will to the player if the smith trusts (15+), respects (20+) and knows (30+) them and they have Smithing 25+; otherwise to the grown, healthy member of a fitting trade's household chosen by a keyed draw; otherwise it stands empty. A technique only the holder could show is lost with them, and the loss is chronicled; the world keeps other routes (composition, untaught). The player who inherits the forge pays no fee and can no longer work shifts there | `game/src/offices.ts`, `game/test/offices.test.ts` |
| DEC-0038 | The player is under the same daily health step as named people (one function, `personDay`): sickness by season, cold and hunger; recovery; death of sickness or by mischance. Measured: fed and warm, about one person in five takes the fen fever in a summer; an untended illness kills about one in twenty, a healer's daily care about one in fifty. A healer now tends sickness as well as wounds, once a day. Sickness costs 10 on checks, wears spirits and adds fatigue | `game/src/region.ts`, `game/src/rules.ts` |
| DEC-0039 | The first human opponent comes from the law, not a random thief. Wolves were planned but do not live in the habitats of this map (`ecology-and-bestiary.md`: wood and heath), so the second species waits for P2's wider map. Theft at the crossroads stall is a deed with witnesses: every person in range has a keyed chance to see it (85% within two tiles, 55% to six by day; at night 55% within two and nothing beyond; the keeper sees 10 points better), and the thief is not told who saw. A third office, the keeper of the stall, is held from the start by a grown member of a trading household (28 worlds in 30 have one). Seen, the keeper confronts at once; told, they find the thief within two hours, the next time they meet. The answer is the player's: pay (the good back and its price, or twice its price if it is gone), deny (told keepers doubt it four times in ten; otherwise the keeper stands and fights or names the thief to the whole lane, by courage), or fight. Being named costs every person's trust and ten days without the stall; beating the keeper costs a month and is remembered as weight 9; killing them is weight 10 to everyone who saw, removes them from their household and empties the office for succession. A fight with a person uses the same combat as the sow: people yield where beasts flee, and the player may yield too. Two combat rules were added because the first measurement showed a novice with a knife beat an armed keeper in 53 fights of 53 however long the beating went on: a crushing blow of severity 3 to the head is a shock test like a grave wound, and pain of 90 or more puts a fighter down. Measured after: 26 of 53 brawls end with the player down and 27 with the keeper yielding; none has yet ended in a death at these numbers, though it is possible | `game/src/theft.ts`, `game/src/combat.ts`, `game/test/theft.test.ts` |
| DEC-0040 | Sleep, not the calendar, ends the character's learning day (`character-progression.md` §5): the day's counters reset after four hours of sleep taken at least eight hours into the day, and never sooner than twelve hours after the last reset, so naps cannot be used to learn three days in one. A rested sleeper who is owed that sleep sleeps on until they have it. Being awake now tires: one point of fatigue every 33 minutes (the document's 0.3 a part), so a waking day of sixteen hours costs about 29. At 100 the character falls asleep where they stand, whatever the place. Fatigue stays a whole number from 0 to 100: the document's "stored in tenths" was weighed and not adopted, because activities come in parts of thirty minutes and every rate in the document (light 0.3, work 0.7, heavy 1.3, sleep −2.0 a ten-minute part) is met within rounding at that grain; tenths would change every save and every test for no difference a player could feel. The document's table is corrected to say so | `game/src/character.ts`, `game/test/sleep.test.ts` |
| DEC-0041 | Households earn and spend at the valley's prices. Each keeps savings in farthings (seeded from its starting band); a grown, healthy member earns their trade's day's pay (11 to 18 farthings, the game's own shift rate of 2 an hour over six or seven hours; elders half), scaled by the price of what the trade sells where it sells something (barley, bread, ale, eel, cheese, tinder); everyone eats bread at the day's price (a child one loaf, an adult two, an elder one); a thirtieth of savings is spent each day on everything else, so savings settle near thirty days' surplus; debt stops at 120 farthings. The wealth band is read from savings (60, 240, 960, 3840), and a household is hungry on a day it could not pay for its bread, which feeds the existing health rates (more sickness, fewer births). The 48 households do not move the valley's stocks, which stand for about 21,000 people: prices reach them, not the reverse. The harvest is the weather's: each harvest day's grain is 30% (storm) to 125% (clear) of the usual, about 102% over a summer; bakers make less bread when barley costs more than half again its base (down to 60%). Barley's price now answers scarcity by the square root, not linearly: the first measurement had barley swing fourfold within a year, bread follow it to six times its price, and a third of household-days hungry. Measured after, over ten years in four worlds: barley 14–34 farthings against a base of 20, bread at most 3, hungry household-days 1–15% a year, most households in the middle band and a few in want. The modelled households were already shrinking before this (183 to 176 people in ten years on world 1) because grown children never found households of their own; the books add about 3% to that. Household formation is the next balance item | `game/src/households.ts`, `game/src/market.ts`, `game/test/households.test.ts` |
| DEC-0042 | Households form and re-form. Each day a grown child (an adult who is not one of their household's two eldest adults, within fourteen years of coming of age, and well) has a 1-in-900 keyed chance to leave: they marry another such grown child of the same people from another household and found a household together, or marry someone widowed young (a lone adult head under 45) and go to live with them, or, now and then (15% of the remaining cases), set up house alone. They take a quarter of their old household's savings. Identity stays (household, serial) and a moved person's household records where they were born, so their given name never changes; a person shown on the map is pointed at their new household and keeps their place. The crowd goes hungry in the same share as the booked households did that day, and has fewer births when it does (the fidelity rule). The market now answers plenty as it answers want: a good with more than about 1.25 times its target cover is used a tenth faster, and at 1.7 times a quarter faster (fed to beasts, brewed, left to spoil), because without it barley piled up for fifty years and fell to its floor, which impoverished the farmers. First headless stability run, fifty years, three worlds: households hold 170 to 192 people from 177 to 188, hunger is 1–3% of household-days, barley stays at 15–28 farthings against a base of 20, and state stays near 13 KB. The rest of the town grows about 0.6% a year (1,410 to about 1,900–2,000), because the valley's consumption does not yet follow the town's numbers; that link belongs with P2's regions. The test holds these bounds | `game/src/households.ts`, `game/src/region.ts`, `game/src/market.ts`, `game/test/households.test.ts` |
| DEC-0043 | The first institution that decides: the Hollin moot, and the rising fen it must answer. The fen is simulated as a level: rain into the basin (a rain day 1 mm, a storm 3, snow half, a clear summer day takes 1 back) against what the Sevrin Drain carries off (broken, nothing; mended, half a millimetre a day). It starts at 600 mm above its level before the break (six years at a hand's breadth) and rises about 100 mm a year. At 900 mm Withy End's platforms are under and its households live in the damp (the same doubling of sickness as an unheated house in frost); at 1,200 mm the Standing Pool is drowned and no Oshen child is born at Withy End again (`races.md`: their nursery pool); at 1,500 mm the east-end fields flood. The reeve is a fourth office, held beside a trade and chosen by the trades' custom (27 worlds in 30 have one at the start), re-chosen when it falls empty. Once the water is past 500 mm, Mira (or, if she is gone, someone of Withy End once the platforms are under) asks the reeve to put the drain before the moot, which sits on the green at midday on market days. Each household leans by its stake (Withy End 3, more when flooded and for Oshen while the pool lives; the east end's land trades 1, everyone more as the water reaches them) against what a levy of 24 farthings costs it, with a small keyed difference of mind; voices are weighed by wealth band. A player on the green may speak for or against (Persuasion against 30); the speech sways only the undecided, and someone without a good name (repute under 10, which includes every newcomer) is heard by half. A refused matter can come back after sixty days; a levy voted is paid at once from every household's savings, and the drain is mended in ninety days. Measured over 40 worlds: at the start the moot never votes the levy unaided; a known speaker's good speech carries it in 23 to 37 worlds of 40 depending on the result, a newcomer's in 23 only with a great or good result; once Withy End is under, it passes unaided in 26 of 40; once the fields flood, in all. So the Standing Pool survives or drowns by the world's own causes, and the player can change which. Mira remembers who spoke for her | `game/src/moot.ts`, `game/test/moot.test.ts` |
| DEC-0044 | Light is the third principle in play, and the store the first source beyond the reserve. Light has two verbs: *hold a light* (base 1.5 mana) and *gather shadow* (2); a working leaves its place lit or dimmed for an hour per intensity step on a clean success. Its Tendency: light costs single where there is daylight to borrow and double in the dark; shadow costs single at night, double on a grey day, four times in full daylight. Darkness at a place is the night's, less what is lit, more what is dimmed, and it is what decides how far a thief is seen (DEC-0039), so a shadow is concealment and a light is exposure. The route to the principle that P1 has is experiment by observation: on two still nights at the fen's edge the lights over the Greyfen (canon: the Replayings, `geography.md`) are seen to be held light, and the character can begin it untaught; a teacher and a text are P2 routes, to be checked by the three-routes test then. A store is a sealed glass phial of 10 mana, bought full at the stall for about three shillings (the store trade comes upriver), spent before the reserve when the player chooses it, and leaking a point every hundred days (about 3% a month). It can be filled again only at a Threshold: drawing at the Leaning Stone takes an hour and the ground pays, at 80 when untouched, giving nothing below 30, coming back a point every three days; while it is under 50, every working within three tiles of the Stone costs twice as much (thin ground), and the chronicle notices the greyed grass. Filling needs some feeling for the ground (20 in any principle) | `game/src/light.ts`, `game/src/magic.ts`, `game/test/light.test.ts` |

### DEC-0019 — Emergent-world rules

1. **Everyone is mortal.** From the first moment of play, every authored person can die, fall, flee or change sides. There is no protected-character flag. (Answers Q-0033: rejected.)
2. **Stories attach to offices, institutions, places and situations, not to one person's survival.** Every role that matters (ruler, guild head, keeper of an archive, a teacher of a technique) is an *office* with succession rules. When the holder dies, the simulation fills the office, leaves it contested, or lets it lapse, and each case is playable.
3. **Laws of nature can always be rediscovered; history can truly be lost.** Any layer-1 truth is reachable by experiment, because it is how the world actually works. Layer-2 facts (who built the ruin) live in **carriers**: texts, living memory, sites, Traces. Carriers can be destroyed. Losing the last one loses the fact, and the chronicle records that something was lost.
4. **No progression gate depends on a single carrier.** Every capability the player can gain has at least three routes of different kinds (a text or teacher, a place or object, an experiment or a trial or an exchange). This is a content rule checked by an automated test, not a runtime rescue. (Answers Q-0034.)
5. **Lore is written from state.** The narrator's knowledge of anything in layers 3 and 4 is generated from the current world. Static lore covers only layers 1 and 2, and is phrased as of the start date. (Answers Q-0035.)
6. **Stability comes from the world's own causes.** Size brings cost (supply, corruption, distance), success breeds rivals (coalitions form against the strongest), legitimacy must be kept, populations depend on food. These pressures are tuned by long automated runs over many seeds, with measured targets (no single power above a set share for too long in most runs; no extinction of trade; prices bounded).
7. **The world is not hostile on purpose.** Nothing in the simulation targets the player. Large harms (war, famine, plague) have causes, build over time and **show signs first**: prices, rumours, troop movements, omens that divination can read. The player's home gets no immunity and no malice.
8. **The player's deeds enter history** by the same rules as anyone's, and appear in the chronicle.
9. **Institutions are entities** that can be founded, split, merged, captured, dissolved or forgotten, by the player or by anyone.
