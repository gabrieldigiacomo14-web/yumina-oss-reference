---
id: PRD-CONTINUE
title: Continuation plan (exact state and next steps)
status: live
updated: 2026-12-15
---

# Continuation plan

Branch: `claude/unwritten-age-autonomous` (the human-directed branch `claude/gallant-maxwell-nsgltl` is untouched). Authority: `01-vision/autonomous-handoff-directive-2026-12-15.md`.

## Done and committed

- **All design documents in `02-foundations/`, `03-world/` and `04-systems/` are written** (status "decision (delegated)"). None is a stub.
- **Prototype P0** is built and tested locally; importable card and director instructions in `07-production/hosted-tests/`.

| Area | State | Where |
|---|---|---|
| Group B (time and resolution) | Decided: DEC-0005 to DEC-0012 | `07-production/session-1/group-b-decisions.md` |
| Foundations: metaphysics, time, life and death, simulation grammar, physical rule set v1 | Decided: DEC-0013 to DEC-0018 | `02-foundations/` |
| Magic system, Law of Exchange system | Decided (structure) | `04-systems/magic.md`, `law-of-exchange.md` |
| Emergent-world rules | Decided: DEC-0019 | `00-governance/decision-log.md` |
| UWE core v0.1 | Implemented, 15 tests pass | `uwe/` (`cd uwe && npm test`) |
| Experiment TE-11 | Run locally, passed | `06-technical/experiments/te-11-live-clock/README.md` |
| Build and sandbox tools | Working | `tools/` (`tools/setup.sh` once) |

## Next steps, in order

1. **Engine follow-ups from TE-11: deliberately deferred.** (a) A per-map position index is not needed below about 100 people on one map (measured: 100 people cost 2.4 ms of simulation per real second at ×12), and a cached index is a determinism risk; add it only when a map needs it, stored in map state and covered by a consistency test. (b) A separate `live` save domain waits for the hosted save measurements (TE-02), which decide whether 15–20 KB every four seconds is a problem at all. (c) Leaps already run in per-frame slices in the card.
2. **Prototype P1, "The First Week"** in `game/`, built in this order, each step with Node tests and a sandbox run:
   1. ~~Needs and the learning formula~~ **Done** (`game/src/character.ts`): attributes, LU formula with challenge, daily limits, body and spirits factors; hunger, spirits, eating. Warmth is in (see step 2). Not yet: sleep as the reset of the learning day (it resets at midnight), fatigue in tenths.
   2. Items: **done for smithing and clothing** (`game/src/items.ts`, 6 tests, sandbox check `game/run-forge.mts`; DEC-0032): form + materials + quality + condition; derived weight, force, zone protection, warmth, value; gear worn and held; carrying; wear from use; a cold and wet need with death by exposure; making and mending at Dorn's second anvil; knives and cloaks as items at the stall. Not yet: the redo choice after a failed operation, containers, cooking and one preparation, an enchanted item, sleep as the reset of the learning day, selling other made forms.
   3. ~~Money and a ten-good market~~ **Done** (`game/src/market.ts`): farthing money, ten goods, stock-based prices, the daily regional event, market day, buying and selling at the crossroads stall with price impact; sandbox check `game/run-stall.mts`. Not yet: lodging, wages by the day, NPC traders.
   4. People: **done for the three people on the map** (`game/src/people.ts`, 6 tests, sandbox check `game/run-talk.mts`): seeded traits, six relationship dimensions, deeds remembered (twelve weightiest kept), standing shown in words, topics composed from world state (prices from the market, the sow, each person's aim once they know you), requests as opposed checks with odds (teaching, a loan), gifts once a day, debts that fall due and are remembered, a short journal of things heard. **Not yet:** about 20 people, needs and goals that drive their own behaviour, reputes and gossip between people, NPC-to-NPC relations, typed free text with narration on.
   5. ~~Combat~~ **Done for one opponent** (`game/src/combat.ts`, `game/src/encounter.ts`; 7 tests; sandbox check `game/run-fight.mts`): a fen boar sow in the south-east reeds, warning signs before she can be met, the encounter clock (the world stops for each choice; she acts on her own time), odds shown for guarding and striking, backing away, wounds as records on the sheet, bleeding until bound, healing by the day, death with "begin another life". Measured with the starting kit (hedge-knife, wool): giving ground at once leaves about 41% gravely wounded, 3% dead, 25% untouched; standing to fight leaves 93% gravely wounded. **Not yet:** movement during a fight, more than one opponent, weapons and armour as items, a human opponent and the wolf, talk and surrender.
   6. Magic and exchange: **done for Heat and Flow** (`game/src/magic.ts`, 5 tests, sandbox check `game/run-magic.mts`; DEC-0035). All three exchanges exist at the Leaning Stone. Workings can be composed from a verb (kindle, chill, draw water, drive off water), a form (touch, thrown up to five tiles, spread over nine) and an intensity; cost follows the formula of `magic.md` §3 with a Tendency rule per verb; an untaught composition is dearer and harder until three clean successes make it a technique of the character's own; mishaps put the same verb on the caster; overdraw is allowed only on request, disclosed in full, and costs strain, then capacity for good, then life; heat burns and frightens beasts, and a burned sow that does not run comes for the caster. Ice made in mild weather thaws in seconds (the grammar's doing). **Not yet:** Light, Motion, Life and Mind; hold (duration) and precision modifiers; control methods; stores; drawing on the place; line of sight for thrown workings.
   7. The daily regional event: **done for weather and health** (`game/src/region.ts`, 5 tests; DEC-0033). Weather by season with lingering and signs of a turn; rain damps open ground, raises the cost of fire, soaks whoever is out in it (a cloak sheds half, a roof all); 48 households (about 180 people) of the east end and Withy End with stable identities and deterministic expansion into named people; the other 1,400 townsfolk as counts; one set of sickness, death and birth rates for households, crowd and the three named people, who can now fall sick (they keep to bed; the forge shuts) and die; a chronicle of births and deaths that anyone can be asked for as news. Measured over ten years: 31 and 32 deaths per thousand a year at the two levels; population 1,580 to 1,656. Since done: people on the map (promotion), offices and heirs, the player's own sickness (DEC-0036 to DEC-0038). Not yet: households producing and consuming through the market (the market still uses regional totals).
   8. Facts and the journal: **done for 26 topics** (`game/src/knowledge.ts`, 5 tests, sandbox check `game/run-journal.mts`; DEC-0034): facts in stages marked told, seen or tested; evidence counted by distinct observations; twelve materials (unknown ones show as "a yellow metal"), the fen boar, the wet-ground rule learned by casting on different ground, the three exchanges and the Stone's way with prices, three weather signs learned by watching them come true twice or by being taught, two places, market day, forging, wet clothes; odds shown exactly, roughly or in words by what is known of the opponent; a Journal panel. Not yet: false beliefs that experience corrects, the theory skills (disciplines) setting how fast facts are learned, teaching as an activity, plants, carriers and loss (P2).
   - Larger map and people: **done in part** (`game/src/folk.ts`, 4 tests, sandbox screenshot `game/run-town.mts`; DEC-0036). The map runs south to East Lane (six cottages and the alehouse) and the plank platforms of Withy End in the reeds. The people of eight households (about 25) are on it: each is that household's member by (household, serial), keeps a day by trade and age (fields, fen, market, alehouse, home), falls sick and dies with the household, hopes for what the household lacks, and teaches the reeds if of the fen. What is said of the player travels: weighty deeds two days old are known to strangers, who meet the player warily or warmly. Route finding treats people as waits, not walls, and those who meet in a doorway change places. **Offices and succession for two offices are done** (`game/src/offices.ts`, 4 tests; DEC-0037): the forge and the healer's place pass by will or by trade custom, or stand empty; untaught knowledge dies with its holder. Not yet: the named office holders of `civilizations-and-cultures.md` §10 (reeve, moot, priest), gossip with a source chain, wages by the day,  Hollin proper beyond the east end.
   - **What P1 still lacks, in the order to do it next** (each with tests, a sandbox check where it has a screen, and a decision record):
     1. ~~Combat beyond the sow~~: done as theft, witnesses and the stall keeper's reckoning (DEC-0039). Still open from it: a second species waits for a map with wood or heath (P2); onlookers do not yet join a brawl; a keeper's wounds vanish after the fight; at night nobody suspects anyone (suspicion is P2).
     2. ~~Sleep as the reset of the learning day~~: done (DEC-0040); fatigue in tenths weighed and not adopted.
     3. ~~Households producing and consuming through the market~~: done as household books at the valley's prices, a weather-made harvest and bread that follows barley (DEC-0041).
     3a. ~~Household formation~~ and the first fifty-year headless run: done (DEC-0042). Open from it: the valley's consumption should follow the town's population (P2, with regions); new households live off the map (no house falls empty to them yet).
     4. The office holders of `civilizations-and-cultures.md` §10 (the reeve, the moot) as offices in `offices.ts`, with the moot hearing Mira's warning about the rising water as the first institutional decision.
     5. Light as a third principle and one store type (`magic.md` §8).
     6. False beliefs that experience corrects, and teaching as an activity (`knowledge-and-discovery.md`).
   - **Performance watch:** sixty days with 25 people take 1.3 s in Node; the soak test fails above 8 s. Recheck when people are added.
