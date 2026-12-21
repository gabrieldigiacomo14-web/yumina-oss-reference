import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { afterEach, before, beforeEach, mock, test } from "node:test";
import { Hono } from "hono";
import { db } from "../db/index.js";
import { auth } from "../lib/auth.js";
import { user } from "../db/schema.js";
import localBridgeRoutes from "./local-bridge.js";

/**
 * A phone playing a local model that runs on the computer has no courier of
 * its own: it asks whether a tab of the same account is running the model.
 */

const app = new Hono().route("/api/local-bridge", localBridgeRoutes);
const p = `bridge-status-${crypto.randomUUID().slice(0, 8)}`;
const ids = { pc: `${p}-pc`, other: `${p}-other` };

function call(path: string, actor: string, method = "GET", body?: unknown) {
  return app.request(path, {
    method,
    headers: { "x-test-user": actor, "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

before(async () => {
  await db.insert(user).values([
    { id: ids.pc, name: "PC", email: `${ids.pc}@test.invalid` },
    { id: ids.other, name: "Other", email: `${ids.other}@test.invalid` },
  ]);
});
beforeEach(() => {
  mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const id = headers.get("x-test-user");
    return id ? { user: { id }, session: { id: `${id}-session`, userId: id, expiresAt: new Date(Date.now() + 60_000), token: "fixture" } } : null;
  });
});
afterEach(() => mock.restoreAll());

test("status says online once a tab of the same account has announced its models, and only for that account", async () => {
  const before = await call("/api/local-bridge/status", ids.pc);
  assert.equal(before.status, 200);
  assert.deepEqual(await before.json(), { online: false });

  const announced = await call("/api/local-bridge/announce", ids.pc, "POST", { models: [{ id: "qwen3-8b", contextLength: 32768 }] });
  assert.equal(announced.status, 200);

  assert.deepEqual(await (await call("/api/local-bridge/status", ids.pc)).json(), { online: true });
  assert.deepEqual(await (await call("/api/local-bridge/status", ids.other)).json(), { online: false });
});

test("a tab that announces no models doesn't count as online", async () => {
  await call("/api/local-bridge/announce", ids.other, "POST", { models: [] });
  assert.deepEqual(await (await call("/api/local-bridge/status", ids.other)).json(), { online: false });
});
