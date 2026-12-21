import assert from "node:assert/strict";
import test from "node:test";
import { translateCard, type ChatFn } from "./card-translate.js";
import { applyDisplayStrings, checkTsxRewrite, extractDisplayStrings, hasVisibleProse, splitMessage, tsxLiterals } from "./card-translate-tsx.js";
import { codeLeftover } from "./card-translate-leftover.js";

const NONE = new Set<string>();
const texts = (code: string, keep: ReadonlySet<string> = NONE) => extractDisplayStrings(code, "zh", keep).map((i) => i.text);
/** Translate every picked text with `fn` and put it back. */
const rewrite = (code: string, fn: (t: string) => string, keep: ReadonlySet<string> = NONE) => {
  const items = extractDisplayStrings(code, "zh", keep);
  return applyDisplayStrings(code, items, Object.fromEntries(items.map((i) => [i.id, fn(i.text)])));
};

test("a sentence built around a value is one text with numbered holes", () => {
  // "第" and "天" are one character each: piece by piece they were never sent, and the player read "第 3 天".
  const plus = `export default function A({ day }) { return <p>{"第 " + day + " 天"}</p>; }`;
  assert.deepEqual(texts(plus), ["第 {0} 天"]);
  const out = rewrite(plus, () => "Day {0}");
  assert.equal(out, `export default function A({ day }) { return <p>{"Day " + day + ""}</p>; }`);
  assert.deepEqual(checkTsxRewrite(plus, out, NONE), []);

  const jsx = `export default function A({ day, n }) { return <p>第 {day} 天，还剩 {n} 次</p>; }`;
  assert.deepEqual(texts(jsx), ["第 {0} 天，还剩 {1} 次"]);
  const out2 = rewrite(jsx, () => "Day {0}, {1} left");
  assert.equal(out2, `export default function A({ day, n }) { return <p>Day {day}, {n} left</p>; }`);
  assert.deepEqual(checkTsxRewrite(jsx, out2, NONE), []);

  const tpl = "export default function A({ day }) { return <p title={`第${day}天`}>x</p>; }";
  assert.deepEqual(texts(tpl), ["第{0}天"]);
  assert.equal(rewrite(tpl, () => "Day {0}"), "export default function A({ day }) { return <p title={`Day ${day}`}>x</p>; }");

  // A translation that moves text to before the value when the sentence starts with the value has nowhere to go.
  const lead = `export default function A({ n }) { return <p>{n + " 次"}</p>; }`;
  assert.deepEqual(texts(lead), ["{0} 次"]);
  assert.equal(rewrite(lead, () => "Times: {0}"), lead, "left as it was, to be counted as a leftover");
  assert.equal(rewrite(lead, () => "{0} times"), `export default function A({ n }) { return <p>{n + " times"}</p>; }`);
});

test("a sentence kept in a variable or built by a helper is followed to where it is shown", () => {
  // The day line of a status bar: built once, shown between tags, tested for being empty.
  const viaVar = `export default function Bar(props) {
  var d = Number(props.days);
  var dayText = (props.days === "" || !isFinite(d)) ? "" : "第 " + (d + (props.dayOffset || 0)) + " 天";
  return <div>{dayText ? <span>{props.dot}{dayText}</span> : null}</div>;
}`;
  assert.deepEqual(texts(viaVar), ["第 {0} 天"]);
  const out = rewrite(viaVar, () => "Day {0}");
  assert.match(out, /: "Day " \+ \(d \+ \(props\.dayOffset \|\| 0\)\) \+ "";/);
  assert.deepEqual(checkTsxRewrite(viaVar, out, NONE), []);
  assert.equal(hasVisibleProse(viaVar, "zh"), true);

  const viaHelper = `function dayLabel(d) { return "第" + d + "天"; }
const left = (n) => \`剩 \${n} 次\`;
export default function A({ day, n }) { return <p title={left(n)}>{dayLabel(day)}</p>; }`;
  assert.deepEqual(texts(viaHelper), ["第{0}天", "剩 {0} 次"]);

  // The same sentence used as a lookup key, compared, passed on, or written again is not followed.
  for (const use of [`TABLE[label]`, `label === props.pick ? 1 : 0`, `save(label)`, `(label = "x", label)`]) {
    const code = `export default function A({ n, TABLE, save, props }) { let label = "第" + n + "章"; return <p>{${use}}</p>; }`;
    assert.deepEqual(texts(code), [], use);
  }
  // Declared twice, or a parameter of the same name: which one is read cannot be told, so neither is touched.
  const twice = `function a(n) { var t = "第" + n + "天"; return <b>{t}</b>; } function b(t) { return MAP[t]; }`;
  assert.deepEqual(texts(twice), []);
  // One character chosen by a condition, between tags.
  const pick = `export default function A({ ok }) { return <b>{ok ? "是" : "否"}</b>; }`;
  assert.deepEqual(texts(pick), ["是", "否"]);
  // createElement children are shown; its props object is judged field by field.
  const h = `export default function A({ n }) { return React.createElement("p", { id: "第" + n + "天" }, "共 " + n + " 人"); }`;
  assert.deepEqual(texts(h), ["共 {0} 人"]);
});

