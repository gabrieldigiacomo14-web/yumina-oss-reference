// @ts-nocheck
// Eldoria's asset store: graphical content kept outside the world JSON, in the creator's Yumina asset library, and read
// on demand with api.fetchAsset. The world JSON carries only the manifest (src/asset-manifest.tsx, generated from
// assets/manifest.json): ids, sizes, hashes, versions and groups, never the bytes. Nothing here is AI-visible: the manifest
// lives in interface code (rootComponent.assetLoading is "on-demand", so Yumina does not scan it for preload hints) and no
// asset reference or byte is ever written to a variable or a lore entry.
//
//   load(id)          one request per asset however many callers ask (deduplicated), decoded once, cached
//   queue             at most N fetchAsset calls at once (2 / 3 / 4 by quality tier), lowest priority number first
//   integrity         byte length and sha256 from the manifest are checked before decoding
//   failures          transient errors (timeouts, 5xx, "unavailable") retry twice with backoff; permanent ones (bad ref,
//                     404, too large, integrity) fail at once; a failed asset may be asked for again after a minute
//   memory            every decoded asset reports its GPU bytes; unreferenced, unpinned assets are evicted least recently
//                     used first when the total passes the tier's budget, and their GPU resources are disposed
//   groups            "core" loads at start; "crowd", "realm:<name>" and others are requested by the game as the player
//                     moves (game.tsx streamAssets) and released when no longer near
//   decoders          one per kind ("character" is registered by rig.tsx; "texture" and "data" are built in)
import { ASSET_MANIFEST } from "./asset-manifest";
import { T } from "./three";

var api = null, maxActive = 3, budget = 160 * 1048576;
var entries = {};            // id -> manifest entry (built-in, then overrides)
var res = {};                // id -> { id, state: queued|loading|ready|failed, value, gpuBytes, refs, pinned, lastUsed, promise, error, failedAt, tries }
var queue = [], active = 0, decoders = {}, listeners = [], notifyT = 0, totals = { requested: 0, bytesLoaded: 0, failures: 0, evictions: 0, retries: 0 };
var PERMANENT = /^(bad-ref|http-4\d\d|too-large|integrity|no-decoder|no-source|decode)/;

export function configure(opts) {
  opts = opts || {}; if (opts.api) api = opts.api;
  if (opts.maxActive) maxActive = opts.maxActive; if (opts.budgetMB) budget = opts.budgetMB * 1048576;
}
export function addEntries(map) { Object.keys(map || {}).forEach(function (id) { entries[id] = Object.assign({ id: id }, map[id]); }); }
export function entry(id) { return entries[id] || null; }
export function list(filter) { return Object.keys(entries).map(function (k) { return entries[k]; }).filter(filter || function () { return true; }); }
export function decoder(kind, fn) { decoders[kind] = fn; }
export function state(id) { var r = res[id]; return r ? r.state : entries[id] ? "idle" : "unknown"; }
export function error(id) { var r = res[id]; return r && r.state === "failed" ? r.error : null; }
export function get(id) { var r = res[id]; return r && r.state === "ready" ? (r.lastUsed = now(), r.value) : null; }
addEntries(ASSET_MANIFEST.assets);

function now() { return typeof performance !== "undefined" ? performance.now() : Date.now(); }
function notify() { if (notifyT) return; notifyT = setTimeout(function () { notifyT = 0; var s = stats(); listeners.forEach(function (f) { try { f(s); } catch (e) { } }); }, 120); }
export function onChange(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }

