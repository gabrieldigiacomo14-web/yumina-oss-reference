# AGENTS.md — Eldoria 3D

Instructions for agents (Claude Code and others) working on `worlds/eldoria-3d` in this repository. There was no earlier
AGENTS.md for Eldoria. The user's instructions in a session take precedence over this file.

## Authority and scope

- **This folder is the implementation authority** for Eldoria 3D. Develop on the branch the session names (currently
  `claude/3d-rpg-conversion-u2xj49`). Do not replace the engine, reset progress or overwrite working systems.
- **Preserve:**
  - the seven realms;
  - canonical geography, settlements, rivers and roads;
  - player and NPC state, and save compatibility;
  - the 3d6 resolution system;
  - character creation and progression;
  - real-time exploration with turn-based combat;
  - mobile landscape controls;
  - every working feature.
- **Determinism.** World generation must stay a pure function of canonical coordinates (`src/worldgen.tsx`).
  - Decoration must use its own seeded streams (`rng(hashStr(id + ":purpose"))`), never extra draws from a layout stream.
  - The `layout` browser scenario pins Aurelia City's 187 building footprints, and `tools/world-test.mjs` guards roads, bridges and spawns.
- **three.js is Yumina's built-in r180** (`loadThree()`, injected into the card's scope like `useYumina`; `src/three.tsx`
  `loadEngine()`). Never load three from a CDN or paste it into the card: Yumina's 3D guide forbids it, and Yumina's own
  player tooling could not start the card while it did (December 2026). Moving off r149 was a deliberate milestone (Y1): every
  light intensity goes through `LI()` (r149's legacy lighting multiplied by π), colour textures use `colorSpace`, point lights
  use `decay: 0`. Do not upgrade or downgrade three yourself; Yumina decides the version.
- Do not add an external engine as a dependency. Vendor small, compatible, permissively licensed modules as TSX files
  that read the global `THREE` (pattern: `src/bvh.tsx` from `tools/gen_bvh.mjs`), each with its licence header and a
  generator script in `tools/`. glTF loading and meshopt decoding are Yumina's own (`kit().parseGLB`).

## Development methodology

- **[GAME_DEVELOPMENT_MANUAL.md](GAME_DEVELOPMENT_MANUAL.md) governs how work is done here** (added by the creator on
  16 December 2026). Read its sections 2 to 4 and Appendix B before starting a milestone.
- **[docs/MANUAL_AUDIT.md](docs/MANUAL_AUDIT.md) is the audit of this project against its 38 steps.** Update it when a gate
  gains evidence or a decision is made. As of the audit, the Phase III and Phase IV gates are not passed: no playtest by a
  person and nothing on a physical device is recorded, and the concept, pillars and first-release scope are not written down.
- **The manual does not authorise scope by itself** (Appendix B). The creator decides identity, scope and approval
  (section 4.4). Do not write a vision, pillars or scope and treat them as approved; offer drafts.
- **Status words** are the manual's (section 3.4): Implemented, Integrated, Technically verified, Experience validated and
  so on. "Technically verified" is the most an agent can claim alone.
- **Evidence kinds** are kept apart in every report: Harness (headless Chromium with Yumina-like shims), Hosted Yumina
  (`screenshot_ui` in Yumina's own player), Self-hosted Yumina (not set up), Device (a person on a physical iPhone).
- **Milestone reports** follow section 4.3: objectives, what was implemented, decisions and reasons, files, tests, the
  build, performance observations, unresolved problems, remaining acceptance criteria, next activities, and what needs
  the creator's evaluation.
- **Order of work** follows the audit's risk register: evaluation before more implementation (section 2.2). New systems
  wait until gates III and IV have evidence, unless the creator asks for them.

## Yumina runtime facts (verified in source; details in docs/research)

- **Compilation:**
  - `rootComponent` files are compiled by Sucrase, and every `import` is deleted by regex. Only relative imports resolve.
  - Keep each import on **one line**: the strip regex does not span newlines.
  - Injected globals: React, useYumina, Icons and a few chat components. There is no ReactDOM and no three.
- **Sandbox:**
  - The iframe is `sandbox="allow-scripts allow-pointer-lock"` (opaque origin).
  - CSP: scripts from any `https:` host; `'unsafe-eval'`; img and media from `https:`, `data:` and `blob:`; `connect-src 'none'`.
  - There are no Workers.
  - `window.fetch` is shimmed: anything except `/api/*` rejects, including `blob:` and `data:`. Use
    `GLTFLoader.parse(bytes)` and `TextureLoader`, never `ImageBitmapLoader`, `FileLoader` or `fetch`.
- **Assets** (details: [docs/research/ASSET_ARCHITECTURE.md](docs/research/ASSET_ARCHITECTURE.md)):
  - Binary data arrives only through `api.fetchAsset("@asset:<uuid>")` (ArrayBuffer, 32 MiB per call, 30 s) or base64.
    World export does not carry uploaded assets.
  - `assets/manifest.json` is the single, versioned list of content in the creator's Yumina library (kind, group, `v`, file,
    asset id, bytes, sha256). `tools/gen_asset_manifest.mjs` writes `src/asset-manifest.tsx` (references; base64 only for a
    file that changed since upload, or with `--embed`).
  - Load content only through `src/assets.tsx` (deduplicated, queued with a per-tier concurrency cap, retried when transient,
    integrity-checked, reference-counted, evicted under a per-tier GPU budget). Never call `api.fetchAsset` elsewhere.
  - Only the `core` group loads before play; everything else is requested by location or need (`streamAssets`,
    `RIG.want`). Do not add start-up loads for content the first minutes of play do not show.
  - `rootComponent.assetLoading` is `"on-demand"` (set in `tools/build.mjs`): Yumina preloads nothing.
  - Never write an asset reference or binary data into a variable, entry or first message; the build fails if one appears.
  - Parse models with the kit's `parseGLB` (`kit()` in `src/three.tsx`): it reads embedded pictures through `<img>`, because
    the sandbox refuses `fetch(blob:)`. Decode pictures the same way (the store's `texture` decoder).
- **Size:**
  - World saves are capped at **10 MiB** including `rootComponent.compiled`. Above it, `compiled` is dropped and every play recompiles in the browser.
  - Any `data:xxx/` text in the sources also stops precompile stamping.
  - Base64 counts twice (source and compiled). `tools/build.mjs` reports the size against a 9 MiB budget and fails over 10 MiB
    or when any `data:<type>/` text is in the sources. The world was 2.61 MiB after milestone Y1.
- **Storage:**
  - `api.storage` is the parent tab's localStorage, strings only and device-local. Always `JSON.stringify` objects.
  - Variables persist on the server per session. Only ids declared in `world.variables` survive.
  - Each write PATCHes the whole variable map. Batch writes and keep blobs compact with `aiAccess: "none"`.
- **Testing:** the harness (`tools/build-harness-page.mjs <out> <three@0.180.0 package dir>`) now imitates Yumina's sandbox:
  `loadThree()` built like Yumina's kit, a fetch shim that refuses everything but `/api/` (blob: and data: included),
  string-only `api.storage`, and `fetchAsset` served from `assets/models`. It still lacks the real CSP, the opaque-origin iframe,
  the parent bridge and real devices. The Yumina connector's `screenshot_ui` runs a card in Yumina's real player (desktop
  Chromium or a 390×844 touch emulation, no GPU): use it as the acceptance check for runtime behaviour, on a draft card, never
  by writing to the published card. Nothing has been verified on a physical iPhone; say so in reports.
- **Real-player validation and the iPhone checklist:** [docs/YUMINA_VALIDATION.md](docs/YUMINA_VALIDATION.md) records what ran
  in Yumina's player, the faults found there, and the checks only a physical iPhone can make. Keep it current.
  - `screenshot_ui` cannot do landscape phones, reloads, or anything that needs a GPU or minutes of play. "Begin Your Legend"
    there sends a billed GM turn.
  - Settings → Diagnostics (`Game.prototype.diagnostics`, `Diagnostics` in `src/hud.tsx`) is how a tester reports from a
    device. Add a row there when a new subsystem can fail silently.
- **Frame budget:** the `perf` scenario holds a triangle budget for a frame at the Aurelia spawn (Low: 400,000, or 650,000
  on its heaviest frame). Instanced batches must have bounds and culling on; distant chunks use the `:far` tree templates;
  every NPC starts in the crowd model and `npcDetail` promotes by distance. Do not add content that is drawn at any distance
  without a detail level.

## Reference library

- 18 reference repositories (the user's forks and private repositories) live outside this repository at
  `/workspace/eldoria-references/`, with library versions in `_pinned/` (three r149, three-mesh-bvh 0.5.24: what Eldoria ran before milestone Y1; it now runs
  Yumina's three r180 and three-mesh-bvh 0.9.15).
- Recreate them in a new container with `tools/setup-references.sh`. Private repositories must be attached to the session
  first.
- Read before relying on them:
  - [docs/research/REFERENCE_REPOSITORIES.md](docs/research/REFERENCE_REPOSITORIES.md): index, paths, commits and where to look first.
  - [docs/research/REFERENCE_REPOSITORY_AUDIT.md](docs/research/REFERENCE_REPOSITORY_AUDIT.md): per-repository findings with file and line citations.
  - [docs/research/GRAPHICS_TECHNIQUES.md](docs/research/GRAPHICS_TECHNIQUES.md): techniques against Yumina, three.js and iPhone constraints (written for r149; see its December note).
  - [docs/research/INTEGRATION_CANDIDATES.md](docs/research/INTEGRATION_CANDIDATES.md): ranked next steps (P0 production fixes first) and rejected options.
- **Cloning is not permission to copy.**
  - No GPL or AGPL code enters Eldoria without a deliberate licence review and the user's approval. That covers MakeHuman
    code, shaders and `.mhanim` clips, RPGAtlas, and the Yumina platform code (Eldoria only targets its API).
  - MIT, BSD and Apache code may be adapted with its notice kept.
  - MakeHuman assets are CC0.
- **Reference images** (Yumina-Image-references) are art direction only. They are not licensed for production; do not ship their pixels.
- **Respect the other repositories' rules.** Treat all of them as read-only: never commit or push to them.
  - UGDL is a read-only knowledge library; its implementation layer is dormant without explicit authorisation.
  - Yumina-Game-Foundry keeps games isolated under `games/<id>`.
  - Do not move STGAAB lore, characters or mechanics into Eldoria.
- Never commit the clones, large asset collections or generated binaries into this repository (the built GLBs in
  `assets/models/` and `dist/eldoria-3d.json` are the existing, deliberate exceptions).

## Working conventions

- **Build and tests:**
  - Build: `node tools/check.mjs && node tools/build.mjs` (writes `dist/eldoria-3d.json`).
  - Tests: `node tools/unit.mjs`, `node tools/world-test.mjs`, `node tools/lint.mjs <harness>` and `PW_CORE=… node tools/browser-test.mjs <harness> [scenario…]`.
  - Do not run heavy CPU jobs (Blender builds, screenshot renders) during the full browser suite: timing-sensitive scenarios fail under contention.
- **Character assets:**
  - Rebuild with `tools/character/build.sh` (Blender `bpy`, gltfpack), then `node tools/gen_asset_manifest.mjs`.
  - Identity (Y2): faces come from `RIG.identityOf(look)` (`look.faceSeed`, else the face, species, gender and skin the player
    chose) and `look.age` (0..1; `RIG.ageFromYears` maps years by ancestry). Townsfolk draw both from their own seeded stream in
    `Game.populate`; never from the layout stream. Check faces with the `shot-faces` scenario (`FACE_FOV`, `FACE_GAP`,
    `HUMAN_GLB`), and keep the `identity` scenario passing: it catches eyes or hair drifting off the head.
  - Keep `gltfpack -ce ext`: Yumina's r180 GLTFLoader reads `EXT_meshopt_compression` only, not `KHR_meshopt_compression`.
  - After rebuilding a GLB, upload it to the creator's library and update its entry in `assets/manifest.json` (asset id,
    bytes, sha256, uploaded, and bump `v`); until then the generator embeds it as base64 (about 2.7 MB per model, twice).
- **Reporting:** distinguish implemented, tested in headless Chromium, tested inside Yumina, and needing external assets. Do not
  present procedural placeholders as finished realistic art.
