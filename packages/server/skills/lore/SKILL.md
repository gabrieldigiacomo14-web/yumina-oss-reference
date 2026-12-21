---
name: lore
description: Design layered worldbuilding AND multi-route cards — worldbooks (knowledge bases), per-opening routes/scenarios, activation gating, factions, timelines, discoverable lore, frontend lore toggles. Use when the user wants worldbuilding/canon/factions/locations/history, OR multiple knowledge bases / worldbooks / routes / scenarios / branching openings, worldbook activation conditions, or player-controlled lore (LoreButton/LoreSlot).
---

# Skill: Lore Design

Plan lore as a layered system, not a pile of entries. Read what exists before replacing it.

## Where to Put Lore

| Lore type | Section | Why |
|-----------|---------|-----|
| Core canon, character identity, scenario | system-presets | Sent every turn; providers that cache prompts charge little for it after the first turn |
| Discoverable knowledge (factions, locations, items, history) | chat-history + keywords | Sent only while a keyword is in the recent messages |
| Format enforcement, critical reminders | post-history | Closest to the reply; use sparingly |

## Modules (Worldbooks / Knowledge Bases) — one card, many worlds

A worldbook (the editor calls it a 情境) is a named module holding **entries + variables + behaviors + openings**. While it is inactive, its entries leave the prompt, its variables leave `<game-state>` (values kept), and its behaviors never fire. One activation rule gates a whole mechanic, country, route or chapter. Each module shows as a container node on the Studio canvas.

- Membership is `worldbookId` on the member: write_entry / write_variable / write_behavior take `{ worldbookId }`; a greeting entry's `worldbookId` files that opening under the module. Members without one live in the always-on **Core**.
- `activation` modes:
  - **always**: always on.
  - **conditions**: on while variable conditions pass (`route == "mayu"`); same shape as entry `conditions`.
  - **greeting**: on when the player started on one of its `greetingIds`.
  - **keywords**: opens when the player's newest message contains one of its `keywords` and stays open (a door: 「传送·医院」); `leaveKeywords` close it; `exclusive: true` closes the other exclusive keyword modules when this one opens.
  - **manual**: the card's interface or a behavior (`@worldbooks.on.<id>`, rules skill) switches it.

### Two-layer gating

Module activation is the **outer** gate, checked first. Each surviving entry's own trigger (`alwaysSend` / `keywords` / `conditions`) runs inside the active set:

- An always-send entry is sent only while its module is active.
- A keyword or condition entry in an active module still needs its keyword or condition.

So two contradictory route modules both on `always` inject both; gate them by opening or condition. Member variables and behaviors follow the same outer gate.

### Building routes

"One card, multiple routes" uses two mechanisms, usually together:

1. **Greeting-bound module**: activation `greeting` with the opening's greeting `id`(s). Picking that opening turns it on; the other routes stay off.
2. **Opening seeds variables**: a greeting's `initialVariables` (`variableId` → starting value) is written into state when that opening is chosen. Use it for a route flag (`route = "mayu"`) that `conditions` modules, conditional entries and the frontend read.

The chosen opening is stored by the engine (`activeGreetingId`), so greeting activation survives revert and branch. Keep "current route" in a declared variable (via `initialVariables`) or the greeting binding, never in an ad-hoc field. Creators edit per-opening values under **Variables → Per-opening values**.

### 模块总控 (station): a module that is its own AI

A module is a folder by default: its entries and variables join whichever AI is narrating, and almost every module should stay that way. A `station` makes it one of the card's AIs.

```
write_worldbook { id: "wb-dungeon-1", station: {
  kind: "narrator",            // answers the player while this module is active
  model: "…",                  // usually omit; an exact catalog id, see below
  onClose: "archive",          // the default for a narrator
  archivePrompt: "务必记录死因、拿到的道具、欠下的人情",
  inputs: [ … ]                // what context flows in
}}
```

**A module is a run.** A narrator's activation span is one attempt. When the module deactivates (its conditions stop matching, e.g. `active-dungeon-id` changes), that span leaves the AI's context and is replaced by one generated summary (【副本记忆 · 模块名 · 第N次】…); the player's transcript keeps every word. Re-activation starts attempt #2 clean. This is the infinite-flow wipe (无限流); `onClose: "keep"` opts out.

