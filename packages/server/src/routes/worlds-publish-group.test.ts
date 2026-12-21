// Publishing or taking down a card's language versions together: POST /:id/status
// with `worldIds` checks every version on its own, answers each one, and never
// touches a version that was not picked or is not this creator's.
import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Hono } from "hono";
import { eq, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { user, userLibrary, worlds, worldReviewSubmissions } from "../db/schema.js";
import { auth } from "../lib/auth.js";
import { syncAudienceTags } from "@yumina/shared";
import { worldRoutes } from "./worlds.js";

const app = new Hono().route("/api/worlds", worldRoutes);
const crop = { x: 0, y: 0, zoom: 1, fit: "cover" };

async function fixture(t: TestContext) {
  process.env.WORLD_AI_REVIEW = "0";
  const creatorId = crypto.randomUUID();
  await db.insert(user).values({ id: creatorId, name: "Creator", email: `${creatorId}@test.invalid` });
  t.mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const id = headers.get("x-test-user");
    return id ? { user: { id }, session: { id: `${id}-session`, userId: id, token: "fixture", expiresAt: new Date(Date.now() + 60000) } } : null;
  });
  const previous = process.env.DISCOVER_PUBLIC_ENABLED;
  process.env.DISCOVER_PUBLIC_ENABLED = "true";
  t.after(() => { if (previous === undefined) delete process.env.DISCOVER_PUBLIC_ENABLED; else process.env.DISCOVER_PUBLIC_ENABLED = previous; });
  const group = crypto.randomUUID();
  const seed = async (patch: Partial<typeof worlds.$inferInsert> = {}) => {
    const [row] = await db.insert(worlds).values({ id: crypto.randomUUID(), creatorId, languageGroupId: group, language: "en", name: "Paths of Ascension", status: "draft", thumbnailUrl: "portrait.webp",
      schema: { version: "21.0.0", name: "Paths of Ascension", entries: [], variables: [], rules: [], components: [], coverCrop: crop, landscapeCover: "wide.webp", landscapeCoverCrop: crop }, ...patch }).returning();
    return row!;
  };
  const post = (id: string, body: Record<string, unknown>, actor: string = creatorId) => app.request(`/api/worlds/${id}/status`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-test-user": actor }, body: JSON.stringify(body),
  });
  const publish = (id: string, worldIds?: string[], actor?: string) =>
    post(id, { status: "pending_review", ageRating: "sensitive", targetAudience: "all", ...(worldIds ? { worldIds } : {}) }, actor ?? creatorId);
  const takeDown = (id: string, worldIds?: string[]) => post(id, { status: "unpublished", ...(worldIds ? { worldIds } : {}) });
  const row = async (id: string) => (await db.select().from(worlds).where(eq(worlds.id, id)))[0]!;
  return { creatorId, group, seed, publish, takeDown, row };
}

type Result = { worldId: string; outcome: string; code?: string };

test("publishing sends the picked languages to review, each with its own result", async t => {
  const f = await fixture(t);
  const zh = await f.seed({ language: "zh", name: "问道", isPrimaryVariant: true });
  const en = await f.seed({ language: "en", status: "unpublished" });
  const ja = await f.seed({ language: "ja", status: "rejected" });
  const untouched = await f.seed({ language: "ko" });
  const res = await f.publish(zh.id, [en.id, ja.id]);
  assert.equal(res.status, 200, await res.clone().text());
  const body = await res.json() as { data: { status: string }; results: Result[] };
  assert.equal(body.data.status, "pending_review");
  assert.deepEqual(body.results.map((r) => [r.worldId, r.outcome]), [[zh.id, "submitted"], [en.id, "submitted"], [ja.id, "submitted"]]);
  for (const id of [zh.id, en.id, ja.id]) {
    const after = await f.row(id);
    assert.equal(after.status, "pending_review");
    // The other languages take the settings of the card being published.
    assert.equal(after.ageRating, "sensitive");
  }
  const submissions = await db.select().from(worldReviewSubmissions).where(inArray(worldReviewSubmissions.worldId, [zh.id, en.id, ja.id]));
  assert.equal(submissions.length, 3);
  assert.ok(submissions.every((s) => s.groupKey === f.group));
  assert.deepEqual(await f.row(untouched.id), untouched, "an unpicked language stays as it was");
});

