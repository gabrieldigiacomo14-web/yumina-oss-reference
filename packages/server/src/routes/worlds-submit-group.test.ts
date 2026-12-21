// 「一起提交所有语言」: one request submits every language version of a card
// that has changes waiting, says what happened to each, and never sends a
// language the caller did not pick.

import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { eq, inArray, sql } from "drizzle-orm";
import { Hono, type Handler } from "hono";
import { db } from "../db/index.js";
import { user, worldPendingEdits, worldReviewSubmissions, worlds } from "../db/schema.js";
import type { AppEnv } from "../lib/types.js";
import { worldRoutes } from "./worlds.js";

before(async () => {
  process.env.WORLD_AI_REVIEW = "0";
  await import(new URL("../../scripts/test-local-schema.mjs", import.meta.url).href);
});

// The routes without their session and rate-limit middleware; `x-test-user` says who asks.
const app = new Hono<AppEnv>();
app.onError((err, c) => c.text(String((err as Error).stack ?? err).slice(0, 600), 500));
app.use("*", async (c, next) => {
  const [row] = await db.select().from(user).where(eq(user.id, c.req.header("x-test-user")!));
  c.set("user", { ...row, image: null } as unknown as AppEnv["Variables"]["user"]);
  await next();
});
const lastHandler = (method: string, path: string) => {
  const found = worldRoutes.routes.filter((r) => r.method === method && r.path === path);
  assert.ok(found.length, `${method} ${path} exists`);
  return found[found.length - 1]!.handler as Handler<AppEnv>;
};
app.on("POST", "/:id/pending/submit-group", lastHandler("POST", "/:id/pending/submit-group"));
app.on("GET", "/:id/pending/group", lastHandler("GET", "/:id/pending/group"));
app.on("POST", "/:id/pending/translate-note", lastHandler("POST", "/:id/pending/translate-note"));

