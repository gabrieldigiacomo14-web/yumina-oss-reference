import assert from "node:assert/strict";
import test from "node:test";
import { translateCard, type ChatFn } from "./card-translate.js";
import { diffParts, mergeUpdate, partFingerprints, storedSource, translationSourceFor, type VersionText } from "./card-translate-parts.js";

const entry = (id: string, name: string, content: string, more: Record<string, unknown> = {}) => ({ id, name, content, role: "lore", keywords: [name.toLowerCase()], conditions: [], conditionLogic: "all", enabled: true, alwaysSend: false, position: 0, section: "system-presets", ...more });
const row = (name = "The Harbor") => ({ name, description: "A port town at dusk.", extendedDescription: null, announcement: null });
const card = (entries: any[], more: Record<string, unknown> = {}) => ({ entries, variables: [{ id: "trust", name: "Trust", type: "number", defaultValue: 0, description: "How much Mara trusts you." }], rules: [], settings: {}, ...more });

/** The zh version as it was made from `before`, then hand-edited by the creator in one entry. */
function versionOf(before: Record<string, any>): VersionText {
  return {
    name: "港口", description: "黄昏时分的港口小镇。", extendedDescription: null, announcement: null,
    schema: {
      entries: [
        entry("mara", "玛拉", "玛拉是港口的领航员。（作者手改过）"),
        entry("dock", "码头", "码头上总有渔网。"),
        entry("bell", "钟楼", "钟楼每小时响一次。"),
      ],
      variables: [{ id: "trust", name: "信任", type: "number", defaultValue: 0, description: "玛拉有多信任你。" }],
      rules: [], settings: {},
      translationSource: translationSourceFor({ from: "orig", lang: "zh", parts: partFingerprints(row(), before), untranslated: [], glossary: { Mara: "玛拉" } }),
    },
  };
}

const before = card([
  entry("mara", "Mara", "Mara is the harbor pilot."),
  entry("dock", "Dock", "The dock is always covered in nets."),
  entry("bell", "Bell tower", "The bell tower rings every hour."),
]);
// Edited: dock. New: inn. Deleted: bell. Untouched: mara (hand-edited in zh), the variable, the title.
const after = card([
  entry("mara", "Mara", "Mara is the harbor pilot."),
  entry("dock", "Dock", "The dock is covered in nets and gulls."),
  entry("inn", "Inn", "The inn serves fish stew."),
]);

test("only edited, new and deleted parts count as changes", () => {
  const version = versionOf(before);
  const stored = storedSource(version.schema, "orig", "zh")!;
  assert.ok(stored);
  const d = diffParts(partFingerprints(row(), after), stored.parts, version);
  assert.deepEqual(d.changed.sort(), ["entry:dock", "entry:inn"]);
  assert.deepEqual(d.added, ["entry:inn"]);
  assert.deepEqual(d.removed, ["entry:bell"]);
  assert.equal(d.total, 3);
  // Same original again: nothing to do.
  assert.equal(diffParts(partFingerprints(row(), before), stored.parts, version).total, 0);
});

test("a record from another original or language does not count (the whole card is translated once)", () => {
  const version = versionOf(before);
  assert.equal(storedSource(version.schema, "other", "zh"), null);
  assert.equal(storedSource(version.schema, "orig", "ko"), null);
  assert.equal(storedSource({}, "orig", "zh"), null);
});

test("the update keeps unchanged parts as the version has them, hand edits included, and drops deleted ones", () => {
  const version = versionOf(before);
  const stored = storedSource(version.schema, "orig", "zh")!.parts;
  const translate = new Set(["entry:dock", "entry:inn"]);
  // The translator's output: the original's structure, changed parts translated, the rest still in English.
  const out: VersionText = {
    name: "The Harbor", description: "A port town at dusk.", extendedDescription: null, announcement: null,
    schema: card([
      entry("mara", "Mara", "Mara is the harbor pilot.", { enabled: false }),
      entry("dock", "码头", "码头上满是渔网和海鸥。"),
      entry("inn", "旅店", "旅店供应鱼汤。"),
    ]),
  };
  const merged = mergeUpdate({ out, version, translate, stored });
  const byId = Object.fromEntries(merged.schema.entries.map((e: any) => [e.id, e]));
  assert.deepEqual(Object.keys(byId), ["mara", "dock", "inn"], "bell is gone, inn is new, order follows the original");
  assert.equal(byId.mara.content, "玛拉是港口的领航员。（作者手改过）", "the hand edit stays");
  assert.equal(byId.mara.enabled, false, "an unchanged entry still follows the original's switches");
  assert.equal(byId.dock.content, "码头上满是渔网和海鸥。");
  assert.equal(merged.schema.variables[0].name, "信任", "the untouched variable keeps its translation");
  assert.equal(merged.name, "港口", "the title did not change in the original, so the version keeps its own");
  assert.equal(merged.description, "黄昏时分的港口小镇。");
});

