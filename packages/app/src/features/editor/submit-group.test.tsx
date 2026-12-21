import assert from "node:assert/strict";
import test, { after } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, createElement, type ReactElement } from "react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import type { GroupVariant, PublishGroupVariant } from "./submit-group-types";

const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost", pretendToBeVisual: true });
const globals = {
  window: dom.window, document: dom.window.document, navigator: dom.window.navigator, location: dom.window.location,
  localStorage: dom.window.localStorage, HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement, Element: dom.window.Element,
  Node: dom.window.Node, CustomEvent: dom.window.CustomEvent, MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle, requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window), IS_REACT_ACT_ENVIRONMENT: true,
};
const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
const { createRoot } = await import("react-dom/client");
const vite = await createServer({
  configFile: false, root: fileURLToPath(new URL("../../..", import.meta.url)), appType: "custom", logLevel: "silent",
  resolve: { alias: { "@": fileURLToPath(new URL("../..", import.meta.url)) } },
  esbuild: { jsx: "automatic" }, server: { middlewareMode: true },
});
const { GroupPublishChoice, GroupSubmitChoice, GroupSubmitResultList, GroupUnpublishChoice, useDraftVersions } = await vite.ssrLoadModule("/src/features/editor/submit-group.tsx") as typeof import("./submit-group");
const { useEditorStore } = await vite.ssrLoadModule("/src/stores/editor.ts") as typeof import("@/stores/editor");
const i18n = createInstance();
await i18n.init({ lng: "zh", resources: { zh: { editor: JSON.parse(readFileSync(new URL("../../locales/zh/editor.json", import.meta.url), "utf8")) } }, interpolation: { escapeValue: false } });
const realFetch = globalThis.fetch;
after(async () => {
  useEditorStore.getState().stopAutosave();
  globalThis.fetch = realFetch;
  await vite.close();
  dom.window.close();
  for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
});

async function render(element: ReactElement, run: () => Promise<void>) {
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await act(async () => root.render(createElement(I18nextProvider, { i18n }, element)));
    await run();
  } finally {
    await act(async () => root.unmount());
    await act(async () => { await new Promise<void>((resolve) => setTimeout(resolve, 0)); });
  }
}

const v = (worldId: string, language: string, state: GroupVariant["state"]): GroupVariant => ({
  worldId, name: `Card ${worldId}`, language, variantLabel: null, isPrimaryVariant: true, state, reasons: [], note: null,
});
const group = [v("zh1", "zh", "held"), v("en1", "en", "held"), v("ja1", "ja", "no_changes"), v("es1", "es", "not_published")];

test("the choice names the languages going along and the ones that cannot go", async () => {
  const picked: boolean[] = [];
  await render(createElement(GroupSubmitChoice, { variants: group, currentId: "zh1", together: true, onTogether: (next: boolean) => picked.push(next) }), async () => {
    const text = dom.window.document.body.textContent ?? "";
    assert.match(text, /其他语言一起提交/);
    assert.match(text, /English/);
    assert.doesNotMatch(text, /日本語/, "a language with nothing new is not listed");
    assert.match(text, /还没发布，这里不会提交：Español/);
    const box = dom.window.document.querySelector<HTMLButtonElement>('button[role="checkbox"]')!;
    assert.equal(box.getAttribute("data-state"), "checked", "ticked by default");
    await act(async () => box.click());
    assert.deepEqual(picked, [false]);
  });
});

test("with nothing else to send and no translation behind, nothing is shown", async () => {
  await render(createElement(GroupSubmitChoice, { variants: [v("zh1", "zh", "held"), v("ja1", "ja", "no_changes")], currentId: "zh1", together: true, onTogether: () => {} }), async () => {
    assert.equal(dom.window.document.querySelector('button[role="checkbox"]'), null);
    assert.equal(dom.window.document.body.textContent ?? "", "");
  });
});