test("a message goes back only with every hole, in order", () => {
  const parts = [{ start: 0, end: 1, nodeType: "StringLiteral" }, null, { start: 2, end: 3, nodeType: "StringLiteral" }, null];
  assert.deepEqual(splitMessage(parts, "Day {0} of {1}"), ["Day ", " of "]);
  assert.equal(splitMessage(parts, "Day {0}"), null);
  assert.equal(splitMessage(parts, "{1} of {0}"), null);
  assert.equal(splitMessage(parts, "Day {0} of {1}!"), null, "text after the last value has no literal to live in");
  assert.deepEqual(splitMessage([{ start: 0, end: 1, nodeType: "JSXText" }, null, { start: 2, end: 3, nodeType: "JSXText" }], "{0} days"), ["", " days"]);
});

test("sentences that were already translated piece by piece are left to that rule", () => {
  // Both pieces are words: nothing is joined, so nothing about how these files were translated changes.
  const code = `export default function A({ who }) { return <p>{"欢迎回来，" + who + "，今天过得怎么样"}</p>; }`;
  assert.deepEqual(texts(code), ["欢迎回来，", "，今天过得怎么样"]);
  // A lookup key built from pieces is not a place a player reads.
  const key = `const row = TABLE["第" + n + "章"]; export default function A() { return <p>{row}</p>; }`;
  assert.deepEqual(texts(key), []);
  // A piece the code compares elsewhere stays, and the sentence with it.
  const cmp = `export default function A({ unit, n }) { if (unit === "天") return null; return <p>{n + "天"}</p>; }`;
  assert.deepEqual(texts(cmp), []);
});

test("one-character labels in a place the player reads are translated; the same character as data is not", () => {
  const code = `const ROWS = [{ id: "d", unit: "天", icon: "火" }];
const PICK = ["是", "否"];
export default function A({ ok }) { return <div title="次"><b>是</b>{PICK[ok ? 0 : 1]}</div>; }`;
  // `icon` is an id-like field (a row is often looked up by it): its value stays, like the array's.
  assert.deepEqual(texts(code).sort(), ["天", "次", "是"].sort());
  assert.equal(hasVisibleProse(`export default function A({ d }) { return <p>第 {d} 天</p>; }`, "zh"), true, "a file with only such texts is still sent");
  assert.equal(hasVisibleProse(`const a = ["是", "否"]; export default function A() { return null; }`, "zh"), false);
  // The scan counts the same places as shown, and the array's characters as data.
  const left = codeLeftover(code, "zh", "en", NONE);
  assert.deepEqual(left.shown.sort(), ["天", "次", "是"].sort());
  assert.deepEqual(left.state.sort(), ["否", "火", "是"].sort());
});

test("a file that declares a function twice is read, and translated", () => {
  const code = `function star() { return "一颗星"; }
function star() { return "两颗星"; }
export default function A() { return <p>今日运势</p>; }`;
  assert.ok(tsxLiterals(code).some((l) => l.text === "今日运势"));
  assert.deepEqual(codeLeftover(code, "zh", "en", NONE).parsed, true);
  // any other error still stops the parser
  assert.throws(() => tsxLiterals(`export default function A() { return <p>没有闭合; }`));
});

