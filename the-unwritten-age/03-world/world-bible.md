---
id: WLD-BIBLE
title: World bible
status: decision (delegated)
version: 1.0
depends_on: [FND-META, FND-TIME, FND-LIFE, FND-SIM, FND-PHYS]
affects: [WLD-GEO, WLD-HIST, WLD-RACES, WLD-CIV, WLD-LANG, WLD-ECOLOGY]
---

# World bible

**Scope:** the hub for volume 03. The world at a glance, the canon tiers, the calendar, a one-page summary, an index of canonical names, and links to the six detailed documents. Each rule is written in one place; this page summarises and points.

## 1. Canon tiers

World documents follow DEC-0001.

| Layer | What | Where it is written | Can play change it? |
|---|---|---|---|
| 1. Fundamental canon | Laws of reality | `02-foundations/` | No. Always rediscoverable by experiment |
| 2. Established world | Geography, peoples, states, history **as of 812 UA** | This volume | The past, never. The present state, yes, from the first day |
| 3. Variable content | Minor people, interiors, resource spots, populations | Generated within the rules of this volume | Differs between playthroughs |
| 4. Emergent history | What happens after the start | The simulation and its chronicle | It is the play |

Notation: `GT:` is ground truth. `BELIEF (holder):` is what someone in the world thinks (`00-governance/conventions.md`). Numbers marked placeholder or illustrative are not canon.

## 2. The world at a glance

- **One planet**, Earth-like in gravity, air, water and seasons. One moon, the Tally.
- **Five continents:** Sundrel (the starting continent), Kheshan, Vorhald, Maruen, Oumar.
- **Seven intelligent peoples:** humans, Oshen, Sett, Tirrik, Ummet, Vorren, Vesh. None is a culture; each lives in several states.
- **Fifteen major civilizations,** five of them on Sundrel.
- **The centre of Sundrel is dead.** The Written Lands are the heartland of the Ivathi, who fixed outcomes for ever by Inscription and spent their country's possibility doing it. Their fall, the Closing, ended 812 years ago.
- **The present age is named for an oath:** "Let the age be unwritten." Most people keep it. Some think it was a mistake.
- **The game starts in 812 UA** in the Sallow Vale, a temperate river valley in west Sundrel, at the market town of Hollin, beside the marsh called the Greyfen, under which lies a sealed Ivathi ruin.

### 2.1 What the planet is called

GT: the planet has no name of its own. Each language family has one.

| Speakers | Name | Sense |
|---|---|---|
| Classical Ivathi; scholars everywhere | **Ennoth** | "the whole account". The name used in these documents |
| Varran (Weirland) | **the Round** | Everyday speech; "Ennoth" in learned use |
| Vessarine | **Ennaude** | From Ennoth |
| Kheld | **Dar-Ukhet** | "under one sky" |
| Qen | **Zhen-Hur** | "the ten directions" |
| Maruenic | **Saloa-ne** | "all the shores" |
| Haldic (Vorhald) | **Alhald** | "all-land" |
| Canopy tongues (Oumar) | **Uume** | "what holds the roots" |

## 3. Calendar

Placeholder calendar (the structure is fixed by the prototype; the names are set here).

- A year has **12 months of 30 days**. A day has 24 hours. A month is one cycle of the Tally.
- Each month has five **sixdays**. In the Western Vales the sixth day is market day.
- The year begins at the spring equinox, on **1 Icebreak**. The era counts from the Oath of Carrow: 1 Icebreak, 1 UA.
- Years before that are counted backwards as **BU** ("before the Unwritten Age"). There is no year zero: 1 BU is followed by 1 UA.
- Dates are written `14 Fenbloom 812 UA`.

| # | Month (Varran) | Season | In the Sallow Vale |
|---|---|---|---|
| 1 | Icebreak | Spring | Thaw, floods, ploughing |
| 2 | Seedfall | Spring | Sowing; lambs |
| 3 | Fenbloom | Spring | The fen in flower; first midges |
| 4 | Longlight | Summer | Longest days; shearing |
| 5 | Haying | Summer | Hay; wool fair |
| 6 | Sheaf | Summer | Grain harvest |
| 7 | Windfall | Autumn | Apples; eels begin to run |
| 8 | Mast | Autumn | Pigs in the woods; eel fair |
| 9 | Smoke | Autumn | Slaughter, smoking, salting |
| 10 | Rime | Winter | First hard frosts |
| 11 | Deepnight | Winter | Longest nights |
| 12 | Hollow | Winter | The lean month; stores run low |

Other cultures name the months differently and some begin the year elsewhere (`languages-and-religions.md`). The engine uses month numbers.