test("translations behind the card are one button with their count", async () => {
  globalThis.fetch = (async () => new Response(JSON.stringify({ data: { items: [
    { targetLang: "en", updatable: true, mode: "changes", changes: { total: 3 } },
    { targetLang: "ja", updatable: true, mode: "full" },
    { targetLang: "es", updatable: true, mode: "changes", changes: { total: 0 } },
    { targetLang: "ko", updatable: false },
  ] } }), { status: 200 })) as typeof fetch;
  let asked = 0;
  await render(createElement(GroupSubmitChoice, { variants: group, currentId: "zh1", together: true, onTogether: () => {}, onUpdateTranslations: () => { asked++; } }), async () => {
    await act(async () => { await new Promise<void>((resolve) => setTimeout(resolve, 0)); });
    const button = [...dom.window.document.querySelectorAll("button")].find((b) => /更新翻译/.test(b.textContent ?? ""));
    assert.ok(button, "the update button is there");
    assert.equal(button!.textContent, "更新翻译（2）");
    await act(async () => button!.click());
    assert.equal(asked, 1);
  });
  globalThis.fetch = realFetch;
});

test("each language's result is listed", async () => {
  await render(createElement(GroupSubmitResultList, { results: [
    { worldId: "zh1", name: "A", language: "zh", variantLabel: null, outcome: "submitted" },
    { worldId: "en1", name: "B", language: "en", variantLabel: null, outcome: "failed", code: "BANNED" },
  ] }), async () => {
    const text = dom.window.document.body.textContent ?? "";
    assert.match(text, /中文已提交审核/);
    assert.match(text, /English没提交上，再试一次/);
  });
});

test("the store sends the picked languages and each one's notice, emptied titles as no notice", async () => {
  const calls: Array<{ url: string; body: unknown }> = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    return new Response(JSON.stringify({ data: { results: [{ worldId: "zh1", outcome: "submitted" }], pendingEdit: null } }), { status: 200 });
  }) as typeof fetch;
  useEditorStore.setState({ serverWorldId: "zh1", isDirty: false, refreshWorldSchema: async () => true, loadVariants: async () => {} } as never);
  const results = await useEditorStore.getState().submitPendingEditGroup({
    worldIds: ["zh1", "en1"],
    notes: { zh1: { title: " 新的一章 ", content: "", isMajor: true }, en1: { title: "  ", content: "x", isMajor: true } },
  });
  assert.deepEqual(results, [{ worldId: "zh1", outcome: "submitted" }]);
  const submit = calls.find((c) => c.url.endsWith("/api/worlds/zh1/pending/submit-group"));
  assert.ok(submit, "posts to the group submit");
  assert.deepEqual(submit!.body, {
    worldIds: ["zh1", "en1"],
    notes: { zh1: { title: "新的一章", content: null, isMajor: true }, en1: null },
  });
});

const pv = (worldId: string, language: string, status: string, extra: Partial<PublishGroupVariant> = {}): PublishGroupVariant => ({
  worldId, name: `Card ${worldId}`, language, variantLabel: null, isPrimaryVariant: true, status, issue: null, behind: false, ...extra,
});
const publishGroup = [
  pv("zh1", "zh", "draft"),
  pv("en1", "en", "unpublished"),
  pv("ja1", "ja", "draft", { behind: true }),
  pv("ko1", "ko", "draft", { issue: "COVER_REQUIRED" }),
  pv("es1", "es", "pending_review"),
  pv("ru1", "ru", "published"),
];

test("publishing lists every version, this one first, each with its language tag", async () => {
  const { publishChoices, versionTags } = await vite.ssrLoadModule("/src/features/editor/submit-group-types.ts") as typeof import("./submit-group-types");
  const group = [...publishGroup, pv("zh2", "zh", "draft", { isPrimaryVariant: false })];
  const split = publishChoices(group, "en1");
  assert.deepEqual(split.list.map((v) => v.worldId), ["en1", "zh1", "zh2", "ja1", "ko1", "es1", "ru1"], "the open one first, each language together");
  assert.deepEqual(split.ticked, ["en1", "zh1", "zh2"], "a stale translation and a blocked one start unticked");
  const tags = versionTags(group, (n) => `版本 ${n}`);
  assert.equal(tags.get("zh1"), "中文");
  assert.equal(tags.get("zh2"), "中文 · 版本 2");
  assert.equal(versionTags([pv("a", "zh", "draft"), pv("b", "zh", "draft", { variantLabel: "精简版" })], String).get("b"), "中文 · 精简版");
  const picks: string[][] = [];
  await render(createElement(GroupPublishChoice, { variants: group, currentId: "en1", picked: split.ticked, onPicked: (ids: string[]) => picks.push(ids) }), async () => {
    const text = dom.window.document.body.textContent ?? "";
    assert.doesNotMatch(text, /其他语言/, "no switch for the other languages");
    assert.match(text, /Card en1English/);
    assert.match(text, /Card zh2中文 · 版本 2/);
    assert.match(text, /Card ja1待更新日本語/);
    assert.match(text, /Card ko1缺封面한국어/);
    assert.match(text, /Card es1已在审核中Español/);
    assert.match(text, /Card ru1已上线Русский/);
    const boxes = [...dom.window.document.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]')];
    assert.deepEqual(boxes.map((b) => b.getAttribute("data-state")), ["checked", "checked", "checked", "unchecked", "unchecked", "unchecked", "unchecked"]);
    assert.deepEqual(boxes.map((b) => b.disabled), [false, false, false, false, true, true, true]);
    await act(async () => boxes[0]!.click());
    assert.deepEqual(picks.at(-1), ["zh1", "zh2"], "this version can be left out");
    await act(async () => boxes[3]!.click());
    assert.deepEqual(picks.at(-1), ["en1", "zh1", "zh2", "ja1"]);
  });
  await render(createElement(GroupPublishChoice, { variants: group, currentId: "en1", picked: ["zh1"], onPicked: (ids: string[]) => picks.push(ids) }), async () => {
    const boxes = [...dom.window.document.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]')];
    assert.equal(boxes[1]!.disabled, true, "the last ticked version stays ticked");
  });
});