**Whose settings an AI uses.** Every AI on a card follows the player's own settings unless the author sets a value:
- `model`: omit it. A narrator then uses the player's model; a background AI (worker, including quiet and ui ones) uses the session's summary model. Set one only when the job needs it, as an exact id from Yumina's model catalog (unknown ids are rejected; never guess one). It is a request: a player whose plan cannot run it falls back (a narrator to the player's model, a background AI to the default summary model). The write result says when the model is above the free plan; tell the creator.
- `temperature` (0–1.5) / `maxTokens` (50–4000): background AIs only. Absent: temperature 0.2 and the kind's default length (800 for a custom AI, 900 behind the scenes). Leave them out for bookkeeping, judging, summaries and briefings. Raise `temperature` to 0.7–1.0 only for varied prose (a quiet narrator's ambient lines, NPC chatter); raise `maxTokens` only when answers get cut off. Out-of-range values are rejected.
- A **narrator** ignores `temperature` / `maxTokens` (the write result says so): it answers with the player's sampling and reply length.
- Never set these just to "tune" a card. Card-wide story sampling is `update_settings { samplingPolicy }` and stays "player" unless the creator asks for a fixed style. To suggest the model a card was written for, set `update_settings { recommendedModel }` (exact catalog id, shown to players as a suggestion).

**Who answers the player.** The room the player talks into is the first active module (by `order`) that is a narrator or has AIs living in it; otherwise the card itself. AIs placed with `host` answer one after another: `host: "card"` answers after the card's narrator whenever the card is the room (no situation with its own AIs is on); `host: "<situation id>"` answers while that situation is on, instead of the narrator (`narratorHere: true` keeps the narrator too). Two or more voices in a room make a group chat. Two dungeons with a narrator each means dungeon 1's AI never sees dungeon 2's context; model and inputs are per module.

**Memory pools.** By default every narrator remembers the whole conversation. `memoryPool: "<name>"` narrows a narrator to the runs of every module naming the same pool: `"pool-ab"` on A and B means inside A the AI has A's and B's runs and nothing from C or D. A pool used by one module alone is the tower: an AI that has never heard of the town. A pool is a view: messages never leave the transcript, and a narrator with no pool (the town) still sees everything. One-way reading across pools is what `inputs` is for.

**Workers are background AIs.** `kind: "worker"` never speaks to the player. Turn-driven triggers (`turns`, `conditions`, `after`, `module-closed`) run it after the reply is saved; `ui` runs it when the screen calls it; `quiet` after its idle seconds. What it writes becomes context other modules can read. With `output` fields it answers in JSON and each field goes where it is routed, so it can set variables (narrowed only by `writes.variables`) and behaviors react; it also sees its `sees.variables`, and other modules read its answer as `name: value` lines. Its writes land after the reply is saved, so the reply AI sees them next turn at the earliest:

```
write_worldbook { id: "wb-chronicler", station: {
  kind: "worker",
  trigger: { on: "module-closed", from: "wb-dungeon-1" },
  task: "把刚打完的这一轮压成三行，只留因果和人情，写给下一个副本的叙述者看。",
  inputs: [{ kind: "memory", from: "wb-dungeon-1" }]
}}
```

The worker's own entries are who it is (史官 / 情报员 / 心理医生); `task` is the job. **A worker with no task or no trigger never runs**, and the world snapshot flags it; check there before assuming a briefing is late. Other triggers: `{ on: "turns", every: N }`, `{ on: "conditions", conditions: […] }` (rising edge only, so a condition that stays true does not bill every turn), `{ on: "after", from: "<module id>" | "core" | "*" }` (`"*"`: after whichever AI answered, the editor's default 任何 AI 回复之后), `{ on: "quiet", seconds: N }`, `{ on: "ui" }`.

**`inputs` are the wires** the creator sees between modules on the canvas. Workers on `ui` or `quiet` ignore them (a `ui` one sees what its `sees` gives it; a `quiet` one reads the story). Each is `{ kind, from, as?, limit? }`:

| kind | what flows | cost |
|---|---|---|
| `memory` | the source module's archived past runs | cheap; start here |
| `worker` | a worker module's written outputs | cheap |
| `variables` | a snapshot of the source's variables (`from: "core"` for the card's own) | free |
| `transcript` | the source module's raw messages, last N (`limit` required, max 40) | expensive; a long dungeon will not fit |

