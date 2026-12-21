/**
 * Words a translated card both shows and checks, renamed everywhere the card uses them.
 *
 * A mood (开心), a place, an item in a JSON default or a name in a character picker is shown to the player and also
 * compared by the card's rules and interface code. The translator kept every such word in the source language, so a
 * Chinese card translated to English still showed 开心 in its panel (278 of 420 Chinese cards had such words,
 * 2026-12-16). Renaming one only where it is shown would break the card: the rule `mood == 开心` never fires again.
 *
 * So a word is renamed in every place at once, from one form (the glossary's, or one asked for), and only when
 * every place it appears in can be rewritten exactly:
 *   - a JSON value or key that is the word and nothing else (defaults, options, conditions, effect values, the
 *     interface document's values);
 *   - a string, template or JSX text in code that is the word and nothing else, an object key spelled as a plain
 *     name ({ 开心: "#ff0" }), a property read by name (moods.开心);
 *   - inside translated prose, where the narrator is told the values it writes, and inside a text the interface only
 *     shows, as a whole word (not inside 不开心).
 * A word that appears anywhere else (part of a longer value, a regex, a string the code builds, a variable named
 * after it, an id, a file that does not parse) is kept as written for the whole card, and listed for the creator,
 * who can hand the list to the Studio assistant. One unsafe place keeps that one word; other words still go.
 *
 * It runs on the assembled translation (card-translate.ts), where prose already carries the kept words verbatim.
 */
import { parseTsx, tsxLiterals } from "./card-translate-tsx.js";
import { CUSTOM_HEAD, CUSTOM_TAIL, uiDocTexts } from "./card-translate-uidoc.js";
import { fieldRule, scriptOf, sentenceValue, type Lang, type Path } from "./card-translate-fields.js";

/** Why a word stayed: built into a longer value or pattern; used by code in a way that cannot be rewritten; an id; no usable form. */
export type KeptWhy = "built" | "code" | "id" | "no_form";
export interface KeptTerm { term: string; why: KeptWhy; form?: string }
export interface RenameOutcome { renamed: Array<{ from: string; to: string }>; kept: KeptTerm[] }
export interface RenameMeta { name: string; description: string; extendedDescription: string | null; announcement: string | null }

export interface RenameOptions {
  src: Lang;
  tgt: Lang;
  /** A schema path left out (an update leaves the parts it does not translate to the stored version). */
  skipPath?: (path: Path) => boolean;
  /** An interface file left out, by its name under rootComponent.files. */
  skipFile?: (file: string) => boolean;
  /** The card before translation. A form clashes with a value the card already had there; the translated card
   * holds other words' translations, which are the same word, not a clash. */
  sourceSchema?: Record<string, any>;
}

interface Edit { start: number; end: number; text: string }
type Scan = { edits: Edit[] } | { unsafe: KeptWhy };

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
/** Characters a renamed form may not carry: it is put into code strings, JSX text and JSON as is. */
const UNSAFE_FORM = /["'`\\{}<>$\n\r\t]/;
/** A label may have an apostrophe (Lan'er, the Empress's maid): a single-quoted string gets it escaped. */
const UNSAFE_LABEL = /["`\\{}<>$\n\r\t]/;
/** Subtrees nothing plays from, or walked separately. */
const SKIP_ROOT = new Set(["translationSource", "graphLayout"]);

const letterOf = (lang: Lang): RegExp => ({ cjk: /[一-鿿]/, hangul: /[가-힣]/, cyrillic: /[Ѐ-ӿ]/, latin: /[A-Za-zÀ-ÿ0-9_]/ } as const)[scriptOf(lang)];

/**
 * Does the occurrence of `term` at `i` in `text` stand on its own (not part of a longer word in the source script)?
 * 开心 in "she looks 开心" does; in 不开心 it does not.
 */
function standsAlone(text: string, i: number, len: number, src: Lang): boolean {
  const letter = letterOf(src);
  const before = text[i - 1], after = text[i + len];
  return !(before && letter.test(before)) && !(after && letter.test(after));
}

/** Every index of `term` in `text`, leaving out those inside a longer candidate word that is still there. */
function occurrences(text: string, term: string, longer: readonly string[]): number[] {
  const out: number[] = [];
  if (!text.includes(term)) return out;
  const blocked: Array<[number, number]> = [];
  for (const l of longer) {
    if (!l.includes(term)) continue;
    for (let j = text.indexOf(l); j >= 0; j = text.indexOf(l, j + 1)) blocked.push([j, j + l.length]);
  }
  for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + term.length)) {
    if (blocked.some(([a, b]) => i >= a && i + term.length <= b)) continue;
    out.push(i);
  }
  return out;
}

