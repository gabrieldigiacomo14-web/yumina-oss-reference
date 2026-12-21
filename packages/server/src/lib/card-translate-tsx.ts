/**
 * Localize the player-visible text of a card's TSX interface without touching its logic.
 *
 * The model rewrites a whole file; we accept the result only if, after removing every
 * string / template / JSX-text token (and `+`, since "day " + n may become "第" + n + "天"),
 * the token stream is identical, and every literal in a logic position (comparison,
 * case, import, key-like property, className, index) survives unchanged.
 */
import { parse } from "@babel/parser";

export type LiteralRole = "compare" | "import" | "key" | "display" | "other";
export interface TsxLiteral {
  text: string; role: LiteralRole; start: number; end: number; nodeType: string; inCode: boolean;
  /** Set for a value inside a string table: the table's name, and the language key it sits under in a per-language table. */
  table?: { name: string; lang?: string };
}

// ---------------------------------------------------------------------------
// String tables: `const STR = { ui: { begin: "Begin", ... }, ... }` or `const T = { en: {...}, zh: {...} }`,
// where a card keeps every player-visible text and reads it as STR.ui.begin / T[LANG].begin. Their values sit
// under keys like `name` that elsewhere mark lookups, so they were frozen as keys and the table stayed English.

const TABLE_NAME = /^(?:STR|STRS|STRINGS?|TEXTS?|TXT|I18N|L10N|LOCALES?|MESSAGES|MSGS?|COPY|LABELS|DICT|DICTIONARY|TRANSLATIONS?|UI_?(?:TEXT|STR|STRINGS)\w*|[A-Z]{2}_(?:STR|TEXTS?|STRINGS)|EN|ZH|ES|KO|ID|RU|JA)$/i;
const LANG_KEY = /^(?:en|zh|es|ko|id|ru|ja|fr|de|pt|it|vi|th|cn|zh[-_](?:cn|tw|hans|hant)|en[-_](?:us|gb)|pt[-_]br)$/i;
/** Fields inside a string table that still hold ids, not text. (`name` is text in a table.) */
const TABLE_KEY_PROPS = /^(k|key|id|value|type|kind|state|mode|variant|slot|tone|icon|cls|class|className|ref|tag|href|src|as|lang|locale|font|fonts|color|img|image|asset|url)$/i;
const LANG_CONST = /^(?:LANG|LANGUAGE|LOCALE|CARD_LANG|UI_LANG)$/;

const unwrapTs = (n: any): any => (n && (n.type === "TSAsExpression" || n.type === "TSSatisfiesExpression" || n.type === "TSTypeAssertion" || n.type === "TSNonNullExpression") ? unwrapTs(n.expression) : n);

/** Only literals all the way down (no functions, identifiers, spreads or computed keys); counts its strings. */
function pureData(n: any, count: { strings: number }): boolean {
  n = unwrapTs(n);
  if (!n) return false;
  switch (n.type) {
    case "StringLiteral": count.strings++; return true;
    case "NumericLiteral": case "BooleanLiteral": case "NullLiteral": return true;
    case "TemplateLiteral": if (n.expressions.length) return false; count.strings++; return true;
    case "UnaryExpression": return n.operator === "-" && n.argument?.type === "NumericLiteral";
    case "ArrayExpression": return n.elements.every((e: any) => e && pureData(e, count));
    case "ObjectExpression": return n.properties.every((p: any) => p.type === "ObjectProperty" && !p.computed && pureData(p.value, count));
    default: return false;
  }
}

const propKey = (p: any): string | null => p?.key?.type === "Identifier" ? p.key.name : p?.key?.type === "StringLiteral" ? p.key.value : null;

export interface StringTable { name: string; start: number; end: number; /** Top-level language keys when the table holds one sub-table per language. */ langs: string[] }

/** String tables declared in a parsed program. */
export function stringTables(program: any): StringTable[] {
  const out: StringTable[] = [];
  const visit = (node: any) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "VariableDeclarator" && node.id?.type === "Identifier") {
      const init = unwrapTs(node.init);
      const count = { strings: 0 };
      if (init?.type === "ObjectExpression" && pureData(init, count) && count.strings >= 6) {
        const keys = init.properties.map(propKey).filter((k: string | null): k is string => !!k);
        const langKeyed = keys.length >= 2 && keys.every((k: string) => LANG_KEY.test(k)) && init.properties.every((p: any) => unwrapTs(p.value)?.type === "ObjectExpression");
        // Named as a string table, or one sub-table per language. A data table (characters, places) is not one:
        // its `name` fields are what the code looks things up by.
        if (langKeyed || TABLE_NAME.test(node.id.name)) {
          out.push({ name: node.id.name, start: init.start, end: init.end, langs: langKeyed ? keys : [] });
          return;
        }
      }
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === "object" && typeof v.type === "string") visit(v);
    }
  };
  visit(program);
  return out;
}

// ---------------------------------------------------------------------------
// Class names. `className={"dmm-pin" + (isHere ? " here" : "")}` holds " here", a modifier the stylesheet
// matches, not a word: the string pass saw a leading space and a word and translated it (DanMachi, Russian,
// 2026-11-21: 31 modifiers, " here" -> " здесь", so map pins, floor states, the rite overlay and settings lost
// their styles). A literal is a class name when the value it flows into is one: a className / class / style
// attribute, a className or cls field, a variable named like a class list or later used as one
// (`var cls = "dm-fl" + (f === here ? " here" : ""); ... className={cls}`), clsx/cn arguments, classList calls,
// CSS selectors (querySelector, closest), and a helper whose result is used as a className.

const CLASS_ATTRS = /^(className|class|style)$/;
const CLASS_FIELDS = /^(className|class|cls|classes|classList)$/;
const CLASS_VAR = /^(cls|cx|klass|classes|className|classNames|classList|\w*(?:Cls|Class|ClassName|Classes|ClassList))$/;
const CLASS_FNS = new Set(["clsx", "cn", "cx", "classNames", "classnames", "twMerge", "twJoin"]);
const CLASSLIST_METHODS = new Set(["add", "remove", "toggle", "replace", "contains"]);
const SELECTOR_METHODS = new Set(["querySelector", "querySelectorAll", "closest", "matches", "getElementsByClassName"]);
/** Methods a class list passes through on its way into className: ["a", on && "b"].filter(Boolean).join(" "). */
const CHAIN_METHODS = new Set(["join", "filter", "concat", "trim", "toLowerCase", "replace"]);

