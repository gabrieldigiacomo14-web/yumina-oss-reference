import assert from "node:assert/strict";
import test from "node:test";
import { builtFromValue, builtPrefixes, fixKeptWords, snippetOf } from "./card-translate-fixkept.js";
import { renameStateWords } from "./card-translate-rename.js";

const CODE = `const ICON = { "世家": "🏛", "寒門": "📜" };
const css = \`.chip-世家 { color: purple; }
.chip-寒門 { color: green; }\`;
export default function P({ variables }) {
  return <div>{Object.keys(variables.factions).map((f) => <span key={f} className={"chip-" + f}>{ICON[f]} {f}</span>)}<style>{css}</style></div>;
}`;
function card() {
  return {
    name: "Court", description: "",
    entries: [{ id: "e", role: "system", content: "Factions: 世家, 寒門.", alwaysSend: true, keywords: [] }],
    variables: [{ id: "factions", name: "Factions", type: "json", defaultValue: { "世家": ["Zhang"], "寒門": ["Liu"] } }],
    rules: [{ id: "r", name: "r", conditions: [{ variableId: "side", operator: "eq", value: "世家" }], actions: [] }],
    rootComponent: { entryFile: "index.tsx", files: { "index.tsx": CODE } },
  } as Record<string, any>;
}
const meta = () => ({ name: "Court", description: "", extendedDescription: null, announcement: null });
const forms = new Map([["世家", "Noble Clans"], ["寒門", "Humble Gates"]]);
const opts = (S: any) => ({ src: "zh" as const, tgt: "en" as const, sourceSchema: S });
const GOOD = { edits: [
  { file: "index.tsx", find: `const css = \`.chip-世家 { color: purple; }\n.chip-寒門 { color: green; }\`;`, replace: `const SLUG = { "世家": "noble", "寒門": "humble" };\nconst css = \`.chip-noble { color: purple; }\n.chip-humble { color: green; }\`;` },
  { file: "index.tsx", find: `className={"chip-" + f}`, replace: `className={"chip-" + SLUG[f]}` },
] };
const asking = (answer: unknown, seen: string[] = []) => async (m: Array<{ content: string }>) => { seen.push(m[1]!.content); return { text: JSON.stringify(answer) }; };

test("the rename keeps words code builds names from; the fix pass edits those lines and they rename everywhere", async () => {
  const s = card(), S = card(), m = meta();
  const done = renameStateWords(s, m, forms, opts(S));
  assert.deepEqual(done.kept.map((k) => k.term).sort(), ["寒門", "世家"].sort());
  const seen: string[] = [];
  const r = await fixKeptWords(s, m, done.kept, forms, opts(S), asking(GOOD, seen));
  assert.ok(r && !r.skipped, JSON.stringify(r));
  assert.deepEqual(r!.kept, []);
  assert.deepEqual(r!.renamed.map((x) => x.from).sort(), ["寒門", "世家"].sort());
  const code = s.rootComponent.files["index.tsx"];
  assert.ok(!/世家|寒門/.test(code), code);
  assert.match(code, /"Noble Clans": "noble"/);
  assert.match(code, /\.chip-noble/);
  assert.deepEqual(Object.keys(s.variables[0].defaultValue), ["Noble Clans", "Humble Gates"]);
  assert.equal(s.rules[0].conditions[0].value, "Noble Clans");
  // only the lines with the words went to the model
  assert.ok(!seen[0]!.includes("export default function") || seen[0]!.includes("className"));
});

test("an edit that is not found once, does not parse, or leaves a word built changes nothing", async () => {
  for (const answer of [
    { edits: [{ file: "index.tsx", find: "not in the file", replace: "x" }] },
    { edits: [{ file: "index.tsx", find: `className={"chip-" + f}`, replace: `className={"chip-" + (}` }] },
    { edits: [{ file: "index.tsx", find: `{ICON[f]}`, replace: `{ICON[f] || ""}` }] },
    { edits: [{ file: "other.tsx", find: "a", replace: "b" }] },
    "not json",
  ]) {
    const s = card(), S = card(), m = meta();
    const done = renameStateWords(s, m, forms, opts(S));
    const before = JSON.stringify(s);
    const r = await fixKeptWords(s, m, done.kept, forms, opts(S), async () => ({ text: typeof answer === "string" ? answer : JSON.stringify(answer) }));
    assert.ok(r?.skipped, JSON.stringify(answer));
    assert.equal(JSON.stringify(s), before, JSON.stringify(answer));
    assert.equal(r!.kept.length, 2);
  }
});

test("no model call when nothing was kept for code, or for a word without a label", async () => {
  let calls = 0;
  const ask = async () => { calls++; return { text: "{}" }; };
  const s = card();
  assert.equal(await fixKeptWords(s, meta(), [{ term: "世家", why: "no_form" }, { term: "x", why: "id" }], forms, opts(card()), ask), null);
  assert.equal(await fixKeptWords(s, meta(), [{ term: "世家", why: "built" }], new Map(), opts(card()), ask), null);
  assert.equal(calls, 0);
});

test("a snippet is the lines with the words and two lines around them, numbered", () => {
  const code = ["a", "b", "c", "d 世家", "e", "f", "g", "h", "i", "j"].join("\n");
  assert.equal(snippetOf(code, ["世家"]), ["…", "2| b", "3| c", "4| d 世家", "5| e", "6| f", "…"].join("\n"));
  assert.equal(snippetOf(code, ["寒門"]), null);
});

test("selectors renamed while the line that builds the class still uses the value: nothing changes", async () => {
  const s = card(), S = card(), m = meta();
  const done = renameStateWords(s, m, forms, opts(S));
  const before = JSON.stringify(s);
  const seen: string[] = [];
  const half = { edits: [GOOD.edits[0]!] };
  const r = await fixKeptWords(s, m, done.kept, forms, opts(S), asking(half, seen));
  assert.equal(r?.skipped, "built name not updated");
  assert.equal(JSON.stringify(s), before);
  // the building line was shown, although it does not hold the word
  assert.match(seen[0]!, /className=\{"chip-" \+ f\}/);
});

test("built names: prefixes before a word, and a name built straight from a value", () => {
  assert.deepEqual(builtPrefixes([".fp-chip-court-世家 { }\n.fp-faction-header-世家 {}"], ["世家"]).sort(), ["fp-chip-court-", "fp-faction-header-"].sort());
  assert.ok(builtFromValue(`className: "fp-chip-court-" + name`, "fp-chip-court-"));
  assert.ok(builtFromValue("cls = `fp-chip-court-${f.name}`", "fp-chip-court-"));
  assert.ok(!builtFromValue(`className: "fp-chip-court-" + SLUG[name]`, "fp-chip-court-"));
  assert.ok(!builtFromValue(`className: "fp-chip-court-" + slug(name)`, "fp-chip-court-"));
});
