import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import { eq } from "drizzle-orm";
import type { WorldDefinition } from "@yumina/engine";
import { db } from "../db/index.js";
import { messages, playSessions, user, worlds } from "../db/schema.js";
import * as compaction from "./session-compaction.js";
import * as roleModel from "./role-model.js";

// A called AI's time limit, its fallback model and a call the caller dropped.
// The model is a script: each try is handed the signal and the model it ran on.
type Try = (args: { signal?: AbortSignal; model: string }) => Promise<string>;
let script: Try[] = [];
const ranOn: string[] = [];
mock.module(new URL("./session-compaction.ts", import.meta.url).href, { namedExports: { ...compaction,
  generateStorySummaryText: async (args: { signal?: AbortSignal; model: string }) => {
    ranOn.push(args.model);
    const next = script.shift();
    if (!next) throw new Error("no more tries scripted");
    return next(args);
  },
} });
mock.module(new URL("./role-model.ts", import.meta.url).href, { namedExports: { ...roleModel,
  worldAiModel: async (_userId: string, authorModel: string | null | undefined) => authorModel || "players/own-model",
} });
const { runAiCall } = await import("./ai-call.js");

const p = `aicb-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`;
const sessionId = `${p}-s`;

/** A try that never answers: it ends when its signal is aborted, the way a provider request does. */
const never: Try = ({ signal }) => new Promise((_, reject) => {
  signal?.addEventListener("abort", () => reject(signal.reason ?? new Error("aborted")), { once: true });
});
const says = (text: string): Try => async () => text;
const fails = (message: string): Try => async () => { throw new Error(message); };

function world(onError: Record<string, unknown>, more: Record<string, unknown> = {}): WorldDefinition {
  return {
    id: "w", name: "Guard post", entries: [], rules: [], reactions: [],
    variables: [{ id: "alarm", name: "Alarm", type: "number", defaultValue: 0 }],
    worldbooks: [{
      id: "guard", name: "Guard", order: 0, host: "card", activation: { mode: "always" },
      station: {
        kind: "worker", trigger: { on: "ui" }, task: "Say one line.", say: "story", sees: { ownThread: true },
        output: [
          { name: "line", type: "text", to: { kind: "say" } },
          { name: "alarm", type: "number", min: 0, max: 9, to: { kind: "variable", variableId: "alarm" } },
        ],
        onError, ...more,
      },
    }],
  } as unknown as WorldDefinition;
}
const stored = async () => (await db.select({ state: playSessions.state }).from(playSessions).where(eq(playSessions.id, sessionId)))[0]!.state as { variables?: Record<string, unknown>; metadata?: Record<string, unknown> } | null;
const storyLines = async () => (await db.select({ content: messages.content }).from(messages).where(eq(messages.sessionId, sessionId))).map((m) => m.content);

before(async () => {
  await db.insert(user).values({ id: owner, name: "Owner", email: `${owner}@test.invalid` });
  const [row] = await db.insert(worlds).values({ creatorId: owner, name: "Guard post", status: "published", schema: world({}) as unknown as Record<string, unknown> }).returning();
  await db.insert(playSessions).values({ id: sessionId, userId: owner, worldId: row!.id });
});
beforeEach(async () => {
  script = [];
  ranOn.length = 0;
  await db.delete(messages).where(eq(messages.sessionId, sessionId));
  await db.update(playSessions).set({ state: { variables: { alarm: 0 }, turnCount: 0, metadata: {} } }).where(eq(playSessions.id, sessionId));
});

test("a try that runs out of its time is cut off once, and the fallback line stands in marked timedOut", async () => {
  script = [never, says("{\"line\":\"too late\",\"alarm\":9}")];
  const started = Date.now();
  const res = await runAiCall({ sessionId, userId: owner, world: world({ timeoutSec: 1.5, fallback: ["He says nothing."] }), ai: "Guard" });
  const took = Date.now() - started;
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.answer, { text: "He says nothing.", fields: {}, fallback: true, timedOut: true });
  assert.equal(ranOn.length, 1, "under five seconds there is no second try unless the card asks");
  assert.ok(took >= 1400 && took < 4000, `cut off at the card's 1.5 s, took ${took} ms`);
  assert.equal((await stored())!.variables!.alarm, 0, "the late answer's fields were never written");
  assert.deepEqual(await storyLines(), ["He says nothing."]);
});

test("with no fallback line a timed-out call answers with empty words and writes no story line", async () => {
  script = [never];
  const res = await runAiCall({ sessionId, userId: owner, world: world({ timeoutSec: 1.5 }), ai: "Guard" });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.answer, { text: "", fields: {}, fallback: true, timedOut: true });
  assert.equal(res.message, null);
  assert.deepEqual(await storyLines(), []);
});