/** Start offsets of every string / template piece that ends up in a class name, a style value or a CSS selector. */
export function classLiteralStarts(program: any): Set<number> {
  const out = new Set<number>();
  const idents = new Set<string>(), fns = new Set<string>();
  const roots: Array<{ node: any; style: boolean }> = [];
  const nameOf = (n: any): string | null => n?.type === "Identifier" ? n.name : n?.type === "JSXIdentifier" ? n.name : null;
  // Follow a value down to the literals it is made of; identifiers and helper calls it uses are class values too.
  const take = (n: any, style: boolean): void => {
    n = unwrapTs(n);
    if (!n) return;
    switch (n.type) {
      case "StringLiteral": out.add(n.start); return;
      case "TemplateLiteral": n.quasis.forEach((q: any) => out.add(q.start)); n.expressions.forEach((e: any) => take(e, style)); return;
      case "BinaryExpression": if (n.operator === "+") { take(n.left, style); take(n.right, style); } return;
      case "ConditionalExpression": take(n.consequent, style); take(n.alternate, style); return;
      case "LogicalExpression": if (n.operator !== "&&") take(n.left, style); take(n.right, style); return;
      case "ParenthesizedExpression": case "JSXExpressionContainer": take(n.expression, style); return;
      case "ArrayExpression": n.elements.forEach((e: any) => take(e, style)); return;
      case "ObjectExpression": if (style) n.properties.forEach((p: any) => p.type === "ObjectProperty" && take(p.value, style)); return;
      case "Identifier": idents.add(n.name); return;
      case "CallExpression": {
        const c = n.callee;
        if (c?.type === "Identifier") { if (CLASS_FNS.has(c.name)) n.arguments.forEach((a: any) => take(a, false)); else fns.add(c.name); return; }
        if (c?.type === "MemberExpression" && CHAIN_METHODS.has(c.property?.name)) { take(c.object, style); n.arguments.forEach((a: any) => take(a, style)); }
        return;
      }
      default: return;
    }
  };
  const findRoots = (node: any, parent: any) => {
    if (!node || typeof node.type !== "string") return;
    switch (node.type) {
      case "JSXAttribute": { const a = nameOf(node.name); if (a && CLASS_ATTRS.test(a) && node.value) roots.push({ node: node.value, style: a === "style" }); break; }
      case "ObjectProperty": { const k = propKey(node); if (!node.computed && k && CLASS_FIELDS.test(k)) roots.push({ node: node.value, style: false }); break; }
      case "VariableDeclarator": if (node.id?.type === "Identifier" && node.init && (CLASS_VAR.test(node.id.name) || idents.has(node.id.name))) roots.push({ node: node.init, style: false }); break;
      case "AssignmentExpression": {
        const l = node.left;
        if ((l?.type === "Identifier" && (CLASS_VAR.test(l.name) || idents.has(l.name))) || (l?.type === "MemberExpression" && /^(className|cssText)$/.test(l.property?.name ?? ""))) roots.push({ node: node.right, style: false });
        break;
      }
      case "CallExpression": {
        const c = node.callee;
        if (c?.type === "Identifier" && CLASS_FNS.has(c.name)) node.arguments.forEach((a: any) => roots.push({ node: a, style: false }));
        else if (c?.type === "MemberExpression" && CLASSLIST_METHODS.has(c.property?.name) && c.object?.type === "MemberExpression" && c.object.property?.name === "classList") (c.property.name === "toggle" ? node.arguments.slice(0, 1) : node.arguments).forEach((a: any) => roots.push({ node: a, style: false }));
        else if (c?.type === "MemberExpression" && SELECTOR_METHODS.has(c.property?.name) && node.arguments[0]) roots.push({ node: node.arguments[0], style: false });
        break;
      }
      case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunctionExpression": {
        const name = node.id?.name ?? (parent?.type === "VariableDeclarator" && parent.id?.type === "Identifier" ? parent.id.name : null);
        if (name && (CLASS_VAR.test(name) || fns.has(name))) {
          if (node.body?.type !== "BlockStatement") roots.push({ node: node.body, style: false });
          else { const ret = (n: any): void => { if (!n || typeof n.type !== "string" || (n !== node.body && /Function/.test(n.type))) return; if (n.type === "ReturnStatement" && n.argument) roots.push({ node: n.argument, style: false }); for (const k of Object.keys(n)) { if (k === "loc" || k === "start" || k === "end" || k === "extra") continue; const v = n[k]; if (Array.isArray(v)) v.forEach(ret); else if (v && typeof v === "object" && typeof v.type === "string") ret(v); } }; ret(node.body); }
        }
        break;
      }
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach((c) => findRoots(c, node)); else if (v && typeof v === "object" && typeof v.type === "string") findRoots(v, node);
    }
  };
  // A variable or helper is known to be a class list only once a className has used it: repeat until nothing new.
  for (let round = 0; round < 4; round++) {
    const before = idents.size + fns.size;
    roots.length = 0;
    findRoots(program, null);
    for (const r of roots) take(r.node, r.style);
    if (idents.size + fns.size === before) break;
  }
  return out;
}

const WORD_OR_DASH = /[\w-]/;

/**
 * Whether the text holds a rule block: a word on the line before a `{`, and a
 * `:` before the matching `}` with no other brace between. The same answer as
 * `/[.#@]?[\w-]+[^{}\n]*\{[^{}]*:[^{}]*\}/.test(text)`, in one pass: that regex
 * restarted at every word character and went back over the text after each `:`
 * (cubic on a long string of colons with no closing brace).
 */
export function hasCssRuleBlock(text: string): boolean {
  let wordSinceBreak = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "{") {
      if (wordSinceBreak) {
        let colon = false;
        let j = i + 1;
        for (; j < text.length && text[j] !== "{" && text[j] !== "}"; j++) if (text[j] === ":") colon = true;
        if (colon && text[j] === "}") return true;
      }
      wordSinceBreak = false;
    } else if (c === "}" || c === "\n") {
      wordSinceBreak = false;
    } else if (WORD_OR_DASH.test(c)) {
      wordSinceBreak = true;
    }
  }
  return false;
}

/** CSS rules in a string (`.dm-x { color: red }`, `@keyframes`): style code, not text. */
export const looksLikeCss = (text: string) => hasCssRuleBlock(text) || /^\s*@(?:keyframes|media|font-face|import)\b/.test(text);

const KEY_PROPS = /^(k|key|id|value|type|kind|state|mode|variant|slot|tone|icon|cls|class|className|ref|name|tag|href|src|as)$/i;
const SCAN_METHODS = new Set(["includes", "startsWith", "endsWith", "indexOf", "lastIndexOf", "has"]);
const KEY_ATTRS = /^(className|class|id|key|style|href|src|d|viewBox|fill|stroke|type|role|name|ref|data-.*|xmlns.*|points|transform|for|htmlFor)$/;

