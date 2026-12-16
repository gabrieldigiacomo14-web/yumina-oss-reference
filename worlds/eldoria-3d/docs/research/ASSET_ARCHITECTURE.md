# Asset architecture (milestones A1 and A2, December 2026)

How Eldoria 3D keeps its graphical content outside the world JSON, and what Yumina 0.0.89 provides and limits.

Sources:
- Yumina's own code, from the fork's main branch at `a302f566` (v0.0.89).
- Eldoria's code in this folder.

Each fact below gives its file. "Verified" means it was read in source or measured in a test. "Inferred" means it was reasoned from source but not run.

## 1. What Yumina provides (A1 research)

### 1.1 `api.fetchAsset(ref)`

Source: `packages/app/src/lib/fetch-asset-bytes.ts` and the sandbox bridge.

- **Input:**
  - Takes `"@asset:<uuid>"`, `"@rig:<id>"` or a bare id.
  - The parent window fetches the bytes with `credentials: "omit"` and posts them into the sandbox.
- **Output:**
  - Success: `{ ok: true, bytes: ArrayBuffer, contentType }`.
  - Failure: `{ ok: false, error }`.
  - Errors seen in source: `bad-ref`, `http-<status>`, `too-large`. A sandbox-side 30 s timeout rejects instead.
- **Size limit:**
  - `MAX_FETCH_ASSET_BYTES` is **32 MiB per call** (verified). There is no cumulative cap in the code.
  - The bytes exist twice while in flight: the parent's buffer plus the structured clone. Keep single files well under the limit on phones.
- **No caching, deduplication or concurrency limit** of its own (verified).
  - The browser's HTTP cache does apply: the CDN serves `public, max-age=300, stale-while-revalidate=86400`, with a 5 min edge cache.
  - So a re-fetch within a session is usually a cache hit. Eldoria's store still deduplicates, because a hit still costs a structured clone and a decode.
- **Not AI-visible and costs no tokens.** It is a binary transfer between the parent page and the iframe. Nothing reaches the completion request unless the card writes it into a variable or an entry.
- **Uploads:**
  - The Yumina connector's `upload_media` takes pictures, video, audio and GLB. It returns a signed PUT URL, and `confirm_upload` then gives the `@asset` ref.
  - Rate limits: 5000 files an hour, and max(128 MB, 2 × storage limit) bytes an hour.
  - The library has a per-account storage quota.
  - Uploaded files are publicly readable at `https://yumina.io/cdn/<id>`. Hashes were verified this way for both character GLBs.

### 1.2 `rootComponent.assetLoading`

Sources: `packages/server/src/lib/asset-scanner.ts`, `packages/engine/src/types/index.ts`, and the editor store.

- **`"automatic"`** (the default when the field is absent):
  - The server's `scanAssets` looks for `@asset:` references in these places:
    - the entry file (priority, at most 30);
    - the other interface files;
    - entries;
    - audio tracks;
    - scene images;
    - the first messages (deferred, at most 200 in all).
  - The client then emits `<link rel=preload/prefetch>` for them at session start.
  - For Eldoria that would preload every model and texture named anywhere in the interface code, which is exactly what must not happen.
- **`"on-demand"`:**
  - The scanner returns nothing, so the client emits no hints. That also means no greeting-image or audio prefetch.
  - `fetchAsset` still works.
  - The card owns readiness, errors, retry and disposal.
- **Decision: Eldoria sets `"on-demand"`** (`tools/build.mjs`).
  - Eldoria has no greeting images or audio tracks that depend on prefetch.
  - Every asset it reads goes through `src/assets.tsx`, which does its own readiness, retry and disposal.
  - The editor keeps the field across interface rebuilds: `editor.ts` copies `previous?.assetLoading` at every rebuild site, and the save-baseline tests cover it.

### 1.3 Limits that shape the design

| Limit | Value | Source | Consequence |
|---|---|---|---|
| World save | 10 MiB including `rootComponent.compiled` | `packages/shared/src/constants/limits.ts` | Only the manifest travels in the JSON. `tools/build.mjs` fails over 10 MiB. |
| `fetchAsset` | 32 MiB per call, 30 s | `fetch-asset-bytes.ts` | Split content into files of a few MB. One GLB per character or creature family; texture sets per realm. |
| Sandbox CSP | `connect-src 'none'`, `img-src https: data: blob:`, `worker-src blob:`, `'unsafe-eval'` | `packages/app/sandbox` | Pictures decode through `<img>` from a `blob:` URL. `fetch(blob:)` is refused, and so is any loader that uses `fetch`. |
| Asset library | per-account quota | server upload routes | The manifest records bytes per entry, so the total stored is known. |

