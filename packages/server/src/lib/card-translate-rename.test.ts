import assert from "node:assert/strict";
import test from "node:test";
import { codeRenameEdits, dropRenamedGlosses, listSiblings, renameCandidates, renameStateWords, type RenameMeta } from "./card-translate-rename.js";

// A word a translated card both shows and checks (a mood, a place, an item) is renamed everywhere or nowhere.

const meta = (): RenameMeta => ({ name: "Mood Diary", description: "Her mood can be 开心 or 难过.", extendedDescription: null, announcement: null });
const forms = (o: Record<string, string>) => new Map(Object.entries(o));
const opts = { src: "zh" as const, tgt: "en" as const };

function moodCard(code: string) {
  return {
    variables: [
      { id: "mood", name: "Mood", type: "string", defaultValue: "开心", options: ["开心", "难过"], behaviorRules: 'Write [mood: set "开心"] or [mood: set "难过"].' },
      { id: "bag", name: "Bag", type: "json", defaultValue: { "金币": 3, "items": ["铁剑"] } },
    ],
    rules: [{ id: "r1", name: "Cheer", conditions: [{ variableId: "mood", operator: "eq", value: "难过" }], actions: [{ type: "set-variable", variableId: "mood", value: "开心" }] }],
    entries: [{ id: "e1", name: "Moods", content: "When she is 开心 she sings. 不开心 is not a mood here." }],
    rootComponent: { files: { "index.tsx": code }, compiled: { hash: "x" } },
  } as Record<string, any>;
}

test("a mood compared in rules and code is renamed in every place, with the compiled bundle dropped", () => {
  const code = `const COLORS = { 开心: "#fc0", "难过": "#36f" };
export default function Panel({ vars }) {
  const m = vars.mood;
  // shows 开心 in gold
  return <div style={{ color: COLORS[m] }}>{m === "开心" ? "☀" : "☁"} <span>开心</span> {COLORS.难过}</div>;
}`;
  const s = moodCard(code);
  const m = meta();
  const r = renameStateWords(s, m, forms({ "开心": "Happy", "难过": "Sad" }), opts);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(r.renamed.map((x) => x.from).sort(), ["开心", "难过"]);
  assert.equal(s.variables[0].defaultValue, "Happy");
  assert.deepEqual(s.variables[0].options, ["Happy", "Sad"]);
  assert.equal(s.variables[0].behaviorRules, 'Write [mood: set "Happy"] or [mood: set "Sad"].');
  assert.equal(s.rules[0].conditions[0].value, "Sad");
  assert.equal(s.rules[0].actions[0].value, "Happy");
  // 不开心 is another word: left alone.
  assert.equal(s.entries[0].content, "When she is Happy she sings. 不开心 is not a mood here.");
  const out = s.rootComponent.files["index.tsx"] as string;
  assert.match(out, /const COLORS = \{ "Happy": "#fc0", "Sad": "#36f" \}/);
  assert.match(out, /m === "Happy"/);
  assert.match(out, /<span>Happy<\/span>/);
  assert.match(out, /COLORS\["Sad"\]/);
  assert.match(out, /\/\/ shows 开心 in gold/); // comments are left as written
  assert.equal(s.rootComponent.compiled, undefined);
  assert.equal(m.description, "Her mood can be Happy or Sad.");
});

test("a word the code builds into a longer value stays, and only that word", () => {
  const code = `export default ({ vars }) => <img src={\`/img/\${vars.mood}开心.png\`} alt="" />;
const x = vars.mood === "难过";`;
  const s = moodCard(code);
  const r = renameStateWords(s, meta(), forms({ "开心": "Happy", "难过": "Sad" }), opts);
  assert.deepEqual(r.kept, [{ term: "开心", why: "built" }]);
  assert.deepEqual(r.renamed, [{ from: "难过", to: "Sad" }]);
  assert.equal(s.variables[0].defaultValue, "开心");
  assert.deepEqual(s.variables[0].options, ["开心", "Sad"]);
});