export function parseTsx(code: string) {
  try {
    return parse(code, { sourceType: "module", plugins: ["jsx", "typescript"], tokens: true, errorRecovery: false });
  } catch (e) {
    // A name declared twice (two `function drawStar` in one file) is an error to this parser and not to the card's
    // own compiler, which does not check scopes: the file runs, the later one wins. Every file in the library that
    // did not parse (8 of 4,662, 2026-12-16) failed on exactly this, and was then left untranslated. Read it anyway;
    // any other error still stops here.
    if ((e as { reasonCode?: string })?.reasonCode !== "VarRedeclaration") throw e;
    const ast = parse(code, { sourceType: "module", plugins: ["jsx", "typescript"], tokens: true, errorRecovery: true });
    const other = ((ast as unknown as { errors?: Array<{ reasonCode?: string }> }).errors ?? []).find((x) => x.reasonCode !== "VarRedeclaration");
    if (other) throw other;
    return ast;
  }
}

/** Token labels for everything except literal text and `+`. */
export function codeSkeleton(code: string): string[] {
  const ast = parseTsx(code) as unknown as { tokens: Array<{ type: { label: string } | string; value?: unknown }> };
  const out: string[] = [];
  for (const t of ast.tokens) {
    const label = typeof t.type === "string" ? t.type : t.type.label;
    if (label === "string" || label === "template" || label === "jsxText" || label === "+/-" && t.value === "+") continue;
    if (label === "CommentLine" || label === "CommentBlock") continue;
    out.push(t.value != null && typeof t.value !== "object" ? `${label}:${String(t.value)}` : label);
  }
  return out;
}

/** Every literal with the role its position gives it. */
export function tsxLiterals(code: string): TsxLiteral[] {
  const ast = parseTsx(code);
  const out: TsxLiteral[] = [];
  const tables = stringTables(ast.program);
  const classes = classLiteralStarts(ast.program);
  // table: the string table this node sits in; lang: the per-language key above it; field: the nearest property name.
  type Ctx = { table?: StringTable; lang?: string; field?: string };
  const visit = (node: any, parent: any, grand: any, ctx: Ctx) => {
    if (!node || typeof node.type !== "string") return;
    if (!ctx.table) { const t = tables.find((x) => x.start === node.start && x.end === node.end); if (t) ctx = { table: t }; }
    if (node.type === "StringLiteral" || node.type === "TemplateElement" || node.type === "JSXText") {
      const text = node.type === "TemplateElement" ? node.value.cooked ?? node.value.raw : node.type === "JSXText" ? node.value.trim() : node.value;
      if (node.type === "JSXText" && !text) return;
      let role = roleOf(node, parent, grand);
      // In a string table every value is text the player reads, except id-like fields; keys stay keys.
      if (ctx.table && !(parent?.type === "ObjectProperty" && parent.key === node)) role = ctx.field && TABLE_KEY_PROPS.test(ctx.field) ? "key" : "display";
      // A class name, style value or selector is matched by the stylesheet, wherever it sits.
      if (classes.has(node.start) || (node.type !== "JSXText" && looksLikeCss(text))) role = "key";
      // inCode: a string sitting inside a JS expression (data the code may look up); JSX text never is.
      out.push({ text, role, start: node.start, end: node.end, nodeType: node.type, inCode: node.type !== "JSXText", ...(ctx.table ? { table: { name: ctx.table.name, ...(ctx.lang ? { lang: ctx.lang } : {}) } } : {}) });
      return;
    }
    let next = ctx;
    if (ctx.table && node.type === "ObjectProperty") {
      const k = propKey(node) ?? undefined;
      const top = ctx.table.langs.length && !ctx.lang && parent && parent.start === ctx.table.start && parent.end === ctx.table.end;
      next = { ...ctx, ...(top ? { lang: k } : {}), field: k };
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach((c) => visit(c, node, parent, next));
      else if (v && typeof v === "object" && typeof v.type === "string") visit(v, node, parent, next);
    }
  };
  visit(ast.program, null, null, {});
  return out;
}

function roleOf(node: any, parent: any, grand: any): LiteralRole {
  if (node.type === "JSXText") return "display";
  if (!parent) return "other";
  if (parent.type === "BinaryExpression" && ["===", "!==", "==", "!="].includes(parent.operator)) return "compare";
  if (parent.type === "SwitchCase") return "compare";
  // scene.indexOf("Bath"), recent.includes("Critical"), set.has("Lobby"): a scan for a value is a comparison too.
  if (parent.type === "CallExpression" && parent.callee?.type === "MemberExpression" && SCAN_METHODS.has(parent.callee.property?.name) && parent.arguments?.[0] === node) return "compare";
  if (["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"].includes(parent.type)) return "import";
  if (parent.type === "CallExpression" && parent.callee?.type === "Import") return "import";
  if ((parent.type === "ObjectProperty" || parent.type === "TSPropertySignature") && parent.key === node) return "key";
  if (parent.type === "ObjectProperty" && parent.value === node) {
    const name = parent.key?.name ?? parent.key?.value ?? "";
    return KEY_PROPS.test(String(name)) ? "key" : "display";
  }
  if (parent.type === "MemberExpression" && parent.property === node) return "key";
  if (parent.type === "TSLiteralType") return "key";
  const attr = parent.type === "JSXAttribute" ? parent : parent.type === "JSXExpressionContainer" && grand?.type === "JSXAttribute" ? grand : null;
  if (attr) {
    const name = attr.name?.name?.name ?? attr.name?.name ?? "";
    return KEY_ATTRS.test(String(name)) ? "key" : "display";
  }
  if (parent.type === "TemplateLiteral" && grand?.type === "TaggedTemplateExpression") return "key"; // css`` etc.
  if (parent.type === "TemplateLiteral" && grand?.type === "JSXExpressionContainer") {
    return "other";
  }
  return "other";
}

/** Does this file show the player any prose? Only those files are sent to the model. */
export function hasVisibleProse(code: string, sourceLang: "en" | "zh" | "es" | "ko" | "id" | "ru"): boolean {
  let lits: TsxLiteral[];
  try { lits = tsxLiterals(code); } catch { return false; }
  if (lits.some((l) => (l.role === "display" || l.role === "other") && isProse(l.text, sourceLang))) return true;
  // Only pieces around a value ("第 " + n + " 天") or one-character labels: still text the player reads.
  return hasLetter(code, sourceLang) && extractDisplayStrings(code, sourceLang, new Set()).length > 0;
}

/** One character of the language's own script (Chinese, Korean, Russian); Latin text is judged by isProse alone. */
function hasLetter(text: string, lang: "en" | "zh" | "es" | "ko" | "id" | "ru"): boolean {
  return lang === "zh" ? /[一-鿿]/.test(text) : lang === "ko" ? /[가-힣]/.test(text) : lang === "ru" ? /[Ѐ-ӿ]/.test(text) : false;
}

