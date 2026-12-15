---
id: VIS-ASSESS
title: Initial assessment of Master Directive v0.1
status: proposal
version: 0.1
depends_on: [VIS-DIRECTIVE]
affects: [all]
---

# Initial assessment of Master Directive v0.1

> **Corrections after the source audit (2026-12-15).** Section 7 was based on documentation only. Superseded by `06-technical/capability-matrix.md`. Specific corrections:
> - "No outside libraries (no PixiJS…)" was wrong: npm packages cannot be imported, but libraries pre-built into local card files work (source + runtime test). See `06-technical/rendering-and-libraries.md`.
> - Outbound network requests: now confirmed **blocked** (source + runtime test).
> - `persist: "player"` (item 4.5 b) is **unsuitable** for the exchange ledger: shared across runs, survives reverts while run state does not, silently drops values over 64,000 characters. See `06-technical/save-policy-analysis.md`.
> - New limit found: any save request is capped at 5 MiB.
> - The "fate once fixed, then broken" premise (sections 1 and 11) is **one candidate only, not canon**, per the director.
> - Future selves: an authored possible future does not imply destiny; possibility, probability and actuality are to be distinguished; reachability questions stay open (section 4.1–4.3 recommendations are on hold).
> - Prototype ladder is now P0 Technical Sandbox → P1 The First Week → P2 The First Year (section 8.3).

This is the response to Section 22 of the Master Design Directive. Nothing here is approved yet. Every recommendation is a proposal for the director to accept, change or reject.

Contents:

1. Overall reading of the directive
2. Master design structure (recommended document organization)
3. Systems map: systems, subsystems and dependencies
4. Contradictions and potential problems
5. Order of foundational decisions
6. Documentation and version-control method
7. Feasibility on Yumina (verified against Yumina's own documentation)
8. Full vision and the smallest meaningful prototype
9. How the five pillars and the three exchanges are preserved
10. Missing mechanics and design areas
11. Proposed first design session

---

## 1. Overall reading

The directive describes three games at once:

- **A life RPG**: one person grows up, learns, chooses and ages (Pillars I and III, the Law of Exchange).
- **A systemic sandbox**: consistent physics, magic built from principles, materials, ecology (Pillars II and V).
- **A strategy and management game**: businesses, academies, settlements, economies, politics (Pillar IV and the living world).

All three are coherent together, and the precedents are real: Kenshi joins sandbox with management, Caves of Qud joins systemic magic with a living history, and Sir Brante joins lifetime progression with consequences. No single game has done all three at the depth the directive describes. That is the project's main risk and also what makes it distinctive.

The idea that holds the three together is already in the directive: **the player's growth is the unit of progress, and the world measures that growth through systems, not through narration.** A character becomes a "spellblade" because the skill, knowledge and reputation systems say so. A bargain matters because the engine enforces it. An academy matters because it has a budget, staff and graduates. If the project keeps this rule, the three games stay one game.

The second unifying idea is in the title. "The Unwritten Age" suggests a world in which fate is not fixed. That idea can carry the metaphysics of temporal borrowing, the class-less progression, the absence of a chosen one and the living world. This is offered as a proposal in Section 11, not as canon.

---

## 2. Master design structure

The 28 requested documents are all needed in substance. Kept as 28 separate files, several would repeat each other: the Item Encyclopedia and the Materials compendium, the Apparel guide and the Culture encyclopedia, the Bestiary and the Ecology rules. The recommended organization has seven volumes plus governance, and separates **rules** (how things work, written once) from **catalogs** (lists of concrete things, kept as data).

| Volume | Documents | Covers directive items |
|---|---|---|
| **00 Governance** | Conventions; Decision log; Open questions; Glossary and canonical terms; Originality and rights register | 25, 26, 27, 28 |
| **01 Vision** | Master directive (source text); **Master Design Document** (short hub: identity, pillars, principles, links); Core loop and session structure *(new)*; this assessment | 1 |
| **02 Foundations (Volume I)** | Simulation grammar *(new)*; Physical laws; Metaphysics (mana, soul, consciousness, supernatural beings); Time, causality and the futures; Life, death and the body | 3 |
| **03 World** | World bible (overview and canon tiers); Geography and cartography; Historical encyclopedia; Intelligent races; Ecology and bestiary rules; Civilizations and cultures; Languages and religions | 2, 4, 5, 6, 7, 8, 9 |
| **04 Systems** | Character progression; Knowledge and discovery *(new, split out)*; Magic; Law of Exchange; Combat and physical interaction; Items, materials and crafting (one framework); Economy and professions; Institutions; Social systems and relationships *(new)*; World simulation; Law, crime and authority *(new)* | 10, 11, 12, 13, 14, 15, 17, 18, 19 |
| **05 Presentation** | Interface and experience; Art direction (including apparel and cultural visual standards); Audio *(new)* | 16, 20 |
| **06 Technical** | Architecture; Data model and content schema *(new)*; AI authority contract *(new)*; Yumina feasibility; Portability and standalone path *(new)* | 21, 22 |
| **07 Production** | Roadmap; Prototype plan; Testing and balancing plan; Content pipeline *(new)*; Session log | 23, 24 |
| **data/** | Catalogs: items, materials, creatures, plants, techniques, NPCs, places. Structured data validated against the schema | 14, 15 (instances), 7 (instances) |

Why this is better:

- **The Item Encyclopedia becomes a catalog.** The *rules* of items (properties derived from material, design, craftsmanship, condition, enchantment) live once in the Items, materials and crafting framework. The thousands of instances are data that a game can load directly. This is also what the directive asks for: "avoid creating thousands of disconnected items without a consistent underlying framework."
- **The Bestiary follows the same split.** Ecology rules and the entry template are a document. Creatures are catalog entries.
- **Apparel goes in Art direction** for visual standards and in Items for mechanical properties (insulation, coverage, social signal). It is not a third document.
- **Four new documents** cover areas the directive needs but never names: the simulation grammar, the knowledge system, social systems, and the AI authority contract. See Section 10.

---

## 3. Systems map

### 3.1 The layers

The game separates into five layers. Each depends only on the layers beneath it.

```
L5  PRESENTATION      maps · character sheet · combat screen · journal · exchange contracts · narration
L4  META-SYSTEMS      institutions · politics · economy at scale · world simulation · legacy
L3  ACTIVITY SYSTEMS  combat · exploration · crafting · research · trade · professions · social · travel
L2  ACTOR MODEL       body · attributes · skills · knowledge · traits · conditions · inventory · relationships
L1  WORLD MODEL       simulation grammar · physics · metaphysics · time · materials · places · species
```

The **Law of Exchange** sits across L2 and L3. It changes the actor model (borrowed skills, attribute reductions, trials) and is triggered by activities (combat, artifact use).

The **AI narrator** sits only in L5. It reads every layer and writes to none of them directly (Section 4.10).

### 3.2 Systems and subsystems

| System | Subsystems | Depends on | Feeds |
|---|---|---|---|
| **Simulation grammar** *(new)* | Quantities, tags, states, interaction rules, scales of time and space, randomness model | (root) | Everything |
| **Physical laws** | Matter and materials, energy and heat, fluids, weather, light and sound, biology | Grammar | Magic, combat, crafting, ecology, survival |
| **Metaphysics** | Mana (source, flow, storage), soul and consciousness, supernatural beings, limits of reality-alteration | Grammar | Magic, exchange, races, religion, death |
| **Time and causality** | Calendar, time scales, futures, borrowing mechanism, prophecy | Grammar, metaphysics | Exchange, aging, simulation, scheduling |
| **Life and death** | Bodies, injury, disease, aging, death, resurrection limits, undeath | Physics, metaphysics | Races, medicine, combat, legacy |
| **Geography** | Planet, continents, climate, biomes, resources, routes | Physics | Ecology, civilization, economy, travel |
| **Ecology** | Species, populations, food webs, migration, regeneration | Geography, life | Bestiary, hunting, agriculture, economy |
| **Races** | Biology, lifespan, abilities, magic traits | Life, metaphysics, ecology | Civilizations, character creation |
| **Civilizations** | Government, law, culture, religion, language, economy, military | Geography, races, history | Factions, institutions, quests, apparel |
| **History** | Timeline, ruins, lost knowledge, artifacts | Civilizations, metaphysics | Discovery, artifacts, rivalries |
| **Character progression** | Identity, attributes, skills, mastery ranks, traits, conditions, titles, life stages | Grammar, life, time | Every activity |
| **Knowledge and discovery** *(new)* | Disciplines, facts, principles, languages, rumors, certainty, teaching | Grammar, history | Magic, crafting, exploration, research |
| **Magic** | Mana economy, principles, spell grammar, techniques, research, rituals, enchanting | Metaphysics, physics, knowledge | Combat, crafting, medicine, industry |
| **Law of Exchange** | Borrowing, Trials, Binding Bargains, combined exchanges, contract ledger | Time, metaphysics, progression | Progression, combat, social, politics |
| **Combat** | Initiative, actions, positioning, damage, armor, injuries, morale, retreat, alternatives | Physics, progression, items, magic | Progression, reputation, loot, injury |
| **Items, materials, crafting** | Material properties, item templates, quality, condition, enchantment, artifacts, food | Physics, magic, knowledge | Combat, economy, apparel, survival |
| **Economy and professions** | Currency, markets, prices, production, labor, property, taxes, professions | Geography, items, civilization | Institutions, simulation, quests |
| **Social systems** *(new)* | Relationships, reputation, family, romance, teaching, rivals, information spread | Progression, civilization | Institutions, politics, legacy |
| **Law, crime and authority** *(new)* | Laws per polity, crime, witnesses, guards, courts, punishment | Civilizations, social | Social, politics, economy |
| **Institutions** | Finances, members, buildings, policies, goals, reputation, influence | Economy, social, law | Politics, legacy, simulation |
| **World simulation** | Local, regional and global tiers; events; NPC lives; markets; factions | All world and system layers | Opportunities, quests, change |
| **AI authority contract** *(new)* | What the AI may read, propose and narrate; validation; regeneration safety | All systems | Presentation |
| **Interface** | Maps, sheets, combat, journal, contracts, codex | All systems | Player |

### 3.3 The critical dependency chain

The chain that blocks the most other work:

```
Simulation grammar ──► Metaphysics (mana, futures) ──► Magic grammar ──► Law of Exchange
        │                        │                          │
        ▼                        ▼                          ▼
  Resolution model ──► Attributes & skills ──► Combat ──► Trials of Ascension (need "qualifying encounter")
        │
        ▼
   Time model ──► Calendar, aging, simulation tick, exchange durations
```

Three items in this chain are not named in the directive, yet everything waits on them: the **simulation grammar**, the **resolution model** (how success and failure are decided) and the **time model**. See Section 5.

---

## 4. Contradictions and potential problems

Each has a suggested resolution. None is approved.

### 4.1 Future selves vs. an unwritten destiny
**Tension:** Borrowing from "already-existing authored possible futures" suggests the future is pre-written, while the game's identity is that the player is not destined and fate is open.
**Suggested resolution:** Futures are *possibilities*, not destinies. A future self exists only as long as the present character could still become them. Borrowing draws on a possibility and can wear it down. This makes the cost of borrowing thematic and turns the title into the metaphysical premise (Section 11).

### 4.2 Borrowing from a future the player has made impossible
**Problem:** Can a 40-year-old merchant who never trained borrow from "future grandmaster swordsman"? Can a player borrow from a future that their own bargain has closed?
**Needs:** a rule for which futures are *reachable*, based on age, current skills, traits, conditions and past choices. Reachability also gives the borrowing menu a natural size and stops it growing without limit.

### 4.3 "Futures are authored" vs. an open-ended sandbox
**Problem:** If future selves are hand-written characters, their number is fixed and they can contradict what the player has already done.
**Suggested resolution:** Future selves are *templates* (an archetype, a skill package, a philosophy, a voice), filled in from the player's present state. For example, "you, if you had stayed at the Academy" borrows the player's own name, origin and relationships. This keeps them authored, so content and balance stay controlled, and personal at the same time.

### 4.4 Permanent trial rewards across a whole lifetime
**Problem:** "Permanent +10% mana" repeated over a 60-year life adds up without limit. "Qualifying combat encounter" cannot be defined until there is a difficulty model.
**Needs:** diminishing returns or caps per trial type; trial rewards that grow *breadth* (new options) more often than *height* (bigger numbers); a challenge rating for encounters, so a trial cannot be cleared by fighting rats. That is a combat-design dependency.

### 4.5 Enforceable bargains vs. save, undo and regenerate
**Problem:** The directive says accepted exchanges persist "through saving, traveling, sleeping." Yumina players can undo turns, regenerate replies, revert to an earlier message and restore checkpoints, and reverting restores the game state of that moment (verified; see Section 7). A player can therefore accept a bargain, see the outcome, and undo it.
**Options:**
- (a) Accept it. It is a single-player game, and reloading is the player's choice.
- (b) Put the exchange log in a record that reverting does not roll back. Yumina has player-level persistent variables (`persist: "player"`) that survive revert, undo and regenerate (verified). Their exact behavior with in-run game state needs testing.
- (c) Offer an optional "Unwritten" ironman mode.
This decision matters for the Law of Exchange and for the whole save model. → **Q-0012**

### 4.6 Free spell construction vs. no AI invention of powers
**Tension:** Players should "develop original techniques" while the AI must not invent abilities.
**Resolution (strongly recommended):** Spell construction is a closed **grammar**: a finite set of sources, principles, control methods, manifestations and modifiers, each with defined numbers. Originality comes from combination. The engine computes cost, power, range and instability. The AI only names and describes the result. The design challenge is balance: with N principles and M modifiers, the combinations multiply. The grammar must produce good results by formula, not by hand-tuning every combination.

### 4.7 A consistent physics vs. a mobile 2D text-forward game
**Problem:** "Gravity, momentum, collisions, fluids, electricity…" read like a physics engine, but the directive also says a rule-based simulation may be better.
**Recommendation:** A **property-and-state interaction system** (a "simulation grammar"). Materials and places carry properties (flammable, conductive, wet, hot, dense). Effects are verbs (heat, chill, push, wet, ignite, charge). A small rule table produces outcomes: heat + water → steam; steam reduces visibility; wind disperses steam. This is how Caves of Qud and Divinity: Original Sin achieve systemic behavior without a physics engine. It is cheap to compute, deterministic, explainable to the player and works on a phone.

### 4.8 Content volume vs. one director who does not code
**Problem:** 5 continents, 12–20 civilizations, 6–10 races, thousands of years of history, full bestiaries, cuisines and clothing for each culture. Authored by hand at the depth described, that is several studio-years of writing.
**Needs a decision nobody has made yet: authored versus generated canon.** Options:
- (a) Fully authored world, released region by region.
- (b) **Layered canon:** a hand-authored skeleton (cosmology, continents, major civilizations, key history) with detail filled in by generators that follow the rules, then reviewed and frozen into canon.
- (c) A procedurally generated world per playthrough, as in Dwarf Fortress or Caves of Qud's history generation.
Option (b) is recommended. Option (c) changes the product a great deal and should be ruled in or out early. → **Q-0001**

### 4.9 Childhood gameplay
**Problems:** (1) Childhood is where the player has least agency, yet it comes first. (2) Combat, bargains and danger involving child characters raise content and rating questions on Yumina and on store platforms. (3) Long childhood play delays the core loop.
**Options:** a compressed playable prologue in which choices set starting traits and skills (as in Sir Brante or Exocolonist); a full childhood stage; or starting in adolescence with childhood shown as backstory choices. → **Q-0005**

### 4.10 AI authority vs. Yumina's default model
**Problem:** By default a Yumina card lets the narrator AI change variables by writing bracket directives in its reply (`[health: -15]`). That is exactly the authority the directive denies the AI.
**Resolution (verified as possible):** Every mechanical variable is marked `aiAccess: "read"` (the AI sees it, its writes are dropped) or `"none"`. All changes go through deterministic code in the card interface or through rule behaviors. Where the AI must *judge* something (did this persuasion land?), it answers through a declared extra AI whose answers are typed and clamped (`callAi`, with numbers held within min and max, and choices limited to the declared options), and the engine decides what that means. See Section 7.

### 4.11 Regeneration duplicating rewards
**Problem:** If a reward is granted *by* a narrated reply, regenerating that reply can grant it again or change it.
**Resolution:** The order is always **act → resolve → commit → narrate**. The engine resolves and saves the outcome *before* the AI writes about it. Regenerating then only rewrites the prose. Every reward carries an ID so it cannot be applied twice. This becomes a binding rule in the AI authority contract.

### 4.12 Time
**Problem:** Detailed encounters (seconds), daily life (hours), training and travel (weeks), institutions and history (years) all need to fit in one game. A chat-turn game has no natural clock.
**Needs:** an explicit **time model**. Time advances only through engine actions, never through narration. Activities have durations. Long activities are simulated in summary. The world simulation catches up in bulk when time skips. → **Q-0003**

### 4.13 Death of the player character
**Problem:** Lifetime play, aging, dangerous combat and "legacy beyond their lifetime" are all in the directive, but what happens when the character dies is not.
**Options:** game over; play continues as an heir, apprentice or successor (Crusader Kings, Wildermyth); death cheated through exchanges at a cost; or a mix. This affects legacy, institutions, family systems and the exchange system ("borrowing from a future that ends in death"). → **Q-0006**

### 4.14 Player knowledge vs. character knowledge
**Problem:** "Knowledge is power" breaks if a player reads the laws of magic on a wiki and uses them at once.
**Resolution:** Knowledge is a character property. A principle cannot be used, and a recipe cannot be attempted, until the *character* has learned or discovered it. Player insight still helps, for example in knowing where to look. This is a core reason for a separate Knowledge system.

### 4.15 Simulation while the player is away
**Problem:** "The world continues developing independently" can mean in real time while the game is closed, or in game time while the player plays.
**Finding:** Nothing in Yumina's documentation describes single-player game logic running on a server schedule while the player is offline. Card code runs in the player's browser. **Recommendation:** the world advances with *game* time. It catches up during time skips (sleep, travel, training) in bulk calculations, as in Kenshi or Mount & Blade. This is better design anyway: the player is never punished for closing the app.

### 4.16 AI cost per turn
**Problem:** On Yumina, each AI call is paid by the player (in Yumina's "mushies"), and the documentation warns that every extra AI means another paid call per turn. A world simulation run by AI calls would cost players money on every action.
**Resolution:** All simulation is deterministic code, which is free to run. AI calls are spent on what only the AI can do: dialogue, description and judgment calls. The AI budget per turn is a design constraint from the start.

### 4.17 Commercial future vs. platform dependence
**Problem:** Game logic written directly against Yumina's interface API cannot easily leave Yumina.
**Resolution:** Keep the rules engine as a pure, platform-free TypeScript module. Yumina's own engine package is licensed Apache-2.0 and can be bundled in a closed-source game (verified). The Yumina server and app are AGPL-3.0 and "Yumina" is a trademark. See Section 7.4.

### 4.18 Inspirations and originality
The named inspirations are mechanical references, and game mechanics are generally not protected by copyright while names, text and art are. Risks to watch: borrowing terms such as "boon", "Chaos" or "Devil's Bargain", recognizable presentation, and the working title itself. "The Unwritten Age" should get a trademark and store search before any commercial use. → Originality register.

### 4.19 "No class" vs. readable builds
Players need to understand what they are building. **Resolution:** titles and recognitions that the game derives from skills, knowledge, deeds and affiliations ("Spellblade," "Magical Physician"), with optional benefits. They describe the character after the fact and can also give players something to aim for.

---

## 5. Order of foundational decisions

Decisions are grouped in *gates*. A gate's decisions should be made before work that depends on them goes deep. Inside a gate, the order is flexible.

### Gate 0 — Product frame (short; decides the shape of everything)
| # | Decision | Why first |
|---|---|---|
| Q-0001 | Authored vs. layered vs. procedural world | Sets the scale of all worldbuilding |
| Q-0002 | Core loop: what the player does minute to minute, session to session, year to year | Every system has to serve it |
| Q-0003 | Time model: units, scales, what advances time | Exchange durations, aging, simulation, calendar |
| Q-0004 | Resolution model: dice, deterministic, or mixed; how numbers scale | Attributes, skills, combat and trials are written in it |
| Q-0012 | Save, undo and ironman policy | The Law of Exchange is only meaningful under a known policy |
| Q-0013 | Content rating and tone | Childhood, violence, bargains; publishing on Yumina and app stores |

### Gate 1 — Volume I foundations
Simulation grammar → physical laws (as grammar rules) → mana and metaphysics → time and futures → life, death and the body.

### Gate 2 — Core systems specified against the foundations
Character progression and knowledge → magic grammar → Law of Exchange → combat → items and materials.

### Gate 3 — World, at the scale of the first prototype region
Geography of one region (with a continental sketch) → its ecology → one or two cultures → local history and one ruin.

### Gate 4 — Living world and growth
Economy → social systems and law → world simulation tiers → institutions (first a workshop or company).

### Gate 5 — The wider world
Remaining continents, civilizations, races, languages, religions and deep history, added region by region.

Worldbuilding (Gates 3 and 5) and systems (Gates 2 and 4) run alternately, not strictly one after the other. Each region is built to the rules, and each rule is tested in a region.

---

## 6. Documentation and version-control method

Full conventions: [`00-governance/conventions.md`](../00-governance/conventions.md). In short:

- **Git and Markdown.** Everything is versioned, readable on GitHub and on a phone, and every change is attributable and reversible.
- **Status labels** from `idea` to `tested`, plus `rejected` and `superseded`, on every document and every section where needed.
- **Ground truth vs. belief** marked in all world documents.
- **Decision log** (`DEC-####`) and **open-questions register** (`Q-####`). Nothing is "decided" unless it is in the log.
- **One branch per design session.** You review the changes together and merging is the approval.
- **Rules once, catalogs as data.** System documents define the rules and the schema; `data/` holds instances.
- **Every system document ends with Interactions and Open questions** and separates Long-term vision from First-prototype scope.
- **Glossary first.** Every coined term goes into the glossary the moment it is proposed, marked proposal.

Working rhythm suggested for each session: (1) I bring a short brief with the questions, options and their effects; (2) you decide or ask for changes; (3) I write the agreed result into the documents on a session branch; (4) you review it; (5) it is merged and logged.

---

## 7. Feasibility on Yumina

Checked against the Yumina documentation in this repository (`docs/world-spec/`, `docs/creator/`, `packages/games/`, `packages/engine/`) on 2026-12-15. "Verified" means documented. It does not yet mean tested in a build. Before Phase VI, each critical item should get a small test card.

### 7.1 Capability table

| Need | Finding | Status |
|---|---|---|
| Persistent variables | Variables of type number, string, boolean and JSON (objects and arrays, with nested updates), saved per playthrough | **Verified** |
| Player-level persistence | `persist: "player"` keeps a value across playthroughs, and through undo, regenerating and loading older saves | **Verified** |
| Structured game state | JSON variables with dot-path updates; computed variables (`formula`) | **Verified**; size limit **not documented** |
| Keeping the AI from changing mechanics | Per variable, `aiAccess: "read"` drops the AI's writes, `"none"` hides it | **Verified** |
| Deterministic rules | Behaviors with triggers (thresholds, turn counts, interface actions), conditions and actions; formulas | **Verified**, but too limited for full systems. The real logic belongs in card code |
| Custom interface | The card's interface is a set of React/TSX files in a sandbox, with full access to state, chat, AI and audio | **Verified** |
| Custom JavaScript | TypeScript and JavaScript files that import each other. "`React` and `useYumina` are already there; **nothing else is installed**" | **Verified**: no outside libraries (no PixiJS, no map libraries). Everything is hand-written or bundled into the files |
| Code size | Import of up to 300 files at 1 MB each | **Verified** for import; a total limit is **not documented** |
| Map rendering | Possible with SVG, Canvas or DOM inside React | **Plausible**; phone performance **untested** |
| Turn-based combat | Can be written in card code as pure functions over state | **Plausible**; needs a test |
| AI-judged outcomes with checks | Declared extra AIs called by name (`callAi`) that return typed fields; numbers held within min and max, choices limited to declared options | **Verified** |
| Raw AI calls | `ai.complete` with JSON-schema output (strict schemas only through some providers) | **Verified**, with caveats |
| Saving and loading | Sessions, named checkpoints, revert, branching; messages carry a state snapshot used by revert and branching | **Verified** |
| Preventing undo for bargains | No documented setting that lets a card turn off undo or revert | **Not found** → Q-0012 |
| Large datasets | Lore entries matched by keywords; data can be shipped as code files; card storage `storage.get/set` (strings) and session cloud JSON | **Verified** as features; limits **not documented** |
| NPC and world simulation | Must be card code running in the player's browser; there is no documented single-player server schedule | **Plausible** in game time; **not** in real time |
| Deterministic server-side rules | A server-judged, sandboxed rules file exists, but only for multiplayer rooms (state under 1 MB, 250 ms per call) | **Verified for multiplayer only**; not the single-player path |
| Mobile and iPhone | Yumina has phone layouts (covers, "on a phone: More → Interface code") | Platform **verified**; our performance **untested** |
| Assets | Backgrounds, scene images, audio tracks, image and voice generation billed to the creator | **Verified**; storage limits **not documented** |
| Outside services | The interface runs in a sandboxed frame | Outbound requests **unverified**; assume none |
| Earning money | Tips (the creator keeps 80%) and club subscriptions; payouts via PayPal or Stripe | **Verified**. Selling a card for a fixed price was **not found** |
| AI cost | Players pay for AI calls with Yumina credits; each extra AI is an extra paid call | **Verified** → design constraint 4.16 |
| Rights | Creators choose whether others may copy the card; publishing is reviewed; cards are rated Limited or Limitless | **Verified** as features. Terms of service on content ownership **not yet reviewed** → Q-0014 |
| Portability | The Yumina engine package is Apache-2.0 and can be bundled in a closed-source game; the server and app are AGPL-3.0; the Yumina name and logo are trademarks | **Verified** |

### 7.2 What this means

Yumina can host the game **as a custom-interface card whose own TypeScript code is the rules engine**, with the AI limited to narration and checked judgments. It cannot host it as an ordinary AI-chat card with variables. That matches the directive's intent.

Hard constraints to design around:

1. **No outside libraries.** All rendering (maps, combat grid) is our own code. A simple, readable 2D style is therefore the realistic choice: tiles, icons and illustrated backgrounds rather than animated sprite scenes.
2. **The simulation runs on the player's device, in game time.** It must stay cheap: summary simulation for distant regions, as the directive already proposes.
3. **The player pays for every AI call.** Narration should be optional or short in routine play, and nothing mechanical should need an AI call.
4. **Undo and revert exist.** The exchange system needs an explicit policy (4.5).

### 7.3 Unknowns to test before Phase VI (small test cards)
1. Largest practical JSON state, and save speed on an iPhone.
2. Render speed of an SVG or Canvas map with about 2,000 tiles on a mid-range phone.
3. Whether `persist: "player"` can hold an exchange ledger that survives revert within one playthrough without breaking it.
4. Whether the interface can send outbound network requests (affects telemetry and any outside services).
5. Total code size per card, and load time.
6. The terms of service on ownership of card content and assets (legal reading, not a test).

### 7.4 Recommended architecture (for later, stated now because it shapes design)

```
┌─────────────── platform-free core (pure TypeScript) ───────────────┐
│  rules · simulation · progression · magic grammar · exchange ledger │
│  seeded random numbers · data catalogs · save format with versions │
└──────────────────────────────┬──────────────────────────────────────┘
          ┌────────────────────┴────────────────────┐
   Yumina adapter                              Standalone adapter (later)
   (useYumina: state, callAi,                  (own save files, own AI service,
    checkpoints, card UI)                       desktop / mobile build)
```

The same core runs in both. Only the adapter changes. This keeps the commercial option open without slowing the Yumina version down. A Yumina-specific shortcut never goes into the core.

---

## 8. The full vision and the smallest meaningful prototype

### 8.1 What the full vision is
Five continents, many civilizations, full lifetimes, institutions up to nations, a three-tier living world, and the complete magic and exchange systems. That is a multi-year project. It is buildable only in stages, and only if each stage is fun on its own.

### 8.2 Prototypes that come before the playable slice
Quick and cheap tests of the riskiest ideas, run as paper rules, spreadsheets or a bare test card with no art:

| Prototype | Question it answers |
|---|---|
| **P0-a Exchange table** | Are borrowing, trials and bargains tempting, understandable and fair? Played as a card game with written contracts |
| **P0-b Spell grammar sheet** | Does combining principles produce interesting, balanced spells? A spreadsheet that computes cost and effect |
| **P0-c Combat sketch** | Is a small grid with stamina, positioning and injuries interesting in 5–10 turns on a phone? |
| **P0-d Time and simulation spreadsheet** | Does one season of a valley's economy react sensibly to a bad harvest? |

### 8.3 The first playable slice — working name "The First Year"
**Goal:** prove that all five pillars and all three exchanges work *together* in one small place, under the AI authority contract, on a phone.

| Area | In the slice | Not in the slice |
|---|---|---|
| Place | One region: a valley town, its farms, a forest, a river crossing, one ruin with a sealed lower level | Other regions, sea travel, world map beyond a sketch |
| Time | About one in-game year; days with time slots; seasons | Decades, aging past one life stage |
| Life stage | Start around 15–16 with a short prologue that sets origin and early traits (pending Q-0005) | Playable childhood, old age, succession |
| Character | About 8 attributes, about 10 skills, 4 knowledge disciplines, a few traits, conditions | Full lists |
| Magic | 3–4 principles, the full spell grammar on a small set, research to discover 1 principle in the ruin | Most disciplines, enchanting depth |
| Exchange | 2–3 reachable future selves, 2 trials, a few binding bargains (one at the ruin) | Combined exchanges, NPC exchanges |
| Combat | Small grid, 3–5 enemy types, injuries, retreat, talking or sneaking past | Large battles, mounts |
| Items | Material framework with about 8 materials, about 40 items, basic crafting at one workshop | Full catalog |
| Economy | One market with supply-driven prices, wages, 2–3 professions | Banking, regional trade |
| Institution | Optional: run a small workshop (staff, money, reputation) | Guilds, academies, settlements |
| Living world | About 15 named NPCs with schedules and relationships; one regional event (bad harvest or bandits) | Global events, wars |
| AI | Narrator for description and dialogue; 1–2 checked judges (persuasion, NPC intent) | Many speaking AIs |

**Success test:** players can describe what kind of person their character became after one year and why; they accepted at least one exchange and felt its cost; they discovered something in the ruin that changed what they could do; the regional event created a situation that nobody scripted.

### 8.4 Release ladder (provisional)
Slice "The First Year" → **Early Life** (more of the region, adolescence to early adulthood, first institution) → **The Region** (several settlements, factions, the full regional simulation) → **The Continent** → later continents and the standalone version.

---

## 9. Preservation of the pillars and exchanges

| Element | Long-term form | Minimum form in the first slice |
|---|---|---|
| **I The Unwritten Path** | Lifelong growth across all layers, derived titles | Skills, knowledge and traits from what you did this year; first derived title |
| **II The Laws of Creation** | Full principle grammar, research, teaching | 3–4 principles, the full grammar, one principle discovered |
| **III The Price of Ascension** | Many paths to power, none mandatory | Training, research, an artifact, and exchanges, all viable |
| **IV The Age of Founders** | Businesses up to nations | A workshop (optional in the slice) |
| **V The World Beneath** | Continents of ruins, languages, lost principles | One ruin, one inscription, one lost principle |
| **A Temporal Borrowing** | Many reachable futures, wide range of costs | 2–3 futures, disclosed costs, enforced after expiry |
| **B Trials of Ascension** | Lifelong, capped, anti-farm | 2 trials with challenge-rated conditions |
| **C Binding Bargains** | Situational offers across all systems | Offers at key moments (the ruin, a hard fight) |

Rule for all future scope cuts: **a pillar can shrink, but it is never removed from a release.**

---

## 10. Missing mechanics and design areas

Not addressed in the directive, or only in passing. Grouped by importance.

**Must be decided early**
1. **Core loop and session shape.** What one 10-minute phone session looks like.
2. **Resolution model.** Dice, cards, deterministic thresholds, or a mix; how skill and luck combine; how numbers grow over a lifetime without inflating.
3. **Time model** (4.12) and **save policy** (4.5).
4. **Authored vs. generated world** (4.8).
5. **Death and succession** (4.13).
6. **Difficulty and challenge rating.** Needed by trials, the economy and encounter design.
7. **Knowledge model.** How a character learns things; uncertain or false knowledge; rumors; what "discovering a principle" means mechanically.

**Needed for the systems to connect**
8. **Information spread.** How news, reputation and secrets travel (a bargain that "reveals your identity" needs this).
9. **Law and crime.** Each polity's laws, witnesses, bounties and courts.
10. **Social relationships in depth.** Friendship, rivalry, romance, marriage, children, mentors and apprentices; teaching skills to NPCs, which the directive implies with "teach their discoveries."
11. **Companions and parties.** Do NPCs travel and fight with the player? Who controls them?
12. **Travel and logistics.** Routes, supplies, travel time, encounters on the road, mounts and vehicles.
13. **Housing and property.** Where the player lives; storage; owning land.
14. **Health and medicine.** Injury healing, disease spread, medical skill. The directive names physicians but not the model.
15. **Opportunity generation.** How the simulation turns into things to do (contracts, rumors, requests), as the directive's "severe winter" example shows. This is the bridge between the simulation and the player.
16. **NPC access to exchanges.** Rules for NPCs who borrow or make bargains, and how the player can notice it.

**Production and platform**
17. **AI authority contract** as a formal document (4.10, 4.11).
18. **Data model and content schema** so catalogs can grow without code changes.
19. **Onboarding.** Teaching a deep game on a phone without a wall of text.
20. **Accessibility and localization.** Yumina already offers translated versions of a card; text must be written to allow it.
21. **Audio direction.**
22. **Telemetry and playtesting** (whether the card can report anything; see 7.3).
23. **Monetization model** on Yumina (tips, club) and later standalone (price, expansions), and who pays for AI in each.
24. **Content pipeline.** How a non-coding director adds a creature or an item: a form, a spreadsheet, or a validated data file.
25. **Modding** (later): whether the data catalogs are opened up.

---

## 11. Proposed first design session

### 11.1 Recommendation: begin with Volume I, but start with its grammar

Your preference, Volume I — The Fundamental Laws of Reality, is the right place to start. I recommend one change of order *inside* it, for this reason:

> A law of reality is only useful to this game if the engine can apply it. "Fire spreads to dry wood" written as lore is a fact; written as a rule ("ignite + flammable material + dry → burning state, spreads to adjacent flammable at rate X per time unit") it is something the game can play.

So Session 1 first sets the **form** in which every law will be written (the simulation grammar) and the four Gate 0 decisions that the laws depend on. It then answers the metaphysical questions with the most influence (mana and the nature of futures). The detailed physical laws follow in Session 2, written directly in that form.

This keeps your order: Volume I comes first and the metaphysics are central. It prevents a common failure in ambitious projects: a large, beautiful lore bible that the game cannot use.

### 11.2 Session 1 agenda — "The Rules of the Rules"

**Part A — Product frame (quick decisions, about 6 questions)**
Q-0001 world authorship · Q-0002 core loop · Q-0003 time model · Q-0004 resolution model · Q-0012 save policy · Q-0013 tone and rating. For each, I bring 2–4 options with their effects on gameplay, worldbuilding, technical feasibility, balancing and long-term development.

**Part B — The simulation grammar**
How the world is represented: quantities (mass, temperature, energy), tags (flammable, conductive, living), states (wet, burning, frozen), verbs (heat, push, bind), interaction rules, and the scales of space and time. Output: the grammar specification and about 20 sample interactions in it.

**Part C — The metaphysical core**
Three questions with the most dependents:

1. **What is mana?** Options to discuss:
   - *Ambient field*: mana is part of the environment, uneven across the world, and it shapes geography, ecology and politics ("mana-rich lands").
   - *Inner energy*: mana is produced by living bodies, which ties it to biology, health and aging.
   - *Two stages*: drawn from the world and refined by the body. It connects magic to both geography and training. This is my provisional recommendation.
2. **What are the futures?** Options to discuss:
   - *Possibility field*: futures are real but unrealized potentials that exist only while they remain reachable. Borrowing draws on them and can wear them down.
   - *Echoes*: future selves exist in a timeless layer as complete beings who can be bargained with. This is more dramatic and harder to keep consistent.
   - *Misread phenomenon*: "future selves" are something else (an entity, a mirror of the soul) that the world *believes* is the future. This fits the ground truth vs. belief rule.
3. **Why is this age "unwritten"?** A proposed premise for discussion only: in earlier ages, the future was fixed and could be read (prophecy worked, destinies held). Some event, still unknown to the people of the world, broke that. The present age is the first in which no one's story is decided. Borrowing from possible futures became possible because the future stopped being single. If adopted, this one idea connects the title, the class-less design, the absence of a chosen one, temporal borrowing, lost history (Pillar V) and a long-term mystery the player can uncover.

**Part D — Close the session**
Record decisions (DEC-0001…), update the open questions, and set the Session 2 agenda: physical laws in the grammar, then life and death, then time in detail.

### 11.3 What I need from you to begin
Nothing more than your go-ahead. If you prefer, you can answer the Part A questions in advance; my recommended defaults are in `00-governance/open-questions.md`.