const call = (who: string, method: string, path: string, body?: unknown) => app.request(path, {
  method,
  headers: { "x-test-user": who, "Content-Type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const liveSchema = { entries: [{ id: "e1", name: "Lore", content: "An old academy." }] };
const heldSchema = { entries: [{ id: "e1", name: "Lore", content: "An old academy, rebuilt." }] };

async function makeUser() {
  const id = crypto.randomUUID();
  await db.insert(user).values({ id, name: "Maker", email: `${id}@test.local`, username: `u${id.slice(0, 8)}` });
  return id;
}

async function makeVersion(creatorId: string, groupId: string, language: string, opts: {
  published?: boolean;
  held?: "draft" | "pending" | "rejected";
  reasons?: string[];
  note?: string;
} = {}) {
  const published = opts.published ?? true;
  const [w] = await db.insert(worlds).values({
    creatorId,
    name: `Academy ${language}`,
    description: "A school story.",
    language,
    languageGroupId: groupId,
    isPrimaryVariant: language === "zh",
    status: published ? "published" : "draft",
    isPublished: published,
    visibility: "public",
    ageRating: "all",
    thumbnailUrl: "users/x/cover.png",
    schema: liveSchema,
  }).returning();
  if (opts.held) {
    await db.execute(sql`
      INSERT INTO world_pending_edits (id, world_id, created_by, group_key, schema, reasons, status, thumbnail_url, age_rating, metadata, update_title)
      VALUES (${crypto.randomUUID()}, ${w!.id}, ${creatorId}, ${groupId}, ${JSON.stringify(heldSchema)}::jsonb, ${JSON.stringify(opts.reasons ?? ["entries"])}::jsonb,
        ${opts.held}, 'users/x/cover.png', 'all', ${JSON.stringify({ name: `Academy ${language}`, description: "A school story." })}::jsonb, ${opts.note ?? null})`);
  }
  return w!.id;
}

async function seedCard() {
  const maker = await makeUser();
  const groupId = crypto.randomUUID();
  const zh = await makeVersion(maker, groupId, "zh", { held: "draft" });
  const en = await makeVersion(maker, groupId, "en", { held: "rejected", note: "Old English notice" });
  const ja = await makeVersion(maker, groupId, "ja");
  const ko = await makeVersion(maker, groupId, "ko", { held: "pending" });
  const es = await makeVersion(maker, groupId, "es", { published: false });
  // A rename only: nothing a reviewer must see, so it goes live at once.
  const ru = await makeVersion(maker, groupId, "ru", { held: "draft", reasons: [] });
  return { maker, groupId, zh, en, ja, ko, es, ru };
}

describe("GET /:id/pending/group", () => {
  it("lists every language version with what it has waiting", async () => {
    const card = await seedCard();
    const res = await call(card.maker, "GET", `/${card.zh}/pending/group`);
    assert.equal(res.status, 200, await res.clone().text());
    const { data } = await res.json() as { data: { variants: Array<{ worldId: string; language: string; state: string; note: { title: string } | null }> } };
    const state = Object.fromEntries(data.variants.map((v) => [v.language, v.state]));
    assert.deepEqual(state, { zh: "held", en: "rejected", ja: "no_changes", ko: "in_review", es: "not_published", ru: "held" });
    assert.equal(data.variants[0]!.language, "zh", "the primary version comes first");
    assert.equal(data.variants.find((v) => v.language === "en")!.note?.title, "Old English notice");
  });

  it("is nobody else's to read", async () => {
    const card = await seedCard();
    const stranger = await makeUser();
    const res = await call(stranger, "GET", `/${card.zh}/pending/group`);
    assert.equal(res.status, 404);
  });
});

describe("POST /:id/pending/submit-group", () => {
  it("submits each picked language and says what happened to every one", async () => {
    const card = await seedCard();
    const res = await call(card.maker, "POST", `/${card.zh}/pending/submit-group`, {
      worldIds: [card.zh, card.en, card.ja, card.ko, card.es, card.ru],
      notes: {
        [card.zh]: { title: "新的一章", content: "学院重建了。", isMajor: true },
        [card.en]: null,
      },
    });
    assert.equal(res.status, 200, await res.clone().text());
    const { data } = await res.json() as { data: { results: Array<{ worldId: string; outcome: string }>; pendingEdit: { status: string } | null } };
    const outcome = Object.fromEntries(data.results.map((r) => [r.worldId, r.outcome]));
    assert.deepEqual(outcome, {
      [card.zh]: "submitted",
      [card.en]: "submitted",
      [card.ja]: "no_changes",
      [card.ko]: "in_review",
      [card.es]: "not_published",
      [card.ru]: "live",
    });
    assert.equal(data.pendingEdit?.status, "pending", "the card it was sent from shows as in review");

    const edits = await db.select().from(worldPendingEdits).where(inArray(worldPendingEdits.worldId, [card.zh, card.en]));
    const zhEdit = edits.find((e) => e.worldId === card.zh)!;
    const enEdit = edits.find((e) => e.worldId === card.en)!;
    assert.equal(zhEdit.status, "pending");
    assert.equal(zhEdit.updateTitle, "新的一章");
    assert.equal(zhEdit.updateIsMajor, true);
    assert.equal(enEdit.status, "pending");
    assert.equal(enEdit.updateTitle, null, "null takes the old notice off");

    // Both new submissions sit under the card's group, so one review sees them together.
    const subs = await db.select().from(worldReviewSubmissions).where(inArray(worldReviewSubmissions.worldId, [card.zh, card.en]));
    assert.equal(subs.length, 2);
    assert.ok(subs.every((s) => s.groupKey === card.groupId && s.decision === "pending"));

    const [ru] = await db.select({ schema: worlds.schema }).from(worlds).where(eq(worlds.id, card.ru));
    assert.equal((ru!.schema as typeof heldSchema).entries[0]!.content, "An old academy, rebuilt.");
  });

  it("leaves a language the creator did not pick alone", async () => {
    const card = await seedCard();
    const res = await call(card.maker, "POST", `/${card.zh}/pending/submit-group`, { worldIds: [card.zh] });
    assert.equal(res.status, 200, await res.clone().text());
    const [en] = await db.select({ status: worldPendingEdits.status }).from(worldPendingEdits).where(eq(worldPendingEdits.worldId, card.en));
    assert.equal(en!.status, "rejected");
  });

  it("will not touch a card in another group, or someone else's card", async () => {
    const card = await seedCard();
    const other = await seedCard();
    const res = await call(card.maker, "POST", `/${card.zh}/pending/submit-group`, { worldIds: [card.zh, other.en] });
    const { data } = await res.json() as { data: { results: Array<{ worldId: string; outcome: string; code?: string }> } };
    assert.deepEqual(data.results.find((r) => r.worldId === other.en), { worldId: other.en, name: null, language: null, variantLabel: null, outcome: "failed", code: "NOT_FOUND", error: "Not a language version of this card" });
    const [en] = await db.select({ status: worldPendingEdits.status }).from(worldPendingEdits).where(eq(worldPendingEdits.worldId, other.en));
    assert.equal(en!.status, "rejected");

    const stranger = await makeUser();
    assert.equal((await call(stranger, "POST", `/${card.zh}/pending/submit-group`, {})).status, 404);
  });

  it("refuses a notice without a title before submitting anything", async () => {
    const card = await seedCard();
    const res = await call(card.maker, "POST", `/${card.zh}/pending/submit-group`, { notes: { [card.zh]: { title: "  " } } });
    assert.equal(res.status, 400);
    const [zh] = await db.select({ status: worldPendingEdits.status }).from(worldPendingEdits).where(eq(worldPendingEdits.worldId, card.zh));
    assert.equal(zh!.status, "draft");
  });
});

describe("POST /:id/pending/translate-note", () => {
  it("checks the request before any model is asked", async () => {
    const card = await seedCard();
    assert.equal((await call(card.maker, "POST", `/${card.zh}/pending/translate-note`, { title: "", languages: ["en"] })).status, 400);
    assert.equal((await call(card.maker, "POST", `/${card.zh}/pending/translate-note`, { title: "新的一章", languages: ["xx"] })).status, 400);
    const stranger = await makeUser();
    assert.equal((await call(stranger, "POST", `/${card.zh}/pending/translate-note`, { title: "新的一章", languages: ["en"] })).status, 404);
  });
});
