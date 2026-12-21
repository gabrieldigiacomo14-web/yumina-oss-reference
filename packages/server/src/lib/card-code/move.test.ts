import "../../test/database-fixture.js";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { eq } from "drizzle-orm";
import { COMPILED_FORMAT_VERSION, hashRootFiles } from "@yumina/shared";

process.env.YUMINA_STORAGE_DIR = mkdtempSync(join(tmpdir(), "yumina-card-code-move-"));
process.env.CARD_CODE_STAMP = "off";

const { db } = await import("../../db/index.js");
const { user, worlds } = await import("../../db/schema.js");
const { storeServerStamp } = await import("./stamp.js");
const { namedCardCode } = await import("./gc.js");
const { readCardCode, refTrusted, sha256Hex } = await import("./store.js");

const code = "/*compiled*/" + "z".repeat(70_000);
const files = { "index.tsx": "export default () => <div/>;" };
const filesHash = hashRootFiles("index.tsx", files);
const filesJson = JSON.stringify(files);

test("a server compile replaces a row's inline copy with a signed CDN ref, once, without touching updated_at", async () => {
  await db.insert(user).values({ id: "mover", name: "Mover", email: "mover@test.invalid" });
  const compiled = { code, filesHash, compilerVersion: COMPILED_FORMAT_VERSION };
  const [row] = await db.insert(worlds).values({
    creatorId: "mover", name: "Big card",
    schema: { name: "Big card", rootComponent: { entryFile: "index.tsx", files, compiled } } as unknown as Record<string, unknown>,
  }).returning();
  const before = row!.updatedAt;

  assert.equal(await storeServerStamp(row!.id, "index.tsx", compiled, filesJson), 1);
  const [after] = await db.select().from(worlds).where(eq(worlds.id, row!.id));
  const stored = (after!.schema as { rootComponent: { files: unknown; compiled: Record<string, unknown> } }).rootComponent;
  assert.equal("code" in stored.compiled, false);
  assert.equal((stored.compiled.codeRef as { sha256: string }).sha256, sha256Hex(code));
  assert.equal(refTrusted(stored.compiled), true);
  assert.deepEqual(stored.files, files, "the source is untouched");
  assert.equal(after!.updatedAt?.getTime(), before?.getTime(), "a move is not an edit");
  assert.equal(await readCardCode(stored.compiled.codeRef as never), code);

  // Again: the row already has its signed ref, so nothing is written.
  assert.equal(await storeServerStamp(row!.id, "index.tsx", compiled, filesJson), 0);
  // A compile of other files is never written over this row.
  assert.equal(await storeServerStamp(row!.id, "index.tsx", { ...compiled, filesHash: "other" }, JSON.stringify({ "index.tsx": "x" })), 0);

  // The sweeper sees the file as named.
  const named = await namedCardCode(db);
  assert.equal(named.has(sha256Hex(code)), true);
});