test("regexes, substring scans of a longer value and identifiers keep the word", () => {
  for (const [code, why] of [
    ["const re = /开心|难过/; export default () => null;", "built"],
    ['const ok = (t) => t.includes("开心了"); export default () => null;', "built"],
    ["const 开心 = 1; export default () => 开心;", "code"],
  ] as const) {
    const scan = codeRenameEdits(code, "开心", "Happy", [], "zh");
    assert.ok("unsafe" in scan, code);
    assert.equal((scan as { unsafe: string }).unsafe, why, code);
  }
});

test("a JSON key in a default is renamed with the code that reads it", () => {
  const code = `export default ({ vars }) => <b>{vars.bag["金币"]}</b>;`;
  const s = moodCard(code);
  renameStateWords(s, meta(), forms({ "金币": "Gold" }), opts);
  assert.deepEqual(Object.keys(s.variables[1].defaultValue), ["Gold", "items"]);
  assert.match(s.rootComponent.files["index.tsx"], /vars\.bag\["Gold"\]/);
});

test("an effect path naming the key keeps it (dot paths are ids)", () => {
  const s = moodCard("export default () => null;");
  s.rules[0].actions.push({ type: "add", variableId: "bag.金币", value: 1 });
  const r = renameStateWords(s, meta(), forms({ "金币": "Gold" }), opts);
  assert.deepEqual(r.kept, [{ term: "金币", why: "id" }]);
  assert.ok("金币" in s.variables[1].defaultValue);
});

test("a form that is already another value of the card is not used", () => {
  const s = moodCard("export default () => null;");
  s.variables[0].options.push("Sad");
  const r = renameStateWords(s, meta(), forms({ "难过": "Sad" }), opts);
  assert.deepEqual(r.kept, [{ term: "难过", why: "no_form", form: "Sad" }]);
  assert.equal(s.rules[0].conditions[0].value, "难过");
});

test("two words never get the same form; a form with quotes is refused", () => {
  const s = moodCard("export default () => null;");
  const r = renameStateWords(s, meta(), forms({ "开心": "Fine", "难过": "Fine" }), opts);
  assert.equal(r.renamed.length, 1);
  assert.equal(r.kept.length, 1);
  const s2 = moodCard("export default () => null;");
  assert.deepEqual(renameStateWords(s2, meta(), forms({ "开心": 'Ha"ppy' }), opts).kept, [{ term: "开心", why: "no_form" }]);
});

test("a longer word is renamed before a word inside it, and the shorter one does not touch it", () => {
  const s = moodCard('export default ({ vars }) => vars.mood === "不开心" ? 1 : vars.mood === "开心" ? 2 : 0;');
  s.variables[0].options.push("不开心");
  const r = renameStateWords(s, meta(), forms({ "开心": "Happy", "不开心": "Unhappy" }), opts);
  assert.deepEqual(r.kept, []);
  assert.deepEqual(s.variables[0].options, ["Happy", "难过", "Unhappy"]);
  assert.match(s.rootComponent.files["index.tsx"], /"Unhappy" \? 1 : vars\.mood === "Happy"/);
  assert.equal(s.entries[0].content, "When she is Happy she sings. Unhappy is not a mood here.");
});

test("an update renames only the parts it translates", () => {
  const s = moodCard('export default ({ vars }) => vars.mood === "开心";');
  const r = renameStateWords(s, meta(), forms({ "开心": "Happy" }), { ...opts, skipPath: (p) => p[0] === "entries" });
  assert.deepEqual(r.renamed, [{ from: "开心", to: "Happy" }]);
  assert.match(s.entries[0].content, /When she is 开心/);
});

test("candidates: source-script words only; lowercase Latin identifiers stay out", () => {
  assert.deepEqual(renameCandidates(["开心", "mood", "  难过 ", "@asset:开心", "#fff", "a".repeat(50)], "zh", new Set(["mood"])), ["开心", "难过"]);
  assert.deepEqual(renameCandidates(["none", "open", "Safe House", "Happy", "x"], "en", new Set()), ["Safe House", "Happy"]);
});

// --- Through the whole translator (zh -> en), with a stand-in model -------------------------------------------------

import { sharedLabelLosers, stripGlosses, translateCard, type ChatFn } from "./card-translate.js";

