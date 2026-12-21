/**
 * What is still in the source language after a translation, over the whole card.
 *
 * The translator's own checks look only at the texts it sent, so a field it never sent was never counted: a
 * translated card could carry a page of source-language behaviour names and nobody was told. This walks every
 * string of the result (not a list of fields) and sorts each one that is still in the source language by where it
 * sits (card-translate-fields.ts):
 *   shown    a player or an AI reads it: it should have been translated;
 *   state    a value the card's logic compares or writes, kept on purpose (a mood, a place, an option);
 *   private  only the creator sees it (canvas notes, editor tags), or nothing reads it;
 *   unlisted a field the table does not know.
 * Interface code is read with the translator's own parser: display strings count as shown, keys and compared values
 * as state, comments not at all; a file that does not parse is listed by name.
 *
 * It reads letters, so it only works between languages written in different scripts (Chinese to English, English
 * to Korean); between two Latin-script languages it reports nothing.
 */
import { extractDisplayStrings, sameLang, tsxLiterals, type TsxLiteral } from "./card-translate-tsx.js";
import { uiDocTexts } from "./card-translate-uidoc.js";
import { uiDocOwnedFiles } from "./studio-tools/ui-doc-tools.js";
import { UNREAD_KEYS, codeQuotes, fieldRule, hasScript, partOfPath, schemaLeaves, scriptOf, scriptRuns, sentenceValue, type Lang, type Path, type ProblemField } from "./card-translate-fields.js";

export interface LeftoverGroup {
  /** The part of the card (card-translate-parts.ts key) the text is in. */
  part: string;
  field: ProblemField;
  /** The entry / behaviour / file it is in, for the creator. */
  where: string;
  count: number;
  samples: string[];
}
export interface LeftoverReport {
  /** False between two languages of one script: nothing below was measured. */
  measured: boolean;
  shown: LeftoverGroup[];
  shownCount: number;
  /** Values kept because the card's logic reads them; `seen` are the distinct ones a player can see in a panel. */
  state: { count: number; samples: string[] };
  privateCount: number;
  unlisted: { count: number; samples: string[] };
  /** Interface files the parser could not read. */
  unparsed: string[];
}

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
const fileText = (f: unknown): string => (typeof f === "string" ? f : isObj(f) ? String(f.content ?? "") : "");
const CODE_FILE = /\.(?:tsx|ts|jsx|js|mjs)$/i;

/** Values the card itself treats as state: ids, options, what conditions compare and short values effects write. */
export function stateWords(schema: Record<string, any>): Set<string> {
  const out = new Set<string>();
  const add = (x: unknown) => { if (typeof x === "string" && x.trim() && x.length <= 40) out.add(x.trim()); };
  for (const v of list(schema.variables)) {
    add(v?.id);
    for (const o of list(v?.options)) add(o);
    const leaves = (x: unknown, d = 0): void => { if (typeof x === "string") add(x); else if (x && typeof x === "object" && d < 6) { if (!Array.isArray(x)) Object.keys(x).forEach(add); Object.values(x).forEach((y) => leaves(y, d + 1)); } };
    leaves(v?.defaultValue);
  }
  // What conditions compare; what effects write is judged where it sits (a state, or a sentence: sentenceValue).
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (isObj(o)) { if (typeof o.value === "string") add(o.value); for (const [k, v] of Object.entries(o)) if (k !== "actions" && k !== "then" && k !== "when") walk(v); }
  };
  walk(schema.rules); walk(schema.reactions); walk(list(schema.entries).map((e) => e?.conditions));
  return out;
}

/** The name the creator knows the item at a path by. */
function whereOf(path: Path, schema: Record<string, any>): string {
  const root = String(path[0] ?? "");
  if (root === "rootComponent") return path[1] === "files" ? String(path[2] ?? "") : "";
  if (root === "settings") return "";
  const item = schema[root]?.[path[1] as number];
  if (isObj(item)) return String(item.name ?? item.id ?? "");
  return "";
}

/**
 * What in a text is still the source language, leaving out words the card keeps. A Chinese, Korean or Russian
 * source shows by its letters. A Latin-script source does not (a translated text still carries ids, directives
 * and names in Latin letters), so there only a run of five words counts, or a text of several words with nothing
 * of the target script in it at all.
 */
