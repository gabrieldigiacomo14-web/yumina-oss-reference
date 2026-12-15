---
id: SYS-SIM
title: World simulation and time
status: decision (delegated)
version: 1.0
depends_on: [FND-SIM, DEC-0005, DEC-0009, DEC-0019, SYS-INST, SYS-ECON, WLD-ECOLOGY, TEC-ARCH]
affects: [all systems]
---

# World simulation and time

**Scope:** how the world changes when the player is not looking: the three tiers of simulation, what each does and in what order, how people are represented at different levels of detail, how offices pass on, what keeps the world from collapsing or freezing, how the player is warned, and how the world remembers. This document turns the nine rules of DEC-0019 into mechanisms and measurable targets.

All numbers are placeholders. Sizes are budgeted against the 5 MiB limit on a state save request, with a working target of about 1 MB for the whole world.

## 1. Three tiers, one clock

All tiers are events in the single queue of the engine (DEC-0005, DEC-0009). Game time passes only while the game is open and unpaused, or in a leap the player asks for (sleep, travel, study, the Still).

| Tier | Covers | Unit | Runs | Cost target |
|---|---|---|---|---|
| **Local** | The map the player is on (about 50–100 people and animals) | Individuals with positions, needs and schedules | Continuously, event by event | < 2 ms per real second at ×12 on a phone |
| **Regional** | Each region (a district like the middle Sallow Vale): 30–60 in the first release | Settlements, households, populations, stocks, prices, offices, named people | **Daily event** at 03:00 | < 1 ms per region per day; a year for 60 regions in < 2 s |
| **Global** | Civilizations, climate, long routes, wars, faith, mana on the large scale | Aggregates | **Monthly event** on day 1 at 02:00; yearly on 1 Icebreak | < 5 ms per month |

**Order invariance** (tested in `uwe/test`): the result of a day must not depend on which regions were processed first or on how the day was split into leaps. Each region's update reads the *previous* day's values of its neighbours and writes its own; cross-region effects travel as dated messages (a caravan, news, an army) delivered by the queue.

## 2. The daily regional event

For each region, in this fixed order:

1. **Weather** from season, climate and a keyed draw; water levels; fire risk.
2. **Land and ecology:** crops by growth stage; pasture; species numbers (births, deaths, predation, hunting pressure); ambient mana drift (toward the biome value; down with drawing and routine; `ecology-and-bestiary.md` §2).
3. **Production:** each household or workshop converts inputs to outputs by its labour, tools and skill.
4. **Consumption and needs:** food, fuel, clothing; shortfall becomes hunger, cold, sickness.
5. **Markets:** supply and demand set prices; traders move goods along routes when the price gap exceeds cost and risk (`economy-and-professions.md`).
6. **Health:** disease exposure and course; births; deaths from age, sickness, want, accident, violence (rates from conditions; individuals chosen by keyed draws among those at risk).
7. **People:** named people advance goals and schedules at coarse grain; relationships drift; learning and aging accrue.
8. **Institutions:** income and spending; decisions due today; office terms; elections and successions (§4).
9. **Law and conflict:** crimes from want and opportunity; investigations; feuds; raids.
10. **News:** events worth telling are queued to travel to neighbours at the speed of real carriers (§8).
11. **Pressures and signs:** recompute stabilising and destabilising terms (§6) and schedule warning signs (§7).
12. **Chronicle:** append notable events (§9).

## 3. Levels of detail for people

A region may hold 20,000 people. They cannot all be individuals in a 1 MB state.

| Level | Who | Stored | Approx. size | Count (first release) |
|---|---|---|---|---|
| **L0 Present** | Everyone on the player's current map | Full: position, needs, schedule state, inventory, wounds, memories of the player | 600–1,500 B | 50–100 |
| **L1 Named** | People who matter: office holders, heads of notable households, the player's family, friends, enemies, teachers, debtors, anyone the player has spoken with more than in passing | Identity, people and culture, age, key attributes and top skills, traits, wealth, office, home, relationships (top 8), goals (1–3), health summary, a few memories | 250–400 B | 800–1,500 |
| **L2 Household** | Everyone else in visited or adjacent regions | Per household: place, people and culture, size, age bands, trade, wealth band, needs band, faith; no individuals | 40–60 B | 4,000–8,000 households |
| **L3 Population** | Everyone else in the world | Per settlement or region: counts by people, culture, age band, trade; rates | 100–300 B per settlement | The rest |

