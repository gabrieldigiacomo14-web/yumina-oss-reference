---
name: world-design
description: Use when a request builds or changes 3+ things at once or a whole card — a stat system (HP, sanity, willpower), relationships/affinity, a combat loop, branching choices or routes, an inventory, a time/day cycle, a roster or group card where the player picks who appears, or a whole-card build. Pattern library for systems that span variables, behaviors, entries and the interface.
---

# Skill: World Design Patterns

When the creator asks for a combat system, relationship tracking or the like, start from the matching pattern below.

**Who writes each number.** A new number, boolean, or string with `options` is precise-tracked by default (variables skill): a judge sets it after each reply, and a number moves at most `deltaDown`/`deltaUp` per turn (default 15% of max−min). Size the window to the biggest swing the design allows (a lethal hit, a full heal); the two together can't exceed 254, so a value that must jump further in one turn, or one that behaviors or the interface own, takes `precise: false`. A number that follows from others (attack from level, days left) is a `formula`. Values the player should follow go on screen: a `meter` part (ui-doc) on a document or plain-chat card, or the card's own frontend.

---

## Pattern 1 — Stat System (HP, mana, stamina, willpower, etc.)

A number with meaningful thresholds, visible to the player, changed by story events. Skip it when the number would never change what happens.

**Composition:**
1. A number variable with `min`, `max`, a default, and a per-turn window that fits its biggest swing.
2. behaviorRules with ranges and what each threshold means.
3. Threshold behaviors (`state:crossed`) for story beats.
4. A meter part (or the card frontend) so the player sees it.

```
write_variable {
  id: "willpower",
  name: "Willpower",
  type: "number",
  defaultValue: 80, min: 0, max: 100,
  deltaDown: 25, deltaUp: 10,          // a major transgression may cost 25 in one turn
  behaviorRules: "Player's resistance to temptation.
    80-100 = strong, clear-headed, resists easily.
    40-79 = wavering, internal conflict visible in narration.
    20-39 = weak, craves the forbidden, intrusive thoughts.
    0-19 = broken, describes compulsive behavior.
    Decrease 5-10 when player engages with tempting scenes.
    Decrease 15-25 on major transgressions.
    Increase 5-10 on moments of clarity or refusal."
}

write_behavior {
  id: "willpower-crisis",
  name: "Willpower crisis trigger",
  when: { eventType: "state:crossed",
          match: { variableId: { operator: "eq", value: "willpower" },
                   direction: { operator: "eq", value: "drops-below" },
                   threshold: { operator: "eq", value: 30 } } },
  then: [{ type: "set", path: "@prompt.directive.willpower-crisis",
           value: { content: "Player is in willpower crisis. Describe intrusive thoughts, shaking hands, involuntary attraction to the forbidden. They are not in full control.",
                    position: "after_char", persistent: true } }],
  maxFireCount: 1,
  description: "One-shot: injects crisis narration when willpower breaks below 30."
}
```

**Pitfalls:**
- **Swings bigger than the window.** "-40 on a critical hit" with a window of 15 is silently clipped to 15. Raise `deltaDown`/`deltaUp`.
- **No `maxFireCount` on a one-shot beat.** `state:crossed` fires again every time the value climbs back and drops through the threshold.
- **No consequence.** Tie at least one threshold to a directive or an entry, or the player ignores the number.

---

## Pattern 2 — Relationship System (NPC affinity, trust, romance)

Per-NPC affinity that gates dialogue and opens story branches. For 1-5 key NPCs; more than that, use one JSON variable (variant below).

**Composition:**
1. One number per NPC, -100 to 100 (hostile to devoted), starting at 0: trust that is earned means more than trust given.
2. Threshold meanings in behaviorRules.
3. Threshold behaviors that set directives or switch entries.
4. Entries gated on affinity (secrets open up at high trust).

```
write_variable {
  id: "rel-alice",
  name: "Alice trust",
  type: "number", defaultValue: 0, min: -100, max: 100,
  behaviorRules: "Alice's trust in the player.
    -100 to -50 = hostile, refuses to help, may attack.
    -49 to -1 = distrustful, minimal dialogue, no information.
    0 = neutral, polite but distant.
    1 to 49 = friendly, shares small talk.
    50 to 79 = close, shares secrets, offers to accompany player.
    80 to 100 = loyal, will die for the player.
    +5 to +10 for helping or agreeing. +20 for major aid.
    -5 to -15 for rudeness. -30 for betrayal or harming her allies."
}

# Entry gated on high trust: it needs both a keyword and trust 50+.
write_entry {
  id: "alice-secret",
  name: "Alice's secret past",
  content: "Alice was once the prince's lover...",
  section: "chat-history",
  keywords: ["past", "history", "alice"],
  conditions: [{ variableId: "rel-alice", operator: "gte", value: 50 }],
  conditionLogic: "all"
}
```