test("a short limit with retries stated asks again, and an answer in time is not marked", async () => {
  script = [never, says("{\"line\":\"Halt.\",\"alarm\":3}")];
  const res = await runAiCall({ sessionId, userId: owner, world: world({ timeoutSec: 1.5, retries: 1, fallback: ["..."] }), ai: "Guard" });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.answer, { text: "Halt.", fields: { line: "Halt.", alarm: 3 }, fallback: false });
  assert.equal(ranOn.length, 2);
  assert.equal((await stored())!.variables!.alarm, 3);
});

test("a pinned model that cannot serve is tried once on the player's model, without spending a retry", async () => {
  script = [fails("OpenRouter error (404): No endpoints found for author/pinned-model."), says("{\"line\":\"Halt.\",\"alarm\":2}")];
  const res = await runAiCall({ sessionId, userId: owner, world: world({ retries: 0, fallbackModel: "player", fallback: ["..."] }, { model: "author/pinned-model" }), ai: "Guard" });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(ranOn, ["author/pinned-model", "players/own-model"]);
  assert.equal(res.answer.fallback, false);
  assert.equal(res.answer.text, "Halt.");
  assert.equal((await stored())!.variables!.alarm, 2);
});

test("the player's model is tried only once: if it cannot serve either, the fallback line stands in", async () => {
  script = [fails("OpenRouter error (404): No endpoints found."), fails("OpenRouter error (404): No endpoints found."), fails("OpenRouter error (404): No endpoints found.")];
  const res = await runAiCall({ sessionId, userId: owner, world: world({ retries: 1, fallbackModel: "player", fallback: ["..."] }, { model: "author/pinned-model" }), ai: "Guard" });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(ranOn, ["author/pinned-model", "players/own-model", "players/own-model"]);
  assert.deepEqual(res.answer, { text: "...", fields: {}, fallback: true });
});

test("a refusal, a server error or a slow answer does not switch models", async () => {
  for (const failure of [fails("OpenRouter error (400): PROHIBITED_CONTENT"), fails("OpenRouter error (502): Provider returned error"), never]) {
    script = [failure, says("{\"line\":\"Halt.\",\"alarm\":1}")];
    ranOn.length = 0;
    const res = await runAiCall({ sessionId, userId: owner, world: world({ timeoutSec: 1.5, retries: 1, fallbackModel: "player" }, { model: "author/pinned-model" }), ai: "Guard" });
    assert.equal(res.ok, true);
    assert.deepEqual(ranOn, ["author/pinned-model", "author/pinned-model"]);
  }
});

test("a card that names no fallback model stays on its own model, as before", async () => {
  script = [fails("OpenRouter error (404): No endpoints found."), fails("OpenRouter error (404): No endpoints found.")];
  const res = await runAiCall({ sessionId, userId: owner, world: world({ fallback: ["..."] }, { model: "author/pinned-model" }), ai: "Guard" });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(ranOn, ["author/pinned-model", "author/pinned-model"], "one retry by default, both on the pinned model");
  assert.deepEqual(res.answer, { text: "...", fields: {}, fallback: true });
});

test("a call the caller dropped stops the model and writes nothing", async () => {
  script = [never, says("{\"line\":\"too late\",\"alarm\":9}")];
  const caller = new AbortController();
  const running = runAiCall({ sessionId, userId: owner, world: world({ fallback: ["He says nothing."] }, { cooldownSec: 60 }), ai: "Guard", signal: caller.signal });
  setTimeout(() => caller.abort(), 150);
  const res = await running;
  assert.deepEqual(res, { ok: false, reason: "aborted" });
  assert.equal(ranOn.length, 1, "no retry for a caller who left");
  const state = (await stored())!;
  assert.equal(state.variables!.alarm, 0);
  assert.deepEqual(state.metadata?.aiCalls ?? {}, {}, "the cooldown it claimed is handed back");
  assert.equal(state.metadata?.aiThreads, undefined, "nothing joins its thread");
  assert.deepEqual(await storyLines(), [], "no fallback line is written for a dropped call");
  // and it can be called again at once
  script = [says("{\"line\":\"Halt.\",\"alarm\":4}")];
  const again = await runAiCall({ sessionId, userId: owner, world: world({ fallback: ["He says nothing."] }, { cooldownSec: 60 }), ai: "Guard" });
  assert.equal(again.ok, true);
});

test("an answer that lands after the caller dropped the call is not written", async () => {
  const caller = new AbortController();
  script = [async () => { caller.abort(); return "{\"line\":\"too late\",\"alarm\":9}"; }];
  const res = await runAiCall({ sessionId, userId: owner, world: world({}), ai: "Guard", signal: caller.signal });
  assert.deepEqual(res, { ok: false, reason: "aborted" });
  assert.equal((await stored())!.variables!.alarm, 0);
  assert.deepEqual(await storyLines(), []);
});
