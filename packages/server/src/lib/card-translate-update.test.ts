import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { creditWallets, user, worlds } from "../db/schema.js";
import { env } from "./env.js";
import { getTranslateJob, quoteAllTranslations, quoteTranslation, startAllTranslations, startTranslateJob, TranslateJobError, versionsBehindOriginal, type TranslateJob } from "./card-translate-job.js";
import { partFingerprints, translationSourceFor, TRANSLATION_SOURCE_VERSION } from "./card-translate-parts.js";

// Updating language versions with only what changed: the price, the nothing-changed case, the update itself and
// every language at once. The model is a stand-in answering on the OpenRouter address (every English word -> 中).

(env as { YUMINA_OPENROUTER_KEY: string }).YUMINA_OPENROUTER_KEY = "test-key";
const sent: string[] = [];
const isolatedFetch = globalThis.fetch;
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://openrouter.ai/")) return isolatedFetch(input, init);
  const body = JSON.parse(String(init?.body)) as { messages: Array<{ role: string; content: string }> };
  const system = body.messages.find((m) => m.role === "system")?.content ?? "";
  const userText = body.messages.find((m) => m.role === "user")?.content ?? "";
  sent.push(userText);
  const zh = (s: string) => s.split(/(⟦[^⟧]*⟧|\{\{[^}]*\}\}|\[[^\]]*\])/).map((p, i) => (i % 2 ? p : p.replace(/[A-Za-z']+/g, "中"))).join("");
  const map = (v: unknown): unknown => (typeof v === "string" ? zh(v) : Array.isArray(v) ? v.map(map) : v);
  const content = system.startsWith("You build a translation glossary")
    ? JSON.stringify({ terms: {} })
    : JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(userText.slice(userText.indexOf("{"), userText.lastIndexOf("}") + 1)) as Record<string, unknown>).map(([k, v]) => [k, map(v)])));
  // Slow enough that languages started together overlap. Priced by what was sent, so a smaller update costs less.
  await new Promise((r) => setTimeout(r, 300));
  const cost = userText.length * 2e-6;
  return new Response(JSON.stringify({ id: "fake", choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 10, cost } }), { status: 200, headers: { "Content-Type": "application/json" } });
}) as typeof fetch;

const p = `ctu-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`;
const group = crypto.randomUUID();
const long = "The lighthouse keeper writes every ship's name in a ledger that nobody else may read. ".repeat(150);
const entry = (id: string, name: string, content: string) => ({ id, name, content, role: "lore", keywords: [], conditions: [], conditionLogic: "all", enabled: true, alwaysSend: false, position: 0, section: "system-presets" });
const sourceSchema = (dock: string) => ({
  entries: [entry("mara", "Mara", "Mara is the harbor pilot."), entry("dock", "Dock", dock), entry("keeper", "Keeper", long)],
  variables: [], rules: [], settings: {},
});
const sourceRow = { name: "The Harbor", description: "A port town at dusk.", extendedDescription: null, announcement: null };
let sourceId = "";
const versionIds: Record<string, string> = {};

/** A version made from the original as it was, with a record of it (or none: made before records existed). */
async function addVersion(lang: string, recorded: boolean, at: number) {
  const schema: Record<string, any> = {
    entries: [entry("mara", "玛拉", "玛拉是港口的领航员。（手改）"), entry("dock", "码头", "码头上总有渔网。"), entry("keeper", "守塔人", "守塔人把每艘船的名字写进账本。")],
    variables: [], rules: [], settings: {},
  };
  if (recorded) schema.translationSource = translationSourceFor({ from: sourceId, lang, parts: partFingerprints(sourceRow, sourceSchema("The dock is always covered in nets.")), untranslated: [] });
  const [row] = await db.insert(worlds).values({ creatorId: owner, name: `港口 ${lang}`, description: "黄昏时分的港口小镇。", language: lang, languageGroupId: group, status: "draft", schema, createdAt: new Date(at) }).returning();
  versionIds[lang] = row!.id;
}
const balance = async () => Number((await db.select({ b: creditWallets.balance }).from(creditWallets).where(eq(creditWallets.userId, owner)))[0]!.b);
async function finished(jobId: string): Promise<TranslateJob> {
  for (let i = 0; i < 300; i++) {
    const job = await getTranslateJob(owner, jobId);
    if (job && (job.status === "succeeded" || job.status === "failed")) return job;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`job ${jobId} did not finish`);
}

