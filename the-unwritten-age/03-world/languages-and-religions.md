---
id: WLD-LANG
title: Languages and religions
status: decision (delegated)
version: 1.0
depends_on: [WLD-HIST, WLD-CIV, FND-META, FND-LIFE]
affects: [SYS-SOCIAL, SYS-KNOW, SYS-LAW, SYS-PROG]
---

# Languages and religions

**Scope:** the languages people speak and write, how names are made, and what people believe: religions and schools of thought as organised beliefs with social power. "GT" marks ground truth from `02-foundations/`. Every belief here is partly right and partly wrong against it. No religion in this world is simply true, and none is a fraud.

## 1. Languages

### 1.1 Families

| Family | Languages | Spoken by | Script |
|---|---|---|---|
| **Ivathic** | Classical Ivathi (dead as speech; liturgical and scholarly); **Ilethi** (Ilethen); **Vessarine** (Vessary; language of law in the west); **Lamptongue** (the League; trade language of every port) | The former Ordinance | Ledger-script, an alphabet of 28 angular letters made for chisel and tally-stick |
| **Vale** | **Varran** (the Western Vales); **Fell-speech** (the Fellholds) | Descendants of the Cairn-builders; heavy Ivathic borrowing in Varran | Written in Ledger-script letters with three added signs; Fell-speech is rarely written |
| **Kheshanic** | **Qen**; **Salt-speech**; **Kheld** | Kheshan and the Ushet | Qen syllabary (brush); Kheld is unwritten by custom |
| **Maruenic** | **Court Maruen**; **Reef patter** | Maruen | Knot-and-shell records; a cursive for trade |
| **Northern** | **Rime-speech**; **Ember-speech** | Vorhald | Runes cut in bone |
| **Canopy** | The Canopy tongues (several, tonal, partly whistled) | Oumar | Song is the record; no script |
| *(signed)* | **Ripple-sign** | Oshen everywhere, under water and above it | None |

### 1.2 Rules of language in play

