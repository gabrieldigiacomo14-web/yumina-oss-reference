import { test } from "node:test";
import assert from "node:assert/strict";
import { clearTurnRunning, readTurnPartial, readTurnRunning, turnStillRunning, TurnPartialMirror } from "./turn-partial.js";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    async set(key: string, value: string) { data.set(key, value); },
    async get(key: string) { return data.get(key) ?? null; },
    async del(key: string) { data.delete(key); },
  };
}
const text = (content: string) => ({ event: "text", data: JSON.stringify({ content }) });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("nothing is kept while the page is still connected and the turn is young", async () => {
  const store = memoryStore();
  const mirror = new TurnPartialMirror("s1", () => false, store);
  mirror.forward(text("Hello"));
  await wait(1_700);
  assert.equal(await readTurnPartial("s1", store), null);
  await mirror.end();
});

test("once the page is gone, the text so far is readable, and gone again when the turn ends", async () => {
  const store = memoryStore();
  let gone = false;
  const mirror = new TurnPartialMirror("s2", () => gone, store);
  mirror.forward(text("The lamp "));
  mirror.forward({ event: "reasoning", data: JSON.stringify({ content: "thinking" }) });
  mirror.forward({ event: "segment", data: JSON.stringify({ content: "ignored" }) });
  gone = true;
  mirror.forward(text("flickers."));
  await wait(1_700);
  const partial = await readTurnPartial("s2", store);
  assert.equal(partial?.content, "The lamp flickers.");
  assert.equal(partial?.reasoning, "thinking");
  await mirror.end();
  assert.equal(await readTurnPartial("s2", store), null);
});

test("a running turn is marked from its first moment until it ends", async () => {
  const store = memoryStore();
  const mirror = new TurnPartialMirror("r1", () => false, store);
  await wait(10);
  assert.notEqual(await readTurnRunning("r1", store), null);
  // The reply text itself is still not kept for a young turn on a connected page.
  assert.equal(await readTurnPartial("r1", store), null);
  assert.equal(await turnStillRunning("r1", { store, graceMs: 0 }), true);
  await mirror.end();
  assert.equal(await readTurnRunning("r1", store), null);
  assert.equal(await turnStillRunning("r1", { store, graceMs: 0 }), false);
});

test("a turn that ends during the grace period does not block the next one", async () => {
  const store = memoryStore();
  const mirror = new TurnPartialMirror("r2", () => false, store);
  await wait(10);
  setTimeout(() => void mirror.end(), 600);
  assert.equal(await turnStillRunning("r2", { store, graceMs: 3_000 }), false);
});

test("a stop clears the mark at once", async () => {
  const store = memoryStore();
  const mirror = new TurnPartialMirror("r3", () => false, store);
  await wait(10);
  await clearTurnRunning("r3", store);
  assert.equal(await turnStillRunning("r3", { store, graceMs: 0 }), false);
  await mirror.end();
});