test("when the original changed a part the creator also edited in the version, the original wins for that part only", () => {
  const version = versionOf(before);
  const stored = storedSource(version.schema, "orig", "zh")!.parts;
  const out: VersionText = {
    name: "The Harbor", description: "A port town at dusk.", extendedDescription: null, announcement: null,
    schema: card([entry("mara", "玛拉", "玛拉是港口的老领航员。"), entry("dock", "Dock", "The dock is always covered in nets."), entry("bell", "Bell tower", "The bell tower rings every hour.")]),
  };
  const merged = mergeUpdate({ out, version, translate: new Set(["entry:mara"]), stored });
  assert.equal(merged.schema.entries[0].content, "玛拉是港口的老领航员。");
  assert.equal(merged.schema.entries[1].content, "码头上总有渔网。");
});

test("a part the creator added only in the version stays; a renamed title is translated", () => {
  const version = versionOf(before);
  version.schema.entries.push(entry("zh-only", "方言", "镇上的人说闽南话。"));
  const stored = storedSource(version.schema, "orig", "zh")!.parts;
  const renamed = partFingerprints(row("Harbor of Bells"), before);
  const d = diffParts(renamed, stored, version);
  assert.deepEqual(d.changed, ["title"]);
  const out: VersionText = { name: "钟声港", description: "A port town at dusk.", extendedDescription: null, announcement: null, schema: before };
  const merged = mergeUpdate({ out, version, translate: new Set(d.changed), stored });
  assert.equal(merged.name, "钟声港");
  assert.ok(merged.schema.entries.some((e: any) => e.id === "zh-only"));
});

test("parts that came back untranslated are not recorded, so the next update tries them again", () => {
  const rec = translationSourceFor({ from: "orig", lang: "zh", parts: { "entry:a": "1", "entry:b": "2" }, untranslated: ["entry:b"] });
  assert.deepEqual(rec.parts, { "entry:a": "1" });
});

/** A stand-in model: every English word becomes 中, ids and placeholders stay. */
function fakeChat(seen: string[]): ChatFn {
  const zh = (s: string) => s.split(/(⟦[^⟧]*⟧|\{\{[^}]*\}\}|\[[^\]]*\])/).map((p, i) => (i % 2 ? p : p.replace(/[A-Za-z']+/g, "中"))).join("");
  const map = (v: unknown): unknown => (typeof v === "string" ? zh(v) : Array.isArray(v) ? v.map(map) : v);
  return async (messages) => {
    const user = messages.find((m) => m.role === "user")?.content ?? "";
    const system = messages.find((m) => m.role === "system")?.content ?? "";
    seen.push(user);
    if (system.startsWith("You build a translation glossary")) return { text: JSON.stringify({ terms: { Mara: "玛拉" } }), costUsd: 0.0001, model: "fake" };
    const body = JSON.parse(user.slice(user.indexOf("{"), user.lastIndexOf("}") + 1)) as Record<string, unknown>;
    return { text: JSON.stringify(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, map(v)]))), costUsd: 0.001, model: "fake" };
  };
}

test("the translator sends only the parts it is asked to, and still returns the whole card", async () => {
  const seen: string[] = [];
  const out = await translateCard({ ...row(), description: "A port town at dusk.", schema: after, sourceLang: "en", targetLang: "zh", only: new Set(["entry:dock"]), glossarySeed: { Mara: "玛拉" } }, fakeChat(seen));
  const sent = seen.join("\n");
  assert.ok(sent.includes("gulls"), "the changed entry was sent");
  assert.ok(!sent.includes("fish stew") && !sent.includes("harbor pilot"), "nothing else was");
  assert.equal(out.schema.entries[1].content.includes("gulls"), false);
  assert.equal(out.schema.entries[2].content, "The inn serves fish stew.", "parts not asked for come back as they were");
  assert.equal(out.glossary.Mara, "玛拉");
});

test("with nothing to translate the translator calls no model", async () => {
  const seen: string[] = [];
  const out = await translateCard({ ...row(), description: "A port town at dusk.", schema: after, sourceLang: "en", targetLang: "zh", only: new Set() }, fakeChat(seen));
  assert.equal(seen.length, 0);
  assert.equal(out.report.costUsd, 0);
});
