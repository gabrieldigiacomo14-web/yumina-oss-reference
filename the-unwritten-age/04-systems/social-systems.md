---
id: SYS-SOCIAL
title: Social systems
status: decision (delegated)
version: 1.0
depends_on: [SYS-PROG, SYS-WORLD, DEC-0010, DEC-0012, WLD-CIV, WLD-LANG]
affects: [SYS-INST, SYS-LAW, SYS-ECON, SYS-KNOW]
---

# Social systems

**Scope:** how people relate to the player and to each other: relationships, memory, reputation, conversation, persuasion, family, community life and grief. The aim is a world of people who have their own lives, remember what was done, and can be befriended, wronged, loved, mourned and outlived.

**Position.** The engine decides what people feel, remember, want and agree to. The AI, when on, phrases it. The whole social game is playable with the AI off (DEC-0012). Numbers are placeholders.

## 1. People

Every named person (L1 and L0 in `world-simulation.md`) has:

- **Traits:** eight axes, each −100 to +100 (`character-progression.md` §12): for example bold–cautious, warm–reserved, honest–devious, generous–grasping, steady–volatile, dutiful–wilful, curious–settled, forgiving–grudging. Traits drift slowly with experience.
- **Needs** (as the player has) and **goals:** one to three current aims with a reason ("marry my daughter well", "be Reeve", "pay the debt before the Count").
- **Roles:** kin ties, trade, offices, faith, memberships.
- **Culture and faith:** attitude tables (`civilizations-and-cultures.md` §9).
- **Knowledge:** facts they hold, including what they have heard about the player.
- **Relationships:** up to eight detailed ones stored; others derived from shared roles when needed.

## 2. Relationships

