// The memory panel's line about the newest reply says a share of what the AI can read, not two raw token counts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { contextShare } from "../../../sandbox/chat/core-memory";

test("a share of the limit, small ones as under one percent", () => {
  assert.equal(contextShare(17_141, 859_955, "en"), "2%");
  assert.equal(contextShare(1_000, 859_955, "en"), "<1%");
  assert.equal(contextShare(0, 859_955, "en"), "0%");
  assert.equal(contextShare(900_000, 859_955, "en"), "100%");
  assert.equal(contextShare(10, 0, "en"), "0%");
});

test("the line is its own, after the recap, and keeps the exact count for hover", () => {
  const source = readFileSync(new URL("../../../sandbox/chat/core-memory.tsx", import.meta.url), "utf8");
  const bar = source.slice(source.indexOf("export function MemoryOverviewBar"), source.indexOf("export function contextShare"));
  assert.doesNotMatch(bar, /lastPrompt/, "not under the bar of messages");
  assert.match(source, /<RecapSection [^\n]*\/>\r?\n\s*<LastPromptLine overview=\{overview\} \/>/);
  assert.match(source, /title=\{fill\(s\("lastPromptExact"\)/);
});
