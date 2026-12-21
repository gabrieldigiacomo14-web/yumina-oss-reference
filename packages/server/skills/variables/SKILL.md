---
name: variables
description: Create and manage game state variables (stats, inventory, flags, relationships). Use when working with HP, gold, scores, tracking, behaviorRules, or any numeric/boolean/string/JSON game state.
---

# Skill: Variables

## Types

| Type | For | Notes |
|------|-----|-------|
| `number` | stats, resources, affinity | Set `min`/`max`: every write is clamped to them. |
| `boolean` | flags | behaviorRules say exactly what sets and clears it. |
| `string` | location, phase, mood | List the allowed values in behaviorRules, or give `options` so precise tracking can pick one. |
| `json` | inventories, rosters, nested state | `defaultValue` `[]` or `{}`. Never precise-tracked: the story AI writes it with directives. |

JSON operations: `merge` (into an object), `push` (onto an array), `delete` (an object key, or an array index as a number), and dot-paths for nested fields (`factions.ember_court.affinity`, `inventory[0].qty`). Use separate variables instead of one JSON object when each value needs its own behaviorRules, min/max, precise tracking or interface part.

`formula` (numbers; the variable panel calls it 用别的变量算出它 / Work it out from other variables): worked out by the engine after every change, e.g. `min(40, 40 - len({dead-names}))`; the AI reads it and never writes it. Use it instead of asking the AI to keep a derived number in step. `persist: "player"`: kept across every playthrough of the card (clears, endings, collected CGs).

## behaviorRules

behaviorRules tell the story AI, and the precise-tracking judge, when and how much the variable changes. The AI is shown each readable variable's id, name, value and behaviorRules; never its `type`, `min`, `max` or `description`. So write the bounds into the rules ("never below 0", "max 100", "0 = death").

Describe meaning, not syntax: the engine teaches the AI the `[id: op value]` directive format itself.

| Bad | Good |
|-----|------|
| "Changes during combat. Use [hp: subtract X]." | "Decrease 5-15 on minor injuries, 20-40 on major wounds. Increase 10-25 on rest/healing. 0 = death (narrate dramatically). Never below 0 or above 100." |
| "Goes up sometimes" | "Increase 5-10 when player helps NPC. Decrease 10-20 on betrayal. At 80+ they confide secrets. At -50 they become hostile." |
| "Track items" | "Array of { name, qty }. Push new items; remove a used-up item by its index. Max 10: if full, make the player drop one first." |
| "time-of-day changes" | "One of: morning, noon, afternoon, evening, night. Advance when the player rests or travels." |

Include the ranges, what triggers a change, the bounds, and what each threshold means in the story. A JSON variable's rules describe its shape (keys and allowed values), or the AI writes inconsistent objects. Vary sizes by severity (minor ±5, major ±20); symmetric ±5 for everything reads as mechanical.

## aiAccess: what the story AI may do

| Value | In `<game-state>` | Story AI's directives | Use for |
|-------|------------------|--------------|---------|
| `write` (default) | yes | applied | What only the AI can judge: affinity, mood, story outcomes |
| `read` | yes, marked `(read-only)` | dropped | State the AI narrates but never changes: phase, rating, settlement results |
| `none` | no | dropped | Ledgers, counters, hidden hands, interface state |

aiAccess gates only the story-facing AIs: the card's narrator, a scenario's narrator and group voices (their `[id: …]` directives), plus precise tracking (`read`/`none` are never judge-tracked) and a reply rule's `fields` route. It does not gate:
- behaviors, including code behaviors (`ctx.set`);
- the interface (`api.setVariable`, set-variable and choice parts);
- a called AI's output fields routed to a variable (`output[].to: { kind: "variable" }`): the creator routed them, so they are written whatever the variable's aiAccess. Only the AI's `writes.variables` narrows them (rules skill, Data pieces);
- a reply rule that routes a block into a named variable.

A called AI's `sees.variables` also shows it `none` variables. A worker the turn wakes writes variables only through `output` fields routed to them, the same way (only `writes.variables` narrows them). It writes after the reply is saved, so the reply AI sees the change next turn at the earliest. Without `output` its answer is a note other AIs read.

So "AI writes this from structured output" is fine on a `read` or `none` variable. Use `read`/`none` instead of behaviorRules prose like "never change this": prose is a hope, aiAccess is enforced. The AI should write only what only the AI can judge; phase machines, settlement math and reward ledgers belong to behaviors with `read`/`none` variables. `read`/`none` variables need no update rules; a `read` variable's behaviorRules, if any, say how to narrate it. Every `write`/`read` variable is in the prompt each turn by default (`settings.variablesToAi`), so `none` also saves tokens.

## precise: 精准追踪