A relationship from A to B is **directed** (A's view of B) and has several dimensions, each −100 to +100 unless noted:

| Dimension | Meaning | Rises with | Falls with |
|---|---|---|---|
| **Familiarity** (0–100) | How well A knows B | Time together, shared work | Long absence (slowly) |
| **Affection** | Liking | Kindness, shared joy, help unasked, compatible traits | Insult, neglect, incompatible traits |
| **Trust** | Belief that B will do as said | Kept promises, honest dealing, secrets kept | Lies discovered, broken oaths |
| **Respect** | Regard for B's ability or standing | Witnessed skill, office, courage, fair judgment | Failure, cowardice, disgrace |
| **Fear** (0–100) | Belief that B can and would do harm | Threats, witnessed violence, power | Time, B's restraint |
| **Obligation** | What A owes B (negative: what B owes A) | Favours, gifts, debts, lives saved | Repayment |
| **Attraction** (0–100) | Romantic or bodily interest | Compatibility, appearance, admiration, time | Betrayal, disgust |

Named bonds (friend, rival, sworn enemy, betrothed, spouse, master and apprentice, patron and client, kin) are **derived labels** with thresholds, plus a few **sworn** bonds that are real contracts (marriage, apprenticeship, fealty, blood-oath).

Dimensions are independent, which gives real texture: a feared and respected lord nobody likes; a beloved and untrustworthy brother; a rival one would trust with one's life.

## 3. Memory of deeds

- People remember **deeds**, not numbers: `{ who, did what, to whom, when, where, witnessed how, weight }`. A deed changes relationship dimensions when it happens and remains as a memory that can be recalled in conversation and judgment.
- Each named person keeps a bounded list (about 12) of their most significant memories of the player and of others, thinned by weight and age. A saved life, a public humiliation, a kept oath are never thinned away while the person lives.
- **Forgiving–grudging** sets how fast the effect of a bad deed fades. Some never do.
- **Memories are inherited as stories:** a family remembers who ruined their grandfather, at reduced weight, for two generations.
- Memories are what make consequences persist across decades and make the death of someone who knew you a real loss: with them goes their version of you.

## 4. Reputation and gossip

- **Reputation is local and specific.** In each community the player has a short list of **reputes**: `{ for what, valence, strength, certainty }`, such as "skilled smith", "pays debts", "consorts with the Stone", "killed a man at Tolbridge (said to be self-defence)".
- Reputes are created by **witnessed** deeds and by **reports** travelling through the news model (`world-simulation.md` §8). Unwitnessed deeds create none, unless evidence or a Trace is found.
- Gossip spreads along real ties (market day, kin, the alehouse, the moot), distorts with each telling (certainty falls; content may shift by the teller's opinion of the subject), and fades unless renewed.
- A stranger's first impression is built from: reputes that have reached them, visible facts (dress, people, speech, wounds, company, weapons), their culture's attitudes, and their own traits.
- Reputation can be managed: generosity in public, a patron's word, a ballad commissioned; or rumours started against a rival (Deception; can be traced back).
- Different communities hold different, even opposite, reputes. Moving away is a real remedy and a real loss.

## 5. Conversation

**Structure, AI off or on.** A conversation is a sequence of **moves** chosen by the player from a list the engine builds from the situation:

| Move | Effect |
|---|---|
| Greet, small talk | Familiarity; reveals mood |
| **Ask about** a topic | The person tells what they know, believe and are willing to say (facts transfer to the journal with source) |
| **Tell** a fact or news | Transfers knowledge; may change their plans; may be believed or not |
| **Request** (help, teaching, a loan, a job, passage, silence) | Resolved by §6 |
| **Offer** (gift, trade, service, alliance, courtship) | Evaluated against their goals and the relationship |
| Persuade, bargain, threaten, deceive, flatter, console, apologise, accuse, swear | Skill-based moves (§6) |
| Leave | Ends it; abrupt leaving is noticed |

With the **AI off**, replies are composed from templates and the person's data: accurate, short, a little plain. With the **AI on**, the player may also type freely; the AI maps free text to one of the available moves (or to "no move": pure colour), the engine resolves it, and the AI phrases the reply in the person's voice from the engine's result. The AI cannot grant anything, change a relationship, reveal a fact the person does not have, or agree to a request the engine refused.

**Topics come from the world:** the person's work, family, goals and troubles; local news; the player's reputes; things nearby. People bring up what is on their mind. People who dislike you say less. People lie when they have a reason and the trait for it; Insight opposes.

**Time passes** while talking (a few minutes per exchange), and others can overhear.

## 6. Persuasion and other social checks

Social attempts are resolved on the five-band scale (DEC-0010), opposed, with keyed draws (DEC-0011: asking again in the same way within the window does not reroll).

```
margin = skill (Persuasion | Bargaining | Intimidation | Deception | Performance) + attrMod
       + relationship term + what is offered + reputation + circumstance
       − (resistance: their Insight or Willpower + how much the request costs or risks them + contrary goals)
       + spread
```

- **The size of the ask matters most.** Requests are graded by cost and risk to the other person: trivial (directions) to grave (hide a fugitive, break an oath). Grave requests are impossible without a strong relationship, a great offer or great pressure, whatever the skill.
- **Relationship term:** drawn from the relevant dimensions (trust for a loan; affection for a favour; fear for a threat; obligation for calling in a debt).
- **Each method has a cost.** Intimidation that works raises Fear and lowers Affection; deception discovered destroys Trust and creates a repute; bargaining spends goods; calling in an obligation spends it.
- **Bands:** critical failure (offence taken; relationship harm; may tell others), failure (no), partial (a lesser version, a condition, or "ask me after harvest"), success (yes), great success (yes, and more: an introduction, a better term).
- **Odds are shown** when the character knows the person well enough (Familiarity and Insight); otherwise as a range or "you cannot tell".
- **People are not vending machines.** Some things are refused on principle (traits, faith, oaths) and no roll is offered; the interface says why if the character can tell.
- **NPCs persuade each other** by the same rule in the regional update (elections, marriages, alliances), and may try to persuade the player: offers, pleas and threats arrive as halts with a decision.

## 7. Family and household

- **Kinship** is stored as parent links plus marriages and adoptions; everything else is derived. Peoples cannot have children together; adoption and fostering are ordinary and count as kin.
- **Courtship and marriage** follow culture: negotiated between households in Vessary, sworn for renewable terms in the Compact, by camp consent among the Kheld. Marriage is a contract with property terms and, in some cultures, a witnessed binding.
- **Children** are born by the health model, grow through their people's stages, inherit affinities in part, absorb traits and skills from the household, and remember how they were raised. A child can be the player's heir (`character-progression.md` §10).
- **The household** is the economic unit: shared stores, shared debts, shared reputation. Its members have their own wills. A spouse may disagree, a child may leave.
- **Duties and expectations:** kin expect help, attendance at rites, a share of fortune. Meeting or failing them moves Obligation and Affection and the household's repute.
- **Inheritance** follows culture and any will; disputes go to law.

## 8. Community life

- **The calendar is social.** Market every sixth day; festivals (`languages-and-religions.md` §2.4); the moot; rites of birth, coming of age (the Oshen Landing), marriage and death. Attending restores Spirits, builds Familiarity with many people cheaply, spreads and gathers news, and is where reputations are made. Absence is noticed.
- **Standing** in a community (stranger, known, neighbour, householder, elder, office-holder) gates rights: speaking at the moot, credit, the common, a say in the Fallow tally.
- **Help and need.** People in trouble ask their ties for help in order of closeness; the player is asked too. Mutual aid (harvest gangs, raising a barn, watching the sick) is how villages work and how a newcomer becomes a neighbour.
- **Conflict** short of law: quarrels, shunning, rivalry, feud. Mediation by a respected third party is a social activity with a real resolution.

## 9. Death and grief

- People die (`life-and-death.md`). When someone dies, each person with a relationship to them enters **mourning** in proportion to Affection and Familiarity: Spirits fall, work suffers, and their behaviour changes for weeks to years by trait and culture.
- **Rites matter.** Proper rites by the dead person's faith ease the mourners; denied or botched rites leave lasting harm (and, on rich ground, practical danger).
- **The dead leave shapes in the living:** a widow's goal changes; an apprentice inherits a forge or loses a home; a feud is taken up or laid down; an office falls vacant.
- **The player grieves too:** as a condition with real effects, softened by company, rites, time and faith; never removed by a menu. The journal keeps what the dead said and did.
- **Outliving people** is part of long lives, above all for Sett among shorter-lived peoples. The game treats it as a subject, not a statistic.

## 10. Emotional range

The tone is serious, not grim. The same systems produce friendship, comic misunderstandings, pride in a child's first good work, a rival's grudging nod, a feast that goes well. Content rules: affection, courtship, marriage and loss are part of the game; sexual content is not depicted; cruelty has consequences and is never rewarded by the systems for its own sake.

## Prototype scope

- **P0:** three NPCs with schedules and fixed lines.
- **P1:** traits, needs and one goal for about 20 people; five relationship dimensions; deeds and memories; ask/tell/request/offer with the persuasion check and odds; local reputes with market-day gossip; one festival; one death with mourning.
- **P2:** family (courtship, marriage, children), household economy, inheritance, mediation; NPC-to-NPC persuasion in the regional event.

## Interactions

- **World simulation:** levels of detail decide who has stored relationships; news carries reputes.
- **Law:** witnesses, testimony and reputation in judgment.
- **Economy:** credit is trust; jobs come through ties.
- **Institutions:** factions are networks of relationships; elections are persuasion at scale.
- **Knowledge:** who will teach or tell.
- **Narration:** the AI phrases engine results; DEC-0012.

## Open questions

- State size for relationships at L1 (8 × about 14 B per person is affordable; memories are the larger cost).
- How the AI's mapping of free text to moves is validated when it is unsure (proposal: show the interpreted move for confirmation when confidence is low).
- The eight trait axes need one review against the progression document's list for exact names.
