---
id: GOV-REFS
title: Reference register — external and personal repositories
status: proposal
version: 0.1
date: 2026-12-15
---

# Reference register

How we may use each repository the director listed. This is **not** an audit: most entries have not been opened yet. Each is investigated when the system it informs is designed ("progressive research").

## Columns

- **Inspected:** `yes` = opened in this project; `index` = only its README/index read; `no` = not yet opened.
- **Licence:** `(K)` = the upstream project's licence as generally known, **not yet verified** in the director's fork; `?` = unknown. Verify before any use beyond reading.
- **Use class:**
  - **DEP** — candidate code dependency (permissive licence, compatible with a proprietary product)
  - **TOOL** — development or asset-production tool, not shipped in the game
  - **REF-CODE** — read the code for techniques; do not copy (copyleft or unknown licence)
  - **REF-DESIGN** — gameplay/design reference only
  - **PRIOR** — the director's own earlier work
- **Session:** when it becomes relevant.

Copyleft rule: code or data under GPL, AGPL or CC BY-SA is read for ideas only. Copying it (including item or creature data) would bring its obligations into our proprietary product. Franchise content (characters, settings, named systems) is never used, whatever the licence.

## Personal projects

| Repository | Inspected | Licence | Use | What it offers | Session |
|---|---|---|---|---|---|
| yumina-life-simulator | yes | none (director's own) | PRIOR | Engine pipeline, receipts, tiered simulation, economy, migrations, test harness | Architecture, P0 |
| Yumina-Game-Foundry | yes | none (director's own) | PRIOR, TOOL | Card build and validation, runtime profile, PixelLab pipeline | P0 tooling |
| UGDL | yes | none (director's own) | PRIOR (REF-DESIGN) | Mechanics research records, engine capability registry | Any system session |
| UWE-universal-world-engine | yes | none | — | Empty; provisional home of the framework (not yet authorized) | — |
| STGAAB-Visual-RPG | index | none; contains franchise content | PRIOR (REF-CODE/DESIGN) | A 67-file, 1.4 MB visual living-world RPG card (direct movement, fog, crowds, combat, economy, law, guilds) and a 36-phase roadmap; "Engine = authority, renderer = presentation, AI = optional" | Core loop, combat, rendering |
| tasuketsu | index | none; references contain third-party IP | PRIOR (REF-CODE/DESIGN) | 12 complete Yumina world exports with module maps (spell engine, cartography, inventory, battle, living world) | Magic, progression, UI, simulation |
| evolution_world | no | ? | PRIOR (REF-DESIGN) | Ecosystems, anatomy, mutations, creature intelligence, populations | Ecology, life and death |
| classroom-of-the-elite | no | ? (franchise) | PRIOR (REF-DESIGN) | Probably social and institutional systems | Social, institutions |
| Yumina-Image-references | no | ? | REF-DESIGN | Visual reference library (per Foundry docs) | Art direction |

## RPG engines and systemic games

| Repository | Inspected | Licence | Use | What it offers | Session |
|---|---|---|---|---|---|
| Cataclysm-DDA | no | CC BY-SA 3.0 (K) | REF-CODE, REF-DESIGN | Materials, body parts and injuries, crafting graph, item properties, fields (fire, smoke, gas), temperature | **Simulation grammar, physics, items, crafting, biology** |
| DCSS (Dungeon Crawl Stone Soup) | no | GPL-2.0+ (K) | REF-CODE, REF-DESIGN | Skill training by use, god conducts (relevant to exchanges), spell schools, balance discipline | Progression, magic, exchange |
| BrogueCE | no | AGPL-3.0 (K) | REF-CODE, REF-DESIGN | Gas/liquid/fire dungeon features, item identification, clarity of tactics | Grammar, discovery, combat |
| KeeperRL | no | GPL-2.0 (code) (K); art separate | REF-CODE, REF-DESIGN | Colony/organization management with adventurer mode; z-level-free 2D world | Institutions, simulation |
| RPG-JS | no | MIT (K) | REF-CODE, possibly DEP | TypeScript RPG framework (maps, events, multiplayer) | Architecture, space |
| RPGAtlas | no | ? | REF-DESIGN | To determine | Later |
| shattered-pixel-dungeon | no | GPL-3.0 (K) | REF-CODE, REF-DESIGN | Compact mobile roguelike UI and balance | Mobile UI, combat |
| flare-engine / flare-game | no | GPL-3.0 engine; CC BY-SA 3.0 art (K) | REF-CODE, REF-DESIGN | Isometric action-RPG engine, data-driven content | Rendering (isometric), items |
| The-mana-World-client-data | no | GPL / CC BY-SA mix (K) | REF-DESIGN | MMO content organization | Content pipeline |
| Barony | no | ? (verify) | REF-DESIGN | First-person roguelike, co-op | Low priority |
| dungeon-crawler-now, kabam-game | no | ? | REF-DESIGN | To determine | Later |

## Geography and procedural generation

| Repository | Inspected | Licence | Use | What it offers | Session |
|---|---|---|---|---|---|
| Fantasy-Map-Generator | no | MIT (K) | REF-CODE, possibly TOOL | Heightmap, climate, rivers, biomes, states, cultures, routes | **Geography (Session 3+)**, world authoring tool |
| mapgen4 | no | Apache-2.0 (K) | REF-CODE, possibly DEP | Fast polygon-map generation with rivers and elevation | Geography |
| FastNoiseLite | no | MIT (K) | DEP candidate | Noise functions (TypeScript port exists) | Terrain, climate |
| noisejs | no | ISC/public domain (K) | DEP candidate | Simple noise | Terrain |
| Procedural-Cities, MapGenerator | no | ? | REF-CODE | Settlement and map layout | Settlements |
| THREE.Terrain | no | MIT (K) | REF-CODE | 3D terrain generation | Only if 3D |
| tiled | no | GPL-2.0 editor; map format open (K) | TOOL | Map editor; its TMX/JSON format can be read by our tools | Map authoring |
| rot.js | yes (TE-00) | BSD-3-Clause (verified from npm package) | DEP candidate | FOV, pathfinding, map generation, scheduler | Space, exploration |

## Rendering and asset production

| Repository | Inspected | Licence | Use | Notes |
|---|---|---|---|---|
| pixijs | yes (TE-00) | MIT (verified from npm) | DEP candidate | Leading 2D candidate; not final |
| tilemap (@pixi/tilemap) | no | MIT (K) | DEP candidate | Fast tile layers for PixiJS |
| pixi-viewport | no | MIT (K) | DEP candidate | Pan/zoom camera for maps |
| three.js | built into Yumina | MIT (verified from npm) | DEP via `loadThree()` | For 2.5D/HD-2D/isometric 3D options |
| three-mesh-bvh | no | MIT (K) | DEP candidate | Fast raycasting in 3D |
| recast-navigation-js | no | MIT (K) | DEP candidate | Navigation meshes, only if 3D |
| makehuman | no | AGPL-3.0 code; output assets CC0 (K) | TOOL | Character model generation; outputs may be usable, verify |
| glTF-Blender-IO | no | Apache-2.0 (K) | TOOL | Blender glTF export |
| glTF-Sample-Assets | no | per-asset licences | TOOL (testing) | Test models only |
| glTF-Transform-iphone-version | no | MIT upstream (K) | TOOL | Model optimization for phones |
| meshoptimizer | no | MIT (K) | TOOL / DEP | Mesh compression |
| Tone.js | no | MIT (K) | DEP candidate | Procedural audio and music |

## NPC behavior and state

| Repository | Inspected | Licence | Use | Notes |
|---|---|---|---|---|
| yuka | yes (TE-00) | MIT (verified from npm) | DEP candidate | Steering, goal-driven agents; likely more than we need |
| mistreevous | no | MIT (K) | DEP candidate | Behavior trees defined as data |
| xstate | yes (TE-00) | MIT (verified from npm) | DEP candidate | Interface flows; not for core rules |
| LoreReactor | no | ? | REF-DESIGN | To determine |

## Development and testing

| Repository | Inspected | Licence | Use | Notes |
|---|---|---|---|---|
| vitest | no | MIT (K) | TOOL | Test runner for the framework |
| fast-check | no | MIT (K) | TOOL | Property-based tests (determinism, invariants) |
| superpowers, serena, graphify, context7, Codex-Environment-Skills, agent-skill repositories | no | mostly MIT (K) / ? | TOOL | Development assistance; not part of the game |

## Updating this register

When a repository is opened for a session, update **Inspected**, verify the **Licence** from its LICENSE file, and add what was learned to the relevant design document with a link back here.
