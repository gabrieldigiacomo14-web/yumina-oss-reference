---
id: TEC-AUDIT
title: Yumina source-code audit
status: proposal
version: 0.1
audited_commit: a302f566e7a75c54838a210b218f6a42cbe145f7
yumina_version: 0.0.89.0
date: 2026-12-15
affects: [TEC-ARCH, TEC-CAPS, TEC-YUMINA]
---

# Yumina source-code audit

Audit of `gabrieldigiacomo14-web/yumina-oss-reference` at upstream commit `a302f56` (Yumina 0.0.89.0; the Yumina packages are identical on this branch, which only adds the design folder). No upstream file was changed.

## Evidence levels

Every finding carries one of these. The capability matrix uses the same codes.

| Code | Meaning |
|---|---|
| **D** | Documented in Yumina's docs only |
| **S** | Confirmed by reading the source code |
| **R** | Run and observed by us, outside hosted Yumina (Node or headless Chromium in this container), using Yumina's own code where noted |
| **H** | Observed on hosted yumina.io (none yet: no hosted session was used) |
| **—** | Not found, or contradicted |

Hosted yumina.io may run a different version from this repository. The repository is the open-source edition; hosted features can differ (see section 11).

---

## 1. Package map and licences (S)

| Package | npm name | Licence | Role | Dependencies of note |
|---|---|---|---|---|
| `packages/engine` | `@yumina/engine` (`@yumina.io/engine` on npm) | **Apache-2.0** (with NOTICE) | Runs a card: state, lore matching, prompt assembly, reply parsing, behaviors, memory | `zod`, `js-tiktoken` only. No React, no server, no database. It imports nothing from `@yumina/shared` (only comments mention it) |
| `packages/games` | `@yumina.io/games` | **Apache-2.0** | Game SDK: call a Yumina server one turn at a time | none |
| `packages/shared` | `@yumina/shared` | **AGPL-3.0-only** | Shared types, limits, **the card-code compiler** (`card-code/`), multiplayer and realtime helpers | `zod`, `sucrase` |
| `packages/app` | `@yumina/app` | **AGPL-3.0-only** | The web app: editor, player, the card sandbox, the Three.js kit | React, CodeMirror, Radix, three, MediaPipe and others |
| `packages/server` | `@yumina/server` | **AGPL-3.0-only** | Hono + Drizzle server: sessions, messages, AI calls, rooms, assets | esbuild, pglite, AWS S3, better-auth and others |
| `docs/` | — | **CC BY 4.0** | Documentation | — |
| Name and logo | — | Trademark of Yumina Inc. | Not covered by any licence | — |

Consequence: only `engine` and `games` can go into a closed-source product. **The card-code compiler is in `shared` and is AGPL.** Using it privately as a build tool is not distribution; shipping it inside a proprietary product would be. Flagged for legal review (licensing document, L-03).

## 2. Engine module inventory (S)

| Module | What it actually is | Useful to us? |
|---|---|---|
| `state/game-state-manager.ts` | Variable store: get, set, apply effects, formulas, snapshots, directives, rule cooldowns, per-seat values | **Only as the persistence envelope** on Yumina. It is variable-centric, not entity-centric |
| `state/condition-evaluator.ts`, `state/formula.ts` | Condition operators (`eq`, `gt`, `contains`…) and a safe formula language (`min`, `max`, `clamp`, `if`…) | Possibly, for card-level glue. Our core needs its own typed rule language |
| `reactions/`, `rules/`, `events/` | Behaviors: trigger → conditions → actions, with an event bus | For card glue only (for example "action fired → notify"). Too limited for simulation |
| `combat/resolve-turn.ts` (120 lines) | One-on-one attack or flee: damage = attack − defense ± 3 | **No.** A toy; also used by a server route |
| `spatial/` (615 lines) | Scenes of grid tiles with rectangular zones, entities and exits; zone enter/leave events | Its data shape is a reasonable reference. Too simple for our maps; we build our own |
| `timer/` | Countdown and interval timers in **real seconds**, driven by `requestAnimationFrame` | **No.** We need game time, not wall-clock time |
| `social/simulator.ts` | A simulated **social-media feed** (posts, likes, follows, messages; 280-character posts) | **No.** Not a social simulation in our sense |
| `systems/registry.ts` | Metadata about built-in event types and state paths | No |
| `systems/poison-survival.ts` | A system hard-coded for **one specific card** (a survival story) | No. It shows that hosted Yumina adds card-specific code to the engine, which ordinary creators cannot do |
| `runtime/run-turn.ts`, `runtime/start-session.ts` | A full narration turn outside the server: prompt build, model call through an injected function, reply parsing, effects | **Yes, for a standalone build**: Apache-licensed narration pipeline |
| `memory/` | Session memory, story summaries, compaction | **Yes, standalone**: long-campaign narration memory |
| `game/` (ai-function, world-turn, quiet-turn, recap) | Game-SDK side of turns, named AI functions | Standalone or self-hosted narration |
| `world/schema.ts`, `validation/world-validator.ts` | The card format (Zod schema) and its validator | **Yes**: our build tool validates exported cards against it |
| `bundles/`, `ui-package/`, `ui-doc/`, `graph/` | Packs (shareable mechanic and app bundles), the no-code UI document system, the card graph | Packs are a possible distribution route for framework modules later; not needed now |
| `room/` | Multi-AI workers, live scenes, run scopes | Reference for AI orchestration only |
| `__tests__/` (91 files) | Engine tests | Shows the engine is well tested; nothing to reuse directly |

