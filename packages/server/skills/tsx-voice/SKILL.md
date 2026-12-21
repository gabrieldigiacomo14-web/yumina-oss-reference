---
name: tsx-voice
description: Use when the card's own interface speaks or listens: characters reading lines aloud in their own voices (api.tts), the player answering by voice with hold-to-talk or an always-on microphone (api.voice.listen, e.g. an interview, a hearing, an interrogation), a live phone-style call with a character (api.realtimeVoice), a live character drawn from one picture (RigCharacter: expressions, talking, lip sync, the player's face driving it VTuber style), or a companion that floats above other apps.
---

# Skill: Voice in a card's own interface

Everything here is on `useYumina()` in a card's TSX (tsx skill). Yumina's page owns the microphone and plays the voices; the card gets words, levels and events back. Voice works only in a real play session: in the Studio preview, a replay or a guest preview the calls answer `unavailable`.

## The API

| API | What it does |
| --- | --- |
| `api.ttsState` | `{ available, enabled, voice, voicePool, mode, autoPlay, volume, playback, customVoices?, speakers? }`. `available` false (preview, replay): hide all voice UI. `enabled` false: the player has not turned readout on, and `tts.speak` returns `{ ok: false, reason: "disabled" }` without charging. `playback`: `{ key, status: "loading" \| "playing" \| "blocked", progress?, level? }` or `null`. |
| `api.tts.speak({ messageId?, text?, key?, voice?, waitForEnd? })` | `messageId` reads a chat message (honours the player's full / dialogue-only setting); `text` reads the card's own line (`key` names it for `playback`). `voice`: a 32-hex fish.audio voice id (default: the voice the card gave that speaker, else the player's). `waitForEnd: true` resolves when the audio has really ended; without it, once queued. One voice plays at a time: a new `speak` replaces the current one. Inline tags like `[whisper]` set the delivery. Billed to the player by UTF-8 bytes (a Chinese character costs about three Latin letters); the same text and voice again is free. Failure reasons: `disabled`, `unavailable`, `insufficient` (mushies), `rate-limited`, `empty`, `network`, `error`; replaced by a newer `speak`: `superseded`, or `cancelled` with `waitForEnd` (also after `tts.stop()`); with `waitForEnd` also `timeout` (150 s), `playback-blocked` and `playback-error`. |
| `api.tts.prefetch({ text, voice })` | Synthesize the next sentence while the current one plays (billed once); the later `speak` of it starts at once and costs nothing more. |
| `api.tts.stop()` | Stop the voice now. |
| `api.tts.onPlaybackFrame(cb)` | Frames (~15 a second) while a line plays: `{ key, audible, audioLevel?, currentTime, duration?, vowel?, speaker? }`; match `key` to your line. Returns an unsubscribe. `api.tts.lipSync(true)` adds `vowel` (0 a, 1 i, 2 o, -1 between words) 25 times a second; `<RigCharacter voice>` does this itself. |
| `api.tts.setPrefs({ enabled: true })` | From a click only: Yumina asks the player in its own dialog; their yes turns readout on (`ttsState.enabled` flips). A no is not asked again for a minute. `{ volume, mode, voice }` work once it is on. |
| `api.tts.setSpeakerVoice(speaker, voice \| null)` | Read one speaker (`"narrator"` for narration) in another voice, in this chat only. |
| `api.voiceInputState` | `{ available, enabled, mode, key }`. Offer the mic only when `available && enabled`. `mode`: what the player wants when they let go, `"auto"` (send) or `"confirm"` (review first). |
| `api.voice.prepare({ requireLevels })` | Ask for microphone permission and release it, recording nothing: the "test your mic" step. |
| `api.voice.record({ onLevel, requireLevels, hint })` / `stop()` / `cancel()` | Hold-to-talk: `record` on press; `stop` on release resolves `{ ok, text }`; `cancel` throws the clip away. `hint`: the card's names and made-up words, comma separated (≤400 characters), so the transcript spells them right. Recording stops any readout (a waiting `speak` resolves `cancelled`). Free to the player. Reasons: `cancelled`, `too-short`, `denied`, `unsupported`, `busy`, `empty`, `levels-unavailable`, `rate-limited`, `unavailable`, `timeout`, `error`. |
| `api.voice.listen(opts)` / `listenPause(paused)` / `listenStop()` | The always-on microphone, below. Free to the player. |
| `api.voice.setPrefs({ enabled })` | The player's mic switch. |
| `api.hostWindowState` / `api.hostWindow.float({ width, height })` / `dock()` | Desktop Chrome/Edge only (`canFloat`): from a click, the card moves into a small always-on-top window and loads again there (`floating` true), so keep what must survive in variables or storage. |

## The always-on microphone (`api.voice.listen`)

The player just talks, no button. Each finished sentence arrives a moment after they stop. Use it for a game played by speaking: an interview, a hearing, an interrogation, a character who always listens.

```ts
api.voice.listen({ onEvent, hint?, lang?, silenceMs?, variant? }) // → Promise<{ ok, reason? }>, settles when listening ends
```

- Events (`e.k`): `ready` (the mic is live), `level` (`e.v` 0–1, for an "I'm listening" ring), `speech` (the player started talking), `pause` (they stopped), `partial` (`e.id`, `e.text`: the sentence so far; with the default variants it arrives after the player pauses, just before `final`), `final` (`e.id`, `e.text`: the finished sentence; skip an empty `text`).
- `silenceMs`: how long a silence ends a sentence, 200–1200 (default 450); 700–900 where people pause mid-answer. `hint`: names and made-up words, comma separated (≤400 characters). `lang`: zh, en, ja, es, ko, fr, de, ru or pt (any other is detected automatically; default the player's interface language).
- `variant`: `"mini"` (default), `"4o"` (a larger transcription model, same timing), or `"live"` (words while they talk, no silence detection: no `final`, `speech` or `pause`, and `hint` and `silenceMs` are ignored; take `partial` text unchanged for about half a second as the sentence).
- Each session counts once against the player's voice-input limit (20 a minute, shared with hold-to-talk). One listen at a time (a second answers `busy`).
- Start it from the player's click ("Begin", "Take the stand"): the first call makes the browser ask for the microphone.
- It ends with `{ ok: true }` on `listenStop()`, after 15 minutes (call `listen` again), or when the player leaves the chat. `{ ok: false, reason }`: `denied` (mic blocked), `unsupported` (no microphone or no WebRTC), `rate-limited`, `unavailable`, `busy`, `timeout`, `error`. On any `ok: false`, show the reason and offer a hold-to-talk button (`voice.record`) instead.
- `listenPause(true)` mutes the mic (nothing is heard or transcribed) until `listenPause(false)`. Call `listenStop()` in the effect cleanup.

**The characters' own voices.** The mic uses the browser's echo cancellation, but on loudspeakers a character's voice can still reach it and be transcribed as the player. Two ways:
- No interruptions: `listenPause(true)` before a character speaks, `listenPause(false)` when `tts.speak({ …, waitForEnd: true })` resolves.
- Barge-in (the player can talk over her): keep listening and stop her with `api.tts.stop()` when words arrive that are not part of her line (her echo transcribes as her own words). Drop a `final` that matches her line, including one that lands just after she finished (`silenceMs` plus transcription time later). With the default variants the player's words arrive only once they pause, so she is cut off at their first pause, not their first word; to cut at the first word use `variant: "live"`.

```tsx
// The player answers out loud; each finished sentence is their move. Talking over a
// character stops her. useOpenMic(api, onAnswer) → { mic, start, say }
function norm(s) { return String(s || "").toLowerCase().replace(/[\s\p{P}]/gu, ""); }

function useOpenMic(api, onAnswer) {
  var st = React.useState({ on: false, heard: "", level: 0, error: "" }); var mic = st[0]; var setMic = st[1];
  var saying = React.useRef("");                 // the line a character is speaking now; "" when nobody is
  var last = React.useRef({ text: "", until: 0 }); // her last line, still matched against late echoes
  function patch(p) { setMic(function (m) { return Object.assign({}, m, p); }); }
  function herEcho(text) {
    var t = norm(text).slice(0, 8); if (!t) return false;
    var lines = [saying.current, Date.now() < last.current.until ? last.current.text : ""];
    return lines.some(function (l) { return l && norm(l).indexOf(t) >= 0; });
  }

  function start() {                             // from the player's click
    patch({ on: true, error: "" });
    api.voice.listen({
      hint: "Hale, Veridian",                    // the card's names
      silenceMs: 800,
      onEvent: function (e) {
        if (e.k === "level") patch({ level: e.v });
        if (e.k === "partial") {
          patch({ heard: e.text });
          if (saying.current && norm(e.text).length >= 4 && !herEcho(e.text)) { api.tts.stop(); saying.current = ""; }
        }
        if (e.k === "final") {
          patch({ heard: "" });
          if (e.text && !herEcho(e.text)) onAnswer(e.text);
        }
      },
    }).then(function (r) { patch({ on: false, error: r.ok ? "" : r.reason || "error" }); });
  }
  React.useEffect(function () { return function () { api.voice.listenStop(); }; }, []);

  function say(text, voice) {                    // a character speaks one line
    saying.current = text;
    return api.tts.speak({ text: text, voice: voice, waitForEnd: true }).then(function (r) {
      if (saying.current === text) saying.current = "";
      last.current = { text: text, until: Date.now() + 800 + 1500 }; // silenceMs + transcription
      return r;
    });
  }
  return { mic: mic, start: start, say: say };
}

// In the game screen: send each answer, holding it while a reply is still being written.
var streaming = React.useRef(false); streaming.current = api.isStreaming;
var waiting = React.useRef([]);
function flush() { if (streaming.current || !waiting.current.length) return; api.sendMessage(waiting.current.join(" ")); waiting.current = []; }
var voice = useOpenMic(api, function (text) { waiting.current.push(text); flush(); });
React.useEffect(flush, [api.isStreaming]);
```

When a reply arrives, split it into lines by speaker and play them in order with `voice.say(line, thatCharactersVoiceId)` (each waits for the last), `prefetch` the next line while one plays, and show `mic.heard` as a live caption. The characters speak only while readout is on (`ttsState.enabled`; the sound check below); the mic works either way.

## Pattern: Voice Companion (a character who talks out loud, listens, and floats)

For a card where the character speaks to the player (a video call, a desktop companion). Readout and the mic are the player's Yumina switches: check them first and give the player a way to turn them on.

```tsx
// before the call: a sound check the player can act on
var tts = api.ttsState || {};
var askedRef = React.useRef(false);
function turnOnVoice() {
  askedRef.current = true;
  api.tts.setPrefs({ enabled: true });   // must run inside the click: Yumina shows its confirm dialog
}
// render, when tts.available && !tts.enabled:
//   <button onClick={turnOnVoice}>Turn on her voice</button>
//   and, if askedRef.current, a line: "Or turn it on in Settings › Display / Language › Voice readout"

// a mic test: a few seconds of level, then thrown away
function testMic(setLevel) {
  var stop = setTimeout(function () { api.voice.cancel(); }, 4000);
  api.voice.record({ requireLevels: true, onLevel: setLevel }).then(function () { clearTimeout(stop); });
}
```

Phones and Safari have no floating window; use picture-in-picture. Paint the character (and the subtitle) into a canvas every frame, put `canvas.captureStream(30)` into a muted `<video playsinline>` already playing on the page (tiny and nearly transparent is fine), and call `video.requestPictureInPicture()` in the button's click; a video that hasn't shown a frame yet is refused, so never create it in the click. iPhones and iPads refuse a canvas stream in PiP: play an uploaded video of the character (an idle loop plus a talking part) in that same video, seek to the talking part while she speaks, and call `video.webkitSetPresentationMode("picture-in-picture")` in the click (no subtitles there).

Put the supported browsers in the card's settings panel and its description: voice and mic work in Chrome, Edge, Safari and Firefox on computers and phones; pages opened inside chat or social apps often get no microphone; the floating window needs desktop Chrome or Edge; picture-in-picture is Chrome on Android and Safari on iPhone.

## Pattern: Live call (talk with a character out loud, both ways, with interruptions)

`api.realtimeVoice` opens a continuous voice call: the microphone stays open, the character answers in speech within a second, and either side can cut in. Use it when the creator asks for "call her", "talk to him like on the phone", "real-time voice". The always-on microphone above keeps the card's own story and voices; Voice Companion is hold-to-talk with the reply read out.

Tell the creator:
- The player pays from their Mushies, 60 a minute, charged as each minute starts. Yumina shows the price and asks before every call. A call ends after three minutes with nobody playing, when Mushies run out, or when the player leaves the chat or hides the tab.
- The character speaks in one of two built-in voices, `"marin"` (default) or `"cedar"`. A voice set on the character's entry (`entry.voice`) is for lines read aloud, not for a live call.
- Only cards rated for everyone (not sensitive or adult) can place a call on Mushies; on other cards the player needs their own OpenAI key in Settings. Hold-to-talk and read-aloud voices work on every card.
- It needs a microphone, so it does not work in the Studio preview or in pages opened inside chat apps.

Rules:
- Ask `api.realtimeVoice.getConfig()` first and show the call button only when `available` is true; the object existing proves nothing.
- Start from the player's click: `prepare()` first, then `start(...)`. Always pass `transport: "live"` and `tools: []`; without them the call asks the player for an OpenAI key.
- `instructions` (1 to 12,000 characters) is who the character is and how they talk. Write it from the card's character entry, in the card's language, with what the character knows about the scene now (`api.ai.context({ actor: "voice" })` returns the card's current direction for it).
- While the call is open, call `api.realtimeVoice.markActive()` on the player's key presses and taps, or a player who plays without speaking gets hung up on.
- Show what is said: `onEvent` gives `{ type: "transcript", role, id, text, final }`; keep the final ones on screen. The call's words do not enter the story chat: if the story should remember the call, send a short summary with `api.sendMessage` when it ends.
- Always give a hang-up button (`stop()`), show `status` messages (the `error` one carries a sentence for the player), and call `stop()` in the effect cleanup.

```tsx
export default function CallCard() {
  var api = useYumina();
  var rv = api.realtimeVoice;
  var [can, setCan] = React.useState(false);
  var [state, setState] = React.useState("idle"); // idle | connecting | connected
  var [note, setNote] = React.useState("");
  var [lines, setLines] = React.useState([]);

  React.useEffect(function () {
    if (!rv) return;
    rv.getConfig().then(function (c) { setCan(!!c.available); }).catch(function () { setCan(false); });
    var off = rv.onEvent(function (e) {
      if (e.type === "status") {
        setState(e.status === "connected" ? "connected" : e.status === "connecting" ? "connecting" : "idle");
        setNote(e.status === "error" ? (e.message || "The call could not start.") : "");
      }
      if (e.type === "transcript" && e.final && e.text) {
        setLines(function (prev) { return prev.concat([{ id: e.id, who: e.role === "user" ? "You" : "Maren", text: e.text }]).slice(-30); });
      }
      if (e.type === "call-notice") setNote(e.notice ? e.notice.message : "");
    });
    return function () { off(); rv.stop(); };
  }, []);

  var call = function () {
    setNote("");
    rv.prepare().then(function (p) {
      return rv.start({
        intent: p.intent,
        transport: "live",
        tools: [],
        voice: "marin",
        instructions: "You are Maren, the barkeep of the Ember & Rye: dry, warm, quick with a joke. The player just sat down at your bar. Speak in short spoken sentences.",
      });
    }).catch(function (err) { setState("idle"); setNote((err && err.message) || "The call could not start."); });
  };

  if (!rv || !can) return null;
  return (
    <div onPointerDown={function () { rv.markActive(); }} onKeyDown={function () { rv.markActive(); }} style={{ padding: 12, borderRadius: 12, background: "rgba(0,0,0,0.55)", color: "#fff" }}>
      {state === "idle"
        ? <button onClick={call}>Call Maren</button>
        : <button onClick={function () { rv.stop(); }}>{state === "connecting" ? "Connecting… (cancel)" : "Hang up"}</button>}
      {note ? <p style={{ marginTop: 8, fontSize: 13 }}>{note}</p> : null}
      <div style={{ marginTop: 8, maxHeight: 160, overflowY: "auto", fontSize: 14, lineHeight: 1.5 }}>
        {lines.map(function (l) { return <p key={l.id}><b>{l.who}:</b> {l.text}</p>; })}
      </div>
    </div>
  );
}
```

## Live characters (`RigCharacter`)

A **live character** is made from one picture (`make_live_character`, or the creator's own from the AI generation page). A card that only uses `<Chat />` needs no code for her (tsx skill: `portraitLive` on her entry, which also gives an entry with no voice her own). Use `RigCharacter` inside an interface of the card's own. She breathes, blinks, follows the pointer, talks, shows expressions and reacts to touch.

**Props:** `{ pack: "@rig:…", mood?: "happy"|"calm"|"annoyed"|"low"|"sleepy", voice?: boolean, speaker?: string, paused?: boolean, performance?: boolean, camera?: boolean, ctl?: ref, onTouch?: (part, soft) => void, onReady?: () => void, className?, style? }`.
- `pack`: always `"@rig:<id>"`, which follows the version the creator uses now with the settings they made on the generation page (`"@asset:…"` is one fixed pack as built).
- `mood` takes only `happy calm annoyed low sleepy`; an expression like `shy` or `surprised` is a `cue`.
- `voice` makes the mouth follow the platform's voice when it reads a reply aloud (loudness and vowels, shut between words, small nods on stressed syllables). Add `speaker="<her character entry's name>"` so the mouth moves for her own lines only and she listens through narration and other characters' lines (two characters on screen: give each its own `speaker`).
- `performance` (default on): idling, talking and moods use recorded human performances; false = a simple formula sway. `paused` stops drawing one you keep loaded but hidden.
- It fills its parent, so give the parent a size (e.g. a 360×520 box beside the chat); the background is transparent.
- `onTouch` gives the part touched (`"head"`, `"face"`, `"body"`…), e.g. to send a message or change a variable. `onReady` fires once `ctl` answers.

**Driving it through `ctl`** (`ref.current`):
- `.cue(id)` with id `nod tilt shake shy happy laugh surprised angry sad sigh lookdown sleepy heart wink doubt`, the creator's own expressions by name (`cue("坏笑")`), and the arm moves `wave clasp chest welcome shrug` (on a character whose arms show). `happy` is light and safe on every character; `laugh` is the big one; `angry`, `sad` and `surprised` show the face drawn for that character. The creator can switch cues off per character (`laugh`, `angry` and `sad` start off), and a cue that is off plays a gentler move: call the expression the story needs and let the settings decide.
- `.cue(id, { seconds, strength })` keeps it showing that long (a face rests at its strongest; nod and shake repeat) at strength 0..1.5, e.g. `cue("angry", { seconds: 6 })` for the whole reply (a plain cue lasts 1.3 to 3.6 s).
- `.hold(name, 0..1 or null)` holds any cue or own expression at that strength until set back to null, plus the levels `"heart"`, `"blush"`, `"eyes"` (lids, 1 open) and `"mouth"` (a level you feed it, e.g. from your own sound). Drawn faces look most natural below full strength: to keep a face until the story changes it, `hold(expression, 0.85)`, and `hold(previous, null)` before the next one.
- cue and hold take the ids above, the label the generation page shows in any language and case (`"Look down"`, `"Smitten"`, `"低头"`), or the creator's own expression names.
- `.talk(seconds)` while the reply streams and `.stopTalking()` when it ends; `.setMood(mood)`.
- `.activity("listen" | "think" | null)`: what she does between lines (listening while the player types or speaks, thinking while her reply is on its way).
- `.blink(false)` stops the automatic blinks, `.blink(true)` brings them back.

A whole screen of the card's own with the character beside the chat. The root element itself is the full-height layout: wrapping it in a bare `<div>` (no height) collapses everything to a strip.

```tsx
export default function MyWorld() {
  var api = useYumina();
  var ctl = React.useRef(null);
  var expression = api.variables.expression;   // a variable the AI sets
  React.useEffect(function () {
    if (!ctl.current || !expression) return;
    // a face for the whole reply, a little under full strength; a nod or a shake plays once
    if (/^(nod|shake|tilt)$/.test(expression)) ctl.current.cue(expression);
    else ctl.current.cue(expression, { seconds: 6, strength: 0.85 });
  }, [expression]);
  React.useEffect(function () { if (!ctl.current) return; if (api.isStreaming) ctl.current.talk(60); else ctl.current.stopTalking(); }, [api.isStreaming]);
  return (
    <div style={{ display: "flex", height: "100%" }}>
      <div style={{ width: 300, flex: "none" }}>
        <RigCharacter pack="@rig:…" mood="calm" voice speaker="Mia" ctl={ctl} onTouch={function (part) { if (part === "head") ctl.current.cue("shy", { seconds: 3 }); }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}><Chat /></div>
    </div>
  );
}
```

On a phone, put the character in a strip above the chat instead (`flexDirection: "column"`, the character's box `height: 220`).

**The player's face drives her (VTuber style):** add `camera` (`<RigCharacter … camera />`) and a button whose click calls `api.camera.start()` (Yumina asks the player first; it answers `{ ok, reason }`: `no-click`, `declined`, `denied`, `nocamera`, `unsupported`, `unavailable`, `load`, `timeout`); `api.camera.stop()` ends it. Only head, eye, brow and mouth numbers reach the card, never a picture (`api.camera.onFrame((frame, state) => …)`, ~30 a second); when the face is lost or the camera stops she eases back to her idle. Offer it, never require it.