before(async () => {
  await db.insert(user).values({ id: owner, name: "Translator", email: `${owner}@test.invalid` });
  await db.insert(creditWallets).values({ userId: owner, balance: 100000, plan: "free", periodStart: new Date(), periodEnd: new Date(Date.now() + 30 * 86400000) });
  const [src] = await db.insert(worlds).values({ creatorId: owner, ...sourceRow, language: "en", languageGroupId: group, status: "draft", schema: sourceSchema("The dock is always covered in nets."), createdAt: new Date(Date.now() - 100_000) }).returning();
  sourceId = src!.id;
  await addVersion("zh", true, Date.now() - 90_000);
  await addVersion("es", true, Date.now() - 80_000);
  await addVersion("ko", false, Date.now() - 70_000);
  await addVersion("id", true, Date.now() - 60_000);
});

test("nothing changed: no price, no job, no charge", async () => {
  const q = await quoteTranslation(owner, sourceId, "es");
  assert.equal(q.mode, "changes");
  assert.equal(q.changes?.total, 0);
  assert.equal(q.quoteMushies, 0);
  const before = await balance();
  await assert.rejects(startTranslateJob(owner, sourceId, "es", { update: true }), (e: unknown) => e instanceof TranslateJobError && e.code === "nothing_changed");
  assert.equal(await balance(), before);
});

test("after editing one entry, the price counts only that entry", async () => {
  await db.update(worlds).set({ schema: sourceSchema("The dock is covered in nets and gulls.") }).where(eq(worlds.id, sourceId));
  const changed = await quoteTranslation(owner, sourceId, "zh");
  const whole = await quoteTranslation(owner, sourceId, "ko");
  assert.equal(changed.mode, "changes");
  assert.deepEqual(changed.changes, { total: 1, changed: 1, added: 0, removed: 0 });
  // The edited entry, plus what the glossary call reads besides it (title and description).
  assert.equal(changed.chars.prose, "Dock".length + "The dock is covered in nets and gulls.".length + sourceRow.name.length + sourceRow.description.length);
  assert.equal(whole.mode, "full", "a version with no record is translated whole, once");
  assert.ok(whole.chars.prose > 3000);
  assert.ok(changed.quoteMushies < whole.quoteMushies && changed.estimateMushies < whole.estimateMushies);
});

test("the update translates the edited entry and keeps the rest, hand edits included", async () => {
  sent.length = 0;
  const before = await balance();
  const job = await finished((await startTranslateJob(owner, sourceId, "zh", { update: true })).id);
  assert.equal(job.status, "succeeded", job.error);
  assert.ok(!sent.join("\n").includes("lighthouse") && !sent.join("\n").includes("harbor pilot"), "only the edited entry went to the model");
  const [row] = await db.select().from(worlds).where(eq(worlds.id, versionIds.zh!));
  const entries = (row!.schema as any).entries;
  assert.equal(entries[0].content, "玛拉是港口的领航员。（手改）");
  assert.equal(entries[2].content, "守塔人把每艘船的名字写进账本。");
  assert.ok(!/[A-Za-z]/.test(entries[1].content), "the edited entry is translated");
  assert.equal(row!.name, "港口 zh", "the title did not change in the original");
  assert.ok((job.chargedMushies ?? 0) > 0 && (job.chargedMushies ?? 0) <= job.quoteMushies);
  assert.equal(Math.round((before - (await balance())) * 1000), Math.round((job.chargedMushies ?? 0) * 1000), "charged the real cost, the rest of the hold came back");
  // Its record now matches the original: a second update has nothing to do.
  assert.equal((await quoteTranslation(owner, sourceId, "zh")).changes?.total, 0);
});

test("all languages at once: each with its own count and price, two run and the rest wait", async () => {
  const all = await quoteAllTranslations(owner, sourceId);
  const by = Object.fromEntries(all.items.map((q) => [q.targetLang, q]));
  assert.deepEqual(Object.keys(by).sort(), ["es", "id", "ko", "zh"]);
  assert.equal(by.zh!.changes?.total, 0);
  assert.equal(by.id!.changes?.total, 1);
  assert.equal(by.es!.changes?.total, 1, "es was made before the dock edit too");
  assert.equal(by.ko!.mode, "full");
  assert.equal(all.totalQuote, by.id!.quoteMushies + by.es!.quoteMushies + by.ko!.quoteMushies);
  assert.equal(all.maxRunning, 2);

  const { jobs, skipped } = await startAllTranslations(owner, sourceId);
  assert.deepEqual(skipped, [{ targetLang: "zh", reason: "nothing_changed" }]);
  assert.equal(jobs.length, 3);
  assert.equal(jobs.filter((j) => j.status === "queued").length, 1, "the third waits for a slot");
  const done = await Promise.all(jobs.map((j) => finished(j.id)));
  assert.deepEqual(done.map((j) => j.status), ["succeeded", "succeeded", "succeeded"]);
  const ko = (await db.select().from(worlds).where(eq(worlds.id, versionIds.ko!)))[0]!;
  assert.ok((ko.schema as any).translationSource, "the version translated whole now has a record");
  assert.equal((await quoteAllTranslations(owner, sourceId)).totalQuote, 0, "everything is up to date");
});