## 4. One-page summary

**The laws.** Reality has two halves: the Written (what has happened, fixed) and the Unwritten (what may still happen, real). Mana is unspent possibility. Magic chooses an outcome and pays for its unlikelihood. Possibility is conserved: to gain beyond your means you give something up, by one of three exchanges. No one is chosen. Everyone dies. The dead leave a Trace that can be read and, for a price, moved. (`02-foundations/`)

**The land.** Sundrel is wet and green in the west, where rivers run from the Kelder Range to the Grey Main; cold in the northern Fells; warm on the Lantern Coast; grass on the eastern plateau, the Ushet. In the middle is a country where nothing moves, ringed by a grey margin called the Pale. The great river that fed it now stops at its edge and has drowned the land to the north. (`geography.md`)

**The past.** Before the Ivathi, cairn-building peoples kept rites at places where mana runs dense. About 2,350 years before the Oath a measurer in the river league of Ivath learned to fix an outcome for good. For two thousand years the Ivathi Inscribed walls, harvests, bridges and bloodlines, and taxed their provinces in mana to pay for it. Their heartland thinned. To save it they fixed one thing more, and the heartland stopped. The survivors walked out over fourteen years and swore the Oath on a bridge that cannot fall. Then they burned most of what the Ivathi had written down. (`history.md`)

**The peoples.** Humans are everywhere. Oshen begin life in water and keep to rivers and fens. Sett are a lineage the Ivathi Inscribed to endure dead ground: long-lived, exact, slow to change. Tirrik are light gliders from the southern canopies. Ummet are large grazers who can march on grass. Vorren sleep through the deep of winter and wake full. Vesh are born of generations lived at Thresholds: overfull of mana and short of control. (`races.md`)

**The powers of Sundrel in 812 UA.**

| Power | Seat | In one line |
|---|---|---|
| The Weirland Compact | Lodden (Tally House) | A league of river valleys run by moots; treats mana as common land |
| The Kingdom of Vessary | Selvaine (throne), Aldeny (Chancery) | A crown that cannot be lost, sitting on dead ground, governed by its Chancellor |
| The Stewardry of Ilethen | Ilethen | A church-state on the edge of the Pale that wants the Ivathi record back |
| The Lantern League | Tamsel | Five trading cities that draw mana from the sea and sell it |
| The Kheld Hosts | No fixed seat | Herding camps of the eastern grass who came from Kheshan five centuries ago |

**What people believe.** The Keeping teaches that a true Record of all things was lost at the Closing and must be restored. The Oath teaches that no one may fix tomorrow. The Breath teaches that mana is lent by the divine and returned at death. The Long Grass teaches that land and people must keep moving. The Petition worships particular Unbegun; the Quenchers hunt them. Each is partly right. (`languages-and-religions.md`)

**What lives there.** Ambient mana shapes life as rain does. Wisp-midges glow where it is dense; settlewort grows where it is thin; storehorn stags hold it in their antlers. The marsh has its eels and its mudjaws, the wood its mastswine and bristle bears, the old mines their shalebacks. The dead that walk are Traces moved by someone else's mana, and they cannot learn. (`ecology-and-bestiary.md`)

**What is about to happen.** Nothing is scripted. The starting state contains pressures the simulation can turn into events: the Sallowmouth toll award expires in 816 UA; Ilethen's Lectors are searching the west for Ivathi sites, and the Greyfen is on their list; the Greyfen itself is rising; revivalist scholars in Tamsel are publishing; the Kheld and Ilethen dispute the staked border; Vessary's Chancellorship is an office many want.

## 5. The documents of this volume

| Document | ID | Contents |
|---|---|---|
| [`geography.md`](geography.md) | WLD-GEO | Planet, continents, climate, mana distribution, Sundrel, the Sallow Vale, map layers |
| [`history.md`](history.md) | WLD-HIST | Timeline from prehistory to 812 UA; the Ivathi; the Closing; carriers of historical fact |
| [`races.md`](races.md) | WLD-RACES | The seven peoples: origin, body, stages of life, abilities, mana tendencies |
| [`civilizations-and-cultures.md`](civilizations-and-cultures.md) | WLD-CIV | Fifteen civilizations; the five of Sundrel in depth; offices and succession |
| [`languages-and-religions.md`](languages-and-religions.md) | WLD-LANG | Language families, naming rules, scripts, religions and philosophies as beliefs |
| [`ecology-and-bestiary.md`](ecology-and-bestiary.md) | WLD-ECOLOGY | Biomes, food chains, mana and life, 24 species entries |

## 6. Index of canonical names

