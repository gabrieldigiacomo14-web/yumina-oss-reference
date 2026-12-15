---
id: SYS-ECON
title: Economy and professions
status: decision (delegated)
version: 1.0
depends_on: [SYS-SIM, SYS-ITEMS, SYS-PROG, WLD-ECOLOGY, WLD-GEO, DEC-0008]
affects: [SYS-INST, SYS-SOCIAL, SYS-LAW]
---

# Economy and professions

**Scope:** how goods are produced, moved, priced and consumed; how people (the player included) earn a living; money, credit and debt; shocks; and the limits that keep the economy from being broken by a patient player.

**Position.** Prices are not a table. They come from stocks and needs, region by region, updated in the daily regional event. The player is one more producer, trader and consumer, small at first. Numbers are placeholders.

## 1. Money and measures

- **Coin of the west (DEC-0046):** **copper (cp), silver (sp) and gold (gp)** at a hundred to one: 100 cp = 1 sp, 100 sp = 1 gp. The structure follows the director's Eldoria world: every sum is kept as one whole number of coppers, so change is always exact, and a purse is shown as `X gp | Y sp | Z cp`. The scale is the Sallow Vale's own, not Eldoria's: a labourer earns about a dozen coppers a day, so a silver is a week's work and a gold piece is years of it, a coin most of Hollin never handles. The Compact, Vessary and the League mint their own; once other regions are in play (P2) foreign coin is taken at a changer's fee and its rate moves with silver content and trust.
- **Reference values in the Sallow Vale, 812 UA** (placeholders; the market moves them):