test("a keywords-only change has a price, and an update with nothing to translate never calls the model", async () => {
  const base = sourceSchema("The dock is covered in nets and gulls.");
  base.entries[0] = { ...base.entries[0]!, keywords: ["pilot", "harbor"] } as any;
  await db.update(worlds).set({ schema: base }).where(eq(worlds.id, sourceId));
  const kw = await quoteTranslation(owner, sourceId, "zh");
  assert.deepEqual(kw.changes, { total: 1, changed: 1, added: 0, removed: 0 });
  assert.ok(kw.chars.prose >= "pilotharbor".length && kw.quoteMushies > 0, "keywords go to the model, so they are priced");

  // Only a removal: nothing to translate, so nothing held and no model call.
  const removed = sourceSchema("The dock is covered in nets and gulls.");
  removed.entries = removed.entries.slice(0, 2);
  await db.update(worlds).set({ schema: removed }).where(eq(worlds.id, sourceId));
  const q = await quoteTranslation(owner, sourceId, "zh");
  assert.deepEqual(q.changes, { total: 1, changed: 0, added: 0, removed: 1 });
  assert.equal(q.quoteMushies, 0);
  sent.length = 0;
  const before = await balance();
  const job = await finished((await startTranslateJob(owner, sourceId, "zh", { update: true })).id);
  assert.equal(job.status, "succeeded", job.error);
  assert.equal(sent.length, 0, "no model call");
  assert.equal(job.chargedMushies ?? 0, 0);
  assert.equal(await balance(), before);
  const zh = (await db.select().from(worlds).where(eq(worlds.id, versionIds.zh!)))[0]!;
  assert.deepEqual((zh.schema as any).entries.map((e: any) => e.id), ["mara", "dock"]);
});

test("a queued job whose original changed after the quote does no work and is refunded", async () => {
  const quoted = sourceSchema("The dock smells of tar.");
  quoted.entries = quoted.entries.slice(0, 2);
  await db.update(worlds).set({ schema: quoted }).where(eq(worlds.id, sourceId));
  const before = await balance();
  const { jobs } = await startAllTranslations(owner, sourceId);
  const queued = jobs.filter((j) => j.status === "queued").map((j) => j.id);
  assert.ok(queued.length >= 1, "some languages wait for a slot");
  // The creator keeps writing while they wait: a much longer entry than the one quoted.
  const edited = sourceSchema(long);
  edited.entries = edited.entries.slice(0, 2);
  await db.update(worlds).set({ schema: edited }).where(eq(worlds.id, sourceId));
  const done = await Promise.all(jobs.map((j) => finished(j.id)));
  for (const j of done.filter((j) => queued.includes(j.id))) {
    assert.equal(j.status, "failed");
    assert.equal(j.error, "source_changed");
  }
  for (const j of done) assert.ok(j.status === "succeeded" || j.error === "source_changed", j.error);
  for (const j of done.filter((j) => j.status === "failed")) assert.equal(j.chargedMushies ?? 0, 0);
  // Only the jobs that did their quoted work paid, each at most its quote; every other hold came back.
  const paid = done.filter((j) => j.status === "succeeded").reduce((n, j) => { assert.ok((j.chargedMushies ?? 0) <= j.quoteMushies); return n + (j.chargedMushies ?? 0); }, 0);
  assert.equal(Math.round((before - (await balance())) * 1000), Math.round(paid * 1000));
  // The longer entry is still waiting for the next update, which quotes it afresh.
  assert.ok((await quoteAllTranslations(owner, sourceId)).items.every((q) => (q.changes?.total ?? 1) > 0));
});

