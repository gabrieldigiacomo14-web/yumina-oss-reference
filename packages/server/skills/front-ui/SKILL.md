---
name: front-ui
description: Design a hand-written card frontend (the rootComponent) — one React root, multi-file virtual filesystem, compositional building blocks. Use for HUD, dashboard, layout, theme, panel or widget work the ui-doc parts cannot express, or on a card whose frontend is already code.
---

# Skill: Front UI Design

Interface requests the ui-doc parts can express (opening cards, forms, meters, lists, popups, buttons, restyles) go through `edit_ui_doc` (`load_skill("ui-doc")`), so the creator keeps editing them without code. This skill is for hand-written frontends: what the parts cannot express, or a card whose frontend is already code.

A card's visual layer is one **rootComponent**: a virtual filesystem of `.tsx` files with an entry file (usually `index.tsx`), compiled at runtime and run in a sandboxed iframe. There is no separate message view and app view; the entry file composes everything from the platform's building blocks.

## Composition patterns

| Creator wants… | Entry file |
|---|---|
| Default chat | `<Chat />` |
| Custom message bubbles | `<Chat renderBubble={Bubble} />` (`Bubble` in a sibling file) |
| Chat + persistent widgets | `<><Sidebar /><Chat /></>` or a flex/grid layout |
| Custom bubbles + overlay widgets | `<><HUD /><Chat renderBubble={Bubble} /></>` |
| Interactive greeting / character creation | `renderBubble`; spot the opening as in the tsx skill's Pattern: Interactive Greeting |
| Full takeover, tabbed dashboard, management sim | Your own JSX without `<Chat>`; read `api.messages` and `api.variables` |

A sibling file does nothing until the entry mounts it, and `validate_world` proves syntax, not visibility. Treat unreachable-file warnings as a wiring check, and look at the result with `screenshot_ui` when the look matters.

## Chat building block

`<Chat />` is the full built-in chat (messages, input, streaming, editing, swipes, checkpoints, auto-scroll). Keep it and style around it: `renderBubble` for each message, `aboveInput` for a bar above the input box, `children` for a header. Props and what each bubble receives are in the tsx skill (**Customizing Message Bubbles**). Build from `<MessageList>` and `<MessageInput>` only when you need full control of the input area.

## Full takeover (no `<Chat>`)

Without `<Chat>` in the entry file, the component must provide:

| Missing piece | What to do instead |
|---|---|
| Message list | Render `api.messages` |
| Input | Your own `<input>` / `<textarea>` calling `api.sendMessage(text)`. Players expect the built-in input's two tools there too: Write for me (`await api.composeAssist({ text })` fills your box and never sends; hide it when `!api.composeAssistAllowed`) and Note to the AI (`api.sendMessage(text, undefined, { note })`) |
| Session memory | Nothing: the shared Settings panel reaches Memory even with a custom composer, and an enabled Session Memory extension appears under Extensions there |
| Greeting | It is `api.messages[0]` only when `!api.hasEarlierMessages`; add an Earlier messages button that calls `api.loadEarlierMessages()`. Several openings = several `role: "greeting"` entries; `api.switchGreeting(index)` moves between them |
| Streaming | Show `api.streamingContent` while `api.isStreaming` |

## 拆积木: style knobs for a hand-written frontend

When the creator asks to 拆积木 / make a hand-written frontend visually editable, follow `write_ui_knob_groups`' description: rewrite the chosen constants to `K["<id>"]` with `edit_custom_ui` (each file imports the root `_knobs` by its relative path: `"./_knobs"` at the root, `"../_knobs"` one folder down), tag each region with `data-knob-group`, and install the groups last in the same reply, values exactly the literals removed.
After that, a colour, text or size a knob covers changes with `set_ui_knobs`, never by editing code; only structural changes edit code.

## Platform conventions (do not reimplement)

### State & persistence: pick the store by what the state is

Most UI needs no persistence and should just render every time.

