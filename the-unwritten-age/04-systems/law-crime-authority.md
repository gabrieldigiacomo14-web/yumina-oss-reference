---
id: SYS-LAW
title: Law, crime and authority
status: decision (delegated)
version: 1.0
depends_on: [SYS-INST, SYS-SOCIAL, SYS-SIM, WLD-CIV, WLD-LANG, SYS-EXCHANGE]
affects: [SYS-COMBAT, SYS-ECON, SYS-KNOW, SYS-MAGIC]
---

# Law, crime and authority

**Scope:** what is forbidden and required, by whom, where; how wrongdoing is noticed, investigated, judged and punished; how the player lives within, around or against the law; and how law changes.

**Position.** Law is data belonging to institutions, enforced by people with limited knowledge. Nothing is known to "the guards" unless someone saw it, found evidence, or was told. The same rules bind NPCs. Law differs between civilizations, and those differences are part of the world's politics. Numbers are placeholders.

## 1. Laws as data

```
law = { id, authority (institution), applies where and to whom,
        forbids | requires: a deed pattern, exceptions (licence, office, self-defence, consent),
        class (custom | civil wrong | offence | grave offence),
        penalty range, who may prosecute, proof required }
```

A **deed** in the world (`social-systems.md` §3) is matched against the laws in force where it happened. Whether anything follows depends on §3–§5.

## 2. Law by civilization

Common to all: killing, wounding, theft, arson, rape, fraud, false witness and oath-breaking are wrongs. The differences are in magic, mana, knowledge, exchange, the dead, and who judges.