**Verdict:** Yumina's engine is a *narrative-card* engine. Its built-in game systems (combat, spatial, timer, social) are small or specialized. We reuse its **card format, validator, narration pipeline and memory**, and we build the **simulation** ourselves. That matches what the director asked: don't recreate what Yumina does well (narration, AI orchestration, persistence plumbing, distribution); do build what it doesn't have.

## 3. Card interface sandbox (S, R)

**How card code runs** (S, `app/src/lib/tsx/`, `shared/src/card-code/compile.ts`, `server/src/index.ts`):

- Card files (`.tsx/.ts/.jsx/.js`) are transformed with Sucrase and concatenated into one function body. Each file becomes a module wrapper (`var __mod_x = (function(){ … return __exports; })()`). The result runs through `new Function()`.
- **Only relative imports are resolved** (`./lib/x`). The import parser's pattern requires a leading dot; `import x from "pixi.js"` is not resolved. There is no npm and no module loader.
- The code runs inside an iframe with `sandbox="allow-scripts allow-forms"` and an opaque origin.
- The sandbox's **Content-Security-Policy** (source, `server/src/index.ts`):
  - `default-src https: 'unsafe-inline' 'unsafe-eval'` → scripts may load from any HTTPS address, and `eval`/`new Function` are allowed
  - `connect-src 'none'` → **no fetch, XHR or WebSocket**
  - `worker-src blob:` → Web Workers built from Blobs are allowed
  - `img-src`, `media-src`: https, data, blob
  - `frame-src`: only `*.pages.dev`, `*.vercel.app`, `*.netlify.app`, `*.github.io`
- The compiler comment states plainly that it does **not** sandbox anything itself; the iframe and the CSP are the boundary, and "the server endpoints remain the sole authority for anything that matters."
- Built-in helpers in the card scope: React, `useYumina`, Lucide icons, `loadThree()` (Three.js with loaders and controls, downloaded once and shared), `loadWorld()` (a ready-made walkable 3D world kit), chat components, lore components, a rigged-character component and a multiplayer party component.

**Runtime test (R, 2026-12-15)** — details in [`rendering-and-libraries.md`](rendering-and-libraries.md):
Yumina's own compiler bundled a card that imports pre-built ROT.js, XState, Yuka, simplex-noise and PixiJS as local files. The bundle ran in headless Chromium inside an iframe with Yumina's sandbox attribute and CSP. All libraries worked; PixiJS drew 2,000 animated sprites with WebGL; `fetch` was blocked; a Blob worker ran; `localStorage` was blocked.

## 4. State, persistence and saves (S)

