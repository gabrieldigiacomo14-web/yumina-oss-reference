---
name: audio
description: Create and manage audio tracks (BGM, SFX, ambient). Use when the user wants background music, sound effects, audio directives, or conditional audio via behaviors.
---

# Skill: Audio

**All durations are in seconds, not milliseconds**, everywhere: track `fadeIn`/`fadeOut`, `fadeDuration`, `maxDuration`, `crossfade N`. Passing `1000` means a 1000-second fade.

## Tracks

`write_audio` creates or updates a track:

| Field | Description |
|-------|-------------|
| id | Unique kebab-case ID |
| name | Display name |
| type | `bgm` (music, usually looping, volume ~0.3–0.5), `sfx` (short one-shot, ~0.5–0.8), `ambient` (looping environment, ~0.1–0.3) |
| url | `@asset:{id}` for uploaded files |
| loop | true for BGM and ambient |
| volume | 0.0–1.0 |
| fadeIn / fadeOut | Fade durations |
| maxDuration | Auto-stop after N seconds (useful for SFX) |
| aiNote | When to play it, for the AI music pick (below) |
| allowAiControl | false = only behaviors, playlists and scripts may play it |

## AI music pick (smart tracking): the default way to score a card

Give a `bgm` or `sfx` track an `aiNote` and it joins smart tracking's pool (editor: 「什么时候放」 for BGM, 「什么事发生时放一次」 for SFX; ambient tracks are not picked). After every reply a small decision model reads the turn and:
- **BGM**: picks the track whose note fits the scene now, or keeps the current one. It does not depend on the story model writing `[audio:]` directives.
- **SFX**: fires each SFX whose note matches what just happened (up to 12 SFX are checked).

Write the note as a scene, not a genre: "battle or chase, danger right now", "quiet night alone together", "a door is kicked open". Two tracks with near-identical notes make the judge flip between them. Skip the note for tracks only a behavior or custom UI should start.

World-level switches go through `update_settings { continuity: {...} }`:
- `music.overRules` (default false): whether an AI pick may override an active conditional-BGM rule.
- `music.once` (default false): an AI-picked track plays once, then the default playlist resumes.
- `music.duck` (default true): dip BGM while an AI-picked SFX plays.
- `bgm: false` / `sfx: false` ignore the notes; `enabled: false` turns smart tracking off.

If a reply already contains an `[audio:]` directive, the judge leaves audio alone that turn.

## Voice readout (TTS)

Players can turn on voice readout (in Settings, or by accepting the dialog a card's "turn on her voice" button opens; see the tsx-voice skill's **Voice Companion** pattern). Lines are read by fish.audio voices. Authors can pin voices:
- A character: `write_entry { id, voice: "<32-hex id>" }` on a `role: "character"` entry. It wins over the player's own pick.
- The narrator: `update_settings { narratorVoice: "<id>" }`, also used for speaking characters with no voice.
- Unset: voices are cast from the player's voice pool automatically, which is usually fine. Pin voices only when the creator asks.

Where a voice id comes from:
- The curated catalog in `write_entry.voice`'s description (each label gives language, gender, tone).
- `list_voices`: the creator's own voices (designed, cloned, or kept from the voice plaza 声音广场) and voices shared on the plaza, each with what it sounds like. Use it when the creator says "my voice", "the one I made", "find her a voice", or the catalog has no fit; `list_voices { query: "…" }` searches the plaza.
- An id the creator pastes.
- A live character's (动态立绘) own voice, set with the 声音 button on her card on the AI generation page, `save_voice` with `live_character`, or `edit_live_character` `voice` over MCP. `write_entry { portraitLive: "@rig:<id>" }` on an entry with no voice also gives the entry hers. An entry that already has another voice keeps it and the result says so: ask the creator which one.

Tell the creator which voice you chose, by its name, and that the card's voice picker (right-click a character on the canvas → Voice…) plays a sample of it and of any other. No fitting voice yet? The same picker has "Design a voice with AI", and the creator can clone one from a 5–90 s recording on the workbench's voice page. When the creator asks you to make one: `design_voice` from a description (paid, gives a few candidates to listen to), then `save_voice` the one they pick (free). The Studio assistant cannot clone; over the outside MCP, `clone_voice` takes a recording. Both land in the creator's voices (我的声音) and work as any character's voice.

These voices read lines aloud (`api.tts.speak` and voice readout). A live call (the tsx-voice skill's **Live call** pattern) cannot use them; it has two voices of its own. `update_settings { voiceInputMode }`: `"confirm"` (default) puts hold-to-talk speech in the input box for review, `"auto"` sends it.

## AI audio directives

The story AI is told every track it may control and can write:
```
[audio: battle-bgm play]
[audio: tavern-ambient stop]
[audio: battle-bgm crossfade 2]
[audio: ambient-rain volume 0.3]
[audio: intro-sfx play chain:main-bgm]
```
The number after `crossfade` is the fade in seconds; after `volume`, the level. `chain:<id>` starts that track when this one ends (a title sting into exploration music).

## Conditional audio via behaviors

Shortcut paths with a `set` effect:
```json
{ "type": "set", "path": "@audio.bgm", "value": "battle-bgm" }
{ "type": "set", "path": "@audio.sfx", "value": "achievement-sfx" }
{ "type": "set", "path": "@audio.stop", "value": "tavern-ambient" }
```

Full control with an `emit` effect (`action`: play | stop | crossfade | volume; optional `volume`, `fadeDuration`, `chainTo`, `maxDuration`):
```json
{ "type": "emit", "event": { "type": "audio:play", "trackId": "battle-bgm", "action": "crossfade", "fadeDuration": 2 } }
```

Combat music when health drops below 50: trigger `state:crossed` on `health`, `direction` "drops-below", `threshold` 50, then the `emit` above. Use `state:crossed`, not `state:changed` + a condition, which would restart the crossfade on every later health change (rules skill).

## Audio API in custom components

`useYumina()` gives custom components:
- `api.playAudio(trackId, opts?)`: `opts` = `volume`, `fadeDuration`, `chainTo`, `maxDuration`, `duckBgm` (lower BGM while it plays, e.g. explosions and reveals), `loop` (override the track's loop for this playback).
- `api.stopAudio(trackId?, fadeDuration?)`: stop one track, or all with no id. It destroys the element; the next play starts from the beginning.
- `api.pauseAudio(trackId)` / `api.resumeAudio(trackId)`: pause in place and resume from the same position.
- `api.onAudioEnded(cb)`: `cb(trackId)` when a non-looping track finishes; returns an unsubscribe function.
- `api.setAudioVolume("bgm" | "sfx", v)` / `api.getAudioVolume("bgm" | "sfx")`: the per-type volume channels.

A hand-rolled player with single/list/shuffle modes: `playAudio(id, { loop: true })` for single-loop, `{ loop: false }` for play-once, `pauseAudio`/`resumeAudio` for pause (not `stopAudio`), and auto-advance on end:
```tsx
React.useEffect(() => api.onAudioEnded((endedId) => {
  if (endedId === currentTrackId && mode !== "single") playNext();
}), [currentTrackId, mode]);
```
