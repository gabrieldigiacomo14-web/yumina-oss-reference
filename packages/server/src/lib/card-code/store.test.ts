import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { COMPILED_FORMAT_VERSION, cardCodeKey, hashRootFiles, isCompiledUsable } from "@yumina/shared";

// Files land on local disk in a throwaway folder, set before the app's env is read.
process.env.YUMINA_STORAGE_DIR = mkdtempSync(join(tmpdir(), "yumina-card-code-"));
process.env.CARD_CODE_STAMP = "off";

const { EXTERNAL_MIN_CHARS, MAX_CARD_CODE_BYTES, externalizeServerCompiled, putCardCode, readCardCode, refTrusted, sha256Hex, shouldExternalize, cardCodeExists, dropUntrustedRef } = await import("./store.js");
const { prepareCompiledForSave } = await import("./save.js");
const { playerSchema } = await import("./source.js");
const { getObjectBuffer } = await import("../s3.js");
const { publicAssetCacheControl } = await import("../public-asset-cache.js");

const bigCode = "/*compiled*/" + "x".repeat(EXTERNAL_MIN_CHARS);
const bigSource = "export default function App() { return <div>" + "y".repeat(30_000) + "</div>; }";
const files = { "index.tsx": bigSource };
const filesHash = hashRootFiles("index.tsx", files);
const inline = { code: bigCode, filesHash, compilerVersion: COMPILED_FORMAT_VERSION };

test("a big plain stamp the server compiled goes to the CDN under a signed ref; small or minified ones stay in the row", async () => {
  assert.equal(shouldExternalize(inline), true);
  assert.equal(shouldExternalize({ ...inline, code: "small" }), false, "a small interface stays inline");
  assert.equal(shouldExternalize({ ...inline, minified: true }), false, "a kept interface's minified copy stays inline");

  const out = await externalizeServerCompiled(inline) as Record<string, unknown>;
  assert.equal("code" in out, false, "the row no longer carries the code");
  const ref = out.codeRef as { sha256: string; bytes: number; sig: string };
  assert.equal(ref.sha256, sha256Hex(bigCode));
  assert.equal(ref.bytes, Buffer.byteLength(bigCode));
  assert.equal(out.filesHash, filesHash, "the rest of the stamp is kept");
  assert.equal(refTrusted(out), true);
  // The signature binds the file to these files: moved onto other source, it is not believed.
  assert.equal(refTrusted({ ...out, filesHash: "x".repeat(16) }), false);
  assert.equal(refTrusted({ ...out, codeRef: { ...ref, sig: "0".repeat(32) } }), false);
  const stored = await getObjectBuffer(cardCodeKey(sha256Hex(bigCode)));
  assert.equal(stored.buffer.toString("utf8"), bigCode);
  assert.equal(await readCardCode(ref), bigCode);
});

test("one card's code on the CDN is bounded in size", async () => {
  await assert.rejects(putCardCode("x".repeat(MAX_CARD_CODE_BYTES + 1)));
  const huge = { ...inline, code: "x".repeat(MAX_CARD_CODE_BYTES + 1) };
  const out = await externalizeServerCompiled(huge) as Record<string, unknown>;
  assert.equal(typeof out.code, "string", "too big for the CDN: it stays in the row, as before");
});

test("the same code is one file, and a ref to a file this storage lacks is known as missing", async () => {
  const a = await putCardCode(bigCode);
  const b = await putCardCode(bigCode);
  assert.deepEqual(a, b);
  assert.equal(await cardCodeExists(a), true);
  assert.equal(await cardCodeExists({ sha256: "0".repeat(64), bytes: 10 }), false);
});

test("the CDN file is cached for a year by browsers and the edge", () => {
  assert.equal(publicAssetCacheControl(cardCodeKey("a".repeat(64))), "public, max-age=31536000, immutable");
  assert.notEqual(publicAssetCacheControl("card-code/other.js"), "public, max-age=31536000, immutable");
});

test("a save keeps the stored server-made copy when the files did not change", async () => {
  const signed = await externalizeServerCompiled(inline);
  const stored = { rootComponent: { entryFile: "index.tsx", files, compiled: signed } };
  const sent = { name: "Card", rootComponent: { entryFile: "index.tsx", files } };
  const out = await prepareCompiledForSave(sent, stored);
  assert.equal(out.needsStamp, false);
  assert.deepEqual((out.schema.rootComponent as { compiled?: unknown }).compiled, signed);
});

