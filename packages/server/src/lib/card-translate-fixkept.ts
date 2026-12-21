/**
 * A word the rename pass had to keep because code builds something out of it (`"fp-chip-" + name` against a
 * `.fp-chip-世家` selector) gets one more chance in the same translation: a model is shown only the lines of code
 * where the kept words sit, and returns small find/replace edits that make the code work with the new labels. The
 * edits are checked (each found exactly once, the code still parses) and the rename is run again on a copy; only when
 * every word then renames safely does the copy replace the card. Otherwise nothing changes and the words stay listed.
 */
import { CUSTOM_HEAD, CUSTOM_TAIL } from "./card-translate-uidoc.js";
import { parseTsx } from "./card-translate-tsx.js";
import { renameStateWords, schemaCode, type KeptTerm, type RenameMeta, type RenameOptions } from "./card-translate-rename.js";
import type { Path } from "./card-translate-fields.js";

type Ask = (messages: Array<{ role: "system" | "user"; content: string }>, opts: { json?: boolean; maxTokens?: number }) => Promise<{ text: string }>;

export interface FixKeptOutcome {
  renamed: Array<{ from: string; to: string }>;
  /** Words still kept, with why. */
  kept: KeptTerm[];
  /** Code places edited, by name. */
  edited: string[];
  /** Why nothing was changed, when nothing was. */
  skipped?: string;
}

/** Shown lines of code, in all: past this the pass is not tried (a cost bound). */
const MAX_SNIPPET_CHARS = 24_000;
const CONTEXT_LINES = 2;

interface Place { name: string; path: Path; wrap: boolean; code: string }

function places(schema: Record<string, any>): Place[] {
  const out: Place[] = [];
  const files = schema?.rootComponent?.files;
  if (files && typeof files === "object") for (const [name, v] of Object.entries(files)) {
    if (!/\.(?:tsx|ts|jsx|js|mjs)$/i.test(name)) continue;
    if (typeof v === "string") out.push({ name, path: ["rootComponent", "files", name], wrap: false, code: v });
    else if (v && typeof (v as any).content === "string") out.push({ name, path: ["rootComponent", "files", name, "content"], wrap: false, code: (v as any).content });
  }
  for (const { path, wrap } of schemaCode(schema)) {
    const code = path.reduce((n: any, k) => (n == null ? n : n[k as any]), schema);
    if (typeof code === "string") out.push({ name: path.join("."), path, wrap, code });
  }
  return out;
}

