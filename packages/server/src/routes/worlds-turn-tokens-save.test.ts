import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { Hono, type Handler } from "hono";
import { db } from "../db/index.js";
import { user, worlds } from "../db/schema.js";
import { authMiddleware } from "../middleware/auth.js";
import { estimateWorldTurnTokens } from "../lib/world-turn-tokens.js";
import type { AppEnv } from "../lib/types.js";
import { worldRoutes } from "./worlds.js";

before(async () => { await import(new URL("../../scripts/test-local-schema.mjs", import.meta.url).href); });

// Run only through scripts/test-local.mjs. The create and save routes without
// their session check (and rate limit); `x-test-user` says who saves.
const app = new Hono<AppEnv>();
app.onError((err, c) => c.text(String((err as Error).stack ?? err).slice(0, 600), 500));
app.use("*", async (c, next) => {
  const [row] = await db.select({ id: user.id, name: user.name, role: user.role }).from(user).where(eq(user.id, c.req.header("x-test-user")!));
  c.set("user", { ...row, image: null } as unknown as AppEnv["Variables"]["user"]);
  await next();
});
const handlers = (method: string, path: string) => worldRoutes.routes
  .filter((r) => r.method === method && r.path === path && r.handler !== authMiddleware)
  .map((r) => r.handler as Handler<AppEnv>);
app.on("PATCH", "/:id", ...(handlers("PATCH", "/:id") as [Handler<AppEnv>]));
// The create route's last handler is the route itself (before it: session check, rate limit).
app.on("POST", "/", ...(handlers("POST", "/").slice(-1) as [Handler<AppEnv>]));
const send = (method: string, path: string, who: string, body: unknown) => app.request(path, {
  method, headers: { "x-test-user": who, "Content-Type": "application/json" }, body: JSON.stringify(body),
});

const entry = (id: string, content: string, extra: Record<string, unknown> = {}) =>
  ({ id, name: id, content, role: "system", section: "system-presets", position: 0, keywords: [], conditions: [], conditionLogic: "all", enabled: true, alwaysSend: false, ...extra });
const schemaWith = (always: string) => ({
  name: "Copper Kettle",
  entries: [entry("inn", always, { alwaysSend: true }), entry("mine", "The flooded mine. ".repeat(200), { keywords: ["mine"] })],
  variables: [],
});

async function person() {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name: "Maker", email: `${id}@test.local`, username: `u${id.slice(0, 8)}` });
  return id;
}
const stored = async (id: string) => (await db.select({ turn: worlds.turnTokens, total: worlds.totalTokens }).from(worlds).where(eq(worlds.id, id)))[0]!;

describe("a card's per-turn size is kept with its content", { concurrency: false }, () => {
  it("creating a card stores it", async () => {
    const maker = await person();
    const schema = schemaWith("Mara runs the inn.");
    const res = await send("POST", "/", maker, { name: "Copper Kettle", description: "", schema });
    assert.equal(res.status, 201, await res.clone().text());
    const { data } = await res.json() as { data: { id: string } };
    const row = await stored(data.id);
    assert.equal(row.turn, estimateWorldTurnTokens(schema));
    assert.ok(row.turn > 0 && row.turn < row.total!, "keyword lore is in the total, not the per-turn size");
  });

  it("saving a card updates it", async () => {
    const maker = await person();
    const [w] = await db.insert(worlds).values({ creatorId: maker, name: "Copper Kettle", description: "", status: "draft", isPublished: false, language: "en", schema: schemaWith("Mara."), turnTokens: 0 }).returning();
    const bigger = schemaWith("Mara runs the inn and remembers every traveller. ".repeat(50));
    const res = await send("PATCH", `/${w!.id}`, maker, { schema: bigger });
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal((await stored(w!.id)).turn, estimateWorldTurnTokens(bigger));
  });
});
