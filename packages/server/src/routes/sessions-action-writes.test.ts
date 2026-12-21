import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { playSessions, user, worlds } from "../db/schema.js";
import { auth } from "../lib/auth.js";
import { sessionRoutes } from "./sessions.js";

// Lavan 2026-12-14: a button that set several variables and then ran a
// behavior cost a save request and then the behavior request, one after the
// other. The press now carries the writes and saves them first, on the same lock.
const app = new Hono().route("/api/sessions", sessionRoutes);
const p = `actw-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`;
const outsider = `${p}-out`;
const sessionId = `${p}-s`;

function call(path: string, actor: string, body: unknown) {
  return app.request(path, {
    method: "POST",
    headers: { "x-test-user": actor, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const stored = async () => ((await db.select({ state: playSessions.state }).from(playSessions).where(eq(playSessions.id, sessionId)))[0]!.state as any).variables;

beforeEach(() => {
  mock.restoreAll();
  mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const id = headers.get("x-test-user");
    return id ? { user: { id, name: id }, session: { id: `${id}-session`, userId: id, expiresAt: new Date(Date.now() + 60_000), token: "fixture" } } : null;
  });
});

before(async () => {
  await db.insert(user).values([
    { id: owner, name: "Owner", email: `${owner}@test.invalid` },
    { id: outsider, name: "Out", email: `${outsider}@test.invalid` },
  ]);
  const [world] = await db.insert(worlds).values({
    creatorId: owner, name: "Arena", status: "published",
    schema: {
      id: "w", name: "Arena", entries: [],
      variables: [
        { id: "hp", name: "HP", type: "number", defaultValue: 10 },
        { id: "armed", name: "Armed", type: "boolean", defaultValue: false },
        { id: "weapon", name: "Weapon", type: "string", defaultValue: "" },
      ],
      rules: [{
        id: "hit", name: "Hit", trigger: { type: "action", actionId: "fight" },
        conditions: [{ variableId: "armed", operator: "eq", value: true }],
        actions: [{ type: "modify-variable", variableId: "hp", operation: "subtract", value: 3 }],
      }],
    },
  }).returning();
  await db.insert(playSessions).values({ id: sessionId, userId: owner, worldId: world!.id });
});

test("writes sent with a press are saved before the behavior runs, and the reply says so", async () => {
  const res = await call(`/api/sessions/${sessionId}/execute-action`, owner, { actionId: "fight", state: { variables: { armed: true, weapon: "sword" } } });
  assert.equal(res.status, 200, await res.clone().text());
  const data = ((await res.json()) as { data: any }).data;
  assert.equal(data.stateSaved, true);
  assert.deepEqual(data.firedIds, ["hit"], "the behavior saw the value written with the press");
  assert.equal(data.variables.hp, 7);
  assert.deepEqual(await stored(), { hp: 7, armed: true, weapon: "sword" });
});

test("a press without writes, or with a malformed body, works as before", async () => {
  const plain = ((await (await call(`/api/sessions/${sessionId}/execute-action`, owner, { actionId: "fight" })).json()) as { data: any }).data;
  assert.equal(plain.stateSaved, undefined);
  assert.equal(plain.variables.hp, 4);
  const odd = ((await (await call(`/api/sessions/${sessionId}/execute-action`, owner, { actionId: "fight", state: { variables: ["x"] } })).json()) as { data: any }).data;
  assert.equal(odd.stateSaved, undefined, "only a plain record of variables counts");
  assert.equal(odd.variables.hp, 1);
});

test("writes ride only on a button press, and never for someone outside the session", async () => {
  assert.equal((await call(`/api/sessions/${sessionId}/execute-action`, outsider, { actionId: "fight", state: { variables: { weapon: "stolen" } } })).status, 404);
  const tick = ((await (await call(`/api/sessions/${sessionId}/execute-action`, owner, { clock: 5, state: { variables: { weapon: "clock" } } })).json()) as { data: any }).data;
  assert.equal(tick.stateSaved, undefined);
  assert.equal((await stored()).weapon, "sword");
});