test("what a whole-file rewrite leaves in the source language is translated afterwards", async () => {
  const file = `const TABLE = { calm: "风平浪静", storm: "暴风骤雨" };
export default function Panel({ day, sea }) {
  return <div><h1>航海日志</h1><p>第 {day} 天</p><span>{TABLE[sea]}</span></div>;
}
`;
  let stringCalls = 0;
  const chat: ChatFn = async (messages) => {
    const system = messages[0]!.content, user = messages[messages.length - 1]!.content;
    if (system.startsWith("You build a translation glossary")) return { text: JSON.stringify({ terms: {} }), costUsd: 0, model: "m" };
    // The rewrite translates the heading and skips the table and the day line: valid code, half translated.
    if (user.startsWith("File ")) return { text: "```tsx\n" + file.replace("航海日志", "Ship's Log") + "```", costUsd: 0, model: "m" };
    const body = JSON.parse(user.slice(user.indexOf("{"), user.lastIndexOf("}") + 1)) as Record<string, string>;
    if (system.includes("interface")) stringCalls++;
    const say: Record<string, string> = { "风平浪静": "Calm", "暴风骤雨": "Storm", "第 {0} 天": "Day {0}", "海上": "At Sea", "一张海图。": "A sea chart." };
    return { text: JSON.stringify(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, say[v] ?? v]))), costUsd: 0, model: "m" };
  };
  const schema = { entries: [], variables: [{ id: "sea", name: "海况", type: "string", defaultValue: "calm" }], rules: [], rootComponent: { id: "r", name: "Panel", entryFile: "index.tsx", files: { "index.tsx": file } }, settings: {} };
  const r = await translateCard({ name: "海上", description: "一张海图。", schema, sourceLang: "zh", targetLang: "en" }, chat);
  const out = r.schema.rootComponent.files["index.tsx"] as string;
  assert.match(out, /Ship's Log/);
  assert.match(out, /calm: "Calm", storm: "Storm"/);
  assert.match(out, /<p>Day \{day\}<\/p>/);
  assert.doesNotMatch(out, /[一-鿿]/);
  assert.ok(stringCalls >= 1);
  assert.equal(r.report.tsxFilled, 3);
  assert.deepEqual(r.report.leftover!.shown.filter((g) => g.field === "interface"), []);
});

test("text the translator could not place is counted and named for the creator", async () => {
  // Every call for interface strings fails: the rewrite stands, and the leftover is reported, not hidden.
  const file = `export default function Panel() { return <div><h1>航海日志</h1><p>今天风很大</p></div>; }\n`;
  const chat: ChatFn = async (messages) => {
    const system = messages[0]!.content, user = messages[messages.length - 1]!.content;
    if (system.startsWith("You build a translation glossary")) return { text: JSON.stringify({ terms: {} }), costUsd: 0, model: "m" };
    if (user.startsWith("File ")) return { text: "```tsx\n" + file.replace("航海日志", "Ship's Log") + "```", costUsd: 0, model: "m" };
    if (system.includes("interface")) throw new Error("provider down");
    const body = JSON.parse(user.slice(user.indexOf("{"), user.lastIndexOf("}") + 1)) as Record<string, string>;
    return { text: JSON.stringify(Object.fromEntries(Object.entries(body).map(([k]) => [k, "Sea"]))), costUsd: 0, model: "m" };
  };
  const schema = { entries: [], variables: [], rules: [], rootComponent: { id: "r", name: "Panel", entryFile: "index.tsx", files: { "index.tsx": file } }, settings: {} };
  const r = await translateCard({ name: "海上", description: "海图", schema, sourceLang: "zh", targetLang: "en" }, chat);
  assert.match(r.schema.rootComponent.files["index.tsx"], /今天风很大/);
  const g = r.report.leftover!.shown.find((x) => x.part === "file:index.tsx");
  assert.ok(g && g.count === 1 && g.samples[0] === "今天风很大");
  assert.ok(r.report.problems.some((p) => p.kind === "untranslated" && p.field === "interface" && p.where === "index.tsx"));
  assert.ok(r.report.issues.some((i) => i.includes("file:index.tsx") && i.includes("Chinese")));
  assert.ok(r.report.untranslatedParts.includes("file:index.tsx"), "the next update translates this file again");
});
