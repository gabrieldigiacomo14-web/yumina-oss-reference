import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_MODEL, DEFAULT_POOL } from "@yumina/shared";
import { planGateFallback } from "./plan-gate-fallback";
import { isAccessibleOfficialModel } from "./provider-model-selection";

test("every model in the default mix runs on the free plan", () => {
  // The mix is where a new player lands after the free replies, so a paid model here is a dead end.
  for (const entry of DEFAULT_POOL) assert.equal(isAccessibleOfficialModel(entry.modelId, "free"), true, entry.modelId);
});

test("a free player refused the default model continues on the default mix", () => {
  const next = planGateFallback(DEFAULT_POOL, DEFAULT_MODEL, "free");
  assert.equal(next.useDefaultPool, false);
  assert.equal(next.model, DEFAULT_POOL[0]!.modelId);
});

test("an empty or single-model mix is replaced by the default one", () => {
  assert.deepEqual(planGateFallback([], DEFAULT_MODEL, "free"), { useDefaultPool: true, model: DEFAULT_POOL[0]!.modelId });
  assert.equal(planGateFallback([{ modelId: DEFAULT_MODEL }], DEFAULT_MODEL, "free").useDefaultPool, true);
});

test("a mix of paid models only gives way to the default mix", () => {
  const paid = [{ modelId: DEFAULT_MODEL }, { modelId: "anthropic/claude-sonnet-4.5" }];
  const next = planGateFallback(paid, DEFAULT_MODEL, "free");
  assert.equal(next.useDefaultPool, true);
  assert.equal(isAccessibleOfficialModel(next.model!, "free"), true);
});

test("the refused model is never the one retried", () => {
  const first = DEFAULT_POOL[0]!.modelId;
  assert.notEqual(planGateFallback(DEFAULT_POOL, first, "free").model, first);
});

test("the chat store still switches to a free model when the plan refuses the selected one", () => {
  // This branch was deleted once without anyone noticing (2026-09-09 to 2026-12-19): the fourth
  // message of every new player on the free Sonnet replies failed with a plan error.
  const store = readFileSync(new URL("../stores/chat.ts", import.meta.url), "utf8");
  assert.match(store, /errorCode === "MODEL_NOT_ALLOWED" && !retry && !planGateFallbackTried/);
  assert.match(store, /switchToFreeModel\(modelId\)/);
});