test("a language that fails its checks is reported and the rest still go", async t => {
  const f = await fixture(t);
  const zh = await f.seed({ language: "zh", name: "问道" });
  const coverless = await f.seed({ language: "en", thumbnailUrl: null });
  const unnamed = await f.seed({ language: "ja", name: "Untitled World" });
  const live = await f.seed({ language: "ko", status: "published", isPublished: true });
  const queued = await f.seed({ language: "es", status: "pending_review" });
  const fine = await f.seed({ language: "ru" });
  const res = await f.publish(zh.id, [coverless.id, unnamed.id, live.id, queued.id, fine.id]);
  assert.equal(res.status, 200, await res.clone().text());
  const { results } = await res.json() as { results: Result[] };
  const byId = new Map(results.map((r) => [r.worldId, r]));
  assert.equal(byId.get(zh.id)?.outcome, "submitted");
  assert.equal(byId.get(coverless.id)?.code, "COVER_REQUIRED");
  assert.equal(byId.get(unnamed.id)?.code, "NAME_REQUIRED");
  assert.equal(byId.get(live.id)?.outcome, "live");
  assert.equal(byId.get(queued.id)?.outcome, "in_review");
  assert.equal(byId.get(fine.id)?.outcome, "submitted");
  assert.deepEqual(await f.row(coverless.id), coverless);
  assert.deepEqual(await f.row(unnamed.id), unnamed);
  assert.deepEqual(await f.row(live.id), live);
});

test("the card being published must pass on its own; then nothing is sent", async t => {
  const f = await fixture(t);
  const anchor = await f.seed({ thumbnailUrl: null });
  const sibling = await f.seed({ language: "zh" });
  const res = await f.publish(anchor.id, [sibling.id]);
  assert.equal(res.status, 400);
  assert.equal((await res.json() as { code: string }).code, "COVER_REQUIRED");
  assert.deepEqual(await f.row(sibling.id), sibling);
});

test("another creator's card, or one outside the group, is never touched", async t => {
  const f = await fixture(t);
  const anchor = await f.seed();
  const stranger = crypto.randomUUID();
  await db.insert(user).values({ id: stranger, name: "Stranger", email: `${stranger}@test.invalid` });
  const foreign = await f.seed({ creatorId: stranger, language: "zh" });
  const [elsewhere] = await db.insert(worlds).values({ creatorId: f.creatorId, language: "ja", name: "Another card", status: "draft", thumbnailUrl: "p.webp",
    schema: { coverCrop: crop, landscapeCover: "wide.webp", landscapeCoverCrop: crop } }).returning();
  const res = await f.publish(anchor.id, [foreign.id, elsewhere!.id]);
  assert.equal(res.status, 200);
  const { results } = await res.json() as { results: Result[] };
  assert.deepEqual(results.slice(1).map((r) => [r.worldId, r.outcome, r.code]), [[foreign.id, "failed", "NOT_FOUND"], [elsewhere!.id, "failed", "NOT_FOUND"]]);
  assert.deepEqual(await f.row(foreign.id), foreign);
  assert.equal((await f.row(elsewhere!.id)).status, "draft");
  // Nor can a stranger publish this creator's card.
  assert.equal((await f.publish(anchor.id, [], stranger)).status, 404);
});

test("without worldIds only the one card changes and no results are sent (older clients)", async t => {
  const f = await fixture(t);
  const anchor = await f.seed();
  const sibling = await f.seed({ language: "zh" });
  const res = await f.publish(anchor.id);
  assert.equal(res.status, 200);
  assert.equal((await res.json() as { results?: unknown }).results, undefined);
  assert.deepEqual(await f.row(sibling.id), sibling);
});

test("taking down the picked languages; a version not live is said so", async t => {
  const f = await fixture(t);
  const zh = await f.seed({ language: "zh", status: "published", isPublished: true });
  const en = await f.seed({ language: "en", status: "published", isPublished: true });
  const ja = await f.seed({ language: "ja", status: "draft" });
  const ko = await f.seed({ language: "ko", status: "published", isPublished: true });
  const reader = crypto.randomUUID();
  await db.insert(user).values({ id: reader, name: "Reader", email: `${reader}@test.invalid` });
  await db.insert(userLibrary).values({ userId: reader, worldId: en.id });
  const res = await f.takeDown(zh.id, [en.id, ja.id]);
  assert.equal(res.status, 200, await res.clone().text());
  const { results } = await res.json() as { results: Result[] };
  assert.deepEqual(results.map((r) => [r.worldId, r.outcome]), [[zh.id, "unpublished"], [en.id, "unpublished"], [ja.id, "not_live"]]);
  assert.equal((await f.row(zh.id)).status, "unpublished");
  assert.equal((await f.row(en.id)).isPublished, false);
  assert.equal((await f.row(ja.id)).status, "draft");
  assert.equal((await f.row(ko.id)).status, "published", "an unpicked language stays live");
});

