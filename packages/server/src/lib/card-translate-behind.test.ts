import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { creditWallets, user, worldCollaborators, worldPendingEdits, worlds } from "../db/schema.js";
import { auth } from "./auth.js";
import { quoteAllTranslations, versionsBehindOriginal } from "./card-translate-job.js";
import { partFingerprints, translationSourceFor } from "./card-translate-parts.js";
import { worldRoutes } from "../routes/worlds.js";

// The language menu's "needs update": a version is marked exactly when the update dialog would show a change
// count for it. Every scene below is checked against the dialog's own quote (quoteAllTranslations).

const p = `ctb-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`, editor = `${p}-editor`, stranger = `${p}-stranger`;
const group = crypto.randomUUID();
const entry = (id: string, name: string, content: string) => ({ id, name, content, role: "lore", keywords: [], conditions: [], conditionLogic: "all", enabled: true, alwaysSend: false, position: 0, section: "system-presets" });
const sourceRow = { name: "The Harbor", description: "A port town at dusk.", extendedDescription: null, announcement: null };
const sourceSchema = (dock: string) => ({
  entries: [entry("mara", "Mara", "Mara is the harbor pilot."), entry("dock", "Dock", dock)],
  variables: [], rules: [],
  settings: { greeting: "Welcome aboard.", systemPrompt: "Narrate the harbor." },
  rootComponent: { files: { "index.tsx": "export default () => <p>Harbor</p>" } },
});
const DOCK = "The dock is always covered in nets.";
const DOCK_EDITED = "The dock is covered in nets and gulls.";
let sourceId = "";
const ids: Record<string, string> = {};

const record = (lang: string, dock = DOCK) => translationSourceFor({ from: sourceId, lang, parts: partFingerprints(sourceRow, sourceSchema(dock)), untranslated: [], glossary: { Mara: "玛拉" } });
/** A version as the translator leaves it: every part of the original in its own words, with or without a record. */
const versionSchema = (lang: string, recorded: boolean, dock = DOCK): Record<string, any> => ({
  entries: [entry("mara", "玛拉", "玛拉是港口的领航员。"), entry("dock", "码头", "码头上总有渔网。")],
  variables: [], rules: [],
  settings: { greeting: "欢迎登船。", systemPrompt: "讲述港口的故事。" },
  rootComponent: { files: { "index.tsx": "export default () => <p>港口</p>" } },
  ...(recorded ? { translationSource: record(lang, dock) } : {}),
});
async function addVersion(key: string, lang: string, status: string, recorded: boolean, at: number, primary = true) {
  const [row] = await db.insert(worlds).values({
    creatorId: owner, name: `港口 ${key}`, description: "黄昏时分的港口小镇。", language: lang, languageGroupId: group,
    status, isPublished: status === "published", isPrimaryVariant: primary, schema: versionSchema(lang, recorded), createdAt: new Date(at),
  }).returning();
  ids[key] = row!.id;
}
const setSource = (schema: Record<string, any>) => db.update(worlds).set({ schema }).where(eq(worlds.id, sourceId));
const setVersion = (key: string, schema: Record<string, any>) => db.update(worlds).set({ schema }).where(eq(worlds.id, ids[key]!));

/** What the update dialog would show a change count for, from its own quote. */
async function dialogSaysBehind(): Promise<string[]> {
  const all = await quoteAllTranslations(owner, sourceId);
  return all.items.filter((q) => q.updatable && q.mode === "changes" && (q.changes?.total ?? 0) > 0).map((q) => q.existingVariantId!).sort();
}
async function menuSaysBehind(): Promise<string[]> {
  const { originalId, behind } = await versionsBehindOriginal(owner, group);
  assert.equal(originalId, sourceId);
  return [...behind].sort();
}
const named = (list: string[]) => list.map((id) => Object.entries(ids).find(([, v]) => v === id)?.[0] ?? id).sort();

