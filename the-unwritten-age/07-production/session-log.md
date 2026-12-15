# Design session log

## Session 0 — 2026-12-15 — Initial assessment
- Input: Master Design Directive v0.1.
- Output: `01-vision/initial-assessment.md`, governance registers, document skeleton for all volumes.
- Decided: nothing yet (directions DIR-01 to DIR-10 recorded).
- Next: Session 1, "The Rules of the Rules" (Volume I, Part A–D), awaiting the director's go-ahead.

## Session 0b — 2026-12-15 — Source audit and architecture
- Input: Continuation Directive (preserved in `01-vision/continuation-directive-2026-12-15.md`).
- Output: full Master Directive text preserved; source audit; capability matrix (with evidence levels); rendering/library report with runtime test TE-00; related-repository review; framework architecture; deployment and licensing comparison; save-policy analysis; experiments plan; ADR-0001 to ADR-0005; repository organization proposal; Session 1 brief.
- Decided: directions DIR-11 to DIR-24 recorded. No game decisions.
- Next: director reviews the Session 1 brief and the architecture proposals; Session 1 proceeds group by group.

## Session 0c — 2026-12-15 — Architecture review; Session 1 opened
- Input: Architecture Review directive (preserved in `01-vision/architecture-review-directive-2026-12-15.md`).
- Recorded: DIR-25 to DIR-38 (architectural working direction; UWE provisional name).
- Added: reference register; save-state architecture (six kinds of data; Living Earth 13.9 MB figure verified); clarifications to ADR-0002/0003/0005, licensing wording, rendering status; experiment TE-10.
- Finding: Yumina's `setVariable` sends the whole variable set in each save request; `patchVariables` sends only what is given (source).
- Session 1 Group A prepared in `07-production/session-1/group-a-product-frame.md`; Part 1 (A1, A2) presented to the director. No decisions yet.

## Session 1 (continued) — 2026-12-15 — Group A decided in part; Group B prepared
- Input: the director's Group A decisions and request for critical review.
- Recorded: DEC-0001 (four-layer world authorship), DEC-0002 (mixed-control interactive RPG direction; time and movement architecture open), DEC-0003 (tone), DEC-0004 (saving principles). A5 childhood remains open (Q-0005).
- Review: `session-1/group-a-review.md`. Proposed, not adopted: Q-0033 to Q-0035 (authored-entity protection, redundant routes to truths, state-generated lore); Q-0036 to Q-0038 added.
- Verified (S): 5 MiB covers every /api request body including game-state saves; 10 MiB covers only creating or saving the card in the editor. The A1 wording was corrected.
- Evidence (S): STGAAB's live movement on one time-unit clock with debounced saves. Live movement plus deterministic simulation judged plausible on hosted Yumina (I); TE-11 proposed, not run.
- Group B prepared: `session-1/group-b-time-and-resolution.md` (B1 to B8).

## Autonomous session 1 — 2026-12-15
- Authority transferred by the director; new branch `claude/unwritten-age-autonomous`.
- Decided DEC-0005 to DEC-0022 (Group B, simulation grammar, metaphysics, magic, exchange, emergent-world rules, technology).
- Built UWE core v0.1 (15 tests) and ran TE-11 locally (passed; hosted and iPhone untested).
- Two writing agents (world, systems) stopped when usage credits ran out; five files written and unreviewed, the rest still stubs.
- Next: `07-production/continuation-plan.md`.