**Promotion and demotion.**

- **Promotion is deterministic.** When the player enters a map, its households are expanded into individuals by a keyed function of (seed, household id, member index, current age band). The same household always expands to the same people. Anything that has *happened* to a person (met the player, was wounded, took an office) is stored as a small **delta** against the generated baseline, so a baker met once is the same baker a year later, a year older.
- **Demotion** when the player leaves: individuals fold back into households; deltas are kept for L1 people and for anyone with a memory of the player; pure background people keep nothing.
- **L1 is a budget.** When full, the least relevant named person (no office, no tie to the player, not recently seen) is demoted with a one-line delta.
- **No one is created from nothing or removed for convenience.** Births and deaths at L2/L3 are counts; when an L1 person dies, they die as an event with a cause, a place and heirs.

**Fidelity rule.** Statistics must agree across levels: the death rate applied to L3 counts is the same function that kills L1 people, so an important person is exactly as mortal as an unnamed one of the same age, health and circumstances (DEC-0019 rule 1). Tested by comparing L1 survival curves against L3 over 200 simulated years.

## 4. Offices and succession

Every position of power is an **office** (`institutions.md`): `{ institution, title, holder, since, termEnds?, successionRule, powers, seat }`.

- When a holder dies, resigns, is removed or the term ends, the office is **vacant** and its rule runs: *inherit* (eldest child, chosen heir, wardship if a minor), *elect* (an electorate votes by interest, relationship and faction), *appoint* (a higher office chooses), *rota*, *seize* (when the rule fails and someone has the means).
- Candidates are L1 people; if too few exist, L2 households of the right standing are promoted to supply them.
- **A vacancy has consequences while it lasts:** decisions stall, rivals move, revenues fall. Long vacancies are a source of instability.
- **Succession can fail.** No heir, a disputed election, a seizure: each is an event with followers, and can split or end the institution.
- The player can hold any office they can win by its rule, and can lose it the same way.

## 5. Events: where history comes from

There is no script of future events. Each regional and global update evaluates **event rules**:

```
event rule = { id, scope, when: conditions on state, weight, warning: signs and lead time,
               effects: state changes, news: who hears and how fast, chronicle: text template }
```

- Conditions read real state: grain stock below 40 days and price above twice normal → *dearth*; a vacant office with two strong factions → *contested succession*; wolves high and deer low and a hard winter → *wolf winter*; a treaty term reaching its end → *the Award expires*.
- Many small rules interact; large events are chains (dearth → debt → sales of land → a new landlord → a riot at the moot).
- **Dated facts** in the starting state (the Sallowmouth Award ends in 816) are conditions like any other. What happens then depends on the state the world is in.
- Event rules are data, and are the main thing later content adds.

## 6. Stability without protection

The world must be able to change deeply (kings die, states fall, knowledge is lost) and still be a world worth playing in after 200 years. The answer is **stabilising pressures that grow with the problem**, not immunity.