On by default for a new `number` or `boolean` variable and a `string` with `options`. After each reply a small decision model reads the turn and its behaviorRules and sets the value: a number moves at most `deltaDown`/`deltaUp` per turn (the variable panel's 每回合最多降 / 每回合最多涨) (default 15% of max−min, or 10 without a range; the two together at most 254), a string picks one of `options`. The story AI then sees the variable as read-only, so it moves even on models that forget directives.

Pass `precise: false` for a value something else owns (a counter a behavior ticks, a pick the player makes in the interface) or one that must jump further than its window in one turn. `read`, `none`, `internal`, `formula` and `json` variables are never precise-tracked; `scope: "setup"` variables are not by default.

## Activation: when the variable is in play

Same shape as a worldbook's activation; omit for always.
- `{ "mode": "manual" }`: in play while its enable gate is on: `enabled` (default true) until a behavior sets `@vars.enabled.<id>` to true/false. The gate applies to every mode.
- `{ "mode": "conditions", "conditions": [...], "conditionLogic": "all" }`: in play while the conditions hold. `valueRef` works, and a variable may gate on itself ("show rage only while > 0").
- `{ "mode": "greeting", "greetingIds": [...] }`: only in sessions started from those openings.

An inactive variable leaves `<game-state>` and the player's panel and rejects the story AI's writes, but keeps its value: conditions, behaviors and the interface still read it. To reset it too, have a behavior `set` it.

`worldbookId` puts the variable in a situation (worldbook); omit for the always-on Core. While that situation is inactive the variable is inactive, on top of its own activation and enable gate. Prefer it to per-variable conditions when a whole mechanic switches on and off together (lore skill).

Example, a dungeon: `phase` is `aiAccess: "read"` (behaviors advance it, the AI narrates it); `stream-score` has `{ mode: "conditions" }` on `phase` so it appears only mid-broadcast; the reward ledger is `none`, with the settlement math in behaviors.

## Sets

`set` files the variable in a named group: `"set": { "id": "tavern-stats", "name": "Tavern stats" }` the first time (this creates the set on the card), `"set": "tavern-stats"` after that, `""` to take it out. A set is grouping only; gating, persistence and who may write stay `worldbookId`, `persist` and `aiAccess`. Its id stands for every variable in it in a custom AI's `sees.variables` and `writes.variables`, including variables added later.

## Per-opening starting values (routes)

`defaultValue` is the baseline. Each opening (greeting) can override starting values for its route through `initialVariables` on the greeting (`write_entry`), e.g. `{ "route": "mayu" }`; the editor edits them under **Variables → Per-opening values**. The chosen opening is tracked as `activeGreetingId` (safe across revert and branch). See the lore skill, "Building routes".

Choosing an opening resets session state to that opening's snapshot. A value the interface wrote before the pick (the cast chosen on a start screen) is wiped unless the variable has `scope: "setup"`, the only scope kept across an opening switch, revert and branch. See world-design Pattern 7.

## Multiplayer variables (每个玩家各一份)

In a story-mode multiplayer room (multiplayer skill) all players share the host's session and one game state. Anything that belongs to one player gets `perPlayer: true`, and every player has their own value:

```json
{ "id": "hp", "name": "HP", "type": "number", "defaultValue": 100, "min": 0, "max": 100, "perPlayer": true }
```

- Every player starts from `defaultValue`. Playing alone, it is an ordinary variable.
- The interface reads and writes the viewer's own value (`api.variables.hp`, `api.setVariable("hp", …)`).
- The AI sees `hp (per player): Mira=80 | 骑士 (Tao)=55` and changes one player's with `[hp@Tao: …]`; the plain id is the host's. The platform teaches this syntax; behaviorRules only say what the value means.
- Behaviors that use it run once per player on that player's value (rules skill, "Multiplayer").
- `{{hp}}` in entries reads the host's value.
- It is not secret: card code can read every seat (`api.variables.__players`). Hidden roles and secret hands belong in a custom-mode rules file.
- A formula variable cannot be per player.

Good uses: a character sheet (name, class, stats), each player's bag and gold, an NPC's affinity toward each player, each player's quest step or route, and the flag that says their character is made (gates the creation screen). Shared state (time, place, world events, NPC states) stays in ordinary variables. A rules-mode game keeps its state in its rules file.

## Anti-patterns

- **A `write` variable with no behaviorRules**: neither the AI nor the judge knows when to move it. Write rules, or make it `read`/`none` if behaviors or the interface own it.
- **A duplicate of existing state**: if `hp` exists and the creator asks for "a health stat", extend `hp`.
- **A number nothing reacts to**: if no entry, behavior or interface part uses it, skip it or tie a threshold to it.

## Checklist

- [ ] ID is kebab-case English (`-` and `_` only); the display name can be any language, and the ID is not already used
- [ ] Type fits; numbers have min/max; `defaultValue` matches the type (100 not "100"; `[]` not `{}` for an array)
- [ ] `write` variables have behaviorRules with ranges, triggers and bounds
- [ ] aiAccess matches the owner: AI-judged `write`, engine-owned but narrated `read`, bookkeeping `none`
- [ ] Precise tracking fits: a window wide enough for the biggest swing, or `precise: false`
- [ ] Something in the card reacts to it