test("a version recorded before every field was translated: marked once, one update fills exactly what is missing, then it is current", async () => {
  // The original has a behaviour, a player name and a rule that writes a sentence: none of them was translated,
  // or recorded, when this version was made. Its entries were, and one was edited by hand since.
  const group2 = crypto.randomUUID();
  const reaction = (name: string, elseMessage: string) => ({ id: "bell", name, elseMessage, when: { eventType: "turn:end" }, then: [], conditions: [], conditionLogic: "all", priority: 0, enabled: true });
  const rule = (name: string, value: string) => ({ id: "enter", name, trigger: { type: "manual" }, conditions: [], conditionLogic: "all", priority: 0, enabled: true, actions: [{ type: "modify-variable", variableId: "log", operation: "set", value }] });
  const NOTE = "The player has entered the cellar tonight and cannot leave before dawn.";
  const original = {
    entries: [entry("mara", "Mara", "Mara is the harbor pilot."), entry("keeper", "Keeper", long)],
    variables: [{ id: "log", name: "Log", type: "string", defaultValue: "" }],
    rules: [rule("Enter the cellar", NOTE)],
    reactions: [reaction("The bell rings", "The bell cannot ring yet.")],
    settings: { playerName: "Captain" },
  };
  const [src] = await db.insert(worlds).values({ creatorId: owner, ...sourceRow, language: "en", languageGroupId: group2, status: "draft", schema: original, createdAt: new Date(Date.now() - 50_000) }).returning();
  const all = partFingerprints(sourceRow, original);
  const oldKinds = Object.fromEntries(Object.entries(all).filter(([k]) => /^(title|description|extended|announcement|entry[:#]|var[:#]|rule[:#])/.test(k)));
  const { v: _v, ...oldRecord } = translationSourceFor({ from: src!.id, lang: "zh", parts: oldKinds, untranslated: [] });
  const [version] = await db.insert(worlds).values({
    creatorId: owner, name: "港口", description: "黄昏时分的港口小镇。", language: "zh", languageGroupId: group2, status: "draft", createdAt: new Date(Date.now() - 40_000),
    schema: {
      entries: [entry("mara", "玛拉", "玛拉是港口的领航员。（手改）"), entry("keeper", "守塔人", "守塔人把每艘船的名字写进账本。")],
      variables: [{ id: "log", name: "记录", type: "string", defaultValue: "" }],
      rules: [rule("走进地窖", NOTE)],
      reactions: original.reactions,
      settings: { playerName: "Captain" },
      translationSource: oldRecord,
    },
  }).returning();

  // The menu marks it, for the same three parts the dialog counts and prices.
  const before = await quoteTranslation(owner, src!.id, "zh");
  assert.equal(before.mode, "changes");
  assert.deepEqual(before.changes, { total: 3, changed: 1, added: 2, removed: 0 }, "the rule that still carries the original's sentence, the behaviour and the player name");
  assert.deepEqual([...(await versionsBehindOriginal(owner, group2)).behind], [version!.id]);

  sent.length = 0;
  const job = await finished((await startTranslateJob(owner, src!.id, "zh", { update: true })).id);
  assert.equal(job.status, "succeeded", job.error);
  const asked = sent.join("\n");
  assert.ok(!asked.includes("lighthouse") && !asked.includes("harbor pilot"), "the entries were fine: not sent, not paid for");
  assert.ok(asked.includes("The bell cannot ring yet.") && asked.includes(NOTE), "the missing texts were sent");

  const [row] = await db.select().from(worlds).where(eq(worlds.id, version!.id));
  const s = row!.schema as Record<string, any>;
  assert.equal(s.entries[0].content, "玛拉是港口的领航员。（手改）", "the hand edit is kept");
  assert.ok(!/[A-Za-z]/.test(s.reactions[0].name + s.reactions[0].elseMessage), "the behaviour is translated");
  assert.ok(!/[A-Za-z]/.test(s.rules[0].actions[0].value), "the sentence the rule writes is translated");
  assert.ok(!/[A-Za-z]/.test(s.settings.playerName));
  assert.equal(s.translationSource.v, TRANSLATION_SOURCE_VERSION);

  // Pressing update did its work: no mark, nothing to count, and a second press is refused without a charge.
  assert.deepEqual([...(await versionsBehindOriginal(owner, group2)).behind], []);
  assert.equal((await quoteTranslation(owner, src!.id, "zh")).changes?.total, 0);
  await assert.rejects(startTranslateJob(owner, src!.id, "zh", { update: true }), (e: unknown) => e instanceof TranslateJobError && e.code === "nothing_changed");
});