before(async () => {
  for (const id of [owner, editor, stranger]) await db.insert(user).values({ id, name: id, email: `${id}@test.invalid` });
  await db.insert(creditWallets).values({ userId: owner, balance: 100000, plan: "free", periodStart: new Date(), periodEnd: new Date(Date.now() + 30 * 86400000) });
  const t0 = Date.now() - 100_000;
  const [src] = await db.insert(worlds).values({ creatorId: owner, ...sourceRow, language: "en", languageGroupId: group, status: "draft", schema: sourceSchema(DOCK), createdAt: new Date(t0) }).returning();
  sourceId = src!.id;
  await addVersion("zh", "zh", "draft", true, t0 + 10_000);
  await addVersion("es", "es", "published", true, t0 + 20_000);
  await addVersion("ko", "ko", "draft", false, t0 + 30_000);
  await addVersion("id", "id", "pending_review", true, t0 + 40_000);
  await addVersion("ru", "ru", "published", true, t0 + 50_000);
  // A second Chinese version: an update writes to the first, so this one is never the marked one.
  await addVersion("zh2", "zh", "draft", true, t0 + 60_000, false);
  // Russian has an update waiting in review.
  await db.insert(worldPendingEdits).values({ worldId: ids.ru!, createdBy: owner, groupKey: group, schema: versionSchema("ru", true), status: "pending" });
  await db.insert(worldCollaborators).values({ worldId: sourceId, userId: editor, role: "editor", status: "accepted", invitedBy: owner });
});

test("nothing changed in the original: no version is marked", async () => {
  assert.deepEqual(await menuSaysBehind(), []);
  assert.deepEqual(await dialogSaysBehind(), []);
});

test("after an edit to the original, the marked versions are the ones the dialog has changes for", async () => {
  await setSource(sourceSchema(DOCK_EDITED));
  const menu = await menuSaysBehind();
  assert.deepEqual(menu, await dialogSaysBehind());
  // Korean has no record, Indonesian's first publish is in review, zh2 is not the version an update writes to.
  assert.deepEqual(named(menu), ["es", "ru", "zh"]);
});

test("a published version is judged by its held update, as the dialog judges it", async () => {
  // The Russian update was translated from the edited original; the live text is still the old one.
  await db.update(worldPendingEdits).set({ schema: versionSchema("ru", true, DOCK_EDITED) }).where(eq(worldPendingEdits.worldId, ids.ru!));
  let menu = await menuSaysBehind();
  assert.deepEqual(menu, await dialogSaysBehind());
  assert.deepEqual(named(menu), ["es", "zh"]);
  // The other way round: a held update older than the live text marks it again.
  await setVersion("ru", versionSchema("ru", true, DOCK_EDITED));
  await db.update(worldPendingEdits).set({ schema: versionSchema("ru", true) }).where(eq(worldPendingEdits.worldId, ids.ru!));
  menu = await menuSaysBehind();
  assert.deepEqual(menu, await dialogSaysBehind());
  assert.deepEqual(named(menu), ["es", "ru", "zh"]);
});

test("a version that lost a part it was given counts as behind, even with the original unchanged", async () => {
  await setSource(sourceSchema(DOCK));
  assert.deepEqual(await menuSaysBehind(), []);
  // The opening, the main prompt and an interface file: each is one slot, and an update fills it again.
  const noGreeting = versionSchema("zh", true); delete noGreeting.settings.greeting;
  const noPrompt = versionSchema("es", true); noPrompt.settings.systemPrompt = "";
  const noFile = versionSchema("ru", true); noFile.rootComponent.files = {};
  await setVersion("zh", noGreeting);
  await setVersion("es", noPrompt);
  await db.update(worldPendingEdits).set({ schema: noFile }).where(eq(worldPendingEdits.worldId, ids.ru!));
  const menu = await menuSaysBehind();
  assert.deepEqual(menu, await dialogSaysBehind());
  assert.deepEqual(named(menu), ["es", "ru", "zh"]);
  await setVersion("zh", versionSchema("zh", true));
  await setVersion("es", versionSchema("es", true));
  await db.update(worldPendingEdits).set({ schema: versionSchema("ru", true) }).where(eq(worldPendingEdits.worldId, ids.ru!));
  assert.deepEqual(await menuSaysBehind(), []);
});

