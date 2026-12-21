import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { GameStateManager, type WorldDefinition } from "@yumina/engine";
import { clientSseData, clientSseMessage, stripHeldValuesFromJson, withoutHeldValues } from "./client-state.js";
import { mergeGameStatePatch } from "./game-state.js";

// A card whose "love" variable is kept for the club: a lapsed member's save holds its value aside.
const card = {
  id: "w", name: "w", version: "21.0.0", entries: [], rules: [], components: [], audioTracks: [], customUI: [],
  variables: [{ id: "hp", name: "HP", type: "number", defaultValue: 10 }],
  heldVariables: ["love"],
} as unknown as WorldDefinition;
const heldState = () => new GameStateManager(card, { variables: { hp: 3, love: 9 } } as never).getSnapshot();

test("a state with held values: the engine keeps them aside, the client copy has none", () => {
  const state = heldState();
  assert.deepEqual((state.metadata as Record<string, unknown>).heldValues, { love: 9 });
  assert.equal("love" in state.variables, false);
  const payload = { data: { state, messages: [{ id: "m", state }], other: { heldValues: "kept: not under metadata" } } };
  const client = withoutHeldValues(payload);
  assert.equal("heldValues" in (client.data.state.metadata as Record<string, unknown>), false);
  assert.equal("heldValues" in (client.data.messages[0]!.state.metadata as Record<string, unknown>), false);
  assert.equal(client.data.other.heldValues, "kept: not under metadata");
  assert.equal(client.data.state.variables.hp, 3);
  // the save itself is untouched
  assert.deepEqual((state.metadata as Record<string, unknown>).heldValues, { love: 9 });
  // nothing to take: the same object back
  const plain = { data: { state: { variables: {}, metadata: {} } } };
  assert.equal(withoutHeldValues(plain), plain);
});

test("stream events: one that carries a state loses its held values, others pass as they are", () => {
  const done = JSON.stringify({ messageId: "m", state: heldState() });
  const cleaned = JSON.parse(clientSseData(done));
  assert.equal("heldValues" in cleaned.state.metadata, false);
  assert.equal(cleaned.state.variables.hp, 3);
  const text = JSON.stringify({ content: "hello" });
  assert.equal(clientSseData(text), text);
  const message = { event: "text", data: text };
  assert.equal(clientSseMessage(message), message);
  assert.equal("heldValues" in JSON.parse(clientSseMessage({ event: "done", data: done }).data).state.metadata, false);
});

test("every JSON answer under /api leaves without held values; the status and cookies stay", async () => {
  const app = new Hono();
  app.use("/api/*", stripHeldValuesFromJson);
  app.get("/api/swipe", (c) => {
    c.header("set-cookie", "a=1");
    return c.json({ data: { state: heldState() } }, 201);
  });
  app.get("/api/plain", (c) => c.json({ data: { ok: true } }));
  const res = await app.request("/api/swipe");
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("set-cookie"), "a=1");
  const text = await res.text();
  assert.equal(text.includes("heldValues"), false);
  assert.equal(JSON.parse(text).data.state.variables.hp, 3);
  assert.equal(res.headers.get("content-length"), null);
  const plain = await app.request("/api/plain");
  assert.deepEqual(await plain.json(), { data: { ok: true } });
});

test("a state patch from the browser can neither set nor clear held values", () => {
  const current = heldState();
  const kept = mergeGameStatePatch(card, current, { variables: { hp: 4 }, metadata: { note: "x" } });
  assert.deepEqual((kept.metadata as Record<string, unknown>).heldValues, { love: 9 });
  const forged = mergeGameStatePatch(card, current, { metadata: { heldValues: { love: 999 } } });
  assert.deepEqual((forged.metadata as Record<string, unknown>).heldValues, { love: 9 });
  const fresh = new GameStateManager({ ...card, heldVariables: [] } as WorldDefinition).getSnapshot();
  const injected = mergeGameStatePatch({ ...card, heldVariables: [] } as WorldDefinition, fresh, { metadata: { heldValues: { love: 999 } } });
  assert.equal("heldValues" in (injected.metadata as Record<string, unknown>), false);
  // Nor through the variables: a held variable named in a patch changes nothing.
  const viaVariables = mergeGameStatePatch(card, current, { variables: { hp: 5, love: 999 } });
  assert.deepEqual((viaVariables.metadata as Record<string, unknown>).heldValues, { love: 9 });
  assert.equal("love" in viaVariables.variables, false);
  assert.equal(viaVariables.variables.hp, 5);
});