function applyEdits(text: string, edits: Edit[]): string {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/** Replace the occurrences of `term` that stand alone (prose, meta, notes). */
function replaceInProse(text: string, term: string, to: string, longer: readonly string[], src: Lang): string {
  const edits = occurrences(text, term, longer).filter((i) => standsAlone(text, i, term.length, src)).map((i) => ({ start: i, end: i + term.length, text: to }));
  return edits.length ? applyEdits(text, edits) : text;
}

/**
 * The edits renaming `term` in one piece of code, or why it cannot be. Every occurrence of the word in the source
 * text must sit in a place that is rewritten (or in a comment); one occurrence anywhere else keeps the word.
 */
type Span = { start: number; end: number; node: any; parent: any; kind: string };
type Analysis = { spans: Span[]; roles: Map<number, string> } | null;

/** The places in a piece of code where a word can sit, and the role of each string; null when it does not parse. */
function analyse(code: string): Analysis {
  let ast: any;
  try { ast = parseTsx(code); } catch { return null; }
  const spans: Span[] = [];
  for (const c of (ast.comments ?? []) as any[]) spans.push({ start: c.start, end: c.end, node: c, parent: null, kind: "comment" });
  const visit = (node: any, parent: any) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "StringLiteral" || node.type === "JSXText" || node.type === "TemplateElement" || node.type === "Identifier" || node.type === "RegExpLiteral" || node.type === "JSXIdentifier" || node.type === "DirectiveLiteral") {
      spans.push({ start: node.start, end: node.end, node, parent, kind: node.type });
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments" || key === "leadingComments" || key === "trailingComments" || key === "innerComments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach((c) => visit(c, node));
      else if (v && typeof v === "object" && typeof v.type === "string") visit(v, node);
    }
  };
  visit(ast.program, null);
  let roles: Map<number, string>;
  try { roles = new Map(tsxLiterals(code).map((l) => [l.start, l.role])); } catch { return null; }
  return { spans, roles };
}