// ------------------------------------------------------------------ loading
export function load(id, opts) {
  opts = opts || {}; var e = entries[id]; if (!e) return Promise.reject(new Error("unknown asset " + id));
  var r = res[id];
  if (r && r.state === "ready") { r.lastUsed = now(); return Promise.resolve(r.value); }
  if (r && (r.state === "queued" || r.state === "loading")) { if (opts.priority != null && r.job && opts.priority < r.job.priority) r.job.priority = opts.priority; return r.promise; }
  if (r && r.state === "failed" && now() - r.failedAt < 60000 && !opts.retry) return Promise.reject(new Error(id + ": " + r.error));
  r = res[id] = { id: id, state: "queued", value: null, gpuBytes: 0, refs: r ? r.refs : 0, pinned: !!(opts.pin || e.group === "core"), lastUsed: now(), tries: 0, error: null };
  totals.requested++;
  r.promise = new Promise(function (resolve, reject) { r.job = { id: id, priority: opts.priority == null ? 50 : opts.priority, resolve: resolve, reject: reject }; queue.push(r.job); });
  r.promise.catch(function () { }); pump(); notify(); return r.promise;
}
export function loadGroup(group, opts) { opts = opts || {}; return Promise.all(list(function (e) { return e.group === group && (!opts.filter || opts.filter(e)); }).map(function (e) { return load(e.id, opts).catch(function (err) { return null; }); })); }
export function prioritize(id, p) { var r = res[id]; if (r && r.job && r.state === "queued") r.job.priority = p; }

function pump() {
  while (active < maxActive && queue.length) {
    queue.sort(function (a, b) { return a.priority - b.priority; }); var job = queue.shift(); var r = res[job.id]; if (!r) continue;
    active++; r.state = "loading"; notify();
    run(job, r).then(function () { }, function () { }).then(function () { active--; pump(); notify(); });
  }
}
function run(job, r) {
  var e = entries[job.id];
  return fetchBytes(e).then(function (bytes) { return check(e, bytes).then(function () { return bytes; }); }).then(function (bytes) {
    var dec = decoders[e.kind]; if (!dec) throw new Error("no-decoder for kind " + e.kind);
    totals.bytesLoaded += bytes.byteLength || 0;
    return Promise.resolve().then(function () { return dec(bytes, e); }).catch(function (err) { throw new Error("decode: " + String(err && err.message || err)); });
  }).then(function (out) {
    r.state = "ready"; r.value = out.value; r.gpuBytes = out.gpuBytes || 0; r.dispose = out.dispose || null; r.lastUsed = now(); r.job = null; r.error = null;
    job.resolve(r.value); trim();
  }, function (err) {
    var msg = String(err && err.message || err);
    if (!PERMANENT.test(msg) && r.tries < 2) { r.tries++; totals.retries++; r.state = "queued"; var delay = r.tries === 1 ? 1500 : 5000; setTimeout(function () { queue.push(job); pump(); }, delay); return; }
    r.state = "failed"; r.error = msg; r.failedAt = now(); r.job = null; totals.failures++; job.reject(new Error(job.id + ": " + msg));
  });
}
function fetchBytes(e) {
  if (e.b64) return Promise.resolve(b64ToBuf(e.b64));
  if (!e.ref) return Promise.reject(new Error("no-source"));
  if (!api || !api.fetchAsset) return Promise.reject(new Error("unavailable: no fetchAsset"));
  return api.fetchAsset(e.ref).then(function (out) { if (!out || !out.ok) throw new Error(out && out.error || "unavailable"); return out.bytes; });
}
function check(e, bytes) {
  if (e.bytes && bytes.byteLength !== e.bytes) return Promise.reject(new Error("integrity: " + bytes.byteLength + " bytes, manifest says " + e.bytes));
  var subtle = typeof crypto !== "undefined" && crypto.subtle; if (!e.sha256 || !subtle) return Promise.resolve();
  return subtle.digest("SHA-256", bytes).then(function (h) { var hex = Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join(""); if (hex !== e.sha256) throw new Error("integrity: sha256 mismatch"); }, function () { });
}
function b64ToBuf(b64) { var bin = atob(b64); var u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }

// ------------------------------------------------------------------ references, budget and disposal
export function acquire(id) { var r = res[id]; if (r) { r.refs++; r.lastUsed = now(); } }
export function release(id) { var r = res[id]; if (r && r.refs > 0) { r.refs--; r.lastUsed = now(); if (!r.refs) trim(); } }
export function pin(id, on) { var r = res[id]; if (r) r.pinned = on !== false; }
export function evict(id) {
  var r = res[id]; if (!r || r.state !== "ready") return false;
  try { r.dispose && r.dispose(r.value); } catch (e) { }
  delete res[id]; totals.evictions++; notify(); return true;
}
export function gpuBytes() { var t = 0; for (var k in res) t += res[k].gpuBytes || 0; return t; }
// Evicts least recently used assets until the total is back under budget. Only ready, unreferenced, unpinned assets that
// have not been used for idleMs (15 s by default) qualify: an asset that has just arrived is about to be used, and evicting
// it would only fetch it again.
export function trim(idleMs) {
  var over = gpuBytes() - budget; if (over <= 0) return 0; var t = now(), idle = idleMs == null ? 15000 : idleMs;
  var cand = Object.keys(res).map(function (k) { return res[k]; }).filter(function (r) { return r.state === "ready" && !r.refs && !r.pinned && t - r.lastUsed >= idle; }).sort(function (a, b) { return a.lastUsed - b.lastUsed; });
  var freed = 0; for (var i = 0; i < cand.length && freed < over; i++) { freed += cand[i].gpuBytes; evict(cand[i].id); }
  return freed;
}
// Releases a whole group's unreferenced assets (the player left a realm); referenced ones stay until their last user goes.
export function releaseGroup(group) { list(function (e) { return e.group === group; }).forEach(function (e) { var r = res[e.id]; if (r && r.state === "ready" && !r.refs && !r.pinned) evict(e.id); }); }

export function stats() {
  var s = { queued: queue.length, loading: active, ready: 0, failed: 0, gpuBytes: gpuBytes(), budget: budget, maxActive: maxActive, requested: totals.requested, bytesLoaded: totals.bytesLoaded, retries: totals.retries, failures: totals.failures, evictions: totals.evictions, pending: [] };
  for (var k in res) { var r = res[k]; if (r.state === "ready") s.ready++; else if (r.state === "failed") s.failed++; else s.pending.push({ id: k, bytes: (entries[k] || {}).bytes || 0, state: r.state }); }
  return s;
}

// GPU bytes an object tree can occupy: geometry attributes and indices, and each picture once (textures that share a
// source, as glTF material slots often do, are uploaded once by three), with a third more for mipmaps. Variants a character
// does not show are never uploaded, so this is the template's ceiling, not what one character costs.
export function measure(root) {
  var seen = new Set(), total = 0;
  root.traverse(function (o) {
    var g = o.geometry; if (g && !seen.has(g)) { seen.add(g); for (var k in g.attributes) { var a = g.attributes[k]; total += a.array ? a.array.byteLength : 0; } if (g.index) total += g.index.array.byteLength; var mt = g.morphAttributes; for (var m in mt) mt[m].forEach(function (a) { total += a.array.byteLength; }); }
    [].concat(o.material || []).forEach(function (mat) { if (!mat || seen.has(mat)) return; seen.add(mat); for (var key in mat) { var t = mat[key]; var src = t && t.isTexture ? t.source || t : null; if (src && !seen.has(src)) { seen.add(src); var im = t.image || {}; total += Math.round((im.width || 0) * (im.height || 0) * 4 * 1.33); } } });
  });
  return total;
}
// Disposes every geometry, material and texture under root (a template that no character uses any more).
export function disposeTree(root) {
  var seen = new Set();
  root.traverse(function (o) {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    [].concat(o.material || []).forEach(function (mat) { if (!mat || seen.has(mat)) return; seen.add(mat); for (var key in mat) { var t = mat[key]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); t.dispose(); } } mat.dispose(); });
    if (o.isSkinnedMesh && o.skeleton && !seen.has(o.skeleton)) { seen.add(o.skeleton); o.skeleton.dispose(); }
  });
}

// ------------------------------------------------------------------ built-in decoders
// A picture: through <img> from a blob: URL (allowed by the sandbox's img-src; fetch(blob:) is not).
decoder("texture", function (bytes, e) {
  var THREE = T(); var url = URL.createObjectURL(new Blob([bytes], { type: e.mime || "image/png" }));
  return new Promise(function (resolve, reject) {
    var img = new Image(); img.onload = function () { URL.revokeObjectURL(url); var t = new THREE.Texture(img); if (e.color !== false) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = e.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true; resolve({ value: t, gpuBytes: Math.round(img.width * img.height * 4 * 1.33), dispose: function (tx) { tx.dispose(); } }); };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("integrity: not a decodable picture")); }; img.src = url;
  });
});
decoder("data", function (bytes) { return Promise.resolve({ value: JSON.parse(new TextDecoder().decode(bytes)), gpuBytes: 0 }); });