test("a save whose files changed drops the old compiled copy and asks for a compile", async () => {
  const stored = { rootComponent: { entryFile: "index.tsx", files, compiled: inline } };
  const changed = { "index.tsx": bigSource + "\n// edited" };
  const out = await prepareCompiledForSave({ rootComponent: { entryFile: "index.tsx", files: changed, compiled: inline } }, stored);
  assert.equal(out.needsStamp, true);
  assert.equal("compiled" in (out.schema.rootComponent as object), false, "a stale copy is never stored");
});

test("code a request sends never goes to the CDN: an older editor's matching copy stays in the row", async () => {
  const sentCode = "/*from a browser*/" + "q".repeat(EXTERNAL_MIN_CHARS);
  const sent = { code: sentCode, filesHash, compilerVersion: COMPILED_FORMAT_VERSION };
  const out = await prepareCompiledForSave({ rootComponent: { entryFile: "index.tsx", files, compiled: sent } }, null);
  assert.equal(out.needsStamp, false);
  const compiled = (out.schema.rootComponent as { compiled: Record<string, unknown> }).compiled;
  assert.equal(compiled.code, sentCode, "kept inline, as before");
  assert.equal("codeRef" in compiled, false);
  assert.equal(await cardCodeExists({ sha256: sha256Hex(sentCode), bytes: Buffer.byteLength(sentCode) }), false, "nothing was uploaded");
});

test("a request cannot name a CDN file, even one that exists", async () => {
  const signed = await externalizeServerCompiled(inline) as Record<string, unknown>;
  // A copy of a real signed ref, sent in a save: the server does not take a ref from a request.
  const out = await prepareCompiledForSave({ rootComponent: { entryFile: "index.tsx", files, compiled: signed } }, null);
  assert.equal(out.needsStamp, true);
  assert.equal("compiled" in (out.schema.rootComponent as object), false);
  // A forged unsigned ref with code beside it: the code stays inline, the ref is dropped.
  const mixed = { ...inline, codeRef: { sha256: "f".repeat(64), bytes: 5 } };
  const kept = await prepareCompiledForSave({ rootComponent: { entryFile: "index.tsx", files, compiled: mixed } }, null);
  assert.equal("codeRef" in (kept.schema.rootComponent as { compiled: object }).compiled, false);
});

test("a card without interface code stores no compiled copy and needs none", async () => {
  const out = await prepareCompiledForSave({ name: "Plain", rootComponent: { entryFile: "index.tsx", files: {}, compiled: inline } }, null);
  assert.equal(out.needsStamp, false);
  assert.equal("compiled" in (out.schema.rootComponent as object), false);
  const none = await prepareCompiledForSave({ name: "No root" }, null);
  assert.deepEqual(none.schema, { name: "No root" });
});

test("a player gets the CDN ref in place of the source only when the browser fetches it", async () => {
  const ref = await externalizeServerCompiled(inline);
  const world = { id: "w-ref", updatedAt: "2026-12-18T00:00:00.000Z", schema: { rootComponent: { entryFile: "index.tsx", files, compiled: ref } } };
  const base = { clientFormat: String(COMPILED_FORMAT_VERSION), isCreator: false };
  const withRefs = playerSchema(world, { ...base, clientRefs: "1" }) as { rootComponent: { files: object; compiled: Record<string, unknown> } };
  assert.deepEqual(withRefs.rootComponent.files, {});
  assert.equal(withRefs.rootComponent.compiled.sourceOmitted, true);
  assert.ok(withRefs.rootComponent.compiled.codeRef);
  // An older browser cannot fetch it: it gets the source and compiles it.
  assert.equal(playerSchema(world, base), world.schema);
  // Once the browser has put the code back, it runs it as before.
  const hydrated = { ...withRefs.rootComponent.compiled, code: bigCode } as never;
  assert.equal(isCompiledUsable(hydrated, "index.tsx", {}), true);
});

test("a ref the server did not sign never reaches a player", () => {
  const forged = { filesHash, compilerVersion: COMPILED_FORMAT_VERSION, codeRef: { sha256: "e".repeat(64), bytes: 9 } };
  const world = { id: "w-forged", updatedAt: null, schema: { rootComponent: { entryFile: "index.tsx", files, compiled: forged } } };
  for (const opts of [
    { clientFormat: String(COMPILED_FORMAT_VERSION), isCreator: false, clientRefs: "1" },
    { clientFormat: undefined, isCreator: true },
  ]) {
    const out = playerSchema(world, opts) as { rootComponent: Record<string, unknown> };
    assert.equal("compiled" in out.rootComponent, false);
    assert.deepEqual(out.rootComponent.files, files, "the player gets the source and compiles it");
  }
  assert.equal(dropUntrustedRef({ name: "x" }).name, "x");
});