| State is… | Use | Survives re-entry / reload? | In the AI prompt? |
|---|---|---|---|
| **Player input or real progress**: entered name, chosen route/origin, starting stats, story flags rules or branching depend on, day counters | `api.setVariable(k,v)` / `api.variables[k]` | Yes, saved with the session on the server | Yes (aiAccess `write`/`read`) |
| **UI state that must persist but the AI never needs**: a seen-tutorial flag | a variable with `aiAccess: "none"` | Yes | No |
| **Progress across every playthrough**: clears, unlocked endings, collected CGs | a variable with `persist: "player"` | Yes; a new chat starts from the saved value | per its aiAccess |
| **Transient UI**: open tab, scroll, hover, expand/collapse, a cutscene playing | React `useState` | No (resets on remount), which is fine | No |
| **Non-critical cross-session UI cache**: remembered theme, last-open tab | `api.storage` (localStorage) | Per browser and world; `set` can drop | No |

Every `write`/`read` variable is rendered into `<game-state>` on every turn (~10–20 tokens each); `aiAccess: "none"` variables are not. Keep AI-visible variables to state the story or rules care about, and never mint per-animation, per-popup or per-tooltip "played" flags.

**Never re-collect what the player already gave you.** Store a typed name or a picked route in a variable and gate the input screen on it, so re-entering the session never asks again:

```js
// Gate onboarding on a persisted variable (survives re-entry)
if (!api.variables["player_name"] && Object.keys(api.variables).length) return <Setup onDone={save} />;
function save(name, routeIdx) {
  // Choosing an opening resets the session to that opening's snapshot; a
  // scope:"setup" variable already in state is carried across. Write first,
  // then switch: the switch waits for earlier writes, so no timer is needed.
  api.setVariable("player_name", name);              // var MUST be scope:"setup"
  if (typeof routeIdx === "number" && api.switchGreeting) api.switchGreeting(routeIdx);
}
```

Without `scope: "setup"` (variables skill) a value written before the switch is wiped by it, and a later opening switch, rewind or branch resets it to the default. A "pick your cast" screen works the same way (world-design Pattern 7).

Do **not** gate player input on `useState` (resets on remount) or on `api.storage` + `api.sessionId` (`sessionId` is `""` on the first render so the key drifts, and storage writes can drop): both cause the "asks again every time I re-enter" bug.

Cosmetic intros with no input are not this bug. A title splash or opening cinematic lives in `useState` and plays per mount; replaying on reload is fine and some authors want it. Suppress it across re-entries only if the author asks, preferably by deriving it from an answer you already store ("if `player_name` is set, skip the intro"). One per-session boolean is acceptable if truly needed; don't let the pattern spread to every animation.

### A second AI: declare it, then `api.callAi`

An NPC, shopkeeper, judge or fortune teller: declare the AI on the card (`write_worldbook` with `host` and `station: { kind: "worker", trigger: { on: "ui" }, task, sees, output, onError }`) and call it with `api.callAi("<name>", input)`, which resolves `{ text, fields, fallback }`. The card holds its job, model, what it sees, its answer fields and its fallback, so the creator can see and tune it on the canvas; the code holds no prompt. This is the default for any AI call that is part of the game (tsx skill, **Pattern: A second AI the card declares**).

`api.ai.complete` only when a declared AI cannot do the job (streamed text, image input, a message list the code builds); see the tsx skill's `ai.complete` row and **Pattern: A raw side call**. Showing an `<img>` or storing a URL does not let the model see a picture: pass the bytes as attachments (`api.sendMessage(text, attachments)`).

### Frontend-controlled lore: `<LoreButton>` / `<LoreSlot>`

When the player should switch a piece of lore on or off from the UI (a "show advanced rules" toggle, a route picker, a codex chip), use these globals (no import):

