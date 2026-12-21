---
name: entries
description: Create and manage world entries (characters, lore, system prompts, greetings). Use when working with lorebook, characters, NPCs, personas, scenarios, or example dialogue.
---

# Skill: Entries

The editor calls entries the **Lorebook**.

## Sections

The section decides when and where an entry reaches the AI. Always set it.

| Section | Sent | Use for |
|---------|------|---------|
| `system-presets` | every turn | characters, system prompt, scenario, style guide |
| `examples` | every turn, as dialogue turns | example dialogue |
| `chat-history` | when its keywords match, `depth` messages from the end (default 4) | discoverable lore, nudges near the conversation |
| `post-history` | every turn, after all chat (strongest attention) | format rules, critical reminders only; general lore belongs elsewhere |

Fields to leave out:
- `alwaysSend`: derived from the section (true for all but `chat-history`). An entry with `conditions` is never always-send: its conditions decide.
- `position`: assigned automatically. Set it only to reorder (floats allowed) or to order openings. Positions 0–3 in system-presets belong to the official presets (fiction-mode, task, instructions, style).
- `role`: tags do not set it. Set `"character"` for a cast member's main entry (only then do portrait, voice and `imageLora` apply) and `"greeting"` for an opening; the `examples` section makes an entry an example itself.

`apiRole`: `"system"` (default, instructions), `"user"` (the AI reads it as the player's message), `"assistant"` (the AI reads it as its own words: prefill).

| Creator says | Section | Extra |
|-----------|---------|-------|
| character, NPC | system-presets | `role: "character"`, tag "Characters" |
| scenario, setting | system-presets | tag "Plot" |
| style guide | system-presets | tag "Style" |
| lore, world info | chat-history | keywords |
| example dialogue | examples | |
| format rule | post-history | |

Tags and folders (`folderId`) only organise the editor; they change nothing the AI receives.

## Keywords (chat-history)

The engine scans the last 2 messages for keywords (`update_settings lorebookScanDepth`, 1–20). A keyword matches as a case-insensitive substring.

| Field | Use |
|---------|-------------|
| `keywords` | any one match sends the entry |
| `matchWholeWords` | "cat" should not match "category" |
| `secondaryKeywords` + `secondaryKeywordLogic` | also require (AND_ANY, AND_ALL) or forbid (NOT_ANY, NOT_ALL) other words |
| `conditions` + `conditionLogic` | also require game state |
| `preventRecursion` | this entry's text triggers no other entries |
| `excludeRecursion` | this entry is not triggered by other entries' text |

A regex keyword is wrapped in slashes: `/dragon|wyrm/i`.

An entry with both keywords and conditions needs both. With conditions and no keywords, the conditions alone send it. With neither, a chat-history entry is sent only once a behavior switches it on (`@prompt.entry.<id>: true`, then every turn) or while an interface lore slot it is bound to is open. Conditions must reference existing variables with operators that fit their type (`gt`/`gte`/`lt`/`lte` on numbers, `contains` on strings and arrays).

Keywords must be specific: "the", "it" or genre words ("设定", "阶段", "技能", "神") match nearly every message and send the whole entry every turn. Use names and multi-word phrases, and gate a broad word with `secondaryKeywords`.

## Situation, audience, links

- `worldbookId`: the situation (worldbook) the entry belongs to; omit or `""` for the always-on Core. The situation's activation is checked first, so `alwaysSend` means "always while its situation is active". The lore skill covers activation modes and routes.
- `audience`: `"ai"` (prompt only: hidden director notes), `"player"` (interface only; the AI is not told it), `"both"` (default).
- `links: [{ to, kind }]`: the creator's wires between entries (shown under 关联). `depends`: sent only when `to` is sent this turn (even if always-send). `loads-with`: sent whenever `to` is sent. `before`: placed ahead of `to` when both are sent. Writing `links` replaces the list; `[]` clears it. `get_world` lists each entry's links and `read_entities` adds `linkedFrom`. Link only when one entry needs another to make sense; folders and situations do grouping. Leave links the creator drew unless asked.

## Lorebook Cost & Recursion

Keyword lore is the usual hidden cause of high per-turn cost on lore-heavy cards.

- The editor's per-turn figure counts only always-sent lore, not keyword matches. A card showing ~10k per turn can send 100k+ once its keyword entries fire. When a creator trimmed always-sent text and the cost stayed high, this is why.
- One keyword match sends the whole entry: a 4,000-token entry with 20 keywords is 20 chances to send 4,000 tokens.
- `lorebookRecursionDepth` > 0 rescans the text of entries already sent. Lore names its own factions, people and places, so recursion often fires most of the lorebook every turn on words the player never wrote. Default 0; raise it only for chained reveals, with `preventRecursion` on hub entries.
- `lorebookBudgetCap` defaults to 0 (no cap) and `lorebookBudgetPercent` to 100% of `maxContext`; the ceiling is the smaller of the two. Over the ceiling, matches are kept in position order and the rest are dropped, which can silently leave out relevant lore.

`analyze_token_cost()` reports the keyword pool's worst case per turn and flags flood risk (a large pool with no cap, recursion on). Run it after a batch of lore-heavy writes and when the creator asks about cost, and act on what it returns.

Fix high cost in this order:
1. Recursion to 0 (`update_settings lorebookRecursionDepth: 0`): the biggest lever, no loss for well-scoped entries.
2. Tighter keywords: fewer and more specific, `matchWholeWords` for names that collide with common words, `secondaryKeywords` with `AND_ANY` so a broad word fires only with a second one.
3. A budget cap (`update_settings lorebookBudgetCap: 20000`–`30000`) as a ceiling, not a substitute for tight keywords.

## Example dialogue

`section: "examples"`, content in this format:

```
<START>
{{user}}: Do you know about the dungeon?
{{char}}: *nods slowly* The dungeon beneath the tower has been sealed for centuries...
```

`<START>` separates blocks; `{{user}}:` and `{{char}}:` lines become alternating user/assistant messages.

## Macros

Resolved in entry content at runtime. An unknown macro, or a variable id that does not exist, stays as literal text: `{{character}}`, `{{player}}` and `{{char-health}}` (when the variable is `hp`) all print as written.

| Macro | Result |
|-------|--------|
| `{{char}}` | the card's main character's name |
| `{{user}}` | the player's name: active persona, else account nickname, else the card's `playerName`, else "Player". There is no avatar macro; TSX uses `useYumina().user.avatar` |
| `{{persona_name}}` / `{{persona_appearance}}` / `{{persona_personality}}` / `{{persona_backstory}}` | persona fields, empty without a persona |
| `{{persona}}` | the whole persona as `Name: …\nAppearance: …` lines (non-empty fields and custom entries) |
| `{{variableId}}` | the variable's current value (exact id; an array prints comma-separated) |
| `{{turnCount}}` | current turn |
| `{{random::a::b::c}}` | a new random pick each time |
| `{{pick::a::b::c}}` | a pick that stays the same within a turn |
| `{{roll::2d6+3}}` | a dice roll |
| `{{time}}`, `{{date}}`, `{{weekday}}`, `{{isodate}}`, `{{isotime}}` | current time and date |
| `{{idle}}` | time since the last player message ("2 hours") |
| `{{lastMessage}}`, `{{lastUserMessage}}`, `{{lastCharMessage}}` | the last message (any, player's, AI's) |
| `{{model}}` | current model id |
| `{{trim}}` | removes surrounding whitespace |
| `{{// comment}}` | removed |

## Greetings (openings)

`role: "greeting"` entries are the openings, shown in the **First Message** panel, not the lorebook. Several greetings become swipeable openings, ordered by `position` (lower first). Greeting text never goes in a system-presets entry.

An opening can seed starting values with `initialVariables` (`{ "route": "mayu" }`), making it a route preset that condition-mode situations, conditional entries and the interface key off; a situation can also bind to an opening directly (activation mode `greeting`). The chosen opening is tracked as `activeGreetingId`. The editor edits these under **Variables → Per-opening values**; see the lore skill. Interface code switches openings with `api.switchGreeting(index)`.

## Illustration LoRA (character entries)

`imageLora: { modelId, weight?, trigger? }` draws the character in story illustrations with that LoRA (an anima- or sdxl-family LoRA the creator imported; it loads only on a base of its own family, `update_settings.illustrationBase`). Ids come from `list_loras`; only `ready` ones work. The card's art style is `update_settings.illustrationLora` (same shape). Defaults: weight 0.9 for a character, 0.8 for a style; trigger = the LoRA's first trained word. `modelId: ""` removes it. Bind one only when the creator asks; a LoRA also brings its own outfit, so lower the weight (0.6–0.8) when the card's clothes matter.

## Anti-patterns

- **Two system-presets entries that contradict** (one says friendly, one hostile): merge them or disable one.
- **Writing to an existing id by accident**: `write_entry` with an existing id updates that entry.