function isProse(text: string, lang: "en" | "zh" | "es" | "ko" | "id" | "ru"): boolean {
  if (lang === "zh") return /[一-鿿]{2,}/.test(text);
  if (lang === "ko") return /[가-힣]{2,}/.test(text);
  if (lang === "ru") return /[Ѐ-ӿ]{2,}/.test(text);
  if (/^[a-z0-9]+(-[a-z0-9]+)*( [a-z0-9]+(-[a-z0-9]+)*)*$/.test(text) && /-/.test(text)) return false; // class lists
  if (/^[#./@:]|^https?:|^\w+\.\w+$/.test(text)) return false;
  if (looksLikeCss(text)) return false;
  return /[A-Za-zÀ-ÿ]{3,}/.test(text) && (/\s/.test(text) || /^[A-Z][a-zà-ÿ]+[.!?…]?$/.test(text));
}

/**
 * Validate a model rewrite of `before`. Returns problems; empty means safe to use.
 * `logicValues` are state values the engine/TSX compares; they must never change.
 */
export function checkTsxRewrite(before: string, after: string, logicValues: ReadonlySet<string>, renamed: ReadonlyMap<string, string> = new Map()): string[] {
  let a: string[], b: string[];
  try { a = codeSkeleton(before); } catch { return ["source does not parse"]; }
  try { b = codeSkeleton(after); } catch (e) { return [`rewrite does not parse: ${(e as Error).message.slice(0, 80)}`]; }
  if (a.join("\u0000") !== b.join("\u0000")) {
    const at = a.findIndex((t, i) => t !== b[i]);
    return [`code changed near ${a.slice(Math.max(0, at - 3), at + 3).join(" ")}`];
  }
  const la = tsxLiterals(before), lb = tsxLiterals(after);
  // `renamed`: names only shown (displayedNameRenames), expected to come back as their glossary form.
  const tally = (ls: TsxLiteral[], rename = false) => {
    const m = new Map<string, number>();
    for (const l of ls) {
      if (l.role !== "compare" && l.role !== "import" && l.role !== "key") continue;
      const k = `${l.role}\u0000${rename ? renamed.get(l.text) ?? l.text : l.text}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const problems: string[] = [];
  // The token skeleton only sees that a regex is there, not what it matches: /^【Bella】/ rewritten as
  // /^【벨라】/ passed. Regexes are code; they must come back unchanged.
  const ra = regexLiterals(before), rb = regexLiterals(after);
  ra.forEach((r, i) => { if (rb[i] !== r) problems.push(`regex changed: ${r.slice(0, 60)}`); });
  const ta = tally(la, true), tb = tally(lb);
  for (const [k, n] of ta) if ((tb.get(k) ?? 0) !== n) problems.push(`${k.split("\u0000")[0]} literal changed: ${k.split("\u0000")[1]}`);
  const afterTexts = new Set(lb.map((l) => l.text));
  for (const l of la) {
    if (afterTexts.has(l.text)) continue;
    if (logicValues.has(l.text)) problems.push(`state value changed: ${l.text}`);
    else if (l.role === "other" && /^[a-z0-9]+(-[a-z0-9]+)+( [a-z0-9]+(-[a-z0-9]+)*)*$/.test(l.text)) problems.push(`class-like literal changed: ${l.text}`);
  }
  return problems.slice(0, 5);
}

/** Every regex literal in source order, as /pattern/flags. */
export function regexLiterals(code: string): string[] {
  const out: string[] = [];
  const visit = (node: any) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "RegExpLiteral") out.push(`/${node.pattern}/${node.flags}`);
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === "object" && typeof v.type === "string") visit(v);
    }
  };
  try { visit(parseTsx(code).program); } catch { /* unparsable code is reported by the skeleton check */ }
  return out;
}

/** String values the TSX compares against (=== 'flat', case 'loud'): they are game state, not prose. */
export function comparedValues(code: string): string[] {
  try {
    return tsxLiterals(code).filter((l) => l.role === "compare").map((l) => l.text).filter((t) => t.length > 0 && t.length <= 40);
  } catch { return []; }
}

// ---------------------------------------------------------------------------
// Fallback when the model keeps touching logic in a whole-file rewrite: we pick out the display
// strings ourselves, the model translates only those, and we put them back by position. The model
// never sees or returns code, so logic literals cannot change.

/**
 * One text to translate. A plain one is a single literal. A "Message" is a sentence the code builds around values:
 * `"第 " + day + " 天"`, `<p>第 {day} 天</p>`, `\`第 ${day} 天\``. Its `text` is the whole sentence with a numbered
 * hole for each value ("第 {0} 天"), and `parts` are the literals it is cut back into, in order (null for a hole).
 * Translated piece by piece, "第 " and " 天" are not words (and were never sent: one character is not prose);
 * as one message they are "Day {0}", and the piece after the number comes back empty.
 */
export interface DisplayString { id: string; text: string; start: number; end: number; nodeType: string; parts?: Array<{ start: number; end: number; nodeType: string } | null> }

/** Object fields and attributes whose value is a label even when it is one character ("天", "次"). */
const LABEL_FIELD = /^(label|title|text|unit|suffix|prefix|desc|description|hint|tip|tooltip|caption|subtitle|placeholder|alt|short|abbr|content|message|msg|note|heading|header|footer|empty|emptyText)$/i;
const HOLE = /\{(\d+)\}/;

/** JSX text as it is shown: the line breaks and indentation around it are layout, not text. */
function jsxCore(raw: string): { lead: string; core: string; trail: string } {
  const lead = raw.match(/^\s*\n\s*/)?.[0] ?? "";
  const rest = raw.slice(lead.length);
  const trail = rest.match(/\s*\n\s*$/)?.[0] ?? "";
  return { lead, core: rest.slice(0, rest.length - trail.length).replace(/\s*\n\s*/g, " "), trail };
}

export function extractDisplayStrings(code: string, sourceLang: "en" | "zh" | "es" | "ko" | "id" | "ru", logicValues: ReadonlySet<string>): DisplayString[] {
  let lits: TsxLiteral[], program: any;
  try { lits = tsxLiterals(code); program = parseTsx(code).program; } catch { return []; }
  // A value used anywhere as a key or comparison stays put everywhere it appears.
  const logicTexts = new Set(lits.filter((l) => l.role === "compare" || l.role === "key" || l.role === "import").map((l) => l.text));
  // A per-language table ({ en: {...}, zh: {...} }): only the source language's texts are translated, in place,
  // so whichever way the card picks its language, the branch that showed the source now shows the target.
  const usable = (l: TsxLiteral) => (!l.table?.lang || sameLang(l.table.lang, sourceLang)) && (l.role === "display" || l.role === "other") && !logicValues.has(l.text) && !logicTexts.has(l.text);
  const byStart = new Map(lits.map((l) => [l.start, l]));

  // One walk: every node's parent, and for each name where it is declared and where it is read.
  const parentOf = new Map<any, any>();
  type Binding = { decls: any[]; other: number; refs: any[] };
  const names = new Map<string, Binding>();
  const nameOf = (n: string) => { let b = names.get(n); if (!b) { b = { decls: [], other: 0, refs: [] }; names.set(n, b); } return b; };
  const plusRoots: any[] = [], templates: any[] = [], jsxParents: any[] = [], strings: any[] = [];
  const index = (node: any, parent: any): void => {
    if (!node || typeof node.type !== "string") return;
    parentOf.set(node, parent);
    if (node.type === "Identifier" && parent) {
      const p = parent, b = nameOf(node.name);
      const typeOnly = p.type.startsWith("TS") && p.type !== "TSAsExpression" && p.type !== "TSNonNullExpression" && p.type !== "TSSatisfiesExpression";
      if (typeOnly) { /* a type's name */ }
      else if ((p.type === "VariableDeclarator" || p.type === "FunctionDeclaration") && p.id === node) b.decls.push(p);
      else if ((p.type === "MemberExpression" || p.type === "OptionalMemberExpression") && p.property === node && !p.computed) { /* a property's name */ }
      else if ((p.type === "ObjectProperty" || p.type === "ObjectMethod" || p.type === "ClassMethod" || p.type === "ClassProperty") && p.key === node && !p.computed && p.value !== node) { /* a key */ }
      else if (
        (Array.isArray(p.params) && p.params.includes(node)) || p.type === "ArrayPattern" || p.type === "RestElement" || p.type === "CatchClause"
        || (p.type === "AssignmentPattern" && p.left === node) || (p.type === "ObjectProperty" && parentOf.get(p)?.type === "ObjectPattern")
        || p.type === "ImportSpecifier" || p.type === "ImportDefaultSpecifier" || p.type === "ImportNamespaceSpecifier"
        || ((p.type === "ClassDeclaration" || p.type === "FunctionExpression" || p.type === "ClassExpression") && p.id === node)
        || (p.type === "AssignmentExpression" && p.left === node) || p.type === "UpdateExpression"
      ) b.other++; // declared some other way, or written again: its value cannot be followed
      else b.refs.push(node);
    } else if (node.type === "BinaryExpression" && node.operator === "+" && !(parent?.type === "BinaryExpression" && parent.operator === "+")) plusRoots.push(node);
    else if (node.type === "TemplateLiteral" && node.expressions.length && parent?.type !== "TaggedTemplateExpression") templates.push(node);
    else if ((node.type === "JSXElement" || node.type === "JSXFragment") && Array.isArray(node.children)) jsxParents.push(node);
    else if (node.type === "StringLiteral") strings.push(node);
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach((c) => index(c, node));
      else if (v && typeof v === "object" && typeof v.type === "string") index(v, node);
    }
  };
  index(program, null);

  /**
   * Where a value ends up. "shown": a place the player reads (between tags, a shown attribute, a label field of a
   * data row, the children of createElement), directly or through a variable or helper function every use of which
   * is shown (`var dayText = "第 " + d + " 天"` … `{dayText}`). "neutral": only tested for being empty. "no": anything
   * else (an argument, a lookup, a comparison, a value passed on): the code may match on it, so it stays.
   */
  const memo = new Map<string, boolean>(), busy = new Set<string>();
  const nameShown = (name: string, fn: boolean): boolean => {
    const k = `${fn ? "f" : "v"}:${name}`;
    if (memo.has(k)) return memo.get(k)!;
    if (busy.has(k)) return false;
    busy.add(k);
    const b = names.get(name);
    let ok = !!b && b.other === 0 && b.decls.length === 1 && b.refs.length > 0, shown = false;
    if (ok) for (const ref of b!.refs) {
      let from = ref;
      if (fn) { const p = parentOf.get(ref); if (!((p?.type === "CallExpression" || p?.type === "OptionalCallExpression") && p.callee === ref)) { ok = false; break; } from = p; }
      const l = landing(from);
      if (l === "no") { ok = false; break; }
      if (l === "shown") shown = true;
    }
    busy.delete(k);
    memo.set(k, ok && shown);
    return ok && shown;
  };
  const fnName = (fn: any): string | null => {
    if (fn.type === "FunctionDeclaration") return fn.id?.name ?? null;
    const p = parentOf.get(fn);
    return p?.type === "VariableDeclarator" && p.init === fn && p.id?.type === "Identifier" ? p.id.name : null;
  };
  const landing = (start: any): "shown" | "neutral" | "no" => {
    let child = start;
    for (let a = parentOf.get(child); a; child = a, a = parentOf.get(a)) {
      switch (a.type) {
        case "ParenthesizedExpression": case "TSAsExpression": case "TSNonNullExpression": case "TSSatisfiesExpression": case "TemplateLiteral": case "LogicalExpression": continue;
        case "ConditionalExpression": if (a.test === child) return "neutral"; continue;
        case "BinaryExpression": if (a.operator !== "+") return "no"; continue;
        case "UnaryExpression": return a.operator === "!" ? "neutral" : "no";
        case "IfStatement": return a.test === child ? "neutral" : "no";
        case "MemberExpression": case "OptionalMemberExpression": return a.object === child && !a.computed && a.property?.name === "length" ? "neutral" : "no";
        case "JSXExpressionContainer": {
          const up = parentOf.get(a);
          return up?.type === "JSXAttribute" && KEY_ATTRS.test(String(up.name?.name?.name ?? up.name?.name ?? "")) ? "no" : "shown";
        }
        case "JSXAttribute": return KEY_ATTRS.test(String(a.name?.name?.name ?? a.name?.name ?? "")) ? "no" : "shown";
        case "ObjectProperty": return a.value === child && parentOf.get(a)?.type === "ObjectExpression" && LABEL_FIELD.test(String(propKey(a) ?? "")) ? "shown" : "no";
        case "CallExpression": case "OptionalCallExpression": {
          const c = a.callee, nm = c?.type === "Identifier" ? c.name : c?.property?.name;
          return a.callee !== child && /^(createElement|h|jsx|jsxs|_jsx|_jsxs)$/.test(String(nm ?? "")) && a.arguments.indexOf(child) >= 2 ? "shown" : "no";
        }
        case "VariableDeclarator": return a.init === child && a.id?.type === "Identifier" && nameShown(a.id.name, false) ? "shown" : "no";
        case "ArrowFunctionExpression": { const n = a.body === child ? fnName(a) : null; return n && nameShown(n, true) ? "shown" : "no"; }
        case "ReturnStatement": {
          let f = parentOf.get(a);
          while (f && !/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ObjectMethod|ClassMethod)$/.test(f.type)) f = parentOf.get(f);
          const n = f ? fnName(f) : null;
          return n && nameShown(n, true) ? "shown" : "no";
        }
        default: return "no";
      }
    }
    return "no";
  };

  // Sentences built around values. Elsewhere than a shown place ("第" + n + "章" may be a lookup key) a sentence is
  // only joined when a piece of it is prose by itself, which the piece-by-piece pass translated already.
  const messages: DisplayString[] = [];
  const taken = new Set<number>();
  const addMessage = (slots: Array<{ start: number; end: number; nodeType: string; text: string } | null>, start: number, end: number, shown: () => boolean) => {
    // A piece the code also uses as a key or a comparison stays as written: with no letters in it (a separator)
    // it becomes a fixed spot in the sentence; with letters, the sentence is left to the piece-by-piece rule.
    slots = slots.map((s) => (s && !hasLetter(s.text, sourceLang) && !(byStart.get(s.start) && usable(byStart.get(s.start)!)) ? null : s));
    const pieces = slots.filter((s): s is NonNullable<typeof s> => !!s);
    if (!pieces.length || pieces.length === slots.length) return; // no text, or no value in it
    if (pieces.some((p) => taken.has(p.start) || HOLE.test(p.text) || /\{\{/.test(p.text))) return;
    const lit = pieces.map((p) => byStart.get(p.start));
    if (lit.some((l) => !l || !usable(l))) return;
    // Only a sentence with a piece the piece-by-piece rule cannot take (one character: "第", "天") is joined;
    // every other sentence is translated as it always was.
    if (!pieces.some((p) => hasLetter(p.text, sourceLang) && !isProse(p.text, sourceLang))) return;
    if (!pieces.some((p) => isProse(p.text, sourceLang)) && !shown()) return;
    let n = 0;
    const text = slots.map((s) => (s ? s.text : `{${n++}}`)).join("");
    for (const p of pieces) taken.add(p.start);
    messages.push({ id: "", text, start, end, nodeType: "Message", parts: slots.map((s) => (s ? { start: s.start, end: s.end, nodeType: s.nodeType } : null)) });
  };
  // A bracketed sum with no text in it, (d + offset), is arithmetic: one value, not two.
  const hasText = (n: any): boolean => n.type === "StringLiteral" || n.type === "TemplateLiteral" || (n.type === "BinaryExpression" && n.operator === "+" && (hasText(n.left) || hasText(n.right)));
  const flattenPlus = (n: any, out: any[], top = true): void => {
    const x = n.type === "ParenthesizedExpression" ? n.expression : n;
    const grouped = n.type === "ParenthesizedExpression" || !!x.extra?.parenthesized;
    if (x.type === "BinaryExpression" && x.operator === "+" && (top || !grouped || hasText(x))) { flattenPlus(x.left, out, false); flattenPlus(x.right, out, false); } else out.push(x);
  };
  // In source order, so a sentence inside another is taken by the outer one first.
  type Cand = { start: number; run: () => void };
  const cands: Cand[] = [];
  for (const node of plusRoots) cands.push({ start: node.start, run: () => {
    const ops: any[] = [];
    flattenPlus(node, ops);
    if (ops.some((o) => o.type === "StringLiteral")) addMessage(ops.map((o) => (o.type === "StringLiteral" && o.value !== "" ? { start: o.start, end: o.end, nodeType: "StringLiteral", text: o.value } : null)), node.start, node.end, () => landing(node) === "shown");
  } });
  for (const node of templates) cands.push({ start: node.start, run: () => {
    const slots: Array<{ start: number; end: number; nodeType: string; text: string } | null> = [];
    node.quasis.forEach((q: any, i: number) => {
      const t = q.value.cooked ?? q.value.raw;
      if (t) slots.push({ start: q.start, end: q.end, nodeType: "TemplateElement", text: t });
      if (i < node.expressions.length) slots.push(null);
    });
    addMessage(slots, node.start, node.end, () => landing(node) === "shown");
  } });
  for (const node of jsxParents) cands.push({ start: node.start, run: () => {
    const kids = node.children.filter((c: any) => !(c.type === "JSXText" && !c.value.trim()) && !(c.type === "JSXExpressionContainer" && c.expression?.type === "JSXEmptyExpression"));
    if (kids.some((c: any) => c.type === "JSXText") && kids.some((c: any) => c.type !== "JSXText")) {
      addMessage(kids.map((c: any) => (c.type === "JSXText" ? { start: c.start, end: c.end, nodeType: "JSXText", text: jsxCore(c.value).core } : null)), node.start, node.end, () => true);
    }
  } });
  cands.sort((a, b) => a.start - b.start).forEach((c) => c.run());

  // One-character labels ("天", "次", "是") in a place the player reads: text between tags, a shown attribute, a
  // field of a data row that is not id-like, or a value that only ever ends up in one. Two characters there were
  // always translated; one was skipped as "not prose". The same character anywhere else in the code (an argument,
  // an array item) may be data and stays.
  const shownStarts = new Set<number>();
  for (const node of strings) {
    const l = byStart.get(node.start);
    if (l && l.role === "other" && !taken.has(node.start) && hasLetter(l.text, sourceLang) && !isProse(l.text, sourceLang) && l.text.length <= 12 && usable(l) && landing(node) === "shown") shownStarts.add(node.start);
  }
  const oneLetter = (l: TsxLiteral) => (l.role === "display" || shownStarts.has(l.start)) && !isProse(l.text, sourceLang) && hasLetter(l.text, sourceLang) && l.text.length <= 12;
  const singles = lits
    .filter((l) => !taken.has(l.start) && usable(l) && (isProse(l.text, sourceLang) || oneLetter(l)))
    .map((l) => ({ id: "", text: l.text, start: l.start, end: l.end, nodeType: l.nodeType }) as DisplayString);
  return [...singles, ...messages].sort((a, b) => a.start - b.start).map((it, i) => ({ ...it, id: `s${i}` }));
}

/** Cut a translated message back into its literals. Null when its holes are not all there, in order. */
export function splitMessage(parts: NonNullable<DisplayString["parts"]>, translated: string): string[] | null {
  const tokens = translated.split(/\{(\d+)\}/); // text, hole, text, hole, ..., text
  const holes = parts.filter((p) => !p).length;
  if ((tokens.length - 1) / 2 !== holes) return null;
  for (let h = 0; h < holes; h++) if (Number(tokens[h * 2 + 1]) !== h) return null;
  const out: string[] = [];
  let h = 0, placed = false;
  for (const p of parts) {
    if (p) { out.push(placed ? "" : tokens[h * 2]!); placed = true; continue; }
    // Text between two values needs a literal to live in.
    if (!placed && tokens[h * 2]!.trim()) return null;
    h++; placed = false;
  }
  if (!placed && tokens[h * 2]!.trim()) return null;
  return out;
}

export const sameLang = (key: string, lang: string) => { const k = key.toLowerCase().replace("_", "-"); return k === lang || k.startsWith(lang + "-") || (lang === "zh" && k === "cn"); };

/**
 * The platform's yumina-extras helper (voice readout, hold-to-talk, story pictures) carries its own button texts
 * per language and picks them by the `lang` the card passes: `useYuminaExtras(api, { lang: "zh", ... })`.
 * A translated card kept passing the source language, so an English version showed 朗读 / 画这一幕 / 按住说话.
 * Point that option at the target language (a language its table lacks falls back to English inside the helper).
 * Only a literal equal to the source language is touched; `lang: LANG` or another language is the author's choice.
 */
export function retargetExtrasLang(code: string, sourceLang: string, targetLang: string): string {
  if (!code.includes("useYuminaExtras")) return code;
  return code.replace(/(useYuminaExtras\s*\(\s*[A-Za-z_$][\w$]*\s*,\s*\{\s*lang\s*:\s*)(["'])([A-Za-z-]{2,5})\2/g,
    (all, head: string, q: string, lang: string) => (sameLang(lang, sourceLang) ? `${head}${q}${targetLang}${q}` : all));
}

/**
 * A file with a one-language string table and `const LANG = "en"` (the card swaps both per language it ships):
 * after its texts are translated, LANG (and the table's own "lang" field) name the target language. Left alone
 * when LANG picks a sub-table (`T[LANG]`), since that table has no target-language branch to pick.
 */
export function retargetLang(code: string, sourceLang: string, targetLang: string): string {
  let ast: any;
  try { ast = parseTsx(code); } catch { return code; }
  const tables = stringTables(ast.program);
  if (!tables.length || tables.some((t) => t.langs.length)) return code;
  const edits: Array<{ start: number; end: number }> = [];
  let indexed = false;
  const visit = (node: any) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "VariableDeclarator" && node.id?.type === "Identifier" && LANG_CONST.test(node.id.name) && node.init?.type === "StringLiteral" && node.init.value.toLowerCase() === sourceLang) edits.push(node.init);
    if (node.type === "MemberExpression" && node.computed && node.property?.type === "Identifier" && LANG_CONST.test(node.property.name)) indexed = true;
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === "object" && typeof v.type === "string") visit(v);
    }
  };
  visit(ast.program);
  if (indexed || !edits.length) return code;
  // The table's own top-level "lang" field, when it names the source language.
  const findTop = (node: any) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "ObjectExpression" && tables.some((t) => t.start === node.start && t.end === node.end)) {
      for (const p of node.properties) if (/^(lang|locale)$/.test(propKey(p) ?? "") && p.value?.type === "StringLiteral" && p.value.value.toLowerCase() === sourceLang) edits.push(p.value);
      return;
    }
    for (const key of Object.keys(node)) {
      if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(findTop); else if (v && typeof v === "object" && typeof v.type === "string") findTop(v);
    }
  };
  findTop(ast.program);
  let out = code;
  for (const e of edits.sort((a, b) => b.start - a.start)) {
    const q = code[e.start] === "'" ? "'" : '"';
    out = out.slice(0, e.start) + q + targetLang + q + out.slice(e.end);
  }
  return out;
}

export function applyDisplayStrings(code: string, items: DisplayString[], translated: Record<string, string>): string {
  let out = code;
  // A message goes back as its pieces; a piece may come back empty ("Day {0}" leaves nothing after the number).
  const flat: Array<{ start: number; end: number; nodeType: string; next: string; piece: boolean }> = [];
  for (const it of items) {
    const next = translated[it.id];
    if (typeof next !== "string" || !next.trim()) continue;
    if (!it.parts) { flat.push({ start: it.start, end: it.end, nodeType: it.nodeType, next, piece: false }); continue; }
    const pieces = splitMessage(it.parts, next);
    if (!pieces) continue;
    it.parts.filter((p): p is NonNullable<typeof p> => !!p).forEach((p, i) => flat.push({ start: p.start, end: p.end, nodeType: p.nodeType, next: pieces[i]!, piece: true }));
  }
  for (const it of flat.sort((a, b) => b.start - a.start)) {
    const next = it.next;
    const original = code.slice(it.start, it.end);
    let replacement: string;
    if (it.nodeType === "StringLiteral") {
      const q = original[0] === "'" ? "'" : '"';
      replacement = q + next.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), "\\" + q).replace(/\n/g, "\\n") + q;
    } else if (it.nodeType === "TemplateElement") {
      replacement = next.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
    } else {
      // JSX text: keep the surrounding whitespace, and escape what JSX would read as markup. A piece of a message
      // keeps only the line breaks around it: its own spaces are part of the sentence.
      const esc = next.replace(/[{}<>]/g, (c) => ({ "{": "&#123;", "}": "&#125;", "<": "&lt;", ">": "&gt;" })[c]!);
      if (it.piece) { const j = jsxCore(original); replacement = j.lead + esc + j.trail; }
      else { const lead = original.match(/^\s*/)![0], trail = original.match(/\s*$/)![0]; replacement = lead + esc + trail; }
    }
    out = out.slice(0, it.start) + replacement + out.slice(it.end);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Names an interface only shows. `name` is a key-like field (KEY_PROPS): code often looks rows up by it, so its
// values are frozen and never sent for translation. A custom part listing `{ name: '伯瓦根', note: '…' }` and
// showing {h.name} then came out with the note in English and the name in Chinese (12/3). A name the glossary
// translates takes the glossary's form when nothing can match on it: no code reads a `name` in a comparison, scan
// or lookup, the same text is never a key / compared / imported anywhere else in the code, and it is not a state
// value (the caller passes those, variable values included).

const NAME_MATCH_METHODS = new Set(["includes", "startsWith", "endsWith", "indexOf", "lastIndexOf", "has", "get", "test", "match", "search"]);
const NAME_WRAPPERS = new Set(["trim", "toLowerCase", "toUpperCase", "toLocaleLowerCase", "toLocaleUpperCase", "normalize", "toString"]);

function walkNodes(node: any, fn: (n: any) => void): void {
  if (!node || typeof node.type !== "string") return;
  fn(node);
  for (const key of Object.keys(node)) {
    if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "tokens" || key === "comments") continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach((c) => walkNodes(c, fn));
    else if (v && typeof v === "object" && typeof v.type === "string") walkNodes(v, fn);
  }
}

/** Start offsets of the string values of `name:` fields: `{ name: "伯瓦根" }`. */
function nameFieldStarts(program: any): Map<number, string> {
  const out = new Map<number, string>();
  walkNodes(program, (n) => { if (n.type === "ObjectProperty" && !n.computed && propKey(n) === "name" && n.value?.type === "StringLiteral") out.set(n.value.start, n.value.value); });
  return out;
}

/** The values of a file's `name:` fields, for the glossary. */
export function nameFieldValues(code: string): string[] {
  try { return [...nameFieldStarts(parseTsx(code).program).values()]; } catch { return []; }
}

/** Does the code match on a name it reads (h.name === pick, case p.name:, MAP[h.name], picked.includes(name))? */
export function comparesNames(code: string): boolean {
  let program: any;
  try { program = parseTsx(code).program; } catch { return true; }
  // Locals that hold a name: anything called `name`, `{ name: who }` destructured, `const who = h.name`.
  const held = new Set<string>(["name"]);
  const isName = (x: any): boolean => {
    if (!x) return false;
    if (x.type === "TSAsExpression" || x.type === "TSNonNullExpression" || x.type === "ParenthesizedExpression") return isName(x.expression);
    if (x.type === "Identifier") return held.has(x.name);
    if (x.type === "MemberExpression" || x.type === "OptionalMemberExpression") {
      return x.computed ? x.property?.type === "StringLiteral" && x.property.value === "name" : x.property?.name === "name";
    }
    if (x.type === "CallExpression" || x.type === "OptionalCallExpression") {
      const c = x.callee;
      if (c?.type === "Identifier" && c.name === "String") return isName(x.arguments?.[0]);
      if ((c?.type === "MemberExpression" || c?.type === "OptionalMemberExpression") && NAME_WRAPPERS.has(c.property?.name)) return isName(c.object);
    }
    if (x.type === "TemplateLiteral") return x.expressions.some(isName);
    if (x.type === "LogicalExpression") return isName(x.left) || isName(x.right);
    if (x.type === "ConditionalExpression") return isName(x.consequent) || isName(x.alternate);
    return false;
  };
  for (let pass = 0; pass < 2; pass++) walkNodes(program, (n) => {
    if (n.type === "ObjectPattern") for (const p of n.properties ?? []) {
      if (p.type !== "ObjectProperty" || propKey(p) !== "name") continue;
      const v = p.value?.type === "AssignmentPattern" ? p.value.left : p.value;
      if (v?.type === "Identifier") held.add(v.name);
    }
    if (n.type === "VariableDeclarator" && n.id?.type === "Identifier" && isName(n.init)) held.add(n.id.name);
  });
  let hit = false;
  walkNodes(program, (n) => {
    if (hit) return;
    if (n.type === "BinaryExpression" && ["===", "!==", "==", "!=", "in"].includes(n.operator) && (isName(n.left) || isName(n.right))) hit = true;
    else if (n.type === "SwitchStatement" && isName(n.discriminant)) hit = true;
    else if ((n.type === "CallExpression" || n.type === "OptionalCallExpression") && (n.callee?.type === "MemberExpression" || n.callee?.type === "OptionalMemberExpression")
      && NAME_MATCH_METHODS.has(n.callee.property?.name) && (isName(n.callee.object) || (n.arguments ?? []).some(isName))) hit = true;
    else if ((n.type === "MemberExpression" || n.type === "OptionalMemberExpression") && n.computed && isName(n.property)) hit = true;
  });
  return hit;
}

/**
 * Names shown in these pieces of code (pieces that can read each other's data: one custom part, or all of an
 * interface's files) that take their glossary translation. Empty when any piece matches on a name.
 */
export function displayedNameRenames(codes: string[], glossary: Record<string, string>, keep: ReadonlySet<string>): Map<string, string> {
  const out = new Map<string, string>();
  if (codes.some(comparesNames)) return out;
  const names = new Set<string>(), blocked = new Set<string>();
  for (const code of codes) {
    let lits: TsxLiteral[], starts: Map<number, string>;
    try { lits = tsxLiterals(code); starts = nameFieldStarts(parseTsx(code).program); } catch { return new Map(); }
    for (const l of lits) {
      if (l.role === "display" || l.role === "other") continue;
      if (l.role === "key" && starts.has(l.start)) names.add(l.text); else blocked.add(l.text);
    }
  }
  for (const n of names) {
    const to = Object.prototype.hasOwnProperty.call(glossary, n) ? glossary[n] : undefined;
    if (typeof to !== "string" || !to.trim() || to === n || blocked.has(n) || keep.has(n) || keep.has(n.trim())) continue;
    out.set(n, to);
  }
  return out;
}

/** Every literal spelling one of these names, replaced by its translation (code around it unchanged). */
export function applyNameRenames(code: string, renames: ReadonlyMap<string, string>): string {
  if (!renames.size) return code;
  let lits: TsxLiteral[];
  try { lits = tsxLiterals(code); } catch { return code; }
  const items = lits.filter((l) => renames.has(l.text)).map((l, i) => ({ id: `n${i}`, text: l.text, start: l.start, end: l.end, nodeType: l.nodeType }));
  return applyDisplayStrings(code, items, Object.fromEntries(items.map((i) => [i.id, renames.get(i.text)!])));
}

// ---------------------------------------------------------------------------
// Chinese punctuation left in a translated text. A message built in pieces ("… roars to life (" + side + "）。")
// keeps its last piece, which holds no letters, so nothing saw it as untranslated, and the player's message ended
// in "）。". For a Latin-script language, a shown text with no CJK letters gets the plain punctuation instead.

const CJK_PUNCT: Record<string, string> = { "。": ". ", "，": ", ", "、": ", ", "！": "! ", "？": "? ", "：": ": ", "；": "; ", "（": " (", "）": ") ", "【": " [", "】": "] ", "「": "“", "」": "”", "『": "“", "』": "”", "《": "“", "》": "”", "…": "...", "～": "~" };
const CJK_PUNCT_RE = /[。，、！？：；（）【】「」『』《》…～]/;
const CJK_LETTER = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

export function plainPunctuation(code: string, logicValues: ReadonlySet<string>): string {
  let lits: TsxLiteral[];
  try { lits = tsxLiterals(code); } catch { return code; }
  const logicTexts = new Set(lits.filter((l) => l.role === "compare" || l.role === "key" || l.role === "import").map((l) => l.text));
  const todo = lits.filter((l) => (l.role === "display" || l.role === "other") && !logicValues.has(l.text) && !logicTexts.has(l.text)
    && CJK_PUNCT_RE.test(l.text) && !CJK_LETTER.test(l.text) && /[A-Za-z0-9]|^[\s。，、！？：；（）【】「」『』《》…～]+$/.test(l.text));
  let out = code;
  for (const l of todo.sort((a, b) => b.start - a.start)) {
    const raw = code.slice(l.start, l.end);
    const body = l.nodeType === "StringLiteral" ? raw.slice(1, -1) : raw;
    const endsWithSpace = /\s$/.test(body);
    let next = body.replace(/[。，、！？：；（）【】「」『』《》…～]/g, (c) => CJK_PUNCT[c]!).replace(/ {2,}/g, " ");
    next = next.replace(/ +([.,!?:;)\]])/g, "$1");
    if (!endsWithSpace) next = next.replace(/ +$/, "");
    if (next === body) continue;
    out = out.slice(0, l.start) + (l.nodeType === "StringLiteral" ? raw[0] + next + raw[raw.length - 1] : next) + out.slice(l.end);
  }
  return out;
}
