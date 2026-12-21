import assert from "node:assert/strict";
import { test } from "node:test";
import { redactWorldFor } from "./sealed-entries.js";
import { worldRowColumns } from "./world-columns.js";

test("who reviewed a world is not among the columns sent to whoever opens it, nor in a saved world's answer", () => {
  assert.equal("reviewedBy" in worldRowColumns, false);
  assert.equal("schema" in worldRowColumns, true);
  const row = { id: "w", creatorId: "ana", schema: {}, reviewedBy: "admin", name: "W" };
  const sent = redactWorldFor(row, "ana", "edit");
  assert.equal("reviewedBy" in sent, false);
  assert.equal(sent.name, "W");
  assert.equal(row.reviewedBy, "admin");
});
