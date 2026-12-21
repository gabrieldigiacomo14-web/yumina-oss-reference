import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { afterEach, before, beforeEach, mock, test } from "node:test";
import { Hono } from "hono";
import { db } from "../db/index.js";
import { messages, playSessions, user, worlds } from "../db/schema.js";
import { auth } from "../lib/auth.js";
import { sessionMemoryRoutes } from "./session-memory.js";

// The memory panel's context line: the newest reply's prompt size and its
// turn's context limit, read from the swipe the player is looking at.

const app = new Hono().route("/api/sessions", sessionMemoryRoutes);
const p = `lprompt-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`;
const sessions = { recorded: `${p}-s-rec`, legacy: `${p}-s-old` };

const overview = async (sessionId: string) => {
  const res = await app.request(`/api/sessions/${sessionId}/memory-overview`, { headers: { "x-test-user": owner } });
  assert.equal(res.status, 200);
  return ((await res.json()) as { data: { lastPrompt?: { tokens: number; limit: number } | null } }).data;
};

before(async () => {
  await db.insert(user).values({ id: owner, name: owner, email: `${owner}@test.invalid` });
  const [world] = await db.insert(worlds).values({
    creatorId: owner, name: "Harbor", status: "published",
    schema: { id: "w", name: "Harbor", entries: [], variables: [], settings: {} },
  }).returning();
  await db.insert(playSessions).values(Object.values(sessions).map((id) => ({ id, userId: owner, worldId: world!.id })));
  const at = (s: number) => new Date(Date.UTC(2026, 11, 1, 0, 0, s));
  await db.insert(messages).values([
    { sessionId: sessions.recorded, role: "user", content: "Hello", createdAt: at(1) },
    {
      sessionId: sessions.recorded, role: "assistant", content: "Older", createdAt: at(2),
      swipes: [{ content: "Older", createdAt: at(2).toISOString(), promptTokens: 900, contextLimit: 16_000 }],
    },
    {
      // The shown swipe is the second one: its numbers win.
      sessionId: sessions.recorded, role: "assistant", content: "Newer", createdAt: at(3), activeSwipeIndex: 1,
      swipes: [
        { content: "First try", createdAt: at(3).toISOString(), promptTokens: 1_000, contextLimit: 32_000 },
        { content: "Newer", createdAt: at(4).toISOString(), promptTokens: 12_345, contextLimit: 32_000 },
      ],
    },
    { sessionId: sessions.recorded, role: "assistant", content: "Broke", status: "failed", createdAt: at(5) },
    { sessionId: sessions.legacy, role: "assistant", content: "Before the field", createdAt: at(1), swipes: [{ content: "Before the field", createdAt: at(1).toISOString() }] },
  ]);
});

beforeEach(() => {
  mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const id = headers.get("x-test-user");
    return id ? { user: { id, name: id }, session: { id: `${id}-session`, userId: id, expiresAt: new Date(Date.now() + 60_000), token: "fixture" } } : null;
  });
});
afterEach(() => mock.restoreAll());

test("the newest complete reply's shown swipe gives the context line", async () => {
  assert.deepEqual((await overview(sessions.recorded)).lastPrompt, { tokens: 12_345, limit: 32_000 });
});

test("replies saved before the field show no context line", async () => {
  assert.equal((await overview(sessions.legacy)).lastPrompt, null);
});
