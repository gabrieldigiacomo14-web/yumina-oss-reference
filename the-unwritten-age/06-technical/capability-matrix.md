---
id: TEC-CAPS
title: Yumina capability and limitation matrix
status: proposal
version: 0.2
depends_on: [TEC-AUDIT, TEC-RENDER]
supersedes: section 7.1 of VIS-ASSESS
date: 2026-12-15
---

# Yumina capability and limitation matrix

Evidence codes: **D** documented · **S** source-verified · **R** run by us outside hosted Yumina · **H** observed on hosted yumina.io · **—** not found. A capability counts as practically verified only at **H**. Today nothing is H.

"Experiment" names the test that would raise the evidence level (see [`experiments.md`](experiments.md)).

## A. State and persistence

| Capability | Finding | Evidence | Experiment |
|---|---|---|---|
| Typed variables (number, string, boolean, JSON) | Yes; JSON supports nested updates | D S | — |
| Hide state from the AI / stop AI writes | `aiAccess: "none"` / `"read"` | D S | TE-03 |
| Partial state saves | `patchVariables` sends only the variables given; **`setVariable` sends the whole variable set each time** (owner); the server merges per variable under a row lock | D S | TE-02 |
| Size of one save request | **5 MiB** hard cap on the body of every `/api` request except world create/save, including game-state saves (`PATCH /api/sessions/:id/state`) | S | TE-02 |
| Total session state size | No explicit cap found beyond the request cap | S (absence) | TE-02 |
| Per-variable size | No cap; prompt rendering truncates large AI-visible values | S | — |
| Atomic multi-variable save | One `patchVariables` call is one request under one row lock | S | TE-02 |
| Regenerate/swipe restore pre-reply state | Yes (`generationState`) | S, Yumina's own tests | TE-03 |
| Revert and branch restore message snapshot | Yes | D S | TE-03 |
| Named checkpoints | Yes | D | TE-03 |
| Values that survive revert (`persist: "player"`) | Yes, but per player and card (all runs share it), **silently not saved above 64,000 characters** | D S | Only if needed |
| Block undo/revert from card code | **No mechanism found** | — | — |
| World (card) size | 10 MiB request body for creating or saving the card in the editor (`POST /api/worlds`, `PATCH /api/worlds/:id`); includes interface code and bundled libraries, not uploaded assets | S | TE-01 |
| Card key-value storage | `api.storage` strings, world-scoped | D | — |
| `localStorage` in sandbox | Blocked | R | — |

## B. Logic and execution

| Capability | Finding | Evidence | Experiment |
|---|---|---|---|
| Custom TypeScript/JavaScript in the card | Yes; multiple files; relative imports only | D S R | TE-01 |
| npm packages | Not importable directly | S | — |
| Pre-built third-party libraries as local files | Yes (ROT.js, XState, Yuka, simplex-noise, PixiJS) | S R | TE-01 |
| Load scripts from https at play time | Allowed by policy; not recommended | S | — |
| `eval` / `new Function` | Allowed | S R | — |
| Web Workers (Blob) | Allowed | S R | TE-07 |
| Network requests from the card | **Blocked** (`connect-src 'none'`) | S R | — |
| Deterministic rules engine provided by Yumina for single player | Behaviors and formulas only; no general simulation engine | D S | — |
| Server-side authoritative logic | Only multiplayer rules files (2–12 seats) | D S | — |
| Logic running while the game is closed | **No** for single player | D S (absence) | — |
| Seeded randomness | Not provided for single-player card code; we supply our own | S | TE-04 |

## C. AI

| Capability | Finding | Evidence | Experiment |
|---|---|---|---|
| Narrator turn | Yes; player pays per call on hosted | D S | TE-03 |
| Named card AIs with typed, clamped answers (`callAi`) | Yes; asks player consent before spending | D S | TE-06 |
| Raw completions with JSON-schema output | Yes; strict schemas only through some providers | D | TE-06 |
| AI rate limits | 100 side calls a minute, 10 streams at once per player | D | — |
| Narration memory over long campaigns | Session memory, summaries, compaction | D S | — |

## D. Presentation

| Capability | Finding | Evidence | Experiment |
|---|---|---|---|
| React interface, full-screen custom app | Yes | D S | TE-01 |
| 2D WebGL rendering (PixiJS) | Works under sandbox policy | R | TE-01, TE-07 |
| 3D (Three.js) | Built in via `loadThree()` / `loadWorld()` | D S | — |
| Images / audio assets | 10 MB images, 25 MB audio per asset | S | TE-01 |
| Phone layouts | Yumina supports phones | D | TE-07 |
| iPhone performance of our game | Unknown | — | TE-07 |

## E. Distribution and business

| Capability | Finding | Evidence | Experiment |
|---|---|---|---|
| Publishing with review | Yes | D | — |
| Earnings | Tips (creator keeps 80%), club subscriptions | D | — |
| Fixed-price sale of a card | Not found | D (absence) | Ask Yumina |
| Protect card content from copying | "Derivative works" setting; card code is readable by players regardless | D | — |
| Ownership of content and assets under Yumina's terms | Not reviewed | — | Legal (Q-0014) |

## F. Biggest limits, in order of design impact

1. **No logic runs while the game is closed** → the world advances in game time with catch-up (already the plan).
2. **One save request ≤ 5 MiB; target state ≤ 1 MB** → the world must be stored as seed plus changes, with aggregates for distant places.
3. **Player pays for each AI call** → narration is occasional and optional; no mechanic depends on it.
4. **Undo/revert cannot be blocked** → save policy must be designed around it; the exchange ledger lives in run state.
5. **No network from the card** → no telemetry, no external services; playtest data must be exported by the player or collected another way.
6. **Card code is readable** → no secrets in the client; fine for single player.
