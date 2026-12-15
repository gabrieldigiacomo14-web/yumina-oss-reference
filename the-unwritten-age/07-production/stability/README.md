# Headless stability runs

`game/stability.mts [worlds] [years]` runs the vale and its two trading neighbours through the game's own daily regional event, with nobody playing (DEC-0056). Each line of a `.jsonl` file is one world: lowest and highest population in percent of the start, each people's final count, the longest run of years without a reeve, the richest tenth's share of household savings, the fewest chronicle entries in any decade, any people extinct, any knowledge route lost, final state size, run time.

## run-100x200.jsonl (2026-12-15, at DEC-0058)

Targets from `04-systems/world-simulation.md` §6, as they apply at the vale's present scale:

| Target | Result |
|---|---|
| Population never below 40% of start in more than 5% of worlds | 0 worlds below 40% (lowest 69%) |
| Population within 60–160% of start in 95% of worlds | 100 of 100 (69%–126%) |
| No region without a governing institution for more than 10 years in 95% of worlds | 100 of 100 (the reeve's place never stood empty a whole year) |
| Each essential capability and major mystery keeps a route | 100 of 100 |
| No people extinct in 95% of worlds | 100 of 100 (humans and Oshen) |
| At least 3 notable chronicle events a decade | Fewest 128 entries in a decade (all entries counted) |
| Top 1% of households hold 15–45% of wealth | Not measurable with forty households; the richest tenth holds 14–47%, median 21% |

State after 200 years: at most 77 KB. About 14 s per world on this container.

The first 100-world run (DEC-0056 code) lost the Oshen in 7 worlds; DEC-0058 added the Pool's recovery and Oshen kin from the lower river. Not yet modelled, so not tested: states, mana thinning, the other regions' peoples.
