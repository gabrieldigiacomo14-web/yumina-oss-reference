---
id: FND-META
title: Metaphysics — the Written and the Unwritten
status: decision
version: 1.0
authority: delegated (DEC-0014 to DEC-0018)
depends_on: [FND-SIM]
affects: [SYS-MAGIC, SYS-EXCHANGE, FND-TIME, FND-LIFE, WLD-HISTORY, WLD-RACES, WLD-CIV]
---

# Metaphysics — the Written and the Unwritten

`GT:` marks ground truth (how the universe works). `BELIEF:` marks what people in the world think. Players learn ground truth only by discovery; most of the world holds partial or wrong beliefs.

## 1. The two halves of reality

GT: Reality has two halves.

- **The Written** is everything that has happened. It is fixed. Nothing can change it.
- **The Unwritten** is everything that may still happen. It is real, not imaginary: possibility is an ingredient of the world, as matter and energy are.

The present is the edge where the Unwritten becomes Written. This is the fictional form of DEC-0001: *the past is established; the future remains unwritten*.

## 2. Mana

GT: **Mana is unspent possibility**, the Unwritten as it is present in a place or a being.

- Every place holds ambient mana. It is dense where much can still happen: wild land, weather, growth, moving water, crowds of living things. It is thin where outcomes are settled: worked-out mines, dead ground, places of rigid repetition.
- Every living being holds a **personal reserve**: its own unwritten future. The young hold much and control it poorly. The old hold less and control it well.
- Mana is **renewed by change and life**, slowly. It is **spent by forcing outcomes**.
- Mana cannot be created. It can be moved, stored, wasted and exhausted.

Mechanical interface (what every system may rely on):

| Quantity | Belongs to | Meaning |
|---|---|---|
| Ambient mana (0–100) | A region or a map cell | How much the place can supply, and how fast reserves refill there |
| Capacity | A being | Size of the personal reserve |
| Reserve | A being | What is held now |
| Recovery | A being, scaled by ambient mana | How fast the reserve refills |
| Control | A being | How precisely mana is spent; waste and mishaps fall as control rises |
| Sensitivity | A being | How well mana and its workings are perceived |

BELIEF (common): mana is a substance, like air. BELIEF (several churches): mana is divine breath. BELIEF (some scholars): mana is life force. All three predict everyday magic well enough and fail at the edges, which is where discoveries are made.

## 3. Magic

GT: **Magic is choosing an outcome and paying for its unlikelihood.** A caster selects one of the things that could happen and spends mana to make it the thing that does.

The cost follows one law, the **Law of Tendency**:

> The price of an outcome grows with how unlikely it was, how much of the world it involves, and how exactly it is specified.

- Lighting dry tinder is cheap: it was nearly going to happen. Lighting wet stone is ruinous.
- Understanding lowers cost. A caster who understands how heat moves can choose an outcome the world already leans towards. This is why magical study is the study of nature (Pillar II), and why the fundamental principles can be rediscovered by experiment even if every book burns.
- Magic steers matter and energy that exist. It does not create matter or energy. "Summoning" moves; "creating fire" gathers heat or kindles fuel.

Hard limits (no price buys these):

1. The Written cannot be changed. No working alters the past.
2. Mana cannot be created.
3. Another mind's choices are its own unwritten future. They can be pressed, deceived or contested, never simply written by someone else.
4. A life that has fully ended cannot be restored (see `life-and-death.md`).
5. Certainty about the future cannot be had; only odds (see `time-and-causality.md`).

## 4. The Law of Exchange

GT: **Possibility is conserved across an exchange.** To write an outcome beyond your means, you give up possibility elsewhere, and the giving is binding once the terms are set.

The three exchanges are three ways of paying:

| Exchange | What is given | What is gained |
|---|---|---|
| **Binding Bargain** | A certain loss, fixed now | Better odds on one uncertain thing. The loss stands whether or not the gain arrives, because it was written at the moment of agreement |
| **Trial of Ascension** | A narrowing of your present self, held in tension until a stated condition is met | On completion the tension releases as lasting growth. On failure the narrowing was simply endured |
| **Temporal Borrowing** | A stated consequence, owed afterwards | A piece of one of your own possible futures, written early and held for a time |

An exchange needs a **binding**: something that fixes the terms. Bindings come from four sources:

1. **Rites.** Learned practices. Cultures have different ones, with different limits.
2. **Thresholds.** Places where the Unwritten runs dense and terms set easily.
3. **Inscribed artifacts.** Old objects that carry a binding within them.
4. **The Unbegun** (section 6), who can bind and who want something for it.

Because the Law is a law of nature and not a favour, NPCs can use it too, and no one is chosen.

## 5. Future selves

GT: A mind's personal Unwritten contains its possible continuations. A **future self** is one coherent continuation: who you would be if your life went a certain way.

- Future selves do **not** exist as other worlds. They are real as possibilities, the way a seed's tree is real.
- **Possibility:** a future is *open* while nothing Written contradicts it, and *closed* once something does (a vow that cannot be undone, a capacity permanently lost, a death).
- **Probability:** how much of your Unwritten leads there. It shifts with every choice you make.
- **Actuality:** only one life is ever written.

Borrowing rules that follow:

- Only open futures can be borrowed from. When a future closes, that self goes dark. Players will feel this, and should.
- The cost of borrowing grows with **distance** (how far that self is beyond you), **depth** (how much is taken and for how long) and **thinness** (the less probable the future, the dearer it is).
- Borrowing teaches nothing by itself and does not move the odds. The consequence you accepted does that, through ordinary cause and effect.
- Drawing repeatedly on the same self thins it for a while; each further borrowing costs more until it recovers.
- If a future closes while you owe for it, **the debt remains**. The consequence was Written when you agreed.

## 6. The Unbegun

GT: Where the Unwritten is densest, possibility can gather into something that wants: an **Unbegun**. It has never been Written. It has no past, no body of its own, and a hunger for actuality.

- The Unbegun bind exchanges and take their price in Written things: a memory, a name, a deed done on their behalf, a place in the world.
- They do not lie about terms; an unclear binding does not hold. They are entirely willing to let you misjudge what a term will cost you.
- They are not gods and not demons. BELIEF: several religions worship particular Unbegun; others hunt them; scholars catalogue them.
- They cannot act where mana is exhausted.

## 7. Gods

GT (kept open on purpose): nothing in ground truth requires a creator, and nothing forbids one. Whether anything made the Law is the one question the game never answers.

BELIEF: every civilization has an answer. Religions are designed as beliefs with real social power and real, limited insight (`03-world/languages-and-religions.md`).

## 8. Inscription and the Written Lands

GT: The greatest magic ever practised was **Inscription**: fixing an outcome in advance and for good. A harvest that cannot fail. A wall that cannot fall. A dynasty that cannot end.

Each Inscription spends, once, all the possibility it forecloses. An ancient civilization, the **Ivathi**, built a whole order on it and drained their heartland of mana. What remains is the **Written Lands**: country where nothing more can happen. Nothing grows or rots. No magic works. Those who stayed too long set like stone.

- Their fall is called **the Closing**. It ended the age before this one (`03-world/history.md`).
- Surviving Inscriptions still hold: a bridge that has stood for two thousand years, a lineage that cannot lose its throne, a door that will open for only one bloodline.
- An **artifact** is an Inscribed object. It needs no mana and never wears out, and the ground it rests on is a little deader for it. An **enchanted** object is ordinary magic kept running and must be fed. This is the difference the directive asks for.

## 9. Why this age is called Unwritten

GT: The survivors of the Closing swore off Inscription. "Let the age be unwritten" was an oath before it was a name.

BELIEF (the Remnant churches): the name is a lament; the true record was lost and must be restored. BELIEF (most common folk): it is just what the calendar is called. BELIEF (revivalist scholars): the oath was cowardice.

Design value: the title names the player's open life, the world's open future (DEC-0001, layer 4), the game's central law, and its deepest historical mystery, all at once. Fate was never fixed for everyone and then broken; some people once tried to fix it, and the scars are still there.

## Interactions

- **Magic:** cost law, limits, sources (`04-systems/magic.md`).
- **Law of Exchange:** the three forms and bindings (`04-systems/law-of-exchange.md`).
- **Ecology and economy:** ambient mana is a land resource that can be overdrawn; mana-rich land is fought over.
- **History and exploration:** the Ivathi, the Written Lands, surviving Inscriptions.
- **Knowledge:** principles are rediscoverable by experiment; history is not.

## Open questions

- Exact mana numbers and recovery curves (tuning, after P1).
- A catalogue of named Unbegun (world content).