- `<LoreSlot id="slot-id" />`: renders nothing. While mounted, the entry bound to `slot-id` (bound in the editor's **Custom UI → Bindings** or with `write_lore_binding`) can enter the prompt; unmounting turns it off. The helpers below render one internally, so you rarely write it directly.
- `<LoreButton slotId="combat-rules" label="Combat rules" icon?="⚔️" description?="…" variant?="chip"|"card" />`: one toggle.
- `<LoreSwitch slotId="secret-codex" onLabel?="Open" offLabel?="Close" onIcon?="📖" offIcon?="📕" />`: two buttons for one slot, one on and one off.
- `<LorePanel title="Codex" slots={["a","b"]}>…</LorePanel>`: a collapsible group for `<LoreButton>`/`<LoreSwitch>`, with an active-count badge.
- `<LoreGroup slots={[{ id, label, icon? }]} />`: radio group, at most one slot active. Good for mutually exclusive routes the player toggles live.

Each persists its state in a `__lore_{slotId}` variable, so the choice survives reloads and branch switches.

The gating is real: a bound entry is left out of the prompt until its slot is active, even if it is always-send. So a secret the player must unlock is a bound entry behind a `<LoreButton>`/`<LoreSwitch>`, not prose like "only reveal after the player clicks" (the model would see it at once). Use these when the player, not a variable or opening, controls visibility; worldbooks gate by activation (lore skill).

### Fullscreen belongs to the platform

A rootComponent card may enter immersive mode on load (browser fullscreen, hidden sidebar and header) depending on the player's preference; phones get theater mode. Never call `requestFullscreen()` or track fullscreen state in TSX: fighting the platform's state causes "video stops when I click" and "audio leaks after exit". The shared Settings panel holds Full screen and Support the maker. Build a pause menu only on request, and leave Escape to the platform and its dialogs.

### Assets: images vs `api.fetchAsset()`

The sandbox cannot make network requests (`connect-src 'none'`). `<img>`/`<audio>`/`<video>` still load because the browser does not treat them as fetches; there is no such tag for binary formats.

- **Images**: `<img src={api.resolveAssetUrl("@asset:...")}/>`. For a WebGL texture or `getImageData()`, set `img.crossOrigin = "anonymous"`: the sandbox is always cross-origin to the asset host.
- **Everything else** (`.glb`, large JSON, sprite atlas, binary tables): `await api.fetchAsset(ref)`; the parent fetches and hands over the bytes.

```js
const r = await api.fetchAsset("@asset:...");
if (!r.ok) return;              // r.error: "bad-ref" | "http-404" | "too-large" | "unavailable" | a network message
loader.parse(r.bytes, "", onLoad);   // e.g. a GLB: parse(), never load(url)
```

It takes an asset ref, never a URL: a card reads only its own assets. 32 MB per call. 3D scenes: `tsx-3d` skill.

**A missing asset is never fatal.** Keep the flat colour or placeholder and carry on: a deleted asset or an offline moment should look worse, never render a black screen.

### Supporting the creator: `api.openSupport()`

A fullscreen takeover covers the play header's heart button; the shared Settings panel still offers Support the maker. A dedicated support button, only on request, calls `await api.openSupport()` and shows the `reason` when it returns `{opened:false}` (the creator testing their own card always gets `"self"`). **Never build your own tip, payment or donation UI**: a card cannot take money, and a fake one is a scam surface.

### Audio: `api.playAudio()`, not `<audio>`

`api.playAudio(trackId, opts)` plays in the parent window, so it survives component remounts and handles fades, chains and ducking (audio skill for the full API). Autoplay rules still apply: blocked playback retries on a later user gesture. Leaving the card stops its audio, and audio commands from a hidden interface are ignored. Define tracks with `write_audio` first.

```js
React.useEffect(function() {
  api.playAudio("main-theme", { fadeDuration: 2 });   // seconds
  return function() { api.stopAudio("main-theme", 1); };
}, []);
```

### Video: muted autoplay, unmute on a gesture, clean up

`<video>` is right for cinematic visuals (menu backgrounds, cutscenes). Three rules:

1. **Start muted**: `<video autoPlay muted loop playsInline>`. Chrome blocks unmuted autoplay without user engagement, and a sandboxed iframe has none.
2. **Unmute only in a user gesture**: a button's `onClick` can set `videoRef.current.muted = false`. Unmuting in `useEffect` / `loadedmetadata` / `onPlay` makes the browser pause the video silently ("the video is frozen").
3. **Clean up on unmount**, or players hear ghost audio after navigating away (Chrome keeps a detached video's audio alive until GC):

```js
React.useEffect(function() {
  var vid = videoRef.current;
  return function() {
    if (vid) { vid.pause(); vid.removeAttribute("src"); vid.load(); }
  };
}, []);
```