### 1.4 Libraries re-evaluated under three r180

Eldoria now runs Yumina's built-in three r180 (milestone Y1). Libraries that were rejected only because of r149 were re-checked against r180 and against the sandbox.

| Library | r149 verdict | r180 verdict | Notes |
|---|---|---|---|
| three-mesh-bvh | 0.5.24 pinned | **0.9.15, adopted in Y1** | Tree-shaken to `MeshBVH` (56 KB, `tools/gen_bvh.mjs`). 0.5.24 used `Triangle.getUV`, which r180 removed. |
| GLTFLoader / meshopt | vendored | **Yumina's own** (`loadThree().parseGLB`) | Reads only `EXT_meshopt_compression`, so keep `gltfpack -ce ext`. |
| recast-navigation-js | rejected (WASM, r149 helpers) | **feasible, needs a prototype** | WASM runs in the sandbox: Yumina's own meshopt decoder is WASM. The risk is its 64 MB memory reservation on iPhone. |
| KTX2 / Basis | rejected | **feasible with work** | Blob workers are allowed now (`worker-src blob:`). But `KTX2Loader` fetches its transcoder with `fetch`, so the transcoder must arrive via `fetchAsset` and be handed over as bytes. That would cut GPU memory 4–6× for large texture sets. Not adopted yet. |
| `BatchedMesh` | absent in r149 | **available** | A candidate for settlement props with many different meshes. Not adopted yet. |
| THREE.Terrain | ideas only | **still ideas only** | Global side effects and Z-up. Nothing new in r180 changes that. |

## 2. Eldoria's asset system (A2)

### 2.1 Files

| File | Role |
|---|---|
| `assets/manifest.json` | The **source of truth**. Each entry records: kind, group, version `v`, file under `assets/`, uploaded asset id, bytes, sha256, upload date, detail variants, fallback and licence. It also describes the groups. |
| `tools/gen_asset_manifest.mjs` | Writes `src/asset-manifest.tsx` from it. An entry whose file still matches its sha256 becomes an `@asset:` reference. A changed or never-uploaded file is embedded as base64 with a warning. `--embed` embeds everything, for another Yumina instance. |
| `src/asset-manifest.tsx` | **Generated.** The only asset data in the world JSON: about 1 KB for the two characters. |
| `src/assets.tsx` | The store: loading, queueing, integrity checks, decoders, reference counts, budget and eviction, progress events. |
| `src/rig.tsx` | Registers the `character` and `creature` decoders: GLB → template, with GPU size and dispose. It also tracks every character built from a template. |
| `src/game.tsx` | Streams groups by location (`streamAssets`, `wantedGroups`) and swaps crowd detail by distance (`npcDetail`). |
| `src/hud.tsx` | Sets the per-tier concurrency and budget, and shows the non-blocking "Loading N 3D assets" note. |

Kinds: `character`, `creature`, `equipment`, `animations`, `environment`, `texture`, `data`.
- `texture` and `data` decoders are built in. `character` and `creature` come from rig.tsx.
- `equipment`, `animations` and `environment` are reserved names. Their decoders arrive with the content that needs them.

### 2.2 Behaviour (each line is checked by the `assets` browser scenario)

- **Start:**
  - Only the `core` group loads before play: the full humanoid today.
  - The crowd model (`crowd`) is requested once a settlement is loaded.
  - A realm's collection (`realm:<Realm>`) is requested while the player is in that realm or within about a mile of it. This is sampled at the player and one mile in each direction.
- **Deduplication:** one request per asset however many callers ask, and one decoded value shared by all.
- **Bounded concurrency:** at most 2 / 3 / 4 `fetchAsset` calls at once (Low / Medium / High). The lowest priority number goes first: core 0, crowd 20, realm 40.
- **Failures:**
  - **Transient** (timeout, 5xx, "unavailable"): retried twice, after 1.5 s and then 5 s.
  - **Permanent** (`bad-ref`, 4xx, `too-large`, integrity, decode errors): fail at once.
  - A failed asset is not asked for again for a minute.
  - A failed **core** model is asked for again every 2 minutes. Until then, characters use the procedural bodies.
- **Integrity:** byte length, then SHA-256 (WebCrypto, when available), are checked against the manifest before decoding.
- **Memory:**
  - Every decoded asset reports the GPU bytes it can occupy: geometry plus each picture once, plus a third for mipmaps.
  - When the total passes the tier's budget (96 / 160 / 256 MB), assets are evicted least recently used first, and their geometries, materials, textures and the dressed materials made from them are disposed. An asset qualifies only if it is:
    - ready;
    - unreferenced;
    - not pinned (core assets are pinned);
    - unused for 15 s.