/** The lines holding any of `terms`, with a little context, numbered; null when none do. */
export function snippetOf(code: string, terms: readonly string[]): string | null {
  const lines = code.split("\n");
  const hit = lines.map((l) => terms.some((t) => l.includes(t)));
  if (!hit.some(Boolean)) return null;
  const show = new Array(lines.length).fill(false);
  hit.forEach((h, i) => { if (h) for (let j = Math.max(0, i - CONTEXT_LINES); j <= Math.min(lines.length - 1, i + CONTEXT_LINES); j++) show[j] = true; });
  const out: string[] = [];
  let gap = false;
  lines.forEach((l, i) => { if (show[i]) { out.push(`${i + 1}| ${l}`); gap = false; } else if (!gap) { out.push("…"); gap = true; } });
  return out.join("\n");
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sub0 = (terms: readonly string[], forms: ReadonlyMap<string, string>) => terms.map((t) => forms.get(t)!);

/** "fp-chip-court-" from ".fp-chip-court-世家": the latin part ending in - or _ right before a word. */
export function builtPrefixes(codes: readonly string[], terms: readonly string[]): string[] {
  const out = new Set<string>();
  for (const code of codes) for (const t of terms) {
    let at = code.indexOf(t);
    while (at >= 0) {
      const m = /[A-Za-z][A-Za-z0-9_-]*[-_]$/.exec(code.slice(Math.max(0, at - 60), at));
      if (m && m[0].length >= 3) out.add(m[0]);
      at = code.indexOf(t, at + t.length);
    }
  }
  return [...out];
}

/** Whether `code` builds a name as `prefix` followed straight by a variable: "p-" + name, 'p-' + x.y, `p-${name}`. */
export function builtFromValue(code: string, prefix: string): boolean {
  const id = "[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*";
  return new RegExp(`["']${esc(prefix)}["']\\s*\\+\\s*${id}(?![\\w$.\\[(])`).test(code)
    || new RegExp(`${esc(prefix)}\\$\\{\\s*${id}\\s*\\}`).test(code);
}

const setAt = (root: any, path: Path, value: unknown) => {
  const parent = path.slice(0, -1).reduce((n: any, k) => (n == null ? n : n[k as any]), root);
  if (parent != null) parent[path[path.length - 1] as any] = value;
};

export async function fixKeptWords(
  schema: Record<string, any>, meta: RenameMeta, kept: readonly KeptTerm[], forms: ReadonlyMap<string, string>,
  opts: RenameOptions, ask: Ask,
): Promise<FixKeptOutcome | null> {
  const terms = kept.filter((k) => (k.why === "built" || k.why === "code") && forms.get(k.term)).map((k) => k.term);
  if (!terms.length) return null;
  const all = places(schema);
  // Names built around a word (".fp-chip-court-世家") are built in code from a variable ("fp-chip-court-" + name), on
  // lines that do not hold the word: those lines are shown too, and checked after the edits.
  const prefixes = builtPrefixes(all.map((p) => p.code), terms);
  const shown = all.map((p) => ({ p, snippet: snippetOf(p.code, [...terms, ...prefixes]) })).filter((x): x is { p: Place; snippet: string } => !!x.snippet);
  const none = (skipped: string): FixKeptOutcome => ({ renamed: [], kept: [...kept], edited: [], skipped });
  if (!shown.length) return none("no code");
  const size = shown.reduce((n, x) => n + x.snippet.length, 0);
  if (size > MAX_SNIPPET_CHARS) return none("too much code");

  const map = Object.fromEntries(terms.map((t) => [t, forms.get(t)!]));
  const prompt = `A game card was translated. These words are values the game stores and shows, and each now becomes its new label: ${JSON.stringify(map)}.
We replace every plain use of an old word in the code ourselves: a quoted string that is exactly the word ("世家" or '世家'), an object key, JSX text. In the lines below the word is also built into something a plain replace would break: a CSS class name or selector, an id, part of a longer string, a regex. The lines that build such a name from a variable ("prefix-" + name) are shown too, and must be changed with the selectors. Give the smallest edits that make this code work once every value is the new label. A good way: a lookup object from each old word to a short CSS-safe slug (latin letters, digits, hyphens), used where class names or ids are built, with the selectors renamed to those slugs.
After your edits an old word may appear only as a whole quoted string or an object key, never inside a longer string, a selector, a comment or a regex. Do not change anything else.
Reply {"edits":[{"file":"<file>","find":"<exact text from that file, found once>","replace":"<new text>"}]}. Copy "find" from the code without the line numbers.

${shown.map((x) => `FILE ${x.p.name}\n${x.snippet}`).join("\n\n")}`;
  let edits: Array<{ file?: unknown; find?: unknown; replace?: unknown }>;
  try {
    const r = await ask([{ role: "system", content: "You edit game interface code. Reply with JSON only." }, { role: "user", content: prompt }], { json: true, maxTokens: 6000 });
    const j = JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1));
    edits = Array.isArray(j.edits) ? j.edits : [];
  } catch { return none("no answer"); }
  if (!edits.length) return none("no edits");

  const copy = JSON.parse(JSON.stringify(schema)) as Record<string, any>;
  const metaCopy = { ...meta };
  const code = new Map(all.map((p) => [p.name, p]));
  const current = new Map<string, string>();
  for (const e of edits) {
    if (typeof e.file !== "string" || typeof e.find !== "string" || typeof e.replace !== "string" || !e.find) return none("bad edit");
    const p = code.get(e.file);
    if (!p) return none("unknown file");
    const text = current.get(p.name) ?? p.code;
    const at = text.indexOf(e.find);
    if (at < 0 || text.indexOf(e.find, at + 1) >= 0) return none("edit not found once");
    current.set(p.name, text.slice(0, at) + e.replace + text.slice(at + e.find.length));
  }
  // A name still built straight from a value ("prefix-" + name) cannot match a selector once the value is a label
  // with spaces or capitals ("Noble Clan").
  const plainLabels = [...sub0(terms, forms)].every((l) => /^[a-z0-9_-]+$/.test(l));
  if (!plainLabels && prefixes.length) {
    for (const p of all) {
      const text = current.get(p.name) ?? p.code;
      if (prefixes.some((pre) => builtFromValue(text, pre))) return none("built name not updated");
    }
  }
  for (const [name, text] of current) {
    const p = code.get(name)!;
    try { parseTsx(p.wrap ? CUSTOM_HEAD + text + CUSTOM_TAIL : text); } catch { return none("does not parse"); }
    setAt(copy, p.path, text);
  }
  const sub = new Map(terms.map((t) => [t, forms.get(t)!]));
  const done = renameStateWords(copy, metaCopy, sub, opts);
  if (done.kept.length) return none("still kept");
  // No old word left where the rules look.
  const ruleText = JSON.stringify([copy.rules ?? [], copy.reactions ?? []]);
  if (terms.some((t) => ruleText.includes(JSON.stringify(t)))) return none("still in rules");
  for (const k of Object.keys(schema)) if (!(k in copy)) delete schema[k];
  Object.assign(schema, copy);
  Object.assign(meta, metaCopy);
  return { renamed: done.renamed, kept: kept.filter((k) => !terms.includes(k.term)), edited: [...current.keys()] };
}
