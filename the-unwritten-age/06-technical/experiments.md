---
id: TEC-EXP
title: Minimum technical experiments
status: proposal
version: 0.1
depends_on: [TEC-ARCH, TEC-CAPS]
---

# Minimum technical experiments

The smallest set of tests that would confirm or overturn the architecture. Each is a throwaway test card or script, not game code. They form the first half of **Prototype 0 — Technical Sandbox**. None should start before the director approves the architecture direction.

| ID | Question | How | Pass condition | Blocks | Status |
|---|---|---|---|---|---|
| **TE-00** | Can third-party libraries run in the card sandbox? | Yumina's own bundler + sandbox policy in headless Chromium | Libraries load and run; network blocked | Renderer choice | **Done (R)**: passed outside hosted Yumina |
| **TE-01** | Does hosted Yumina accept and load a card carrying a ~1 MB pre-built library and multi-file framework code? | Import a test card on yumina.io; play on desktop and iPhone | Imports, saves, loads in < 3 s on iPhone; PixiJS renders | Renderer, code size | Needs the director's Yumina account |
| **TE-02** | How do state size and save speed behave? | Save 100 KB, 1 MB and 3 MB of state through `patchVariables`; time it; reload | 1 MB saves in < 1 s on iPhone; reload intact | State budget, world representation | Hosted |
| **TE-03** | Does Act → Resolve → Commit → Narrate survive regenerate, swipe, revert, branch and checkpoint restore? | Commit a reward, then narrate; regenerate 5×; revert and branch | Reward appears once; revert removes reward **and** its cost together | AI authority contract, save policy | Hosted |
| **TE-04** | Is the core deterministic across browsers? | Same seed + command list in Node, Chromium and WebKit; compare state hashes | Identical hashes | Resolution model | Local (Playwright has WebKit) |
| **TE-05** | How fast is catch-up? | Simulate a season of a small region (P1 scale) in a Blob worker, in bounded batches | A season in < 2 s on a mid-range phone, without freezing the screen | Time model, simulation tiers | Local, then iPhone |
| **TE-06** | Do validated AI judges behave? | One `callAi` judge with typed fields; feed it hostile and nonsense inputs; check the fallback | Outputs always within schema; failure leaves a valid fallback; cost per call recorded | Social and persuasion design | Hosted |
| **TE-07** | iPhone performance and memory | PixiJS scene with region-sized map and sprites in the sandbox on a real iPhone | 30+ fps; no reloads from memory pressure | Art direction scope | Needs a physical iPhone |
| **TE-08** | Do save migrations work in the envelope? | Save with schema v1, load with v2 | Migrated without loss | Content growth | Local |
| **TE-10** | Does world reconstruction preserve everything meaningful? | Build a region from catalog + seeds, apply 500 random commands, save, reload, compare against the live state; then change a generator version and reload | Identical meaningful state (ownership, relationships, discoveries, history, unique entities); generator change handled by migration | Save-state architecture | Local |
| **TE-11** | Can live movement run on a fixed-step deterministic clock inside the sandbox? | A minimal grid with one walker and 20 NPCs on a fixed-step tick (integer time), interpolated drawing, speeds 0×/1×/10×/1000×; record input, replay it, compare state hashes; measure save traffic with `patchVariables` at 1, 4 and 10 s | Replays identical; tick cost under 2 ms for the scene; no frame-rate dependence; save traffic acceptable on mobile | Group B (B2, B3); DEC-0002 | Local Chromium first; hosted and iPhone separately (never reported as hosted) |
| **TE-09** | Can a revert-detecting ledger work without breaking consistency? (only if Ironman mode is wanted) | Monotonic commit counter in run state plus a small per-run marker in `persist: "player"`; revert and observe | Revert is *detected*; no benefit/cost split | Optional Ironman | Hosted, later |

| **TE-12** | Does a jump of several game days (a barge crossing) run smoothly on hosted Yumina and an iPhone? | Take passage in the current card and time the crossing | The crossing completes in a few seconds with no freeze, blank screen or warning | Travel, catch-up (TE-05) | Prepared in `07-production/hosted-tests/README.md` Test 5; needs the director |

**TE-11 was run on 2026-12-15 (local only): passed.** Results and limits: `experiments/te-11-live-clock/README.md`. The engine uses an event-scheduled clock instead of the fixed step the row describes (DEC-0005).

**Order:** TE-04 and TE-08 can run now in this container. TE-01, TE-02, TE-03 need the director's hosted Yumina account (or the director playing a test card I prepare). TE-07 needs a physical iPhone.