- **References:**
  - Each character built from a template holds a reference to it.
  - `RIG.sweep()` runs every 0.7 s of play (and from `track()` when the creator's portraits pile up). Once a character has been detached from every scene for 1.5 s, it releases the reference and disposes the character's skeleton texture.
  - three recreates that texture if the character is ever drawn again, and the reference is taken back.
  - Eight removal sites exist in game, combat and creator code; none of them needs a hook.
- **Realm release:** a group no longer wanted for 90 s is released. Its unreferenced assets are evicted.
- **Periodic trim:** the game also trims every 0.7 s, so assets that became idle are evicted even when nothing else loads or releases.
- **Distance detail (characters):**
  - Every townsperson starts in the crowd model. `npcDetail` re-dresses whoever is close, at most one character per frame.
  - **Anonymous townsfolk:** the full model within 8 m, the crowd model beyond 14 m. At most 2 / 4 / 6 wear the full model at once.
  - **Named people and the keepers of doors and stalls:** the full model within 12 m, the crowd model beyond 20 m. The crowd cap does not apply to them, and their name and title sprites move to the new body.
  - The band between each pair of thresholds stops flicker.
  - Dialogue portraits always use the full model.
- **AI separation:**
  - No asset reference or byte is written to a variable, an entry or a first message.
  - `tools/build.mjs` fails the build if a real `@asset:<uuid>`, base64 or a `"b64"` key appears in entries, variables or first messages.
  - The `assets` scenario checks the live variables.

### 2.3 Measured (harness, Low tier)

| | Value |
|---|---|
| Full humanoid template, GPU ceiling | 55.8 MB (27 pictures; 94 texture objects share them) |
| One dressed character, pictures it uses | about 33 MB (13 pictures) |
| Crowd model template, GPU ceiling | 10.2 MB |
| Requests at start in Aurelia City | 2: humanoid, then crowd (each once) |

The first version counted each texture *object* (280 MB for the humanoid). With the Low budget at 96 MB, that made the store evict the crowd model as soon as it arrived and fetch it again, three times in four seconds. Counting pictures by source, and the 15 s idle rule, fixed it. The scenario now asserts one fetch per asset.

#### Frame cost at the Aurelia spawn (Low tier, harness)

Measured after the real-player validation showed a Low-tier frame of 1.05 million triangles.

| | Before | After |
|---|---|---|
| Triangles in a frame | 1,051,000 | 371,000 to 539,000 over 13 frames |
| Draw calls | 348 | at most 273 |
| Looking at open country from outside the walls | 936,000 | 443,000 |

What changed (`src/terrain.tsx`, `src/game.tsx`):

- **Forest batches are culled.** Each instanced batch (trees, rocks, grass, per chunk) computes its bounding sphere and has frustum culling on. They were never culled before.
- **Distant chunks use simplified trees** (`TEMPLATES["<species>:far"]`): the same trees from the same seeds with coarser primitives, 81 triangles a tree on average against 286.
- **Named people use distance detail** (section 2.2). Seven of them wore the 26,000-triangle model at any distance.

The `perf` scenario checks all three and holds a per-tier triangle budget for a frame at the spawn.

### 2.4 Adding content

1. Build the file (GLB through `tools/character` or another pipeline, or a PNG or JPEG texture). Keep it well under 32 MiB.
2. Upload it with the Yumina connector: `upload_media`, PUT the bytes, then `confirm_upload`.
3. Add an entry to `assets/manifest.json` with kind, group, `v`, file, asset id, bytes and sha256. Bump `v` when replacing content.
4. Run `node tools/gen_asset_manifest.mjs`, then build and test.
5. Never put the reference into lore, variables or greetings.

### 2.5 Not done yet

- **No `environment`, `equipment` or `animations` content exists yet.** The kinds, groups and streaming are in place and tested with synthetic entries.
- **Texture detail by distance** exists only through the character model swap: the crowd model has 256 px textures. Separate per-texture detail levels need texture content first (see KTX2 above).
- **Yumina's real player (16 December 2026):** the on-demand mode and the store ran against the real `fetchAsset`: the full humanoid loaded and dressed the player, with no failed asset. The crowd model's streaming was not seen there, because nobody stood near the spawn (fixed since). See [../YUMINA_VALIDATION.md](../YUMINA_VALIDATION.md).
- **Not verified anywhere:** memory and frame rate on an iPhone. Settings → Diagnostics reports both from the device.