test("GET /publish-group lists each version with the check that stops it", async t => {
  const f = await fixture(t);
  const zh = await f.seed({ language: "zh", isPrimaryVariant: true });
  const en = await f.seed({ language: "en", thumbnailUrl: null });
  const ja = await f.seed({ language: "ja", status: "published", isPublished: true });
  const res = await app.request(`/api/worlds/${zh.id}/publish-group`, { headers: { "x-test-user": f.creatorId } });
  assert.equal(res.status, 200);
  const { data } = await res.json() as { data: { variants: Array<{ worldId: string; status: string; issue: string | null; behind: boolean }> } };
  const byId = new Map(data.variants.map((v) => [v.worldId, v]));
  assert.equal(data.variants[0]!.worldId, zh.id);
  assert.equal(byId.get(zh.id)?.issue, null);
  assert.equal(byId.get(en.id)?.issue, "COVER_REQUIRED");
  assert.equal(byId.get(ja.id)?.status, "published");
  assert.equal(byId.get(ja.id)?.issue, null);
  const stranger = crypto.randomUUID();
  await db.insert(user).values({ id: stranger, name: "Stranger", email: `${stranger}@test.invalid` });
  assert.equal((await app.request(`/api/worlds/${zh.id}/publish-group`, { headers: { "x-test-user": stranger } })).status, 404);
});

test("a second version in the same language is listed and goes with the rest", async t => {
  const f = await fixture(t);
  const zh = await f.seed({ language: "zh", name: "问道", isPrimaryVariant: true });
  const zh2 = await f.seed({ language: "zh", name: "问道 精简", isPrimaryVariant: false, variantLabel: "变体 2" });
  const en = await f.seed({ language: "en", isPrimaryVariant: true });
  const listed = await app.request(`/api/worlds/${en.id}/publish-group`, { headers: { "x-test-user": f.creatorId } });
  const { data } = await listed.json() as { data: { variants: Array<{ worldId: string; variantLabel: string | null; isPrimaryVariant: boolean }> } };
  const second = data.variants.find((v) => v.worldId === zh2.id);
  assert.deepEqual([second?.variantLabel, second?.isPrimaryVariant], ["变体 2", false]);

  // The open card (en) left unticked: the first ticked version carries the rest, en is untouched.
  const res = await f.publish(zh.id, [zh2.id]);
  assert.equal(res.status, 200, await res.clone().text());
  const { results } = await res.json() as { results: Result[] };
  assert.deepEqual(results.map((r) => [r.worldId, r.outcome]), [[zh.id, "submitted"], [zh2.id, "submitted"]]);
  assert.equal((await f.row(zh2.id)).status, "pending_review");
  assert.deepEqual(await f.row(en.id), en);

  await db.update(worlds).set({ status: "published", isPublished: true }).where(inArray(worlds.id, [zh.id, zh2.id]));
  const down = await f.takeDown(zh2.id, []);
  assert.equal(down.status, 200);
  assert.equal((await f.row(zh2.id)).status, "unpublished");
  assert.equal((await f.row(zh.id)).status, "published", "the main Chinese version stays up");
});

test("languages not yet live go out with the live version's settings (settingsFrom)", async t => {
  const f = await fixture(t);
  const live = await f.seed({ language: "zh", name: "问道", status: "published", isPublished: true, ageRating: "sensitive", isNsfw: true,
    targetAudience: "female", tags: syncAudienceTags([], "female"), allowEdit: false, blurCover: false, visibility: "public" });
  const en = await f.seed({ language: "en" });
  const ko = await f.seed({ language: "ko" });
  const post = (id: string, body: Record<string, unknown>) => app.request(`/api/worlds/${id}/status`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-test-user": f.creatorId }, body: JSON.stringify(body),
  });
  // The client's own settings are ignored: the live version's win.
  const res = await post(en.id, { status: "pending_review", settingsFrom: live.id, worldIds: [ko.id], ageRating: "all", targetAudience: "male", allowEdit: true });
  assert.equal(res.status, 200, await res.clone().text());
  const { results } = await res.json() as { results: Result[] };
  assert.deepEqual(results.map((r) => r.outcome), ["submitted", "submitted"]);
  for (const id of [en.id, ko.id]) {
    const after = await f.row(id);
    assert.equal(after.status, "pending_review");
    assert.equal(after.ageRating, "sensitive");
    assert.equal(after.isNsfw, true);
    assert.equal(after.targetAudience, "female");
    assert.equal(after.allowEdit, false);
    assert.equal(after.blurCover, false);
  }
  assert.equal((await f.row(live.id)).status, "published", "the live version is left as it is");

  // A source that is not a live version of this card is refused, and nothing moves.
  const draft = await f.seed({ language: "ja" });
  const other = await f.seed({ language: "es" });
  const refused = await post(other.id, { status: "pending_review", settingsFrom: draft.id, worldIds: [] });
  assert.equal(refused.status, 400);
  assert.equal((await f.row(other.id)).status, "draft");
});