| Matter | Weirland Compact | Kingdom of Vessary | Stewardry of Ilethen | Lantern League | Kheld Hosts | Fellholds |
|---|---|---|---|---|---|---|
| **Who judges** | Reeve's court; district court; moot for grave matters; juries of householders | Manor court; royal justices; written procedure | Lectors' tribunal; written record | City magistrates; the Sea Court for contracts | Elders by memory and witness; the Sky Moot | Arbitration at the Gathering; the Winter Watch in winter |
| **Typical penalties** | Compensation, fines, shaming, outlawry (loss of the moot's protection); death is rare and needs the moot | Fines, forfeiture, mutilation, hanging; rank matters | Penance, service, confiscation of texts, exile into the Marks | Fines, debt-service, exile; contracts enforced hard | Herd-fines, exile from the camp | Compensation by scale; feud if refused |
| **Drawing ambient mana** | Rationed (Fallow allowance); heavy workings need the Reeve's leave; fallow fields forbidden | A property right: needs the lord's draw-right or a licence | Measured and recorded; waste is the offence | Free within the city; tide-wells licensed | Free; **storing** forbidden | Each hold's own ground; outsiders ask |
| **Stores of mana** | Lawful to own; unlawful to fill from common ground | Lawful; taxed | Discouraged | A regulated trade | Forbidden; destroyed | Rare; lawful |
| **Workings on persons** | Mind workings on the unwilling: grave. Healing lawful | As Compact; nobles' consent presumed over their dependants | Mind workings need a tribunal's leave | Lawful by contract | A matter between kin | Lawful with the Holder's leave |
| **Reading Traces** | Only before an Oathward and two witnesses; evidence if so read | Royal justices may order it | Lawful for Lectors | Lawful; sold as a service | Disrespect to the dead | Lawful for kin of the dead |
| **Exchanges with the Unbegun** | Lawful if **witnessed, for a term, never "for ever"**; binding another without consent is grave | Lawful; the crown claims a fee at known Thresholds | Must be written and registered | Lawful and brokered | By custom; never written | The oldest custom; the Holder witnesses |
| **Borrowing (from one's future)** | Lawful for adults before an Oathward; forbidden to bind a child's | Lawful | A sin, not a crime | A regulated trade with brokers | Shameful | Lawful |
| **Inscription and its study** | **Grave offence.** Possessing instructions is an offence; reading Classical Ivathi aloud is an offence in some Weirs | Officially grave; quietly pursued by some | Study lawful under licence; attempting it is grave | Study lawful; attempting it is undefined, which is the problem | Abomination | No law; no knowledge |
| **Ivathi sites and objects** | Belong to the Weir; digging needs the moot's leave; the Oath would rather they stayed buried | Belong to the crown | Belong to the Record (that is, to Ilethen), wherever found | Finders, with a tax | Avoided | Avoided |
| **Raising or keeping the Set dead** | Grave | Grave | Grave | Offence | Abomination | Grave |
| **Quenching (draining land)** | Unlawful without the moot's leave (since Low Harrow, 604) | Lawful to the crown | Unlawful | Unlawful | Abomination | Unlawful |
| **Weapons and armour** | Free folk bear arms; not in the moot or the alehouse | By rank | Not within the Lectory | Not within city walls, except licensed | Always | Always; peace-strings at the Gathering |
| **The peoples** | Equal at law; some Weirs bar Sett from the moot as "written folk" | Law by rank, not people; Vesh watched | Sett honoured; Vesh distrusted | Equal; contracts price lifespan | Camp membership is all | Hold membership is all |

These tables are the content of each civilization's law set. They change by decision (§8).

## 3. From deed to trouble: knowledge

Nothing follows from a deed unless knowledge of it reaches someone who cares.

1. **Witnesses.** Each person able to perceive the deed (sight lines, light, distance, noise, attention; Awareness against the doer's Stealth) records a memory: what was done, by whom *as far as they could tell* (a hooded figure; "a Tirrik"; "the smith's new hand"), with a certainty.
2. **Evidence.** Deeds leave things: a body, wounds of a certain weapon, tracks, missing goods, a broken lock, blood on clothes, stolen goods in someone's hands, a maker's mark, and on rich ground a **Trace** readable for hours to days (`life-and-death.md`).
3. **Reporting.** A witness or finder reports to authority or tells others according to their relationship with victim and doer, their traits (Candour, Courage), fear, and what they stand to gain or lose. Many things are never reported. Some are reported falsely.
4. **Suspicion.** Authority and gossip form suspicions from reports, evidence, reputation, motive and opportunity. Strangers, the poor, the disliked and the marked (Vesh near an unexplained death; a known Stone-bargainer) are suspected first. This is unfair, and it is modelled as unfair.

**There is no crime meter and no instant bounty.** The player may be suspected of what they did not do and escape what they did.

## 4. Investigation and arrest

- **Who acts:** the Reeve and the hue and cry in the Compact (every householder must join pursuit of a fleeing felon); a lord's bailiff in Vessary; kin of the victim almost everywhere.
- **Investigation is an activity** performed by named officers with skills (Insight, Research, Law and custom, Awareness): questioning witnesses, examining the scene, searching, ordering a Trace-reading where lawful. It takes days and can go wrong. The player can do the same work, as an officer or on their own account.
- **Arrest** needs enough suspicion for the local standard. Responses open to the accused: go quietly, flee (pursuit; outlawry if not answered), resist (a fight, and a second offence), find sureties (people who pledge for your appearance: relationships made concrete), claim sanctuary (the Oath-stone; a Vigil-house: forty days).
- **Capacity matters:** a village Reeve with two helpers cannot take an armed band; he sends for the Weir. Weak authority means more crime, private justice and feud.

## 5. Judgment

A case is a decision of a court (an institution) by its method:

- **Proof** by local standard: witnesses of good repute (two in the Compact), oath-helpers (people who swear to the accused's character: reputation and relationships as evidence), written record (Vessary, Ilethen), a lawful Trace-reading, confession.
- **The hearing** is a social encounter: testimony is given (truthfully or not; Deception against the court's Insight), advocates argue (Advocacy), the standing and reputation of the parties weigh, as do the judge's traits and interests, and any pressure or bribe (with its own risks).
- **Outcomes** on the five-band scale from the accused's point of view: condemned at the heavy end; condemned; lesser finding or compensation; acquitted; acquitted with the accuser shamed.
- **Justice can fail both ways.** The innocent are condemned and the guilty walk, more often where authority is corrupt, biased or weak. The player may be either.

## 6. Penalties and after

| Penalty | Effect in the simulation |
|---|---|
| **Compensation** (wergild, restitution) | A debt contract to the victim or kin; ends the matter if paid; feud if not |
| **Fine, forfeiture** | Money or property to the authority |
| **Shaming** (stocks, public penance) | A repute; lost standing; Spirits |
| **Service** | A term contract of labour |
| **Imprisonment** | Rare and short (holding for trial); time passes; health suffers |
| **Corporal punishment, mutilation** | Wounds by the combat rules; a visible mark |
| **Exile, outlawry** | Loss of all protection in the jurisdiction: anyone may harm the outlaw without penalty; property forfeit; ties strained |
| **Death** | By the local form. Real for the player within the save policy (DEC-0004) |
| **Penance, exclusion from rites** | By faiths; Spirits and standing among believers |

Afterwards: reputes persist; some people forgive and some do not; a paid debt is paid; an outlaw may be pardoned by service, by the victim's kin, or by a change of regime. **Private remedies** (vengeance, feud, duel where lawful, settlement by mediation) run alongside the courts and are often what actually happens.

## 7. Living outside the law

- **Crime is ordinary work with unusual risk:** poaching, smuggling past the Sallowmouth toll, theft, fencing, forgery, unlicensed drawing, forbidden reading, grave-robbing at Ivathi sites, banditry.
- It needs what any trade needs: skill, tools, knowledge, and **people** (a fence, a lookout, a corrupt clerk), each of whom is a risk.
- **Outlaws and bands** are institutions with their own rules and leaders.
- **Why not simply rob everyone:** distinctive goods are hard to sell; small communities notice; witnesses talk; kin pursue; outlawry removes every protection; killing leaves Traces; and the people harmed are people the player may later need.
- **Forbidden knowledge** is its own underworld: Ivathi texts, Trace-readers for hire, brokers of unlawful exchanges, revivalist circles.

## 8. Changing the law

- Law is changed by the institution that owns it, through its decision method (`institutions.md` §3): a moot's vote, a Chancellor's ordinance, a tribunal's ruling, a Sky Moot's judgment.
- **Pressure for change** comes from events (Low Harrow produced the law against quenching), factions, faiths, and people with standing, the player among them.
- **Custom** changes without any decision when enough people stop following or enforcing it.
- **Conquest or capture** replaces law sets: a Weir taken by Vessary acquires draw-rights and manor courts.
- **Unenforced law** decays: a law without capacity behind it is a dead letter, then a memory.

## 9. Authority

Authority is legitimacy plus capacity (`institutions.md` §1). People obey because they accept the right (legitimacy), fear the consequence (capacity), or gain by it. The player meets authority as particular people: a Reeve who owes their father a favour; a toll-captain who can be paid; an Oathward who cannot. Holding office puts the player on the other side: judging neighbours, with incomplete knowledge, under pressure, and living among the people judged.

## Prototype scope

- **P1:** ownership and theft as deeds with witnesses; local reputes; no courts (a caught thief is confronted by the owner: compensation, shaming, or a fight).
  - **Built (2026-12-15, `game/src/theft.ts`, DEC-0039):** theft from the crossroads stall; witnesses by keyed draw; the keeper of the stall as an office; seen or told, the keeper confronts; pay, deny (doubt, shaming or a fight) or fight; shaming, beating and killing as remembered deeds that feed repute.
- **P2:** the Compact's law set for the Sallow Weir; witnesses, evidence, reporting and suspicion; the Reeve's court with compensation, fines and outlawry; the laws on drawing, exchanges and reading; sanctuary.
- **P3:** investigation as a player activity; Trace-reading as evidence; other civilizations' law sets; changing a law through the moot.

## Interactions

- **Social:** witnesses are people with memories and loyalties; reputation is evidence.
- **Institutions:** courts, offices, decisions, capacity.
- **Combat:** arrest, resistance, punishment; self-defence as an exception.
- **Exchange and magic:** what may be bound, drawn, stored, read.
- **Knowledge:** forbidden texts and languages; investigation as research.
- **Economy:** tolls, fines, forfeiture, smuggling.

## Open questions

- How much of an NPC court hearing is played out when the player is neither party nor judge (proposal: resolved in the daily event; reported as news).
- Presenting bias in suspicion without it reading as the game endorsing it (proposal: the journal names it plainly when the character can perceive it).
- Platform content limits on depicting punishments, to be verified with the content rules before P2 (Q-0036).

## Bystanders (DEC-0047)

In a brawl at the stall anyone grown and near may step in, more readily once blood is drawn and the more merciful or bold they are. The keeper's household seizes the thief; anyone else pulls the two apart, which only postpones the reckoning. Nobody is obliged to, and most of the time nobody does.