test("the newer single parts (player name, seats, the interface's name) are read from the outline like the rest", async () => {
  // The original gains the three; each version has its own copy and a record of them: nothing to update.
  const withSlots = (schema: Record<string, any>, names: { player: string; seat: string; root: string }) => ({
    ...schema,
    settings: { ...schema.settings, playerName: names.player, multiplayer: { enabled: true, mode: "story", roles: [{ id: "pilot", name: names.seat }] } },
    rootComponent: { ...schema.rootComponent, name: names.root },
  });
  const source = withSlots(sourceSchema(DOCK), { player: "Captain", seat: "Pilot", root: "Harbor panel" });
  const recordOf = (lang: string) => translationSourceFor({ from: sourceId, lang, parts: partFingerprints(sourceRow, source), untranslated: [] });
  const version = (lang: string) => ({ ...withSlots(versionSchema(lang, false), { player: "船长", seat: "领航员", root: "港口面板" }), translationSource: recordOf(lang) });
  await setSource(source);
  await setVersion("zh", version("zh"));
  await setVersion("es", version("es"));
  await db.update(worldPendingEdits).set({ schema: version("ru") }).where(eq(worldPendingEdits.worldId, ids.ru!));
  for (const k of ["playerName", "multiplayer", "root"]) assert.ok(k in recordOf("zh").parts, `${k} is a part of the original`);
  assert.deepEqual(await dialogSaysBehind(), []);
  assert.deepEqual(await menuSaysBehind(), [], "a version that has all three is not marked");

  // Each version loses one of them: an update fills it again, so each is marked, as the dialog counts it.
  const noPlayer = version("zh"); delete (noPlayer.settings as Record<string, unknown>).playerName;
  const noSeats = version("es"); delete (noSeats.settings as Record<string, unknown>).multiplayer;
  const noRootName = version("ru"); delete (noRootName.rootComponent as Record<string, unknown>).name;
  await setVersion("zh", noPlayer);
  await setVersion("es", noSeats);
  await db.update(worldPendingEdits).set({ schema: noRootName }).where(eq(worldPendingEdits.worldId, ids.ru!));
  const menu = await menuSaysBehind();
  assert.deepEqual(menu, await dialogSaysBehind());
  assert.deepEqual(named(menu), ["es", "ru", "zh"]);

  await setSource(sourceSchema(DOCK));
  await setVersion("zh", versionSchema("zh", true));
  await setVersion("es", versionSchema("es", true));
  await db.update(worldPendingEdits).set({ schema: versionSchema("ru", true) }).where(eq(worldPendingEdits.worldId, ids.ru!));
  assert.deepEqual(await menuSaysBehind(), []);
});

test("a published original is compared as the creator is editing it (its held update)", async () => {
  await db.update(worlds).set({ status: "published", isPublished: true }).where(eq(worlds.id, sourceId));
  await db.insert(worldPendingEdits).values({ worldId: sourceId, createdBy: owner, groupKey: group, schema: sourceSchema(DOCK_EDITED), status: "draft" });
  const menu = await menuSaysBehind();
  assert.deepEqual(menu, await dialogSaysBehind());
  assert.deepEqual(named(menu), ["es", "ru", "zh"]);
});

test("only the creator is told; a card with no group, or someone else's, has nothing marked", async () => {
  assert.deepEqual([...(await versionsBehindOriginal(stranger, group)).behind], []);
  assert.deepEqual([...(await versionsBehindOriginal(editor, group)).behind], []);
  assert.deepEqual(await versionsBehindOriginal(owner, crypto.randomUUID()), { originalId: null, behind: new Set() });
});

