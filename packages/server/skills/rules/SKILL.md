---
name: rules
description: Create WHEN/IF/THEN behaviors (reactions) that respond to game events and modify state. Use when the user wants automation, triggers, event handlers, game mechanics, timers, or conditional logic.
---

# Skill: Behaviors

A behavior is WHEN (an event) / IF (conditions) / THEN (effects). `write_behavior` creates one, or updates only the given fields of an existing ID.

## When behaviors run

After each reply, in this order:
1. The reply's directives and reply-rule blocks are parsed; the precise-tracking judge decides its variables.
2. The allowed writes apply (variables skill, aiAccess).
3. Behaviors evaluate `message:user`, `message:ai`, `turn:complete`, `session:start` (first turn only) and one `state:changed` per changed variable. Effects of the behaviors that fire produce the next hop's events (their `state:changed` and emitted events), up to 5 hops (a behavior's `maxChainDepth` raises this, to at most 20). A behavior fires at most once per chain, and every behavior in a hop reads the state from before that hop's effects.
4. The turn is saved. Then background AIs (workers) run; they never delay or change this reply.

Nothing runs before the reply: there is no pre-reply event, and a behavior cannot change what the AI writes this turn. To steer the next reply, set what it will read (a `@prompt.directive`, an entry toggle, a variable in `<game-state>`).

Outside a turn: a button's `run-behavior` step raises `action:fired`, the clock raises `clock:every`, and a called AI's writes raise `state:changed`. A line a called AI, a quiet AI or a group voice adds to the story raises `message:ai` and its writes `state:changed`, so a `message:ai` behavior can fire several times in one round. Interface writes (`api.setVariable`, set-variable, choice parts) raise no event.

## Events (WHEN)

`when.eventType` picks the event; `when.match` filters on its fields.

