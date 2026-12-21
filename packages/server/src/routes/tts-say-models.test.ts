import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { DRAMA_TTS_MODEL, STUDIO_TTS_MODEL, TTS_MODEL, TTS_VOICES, studioLineMushies, ttsPricePerByte } from "@yumina/shared";
import { db } from "../db/index.js";
import { creditWallets, usageLogs, user } from "../db/schema.js";
import { env } from "../lib/env.js";
import type { AppEnv } from "../lib/types.js";
import { ttsRoutes } from "./tts.js";

// 配音 (POST /tts/say) reads a line in the model the creator picked: Fish S3 Pro (TTS_MODEL) or Drama 3, each read by
// Fish itself and charged at its own per-byte price × 1.2.

const originalFetch = globalThis.fetch;
const originalKey = env.YUMINA_OPENROUTER_KEY;
const originalFish = process.env.FISH_API_KEY;
/** The `model` header of each call to Fish, and the `model` of each OpenRouter synthesis. */
let fishModels: string[] = [];
let openRouterModels: string[] = [];
let fishStatus = 200;

beforeEach(() => {
  fishModels = []; openRouterModels = []; fishStatus = 200;
  (env as { YUMINA_OPENROUTER_KEY: string }).YUMINA_OPENROUTER_KEY = "platform-test-key";
  process.env.FISH_API_KEY = "fish-platform-key";
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/models")) return new Response(JSON.stringify({ data: [] }), { status: 200 });
    if (url.includes("api.fish.audio")) {
      fishModels.push(String((init?.headers as Record<string, string>).model));
      if (fishStatus !== 200) return new Response("no", { status: fishStatus });
      const event = { audio_base64: Buffer.from([0xff, 0xfb, 0x90, 0x01]).toString("base64"), chunk_seq: 0, alignment: { segments: [{ start: 0, end: 0.4 }] } };
      return new Response(`data: ${JSON.stringify(event)}\n\n`, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }
    openRouterModels.push(String(JSON.parse(String(init?.body)).model));
    return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x00]), { status: 200, headers: { "Content-Type": "audio/mpeg" } });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  (env as { YUMINA_OPENROUTER_KEY: string }).YUMINA_OPENROUTER_KEY = originalKey;
  if (originalFish === undefined) delete process.env.FISH_API_KEY; else process.env.FISH_API_KEY = originalFish;
});

async function fixture() {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name: "Say test", email: `${id}@test.local`, preferences: {} });
  await db.insert(creditWallets).values({ userId: id, plan: "free", balance: 1000, addonBalance: 0,
    periodStart: new Date(), periodEnd: new Date(Date.now() + 30 * 86400000) });
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => { c.set("user", { id } as AppEnv["Variables"]["user"]); await next(); });
  for (const route of ttsRoutes.routes) if (route.method === "POST") app.post(route.path, route.handler);
  const say = async (body: Record<string, unknown>) => {
    const res = await app.request("/tts/say", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as { credits?: number; code?: string } };
  };
  const logs = () => db.select().from(usageLogs).where(and(eq(usageLogs.userId, id), eq(usageLogs.endpoint, "tts-fish")));
  return { say, logs };
}

const voice = TTS_VOICES.find((v) => v.lang === "zh")!.id;
const line = () => `[叹气] 第七次了，你到底还要我等多久？${crypto.randomUUID()}`;

test("without a model the line is read by the studio default, S3 Pro on Fish, at its price", async () => {
  assert.equal(STUDIO_TTS_MODEL, TTS_MODEL);
  const f = await fixture();
  const text = line();
  const res = await f.say({ voice, text });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(fishModels, ["s3-pro"]);
  assert.equal(openRouterModels.length, 0);
  assert.equal(res.body.credits, studioLineMushies(text, TTS_MODEL));
  const [log] = await f.logs();
  assert.equal(log?.model, TTS_MODEL);
  assert.equal(Number(log?.providerCostUsd), Buffer.byteLength(text, "utf8") * ttsPricePerByte(TTS_MODEL));
});

test("Drama 3 when picked: Fish's drama-3, charged at Drama 3's price; an unknown model reads on the default", async () => {
  const f = await fixture();
  const text = line();
  const res = await f.say({ voice, text, model: DRAMA_TTS_MODEL });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(fishModels, ["drama-3"]);
  assert.equal(res.body.credits, studioLineMushies(text, DRAMA_TTS_MODEL));
  const [log] = await f.logs();
  assert.equal(log?.model, DRAMA_TTS_MODEL);

  fishModels = [];
  const other = await f.say({ voice, text: line(), model: "elevenlabs/eleven-v4" });
  assert.equal(other.status, 200);
  assert.deepEqual(fishModels, ["s3-pro"]);
});

test("Fish failing falls back to OpenRouter: S3 Pro on S2.1 (OpenRouter has no paid S3), Drama 3 on Drama 3", async () => {
  const f = await fixture();
  fishStatus = 500;
  assert.equal((await f.say({ voice, text: line() })).status, 200);
  assert.equal((await f.say({ voice, text: line(), model: DRAMA_TTS_MODEL })).status, 200);
  assert.deepEqual(openRouterModels, [TTS_MODEL, DRAMA_TTS_MODEL]);
});