## Autonomous session 2 — 2026-12-15
- Prototype P0 finished as an importable card (86 KB): rules, phone interface, save adapter, builder. 6 rule tests pass; card passes Yumina's schema; mounted and played in the local sandbox; resumes from saved variables. Hosted and iPhone tests prepared for the director in `07-production/hosted-tests/`.
- Reviewed the five agent-written documents against canon: accepted. Month names taken into the game.
- Wrote the remaining world and systems documents (four world, eight systems). Decisions DEC-0023 to DEC-0031. Closed Q-0005, Q-0006, Q-0017.
- No subagents used. Next: `07-production/continuation-plan.md` (engine follow-ups, then P1).
- P1 begun in `game/`: learning formula and needs (step 1), farthing money and a ten-good market with stock-based prices and the daily regional event (step 3), combat rules calibrated over 1,000 fights and one opponent on the map with the encounter clock (step 5). 31 tests pass (15 engine, 16 game); three sandbox checks pass. The first calibration showed the drafted combat numbers killed or downed a novice in 97% of fights; retuned and the document corrected.
- Fixed: the clock now never advances while a decision is pending, including straight after loading a game saved mid-choice.
- P1 step 4 for three people: relationships, remembered deeds, state-composed topics, requests with odds, loans, teaching, a journal. Busy time (talking, eating, gathering) now passes quickly for the player. 38 tests pass (15 engine, 23 game); four sandbox checks pass.
- P1 step 2: items with derived properties, gear, carrying, cold and wet, making and mending at the forge (DEC-0032). Engine fix: routes go round obstacles. 48 tests pass (16 engine, 32 game); five sandbox checks pass. Card rebuilt (190 KB).
- P1 step 7: weather, households with deterministic expansion, shared mortality for named and unnamed, a chronicle and news (DEC-0033). Warmth now knows roofs and the lit forge. 53 tests pass (16 engine, 37 game); five sandbox checks pass. Card rebuilt.
- P1 step 8: facts in stages, evidence, stage-dependent display of materials, odds and signs, a Journal panel (DEC-0034). 58 tests pass (16 engine, 42 game); six sandbox checks pass. Card rebuilt (228 KB).
- P1 step 6 completed for Heat and Flow: composed workings, the general cost rule, refinement into techniques, overdraw, fire against beasts (DEC-0035). 63 tests pass (16 engine, 47 game); seven sandbox checks pass. Card rebuilt.
- Consistency: forging times, fees and item values brought into line with the economy document's price list; long pieces are set aside and resumed.
- People of eight households on a larger map, repute counted from memories, route finding with waits and place-changing (DEC-0036); a one-page pitch. 67 tests pass (16 engine, 51 game); seven sandbox checks pass. Card rebuilt.
- Offices and succession for the forge and the healer's place, with wills and lost knowledge (DEC-0037). 71 tests pass (16 engine, 55 game); eight sandbox checks pass. Card rebuilt.
- The player falls sick and can die of it by the same rates as everyone; healers treat sickness (DEC-0038). 72 tests pass.
- P1 step 6 in part: the Borrowing exchange and a taught Flow technique. 40 tests pass (15 engine, 25 game).
- Theft with witnesses, the stall keeper as a third office, the reckoning (pay, deny, fight), fights with people who yield, and two combat rules (head blows stun, pain downs) found by measurement (DEC-0039). 78 tests pass (16 engine, 62 game); nine sandbox checks pass. Card rebuilt (290 KB).
- Sleep ends the learning day; waking hours tire; collapse at the end of endurance (DEC-0040). 80 tests pass (16 engine, 64 game); nine sandbox checks pass. Card rebuilt (292 KB).
- Household books at the valley's prices, a harvest made by the weather, bread that follows barley (DEC-0041). Found: the modelled households dwindle because no new ones form (next item). 84 tests pass (16 engine, 68 game). Card rebuilt.
- Households form and re-form (marriage, marrying in, setting up alone), names kept across moves; the crowd shares the households' hunger; plenty is used as want is spared. First fifty-year headless run, three worlds, holds (DEC-0042). 86 tests pass (16 engine, 70 game). Card rebuilt.
- The rising Greyfen as a simulated level; Withy End's damp; the Standing Pool that can drown; the reeve; the moot that weighs households and hears speeches (DEC-0043). 91 tests pass (16 engine, 75 game); ten sandbox checks pass. Card rebuilt (318 KB).
- Light as a principle (light, dim, darkness at places, the fen lights as a route); the mana store, its leak, drawing at the Stone and thin ground (DEC-0044). 96 tests pass (16 engine, 80 game); ten sandbox checks pass. Card rebuilt (328 KB).
- 2026-12-15: wrong beliefs and lessons (DEC-0045, 5 tests). At the director's request, the currency is now copper, silver and gold at a hundred to one after their Eldoria world (DEC-0046); prices unchanged in value. 85 game tests and 16 engine tests pass; all ten sandbox checks pass (Chromium, not hosted Yumina or an iPhone). Card 336 KB.
- 2026-12-15: onlookers step into brawls (part them, or the keeper's kin seize the thief), and the town walks to the green for the moot (DEC-0047). 87 game and 16 engine tests pass; sandbox checks pass (Chromium only). Card 341 KB.
- 2026-12-15: Motion and movable things (DEC-0048): a handcart and a drift log, pushing by hand, the Shove working, Motion learned by straining against too great a weight. P1's four principles are all in. 90 game and 16 engine tests pass; all ten sandbox checks pass (Chromium only). Card 349 KB.
- 2026-12-15: P2 step 1, neighbours and barges (DEC-0049): Sallowmouth and Ansel's Weir at market level, two barge fleets trading on stale prices, the Tolbridge toll, four event rules, news that arrives days old. Rebalanced the vale's barley (bread back at base, hunger under 1% over thirty years). 95 game and 16 engine tests pass; all ten sandbox checks pass (Chromium only). Card 361 KB.
- 2026-12-15: passage by barge and market visits to Sallowmouth and Ansel's Weir (DEC-0050), with a sandbox check driving it through the interface (`run-port.mts`). 96 game and 16 engine tests pass; eleven sandbox checks pass (Chromium only).
- 2026-12-15: carriers of knowledge and the three-routes rule as a test (DEC-0051): teachers in the towns who die or leave apprentices, the Lector's primer that can rot, a Flow route by observation. 101 game and 16 engine tests pass; eleven sandbox checks pass (Chromium only).
- 2026-12-15: event rules as a table, twelve new ones across the vale and the two towns (DEC-0052). 103 game and 16 engine tests pass; eleven sandbox checks pass (Chromium only).
- 2026-12-15: the changer at Sallowmouth (DEC-0053) and the first mystery, the Sunk Hall, playable through its carriers (DEC-0054). 107 game and 16 engine tests pass; eleven sandbox checks pass (Chromium only). Card 399 KB.
- 2026-12-15: the Charter's ban enforced when an expedition to the Sunk Hall is witnessed (DEC-0055).
- 2026-12-15: the first two-hundred-year headless stability run (DEC-0056) found four rule defects (folk never renewed, the reeve left vacant, no carrying capacity, households drifting to none) and fixed each by a rule. 109 game tests pass; eleven sandbox checks pass (Chromium only). Card 407 KB.
- 2026-12-15: Sallowmouth's quay as a walkable map with seven mortal people who keep its work (DEC-0057); the hosted test pack refreshed. 113 game tests pass; twelve sandbox checks pass (Chromium only). Card 423 KB.
- 2026-12-15: the Pool's recovery and Oshen kin from the lower river (DEC-0058); a workshop of the player's own in the tollhouse back room (DEC-0059). 119 game tests pass; thirteen sandbox checks pass (Chromium only). Card 437 KB.
- 2026-12-15: Hollin's six festivals, with fairs, the green and the smiths' table (DEC-0060). 122 game tests pass; thirteen sandbox checks pass (Chromium only).
- 2026-12-15: the quick start, eight questions about the childhood before Hollin (DEC-0061). 125 game tests pass; fourteen sandbox checks pass (Chromium only). Card 455 KB.
- 2026-12-15: the Holt, a wood with a grey wolf; beasts as species; slipping past (DEC-0062). 130 game tests pass; fifteen sandbox checks pass (Chromium only). Card 470 KB.
- 2026-12-15: the thief in the night and talking a person down (DEC-0063). 135 game tests pass; sixteen sandbox checks pass (Chromium only). Card 488 KB.
- 2026-12-15: the leap (live plainly until a date, stopping for anything that matters), a mended bellows that holds, the harvest called on the first of Mast (DEC-0064). 140 game tests pass; seventeen sandbox checks pass (Chromium only). Card 496 KB.
- 2026-12-15: the card side of the AI: the Hollin judge for the player's own words, bounded to ±15 on a check, and the Chronicler's journal lines; hosted Test 7 (DEC-0065). 146 game tests pass; eighteen sandbox checks pass (Chromium only). Card 506 KB, schema-checked.
- 2026-12-15: the workshop bought outright, a hired hand, pieces for sale; household folk's ages read from their household (DEC-0066). 149 game tests pass; eighteen sandbox checks pass (Chromium only). Card 517 KB.
- 2026-12-15: an Oshen start (river people who swim and dry out ashore), two Oshen first chapters, swimming in the engine's paths; ages at the green and the festivals read from household records (DEC-0067). 152 game tests pass; eighteen sandbox checks pass (Chromium only). Card 524 KB.
- 2026-12-15: who the player is becoming: ten trait axes moved by deeds, fights and choices, named at sixty; thirteen descriptive titles; an account at each year's turn (DEC-0068). 158 game tests pass; eighteen sandbox checks pass (Chromium only). Card 538 KB.
- 2026-12-15: the hand learns the trade (DEC-0069); after a theft, neighbours who saw, accusing rightly or wrongly, a lock (DEC-0070); the 200-year stability run rerun, within the earlier bounds. 162 game tests pass; eighteen sandbox checks pass (Chromium only). Card 547 KB.
- 2026-12-15: fixed a double brace in the words box (from DEC-0065), which card code must not hold; the build now refuses any. Card schema-checked again (schema ok); hosted README refreshed for DEC-0067 to DEC-0070.
- 2026-12-15: the player's own words at the moot, in requests and in denying a theft (DEC-0071); the lock is Dorn's work, not Wynn's. 165 game tests pass; eighteen sandbox checks pass (Chromium only). Card 549 KB.
- 2026-12-15: strangers greet the player by title; a steadfast name helps with requests (DEC-0072). 166 game tests pass; eighteen sandbox checks pass (Chromium only).
- 2026-12-15: living plainly in the reeds or at your own anvil (DEC-0073). 168 game tests pass; eighteen sandbox checks pass (Chromium only). Card 552 KB.
- 2026-12-15: a whole-year check of the slice; habits move a trait once a day; the master's shifts teach no harder than the master; falling sick stops the clock (DEC-0074; `game/year.mts`). 169 game tests pass; eighteen sandbox checks pass (Chromium only). Card 553 KB.
- 2026-12-15: recognised titles, given by the town from what it remembers (DEC-0075). 170 game tests pass; eighteen sandbox checks pass (Chromium only). Card 555 KB.
