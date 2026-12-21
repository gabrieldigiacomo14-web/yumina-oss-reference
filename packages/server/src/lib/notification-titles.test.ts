import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { db } from "../db/index.js";
import { contentTranslations, user, worlds } from "../db/schema.js";
import {
  loadNotificationTitleMaps,
  localizePayloadTitles,
  pickWorldNames,
  type NotificationWorldRow,
} from "./notification-titles.js";

const row = (over: Partial<NotificationWorldRow> & { id: string }): NotificationWorldRow => ({
  name: over.id,
  language: "zh",
  languageGroupId: "g1",
  isPrimaryVariant: true,
  createdAt: new Date("2026-01-01"),
  ageRating: "all",
  ...over,
});

describe("pickWorldNames", () => {
  it("names a card after its version in the reader's language", () => {
    const zh = row({ id: "zh", name: "转生异世界前的人生审计" });
    const en = row({ id: "en", name: "Life Audit Before Isekai", language: "en" });
    assert.deepEqual(pickWorldNames([zh], [zh, en], "en"), new Map([["zh", "Life Audit Before Isekai"]]));
  });

  it("leaves a card already in the reader's language, a standalone card, or one with no such version", () => {
    const en = row({ id: "en", language: "en" });
    const solo = row({ id: "solo", languageGroupId: null });
    const zhOnly = row({ id: "zh2", languageGroupId: "g2" });
    const es = row({ id: "es2", languageGroupId: "g2", language: "es" });
    assert.equal(pickWorldNames([en, solo, zhOnly], [en, zhOnly, es], "en").size, 0);
  });

  it("never names a card for everyone after an adult version", () => {
    const zh = row({ id: "zh" });
    const adult = row({ id: "en", language: "en", ageRating: "adult", name: "Adult" });
    assert.equal(pickWorldNames([zh], [zh, adult], "en").size, 0);
  });
});

describe("localizePayloadTitles", () => {
  const maps = { threadTitles: new Map([["t1", "Yumina Jam is coming!"]]), worldNames: new Map([["w1", "Life Audit"]]) };

  it("swaps the quoted thread title and card name", () => {
    assert.deepEqual(
      localizePayloadTitles({ threadId: "t1", threadTitle: "Yumina 第一届创作大赛", postId: "p" }, maps),
      { threadId: "t1", threadTitle: "Yumina Jam is coming!", postId: "p" },
    );
    assert.deepEqual(
      localizePayloadTitles({ worldId: "w1", worldName: "人生审计", likerName: "Eric" }, maps),
      { worldId: "w1", worldName: "Life Audit", likerName: "Eric" },
    );
  });

  it("keeps the payload as written when nothing is known", () => {
    const payload = { threadId: "t9", threadTitle: "原标题" };
    assert.equal(localizePayloadTitles(payload, maps), payload);
    assert.deepEqual(localizePayloadTitles({ worldId: "w1" }, maps), { worldId: "w1" }, "adds no name the notification never had");
  });
});

describe("loadNotificationTitleMaps", () => {
  const viewer = "notif-title-viewer";
  const author = "notif-title-author";
  const threadId = "notif-title-thread";
  const ids = { zh: "", en: "", draft: "", hidden: "" };

  before(async () => {
    await db.insert(user).values([
      { id: viewer, name: "Viewer", email: `${viewer}@test.invalid` },
      { id: author, name: "Author", email: `${author}@test.invalid` },
    ]);
    await db.insert(contentTranslations).values([
      { sourceType: "thread", sourceId: threadId, targetLang: "en", translatedTitle: "Yumina's first Jam is coming!", translatedContent: "Body" },
      { sourceType: "post", sourceId: threadId, targetLang: "es", translatedTitle: "Not this one", translatedContent: "x" },
    ]);
    const base = { creatorId: author, languageGroupId: "notif-group", schema: {} as Record<string, unknown> };
    const inserted = await db.insert(worlds).values([
      { ...base, name: "转生异世界前的人生审计", language: "zh", status: "published", isPublished: true },
      { ...base, name: "Life Audit Before Isekai", language: "en", status: "published", isPublished: true, isPrimaryVariant: true },
      { ...base, creatorId: author, languageGroupId: "notif-group-2", name: "草稿卡", language: "zh", status: "published", isPublished: true },
      { ...base, languageGroupId: "notif-group-2", name: "Draft only", language: "en", status: "draft", isPublished: false },
    ]).returning();
    [ids.zh, ids.en, ids.hidden, ids.draft] = inserted.map((r) => r.id) as [string, string, string, string];
  });

  async function load(lang: string | null) {
    const worldRows = await db.select({
      id: worlds.id, name: worlds.name, language: worlds.language, languageGroupId: worlds.languageGroupId,
      isPrimaryVariant: worlds.isPrimaryVariant, createdAt: worlds.createdAt, ageRating: worlds.ageRating,
    }).from(worlds);
    return loadNotificationTitleMaps({
      own: db,
      pub: db,
      viewerId: viewer,
      lang,
      payloads: [
        { threadId, threadTitle: "Yumina 第一届创作大赛 Yumina Jam 就要来啦！" },
        { worldId: ids.zh, worldName: "转生异世界前的人生审计" },
        { worldId: ids.hidden, worldName: "草稿卡" },
      ],
      worldsById: new Map(worldRows.map((r) => [r.id, r])),
    });
  }

  it("reads the thread's translated title and the English version's name", async () => {
    const maps = await load("en-US");
    assert.equal(maps.threadTitles.get(threadId), "Yumina's first Jam is coming!");
    assert.equal(maps.worldNames.get(ids.zh), "Life Audit Before Isekai");
    assert.equal(maps.worldNames.has(ids.hidden), false, "another author's unpublished version is not shown");
  });

  it("does nothing without a reader language or in the language it was written in", async () => {
    for (const lang of [null, "xx"]) {
      const maps = await load(lang);
      assert.equal(maps.threadTitles.size + maps.worldNames.size, 0);
    }
    const zh = await load("zh");
    assert.equal(zh.threadTitles.size + zh.worldNames.size, 0);
  });
});
