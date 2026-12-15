---
id: SYS-INST
title: Institutions
status: decision (delegated)
version: 1.0
depends_on: [SYS-SIM, SYS-SOCIAL, SYS-ECON, WLD-CIV, DEC-0007, DEC-0019]
affects: [SYS-LAW, SYS-KNOW, WLD-HIST]
---

# Institutions

**Scope:** organisations as things in the world: households, workshops, guilds, moots, courts, faiths, orders, companies, armies, states. How they are made of people, hold property, decide, act, grow, split and end; how the player joins, leads, founds and loses them; and how battles between them are resolved.

**Position (DEC-0019 rule 9).** An institution is an entity in the simulation, made of offices held by mortal people. It is run through people and places, not from a menu: to change what the Compact does, someone must persuade, outvote, pay, replace or frighten the people who decide. No institution is permanent. Numbers are placeholders.

## 1. What an institution is

```
institution = {
  id, name, kind, founded, seat (a place), parent?,
  purpose,                      what it exists to do (drives its decisions)
  charter,                      its rules: who belongs, offices, how decisions are made, succession
  offices: [{ title, holder, since, termEnds?, rule, powers, stipend }],
  members,                      people or households (counts by level of detail)
  factions: [{ name, aim, leader, strength }],
  assets: { treasury, property, stocks, rights (tolls, draw rights, monopolies) },
  obligations: contracts, treaties, debts,
  standing: { legitimacy, cohesion, capacity, reputation by community },
  agenda: decisions pending
}
```

**Kinds** share one model and differ in data: *household, workshop or company, guild, commune (moot), court, congregation or order, college, host or army, state, league*. Institutions nest: Hollin's moot is part of the Sallow Weir, which is part of the Compact.

**Three numbers summarise health** (each 0–100):

| Measure | Meaning | Rises with | Falls with |
|---|---|---|---|
| **Legitimacy** | Whether members and outsiders accept its right to act | Following its own charter; fair dealing; success; rites; age | Broken rules, seized offices, defeat, scandal |
| **Cohesion** | Whether members pull together | Shared danger, shared gain, trusted leaders, common faith | Faction strife, unpaid dues, inequality, long vacancies |
| **Capacity** | What it can actually do | Money, skilled officers, information, people | Poverty, incompetent or absent officers, over-extension |

## 2. Offices

- Defined in `world-simulation.md` §4 and listed per civilization in `civilizations-and-cultures.md`. An office has **powers** (decide X, command Y, judge Z, spend from the treasury, grant rights) exercised only by its holder, in the place and form the charter requires.
- **Holders are people.** Their skills set how well the office works (Command for a captain, Law and custom for a judge), their traits and goals set what they do with it, their relationships set whom they favour. A weak holder makes a weak office.
- **Succession** by the charter's rule: inherit, elect, appoint, rota, lot, examination, or seizure when rules fail.
- **Removal:** end of term, death, resignation, impeachment by the charter's process, or force.
- **Corruption and virtue are behaviour**, not flags: an officer with means, motive and low Fidelity diverts funds; discovery depends on audits, rivals and gossip.

## 3. Decisions

Each institution has an **agenda** of pending decisions arising from events, members' proposals and dated terms (a tax to set, a lease to renew, a war to answer, an office to fill, a law to change). A decision is resolved by the charter's method:

| Method | Resolution |
|---|---|
| **One office decides** | The holder chooses by goals, traits, advice and pressure |
| **Council vote** | Each voter decides by interest, faction, relationship to proposer, persuasion and inducement; majority or stricter by charter |
| **Assembly (moot)** | Factions' strengths weighted by turnout; speeches matter (Persuasion, Performance, Respect) |
| **Consensus or veto** | Fails if any holder of a veto objects (the League's Table of Five) |
| **Lot or rota** | Keyed draw or sequence |

The player takes part with whatever standing they have: a voice in the moot as a householder, a vote as a Reeve, a whisper as a creditor, a decision as the office holder. Decisions take **time** (the Compact is slow; a captain is fast), which is a real difference between forms of government.

## 4. What institutions do

In the daily and monthly events an institution:

1. **Collects and spends:** dues, taxes, tolls, rents, sales; wages, upkeep, works, alms, bribes.
2. **Acts on its purpose** through its officers and members: a guild sets standards and prices and admits apprentices; a court hears cases; a faith holds rites, teaches and relieves the poor; a state builds, taxes, judges, defends; an order hunts what it was founded to hunt.
3. **Responds to events** through decisions (§3).
4. **Deals with others:** treaties, trade agreements, marriages, feuds, wars; each a contract or a relationship between institutions.
5. **Recruits and loses members** by its attraction and its demands.
6. **Updates legitimacy, cohesion and capacity.**

Everything is visible in the world as people doing things in places: the moot meets on the green on the sixth day; the Tallier walks the fields with a rod; the toll-captain's men stop barges at Sallowmouth.

## 5. Factions and internal politics

- A **faction** is a group of members with a shared aim and a leader ("free river" townsmen against "peace with Vessary" graziers in the Sallow moot). Factions form from interests, faith, kinship and grievance.
- Faction strength follows its members' numbers, wealth, offices and zeal.
- Factions contest offices and decisions, bargain with each other, and seek outside allies.
- **The player can join, lead, found, buy or break a faction** through the social system.

## 6. Life cycle

| Passage | Trigger | What happens |
|---|---|---|
| **Founding** | People with a shared purpose, a place, means, and a charter; often recognition by a higher institution | A new institution exists. The player can found: a household, a workshop, a company, a guild (with enough masters and leave), an order, a settlement, in time a state |
| **Growth** | Success, attraction, patronage | More members, assets, offices; over-extension risk |
| **Reform** | A decision to change the charter | New offices, rules, purposes; contested |
| **Capture** | An outside party or one faction gains control of key offices | Purpose bends to the captor's; legitimacy at risk |
| **Schism** | Cohesion low and a faction with a leader, means and a cause | Two institutions, each claiming the name; assets disputed (the two Readings of the Keeping) |
| **Merger or absorption** | Treaty, marriage, conquest, bankruptcy | One continues |
| **Decline** | Loss of purpose, money, members or legitimacy | Offices unfilled; functions lapse or are taken by others |
| **Dissolution** | Capacity or legitimacy near zero, or a decision to disband, or destruction | The institution ends; assets pass by charter, law or seizure; its end enters the chronicle; its functions are picked up by others or not at all |

**Nothing is exempt.** The Compact can be dissolved; the Stewardry can split; Vessary can lose everything but one throne room. The stabilising pressures in `world-simulation.md` §6 keep *some* order existing, not *this* order.

## 7. The player and institutions

- **Membership** has dues, duties and rights; breach has penalties. Membership is recorded and known.
- **Rank** inside is by the charter (apprentice, journeyman, master; novice, Lector; householder, Reeve).
- **Leading** means holding an office: its powers appear as actions available in the right place and time (call the moot; hear a case; order the muster; sign a lease), with advisers offering information of varying honesty.
- **The work of leading is delegated judgment:** the player sets policy and decides what reaches them; officers carry it out with their own skill and honesty; results arrive as reports with delay.
- **A founded institution outlives its founder** if it has a charter, successors and legitimacy. This is one of the game's long-term aims for a life: to leave something that continues, and that can later go wrong without you.
- **Losing** is always possible: voted out, deposed, bankrupted, outmanoeuvred.

## 8. Force: retinues, musters and battles

- **Armed force belongs to institutions:** a household's retainers, a town's muster, a lord's levy, a company of hired soldiers, a Host's riders. A force is `{ units: [{ kind, count, quality, equipment, morale, leader }], supply, pay, location }`.
- **Raising and keeping** a force costs money, food and legitimacy, and takes hands from the harvest. Unpaid soldiers desert or plunder.
- **Movement and supply** on the regional map by the same travel and stock rules as trade.

**Aggregated battle model** (DEC-0007). When forces meet and at least one chooses to fight:

1. **Before:** scouting and deception decide what each commander knows; terrain and weather come from the real map; each commander chooses a posture (attack, hold, harass, withdraw) and a plan from those their Command skill makes available.
2. **Phases** (approach, missile, clash, crisis, pursuit). In each, per engaged unit pair, an opposed check on the five-band scale using unit quality, equipment (the same material values as personal combat, aggregated), numbers, terrain, fatigue, leadership and posture. Bands convert to casualties and morale loss.
3. **Morale decides.** Units break before they are destroyed; a broken unit can break its neighbours. Most battles end with one side withdrawing or routing at 10–25% casualties; pursuits are where the killing happens.
4. **Named people present** are individually at risk by their position and conduct, by the same mortality function as anyone (no protection for leaders, the player's friends, or the player).
5. **After:** dead, wounded, prisoners, ransoms, plunder, disease; legitimacy and reputation changes; reports travel; the chronicle records it; grief follows.

**The player's part** is played as a personal encounter on a local map cut from the battle (their unit's stretch of the line), whose outcome feeds back as a modifier to that unit's checks; or, if commanding, as decisions at each phase with imperfect information. The player may also not be there at all and hear of it a week later.

**Sieges, raids and skirmishes** use the same model with different phases. **War** between states is a sequence of decisions, musters, movements, battles, sieges and negotiations, ended by treaty, exhaustion or conquest, with costs that the economy and population feel for a generation.

## 9. Institutions of the Sallow Vale at the start

| Institution | Kind | Seat | Head | Factions or tensions |
|---|---|---|---|---|
| The Sallow Weir | District of the Compact | Tolbridge | Weir-warden Edda Marrin | River towns (free the mouth) vs upland hundreds (keep the peace) |
| Hollin moot | Commune | Hollin green | Reeve Josse Tarn | Market traders vs fen-edge commoners over drainage and the Fallow tally |
| The Charter Roll | Office and archive | Hollin tollhouse | Clerk Anwe | Its Ivathi-era glosses are a legal embarrassment and a scholarly prize |
| Smiths' and Wrights' Fellowship | Guild | Hollin | Elder, by seniority | Admits few; Dorn's forge is a member |
| Withy End commoners | Commune | Withy End | Pool-keeper (an Oshen office) | The Standing Pool; rising water; eel rights |
| The Oath, Sallow circuit | Congregation | Oath-stone, Hollin | Oathward Brother Hale | Succession soon; zealots vs moderates on the Lector |
| Vigil-house of Thornwick | Order (the Breath) | Thornwick | The Warden-of-Vigil | Funded by Vessarine patrons |
| The Recovery's mission | Order (Ilethen) | Lodging in Hollin | Lector Sione | Wants the Sunk Hall |
| Toll of Sallowmouth | Vessarine office | Sallowmouth | Ser Aubry Venn | The Award ends in 816 |
| The Hangerwood steading | Household-commune (Tirrik) | The high canopy | Song-keeper | Timber rights |

## Prototype scope

- **P1:** none beyond named employers (the forge as a workshop with a master).
- **Built in P1 (2026-12-15, DEC-0043):** the Hollin moot as a decision of weighted household voices with the player's speech; the reeve as an office; one matter (mending the Sevrin Drain) raised by those with a stake as the fen rises.
- **P2:** the institution model for households, one workshop, the Hollin moot and the Sallow circuit of the Oath; offices with one election and one succession by death; factions in the moot; a decision the player can influence (the Fallow tally or the Lector's licence to dig).
- **P3:** founding and leading; treaties; musters and the aggregated battle model at skirmish scale.
- **Later:** states, war, schism, the 200-year runs.

## Interactions

- **World simulation:** the institutions step of the daily event; offices and succession; stability targets.
- **Social:** institutions are networks of relationships; decisions are persuasion.
- **Economy:** treasuries, taxes, guild rules, companies.
- **Law:** institutions make, keep and break laws.
- **Combat:** the personal part of battles.
- **History and knowledge:** institutions are carriers of knowledge and makers of chronicles.

## Open questions

- How many institutions the full Sundrel model holds (estimate: 300–500 at stored detail, households beyond that as L2).
- The interface for leading on a phone: proposal is an "in-tray" of decisions with advisers' notes, acted on in the right place.
- Calibration of the battle model against the personal combat rules (a unit of 20 should behave like 20 simulated individuals within a tolerance).