/** cache: analyses by code text, so one pass over many words parses each piece of code once. */
export function codeRenameEdits(code: string, term: string, to: string, longer: readonly string[], src: Lang, cache?: Map<string, Analysis>): Scan {
  const occ = occurrences(code, term, longer);
  if (!occ.length) return { edits: [] };
  let a = cache?.get(code);
  if (a === undefined) { a = analyse(code); cache?.set(code, a); }
  if (!a) return { unsafe: "code" };
  const { spans, roles } = a;
  const edits: Edit[] = [];
  const seen = new Set<number>();
  const len = term.length;
  for (const i of occ) {
    // The innermost place this occurrence sits in.
    let span: Span | null = null;
    for (const s of spans) if (s.start <= i && i + len <= s.end && (!span || s.end - s.start < span.end - span.start)) span = s;
    if (!span) return { unsafe: "code" };
    const { node, parent, kind } = span;
    if (kind === "comment") continue;
    if (kind === "RegExpLiteral" || kind === "JSXIdentifier" || kind === "DirectiveLiteral") return { unsafe: "built" };
    if (kind === "Identifier") {
      if (node.name !== term) return { unsafe: "code" };
      if (seen.has(node.start)) continue;
      seen.add(node.start);
      const keyOf = (parent?.type === "ObjectProperty" || parent?.type === "TSPropertySignature") && parent.key === node && !parent.computed && !parent.shorthand;
      if (keyOf) { edits.push({ start: node.start, end: node.end, text: JSON.stringify(to) }); continue; }
      if ((parent?.type === "MemberExpression" || parent?.type === "OptionalMemberExpression") && parent.property === node && !parent.computed) {
        // moods.开心 -> moods["Happy"]; moods?.开心 -> moods?.["Happy"]
        let p = node.start - 1;
        while (p > 0 && /\s/.test(code[p]!)) p--;
        if (code[p] !== ".") return { unsafe: "code" };
        const optional = code[p - 1] === "?";
        edits.push({ start: optional ? p - 1 : p, end: node.end, text: `${optional ? "?." : ""}[${JSON.stringify(to)}]` });
        continue;
      }
      return { unsafe: "code" };
    }
    // A string whose source spelling differs from its value (escapes) cannot be rewritten by position.
    const raw = code.slice(node.start, node.end);
    const value: string = kind === "TemplateElement" ? node.value.cooked ?? node.value.raw : node.value;
    if (value.split(term).length !== raw.split(term).length) return { unsafe: "code" };
    const role = roles.get(node.start);
    if (value.trim() !== term) {
      // Inside a longer word (很开心): not this value, unless the code searches with it.
      if (!standsAlone(code, i, len, src)) { if (role === "compare") return { unsafe: "built" }; continue; }
      // The word standing in a longer text: only a text the interface just shows.
      if (!(kind === "JSXText" || (kind === "StringLiteral" && role === "display"))) return { unsafe: "built" };
    } else if (kind === "TemplateElement" && !(parent?.type === "TemplateLiteral" && parent.expressions.length === 0)) {
      // `${who}开心` builds a longer value.
      return { unsafe: "built" };
    }
    if (kind === "StringLiteral" && raw[0] === "'" && to.includes("'")) {
      // A JSX attribute has no escapes: title='…' cannot hold the apostrophe.
      if (parent?.type === "JSXAttribute") return { unsafe: "code" };
      edits.push({ start: i, end: i + len, text: to.replace(/'/g, "\\'") });
      continue;
    }
    edits.push({ start: i, end: i + len, text: to });
  }
  return { edits };
}

/** A data file: renamed only where the word is a whole JSON string ("开心"), never inside a longer one. */
function jsonFileEdits(text: string, term: string, to: string, longer: readonly string[]): Scan {
  const occ = occurrences(text, term, longer);
  const edits: Edit[] = [];
  for (const i of occ) {
    if (text[i - 1] !== '"' || text[i + term.length] !== '"') return { unsafe: "built" };
    edits.push({ start: i, end: i + term.length, text: to });
  }
  return { edits };
}

/** A JSON leaf's class for renaming: where an exact copy is renamed, and whether a longer text may be. */
type LeafKind = "prose" | "state" | "id" | "ignore" | "skip";
function leafKind(path: Path): LeafKind {
  const rule = fieldRule(path);
  if (!rule) return "state";
  switch (rule.cls) {
    case "text": return "prose";
    // Words matched against the chat (lorebook keywords): the source form keeps firing on a source-language chat and
    // the translator already added the target forms. Not a state, so neither renamed nor in the way.
    case "match": return "skip";
    case "value": return "prose";
    case "state": case "special": return "state";
    case "id": case "url": return "id";
    case "private": case "legacy": return "ignore";
    case "code": return "state"; // code leaves are handled as code before this is asked
  }
}

/** A JSON key's class: a key inside a value or state ({ "金币": 10 } in a default) is renamed when it is the word. */
function keyKind(path: Path): "state" | "id" | "ignore" | "other" {
  const rule = fieldRule(path);
  if (!rule) return "state";
  if (rule.cls === "value" || rule.cls === "state" || rule.cls === "special") return "state";
  if (rule.cls === "private" || rule.cls === "legacy") return "ignore";
  if (rule.cls === "id" || rule.cls === "url") return "id";
  return "other";
}

/** Interface code in the schema besides rootComponent.files: path and whether it needs the custom-part wrapper. */
export function schemaCode(schema: Record<string, any>): Array<{ path: Path; wrap: boolean }> {
  const out: Array<{ path: Path; wrap: boolean }> = [];
  (Array.isArray(schema.customUI) ? schema.customUI : []).forEach((c: any, i: number) => { if (typeof c?.tsxCode === "string") out.push({ path: ["customUI", i, "tsxCode"], wrap: false }); });
  (Array.isArray(schema.reactions) ? schema.reactions : []).forEach((r: any, i: number) => { if (typeof r?.code === "string") out.push({ path: ["reactions", i, "code"], wrap: false }); });
  (Array.isArray(schema.components) ? schema.components : []).forEach((c: any, i: number) => {
    for (const k of ["html", "css", "js"]) if (typeof c?.config?.[k] === "string") out.push({ path: ["components", i, "config", k], wrap: false });
  });
  if (isObj(schema.uiDoc)) for (const c of uiDocTexts(schema.uiDoc).custom) out.push({ path: ["uiDoc", ...c.path], wrap: true });
  return out;
}

/**
 * The other members of a list of strings in code one of whose members is a word: `['清晨','上午','下午']` with 清晨 a
 * state value is a list of state values, and renaming 清晨 alone left the clock reading Morning, 上午, 下午.
 */
export function listSiblings(schema: Record<string, any>, words: Iterable<string>): string[] {
  const known = new Set(words);
  const codes: string[] = [];
  const files = schema?.rootComponent?.files;
  if (isObj(files)) for (const [f, v] of Object.entries(files)) {
    const code = typeof v === "string" ? v : isObj(v) && typeof (v as any).content === "string" ? (v as any).content : null;
    if (code && /\.(?:tsx|ts|jsx|js|mjs)$/i.test(f)) codes.push(code);
  }
  for (const { path, wrap } of schemaCode(schema)) { const c = getPath(schema, path); if (typeof c === "string") codes.push(wrap ? CUSTOM_HEAD + c + CUSTOM_TAIL : c); }
  const out = new Set<string>();
  const visit = (n: any) => {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "ArrayExpression" && n.elements.length >= 2 && n.elements.every((e: any) => e?.type === "StringLiteral")) {
      const values = n.elements.map((e: any) => e.value as string);
      if (values.some((v: string) => known.has(v))) for (const v of values) if (!known.has(v)) out.add(v);
    }
    for (const k of Object.keys(n)) {
      if (k === "loc" || k === "start" || k === "end" || k === "extra" || k === "comments" || k === "leadingComments" || k === "trailingComments") continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === "object") visit(v);
    }
  };
  for (const code of codes) { try { visit(parseTsx(code).program); } catch { /* unparsed: nothing added */ } }
  return [...out];
}

const getPath = (root: any, path: Path): any => path.reduce((n, k) => (n == null ? n : n[k as any]), root);
const setPath = (root: any, path: Path, value: unknown) => { const parent = getPath(root, path.slice(0, -1)); if (parent != null) parent[path[path.length - 1] as any] = value; };

/**
 * Rename each word to its form everywhere in `schema` and `meta` (both changed in place) when every place it appears
 * in can be rewritten; keep it otherwise. `forms` maps a word to its new form, longest words are done first.
 */
export function renameStateWords(schema: Record<string, any>, meta: RenameMeta, forms: ReadonlyMap<string, string>, opts: RenameOptions): RenameOutcome {
  const { src } = opts;
  const outcome: RenameOutcome = { renamed: [], kept: [] };
  const terms = [...forms.keys()].sort((a, b) => b.length - a.length || a.localeCompare(b));
  const allTerms = [...terms];
  const files = isObj(schema.rootComponent?.files) ? schema.rootComponent.files as Record<string, any> : {};
  const fileText = (f: unknown): string => (typeof f === "string" ? f : isObj(f) ? String(f.content ?? "") : "");
  const extraCode = schemaCode(schema);
  const codePaths = new Set(extraCode.map((c) => c.path.join("\u0000")));
  const uiTextPaths = isObj(schema.uiDoc) ? new Set(uiDocTexts(schema.uiDoc).leaves.map((l) => ["uiDoc", ...l.path].join("\u0000"))) : new Set<string>();
  const taken = new Set<string>();
  let codeChanged = false;
  // The values the card already holds (state and value fields, keys in them, quoted code strings): a form equal to
  // one would merge two states. Prose that already uses the glossary's form of a name is not a value.
  const said = new Set<string>();
  const collect = (node: any, path: Path): void => {
    if (typeof node === "string") {
      const cls = path[0] === "uiDoc" ? (uiTextPaths.has(path.join("\u0000")) ? "text" : "state") : fieldRule(path)?.cls ?? "state";
      if (cls === "state" || cls === "value" || cls === "special") said.add(node.trim());
      return;
    }
    if (Array.isArray(node)) { node.forEach((x, i) => collect(x, [...path, i])); return; }
    if (!isObj(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if (path.length === 0 && SKIP_ROOT.has(k)) continue;
      if (path.length && keyKind([...path, k]) === "state") said.add(k.trim());
      collect(v, [...path, k]);
    }
  };
  const before = opts.sourceSchema ?? schema;
  collect(before, []);
  const beforeFiles = isObj(before.rootComponent?.files) ? before.rootComponent.files as Record<string, any> : {};
  const codeSaid = Object.values(beforeFiles).map(fileText).join("\n");

  const analyses = new Map<string, Analysis>();
  const pendingFiles = new Map<string, Edit[]>();
  const pendingExtra = new Map<string, { c: (typeof extraCode)[number]; edits: Edit[] }>();
  for (const term of terms) {
    const to = forms.get(term)!;
    const longer = allTerms.filter((t) => t.length > term.length && t.includes(term));
    if (!to || !to.trim() || to === term || UNSAFE_LABEL.test(to) || to.length > 60 || allTerms.some((t) => t !== term && to.includes(t))) {
      outcome.kept.push({ term, why: "no_form" });
      continue;
    }
    // A form that is already a value of the card, or another word's form, would merge two states into one.
    if (taken.has(to) || said.has(to) || [`"${to}"`, `'${to}'`, "`" + to + "`"].some((q) => codeSaid.includes(q))) {
      outcome.kept.push({ term, why: "no_form", form: to });
      continue;
    }
    let why: KeptWhy | null = null;
    const jsonEdits: Array<() => void> = [];
    const codeEdits: Array<() => void> = [];

    // 1. JSON: every string and key.
    const walk = (node: any, path: Path): void => {
      if (why) return;
      if (path.length === 2 && path[0] === "rootComponent" && (path[1] === "files" || path[1] === "compiled")) return;
      const key = path.join("\u0000");
      if (codePaths.has(key)) return;
      if (typeof node === "string") {
        if (!node.includes(term) || opts.skipPath?.(path)) return;
        const inUi = path[0] === "uiDoc";
        const kind: LeafKind = inUi ? (uiTextPaths.has(key) ? "prose" : /^(src|url|image|asset|icon|href|id|ref)$/i.test(String(path[path.length - 1])) ? "id" : "state") : leafKind(path);
        if (kind === "skip") return;
        if (kind === "ignore") { const next = replaceInProse(node, term, to, longer, src); if (next !== node) jsonEdits.push(() => setPath(schema, path, next)); return; }
        if (node.trim() === term) {
          if (kind === "id") { why = "id"; return; }
          jsonEdits.push(() => setPath(schema, path, node.replace(term, to)));
          return;
        }
        if (!occurrences(node, term, longer).length) return;
        if (kind !== "prose") { why = kind === "id" ? "id" : "built"; return; }
        const next = replaceInProse(node, term, to, longer, src);
        if (next !== node) jsonEdits.push(() => setPath(schema, path, next));
        return;
      }
      if (Array.isArray(node)) { node.forEach((x, i) => walk(x, [...path, i])); return; }
      if (!isObj(node)) return;
      for (const k of Object.keys(node)) {
        if (path.length === 0 && SKIP_ROOT.has(k)) continue;
        if (k.includes(term) && occurrences(k, term, longer).length && !opts.skipPath?.([...path, k])) {
          const kind = path[0] === "uiDoc" ? "state" : keyKind([...path, k]);
          if (kind === "ignore") { /* notes: left as they are */ }
          else if (k.trim() !== term || kind !== "state") { why = kind === "id" ? "id" : "built"; return; }
          else {
            const parentPath = [...path];
            jsonEdits.push(() => {
              const obj = getPath(schema, parentPath);
              if (!isObj(obj) || !(k in obj) || to in obj) return;
              const rebuilt: Record<string, unknown> = {};
              for (const [kk, vv] of Object.entries(obj)) rebuilt[kk === k ? k.replace(term, to) : kk] = vv;
              for (const kk of Object.keys(obj)) delete obj[kk];
              Object.assign(obj, rebuilt);
            });
          }
        }
        walk(node[k], [...path, k]);
        if (why) return;
      }
    };
    walk(schema, []);

    // 2. Code: the interface files, then code held elsewhere in the schema.
    if (!why) for (const [file, f] of Object.entries(files)) {
      if (opts.skipFile?.(file)) continue;
      const code = fileText(f);
      const scan: Scan = /\.json$/i.test(file) ? jsonFileEdits(code, term, to, longer)
        : /\.(?:css|html?|md|txt|svg)$/i.test(file) ? (occurrences(code, term, longer).length ? { unsafe: "built" } : { edits: [] })
        : codeRenameEdits(code, term, to, longer, src, analyses);
      if ("unsafe" in scan) { why = scan.unsafe; break; }
      // Every word is found in the code as it came, and the edits are made together at the end.
      if (scan.edits.length) codeEdits.push(() => { pendingFiles.set(file, [...(pendingFiles.get(file) ?? []), ...scan.edits]); });
    }
    if (!why) for (const c of extraCode) {
      if (opts.skipPath?.(c.path)) continue;
      const code = String(getPath(schema, c.path) ?? "");
      const isMarkup = c.path[c.path.length - 1] === "html" || c.path[c.path.length - 1] === "css";
      if (isMarkup) { if (occurrences(code, term, longer).length) { why = "built"; break; } continue; }
      const wrapped = c.wrap ? CUSTOM_HEAD + code + CUSTOM_TAIL : code;
      const scan = codeRenameEdits(wrapped, term, to, longer, src, analyses);
      if ("unsafe" in scan) { why = scan.unsafe; break; }
      if (scan.edits.length) codeEdits.push(() => {
        const k = c.path.join("\u0000");
        const was = pendingExtra.get(k);
        pendingExtra.set(k, { c, edits: [...(was?.edits ?? []), ...scan.edits] });
      });
    }

    if (why) { outcome.kept.push({ term, why }); continue; }
    if (!jsonEdits.length && !codeEdits.length) continue; // the word is no longer in the card
    for (const e of jsonEdits) e();
    for (const e of codeEdits) e();
    meta.name = replaceInProse(meta.name, term, to, longer, src);
    meta.description = replaceInProse(meta.description, term, to, longer, src);
    if (meta.extendedDescription) meta.extendedDescription = replaceInProse(meta.extendedDescription, term, to, longer, src);
    if (meta.announcement) meta.announcement = replaceInProse(meta.announcement, term, to, longer, src);
    taken.add(to);
    outcome.renamed.push({ from: term, to });
  }
  for (const [file, edits] of pendingFiles) {
    const next = applyEdits(fileText(files[file]), edits);
    if (typeof files[file] === "string") files[file] = next; else files[file].content = next;
    codeChanged = true;
  }
  for (const { c, edits } of pendingExtra.values()) {
    const cur = String(getPath(schema, c.path) ?? "");
    const next = applyEdits(c.wrap ? CUSTOM_HEAD + cur + CUSTOM_TAIL : cur, edits);
    setPath(schema, c.path, c.wrap ? next.slice(CUSTOM_HEAD.length, next.length - CUSTOM_TAIL.length) : next);
  }
  // The stored precompiled bundle no longer matches the files; the renderer recompiles when it is missing.
  if (codeChanged && isObj(schema.rootComponent) && schema.rootComponent.compiled) delete schema.rootComponent.compiled;
  return outcome;
}

/**
 * Words worth renaming: kept state values written in the source language. A lowercase Latin identifier ("none",
 * "open") is left out: code uses the same spelling for style values and attributes.
 */
export function renameCandidates(words: Iterable<string>, src: Lang, exclude: ReadonlySet<string>, labels: ReadonlySet<string> = new Set()): string[] {
  // `labels`: strings code compares or looks up by. Their length says nothing (a twelve-character title in a
  // picker is still one label); only sentence punctuation makes one a sentence.
  const sentence = (w: string) => (!labels.has(w) && sentenceValue(w, src)) || /[。！？!?；;]/.test(w) || (labels.has(w) && /[，。、：]/.test(w));
  const letter = scriptOf(src) === "latin" ? /[A-Za-zÀ-ÿ]{2,}/ : letterOf(src);
  const out = new Set<string>();
  for (const raw of words) {
    if (typeof raw !== "string") continue;
    const w = raw.trim();
    if (!w || w.length > 40 || exclude.has(w) || exclude.has(w.toLowerCase())) continue;
    if (!letter.test(w)) continue;
    if (/^(?:@asset:|https?:|data:|\/|#|\{\{)/.test(w) || UNSAFE_FORM.test(w)) continue;
    // Format markers (【开始叙事】, [Status], 「…」) are restored by the translator's marker pass; sentences are prompts.
    // A title in 《》 is a name (a card, a book), not a marker.
    if (/[【】\[\]「」『』〔〕]/.test(w) || sentence(w)) continue;
    if (scriptOf(src) === "latin" && /^[a-z0-9_$-]+$/.test(w)) continue;
    out.add(w);
  }
  return [...out];
}

/**
 * The narrator's text glossed a value it had to keep ("尚宮局 (Palace Affairs Bureau)"); once the value itself is renamed
 * the gloss repeats it ("Palace Affairs Bureau (Palace Affairs Bureau)"). Drops the bracket after a renamed form, unless
 * the original had a bracket after the word itself (then the bracket is the author's).
 */
export function dropRenamedGlosses(text: string, renamed: ReadonlyArray<{ from: string; to: string }>, original: string): string {
  let out = text;
  for (const { from, to } of [...renamed].sort((a, b) => b.to.length - a.to.length)) {
    if (!out.includes(to + " (") && !out.includes(to + "(") && !out.includes(to + "（")) continue;
    if (new RegExp(`${escapeReg(from)}[ \\t]*[(（]`).test(original)) continue;
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}_])(${escapeReg(to)})[ \\t]*[(（][^()（）\\n]{1,60}[)）]`, "gu"), "$1");
  }
  return out;
}
const escapeReg = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