Spelling here is canonical. New names follow the rules in `languages-and-religions.md` section 2.

| Kind | Names |
|---|---|
| Planet, moon | Ennoth; the Tally |
| Continents | Sundrel (Classical Ivathi: Anuvath), Kheshan, Vorhald, Maruen, Oumar |
| Seas | Grey Main, Rime Sea, Khesh Narrows, Lantern Sea, Green Deep, Long Calm |
| Regions of Sundrel | Western Vales, the Fells, Kelder Range, Vessary lowlands, Paleward Marks, the Pale, the Written Lands, Drowned March (the Backwater), the Longwood, the Ushet, Lantern Coast, Cinderlands |
| Rivers of Sundrel | Brenn, Sallow, Lodd, Tarrow, Vess, Veth, Carr, Iven, Newcut |
| Starting region | Sallow Vale, Hollin, the Greyfen, the Linn, Sevrin Drain, Withy End, the Standing Pool, the Sunk Hall (Ledger-house of Sevrin), Thornwick, the Hangerwood, Ansel's Weir, Carn Top, Scarhead, Low Harrow (the Quenched Hundred), Tolbridge, Sallowmouth, Minder's Pass, the Ledger Road |
| Peoples | Humans, Oshen, Sett, Tirrik, Ummet, Vorren, Vesh |
| Civilizations of Sundrel | Weirland Compact, Kingdom of Vessary, Stewardry of Ilethen, Lantern League, Kheld Hosts, the Fellholds |
| Civilizations elsewhere | Qen Mandate, Salt Road Cities, Ounh Sanctuaries (Kheshan); Rime Kindreds, Ember Synod (Vorhald); Tide Courts, Reef Freeholds (Maruen); Canopy Concord, Far Lantern (Oumar) |
| Languages | Classical Ivathi, Ilethi, Vessarine, Lamptongue, Varran, Fell-speech, Kheld, Qen, Salt-speech, Court Maruen, Reef patter, Rime-speech, Ember-speech, the Canopy tongues, ripple-sign |
| Religions and schools | The Keeping (First Reading, Second Reading), the Oath, the Breath, the Long Grass, the Petition, the Quenching, the Ember Teaching, the Tide-Reckoning, the Mandate of Measures; Revivalism (the Second Hand), the Measurers, the Fallow Doctrine |
| History | The Cairn-builders, the League of Ivath, the First Fixing, the Fixed Order, the Ivathi Ordinance, the Ground Levy, the Thinning, the Last Fixing, the Closing, the Walk, the Oath of Carrow, the Unbinding, the Scatter, the Kheld Crossing, the Grass Wars, the Grey Cough, the Removal, the Charter War, the War of the Two Readings, the Sallowmouth Award, the Year Without Fenbloom, the Recovery |
| Months | Icebreak, Seedfall, Fenbloom, Longlight, Haying, Sheaf, Windfall, Mast, Smoke, Rime, Deepnight, Hollow |

## 7. Rules for content written from this volume

1. **Phrase static lore as of 812 UA** (DEC-0019 rule 5). "The Reeve of Hollin is elected each Hollow" is static. Who holds the office is state.
2. **Name offices, not protected people** (rule 2). A named holder in these documents is the holder at the start and is mortal.
3. **Put history in carriers** (rule 3). When content reveals a layer-2 fact, it says which carrier holds it. `history.md` section 6 lists the carriers of the major mysteries.
4. **Give every capability three routes of different kinds** (rule 4).
5. **Keep race and culture apart.** A person has a people, a culture, a language and a faith, and none of them decides the others.
6. **Tone** (DEC-0003): serious and humane. War, plague and grief are here; so are fairs, weddings, apprenticeships and good harvests.
7. **Originality:** no stock fantasy peoples and nothing taken from an existing work. New coined names are checked against the originality register before they become decisions.

## Interactions

- **Foundations:** this volume adds no law of nature. Where a statement here seems to, the foundations document wins and this volume is corrected.
- **Systems:** economy, law, institutions and knowledge systems read the states, offices, goods and carriers defined here.
- **Data:** instances (people, sites, creatures, items) live in data catalogs and take their IDs and names from this volume.
- **Presentation:** art and audio direction take climate, dress, buildings and materials from `geography.md` and `civilizations-and-cultures.md`.

## Open questions

- The fixed start date within 812 UA and whether the player may choose a starting season.
- Whether the six-day week is kept; it is a proposal layered on the placeholder calendar.
- Which coined names must pass a search before they are treated as final (`00-governance/originality-register.md`, section 2).
- Depth of authored detail for the four continents other than Sundrel before any prototype needs them.
