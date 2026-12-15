---
id: TEC-RENDER
title: Rendering and external libraries inside Yumina
status: proposal
version: 0.1
depends_on: [TEC-AUDIT]
affects: [PRS-UI, PRS-ART, TEC-ARCH]
---

# Rendering and external libraries inside Yumina

**Correction to the initial assessment (section 7.1):** it said there are "no outside libraries (no PixiJS…)". That was too strong. Card code cannot *import npm packages*, but libraries **pre-built into local card files do work**: verified in the source and in a runtime test outside hosted Yumina.

## 1. The six ways to get code into a card

| Route | Works? | Evidence | Recommendation |
|---|---|---|---|
| **Import an npm package directly** (`import "pixi.js"`) | **No.** The bundler resolves only relative paths | S | — |
| **Import our own local TS/JS files** (`./engine/core`) | **Yes** | D, S, R | Main route for our framework code |
| **Pre-compile a third-party library into a local module file** | **Yes** | S, R ([TE-00](experiments/te-00-library-bundling/README.md)) | **Recommended** for PixiJS and small libraries |
| **Load an external script from an HTTPS address** | **Allowed by the security policy** (`default-src https:`) | S (not run) | **Avoid.** It depends on a third-party host at play time, may fail review, and makes the game's behavior change without a new card version |
| **Canvas 2D / WebGL directly** | **Yes** | S, R | Fine for simple maps; a library saves months for anything bigger |
| **Yumina's built-in rendering** (`loadThree`, `loadWorld`) | **Yes**: Three.js with loaders and controls is built in and shared | D, S | Use for any 2.5D/3D view instead of bundling Three.js ourselves |

## 2. Library verdicts

| Library | Verdict | Notes |
|---|---|---|
| **PixiJS 8** (2D WebGL renderer) | **Feasible.** Runs under the sandbox policy (R) | About 1 MB minified, close to the editor's 1 MB per-file import limit (D). A custom PixiJS build with only the parts we use should be well under it. MIT |
| **Three.js** | **Built in** via `loadThree()` | Don't bundle it. MIT |
| **ROT.js** (field of view, pathfinding, map generation, seeded RNG, scheduler) | **Feasible** (R) | Useful for tile-map algorithms. BSD-3 |
| **XState** (state machines) | **Feasible** (R) | Useful for interface flows. Game rules should stay plain data and pure functions instead (see architecture) |
| **Yuka** (steering, navigation, goal-based AI) | **Feasible** (R) | Built for real-time steering; our NPCs are turn- and schedule-based, so likely unnecessary |
| **simplex-noise** and similar procedural libraries | **Feasible** (R) | Tiny; useful for terrain and climate generation |

## 3. Constraints that matter on phones

| Topic | Finding | Status |
|---|---|---|
| Code size | Editor import: up to 300 files, 1 MB each (D). Whole card including code: 10 MiB per save (S). A framework of a few hundred KB plus a trimmed PixiJS fits comfortably | Hosted limits untested |
| Load time | 1.29 MB bundle parsed and run in under 100 ms on a server CPU (R). Phones are several times slower | iPhone untested |
| Memory | Not measured. Textures dominate memory in a 2D game; texture atlases and loading only the current region's art are the standard controls | Untested |
| Rendering | WebGL2 available in the sandbox (R). PixiJS falls back to Canvas if WebGL fails | iPhone untested |
| Assets | Images up to 10 MB and audio up to 25 MB per asset (S); loaded over https or `api.fetchAsset()`; `assetLoading: "on-demand"` lets the card control preloading (D) | Hosted untested |
| Background work | Blob Web Workers run in the sandbox (R): simulation catch-up can run off the main thread. (The life simulator assumed workers were unavailable; they are available at least in Chromium) | iPhone untested |
| Offline storage | `localStorage` blocked (R); card storage goes through `api.storage` | — |

## 4. Recommendation (for approval)

> Director, 2026-12-15: PixiJS stays a leading candidate; HD-2D, 2.5D and isometric 3D stay open; nothing is finalized until gameplay requirements are known and realistic workloads are tested on hosted Yumina and a physical iPhone.


- **Renderer:** PixiJS for the 2D map, local-exploration and combat views; React for menus, sheets, journal and dialogue. Three.js through `loadThree()` only if we later choose a 2.5D view.
- **Do not build our own graphics engine.** Build only the thin layer that turns game state into PixiJS display objects.
- **Load libraries as local pre-built files,** never from external URLs at play time.
- **Keep the renderer out of the simulation core.** The core never imports PixiJS; it produces state, and the presentation layer draws it. This keeps the core portable and testable without a browser.
- Before committing: TE-01 (hosted import and load) and TE-07 (iPhone performance).

This changes the realistic visual ambition: an animated, tile- or sprite-based 2D world is feasible on Yumina, not only static illustrations. Q-0020 (visual perspective) is now an open art decision rather than a technical limit.