3. **When the director reports hosted results** (`07-production/hosted-tests/README.md`): record them in `06-technical/experiments.md` (TE-01, TE-02, TE-03, TE-07) and adjust save cadence and size budgets.
4. **Housekeeping:** `06-technical/architecture.md` now opens with a table of what was superseded (done). Prices and labour times in the game were checked against `economy-and-professions.md` §1 and corrected (a test now holds knife, cloak, spear and sword values to the price list). The one-page pitch is written (`01-vision/pitch.md`). Still to do: the same check for ages, populations and dates across the twelve documents of session 2.
5. **P2** per `world-simulation.md`, `institutions.md` and `law-crime-authority.md` prototype scopes: three to five regions, offices and succession beyond the two P1 offices, news that travels, event rules, carriers, the three-routes check, and the first headless stability run.

## Known gaps and risks

- Nothing has run on hosted Yumina or an iPhone.
- Safari's JavaScript engine is untested for determinism (integer-only arithmetic is the safeguard).
- The P0 card passes Yumina's schema from source and mounts in the local sandbox, but has not been imported into hosted Yumina. The greeting entry's placement and the narrator entry are untested with a real model.
- In the sandbox the forge shift, the Leaning Stone panels and a spreading fire were not driven through the interface (they are covered by rule tests). The stall, the fight, a conversation, the gear list and the making of a knife are driven through the interface.
- Cold and rain have not been played by a person. A night in the open in early spring in a shirt and hose is dangerous, and in cold rain it kills within about nine hours, after three warnings; a roof, a cloak, a fire or the cot each answer it. Whether new players find this fair is a playtest question.
- The engine's path finding now walks around solid things and standing people (it used to give up when the first step was blocked).
- Wounds: Mira treats them (tap her when hurt): bleeding stops and deep wounds heal in two thirds of the time. A grave wound still has no lasting impairment, and wounds do not yet lower skill checks except through pain in a fight.
- The twelve documents written in autonomous session 2 have had no second review; cross-document numbers (prices, populations, ages) need one consistency pass.
- Numbers everywhere are placeholders awaiting playtests.