test("one version alone shows no list", async () => {
  await render(createElement(GroupPublishChoice, { variants: [pv("zh1", "zh", "draft")], currentId: "zh1", picked: ["zh1"], onPicked: () => {} }), async () => {
    assert.equal(dom.window.document.querySelector('button[role="checkbox"]'), null);
  });
});

test("the request goes through the open card when ticked, otherwise the first ticked one", async () => {
  const { statusRequestFor } = await vite.ssrLoadModule("/src/features/editor/submit-group-types.ts") as typeof import("./submit-group-types");
  assert.deepEqual(statusRequestFor(["zh1", "en1"], "en1"), { anchorId: "en1", worldIds: ["zh1"] });
  assert.deepEqual(statusRequestFor(["zh1", "ja1"], "en1"), { anchorId: "zh1", worldIds: ["ja1"] });
  assert.equal(statusRequestFor([], "en1"), null);
});

test("taking down lists every version, the live ones ticked", async () => {
  const { unpublishChoices } = await vite.ssrLoadModule("/src/features/editor/submit-group-types.ts") as typeof import("./submit-group-types");
  const group = [pv("zh1", "zh", "published"), pv("en1", "en", "published"), pv("ja1", "ja", "draft"), pv("ko1", "ko", "published")];
  const split = unpublishChoices(group, "zh1");
  assert.deepEqual(split.ticked, ["zh1", "en1", "ko1"]);
  const picks: string[][] = [];
  await render(createElement(GroupUnpublishChoice, { variants: group, currentId: "zh1", picked: split.ticked, onPicked: (ids: string[]) => picks.push(ids) }), async () => {
    const text = dom.window.document.body.textContent ?? "";
    assert.doesNotMatch(text, /其他语言/);
    assert.match(text, /Card ja1没在线上日本語/);
    const boxes = [...dom.window.document.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]')];
    assert.deepEqual(boxes.map((b) => b.getAttribute("data-state")), ["checked", "checked", "unchecked", "checked"]);
    assert.equal(boxes[2]!.disabled, true);
    await act(async () => boxes[1]!.click());
    assert.deepEqual(picks.at(-1), ["zh1", "ko1"]);
  });
});

test("a language refused by a check names the check in its result", async () => {
  await render(createElement(GroupSubmitResultList, { results: [
    { worldId: "en1", name: "B", language: "en", variantLabel: null, outcome: "failed", code: "COVER_REQUIRED" },
    { worldId: "ja1", name: "C", language: "ja", variantLabel: null, outcome: "unpublished" },
  ] }), async () => {
    const text = dom.window.document.body.textContent ?? "";
    assert.match(text, /English缺封面/);
    assert.match(text, /日本語已下架/);
  });
});