function zhCard() {
  return {
    name: "心情日记", description: "她的心情会变。",
    entries: [{ id: "s", name: "规则", role: "system", content: "她的心情只有两种：开心、难过。用 [mood: set \"开心\"] 改变心情。", alwaysSend: true, keywords: [] }],
    variables: [
      { id: "mood", name: "心情", type: "string", defaultValue: "开心", options: ["开心", "难过"] },
      { id: "weapon", name: "武器", type: "string", defaultValue: "铁剑" },
    ],
    rules: [{ id: "r", name: "安慰", conditions: [{ variableId: "mood", operator: "eq", value: "难过" }], actions: [] }],
    settings: {},
    rootComponent: { entryFile: "index.tsx", files: { "index.tsx": `export default function P({ variables }) {
  const sword = /铁剑/.test(variables.weapon);
  return <div>{variables.mood === "开心" ? "☀" : "☁"}{sword ? "⚔" : ""}</div>;
}` } },
  };
}
const EN: Record<string, string> = {
  "meta.name": "Mood Diary", "meta.description": "Her mood changes.",
  "entry.0.name": "Rules",
  "var.0.name": "Mood", "var.1.name": "Weapon",
  "rule.0.name": "Comfort",
};
function stand(log: { forms: number }, forms: Record<string, string>): ChatFn {
  return async (messages) => {
    const sys = messages[0]!.content, user = messages[messages.length - 1]!.content;
    if (sys.startsWith("You build a translation glossary")) return { text: '{"terms":{}}', costUsd: 0, model: "m" };
    if (sys.startsWith("You name the values")) { log.forms++; return { text: JSON.stringify({ terms: forms }), costUsd: 0, model: "m" }; }
    if (user.startsWith("File ")) return { text: "```tsx\n" + user.slice(user.indexOf("```tsx\n") + 7, user.lastIndexOf("```")).trimEnd() + "\n```", costUsd: 0, model: "m" };
    const obj = JSON.parse(user.slice(user.indexOf("{")));
    // The rules entry: its directive comes in protected (a placeholder) and goes back as it came.
    const prose = (t: string) => t.replace("她的心情只有两种：", "Her mood is one of two: ").replace("、", ", ").replace("。用 ", ". Change it with ").replace(" 改变心情。", ".");
    return { text: JSON.stringify(Object.fromEntries(Object.keys(obj).map((k) => [k, EN[k] ?? (k === "entry.0.content" ? prose(obj[k]) : obj[k])]))), costUsd: 0, model: "m" };
  };
}

