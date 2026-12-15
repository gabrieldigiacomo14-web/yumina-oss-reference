# TE-00 — Bundling third-party libraries into a Yumina card

**Date:** 2026-12-15 · **Where:** this cloud container (Node 22, headless Chromium with software WebGL) · **Hosted Yumina:** not used.

## Question
Can libraries such as PixiJS, ROT.js, XState, Yuka and a noise library run inside a Yumina card, given that card code cannot import npm packages?

## Method
1. Each library was pre-built with esbuild into one minified ES module file (`export * from '<pkg>'`, browser platform).
2. A test card `index.tsx` imported them as **local relative files** (`import * as PIXI from "./lib/pixi"`).
3. **Yumina's own card bundler** (`assembleBundle` from `packages/shared/src/card-code/compile.ts`, copied unchanged into a scratch folder) assembled the card.
4. The assembled code ran in headless Chromium inside an `<iframe sandbox="allow-scripts allow-forms">` carrying Yumina's sandbox Content-Security-Policy, copied from `packages/server/src/index.ts`.

Files: `run-bundle.mts` (step 3), `browser.cjs` (step 4). To rerun, install `sucrase@3 esbuild tsx rot-js pixi.js@8 xstate@5 yuka simplex-noise` and copy the compiler into `yc/`.

## Results

| Library | Version | Licence | Pre-built size (min / gzip) | Bundled by Yumina's compiler | Ran in sandbox |
|---|---|---|---|---|---|
| PixiJS | 8.23.0 | MIT | 993 KB / 284 KB | Yes | Yes — WebGL renderer, 2,000 rotating sprites, about 50 fps in software rendering |
| ROT.js | 2.2.1 | BSD-3-Clause | 63 KB / 21 KB | Yes | Yes — seeded RNG gave the expected value |
| XState | 5.33.5 | MIT | 47 KB / 15 KB | Yes | Yes — state machine transitioned |
| Yuka | 0.7.8 | MIT | 121 KB / 32 KB | Yes | Yes |
| simplex-noise | 4.0.3 | MIT | 4 KB / 2 KB | Yes | Yes |

- Whole assembled card: 1.29 MB. Load and execution: 84–97 ms on the container's CPU.
- Inside the sandbox: `fetch` **blocked**; Blob **Worker ran**; WebGL2 **available**; `localStorage` **blocked**.

## What this does not prove
- Nothing ran on **hosted yumina.io**: import limits, the editor's handling of a 1 MB file, publishing review and real load times are untested (TE-01).
- Nothing ran on **iPhone Safari/WebKit**: memory, GPU limits and frame rate are untested (TE-07).
- The 50 fps figure is software rendering on a server CPU. It says nothing about phones.
