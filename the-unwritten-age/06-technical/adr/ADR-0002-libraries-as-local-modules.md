# ADR-0002 — Third-party libraries as pre-built local modules; PixiJS for 2D

- **Status:** proposal. PixiJS is the leading 2D candidate, **not final**; HD-2D, 2.5D and isometric 3D (Three.js via `loadThree()`) stay open until gameplay requirements and realistic workloads are tested (director, 2026-12-15). TE-00 ran in headless Chromium only, not on hosted Yumina or an iPhone.
- **Context:** Card code cannot import npm packages but resolves local relative files. Experiment TE-00 showed pre-built ROT.js, XState, Yuka, simplex-noise and PixiJS run under Yumina's bundler and sandbox policy (outside hosted Yumina). External scripts over https are allowed by the policy but create a play-time dependency.
- **Decision:** Pre-build each library into a local module file with a pinned version and logged licence. Use PixiJS for 2D map, exploration and combat views; React for menus; Three.js only via Yumina's built-in `loadThree()`. Never load code from external URLs at play time. The core never imports a renderer.
- **Alternatives:** hand-written Canvas renderer (months of work); external CDN scripts (fragile); Three.js for everything (heavier for 2D).
- **Consequences:** ~300 KB gzip for PixiJS (less with a trimmed build); need TE-01 (hosted) and TE-07 (iPhone) before final commitment.