**Many NPCs (6+):** one JSON variable. It is not precise-tracked, so the story AI writes it with directives.
```
write_variable {
  id: "relationships", type: "json", defaultValue: {},
  behaviorRules: "Object keyed by NPC id. Each has: trust (-100 to 100), met (boolean).
    Add an NPC the first time the player meets them, with trust 0."
}
```

**Pitfall:** a relationship nothing depends on is decorative. Gate at least one entry or directive on it.

---

## Pattern 3 — Combat Loop

Player acts, damage lands, HP updates, defeat or reward follows. Skip it when combat is narrative only.

**Composition:**
1. `hp` (and optionally `enemy-hp`, `stamina`, `mana`) with windows wide enough for a lethal blow and a full heal.
2. behaviorRules with damage ranges (damage larger than healing keeps tension; ranges, not exact numbers) and what defeat means.
3. A defeat behavior (`state:crossed` drops below 1) that changes what the AI narrates.
4. Optional: an `enemy-id` variable and enemy entries gated on it; a combat HUD (meter parts for HP, a text part for the enemy).

```
write_variable {
  id: "hp", name: "HP", type: "number",
  defaultValue: 100, min: 0, max: 100,
  deltaDown: 100, deltaUp: 50,         // a lethal blow and a potion both land in one turn
  behaviorRules: "Player health.
    100 = full, 50 = bloodied (narrate visible wounds), 20 = critical (hands shaking, vision blurs), 0 = defeated.
    Light hit: -5 to -15. Solid blow: -20 to -35. Critical strike: -40 to -60. Lethal: set to 0.
    Resting: +10 to +30. Healing potion: +50."
}

write_variable {
  id: "enemy-hp", name: "Enemy HP", type: "number",
  defaultValue: 0, min: 0, max: 999,
  precise: false,                      // jumps to the enemy's max in one turn: too wide for precise tracking
  behaviorRules: "Current enemy's health. 0 = no enemy. Set to the enemy's max on encounter.
    Decrease as the player attacks. At 0 the enemy is defeated: narrate the end of the fight."
}

write_behavior {
  id: "player-defeated",
  name: "Player reaches 0 HP",
  when: { eventType: "state:crossed",
          match: { variableId: { operator: "eq", value: "hp" },
                   direction: { operator: "eq", value: "drops-below" },
                   threshold: { operator: "eq", value: 1 } } },
  then: [{ type: "set", path: "@prompt.directive.defeated",
           value: { content: "Player is defeated. Describe them losing consciousness. The next scene begins after they recover (or at a game-over screen if the world has one).",
                    position: "top", persistent: false, duration: 3 } }],
  maxFireCount: 1
}
```

**Pitfall:** the default window on a combat stat clips a critical strike or a potion to 15. Set `deltaDown`/`deltaUp`, or `precise: false` when behaviors compute the damage.

---

## Pattern 4 — Choice Branching (player picks A/B/C, story diverges)

A key decision sets a variable that gates later content. For route selection, moral dilemmas, faction alignment; skip it when the AI should decide consequences freely. Keep it to 2-4 outcomes.

**Composition:**
1. A string variable with `options` and `aiAccess: "read"`, so the AI narrates the choice but cannot change it.
2. The interface writes it: a `choice` part or buttons with a `set-variable` action, hidden once chosen. Interface writes raise no `state:changed`, so a behavior that must react listens for `action:fired` from a `run-behavior` step on the same button.
3. Conditional entries with different content per outcome.
4. Optional: a directive that shifts the tone for the rest of the story.

```
write_variable {
  id: "alignment", name: "Alignment", type: "string",
  defaultValue: "undecided",
  options: ["undecided", "light", "dark", "neutral"],
  aiAccess: "read",                    // only the player's pick writes it; the AI's directives are dropped
  behaviorRules: "Player's moral path, chosen once at the trial. Narrate consistent consequences."
}

# Interface: a choice part on the trial screen, hidden once alignment is set
#   options: Spare him → set alignment "light" · Execute him → "dark" · Walk away → "neutral"
#   each option's actions: set-variable alignment, then { kind: "run-behavior", actionId: "alignment-chosen" }
#   visibleWhen: { variableId: "alignment", operator: "eq", value: "undecided" }

write_behavior {
  id: "alignment-decided",
  when: { eventType: "action:fired",
          match: { actionId: { operator: "eq", value: "alignment-chosen" } } },
  conditions: [{ variableId: "alignment", operator: "neq", value: "undecided" }],
  then: [{ type: "set", path: "@prompt.directive.alignment-tone",
           value: { content: "Player has chosen {{alignment}}. Let NPCs remember this and react accordingly: fear, admiration, or indifference.",
                    position: "after_char", persistent: true } }],
  maxFireCount: 1
}

# Entry that only surfaces on the light path
write_entry {
  id: "light-path-reward",
  content: "The village welcomes {{user}} back, calling them the light-bringer...",
  section: "chat-history",
  keywords: ["village", "return", "welcome"],
  conditions: [{ variableId: "alignment", operator: "eq", value: "light" }]
}
```

