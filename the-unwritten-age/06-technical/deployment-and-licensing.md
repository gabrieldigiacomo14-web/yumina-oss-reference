---
id: TEC-DEPLOY
title: Deployment options and licensing
status: proposal
version: 0.1
depends_on: [TEC-AUDIT]
affects: [TEC-PORT, GOV-ORIGINALITY]
---

# Deployment options and licensing

**Not legal advice.** Items marked **L-xx** need a lawyer before any commercial step.

A distinction kept throughout: **commercial use** (selling or earning from something) is allowed by AGPL and GPL; **proprietary compatibility** (keeping our own code closed) is what their obligations can conflict with. Our boundary is conservative: no copyleft code inside the framework or the game.

## 1. Four ways to ship

| | A. Hosted Yumina card | B. Self-hosted Yumina | C. Standalone app with Yumina's engine | D. Portable framework, several adapters |
|---|---|---|---|---|
| What it is | Our game as a card on yumina.io | Our own copy of Yumina's server and app running the card | Our own app; Yumina's Apache engine bundled for narration; our framework runs the game | One core and game layer; adapters for A and C (and others) |
| Who pays for AI | The player, in Yumina credits | The server owner | Us, or the player brings a key, or a subscription | Per adapter |
| Players reach it through | Yumina's discovery and links | Our own site | App stores, Steam, web | All of the above |
| Accounts, saves, payments | Yumina | We run them | We build them | Per adapter |
| How we earn | Tips (80% to creator), club subscriptions | Whatever we build | Price, expansions, subscriptions | Per adapter |
| Rendering | PixiJS bundled; Three.js built in | Same | Any (PixiJS, or later a native engine) | Shared presentation code where possible |
| Simulation limits | Device CPU, 5 MiB per save request, no logic while closed | We can change limits and add server logic | Our choice | The strictest adapter limits the shared design, unless features are adapter-specific |
| Licence obligations | Yumina's terms of service (L-01) | **AGPL-3.0**: if we modify the server/app and let people use it over a network, we must publish our modified source (L-02) | Apache-2.0 for the engine: keep LICENSE and NOTICE; no AGPL code inside (L-03) | Same as each adapter |
| Effort | Lowest | High (operations, security, costs) | Highest | Moderate extra over A, pays off at C |
| Fit for this project | **First release** | Only for private testing or a special deployment | **Commercial future** | **Recommended overall** |

**Recommendation:** D, starting with adapter A. Build the core so that adapter C is possible, but don't build C until the game has proven itself on A. Use B only for private development (running Yumina locally to test the card with our own API key).

## 2. Licences verified

| Item | Licence | Evidence | Meaning for us |
|---|---|---|---|
| `packages/engine` | Apache-2.0 + NOTICE | Source (`package.json`, LICENSE, NOTICE) | Usable in a proprietary product with attribution |
| `packages/games` | Apache-2.0 | Source | Same |
| `packages/shared` (contains the card compiler) | AGPL-3.0-only | Source | Commercial use is allowed under AGPL, but its source-sharing obligations conflict with a **proprietary** architecture; keep it out of anything we ship (L-03) |
| `packages/app`, `packages/server` | AGPL-3.0-only | Source | Same distinction; offering a modified version over a network triggers source sharing (L-02) |
| `docs/` | CC BY 4.0 | `LICENSE-DOCS.md` | Quoting Yumina docs needs attribution |
| "Yumina" name and logo | Trademark | `TRADEMARK.md` | We may say "built on Yumina"; we may not name our product or framework after it |
| Engine dependencies | `zod` (MIT), `js-tiktoken` (MIT) | Package metadata | Fine |
| PixiJS 8 | MIT | Package metadata | Fine; keep the notice |
| ROT.js | BSD-3-Clause | Package metadata | Fine; keep the notice |
| XState, Yuka, simplex-noise, Three.js | MIT | Package metadata | Fine |
| Sucrase (Yumina's compiler uses it) | MIT | Package metadata | — |

## 3. Items needing legal review

| ID | Question |
|---|---|
| L-01 | Yumina's terms of service: who owns a published card's content, code and assets; what licence Yumina receives; whether the same game may later be sold elsewhere (Q-0014) |
| L-02 | AGPL scope if we ever run a modified Yumina server publicly |
| L-03 | Whether using Yumina's AGPL card compiler as a private build tool creates any obligation for our framework or game code. Current view: our code is not derived from it and the tool is not distributed, so no; confirm |
| L-04 | Commercial rights to images, audio and voices made with Yumina's paid generation tools |
| L-05 | Commercial rights to assets generated with PixelLab or other AI tools; disclosure rules on Steam and app stores for AI-generated content |
| L-06 | Trademark search for "The Unwritten Age" and the framework's eventual name |
| L-07 | Licence for the framework itself if it is ever shared (proprietary, source-available, or open) |
| L-08 | The life simulator vendors Yumina's AGPL compiler in its tools; fine for private use, but it should not be copied into a product |

## 4. Keeping the proprietary option open

1. The framework and game never import from Yumina's AGPL packages.
2. The only Yumina code that may ever ship inside our product is the Apache engine and games SDK, with their notices.
3. Every third-party library and asset is logged in the originality register with its licence.
4. Content we write stays ours; confirm Yumina's terms (L-01) before publishing anything substantial.