test("every locale has the version words", () => {
  const read = (locale: string) => JSON.parse(readFileSync(new URL(`../../locales/${locale}/editor.json`, import.meta.url), "utf8")).submitGroup;
  for (const locale of ["en", "zh", "zh-Hant", "ja", "ko", "es", "ru", "id"]) {
    const g = read(locale);
    const count = g.versionCount ?? g.versionCount_other;
    assert.match(count ?? "", /\{\{count\}\}/, `${locale}: versionCount`);
    assert.match(g.versionNumber ?? "", /\{\{n\}\}/, `${locale}: versionNumber`);
    for (const code of ["LANGUAGE_REQUIRED", "NAME_REQUIRED", "COVER_REQUIRED", "COVER_ART_REQUIRED", "GAME_PATH_NOT_ALLOWED", "REMIX_SOURCE_NOT_PUBLIC", "REMIX_NOT_ALLOWED", "other"]) {
      assert.ok(g.issue?.[code]?.trim(), `${locale}: issue.${code}`);
    }
    assert.ok(g.outcome.unpublished?.trim() && g.outcome.not_live?.trim(), `${locale}: outcomes`);
  }
});

test("updating a live card: the versions never live are offered, the ready ones ticked", async () => {
  const { draftChoices } = await vite.ssrLoadModule("/src/features/editor/submit-group-types.ts") as typeof import("./submit-group-types");
  const p = (worldId: string, language: string, status: string, extra: Partial<PublishGroupVariant> = {}): PublishGroupVariant =>
    ({ worldId, name: `Card ${worldId}`, language, variantLabel: null, isPrimaryVariant: true, status, issue: null, behind: false, ...extra });
  const split = draftChoices([
    p("zh1", "zh", "published"), p("en1", "en", "draft"), p("ko1", "ko", "unpublished", { behind: true }),
    p("ja1", "ja", "draft", { issue: "COVER_REQUIRED" }), p("es1", "es", "pending_review"), p("id1", "id", "published"),
  ], "zh1");
  assert.deepEqual(split.drafts.map((v) => v.worldId), ["en1", "ko1", "ja1"], "live and in-review versions are not offered");
  assert.deepEqual(split.ticked, ["en1"], "a translation that is behind, or one failing a check, starts unticked");
  assert.equal(split.canPick(split.drafts[2]!), false);
});

test("the update's choice lists the versions never live and sends the ticked ones with the live card's settings", async () => {
  const requests: Array<{ url: string; body: unknown }> = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    requests.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.endsWith("/publish-group")) {
      return new Response(JSON.stringify({ data: { variants: [
        { worldId: "zh1", name: "问道", language: "zh", variantLabel: null, isPrimaryVariant: true, status: "published", issue: null, behind: false },
        { worldId: "en1", name: "The Way", language: "en", variantLabel: null, isPrimaryVariant: true, status: "draft", issue: null, behind: false },
        { worldId: "ko1", name: "도", language: "ko", variantLabel: null, isPrimaryVariant: true, status: "draft", issue: null, behind: false },
      ] } }), { status: 200 });
    }
    return new Response(JSON.stringify({ results: [
      { worldId: "en1", name: "The Way", language: "en", variantLabel: null, outcome: "submitted" },
      { worldId: "ko1", name: "도", language: "ko", variantLabel: null, outcome: "submitted" },
    ] }), { status: 200 });
  }) as typeof fetch;
  let drafts: ReturnType<typeof useDraftVersions> = null;
  const Harness = () => {
    drafts = useDraftVersions("zh1", true);
    return createElement(GroupSubmitChoice, { variants: [v("zh1", "zh", "held"), v("en1", "en", "not_published"), v("ko1", "ko", "not_published")], currentId: "zh1", together: true, onTogether: () => {}, drafts });
  };
  await render(createElement(Harness), async () => {
    await act(async () => { await new Promise<void>((resolve) => setTimeout(resolve, 0)); });
    const text = dom.window.document.body.textContent ?? "";
    assert.match(text, /一起发布还没上线的语言/);
    assert.doesNotMatch(text, /这里不会提交/, "the old line saying they won't go is gone");
    const boxes = [...dom.window.document.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]')];
    assert.deepEqual(boxes.map((b) => b.getAttribute("data-state")), ["checked", "checked"]);
    await act(async () => boxes[1]!.click());
    assert.deepEqual(drafts!.picked, ["en1"]);
    let results: unknown;
    await act(async () => { results = await drafts!.send(); });
    const sent = requests.find((r) => r.url.endsWith("/status"))!;
    assert.match(sent.url, /\/api\/worlds\/en1\/status$/);
    assert.deepEqual(sent.body, { status: "pending_review", settingsFrom: "zh1", worldIds: [] });
    assert.equal((results as unknown[]).length, 2);
  });
  globalThis.fetch = realFetch;
});