| Finding | Evidence |
|---|---|
| Session state is one JSON record per session; writes go through `PATCH /api/sessions/:id/state` with a row lock, merged per variable (`mergeGameStatePatch`) | S `server/src/routes/sessions.ts` |
| **Every `/api/*` request body is capped at 5 MiB**, except saving the world definition itself (10 MiB) | S `server/src/middleware/request-body-limit.ts`, `shared/src/constants/limits.ts` |
| `patchVariables` sends only the variables given, so the state can be split across several variables | S `app/src/features/chat/world-renderer.tsx` |
| `setVariable` from card code: for the session owner, the save request carries **all** variables (`gameState`), coalesced | S `app/src/stores/chat.ts` |
| Each AI reply (each swipe) stores the state **before** it ran (`generationState`) and a `stateSnapshot`; regenerate and swipe restore the pre-reply state and re-run | S `routes/messages.ts`, test `messages-state-isolation.test.ts` |
| Revert and branch restore the message's `stateSnapshot` | D, S (type comment in `engine/src/types/index.ts`) |
| `persist: "player"` values live in a separate per-player, per-card row, shared across all playthroughs; **if their JSON exceeds 64,000 characters the save silently stores nothing** | S `server/src/lib/player-state.ts` |
| A world definition (card, including code) is capped at 10 MiB per save. This is the editor's save of the card, not a game-state save; game-state saves fall under the 5 MiB cap. Exact scope table: `07-production/session-1/group-a-review.md`, Part 3 | S |
| Prompt rendering replaces any single string over 20,000 characters and any variable over 50,000 characters | S (reported by Game Foundry's audit of an earlier commit; not re-checked here) |

**Consequences for us:**

1. Keep the run's mechanical state in ordinary session variables marked `aiAccess: "none"`, split by domain so a typical action patches a few small variables.
2. Total state target: **≤ 1 MB** as an initial engineering target (not a design limit; revised from TE-02). Hard ceiling: 5 MiB per save request. Use `patchVariables`, never `setVariable`, for large state. The meaning of the life simulator's 13.9 MB figure is analysed in `save-state-architecture.md`.
3. Because each reply stores a full state snapshot, narrated turns multiply storage. Narration should be *occasional*, not one per mechanical action.
4. **`persist: "player"` is unsafe for the exchange ledger** (the director's concern was right): it survives reverts while the benefit does not, it is shared across all runs, and above 64,000 characters it is dropped silently. The ledger belongs in run state, so a revert restores both sides together.

## 5. Act → Resolve → Commit → Narrate on Yumina (S)

The server's regenerate model restores the state stored *before* the reply. Therefore:

- If the card **commits** the outcome (`patchVariables`, awaited) **before** sending the narration request, the narration message's pre-reply state already contains the outcome. Regenerating rewrites only the prose. The reward is not duplicated and the consequence is not erased.
- If the narration fails, the committed outcome stands; the card shows a plain-text fallback (the life simulator already does this).
- Mechanical variables marked `aiAccess: "read"` or `"none"` cannot be changed by the narrator's bracket directives (D, S `aiAccess` handling in the engine).
- This needs one hosted confirmation (experiment TE-03).

## 6. AI functions and permissions (D, S)

- `api.callAi(name, input)` calls an AI declared on the card; its answer fields are typed and clamped (numbers within min/max, choices within options); returns `null` until the player agrees to spend. (D; worker schema S in `engine/src/world/schema.ts`)
- `ai.complete` is a raw model call; strict JSON-schema output only on some providers. Player limit: 100 side calls a minute, 10 streaming at once. (D)
- Every AI call is paid by the player on hosted Yumina. (D)
- Our rule: AI results are *proposals*; the core validates them against the current legal state before committing anything.

## 7. UI-to-engine communication (S, D)

The card talks to the host through an origin-checked `postMessage` bridge (`app/src/features/sandbox/bridge-parent.ts`). The card cannot reach the network. Everything — saving, AI, assets, audio — goes through `useYumina()`. Assets are loaded through `api.fetchAsset()` or https URLs (images, audio and scripts may load from https; data requests may not).

## 8. Multiplayer rules files (D, S)

A server-judged, sandboxed rules file exists (pure functions, seeded `rng`, 250 ms per call, state under 1 MB, file under 256 KB), and a realtime rules file (64 KB state, 60 ms per step). Both serve **multiplayer rooms of 2–12 seats**. This is the only place Yumina runs card logic on the server. It is not a route for single-player authority, but its design — pure functions, seeded randomness, validation of every move — is the same design we recommend for our core.

## 9. Bundles, extensions and validation (S)

- Packs (`bundles/`) let creators share a system across cards. A possible later distribution channel for framework modules as Yumina packs.
- `validation/world-validator.ts` plus the Zod schema validate cards. Our build tool should run them on every export (the Game Foundry already does this).
- Security: card code is fully untrusted from Yumina's side. From *our* side, nothing in the card is secret: players can read card code and, with Lore Shift, edit allowed values. Mechanical integrity is about consistency, not anti-cheat. That is acceptable for a single-player game.

## 10. Tests (S)

The engine has 91 test files; the server has tests on routes including state isolation across regenerate and swipe. Yumina's own tests confirm the regenerate behavior in section 5.

## 11. Open-source edition vs. hosted yumina.io

| Aspect | Open source (this repo) | Hosted yumina.io |
|---|---|---|
| Code | Everything above | Probably the same codebase plus hosted-only services; the repository includes an `edition/` folder in app and server |
| AI cost | Server owner's API keys | Player pays in Yumina credits |
| Card-specific engine code | You can change anything | Only Yumina staff (for example `poison-survival`) |
| Version | 0.0.89.0 at audit time | Unknown; may be newer |
| Publishing, review, earnings, discovery | Not applicable | Yes |
| Voice and some media | Partly "not yet" for self-hosting (games SDK table) | Yes |

Everything in this audit is S or R **against the repository**. Nothing is H yet. Experiments TE-01 to TE-03 close the most important gaps on hosted Yumina.