| Thing | Price |
|---|---|
| A labourer's day | 12 cp (16 at harvest) |
| A journeyman smith's day | 24 cp |
| A loaf (a day's bread for one) | 2 cp |
| A day's plain food and ale | 4 cp |
| A night at the inn, with supper | 8 cp |
| A pair of shoes | 32 cp |
| A good knife | 40 cp |
| A woollen cloak | about 1 sp |
| A spear / a short sword | 1 sp / 6 sp |
| A sheep / a cow / a dray ox | 72 cp / 4 sp 32 cp / 6 sp 72 cp |
| A year's rent of a cottage and garden | 2 sp 88 cp |
| A cottage / a workshop in Hollin | 29 sp / 77 sp |
| A store of mana (glass phial, 10 units) | 1 sp 50 cp |
| An hour of a hedge-mage's work | 48 cp and upward |

- A labouring household lives on about 29 sp a year and saves little. The P0 character's twenty coppers are less than two days' wages.
- **Not yet:** banks and deposits (Hollin has none; a counting-house in a larger town is a P2 institution, and money in it is never also in the purse), coin as separate pieces needing change, and trade bars.
- **Much exchange is not coin:** barter, labour dues, shares of harvest, tallies at the alehouse. The system records obligations as well as coins.

## 2. Regional markets

Each region holds, per good: **stock**, **daily production**, **daily consumption**, **base price**, and the current **price**.

```
cover   = stock / max(1, daily consumption)            days of supply
price   = base × clamp( (target cover / cover) ^ elasticity , 0.25 , 6 )
```

- Target cover and elasticity differ by good (grain: 120 days, steep; knives: 300 days, shallow).
- **Seasonality** arises on its own: grain is cheap after Sheaf and dear in Hollow; eels are cheap in Mast.
- **Buying and selling move stock**, so the player's own trades move prices: selling forty knives in Hollin collapses the knife price for a year; buying all the grain before winter raises it, and people notice who did it.
- **Quality and condition** scale price; distinctive or stolen goods sell at a discount or not at all near home.
- **Local markets within a region** (Hollin's sixth-day market, a village with no market) apply a spread and availability on top of the regional numbers: a village has no sword for sale at any price.

- **Built so far in P1 (2026-12-15, DEC-0041):** stock-based prices for ten goods; a harvest made by each harvest day's weather; bread made in proportion to what barley allows; 48 households with savings, trade wages that follow the price of what they sell, bread at the day's price, and hunger when it cannot be paid for. Barley answers scarcity by the square root.

## 3. Production chains

Goods come from somewhere and become something:

```
ore (Greyfen bog iron) + charcoal (Hangerwood) → bloom → bar iron → tools, nails, blades
flax → retted fibre → thread → linen → clothing
wool (heath, Kheld trade) → yarn → cloth → fulled and dyed cloth → cloaks
barley → malt → ale;  grain → flour → bread
hides + oak bark → leather → shoes, harness, jacks
reed → thatch; withy → baskets, hurdles, eel-traps
eels → smoked eels → export downriver
mana (rich ground or the sea) → stores → workings and enchantments elsewhere
```

- Each step is a **recipe** (`items-materials-crafting.md`) run by households and workshops with labour, tools, a station and skill. Output per day follows the same crafting rules as the player's work, aggregated.
- A missing input stalls everything downstream: no charcoal, no iron; no iron, dear ploughshares; dear ploughshares, a worse harvest next year.
- **Land and labour are finite.** Each settlement has fields, pasture, woodland rights and working hands; allocation shifts slowly toward what pays.
- **Mana is an input** where it is used, drawn under each civilization's rules (the Fallow allowance, a Vessarine draw-right, a tide-well licence), and over-drawing lowers yields (`ecology-and-bestiary.md` §2). The store trade moves possibility from the coast inland: the League's fortune and a slow harm to its shores.

## 4. Trade

- **Traders** (named merchants, carriers, pedlars, ship-masters) move goods when `price there − price here > transport + tolls + risk + margin`.
- **Transport** has real costs: a pack horse carries 100 kg at 30 km a day and eats; a cart needs a road; a barge moves ten carts' load downstream cheaply; winter closes passes; floods close fords.
- **Tolls and law:** the Sallowmouth toll takes a tenth of what goes to sea. Smuggling exists as the same calculation with a different risk.
- **Risk:** bandits, wolves, spoilage, war. Dangerous roads raise prices at their far end, which is a direct way the player's deeds (clearing a road, or preying on it) show up in bread prices.
- **News lag:** traders act on reports, which are old. Being first with true news is profitable.
- **Arbitrage is real and bounded:** small gaps are already traded away by NPCs; large gaps exist only where there is a reason (danger, law, ignorance, a missing bridge), and exploiting them means dealing with the reason. Each trade moves both prices toward each other.

## 5. Making a living

A profession is not a class. It is how a character spends working time, and it follows from skills, tools, place, standing and ties.

| Way of living | How it works | Typical income (Vale) | Needs |
|---|---|---|---|
| **Day labour** | A work activity paid by the shift; whatever is in season | 3 c a day | Health |
| **Service** | A yearly hire (farm servant, maid, guard) with board | 12–20 s a year and keep | A master; a term contract |
| **Apprenticeship** | Years of work for teaching and keep | Keep; learning with a teacher bonus | A master's consent; a sworn term |
| **A trade** (smith, weaver, brewer, tanner, mason, healer, scribe) | Own or rent a workshop; buy inputs; make; sell or take commissions | 20–48 cp a day, uneven | Skill, tools, premises, custom (customers), a guild's or the Reeve's leave in towns |
| **Land** (farming, herding, eel-fishing, forestry) | Own, rent or hold land by service; the yearly round | A living in kind; cash from surplus | Land rights, stock, hands at harvest |
| **Trade and carrying** | Buy, move, sell | Variable; capital at risk | Capital, animals or a boat, news |
| **Skilled service** (guide, hunter, soldier, Tallier, clerk, tutor, seer of ground) | Paid by the task, the season or the office | 16 cp a day to 19 sp a year | Reputation |
| **The art** (workings for hire, enchanting, healing) | Commissions, within local law on drawing | High and irregular | Skill; allowance or licence; trust |
| **Office** | Stipend, fees, influence | By office | Election or appointment |
| **Rent and lending** | Income from property and loans | By wealth | Wealth; enforcement |
| **Crime and begging** | Theft, poaching, smuggling, fraud; alms | Variable | Risk of the law (`law-crime-authority.md`) |

**Work as activity** (DEC-0008): a shift runs in parts of ten minutes; its output depends on skill, tools, fatigue and the critical operations inside it; it can be interrupted; it trains the skills used, within the daily learning limits. The P0 forge shift is the pattern.

**Employment is a relationship:** masters and servants have Trust, Respect and Obligation; wages can be late; a good hand gets taught, recommended and remembered in a will.

**Custom (clientele)** is built by reputation and lost by bad work. A new smith in a town that has one starts with almost none.

## 6. Property, credit and debt

- **Property** is recorded ownership of items, animals, buildings and land rights, by person, household or institution. Land is held by the local form: freehold, lease for a term, tenancy by service.
- **Credit** runs on Trust and standing: a tally at the alehouse, goods on account, a loan from kin (cheap, costly in Obligation), a loan from a lender (interest, a pledge).
- **Debt is a contract** using the same contract machinery as exchanges (`law-of-exchange.md`): principal, term, interest, pledge, witnesses, and what happens on default (seizure, service, shame, court). Interest in the Vale: 10–20% a year with a pledge; more without. Lenders price lifespan: a Tirrik pays more for a ten-year loan than a Sett.
- **Borrowing from one's own future** (the metaphysical Borrowing) is a different thing with its own law, and is a regulated trade in the League.
- **Default and ruin** are real: seizure of goods, loss of standing, flight, debt-service. So is recovery.
- **Taxes and dues:** tithe to the Weir (a tenth of harvest), market tolls, the muster, labour on the flood works; in Vessary, rent, fines and the draw-right fee.

## 7. Shocks and recovery

Shocks come from event rules (`world-simulation.md` §5) and propagate through the model:

| Shock | First effects | Later effects | Stabiliser |
|---|---|---|---|
| Harvest failure | Grain price doubles to sextuples; livestock sold cheap | Debt, land sales, hunger, sickness, migration | Imports drawn by price; granary laws; fewer mouths |
| Murrain (animal plague) | Meat cheap then dear; no oxen to plough | Smaller harvest next year | Restocking by trade |
| War or raids | Men mustered; roads shut; iron and horses dear | Unsown fields; refugees | Peace; high wages for survivors |
| A mine or wood exhausted | Input price rises | Trades move or decline | Substitutes; new sources |
| Thinning ground | Yields fall slowly | Abandonment, then recovery of the land | Fallow |
| A new route, bridge or peace | Prices converge | Winners and losers | — |
| Coin debased | Prices rise in that coin | Flight to other coin and barter | Recoinage |

Targets for the regional model with no player: Hollin's grain price stays within 0.5–3 times base in nine years of ten; a failed harvest shows in prices within a month and in deaths within the year; a region recovers its population after a 25% loss in 40–80 years.

## 8. The player's scale

- **Start small.** One pair of hands earns a labourer's living.
- **Grow by means the world has:** skill (better work, better pay), tools and premises, hired hands and apprentices (each a person with wages and a will), land, partners, capital, office.
- **An enterprise** (a forge with three hands, a carrying business, an estate) runs in the regional event when the player is elsewhere, managed by a named person whose skill and honesty matter. The player sets policy; reports arrive as news; managers can cheat or excel.
- **Wealth has costs and reach:** taxes, thieves, envy, dependants, lawsuits; and with it patronage, office and influence (`institutions.md`).

## 9. Limits against exploitation

- **Finite demand and stock** (§2): no infinite money from one recipe.
- **Trades move prices** on both ends; NPC traders already exploit ordinary gaps.
- **Time is the real currency:** every activity takes game time, and needs, aging and the world move on.
- **No selling to an invisible shop:** every buyer is a household, trader or institution with a purse; a village cannot buy ten silver's worth of anything.
- **Save-reload does not reroll** prices or outcomes (DEC-0004, DEC-0011).
- **Magic is not free production:** workings cost mana from a rationed commons, and conjuring value from nothing violates the Law of Tendency's price; enchantments run down.
- **Conspicuous hoarding and cornering** are noticed and have legal and social answers.

## Prototype scope

- **P0:** coppers; one paid shift.
- **P1:** money; ten goods with stock-based prices in one region; a sixth-day market; buying and selling with price impact; three ways of living (day labour, the forge, gathering and selling); food and lodging costs; a simple debt contract.
- **P2:** production chains for iron, cloth and bread; named traders and one trade route with tolls; property and rent; an enterprise run in the player's absence; two shocks.

## Interactions

- **World simulation:** the market and production steps of the daily regional event.
- **Items:** value, recipes, quality.
- **Ecology:** harvests, fish, game, fuel, mana.
- **Social:** credit, employment, custom, reputation.
- **Institutions and law:** guilds, tolls, taxes, courts, draw rights.

## Open questions

- Whether prices are per region or per market town (proposal: per region with per-settlement availability).
- How many goods the first full release tracks (target 60–80).
- Whether NPC households track coin individually at L2 or as a wealth band (band, per `world-simulation.md`).

## Trade between regions in P2 (DEC-0049)

The middle vale no longer makes everything it uses. Iron, mana stores and most cloth come up or down the river; barley and cheese go down to Sallowmouth. Barge fleets buy where a good is cheap and sell where they last saw it dear, so a shortage is answered only as fast as the barges learn of it and can reach it. The Tolbridge toll, the iron ships and the fulling mill are levers the world can pull: a closed Tolbridge doubles the price of iron in the vale within a year.

Sallowmouth deals in Vessarine coin; Compact money goes through a changer at 5 in the hundred each way, more when Tolbridge is tense (DEC-0053).