test("the Studio list carries each version's state; the plain list and strangers get none of it", async (t) => {
  t.mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const actor = headers.get("x-test-user");
    return actor ? { user: { id: actor, role: "user" }, session: { id: `${actor}-session`, userId: actor, token: "fixture", expiresAt: new Date(Date.now() + 60_000) } } : null;
  });
  const app = new Hono().route("/api/worlds", worldRoutes);
  type Row = { id: string; status: string; pendingEdit?: string | null; updateFrom?: string | null };
  const list = async (worldId: string, actor: string, studio: boolean): Promise<Record<string, Row>> => {
    const res = await app.request(`/api/worlds/${worldId}/language-variants${studio ? "?studio=1" : ""}`, { headers: { "x-test-user": actor } });
    assert.equal(res.status, 200);
    const rows = ((await res.json()) as { data: Row[] }).data;
    return Object.fromEntries(rows.map((r) => [named([r.id])[0] === r.id ? "original" : named([r.id])[0]!, r]));
  };

  // Asked from a translated version, as from the original: the same answer.
  for (const from of [ids.zh!, sourceId]) {
    const rows = await list(from, owner, true);
    assert.deepEqual(Object.keys(rows).sort(), ["es", "id", "ko", "original", "ru", "zh", "zh2"]);
    assert.equal(rows.original!.pendingEdit, "draft", "the original has changes not sent yet");
    assert.equal(rows.es!.pendingEdit, null);
    assert.equal(rows.ru!.pendingEdit, "pending");
    assert.equal(rows.zh!.pendingEdit, null, "a version that is not published has no held update");
    for (const key of ["es", "ru", "zh"]) assert.equal(rows[key]!.updateFrom, sourceId, key);
    for (const key of ["original", "id", "ko", "zh2"]) assert.equal(rows[key]!.updateFrom, null, key);
  }

  const plain = await list(sourceId, owner, false);
  assert.ok(Object.values(plain).every((r) => !("pendingEdit" in r) && !("updateFrom" in r)), "the public list is unchanged");
  const outsider = await list(ids.es!, stranger, true);
  assert.ok(Object.keys(outsider).length > 0 && Object.values(outsider).every((r) => !("pendingEdit" in r) && !("updateFrom" in r)), "no Studio access, no state");
  // Someone the card is shared with sees where each version stands, but updating a translation is the creator's.
  const shared = await list(sourceId, editor, true);
  assert.equal(shared.ru!.pendingEdit, "pending");
  assert.ok(Object.values(shared).every((r) => r.updateFrom === null));
});

test("a card with only one version answers with its own state", async (t) => {
  t.mock.method(auth.api, "getSession", async ({ headers }: { headers: Headers }) => {
    const actor = headers.get("x-test-user");
    return actor ? { user: { id: actor, role: "user" }, session: { id: `${actor}-session`, userId: actor, token: "fixture", expiresAt: new Date(Date.now() + 60_000) } } : null;
  });
  const [solo] = await db.insert(worlds).values({ creatorId: owner, name: "Solo", description: "", language: "en", status: "published", isPublished: true, schema: sourceSchema(DOCK) }).returning();
  await db.insert(worldPendingEdits).values({ worldId: solo!.id, createdBy: owner, groupKey: solo!.id, schema: sourceSchema(DOCK_EDITED), status: "rejected" });
  const res = await new Hono().route("/api/worlds", worldRoutes).request(`/api/worlds/${solo!.id}/language-variants?studio=1`, { headers: { "x-test-user": owner } });
  const { data } = (await res.json()) as { data: Array<{ id: string; pendingEdit: string | null; updateFrom: string | null }> };
  assert.deepEqual(data.map((r) => [r.id, r.pendingEdit, r.updateFrom]), [[solo!.id, "rejected", null]]);
});
