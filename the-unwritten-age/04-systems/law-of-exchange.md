---
id: SYS-EXCHANGE
title: The Law of Exchange
status: decision (structure); specified for P0–P1 scope
version: 1.0
authority: delegated (DEC-0015, DEC-0016)
depends_on: [FND-META, FND-TIME]
affects: [SYS-PROG, SYS-MAGIC, SYS-COMBAT, SYS-SOCIAL, TEC-ARCH]
---

# The Law of Exchange

Fiction and ground truth: `02-foundations/metaphysics.md`, sections 4 and 5. This document is the game system.

## 1. One mechanism: the contract

Every exchange is a **contract** record with the same fields. Loans, oaths, jobs and quests use the same record, which is why exchanges interlock with the rest of the game.

| Field | Meaning |
|---|---|
| Parties | Who is bound (the player, an NPC, an Unbegun, an institution) |
| Binding | What fixed the terms: a rite, a Threshold, an artifact, an Unbegun |
| Grant | What is given, with its duration or number of uses |
| Price | What is owed, when it falls due, and how long it lasts |
| Conditions | What counts (which encounters qualify for a trial; what ends a borrowing) |
| Disclosure | The exact text shown before acceptance |
| State | offered → accepted → active → due → settled, or failed, or defaulted |

**Disclosure rule.** Benefits, costs, durations and conditions are shown in full before acceptance. The engine builds the disclosure text from the contract's own data, so what is shown is what is enforced. The narrator may dress it; it cannot change it.

## 2. The three forms

### Temporal Borrowing

- **Offer:** a future self (an authored template fitted to the present character) offers one or more capabilities: a skill at a rank, a body of knowledge, a technique.
- **Grant:** held for a number of *uses* or a *time*, whichever the contract says. It shows on the character sheet as borrowed.
- **Price:** a consequence that begins when the grant ends (or at once, if the contract says so). Kinds: bodily (weakness, exhaustion), magical (reserve or control reduced), mental (a skill dulled, a memory clouded), material (a loss of money or goods that events will bring about), social (a relationship strained, a rumour started), opportunity (a door that will not open for a season). Never only "an appointment".
- **Pricing:** price weight = distance × depth × thinness × repeat (metaphysics, section 5). Nearer, likelier futures are cheaper.
- **No learning:** using a borrowed skill gives no practice in it. Seeing mastery from inside can, rarely, give an *insight* that makes later honest study faster; this is capped per skill.
- **Closed futures:** a self whose future has closed can no longer be called; debts to it stand.

### Trial of Ascension

- **Offer:** a handicap (a reduced maximum, a forbidden tool, a vow) for a count of **qualifying** events or a period.
- **Qualifying:** an event qualifies only if it carried real risk for this character: the engine compares the challenge with the character's present ability. Trivial fights do not count, and the contract shows what will.
- **Reward:** permanent growth on completion: an attribute, a capacity, a technique, a resistance.
- **Limits against farming:** each kind of reward has a lifetime ceiling and rising requirements; only a few trials may run at once; abandoning a trial ends it without reward and with a cooling-off time.
- **Failure:** the handicap was endured and nothing is gained. Some trials add a stated forfeit.

### Binding Bargain

- **Offer:** made at a moment of uncertainty: "+25 to this attempt, and this cost happens whatever the result."
- **Price:** fixed at acceptance and applied by the engine whether the attempt succeeds or fails.
- **Draws:** the bargain changes the odds. It does not re-key the draw (DEC-0011), so a bargain cannot be used to reroll.
- **Sources:** an Unbegun, an Inscribed artifact, a rite, a rival who wants something.

### Combined exchanges

A contract may carry parts of all three (a borrowed skill, held under a vow, with a certain cost). They are rare, authored or generated from strict templates, and always disclosed in full.

## 3. Foundational rules (from the directive, now enforced by design)

| Rule | How it is enforced |
|---|---|
| Full disclosure | Disclosure text generated from contract data |
| Optional | No story gate requires an exchange; every exchange-gated reward has another route |
| Traditional progression stays viable | Balance rule: an exchange never grants what training cannot reach, only sooner or at a different price |
| Losing an encounter does not cancel a bargain | Price applies on acceptance |
| Persists through saving, travel, sleep, time | Contracts live in run state on the common clock (ADR-0003) |
| No infinite farming | Ceilings, rising requirements, qualifying rule, repeat pricing |
| Interesting consequences | Prices are chosen from kinds that create play (a rival who now knows, a weakness to plan around), with pure "numbers down" prices kept short |
| NPCs can exchange | Contracts are party-neutral; notable NPCs carry exchanges that explain their power and their debts |

## 4. Gaining access

Nobody is chosen. Access to each form is **discovered**, and each has several routes (DEC-0019): a family rite, a Threshold found in the wild, an artifact, a teacher, an Unbegun's approach, a text. A character can live a full life without any.

## 5. Scope

- **P0:** one Binding Bargain and one Trial as contracts, with disclosure, enforcement and reload safety.
- **P1:** all three forms; three future selves; six trials; bargains at authored moments and generated ones.
- **Later:** NPC exchanges in the simulation, combined exchanges, institutions as parties.

## Interactions

Progression (rewards, ceilings), magic (exchange as a source), combat (bargains at the moment of risk), social and politics (prices that create rivals and rumours), saving (DEC-0004).

## Open questions

- The catalogue of future selves (content, with progression).