| eventType | Fires | Match fields |
|---|---|---|
| `turn:complete` | after every reply | `turnCount` |
| `message:user` | after every reply, carrying the player's message | `content` |
| `message:ai` | after every reply (and a continued reply), carrying it; also after each line a called AI (`say: "story"`), a quiet AI or a group voice adds | `content` |
| `session:start` | after the first reply of a session (to set up state before play, use an opening's `initialVariables`) | none |
| `state:changed` | a variable changed (by the AI, the judge, a reply rule, a called AI or another behavior) | `variableId`, `oldValue`, `newValue` |
| `state:crossed` | a number variable crosses a threshold, only on the change that crosses it | `variableId`, `threshold` (a number, required), `direction` ("rises-above"/"drops-below"; omit for either) |
| `action:fired` | a button's `run-behavior` step, or `api.executeAction(id)` | `actionId` |
| `clock:every` | every N seconds while the game is open | `seconds` (`eq` N) |

```json
{
  "eventType": "state:crossed",
  "match": {
    "variableId": { "operator": "eq", "value": "health" },
    "direction": { "operator": "eq", "value": "drops-below" },
    "threshold": { "operator": "eq", "value": 20 }
  }
}
```

Match operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `every`. On `content`, `contains` ignores case, and commas (`,` `，` `、`) separate alternatives: `"search,搜索"` matches either.

Every N turns: `{ "eventType": "turn:complete", "match": { "turnCount": { "operator": "every", "value": 5 } } }` fires on turns 5, 10, 15. Plain `turn:complete` fires every turn.

## Conditions (IF)

`{ variableId, operator, value }`, joined by `conditionLogic` `"all"` or `"any"`. Operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`.

- `variableId` takes dot-paths: `{ variableId: "bag.gold", operator: "gte", value: 100 }`.
- `contains` is true when an array variable holds the value, or a string contains it.
- In a behavior, `eq` compares exactly, so an array or object never equals a literal `[]` or `{}`; test array emptiness another way (entry conditions do compare by content).
- `valueRef` compares with another variable's current value (id or dot-path) instead of `value`: `{ "variableId": "affection", "operator": "gt", "valueRef": "wariness" }`.
- A condition on a missing variable is false, so the behavior never fires.

## Effects (THEN)

### `set`

```json
{ "type": "set", "path": "health", "value": 10, "operation": "subtract" }
```

Operations: `set`, `add`, `subtract`, `multiply`, `toggle`, `append`, `merge`, `push`, `delete`.

`valueRef`: the operand is another variable's value at fire time: `{ "type": "set", "path": "hp", "operation": "subtract", "valueRef": "strength" }`.

`valueRandom`: the operand is a random draw at fire time, so it works with every operation:

```json
{ "type": "set", "path": "hp", "operation": "subtract", "valueRandom": { "kind": "range", "min": 5, "max": 15 } }
{ "type": "set", "path": "strength", "operation": "set", "valueRandom": { "kind": "dice", "count": 3, "sides": 6, "modifier": 2 } }
{ "type": "set", "path": "todays-guest", "operation": "set", "valueRandom": { "kind": "list", "candidates": ["霜月","锦织","白医生"], "cooldown": 3, "historyVar": "guest-history" } }
```

- `range`: a number in `[min, max]`, an integer unless `"integer": false`.
- `dice`: `count`d`sides` + `modifier`, from `count+modifier` to `count*sides+modifier`.
- `list`: picks one candidate; use `operation: "set"`. `weights` (same length as `candidates`, or ignored) favour some. `cooldown: N` excludes the last N picks, kept in `historyVar`: declare it as a `json` variable with `defaultValue: []` and `internal: true` so it never shows to the player or the AI. `onExhausted`: `"full"` (default, fall back to all) or `"keep"` (change nothing). `"candidatesVar": "character-pool"` draws from an array variable instead.
- Let the engine draw; never ask the AI to "pick randomly". Draw once per day on `state:changed` of a day counter, not on `turn:complete`, which re-rolls every reply.

### `emit`

```json
{ "type": "emit", "event": { "type": "ui:notification", "message": "Quest complete!", "style": "achievement" } }
```

| Event type | Fields | Does |
|---|---|---|
| `ui:notification` | `message`, `style` ("info"/"achievement"/"warning"/"danger") | a toast |
| `audio:play` | `trackId`, `action` ("play"/"stop"/"crossfade"/"volume"), `volume?`, `fadeDuration?`, `chainTo?`, `maxDuration?` | full audio control |
| `ai:context` | `message`, `role` ("system"/"user") | one-shot context for the next AI call |
| `ui:moment` | `title`, `message`, `image?`, `collect: "<list variable id>"` | unlocks a moment once (skipped when the list already holds the title); mark the list `persist: "player"` for once per player |

Any other `type` is an event other behaviors can listen for.

### @ system paths (`set` with these as `path`)

| Path | Value | Effect |
|---|---|---|
| `@prompt.directive.<id>` | `"text"` | a persistent instruction to the AI (position auto) |
| `@prompt.directive.<id>` | `{ "content", "position", "persistent", "duration" }` | position: auto/top/before_char/after_char/bottom/depth; `duration`: expires after N turns; `persistent: false` with no duration lasts one turn |
| `@prompt.directive.<id>` | `false` | removes it |
| `@prompt.entry.<id>` | `true` / `false` | switches a lorebook entry on or off |
| `@prompt.context` (alias `@ai.context`) | `"text"` | one-shot context for the next AI call |
| `@audio.bgm` / `@audio.sfx` / `@audio.ambient` | `"track-id"` | plays a track |
| `@audio.stop` | `"track-id"` | stops a track |
| `@ui.notification` | `"text"` | an info toast |
| `@rules.disabled.<id>` | `true` / `false` | turns a behavior off / back on for this session |
| `@vars.enabled.<variableId>` | `true` / `false` | a variable's enable gate (variables skill, Activation) |
| `@worldbooks.on.<worldbookId>` | `true` / `false` | switches a situation on/off for this session. Read by situations in `manual` and `keywords` mode (the same latch the player's words set; leave-keywords can still close it); no effect on `always` / `conditions` / `greeting` situations |

A directive set again with the same id replaces it; different ids accumulate, so remove old ones with `false`. A directive should add something the entries do not already say.

## Limits

| Field | Effect |
|---|---|
| `priority` | higher evaluates first (default 0) |
| `cooldownTurns` | after firing on turn T it can fire again from turn T+N |
| `maxFireCount` | lifetime limit; 1 = a one-shot story beat |
| `chance` | 0-100, rolled after every other gate passes; a failed roll uses no cooldown. 30 = a 30%-per-turn random event |
| `enabled` | `false` switches the behavior off for good; `@rules.disabled.<id>: false` cannot turn it on. To start a behavior off and switch it on in play, give it a condition on a flag variable, or turn it off with `@rules.disabled.<id>: true` and back on with `false` |

## Multiplayer: behaviors on per-player variables

In a standard multiplayer room, a behavior whose trigger, conditions or effects use a per-player variable (`perPlayer: true`) runs once for each player on that player's values: `hp ≤ 0 → alive = false` downs whoever's hp hit 0. After a reply it runs for the host, then every friend; a button press runs it only for whoever pressed. Each player has their own `cooldownTurns` and `maxFireCount`, and `message:user` hears only that player's lines of the round. A notice it raises after a reply starts with the player's name, and a `tell-ai` note with `[Name]`. Shared variables it changes add up across players (a death count). A behavior that uses no per-player variable runs once. Playing alone nothing changes.

## Module membership (worldbookId)

`worldbookId` puts a behavior in a situation (worldbook); omit for the always-on Core. A behavior in an inactive situation never fires. Membership is re-checked each hop, so a situation switched on earlier in the chain joins the later hops. Group a mechanic's behaviors in its situation instead of copying the same IF conditions onto each (lore skill).

## Data pieces

Build mechanics from these pieces; use TSX only for presentation (a stage, a minigame view). Stick a canvas sticky note on each custom part saying what it is for, the rules it must keep, its tuning numbers and how to test it, so the next AI understands it.

**Custom AI calls** (write_worldbook station, usually `{ kind: "worker", trigger: { on: "ui" } }`, on the card or a scenario):
- `sees: { variables: [ids], history: N, ownThread: true, lore: [ids], memories: [{ id, limit }] }`: what it is shown. In `variables` a variable set's id stands for every variable in it, and aiAccess does not hide anything named here. `ownThread` gives it a memory thread of its own (each phone contact, each character on a multi-character stage). `lore` hands it chosen lorebooks in place of the card's always-sent lore (`"card"` is the card's own, any other id a module's entries; a judge that should know only the rulebook gets `lore: ["rulebook"]`).
- `sees.memories` and `addsTo: [ids]`, for a game with no chat: `memories` hands it the last `limit` lines (1 to 60, default 20) of a memory the game writes to (`update_settings memories` with `kind: "transcript"`; the card's code adds lines with `api.addToMemory`). `addsTo` adds this AI's own words to such a memory each time it answers. See the tsx skill, "A scene with no chat".
- `writes: { variables: [ids] }`: the only variables it may change (a set's id stands for the set; `[]` is none; omit to leave it unrestricted). For its routed `output` fields this list is the only limit: they are written whatever the variable's aiAccess. For an AI that writes `[id: …]` directives in its reply it narrows further and aiAccess still applies.
- `pieces: [{ conditions, text }]`: prompt text added only while the conditions hold (language decay at a value, a warmer tone at high affection).
- `output: [{ name, type: text|number|choice|list, options?, min?, max?, hint?, to? }]`: the answer as JSON, validated (choices must be in `options`, numbers clamped), each field routed: `{kind:"say"}` (its words), `{kind:"variable", variableId, op: set|add|push}`, `{kind:"event", name?}`. A worker the turn wakes (`turns`, `conditions`, `after`, `module-closed`) takes `output` and `sees.variables` the same way: its fields are written after the reply is saved (behaviors react), so the reply AI sees them next turn at the earliest, and other AIs read its answer as `name: value` lines.
- `say`: `"story"` (a chat message), `"none"`, or a channel name the card hears with `api.onAiOutput(channel, cb)`.
- `onError: { timeoutSec, retries, fallback: [lines], randomChoice, fallbackModel }`, and `cooldownSec`. `timeoutSec` is one try's limit, 1.5 to 120 seconds (default 25, fractions allowed). `retries` defaults to 1, or 0 when `timeoutSec` is under 5: one try, then the fallback line. `fallbackModel: "player"` tries once on the player's model when its own model cannot serve.
- `model`: omit it to use the session's summary model. A station may run on its own model: give an exact catalog id; a player whose plan cannot run it gets the default summary model. `temperature` (0–1.5, default 0.2) and `maxTokens` (50–4000): leave both out for a judge, scorer or AI seat choosing a legal move. Raise `temperature` only for varied prose (a character's chat lines, ~0.7–1.0) and `maxTokens` only if answers get cut off. Out-of-range values are rejected.
- The card calls it: `const r = await api.callAi("名字", input)` → `{ text, fields, fallback }` (null when not in play, cooling down or busy). A button step 「叫一个 AI」 (`run-ai`) calls it without code.
- A card can have several AIs that answer the player (scenario narrators, group voices); any AI on the card may name its own model.

**Behaviors**:
- A button's 「让一条行为生效」 step can pass values: params `{ 商品: "伞", 价格: "{{price}}" }`. The behavior reads them as `{参数.商品}` / `{参数.价格}` in condition values, effect values and notices. A value that is only the token keeps its type (numbers stay numbers).
- `elseMessage`: shown to the player when the event happens but the conditions fail ("金币不够，要 {参数.价格}").
- `custom: true` (自定义 on the canvas): a slot declared for code, implemented by its `code` or by the interface calling `api.executeAction(id)`. Its effects do not run. Keep `custom` set when you implement it.
- `code`: JS run in the card's sandbox when the behavior fires, only while the game is open: `ctx.vars`, `ctx.get(name)`, `ctx.set(name, v)`, `ctx.add(name, n)`, `ctx.push(name, x)`, `ctx.toast(text)`, `ctx.say(text)`, `await ctx.callAi(ai, input)`, `ctx.random(a, b)`. Only for what conditions and effects cannot say.

**Memories**: a card remembers in four ways, each made by a field above and never created on its own: the conversation (always there), a scenario's own memory (a narrator station with `history: "own"`, or several sharing a `memoryPool`), an AI's own thread (`sees.ownThread`), and a worker's notes (a background worker, read by an AI with `inputs: [{ kind: "worker", from }]`). update_settings `memories: [{ id, name, note? }]` only names them for the creator (`{ id: "pool-cellar", name: "What the Rat King remembers" }`); it changes nothing the AI reads.

**Reply rules** (update_settings `replyRules`): catch `<状态>…</状态>` / `【状态】…【/状态】` / a regex in the AI's reply, `hide` it, and route it: `{kind:"fields"}` (each `名字: 值` line into that variable, within the AI's write limits), a named variable (written whatever its aiAccess), an event, or a channel. Tell the AI in an entry to write the block. `speakerBubbles: true` splits a reply into a bubble per speaker (`沈霏：…` lines).

**Turn-taking games with AI players** (cards, werewolf, liar's bar): one custom AI per seat; each seat's private hand in an `aiAccess: "none"` variable shown only to that seat through `sees.variables`; its move as a `choice` field whose `options` are the legal moves, with `onError.randomChoice: true` so it always moves; the move routed to an event or variable. Run the round in a code behavior on the player's action:
```
for (const seat of ["玩家一", "玩家二", "玩家三"]) {
  const r = await ctx.callAi(seat, `轮到你。桌上：${ctx.get("桌面")}`);
  if (r) ctx.push("出牌记录", `${seat}:${r.fields.move}`);
}
```
A narrator AI (`say: "story"`) can then be called with what happened: the code decides, the AI narrates.

## 自定义 slots: declared on the canvas, implemented by code

A situation whose station is `{ kind: "custom" }`, or a behavior with `custom: true`, is a slot the creator declared by picking 自定义: they are asking for code. Its sticky note says what it should do; get_world's CUSTOM SLOTS says what implements it so far and how (a custom AI: `api.ai.complete({ ..., worldbookIds: ["<module id>"] })` in the rootComponent; a custom behavior: its `code`, or `api.executeAction("<id>")` from the interface).

Read the note first, implement it in code, and leave the slot's kind as it is. If a data piece above would do the job better (a worker station with `callAi`, a button step), say so and offer the swap; do not convert the slot on your own.

## Patterns

- One-shot milestone: `state:crossed`, or `state:changed` + conditions, with `maxFireCount: 1`.
- Plot shift: `@prompt.directive.<id>` with the new instruction.
- Sequencing: `@rules.disabled.<id>` turns behaviors off and on.
- Phase-scoped variables: `@vars.enabled.<id>` brings variables in and out of play (dungeon loot, a mid-broadcast score).
- Player commands: `message:user` with `contains` on `content` ("search", "rest").
- Passive systems: `turn:complete` + conditions for regen, decay, upkeep.
- Audio: `@audio.bgm` for simple play, `emit audio:play` with `chainTo` for an SFX into BGM.

## Anti-patterns

- **No `maxFireCount` on a one-shot beat**: `state:changed` + "hp ≤ 0" fires again on every later change while the condition holds; `state:crossed` fires again each time the value crosses back and over.
- **`cooldownTurns` for a periodic tick**: use the `every` match on `turnCount`.
- **Cycles**: within one chain each behavior fires once, so A → B → A cannot loop, within a turn or across turns. Each fires again only on a new event.
- **`state:crossed` without a number `threshold`**: it never matches.

## Checklist

- [ ] `when.eventType` is one of the eight above or the `type` of an event a behavior emits; `when.match` uses the right operators and value types
- [ ] `action:fired`: the `actionId` is wired to a button or `api.executeAction`
- [ ] Every `variableId` (in match, conditions, `valueRef`) exists
- [ ] Every effect `path` is a real variable id or an @ path above