When the AI should judge the moment itself ("sparing an enemy → light"), keep `aiAccess: "write"` with `options`: precise tracking picks a value each turn and can change it later. A choice that must never change is written by the interface or a behavior.

**Routes chosen at the start** (which heroine, scenario or difficulty): give the card several openings (greetings), each seeding a route variable through `initialVariables` (`{ "route": "mayu" }`) and/or bound to a situation (worldbook) holding only that route's lore. The other routes' situations stay off, so contradictory routes never mix; two `always`-mode situations for exclusive routes would both be sent. See the lore skill, "Building routes".

**Pitfall:** a choice that changes no entry or directive feels like it didn't matter.

---

## Pattern 5 — Inventory (items, gear, consumables)

Items the player collects, spends or equips. Skip it when items are narrative only; track only items the player can use or lose.

**Composition:**
1. A JSON array variable.
2. behaviorRules with the item shape and when items are added and removed (without a shape the objects drift and the list can't render).
3. A capacity limit in behaviorRules, or the inventory bloats the prompt.
4. Optional: a `list` part (ui-doc) or the card frontend.

```
write_variable {
  id: "inventory", name: "Inventory", type: "json",
  defaultValue: [],
  behaviorRules: "Array of items, each { id, name, qty, type }.
    type is one of: quest, weapon, consumable, misc.
    Push an item when the player gains it. When one is used up or dropped, remove it by its position in the array.
    Max 10 items: if full, the player must drop one before taking another.
    Consumables stack: if the item is already there, raise its qty instead of adding a second one."
}
```

When categories behave differently (quest items are never dropped, consumables are), split them: `quest-items` and `consumables`, each a JSON array with its own rules.

---

## Pattern 6 — Time / Day Cycle

World time that advances and gates events (shops close at night, characters keep schedules). Skip it when "three days later" in prose is enough.

**Composition:**
1. A string variable with `options` for the time of day (the judge picks one each turn).
2. A day counter a behavior advances, and any per-turn decay driven by `turn:complete`.
3. Entries or behaviors gated on the time.

```
write_variable {
  id: "time-period", name: "Time of day", type: "string",
  defaultValue: "Morning",
  options: ["Morning", "Afternoon", "Night"],
  behaviorRules: "Advance one period after every 2–4 player actions or one major event.
    Morning → Afternoon → Night → (new day) Morning.
    Shops closed at night, NPCs asleep, different ambience.
    Do not change mid-scene for narrative convenience."
}

# The engine owns the day count: a behavior adds 1 when a new Morning starts.
write_variable {
  id: "day-count", name: "Day", type: "number",
  defaultValue: 1, min: 1, max: 99,
  aiAccess: "read"
}

write_behavior {
  id: "new-day",
  when: { eventType: "state:changed",
          match: { variableId: { operator: "eq", value: "time-period" } } },
  conditions: [{ variableId: "time-period", operator: "eq", value: "Morning" }],
  then: [{ type: "set", path: "day-count", value: 1, operation: "add" }]
}

# Per-turn decay: a behavior drives it, the AI only restores it, so no precise tracking.
write_variable {
  id: "hunger", name: "Hunger", type: "number",
  defaultValue: 100, min: 0, max: 100,
  precise: false,
  behaviorRules: "100 = full, 50 = tired/weaker narration, 0 = starving (movement penalties, confusion).
    Drops 5 per turn on its own. Eating restores +20 to +40."
}

write_behavior {
  id: "auto-hunger-decay",
  when: { eventType: "turn:complete" },
  then: [{ type: "set", path: "hunger", value: 5, operation: "subtract" }]
}

# Time-gated content: only surfaces at night.
write_entry {
  id: "shops-closed-at-night",
  content: "The shops are shuttered. Metal grates cover the doorways.",
  section: "chat-history",
  keywords: ["shop", "store", "market", "buy"],
  conditions: [{ variableId: "time-period", operator: "eq", value: "Night" }]
}
```

**Pitfalls:**
- **A behavior-driven value left precise-tracked**: the judge and the behavior both write it. Use `precise: false` (the AI may still restore it) or `aiAccess: "read"` (only behaviors write it).
- **Time advancing on raw turn count** feels artificial; advance on travel, rest or major beats instead.

---

## Pattern 7 — Cast / Roster Selection (player picks which characters are present)

The player picks some of a large cast (idol group, harem, party, class roster) at the start, and only those characters appear. "选两个成员，只有这两个出现" is this pattern. Skip it when the whole cast is always present.

A selection variable alone changes nothing: profile entries it does not gate keep reaching the AI, and every character keeps showing up. The selection has to gate the profiles.

**Composition:**
1. A `json` variable (`selected-members`) holding the chosen names, `defaultValue: []`, `scope: "setup"` and `aiAccess: "read"`. Picking an opening resets session state to that opening's snapshot and only setup-scoped variables survive it, so without the scope the pick is wiped the moment the player taps an opening.
2. The selection screen writes it with `api.setVariable("selected-members", [...])` before `switchGreeting`, and hides itself once it is set (front-ui skill, persistence section).
3. Each character's profile entry is gated on the selection: conditions `[{ variableId: "selected-members", operator: "contains", value: "<exact name the UI writes>" }, { variableId: "selected-members", operator: "eq", value: [] }]` with `conditionLogic: "any"` (the second makes an empty selection mean everyone). Give profiles no keywords: an entry with conditions and keywords needs a keyword match too. With conditions the profile is no longer always-send; it goes in while its character is picked, and a lorebook budget cap, if set, applies to it.
4. Optional: one short always-sent rule naming who is on stage, when other always-on entries (a group overview, the main description) mention the whole cast.

```
write_variable {
  id: "selected-members",
  name: "登场成员",
  type: "json",
  defaultValue: [],
  scope: "setup",
  aiAccess: "read",
  behaviorRules: "本场登场成员的名字，由开场选人界面写入。空数组 = 全员登场。"
}

write_entry {
  id: "profile-aria",
  name: "Aria",
  section: "system-presets",
  content: "...",
  keywords: [],
  conditions: [{ variableId: "selected-members", operator: "contains", value: "Aria" },
               { variableId: "selected-members", operator: "eq", value: [] }],
  conditionLogic: "any"
}

write_entry {
  id: "active-members-instruction",
  name: "登场成员限制",
  section: "system-presets",
  content: "本场登场成员：{{selected-members}}（为空则全员登场）。只有这些成员出现在故事中；其他成员不登场、不被描写为在场、不中途加入。"
}
```

`{{selected-members}}` prints the picked names separated by commas (empty when nothing is picked); the same value is in `<game-state>`.

**Pitfalls:**
- **Forgetting `scope: "setup"`.** The creator reports "I picked two members but the narrator says the list is empty." Check the scope first; frontend timing patches do not fix it.
- **A name mismatch.** `contains` compares exactly: each profile's condition value must be the string the UI writes.
- **Doing only the visible half on an existing card.** When a card already has profiles for everyone and the creator asks for member selection, gate the profiles too; the UI and variable alone change nothing.

---

## Composing Patterns

- Dungeon crawler = Stat System + Combat Loop + Inventory, optionally a Relationship for a party NPC.
- Dating sim = Relationship (one per love interest) + Choice Branching (date paths) + Time/Day Cycle (scheduling).
- Horror survival = Stat System (sanity) + Inventory (rare consumables) + Choice Branching (morality) + Time/Day Cycle (night = danger).
- Idol group / large cast = Cast Selection + Relationship (one per chosen member) + optional Choice Branching (routes).

Create variables first, then behaviors, then gated entries, so every reference points at an id that exists.

### Package each mechanic as a module

When a system has its own on/off state (a country the player can enter, a route, a chapter, a minigame phase), put its entries, variables, behaviors and openings into one module: `write_worldbook` first, then `{ worldbookId }` on every member in the same batch. One activation rule (an opening pick, or a condition like `location == "kingdom"`) then gates the whole mechanic: entries leave the prompt, variables leave `<game-state>`, behaviors stop firing. It replaces copying the same IF condition onto every piece, keeps big cards within budget, and shows as one container on the Studio canvas.

## Pre-flight checklist (any system of 3+ parts)

1. **What experience does it create?** "Tension as willpower breaks" is a goal; "a willpower variable" is not.
2. **Which patterns apply?** Name them. If none does, ask whether the creator wants something new or the request is mis-scoped.
3. **What is the minimum set of parts?** One line each: "variable X tracks Y, behavior Z fires at W".
4. **What does each threshold change?** If it changes nothing the AI does, drop it.
5. **Who writes each value?** The judge (precise, with a fitting window), the AI by directive (`precise: false`), behaviors or the interface (`aiAccess: "read"`/`"none"`), or a `formula`.
6. **Does any part already exist?** Read the card; extend, don't duplicate.