| Destabiliser | Stabilising pressure (mechanism) | Target over 200 years, 100 seeds, no player |
|---|---|---|
| Famine | High prices pull trade in; people migrate; the survivors have more land per head; granary laws | Regional population never below 40% of start in more than 5% of seeds |
| Epidemic | Immunity among survivors; flight thins towns; labour scarcity raises wages | World population within 60–160% of start in 95% of seeds |
| Tyranny or conquest | Cost of holding grows with size (distance, garrisons, revolt risk); coalitions form against the strongest; succession crises | No single state holds more than 60% of Sundrel's people in more than 10% of seeds; **between 1 and 4** of the six states cease to exist or are replaced; at least one new state is founded in 70% of seeds |
| Collapse of order | Local institutions (moots, holds, guilds, faiths) take up functions; people prefer some order to none | No region stays without any governing institution for more than 10 years in 95% of seeds |
| Mana depletion | Thin ground lowers yields and births, which lowers drawing; fallow recovers 1 point a year; law and faith react to visible thinning | Mean ambient mana of Sundrel within ±15% of start; dead ground area grows by less than 25% unless an Inscription is attempted |
| Runaway wealth | Inheritance divides estates; conspicuous wealth attracts tax, theft and rivals; markets saturate | Top 1% of households hold 15–45% of wealth |
| Loss of knowledge | Several carriers per important fact; copying and teaching follow demand; rediscovery by experiment (§ knowledge) | Each *essential* capability retains at least one live route in 100% of seeds; each *major mystery* retains at least one carrier in 90% |
| Extinction of a people or species | Small populations disperse and become harder to find; refuges | No intelligent people extinct in 95% of seeds |
| Stagnation (nothing happens) | Dated pressures; generational turnover every office; climate variation; ambition as a trait | Each region's chronicle gains at least 3 notable events a decade; each state changes its head at least 5 times a century |

These targets are tests. A nightly headless run (once the regional model exists) simulates 100 seeds for 200 years and reports every target. A failed target is a design bug in a rule, to be fixed by adjusting pressures, never by exempting anyone from death or change.

**First run (2026-12-15, DEC-0056).** `game/stability.mts` runs the middle vale and its two trading neighbours for 200 years per world through the game's own daily event; `game/test/stability.test.ts` runs two worlds on every test pass. Results and the defects it found are in DEC-0056 and `07-production/stability/`. What the targets above mean at the vale's present scale: population is the vale's (households and crowd); governing institution is the reeve; wealth is the households' savings, reported as the richest tenth's share, since the top 1% of forty households is less than one household; essential capabilities and the major mystery are the entries of the routes table (`carriers.ts`); peoples are the humans and the Oshen of the vale. States, mana thinning and the other regions' peoples wait until those exist.

**A rare catastrophe is permitted.** A second Closing can happen if a faction completes a large Inscription. It is hard, slow, visible for years in advance, opposed by several institutions, and stoppable by more than one route. If it happens, the game continues in the changed world.

## 7. Warnings

Rule: **no large harm reaches the player's interests without signs the character could have noticed** (DEC-0019 rule 7). Each event rule declares its signs and lead time.

| Coming event | Signs (examples) | Lead time |
|---|---|---|
| Dearth | Thin ears at harvest; prices creeping; neighbours salting early; the Reeve counting stores | Months |
| Raid or war | Strangers asking about fords; a muster elsewhere; refugees; prices of iron and horses | Weeks to months |
| Epidemic | News from the ports; a Vigil-house filling; the first case two villages away | Weeks |
| Arrest or lawsuit against the player | A cooler greeting; the Reeve's man asking questions; a friend's warning if you have one | Days |
| An NPC's death from age or illness | Visible frailty; missed work; the family gathering | Weeks |
| Fire, flood | Dry weeks and wind; rising water marks; storm-crows | Hours to days |
| A powerful enemy's move | Their agents seen; rumours; a broken routine | Varies; never zero |

Signs are things in the world (people, prices, objects, weather), carried by the news model, so an attentive or well-connected character knows more and sooner. The journal records signs the character noticed, without interpreting them unless the character has the knowledge to.

**Sudden things can still happen** (a fall, a stray arrow, a lightning strike): their probabilities are small, derive from circumstances, and never target the player.

## 8. News

Information is a thing that moves. Each notable event creates a **report** `{ what, where, when, certainty, origin }` that travels along routes at the speed of its carriers (a walker 30 km a day, a rider 60–100, a ship by wind), degrading in certainty and sometimes in content with each retelling. Each settlement holds a short list of current reports. What the player hears in Hollin about Tamsel is weeks old and may be wrong. Markets, faiths and governments react to reports, not to truth; so can the player, who may also be the fastest carrier.

## 9. The chronicle and living lore