- A language is a **skill 0–100** (`character-progression.md`). 20: market dealings. 45: native fluency. 60: law, poetry, persuasion without penalty. 80: passes as native in a second language.
- Speaking below 45 gives a penalty on People skills equal to (45 − value) / 3. Below 10, only trade and gesture.
- **Related languages** give partial understanding: within a family, treat the unknown language as half the best known one (Varran 45 gives Fell-speech 22).
- **Literacy is separate** from speech: a script is learned once and applies to every language written in it.
- **Classical Ivathi** cannot be learned by exposure; it needs a teacher or texts. It is the key to the history carriers in `history.md` §6 and is restricted under the Oath. This is a deliberate gate with three routes (a Lector's school, a Sett recitation-master, self-study from a bilingual text such as a boundary stone).
- **Ripple-sign** is silent and works under water; only Oshen sign it fluently (others cap at 30).
- With narration on, the AI may render accents and foreign phrases, but what is *understood* is decided by the engine from the skill value.

### 1.3 Sound and names

Each language has a sound style, a naming custom, ten sample personal names and six place names. New names must follow these patterns. Names in the canon index of `world-bible.md` take precedence.

| Language | Sound | Naming custom | Personal names | Place names |
|---|---|---|---|---|
| **Varran** | Short, one or two syllables; plain consonants; `-en`, `-el`, `-a`, `-in` endings | Given name + trade, place or parent ("Josse Tarn", "Mira of Withy End") | Edda, Josse, Dorn, Mira, Hale, Wynn, Tam, Brenna, Oswin, Kell | Hollin, Lodden, Tolbridge, Thornwick, Withy End, Scarhead |
| **Vessarine** | Longer; soft `v`, `s`, `au`, `-ry`, `-enne` | Title + given name + house ("Ser Aubry Venn") | Aubry, Maurenne, Lisard, Vessane, Corvin, Ysolt, Aubrel, Selvy, Marrec, Odile | Selvaine, Aldeny, Sallowmouth, Carrow, Vessmere, Auberon's Stair |
| **Ilethi** | Open vowels, `th`, `-e`, `-ane`, `-ir` | Given name + "of the" + office or house ("Lector Sione") | Sione, Ilethe, Thessane, Anuvir, Sevath, Maethe, Orane, Tirel, Usethe, Ianir | Ilethen, Anu, Ivath, the Lectory, Thessane's Gate, Orvath |
| **Lamptongue** | Brisk; `-o`, `-a`, `-ello`, doubled consonants | Given name + House ("Pello of House Marrene") | Pello, Varra, Osmo, Cintia, Tamsin, Dello, Marreo, Quira, Ressa, Bruno | Tamsel, Osmere, Pellane, Varro, Cinder Quay, Far Lantern |
| **Kheld** | Hard `kh`, `u`, `-et`, `-ar`, `-ukh` | Given name + camp + host ("Dar of Red Water, Third Host") | Dar, Ukhet, Temar, Sokha, Burukh, Ashet, Khomar, Uliet, Tarkha, Menukh | Ushet, Dar-Ukhet, Red Water, the White Stakes, Long Ford, Khor Well |
| **Fell-speech** | Rough; `rr`, `sk`, `-ag`, `-ulf`, `-hild` | Given name + hold ("Brannag of Scarhead") | Brannag, Skarra, Thorulf, Yrsa, Vorrik, Hallgerd, Uskar, Ragna, Dunnag, Embla | Scarhead, Carn Top, Minder's Pass, Ulfsgarth, the Kelders, Rimewater |
| **Qen** | Short open syllables; `q`, `ts`, `v`; vowel pairs `ao`, `iu`, `uo`; family name first | Family + given ("Vao Sethu") | Aqe, Tsiun, Oru, Neqi, Sethu, Iqa, Luon, Qai, Mevu, Tsao | Qen, Aqu Tsai, Vao Gate, Nine Wells, Oru Ferry, Neq Pass |
| **Canopy** | Whistled tones written with apostrophes and doubled vowels | A song-name of two parts; outsiders use the first | Tii'rik, Ussu, Chii, Ree'ta, Ikki, Suu'li, Tek, Wii'ra, Oko, Lii | High Chorus, Ussu's Bough, Rainhold, the Thousand Steps, Green Deep, Ti'ren |

Sett usually bear Ilethi or Classical names (Anwe, Thessane) whatever language they speak; Oshen have a sign-name and take a spoken name from their neighbours' language.

## 2. Religions and schools

### 2.1 How religion works in the simulation

- A religion is an **institution** (`institutions.md`) plus a **belief table**: claims about the world, duties, prohibitions, rites, and attitudes.
- **Rites are real where they are bindings.** A rite at a Threshold that follows the Law of Exchange works for a believer and for an unbeliever alike. What religions add is *knowledge of working rites* and the social power to forbid or require them. Rites that are not bindings have social and emotional effects only (Spirits, relationships, standing).
- **No religion grants miracles.** GT: there are no gods in the metaphysics. There are the Unbegun, which are not gods though several faiths treat them as saints, devils or neither. A character may believe anything; belief changes what they will do, whom they trust, and how they bear grief.
- **Faith as a need:** observance restores Spirits; breaking one's faith's prohibitions costs Spirits and standing among co-believers. An unbelieving character has other sources (company, work, craft).
- Each religion states what it holds about five things. The table below gives each, and how it stands against ground truth.

### 2.2 The faiths of Sundrel

| Faith | Where | Core teaching | On mana | On death | On the Unbegun | On exchange |
|---|---|---|---|---|---|---|
| **The Oath** | The Compact; widespread in the west | No one shall fix what is to come. Sworn at Carrow, 1 UA. Not a theology: a vow and its keepers | A common; to be spared | The dead should be left to Set; reading Traces only before witnesses | Parties to be dealt with warily, under witness | Lawful if witnessed, for a term, and never "for ever" |
| **The Keeping, First Reading** | Ilethen | A true Record was lost at the Closing; to recover and read it is the work of the age | A trust, to be measured | The Set dead are "entered in the Record"; honoured | Unrecorded things; outside the faith's concern, often feared | Permitted when written down |
| **The Keeping, Second Reading** | The Lantern League | The Record was finished; a new one may be begun, carefully | A resource the Record's makers used well and then badly | As the First Reading | Possible partners | Encouraged; contracts are small Records |
| **The Breath** | Vessary; Vigil-houses everywhere | Mana is breath lent by the divine and returned at death. Endure; tend the sick; waste nothing | Lent; never owned (awkward in Vessary) | The breath returns; the body is ash; vigil for a day and a night | Stray breath that never had a body; to be pitied and not bargained with | Bargains are suspect; Trials are praiseworthy; Borrowing is theft from oneself |
| **The Long Grass** | The Kheld | The land must rest; carry little; what is kept too long spoils | The grass's breath; never to be stored | Sky burial on the open grass | The old ones of a place; guests are polite to hosts | A handshake witnessed by the sky; nothing written |
| **The Petition** | Folk practice in the Vales and Fells | Places have keepers. Ask properly, give properly, and do not be greedy | Whatever the keeper allows | Ancestors linger a day; speak well of them | The keepers themselves | The oldest custom there is: ask at the stone |
| **The Quenching** | An order, not a congregation; the Drowned March, the north | The Unbegun are parasites on the living and must be starved out | A fuel for monsters; drain it if you must | Burn quickly | Enemies | All exchange with the Unbegun is corruption |

Schools of thought rather than faiths: **Revivalism** (the book *The Second Hand*, 794): Inscription can be done safely in small. **The Measurers** (the Quire): what can be measured about mana should be, before anything is believed. **The Fallow Doctrine**: the Compact's law of rationing, treated by many as an article of the Oath.

Faiths elsewhere, in a line each: **the Ember Teaching** (Vorhald: the mountain speaks and the Synod translates); **the Tide-Reckoning** (Maruen: all debts, including to the sea, fall due on a calculable day); **the Mandate of Measures** (Qen: right order is right measurement, and the ruler who measures falsely loses the Mandate).

### 2.3 Against ground truth

| Faith | Right about | Wrong about | Why it matters in play |
|---|---|---|---|
| The Oath | The cause of the Closing; that "for ever" is the danger | That all Ivathi knowledge is poison; it burns what could explain the danger | Protects the land and destroys carriers of history |
| Keeping, First | Records exist and explain the Closing | One whole Record; that reading restores | Preserves carriers; may dig up what should stay sealed |
| Keeping, Second | Inscription is a technique, not a sin | That care changes its price | The likeliest source of a second catastrophe |
| The Breath | Mana and life are bound; waste thins the world | Any lender; that Borrowing is always harmful | Runs the infirmaries; opposes useful and harmful exchange alike |
| The Long Grass | Rest restores ground; stores deplete it | That writing itself is the fault | Best land practice in the world; loses its own history every generation |
| The Petition | The Unbegun are real, local and bargain honestly by their own rules | That they are kindly "keepers"; they are indifferent | Keeps the Trials alive; walks people into bad Bargains |
| The Quenching | Some Unbegun bargains ruin whole communities | That the Unbegun are parasites; that draining land is a cure | Ends real dangers by creating dead ground |

**Design consequence.** A player who learns the ground truth cannot simply join the "correct" side. Each faith protects something real and endangers something real.

### 2.4 The faiths in the Sallow Vale

- **The Oath:** Brother Hale's circuit; an Oath-stone in Hollin market where bargains are witnessed. Sixth-day oaths renewed at dawn.
- **The Breath:** the Vigil-house at Thornwick (infirmary and guest hall).
- **The Petition:** the Leaning Stone east of Hollin, Ansel's Weir, Carn Top. Nobody admits to it and everybody does it. GT: the Leaning Stone is a small Threshold with a resident Unbegun, the party to the P0 exchanges.
- **The Keeping:** newly present in the person of Lector Sione; a cause of friction.
- **Festivals** (placeholder calendar): Thaw-oath (1 Icebreak; all terms renewed); Fenbloom Fair (15 Fenbloom); Wool Fair (10 Haying); Eel Fair (20 Mast); the Long Vigil (15 Deepnight; the Breath); the Count (30 Hollow; stores tallied, debts named).

## Interactions

- **Knowledge:** Classical Ivathi gates history carriers; faith attitudes decide who will teach it and who will report a student.
- **Law:** each faith's prohibitions appear as laws where that faith has power (`law-crime-authority.md`).
- **Social:** shared faith is one relationship dimension; conversion is a slow trait drift, never a menu choice.
- **Life and death:** burial customs change how long Traces last and whether the dead can rise.
- **Institutions:** the Oath's synod, the Lectory, the Vigil-houses and the Quenchers are organisations with offices and succession.

## Open questions

- Whether Varran and Vessarine should be mutually intelligible at more than the family rule gives.
- How much invented vocabulary to show in the interface (proposal: names and a dozen culture words only; everything else in the player's language).