function sourceRuns(text: string, src: Lang, tgt: Lang, keep: ReadonlySet<string>, code = false): string[] {
  const bare = text.replace(/\{\{[^}]+\}\}|https?:\S+|@asset:[\w-]+/g, " ");
  if (scriptOf(src) !== "latin") return scriptRuns(src, bare).filter((w) => !keep.has(w) && ![...keep].some((k) => k.length >= w.length && k.includes(w)));
  const plain = bare.replace(/\[[^\]\n]*\]|`[^`]*`|<[^>\n]*>/g, " ");
  const runs = plain.match(/(?:[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*[ ,;:]+){4,}[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*/g) ?? [];
  if (runs.length) return runs.map((r) => r.trim());
  if (code || hasScript(tgt, plain) || keep.has(plain.trim())) return [];
  const words = (plain.match(/[A-Za-zÀ-ÿ]{3,}/g) ?? []).filter((w) => !keep.has(w));
  return words.length >= 2 ? [plain.trim().slice(0, 60)] : [];
}

export interface CodeLeftover { shown: string[]; state: string[]; parsed: boolean }
/** Source-language literals of one code file, by the role their position gives them. */
export function codeLeftover(code: string, src: Lang, tgt: Lang, keep: ReadonlySet<string>): CodeLeftover {
  if (!hasScript(src, code)) return { shown: [], state: [], parsed: true };
  const latin = scriptOf(src) === "latin";
  let lits: TsxLiteral[];
  try { lits = tsxLiterals(code); } catch { return { shown: [], state: [], parsed: false }; }
  const logic = new Set(lits.filter((l) => l.role === "compare" || l.role === "key" || l.role === "import").map((l) => l.text));
  // What the translator's own reading of the file finds shown, however short: pieces of a sentence built around a
  // value ("第 " + day + " 天"), a one-character label that only ever ends up between tags.
  const pieces = new Set<number>();
  for (const it of extractDisplayStrings(code, src, keep)) for (const p of it.parts ?? [it]) if (p) pieces.add(p.start);
  const shown: string[] = [], state: string[] = [];
  for (const l of lits) {
    if (!hasScript(src, l.text)) continue;
    // A table with one branch per language keeps its other languages.
    if (l.table?.lang && !sameLang(l.table.lang, src)) continue;
    const kept = l.role === "compare" || l.role === "key" || l.role === "import" || keep.has(l.text.trim()) || logic.has(l.text);
    if (latin) { if (!kept && sourceRuns(l.text, src, tgt, keep, true).length) shown.push(l.text); continue; }
    // A place the player reads counts whatever its length; one character elsewhere in code may be data.
    if (!kept && (l.role === "display" || pieces.has(l.start) || scriptRuns(src, l.text).length > 0)) shown.push(l.text);
    else state.push(l.text);
  }
  return { shown, state, parsed: true };
}

/**
 * `keep`: words that stay as written (state values, variable ids, the glossary's target forms). Left out, the card's
 * own state values are used (stateWords), which is what a scan of a stored version has to go by.
 */
export function leftoverScan(
  row: { name?: string | null; description?: string | null; extendedDescription?: string | null; announcement?: string | null } | null,
  schema: Record<string, any>,
  src: Lang,
  tgt: Lang,
  opts: { keep?: ReadonlySet<string> } = {},
): LeftoverReport {
  const report: LeftoverReport = { measured: scriptOf(src) !== scriptOf(tgt), shown: [], shownCount: 0, state: { count: 0, samples: [] }, privateCount: 0, unlisted: { count: 0, samples: [] }, unparsed: [] };
  if (!report.measured) return report;
  const keep = opts.keep ?? stateWords(schema);
  const groups = new Map<string, LeftoverGroup>();
  const shown = (part: string, field: ProblemField, where: string, sample: string, n = 1) => {
    const k = `${part}\u0000${field}`;
    const g = groups.get(k) ?? { part, field, where, count: 0, samples: [] };
    g.count += n;
    if (g.samples.length < 4 && !g.samples.includes(sample)) g.samples.push(sample.length > 80 ? sample.slice(0, 80) + "…" : sample);
    groups.set(k, g);
  };
  const runsOf = (text: string) => sourceRuns(text, src, tgt, keep);
  const latin = scriptOf(src) === "latin";
  const state = (sample: string) => { report.state.count++; if (report.state.samples.length < 40 && !report.state.samples.includes(sample) && sample.length <= 40) report.state.samples.push(sample); };

  if (row) {
    if (runsOf(String(row.name ?? "")).length) shown("title", "title", "", String(row.name));
    for (const [part, text] of [["description", row.description], ["extended", row.extendedDescription], ["announcement", row.announcement]] as const) {
      if (typeof text === "string" && runsOf(text).length) shown(part, "description", "", runsOf(text)[0]!);
    }
  }

  const hasRoot = isObj(schema.rootComponent) && isObj(schema.rootComponent.files);
  const owned: Set<string> = isObj(schema.uiDoc) && schema.rootComponent?.generatedFrom === "uiDoc" && hasRoot ? uiDocOwnedFiles(schema as any) : new Set();
  const code = (name: string, part: string, field: ProblemField, text: string) => {
    const c = codeLeftover(text, src, tgt, keep);
    if (!c.parsed) { report.unparsed.push(name); shown(part, field, name, name, text.split("\n").filter((l) => scriptRuns(src, l).length).length || 1); return; }
    for (const s of c.shown) shown(part, field, name, s);
    for (const s of c.state) state(s);
  };
  // A value the card's code quotes word for word is checked there: it stays, as the translator leaves it.
  const inCode = codeQuotes(schema);

  // Match lists are judged whole: a list is fine once it has a form in the target language.
  const matchLists = new Map<string, { path: Path; words: string[] }>();
  for (const leaf of schemaLeaves(schema)) {
    const { path, text } = leaf;
    const top = String(path[0]);
    if (UNREAD_KEYS.has(top)) { if (hasScript(src, text)) report.privateCount++; continue; }
    const rule = leaf.rule ?? fieldRule(path);
    if (!hasScript(src, text) && rule?.cls !== "code") continue;
    if (!rule) {
      // Enumerated settings are plain words in Latin letters; anything else unknown that carries text is worth a look.
      if (!latin && scriptRuns(src, text).length) { report.unlisted.count++; if (report.unlisted.samples.length < 12) report.unlisted.samples.push(`${path.map((p) => (typeof p === "number" ? "*" : p)).join(".")}: ${text.slice(0, 40)}`); }
      continue;
    }
    const part = partOfPath(path, schema, rule) ?? top;
    const field = rule.field ?? "entry";
    switch (rule.cls) {
      case "text": {
        // The opening lives twice when it is an entry: counted once, as the entry.
        if (top === "settings" && path[1] === "greeting" && list(schema.entries).some((e) => e?.role === "greeting" && e.content === text)) break;
        if (rule.when === "name" && keep.has(text.trim())) { state(text); break; }
        if (rule.when === "word" && !scriptRuns(src, text).length) break;
        const runs = runsOf(text);
        if (runs.length) shown(part, top === "entries" && schema.entries?.[path[1] as number]?.role === "greeting" ? "opening" : field, whereOf(path, schema), runs[0]!);
        break;
      }
      case "value":
        if ((latin ? runsOf(text).length > 0 : sentenceValue(text, src)) && !keep.has(text.trim()) && !inCode(text)) shown(part, field, whereOf(path, schema), text);
        else state(text);
        break;
      case "match": {
        const last = path[path.length - 1];
        if (latin) break;
        if (typeof last !== "number") { if (scriptRuns(src, text).length && !keep.has(text.trim())) shown(part, field, whereOf(path, schema), text); else state(text); break; }
        const k = path.slice(0, -1).join(".");
        const m = matchLists.get(k) ?? { path, words: [] };
        m.words.push(text);
        matchLists.set(k, m);
        break;
      }
      case "code": {
        if (top === "rootComponent") { const name = String(path[2]); if (!owned.has(name) && CODE_FILE.test(name)) code(name, `file:${name}`, "interface", text); break; }
        // Pre-v20 interface code is read only while the card has no root component.
        if (top === "customUI" && hasRoot) { report.privateCount++; break; }
        if (hasScript(src, text)) code(whereOf(path, schema) || top, part, field === "entry" ? "interface" : field, text);
        break;
      }
      case "state": case "id": case "url": state(text); break;
      case "special": break;
      default: report.privateCount++;
    }
  }
  for (const m of matchLists.values()) {
    const all = (getList(schema, m.path.slice(0, -1)) ?? m.words).filter((w): w is string => typeof w === "string");
    // A list with a form in the target script already fires in a target-language chat. A short translated keyword
    // is stored as a word-start pattern (/…bell…/iu): read past the pattern's own syntax for the word in it.
    const word = (w: string) => (/^\/.*\/[a-z]*$/.test(w) ? w.replace(/\/[a-z]*$/, "").replace(/\\p\{\w+\}|\\[a-zA-Z]|\(\?[:=!<]+/g, " ") : w);
    if (!all.some((w) => scriptRuns(tgt, word(w)).length > 0 && !hasScript(src, w))) {
      const rule = fieldRule(m.path)!;
      shown(partOfPath(m.path, schema, rule) ?? String(m.path[0]), rule.field ?? "entry", whereOf(m.path, schema), m.words[0]!);
    }
  }

  // The interface document: its texts and hand-written parts, as the translator reads them.
  if (isObj(schema.uiDoc) && Array.isArray(schema.uiDoc.pages)) {
    const ui = uiDocTexts(schema.uiDoc);
    for (const l of ui.leaves) {
      if (!hasScript(src, l.text)) continue;
      if (keep.has(l.text.trim()) && !l.optionTitle) { state(l.text); continue; }
      if (runsOf(l.text).length) shown("ui", "interface", String(schema.uiDoc.pages?.[l.path[1] as number]?.name ?? "uiDoc"), l.text);
    }
    for (const c of ui.custom) if (hasScript(src, c.code)) {
      const r = codeLeftover(`export default function __P() {\n${c.code}\n}`, src, tgt, keep);
      if (!r.parsed) { report.unparsed.push("uiDoc custom part"); continue; }
      for (const s of r.shown) shown("ui", "interface", "uiDoc", s);
      for (const s of r.state) state(s);
    }
  }

  report.shown = [...groups.values()].sort((a, b) => b.count - a.count);
  report.shownCount = report.shown.reduce((n, g) => n + g.count, 0);
  return report;
}

function getList(root: unknown, path: Path): unknown[] | null {
  let node: any = root;
  for (const step of path) { if (node == null || typeof node !== "object") return null; node = node[step as any]; }
  return Array.isArray(node) ? node : null;
}
