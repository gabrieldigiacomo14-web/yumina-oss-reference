# TE-11 — Live movement on a deterministic clock

**Date:** 2026-12-15 · **Where:** this cloud container: Node 22 and headless Chromium (software rendering) inside an iframe carrying Yumina's sandbox attributes and Content-Security-Policy · **Hosted Yumina:** not used · **iPhone:** not used.

## Question

Can responsive live movement, pausing, time acceleration, regional simulation and exact replay all run on one deterministic engine inside a Yumina card? And what does saving cost?

## What was built

The real UWE core (`uwe/src`), not a throwaway: an **event-scheduled integer clock** (DEC-0005), tile movement with durations, the environment rules (fire, water, steam, ice), keyed random draws, and recurring regional (daily) and global (monthly) events. The test world (`uwe/test/scenario.ts`) has a 48 × 32 map, a player, 20 wandering NPCs, 12 regions and a monthly trade event.

- `bench.ts`: Node measurements. Run with `node bench.ts`.
- `browser-entry.tsx`, `run-browser.mts`: the same code bundled by **Yumina's own card compiler** and run in the sandboxed iframe. Run `tools/setup.sh` once, then `../../../tools/node_modules/.bin/tsx run-browser.mts`.

## Results

### Determinism

| Check | Result |
|---|---|
| One long advance vs. many uneven short ones (2 game hours, fire burning) | Identical state hash |
| Three years in one leap vs. day by day (regional and global tiers) | Identical |
| A recorded "live" session (uneven frames, 1,397 commands, clock halts) replayed from scratch | Identical |
| Save to JSON and reload halfway | Identical |
| Node vs. Chromium sandbox, same scenario (3 game days) | Identical hash `551706950a74912f` |
| Main thread vs. Blob Web Worker in the sandbox (100-year leap) | Identical hash |

### Cost (Node, one server core; a phone will be several times slower)

| Scenario | Time | Events |
|---|---|---|
| 1 game hour, 20 NPCs walking | 57 ms | 53,117 (about 1.1 µs each) |
| The same at ×12 live speed | **0.19 ms of simulation per real second** | |
| 1 game hour, 100 NPCs | 708 ms (2.4 ms per real second at ×12) | 249,036 |
| 1 game hour with a grass fire (169 burning or hot cells at peak) | 54 ms | |
| 12 regions, 1 year leap | 3 ms | 4,332 |
| 12 regions, 100 years | 112 ms | 433,200 |
| 60 regions, 100 years | 657 ms | 2,161,200 |

### In the browser sandbox (Chromium, software rendering)

| Measure | ×12 live | ×30 live |
|---|---|---|
| Frame rate | 60 fps | 61 fps |
| Simulation time per frame (median / 99th percentile / worst) | 0.0 / 0.3 / 0.5 ms | 0.0 / 0.1 / 0.3 ms |
| Largest player movement between two frames | 0.41 tile | 1.20 tiles |
| State unchanged while paused | Yes | Yes |

- A whole game day at full speed (20 NPCs): about 1.05 s.
- 100-year leap, 12 regions: 106 ms on the main thread, 103 ms in a Blob worker.
- Source size of engine plus test world: 51 KB; assembled: 46 KB.

### Save traffic (ten real minutes of live play at ×12; state about 25 KB)

| Save every | Requests | Whole state each time | Only changed domains |
|---|---|---|---|
| 1 s | 600 | 15.1 MB | 2.3 MB |
| 4 s | 150 | 3.8 MB | 0.58 MB |
| 10 s | 60 | 1.5 MB | 0.24 MB |

The `core` and `ents` domains changed on every save (the clock, and actors' positions). `maps` changed only while fire burned; `regions`, `contracts` and `log` hardly at all.

## Conclusions

1. **The event-scheduled clock works for every mode.** Live play, pause, step mode, fast-forward and century leaps are one mechanism. Order invariance holds by construction and is tested.
2. **Movement is smooth without a fixed-step loop.** The simulation moves actors tile to tile with durations; the screen interpolates. At ×12 the character moves less than half a tile per frame. At ×30 it exceeds a tile per frame, so **live speed should stay at or below about ×20**; beyond that, use fast-forward without animation.
3. **Simulation cost is negligible at this scale** and leaves the frame budget to drawing. The first hot spot is the linear search for who stands on a tile (cost per event rose 2.6× from 20 to 100 actors). A per-map position index is the planned fix when a prototype needs crowds.
4. **Century leaps are cheap for a dozen regions and noticeable for sixty.** Regional rules in the real game will be heavier than this test's. Plan: bounded batches with a progress display, a Blob worker for long leaps, and coarser cadence for far regions if needed.
5. **Save by volatility, not only by subject.** Splitting state into domains cut traffic to 15% of whole-state saving. Because actor positions change constantly, the game should keep **fast-changing data (positions, current actions, the clock) in a small domain of its own**, apart from slow data (skills, inventories, relationships). Recommended cadence: save changed domains about every 4 seconds in live play, immediately after any committed outcome, and when the page is hidden.
6. **A Blob worker can run the engine** in the sandbox, with identical results. In a real card the worker needs the engine source as text; the build tool can provide it.

## Limits of this experiment

- **Not hosted Yumina.** Real network cost, request rate limits, and the editor's handling of the files are untested (TE-02).
- **Not an iPhone.** Safari's JavaScript engine, memory limits, touch input and real frame rates are untested (TE-07). Node and Chromium share one JavaScript engine (V8), so the cross-engine equality above does not yet cover Safari. The engine uses only whole-number arithmetic for anything authoritative, which is the standard precaution.
- Rendering here was a plain 2D canvas with coloured squares, not the game's art.
- In one of two browser runs, the first five-second live phase reported less game time than expected (25 s, not 60 s) with normal frame counts; the second run was correct. The cause was not found. The screen clock caps a frame's step at 100 ms by design, so a stalled page loses game time and never jumps, but this needs watching on real devices.