`as: "history"` (default) reads as the protagonist's lived past (carrying your memories from dungeon 1 into dungeon 2). `as: "lore"` reads as an archive or hearsay about it (a rumour board, case files, a chronicler briefing a stranger). Pick by whether the receiving AI was there.

Design rules:

- One dungeon = one `conditions` module keyed on a router variable (`active-dungeon-id == "happy-home"`). The frontend or a behavior writes the router variable to enter and leave.
- Variables are not reset when a span closes. Keep a run/account double ledger: run counters (`run-points`) settled into persistent ones (`account-points`) by behaviors on the gate flip.
- The wipe is prompt-side: switching `onClose` to `keep` stops folding at once, and reverting back into a closed span un-folds it.
- A "总结模块" is not a separate object type: it is a worker with entries that give it a voice.

### Audience

An entry's `audience`: `"ai"` (prompt only, e.g. hidden director notes), `"player"` (interface only, never in the prompt), `"both"` (default). Use `"player"` for codex text the UI shows but the model shouldn't see.

### Tools

- `write_worldbook`: create/update a module (`id`, `name`, `activation`, `enabled`, `order`, `station`, `host`).
- `write_entry` with `worldbookId` (omit / `""` = Core), with `audience`, or on a greeting with `initialVariables`.
- `write_lore_binding`: wire a frontend slot to an entry (`slotId`, `entryId`, optional extra `conditions`) for player-controlled lore with `<LoreButton>` / `<LoreSlot>` in the rootComponent (front-ui skill). Delete with `delete_entities` on the `slotId`.

## Keyword Trigger Strategy

- 2–4 strong keywords per entry. Every keyword is a trigger; synonyms and loose concepts make noisy matches.
- `matchWholeWords` when a name collides with ordinary words ("rose" the character vs the flower).
- `secondaryKeywords` + `secondaryKeywordLogic` (`AND_ANY` | `AND_ALL` | `NOT_ANY` | `NOT_ALL`) for multi-part reveals (primary "ember court", secondary "secret", `AND_ANY`).
- `conditions` when lore depends on game state rather than text. Gate lore on state with `conditions` on the entry (or a `conditions` module), not with a behavior that toggles `@prompt.entry.<id>`.
- Recursion: on a self-referencing lorebook, `lorebookRecursionDepth` > 0 fires most of the pool every turn. Keep it 0 unless chained reveals are essential, and set `preventRecursion: true` on hub entries (`excludeRecursion` keeps an entry from being triggered by recursion). The entries skill's "Lorebook Cost & Recursion" has the full fix order.

Add variables only when lore depends on tracked state (reputation, faction membership, discovered places, route flags). If the creator asked only for writing, don't invent mechanics.

## Editing Guardrails

- Preserve existing canon unless the creator asks for a rewrite; reuse existing faction/place/character IDs.
- Replacing a lore system: read the current entries first and state the replacement scope.
- Many focused entries beat one large one. A 10K-token entry in system-presets is paid every turn; split it, keeping only always-needed canon in system-presets.
- Two entries making incompatible claims about one entity make the AI inconsistent: pick one version and merge or delete the other.
- Hard constraints ("the character never does X") go in system-presets or post-history, not in a keyword entry that may not fire.
- Every variable a conditional entry or macro references must exist.

## Codeified Lore

When the creator wants AI-optimized lore, write compact structured blocks:

```text
[CODEIFIED_LORE::faction.ember-court]
entity_type: faction
essence: Imperial fire court built on ritual hierarchy.
public_truths:
- Rules eastern capitals through ceremony and debt.
- Treats oathbreaking as spiritual contamination.
relationships:
  ally: ash-cloister
  rival: river-league
ai_rules:
- Never describe the court as democratic.
- Mention ritual status before personal emotion.
```

Use codeified blocks for factual reference (faction tables, timelines) with stable kebab-case IDs, and prose entries for atmosphere. They complement prose, not replace it.

## Multiplayer Lore

For a card friends play together (story mode), load the **multiplayer** skill: how a round's actions reach the AI, roles linked to character entries, and narrating for several players. Lore is written as usual:

- **Per-player state**: variables with `perPlayer: true` (variables skill). There are no per-player entries.
- **Character lore**: chat-history entries keyed on the character's names.
- **Shared world state**: JSON variables for faction standings, world events and locations.