test("translateCard renames the moods everywhere and keeps the weapon a regex reads", async () => {
  const s = zhCard();
  const log = { forms: 0 };
  const r = await translateCard({ name: s.name, description: s.description, schema: s, sourceLang: "zh", targetLang: "en" }, stand(log, { "开心": "Happy", "难过": "Sad", "铁剑": "Iron Sword" }));
  assert.equal(log.forms, 1);
  assert.deepEqual(r.report.renamed.map((x) => x.from).sort(), ["开心", "难过"]);
  assert.deepEqual(r.report.keptWords, [{ term: "铁剑", why: "built" }]);
  assert.deepEqual(r.renamed, { "开心": "Happy", "难过": "Sad" });
  assert.equal(r.schema.variables[0].defaultValue, "Happy");
  assert.deepEqual(r.schema.variables[0].options, ["Happy", "Sad"]);
  assert.equal(r.schema.variables[1].defaultValue, "铁剑");
  assert.equal(r.schema.rules[0].conditions[0].value, "Sad");
  assert.equal(r.schema.entries[0].content, 'Her mood is one of two: Happy, Sad. Change it with [mood: set "Happy"].');
  assert.match(r.schema.rootComponent.files["index.tsx"], /variables\.mood === "Happy"/);
  assert.match(r.schema.rootComponent.files["index.tsx"], /\/铁剑\//);
  assert.ok(r.report.stateLeft && r.report.stateLeft.after < r.report.stateLeft.before, JSON.stringify(r.report.stateLeft));
});

test("translateCard: a version updated in full decides no renames; an update reuses the version's words", async () => {
  const s = zhCard();
  const log = { forms: 0 };
  const full = await translateCard({ name: s.name, description: s.description, schema: s, sourceLang: "zh", targetLang: "en", decideRenames: false }, stand(log, { "开心": "Happy" }));
  assert.equal(log.forms, 0);
  assert.deepEqual(full.report.renamed, []);
  assert.equal(full.schema.variables[0].defaultValue, "开心");
  // An update of the rules entry only: the variable it does not translate keeps what the stored version has.
  const upd = await translateCard({ name: s.name, description: s.description, schema: zhCard(), sourceLang: "zh", targetLang: "en", only: new Set(["entry:s"]), renameSeed: { "开心": "Happy", "难过": "Sad" } }, stand(log, {}));
  assert.equal(log.forms, 0);
  assert.equal(upd.schema.entries[0].content, 'Her mood is one of two: Happy, Sad. Change it with [mood: set "Happy"].');
  assert.deepEqual(upd.renamed, { "开心": "Happy", "难过": "Sad" });
});

test("a label with an apostrophe is escaped in a single-quoted string; a JSX attribute keeps the word", () => {
  const ok = codeRenameEdits(`const who = '兰儿'; const b = "兰儿"; const t = <b>兰儿</b>;`, "兰儿", "Lan'er", [], "zh");
  assert.ok("edits" in ok);
  const code = `const who = '兰儿'; const b = "兰儿"; const t = <b>兰儿</b>;`;
  const out = [...(ok as any).edits].sort((a: any, b: any) => b.start - a.start).reduce((c: string, e: any) => c.slice(0, e.start) + e.text + c.slice(e.end), code);
  assert.equal(out, `const who = 'Lan\\'er'; const b = "Lan'er"; const t = <b>Lan'er</b>;`);
  assert.deepEqual(codeRenameEdits(`const t = <b title='兰儿'>x</b>;`, "兰儿", "Lan'er", [], "zh"), { unsafe: "code" });
});

test("translateCard asks again for a word the model left out, and lists one it never names", async () => {
  const asked: string[][] = [];
  const base = stand({ forms: 0 }, {});
  const chat: ChatFn = async (messages, opts) => {
    if (messages[0]!.content.startsWith("You name the values")) {
      const words = Object.keys(JSON.parse(messages[1]!.content.slice(messages[1]!.content.lastIndexOf("WORDS: ") + 7)));
      asked.push(words);
      // first call: 难过 left out; second call: named
      const terms: Record<string, string> = asked.length === 1 ? { "开心": "Happy" } : { "难过": "Sad" };
      return { text: JSON.stringify({ terms }), costUsd: 0, model: "m" };
    }
    return base(messages, opts);
  };
  const r = await translateCard({ name: "心情日记", description: "她的心情会变。", schema: zhCard(), sourceLang: "zh", targetLang: "en" }, chat);
  assert.ok(asked[1]!.includes("难过") && !asked[1]!.includes("开心"), JSON.stringify(asked));
  assert.deepEqual(r.schema.variables[0].options, ["Happy", "Sad"]);

  // never named: kept and listed
  const never: ChatFn = async (messages, opts) => messages[0]!.content.startsWith("You name the values")
    ? { text: JSON.stringify({ terms: { "开心": "Happy" } }), costUsd: 0, model: "m" } : base(messages, opts);
  const r2 = await translateCard({ name: "心情日记", description: "她的心情会变。", schema: zhCard(), sourceLang: "zh", targetLang: "en" }, never);
  assert.ok(r2.report.keptWords.some((k) => k.term === "难过" && k.why === "no_form"), JSON.stringify(r2.report.keptWords));
  // a kept word stays as written everywhere, so the rule still matches the variable's option
  assert.deepEqual(r2.schema.variables[0].options, ["Happy", "难过"]);
  assert.equal(r2.schema.rules[0].conditions[0].value, "难过");
});


test("a long title code looks up by is one label, not a sentence; a long string nothing checks still is", () => {
  const title = "挥舞赛车令旗的佩洛洛粉丝";
  assert.deepEqual(renameCandidates([title], "zh", new Set(), new Set([title])), [title]);
  assert.deepEqual(renameCandidates([title], "zh", new Set()), []);
  assert.deepEqual(renameCandidates(["善良随和，总在关键时刻干出大事"], "zh", new Set(), new Set(["善良随和，总在关键时刻干出大事"])), []);
});

test("in text only the narrator reads, a gloss stays only on a value something checks", () => {
  const src = "stage 只能从这些里选：陌生 / 依赖。心情：开心";
  const out = "stage may only be one of: 陌生 (Stranger) / 依赖 (Reliant). Mood: 开心 (Happy)";
  assert.equal(stripGlosses(src, out, "zh", "en", new Set(), new Set(["开心"])), "stage may only be one of: Stranger / Reliant. Mood: 开心 (Happy)");
  // "" (a variable's "not yet" value) and a one-character value are in every word: they protect nothing.
  assert.equal(stripGlosses(src, out, "zh", "en", new Set(), new Set(["开心", "", "生"])), "stage may only be one of: Stranger / Reliant. Mood: 开心 (Happy)");
});

test("a gloss left on a value that was then renamed is dropped, an author's own bracket stays", () => {
  const renamed = [{ from: "尚宮局", to: "Palace Affairs Bureau" }, { from: "尚食局", to: "Catering Bureau" }, { from: "阿梅", to: "Amei" }];
  const text = "Allowed values: Palace Affairs Bureau (Palace Affairs Bureau), Catering Bureau (Cuisine Bureau). Amei (the cook) helps.";
  assert.equal(dropRenamedGlosses(text, renamed, "可选值：尚宮局、尚食局。阿梅（厨娘）帮忙。"), "Allowed values: Palace Affairs Bureau, Catering Bureau. Amei (the cook) helps.");
});


test("the other members of a code list holding a state value are state values too", () => {
  const schema = {
    reactions: [{ id: "t", code: "var periods = ['清晨','上午','下午'];\nctx.set('d', { period: periods[i] });" }],
    rootComponent: { files: { "index.tsx": `const TABS = ["概览", "地图"]; export default () => <div>{TABS[0]}</div>;` } },
  };
  assert.deepEqual(listSiblings(schema, ["清晨"]).sort(), ["上午", "下午"].sort());
  assert.deepEqual(listSiblings(schema, ["别的"]), []);
});

test("translateCard drops the card's own order to reply in its language, and keeps a mention of a language", async () => {
  const s = zhCard() as any;
  s.entries.push({ id: "lang", name: "语言", role: "system", content: "请用中文回复。", alwaysSend: true, keywords: [] });
  s.entries[0].content += "名字用中文、英文都可以。";
  const r = await translateCard({ name: s.name, description: s.description, schema: s, sourceLang: "zh", targetLang: "en" }, stand({ forms: 0 }, { "开心": "Happy", "难过": "Sad" }));
  assert.equal(r.schema.entries.find((e: any) => e.id === "lang").content, "");
  assert.match(r.schema.entries[0].content, /名字用中文、英文都可以|names|Chinese/);
  assert.equal(s.entries[1].content, "请用中文回复。", "the input is not changed");
});

test("of words given one label the longest keeps it; the others are asked again with the taken labels", async () => {
  assert.deepEqual(sharedLabelLosers([["星穹玻璃花房", "Starry Glass Greenhouse"], ["玻璃花房", "starry glass greenhouse"], ["星穹玻璃", "Starry Glass Greenhouse"], ["温泉", "Hot Spring"]]).sort(), ["星穹玻璃", "玻璃花房"].sort());
  const s = zhCard();
  const asked: string[] = [];
  let n = 0;
  const chat: ChatFn = async (messages) => {
    const sys = messages[0]!.content, user = messages[messages.length - 1]!.content;
    if (sys.startsWith("You name the values")) {
      asked.push(user); n++;
      return { text: JSON.stringify({ terms: n === 1 ? { "开心": "Happy", "难过": "Happy", "铁剑": "Iron Sword" } : { "难过": "Sad" } }), costUsd: 0, model: "m" };
    }
    return stand({ forms: 0 }, {})(messages, {});
  };
  const r = await translateCard({ name: s.name, description: s.description, schema: s, sourceLang: "zh", targetLang: "en" }, chat);
  assert.equal(n, 2);
  assert.match(asked[1]!, /taken by other words/);
  assert.ok(asked[1]!.includes("难过") && asked[1]!.includes("Happy"));
  assert.deepEqual(r.schema.variables[0].options, ["Happy", "Sad"]);
});
