import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { afterEach, before, beforeEach, mock, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Hono } from "hono";
import { preloadTokenizer } from "@yumina/engine";
import { db } from "../db/index.js";
import { messages, playSessions, user, worlds } from "../db/schema.js";
import { auth } from "../lib/auth.js";
import { sessionMemoryRoutes } from "./session-memory.js";

// 2026-12-19: opening the memory panel on one very long Chinese story counted
// all of it in one go and froze a production server for 45 to 69 seconds, for
// everyone on it. The count must leave room for other requests.

const app = new Hono().route("/api/sessions", sessionMemoryRoutes);
const p = `longstory-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`, sessionId = `${p}-s`;
const ROWS = 600;

const WORDS = "她把那盏旧灯提到窗边雨声顺着瓦檐滴落谁也没有先开口过了很久他才低声说了一句明天就走吧山那头的路早被雪封住只剩一座没人守的桥";
function page(seed: number): string {
  let out = "", x = seed * 2654435761 >>> 0;
  while (out.length < 2500) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const from = x % (WORDS.length - 24);
    out += WORDS.slice(from, from + 8 + (x >>> 8) % 16) + (x & 1 ? "，" : "。");
  }
  return out;
}

before(async () => {
  await preloadTokenizer();
  await db.insert(user).values({ id: owner, name: owner, email: `${owner}@test.invalid` });
  const [world] = await db.insert(worlds).values({
    creatorId: owner, name: "Harbor", status: "published",
    schema: { id: "w", name: "Harbor", entries: [], variables: [], settings: {} },
  }).returning();
  await db.insert(playSessions).values({ id: sessionId, userId: owner, worldId: world!.id });
  await db.insert(messages).values(Array.from({ length: ROWS }, (_, i) => ({
    sessionId, role: i % 2 ? "assistant" as const : "user" as const, content: page(i + 1), createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, i)),
  })));
});
beforeEach(() => {
  mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const id = headers.get("x-test-user");
    return id ? { user: { id, name: id }, session: { id: `${id}-session`, userId: id, expiresAt: new Date(Date.now() + 60_000), token: "fixture" } } : null;
  });
});
afterEach(() => mock.restoreAll());

test("the memory panel on a very long story never holds up the server", async () => {
  let longest = 0, last = performance.now();
  const beat = setInterval(() => { longest = Math.max(longest, performance.now() - last); last = performance.now(); }, 5);
  const res = await app.request(`/api/sessions/${sessionId}/memory-overview?storyMemory=2000000`, { headers: { "x-test-user": owner } });
  await sleep(30); // a freeze that ends with the answer is seen by the next beat
  clearInterval(beat);
  assert.equal(res.status, 200);
  const { data } = (await res.json()) as { data: { totalMessages: number; recentMessages: number; recentTokens: number } };
  assert.equal(data.totalMessages, ROWS);
  assert.ok(data.recentMessages > 100, `counted ${data.recentMessages} messages`);
  assert.ok(data.recentTokens > 100_000);
  // Reading 1.5M characters from the in-process test database is itself one
  // step; counting them used to add about ten seconds to it.
  assert.ok(longest < 1_500, `longest pause ${Math.round(longest)} ms`);
});