- **The chronicle** is the world's memory: a bounded list of notable events per region and for the world `{ t, place, kind, actors, text key, magnitude }`. Old entries are thinned by magnitude (a decade keeps its largest events; a century its largest of those). Budget: 100–150 KB.
- **Player deeds enter it by the same thresholds** as anyone's (rule 8). Founding a mill is local; ending the Unfailing Crown is world history.
- **Lore is generated from state, not written once.** What a book, a teacher or the interface says about "the Reeve of Hollin", "the price of iron" or "the Compact" is composed at the moment of asking from current state and the chronicle, filtered by what the speaker could know (news model) and believes (faith and culture). When the Reeve dies, every description changes because the source changed. With narration on, the AI receives these facts and may only phrase them.
- **In-world histories diverge.** Chroniclers of different factions record the same event with different text keys. Written copies exist as items and can be lost.

## 10. Leaps and catch-up

- A long activity (a night's sleep, a week's travel, a Vorren's eighty-day Still, a season of study) is a **leap**: the engine runs events to the target time, stopping early at any halt that concerns the player (danger, a message, a decision due).
- Leaps run in **bounded batches** (about 8 ms of work per frame) or in a Blob worker, with a progress display and a summary of what changed afterwards ("While you slept through the winter: …").
- The local tier does not run at full detail for maps the player is not on. On return, the map is brought up to date from the regional state by deterministic fast-forward of schedules and a keyed sample of small changes.
- **Long lives are affordable:** TE-11 measured 60 regions × 100 years of a simple daily update in 0.66 s in Node. The full model will be slower; the budget is 60 regions × 1 year in under 2 s on a phone.

## 11. State shape and size

Top-level save domains (each a Yumina variable; only changed domains are sent):

| Domain | Contents | Budget | Changes |
|---|---|---|---|
| `core` | Clock, queue, counters, attempt windows | 10–30 KB | Constantly |
| `live` | Positions and short-term state of L0 entities | 20–60 KB | Constantly (saved every few seconds) |
| `player` | The character, family, holdings, journal | 30–80 KB | Often |
| `people` | L1 named people | 250–400 KB | Daily |
| `regions` | Regional state: settlements, households, populations, stocks, prices, mana | 250–350 KB | Daily |
| `inst` | Institutions, offices, laws, treaties, contracts | 60–100 KB | Daily to rarely |
| `chron` | Chronicle and reports | 100–150 KB | Daily |
| `maps` | Deltas to visited local maps (maps themselves are generated or card data) | 50–150 KB | On local change |
| **Total** | | **≈ 0.8–1.3 MB** | |

Largest single request: a daily save of `people` + `regions` ≈ 0.7 MB, well under 5 MiB. Hosted save speed at this size is test TE-02 and is not yet measured.

## Prototype scope

- **P0 (done):** one local map, three scheduled NPCs, environment rules, activities, contracts.
- **Built so far in P1 (2026-12-15, `game/src/region.ts`):** weather; 48 households at L2 with deterministic expansion; the rest of the town at L3; one health rate table across L1, L2 and L3 with a ten-year fidelity test; a bounded chronicle; news from it. See DEC-0033. Households keep books at the valley's prices (DEC-0041) and form and re-form by marriage (DEC-0042); a fifty-year headless test over two worlds holds population, hunger and price bounds.
- **P1:** local tier with needs and schedules for about 20 people; a daily event for one region with weather, a simple market of ten goods, and health; the L0/L1 split with deterministic household expansion; warnings for two events; a small chronicle.
- **P2:** three to five regions; offices and one succession; news travel; event rules (about 30); the first run of the stability targets at small scale.
- **Later:** the full Sundrel model, global tier, 200-year headless runs as a regular test.

## Interactions

Every system registers its part of the daily and monthly events here. This document owns the order, the levels of detail, the size budget and the stability tests.

## Open questions

- Whether household-level (L2) simulation is fine enough for the economy's production chains, or whether workshops need to be L1.
- How much of the daily event must run when the player has been away from a region for a long time (proposal: regions beyond adjacency run a cheaper monthly form).
- The hosted cost of a 0.7 MB daily save (TE-02).
