/**
 * Which AI calls does a card's frontend make on its own?
 *
 * A card can ask the model directly from its TSX — `api.ai.complete(...)` for
 * a side actor, `api.ai.decide(...)` for a bounded choice, `api.ai.context(...)`
 * to assemble world direction. 85 of the published cards do, and until now the
 * canvas had no idea: the AI block listed the narrator and the declared
 * stations, and the frontend block showed a phone. The call that drives the
 * whole card (Godot's two companions, 1984's room director) was invisible.
 *
 * Same approach as `variable-read-scan.ts`: a regex over the source, because
 * the engine has no parser and the pattern the docs teach is shallow and
 * stable. We read the FIRST argument object for the handful of literal keys
 * that say what the call touches — which worldbooks, how much lore, whether
 * it rides the session context — and report the rest as unknown rather than
 * guess.
 */

export type FrontendAiCallKind = "complete" | "decide" | "context";

export interface FrontendAiCall {
  /** File the call is written in. */
  file: string;
  /** 1-based line of the call. */
  line: number;
  /** 1-based column of the call on its line. A compiled bundle is one line,
   *  so the line alone does not tell two of its calls apart. */
  column: number;
  kind: FrontendAiCallKind;
  /** Worldbook ids named literally in `worldbookIds: [...]`. */
  worldbookIds: string[];
  /** `worldbookIds` was present but built at runtime (a template literal, a
   *  variable, the shorthand `{ worldbookIds }`) — the call picks its module
   *  per call. */
  dynamicWorldbookIds: boolean;
  /** For a dynamic id written as a template (`still-${who}`): the fixed
   *  part before the first hole. A reader can match it against the card's
   *  worldbook ids to say which modules the call CAN pick. */
  worldbookIdPrefixes: string[];
  /** `includeLorebook` as written; undefined when absent. */
  includeLorebook?: boolean | "all" | "matched";
  /** `context: "session"` — the call rides the player's session (persona,
   *  presets, saved-state lore activation). */
  sessionContext: boolean;
  /** The caller asked for a JSON object / schema answer. */
  json: boolean;
  /** A literal `model:` override, when written as a string. */
  model?: string;
  /** A literal `temperature:` number, when written as one. */
  temperature?: number;
  /** A literal `maxTokens:` number, when written as one. */
  maxTokens?: number;
  /** `temperature` or `maxTokens` is present but computed at runtime. */
  dynamicSampling?: boolean;
  /** `model:` is written but computed at runtime. */
  dynamicModel?: boolean;
  /** With a computed model: the card variable it is read out of just before
   *  the call (`api.variables["unperson-referee-model"]`), so the creator can
   *  change it there. */
  modelVariable?: string;
  /** The code reads the card's entries itself (`api.entries`) just before
   *  the call: it hands the AI lore it picked, not the engine's. */
  picksEntries?: boolean;
  /** A `callAi(` comes just before it: this call is the fallback for when
   *  calling one of the card's AIs did not answer (1984's referee), not an
   *  AI of its own. */
  fallbackOfCallAi?: boolean;
  /** What the code calls this AI in its own words, read off a message next
   *  to the call ("The referee timed out." gives "referee"). */
  label?: string;
  /** What it is asked to do: the first sentence of the instructions the call
   *  sends, when they are written out in the code ("You read one answer in an
   *  interrogation…"). */
  purpose?: string;
  /** The instruction text itself, as written (holes shown as …). */
  instructions?: string;
  /** What the code hands the function that builds the messages
   *  (`transcript`, `facts`, `ledger`…). */
  inputs?: string[];
  /** Entry tags the code picks the lore it sends by (`actor:referee`). */
  tags?: string[];
  /** The fields its JSON answer must have. */
  returns?: string[];
  /** The function of the card's own code this AI is asked from (`senatorTurn`): set by
   *  `aiCallsByFunction`, where every call made in one function is one AI. */
  fn?: string;
  /** How many calls in the code that one AI stands for (its retries, its backups). */
  sites?: number;
}

/** How far before a call its arguments are looked for when they are built
 *  in variables first (1984's referee builds them a few hundred characters
 *  up). Short enough that an unrelated read further up the file is not it. */
const LEAD = 1500;
const MODEL_VARIABLE = /\bvariables\s*(?:\?\.\s*)?(?:\[\s*["']([^"']*model[^"']*)["']\s*\]|\.\s*([A-Za-z_$][\w$]*model[\w$]*))/gi;
const READS_ENTRIES = /\bapi\s*\??\.\s*entries\b/;
const CALLS_AI = /\bcallAi\s*\(/;

// A member access, optional or not: `.`, `?.`, with any spacing.
const DOT = String.raw`\s*\??\.\s*`;
// `api.ai.complete(`, `api?.ai?.complete(`, `api.ai.complete?.(`.
const CALL = new RegExp(String.raw`\b([A-Za-z_$][\w$]*)${DOT}ai${DOT}(complete|decide|context)\s*(?:\?\.\s*)?\(`, "g");
/** Cheap gate before a file is lexed at all: an `ai` somewhere, and a call
 *  to one of the three methods under any name (`model.decide(` once `ai` has
 *  been pulled out as `model`). */
const MAYBE_AI = /\bai\b/;
const MAYBE_CALL = /\b(?:complete|decide|context)\s*(?:\?\.\s*)?\(/;

type Range = [start: number, end: number];

const REGEX_AFTER = new Set("(,=:[!&|?{};+-*%~^".split(""));
const REGEX_AFTER_WORD = new Set([
  "return", "typeof", "case", "do", "else", "in", "of", "void", "yield", "await", "delete", "instanceof", "new", "throw",
]);
const isIdent = (ch: string | undefined) => ch !== undefined && /[\w$]/.test(ch);

/**
 * The comment and literal spans of a source file, found in one pass. Not a
 * parser — enough of a lexer that a call written in a comment or a string is
 * not taken for a real one, and that the apostrophe in a `// don't` does not
 * open a "string" that runs on into the next call.
 *
 * Hand-written TSX has text a JS lexer does not expect (JSX's `Don't`,
 * `</div>`), so a quote or a regex that does not close on its own line is
 * taken for plain text rather than a literal: a JS string or regex cannot
 * span lines, and guessing wrong then costs one line instead of the file.
 */
function lexSpans(src: string): { comments: Range[]; literals: Range[] } {
  const comments: Range[] = [];
  const literals: Range[] = [];
  const holes: number[] = []; // brace depth each open `${` hole returns to
  const n = src.length;
  let depth = 0;
  let last = ""; // last significant code character
  let i = 0;

  // Template text from `from` (just past a backtick or a hole's `}`) to the
  // closing backtick or the next `${`. Returns where code resumes.
  const template = (from: number): number => {
    let j = from;
    while (j < n) {
      const ch = src[j]!;
      if (ch === "\\") { j += 2; continue; }
      if (ch === "`") { literals.push([from, j]); last = "`"; return j + 1; }
      if (ch === "$" && src[j + 1] === "{") {
        literals.push([from, j]);
        holes.push(depth);
        depth++;
        last = "{";
        return j + 2;
      }
      j++;
    }
    literals.push([from, n]);
    return n;
  };

  const wordBefore = (at: number): string => {
    let e = at;
    while (e > 0 && /\s/.test(src[e - 1]!)) e--;
    let s = e;
    while (s > 0 && isIdent(src[s - 1])) s--;
    return src.slice(s, e);
  };

  while (i < n) {
    const ch = src[i]!;
    if (ch === "/" && src[i + 1] === "/") {
      const e = src.indexOf("\n", i);
      const end = e < 0 ? n : e;
      comments.push([i, end]);
      i = end;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      const end = e < 0 ? n : e + 2;
      comments.push([i, end]);
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < n && src[j] !== ch && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      if (j < n && src[j] === ch) {
        literals.push([i + 1, j]);
        last = ch;
        i = j + 1;
        continue;
      }
      // Unclosed on its line: JSX text, not a string.
      i++;
      continue;
    }
    if (ch === "`") { i = template(i + 1); continue; }
    if (ch === "/" && (last === "" || REGEX_AFTER.has(last) || (isIdent(last) && REGEX_AFTER_WORD.has(wordBefore(i))))) {
      let j = i + 1;
      let inClass = false;
      while (j < n && src[j] !== "\n") {
        const c = src[j]!;
        if (c === "\\") { j += 2; continue; }
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        else if (c === "/" && !inClass) break;
        j++;
      }
      if (j < n && src[j] === "/") {
        literals.push([i + 1, j]);
        last = "/";
        i = j + 1;
        while (i < n && isIdent(src[i])) i++;
        continue;
      }
      // No closing slash on the line: a division, or a JSX `</`.
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (holes.length > 0 && holes[holes.length - 1] === depth) {
        holes.pop();
        i = template(i + 1);
        continue;
      }
    }
    if (!/\s/.test(ch)) last = ch;
    i++;
  }
  return { comments, literals };
}

/** `src` with the given spans blanked to spaces — same length, newlines kept,
 *  so every index and line number still points at the original. */
function blank(src: string, spans: Range[]): string {
  if (spans.length === 0) return src;
  const parts: string[] = [];
  let at = 0;
  for (const [s, e] of spans) {
    if (e <= s) continue;
    parts.push(src.slice(at, s), src.slice(s, e).replace(/[^\n]/g, " "));
    at = e;
  }
  parts.push(src.slice(at));
  return parts.join("");
}

/** The span of a call's first argument, matched on the literal-free code so
 *  no bracket inside a string or a comment counts. Bounded so a pathological
 *  file cannot stall the scan. */
function firstArgumentSpan(code: string, openParen: number, limit = 4000): Range {
  let depth = 0;
  const end = Math.min(code.length, openParen + limit);
  for (let i = openParen; i < end; i++) {
    const ch = code[i]!;
    if (ch === "(" || ch === "{" || ch === "[") depth++;
    else if (ch === ")" || ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) return [openParen + 1, i];
    }
  }
  return [openParen + 1, end];
}

/** Line and column of each index, handed in ascending order: one walk over
 *  the file however many calls it holds (it used to recount from the top for
 *  every call). */
function positions(source: string, indices: number[]): Array<{ line: number; column: number }> {
  const out: Array<{ line: number; column: number }> = [];
  let line = 1;
  let lineStart = 0;
  let at = 0;
  for (const index of indices) {
    for (; at < index; at++) {
      if (source.charCodeAt(at) === 10) { line++; lineStart = at + 1; }
    }
    out.push({ line, column: index - lineStart + 1 });
  }
  return out;
}

/** Names the sandbox's `ai` namespace was pulled out under:
 *  `const { ai } = api`, `const { ai: model } = useYumina()`, `const ai = api.ai`. */
/**
 * Every `{ … ai … } =` in the code: the braces' inside and whether `this`
 * follows the `=`. The same matches as
 * `/\{([^{}]*\bai\b[^{}]*)\}\s*=(?![=>])\s*(this\b)?/g`, found in one pass: that
 * regex went back over the whole text after a `{` once for every `ai` in it
 * when no `}` came (a 40,000-character stretch took 0.4 s, four times the time
 * of half as much).
 */
export function aiDestructures(code: string): Array<{ inner: string; self: boolean }> {
  const out: Array<{ inner: string; self: boolean }> = [];
  const tail = /\s*=(?![=>])\s*(this\b)?/y;
  for (let open = code.indexOf("{"); open >= 0;) {
    let close = open + 1;
    while (close < code.length && code[close] !== "{" && code[close] !== "}") close++;
    if (code[close] !== "}") { open = close < code.length ? close : -1; continue; }
    const inner = code.slice(open + 1, close);
    tail.lastIndex = close + 1;
    const m = /\bai\b/.test(inner) ? tail.exec(code) : null;
    if (m) out.push({ inner, self: m[1] !== undefined });
    open = code.indexOf("{", m ? tail.lastIndex : close + 1);
  }
  return out;
}

function aiAliases(code: string): string[] {
  const names = new Set<string>();
  let m: RegExpExecArray | null;
  for (const { inner, self } of aiDestructures(code)) {
    if (self) continue;
    for (const part of inner.split(",")) {
      const p = /^\s*ai\s*(?::\s*([A-Za-z_$][\w$]*))?\s*(?:=[^,]*)?$/.exec(part);
      if (p) names.add(p[1] ?? "ai");
    }
  }
  const assign = new RegExp(
    String.raw`(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*(?:(this)|[A-Za-z_$][\w$]*)(?:${DOT}[A-Za-z_$][\w$]*)*?${DOT}ai(?![\w$]|\s*\??\.|\s*\()`,
    "g",
  );
  while ((m = assign.exec(code)) !== null) if (!m[2]) names.add(m[1]!);
  return [...names];
}

const STRING_LITERAL = /["']([^"']+)["']/g;

/** What follows `key:` in the argument, as written. The key is looked for in
 *  the literal-free code, so a `worldbookIds:` inside a string is not it. */
function afterKey(argCode: string, argText: string, key: string): string | null {
  const k = new RegExp(String.raw`\b${key}\s*:`).exec(argCode);
  return k ? argText.slice(k.index + k[0].length).replace(/^\s+/, "") : null;
}

/** Results per files object. The editor keeps the same object until the
 *  interface code itself changes, and the canvas asks about it from every
 *  situation's AI block, the Context form and the custom panels on each
 *  edit anywhere in the card: a 2MB bundle was scanned dozens of times a
 *  keystroke. The result is shared, so callers must not mutate it. */
const scanned = new WeakMap<Record<string, string>, readonly FrontendAiCall[]>();

export function extractAiCallsFromFiles(files: Record<string, string>): FrontendAiCall[] {
  const hit = scanned.get(files);
  if (hit) return hit as FrontendAiCall[];
  const calls = scanFiles(files);
  scanned.set(files, calls);
  return calls;
}

function scanFiles(files: Record<string, string>): FrontendAiCall[] {
  const calls: FrontendAiCall[] = [];
  for (const [file, source] of Object.entries(files)) {
    if (typeof source !== "string" || !MAYBE_AI.test(source) || !MAYBE_CALL.test(source)) continue;
    // A compiled bundle keeps the shape (`X.ai.complete(`), so this works on
    // a 2MB single-file card as well as on hand-written modules.
    const { comments, literals } = lexSpans(source);
    // `text` keeps the strings (the ids are read out of it); `code` blanks
    // them too, and is where calls, brackets and keys are looked for.
    const lexed = scanSource(file, source, blank(source, comments), blank(source, [...comments, ...literals].sort((a, b) => a[0] - b[0])));
    // The lexer is not a parser: in a minified bundle a shader in a template,
    // or a regex full of quotes, can make it take a long run of real code for
    // a string, and every call inside that run vanishes (1984: all five of
    // its AIs; the canvas showed none of them). The raw source is read again
    // for calls on an alias pulled out of `.ai` (`Pt=r?.ai` … `Pt.complete(`),
    // which text in a string rarely is; one in a comment still does not count.
    const have = new Set(lexed.map((c) => `${c.line}:${c.column}`));
    const inComment = (call: FrontendAiCall) => comments.some(([a, b]) => {
      const at = offsetOf(source, call.line, call.column);
      return a <= at && at < b;
    });
    const missed = scanSource(file, source, source, source, true).filter((c) => !have.has(`${c.line}:${c.column}`) && !inComment(c));
    calls.push(...[...lexed, ...missed].sort((x, y) => x.line - y.line || x.column - y.column));
  }
  return calls;
}

/** Character offset of a 1-based line and column. */
function offsetOf(source: string, line: number, column: number): number {
  let at = 0;
  for (let l = 1; l < line; l++) {
    const next = source.indexOf("\n", at);
    if (next < 0) break;
    at = next + 1;
  }
  return at + column - 1;
}

/** True when `code` has a `.` before `at` with only whitespace between
 *  (what the lookbehind `(?<!\.\s*)` rejected). */
export function afterDot(code: string, at: number): boolean {
  let i = at - 1;
  while (i >= 0 && /\s/.test(code[i]!)) i--;
  return i >= 0 && code[i] === ".";
}

/** `aliasOnly`: only calls on a name pulled out of `.ai`, for the raw read. */
function scanSource(file: string, source: string, text: string, code: string, aliasOnly = false): FrontendAiCall[] {
  const calls: FrontendAiCall[] = [];
  {

    const found: Array<{ index: number; open: number; kind: FrontendAiCallKind }> = [];
    let m: RegExpExecArray | null;
    CALL.lastIndex = 0;
    while (!aliasOnly && (m = CALL.exec(code)) !== null) {
      const root = m[1]!;
      // `this.ai.complete` inside a class, or a type annotation `ai: {...}`,
      // are not calls on the sandbox API. Everything else is accepted: cards
      // alias the api under any name (`requestAPI`, `y`, `yumina`).
      if (root === "this" || root === "type") continue;
      found.push({ index: m.index, open: m.index + m[0].length - 1, kind: m[2] as FrontendAiCallKind });
    }
    const aliases = aiAliases(code);
    if (aliases.length > 0) {
      // A bare `ai.complete(` counts only under a name the file pulled `ai`
      // out as, and never as the tail of `x.ai.complete(` (counted above).
      // No regex sweeps the whole file here. `(?<!\.\s*)` in a global regex
      // over a 2.6MB card froze the server for good (12/8 01:34 and 02:18 UTC,
      // every replica the Studio assistant scanned that card on). Each alias is
      // found with indexOf and the rest is matched anchored at that spot, so
      // the cost is linear in the file whatever the regex engine does; the
      // answers are the ones the sweeping regex gave.
      const tail = new RegExp(String.raw`(?![\w$])${DOT}(complete|decide|context)\s*(?:\?\.\s*)?\(`, "y");
      const hits: Array<{ index: number; open: number; kind: FrontendAiCallKind }> = [];
      for (const name of aliases) {
        for (let at = code.indexOf(name); at >= 0; at = code.indexOf(name, at + 1)) {
          if (at > 0 && /[\w$]/.test(code[at - 1]!)) continue;
          if (afterDot(code, at)) continue;
          tail.lastIndex = at + name.length;
          const t = tail.exec(code);
          if (!t) continue;
          hits.push({ index: at, open: tail.lastIndex - 1, kind: t[1] as FrontendAiCallKind });
        }
      }
      // The sweeping regex reported each start once, the first alias (in
      // `aliases` order) that matched there, and never a start inside a match.
      hits.sort((a, b) => a.index - b.index);
      let next = 0;
      const firstAt = new Map<number, (typeof hits)[number]>();
      for (const h of hits) if (!firstAt.has(h.index)) firstAt.set(h.index, h);
      for (const h of [...firstAt.values()].sort((a, b) => a.index - b.index)) {
        if (h.index < next) continue;
        found.push(h);
        next = h.open + 1;
      }
      found.sort((a, b) => a.index - b.index);
    }
    const at = positions(source, found.map((f) => f.index));

    found.forEach(({ index, open, kind }, n) => {
      calls.push(buildCall(file, source, text, code, index, kind, at[n]!, firstArgumentSpan(code, open)));
    });
  }
  return calls;
}

/** One call's record, read off its argument (`span`, in `code`'s indices). */
function buildCall(file: string, source: string, text: string, code: string, index: number, kind: FrontendAiCallKind,
  pos: { line: number; column: number }, span: Range): FrontendAiCall {
  {
      const [a, b] = span;
      const arg = text.slice(a, b);
      const argCode = code.slice(a, b);
      const call: FrontendAiCall = {
        file, line: pos.line, column: pos.column, kind,
        worldbookIds: [], dynamicWorldbookIds: false, worldbookIdPrefixes: [],
        sessionContext: /^["']session["']/.test(afterKey(argCode, arg, "context") ?? ""),
        json: /\bresponseFormat\s*:/.test(argCode),
      };
      const books = afterKey(argCode, arg, "worldbookIds");
      if (books !== null) {
        const body = /^(\[[^\]]*\]|[^,}\n]+)/.exec(books)?.[1] ?? "";
        if (body.startsWith("[")) {
          const ids: string[] = [];
          let s: RegExpExecArray | null;
          STRING_LITERAL.lastIndex = 0;
          while ((s = STRING_LITERAL.exec(body)) !== null) ids.push(s[1]!);
          // A template literal or an identifier inside the array means at
          // least one id is computed.
          call.dynamicWorldbookIds = /`|[A-Za-z_$][\w$]*\s*(?:,|\])/.test(body.replace(/["'][^"']*["']/g, ""));
          call.worldbookIds = ids;
          const prefixes: string[] = [];
          const tpl = /`([^`$]*)\$\{/g;
          let p: RegExpExecArray | null;
          while ((p = tpl.exec(body)) !== null) if (p[1]) prefixes.push(p[1]);
          call.worldbookIdPrefixes = prefixes;
        } else {
          call.dynamicWorldbookIds = true;
        }
      } else if (/[{,]\s*worldbookIds\s*(?=[,}])/.test(argCode)) {
        // `{ messages, worldbookIds }` — the shorthand names a variable, so
        // the ids are whatever it holds when the call runs. It used to read
        // as "no worldbooks named, not dynamic": a call that picks its module
        // drawn as one that picks none.
        call.dynamicWorldbookIds = true;
      }
      const lore = /^(true|false|["'](?:all|matched)["'])/.exec(afterKey(argCode, arg, "includeLorebook") ?? "");
      if (lore) {
        const v = lore[1]!;
        call.includeLorebook = v === "true" ? true : v === "false" ? false : (v.slice(1, -1) as "all" | "matched");
      }
      const modelRaw = afterKey(argCode, arg, "model");
      const model = /^["']([^"']+)["']/.exec(modelRaw ?? "");
      const lead = Math.max(0, index - LEAD);
      if (model) call.model = model[1]!;
      else if (modelRaw !== null || /[{,]\s*model\s*(?=[,}])/.test(argCode)) {
        call.dynamicModel = true;
        let v: RegExpExecArray | null, last: string | undefined;
        MODEL_VARIABLE.lastIndex = 0;
        const window = text.slice(lead, b);
        while ((v = MODEL_VARIABLE.exec(window)) !== null) last = v[1] ?? v[2];
        if (last) call.modelVariable = last;
      }
      if (READS_ENTRIES.test(code.slice(lead, b))) call.picksEntries = true;
      if (CALLS_AI.test(code.slice(lead, index))) call.fallbackOfCallAi = true;
      for (const key of ["temperature", "maxTokens"] as const) {
        const raw = afterKey(argCode, arg, key);
        if (raw === null) {
          if (new RegExp(String.raw`[{,]\s*${key}\s*(?=[,}])`).test(argCode)) call.dynamicSampling = true;
          continue;
        }
        const num = /^(-?\d+(?:\.\d+)?)(?=\s*[,}\n])/.exec(raw);
        if (num) call[key] = Number(num[1]);
        else call.dynamicSampling = true;
      }
      const label = labelOf(source, index);
      if (label) call.label = label;
      Object.assign(call, describeCallAt(source, index));
      // Fields it must answer with: a JSON answer, though the format is set in
      // the builder rather than in the call's own argument.
      if (call.returns?.length) call.json = true;
      return call;
  }
}

/** A message the code shows when this AI fails ("The referee timed out.",
 *  "unperson ministry judge failed"): its subject is what the code calls it.
 *  The one just after the call is its own; failing that, the nearest before. */
const LABEL = /["'`](?:the\s+)?([a-z][a-z ]{2,30}?)\s+(?:timed out|failed)\b/gi;
function labelOf(source: string, at: number): string | undefined {
  LABEL.lastIndex = 0;
  const next = LABEL.exec(source.slice(at, at + 700));
  if (next) return next[1]!.trim();
  let last: string | undefined;
  const before = source.slice(Math.max(0, at - 400), at);
  LABEL.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LABEL.exec(before)) !== null) last = m[1]!.trim();
  return last;
}

/** An instruction telling a model who it is or what to do. */
// A full stop after one capital ("U.S.", "J. Smith") does not end the sentence.
const INSTRUCTION = /["'`}]\s*((?:You |Your job|Write |Reply |Return |Translate |Summari[sz]e |你是|你要|请你)(?:[^"'`$.。!?！？]|(?<=(?:^|[^A-Za-z])[A-Z])\.|\.(?=[A-Za-z\d])|(?<=[A-Za-z])'(?=[a-z])){30,}?(?<!(?:^|[^A-Za-z])[A-Z])[.。!?！？](?![A-Za-z\d]))/;
/** The whole instruction text, up to the end of its literal. */
const INSTRUCTION_TEXT = /["'`}]\s*((?:You |Your job|Write |Reply |Return |Translate |Summari[sz]e |你是|你要|请你)[^"'`]{30,})/;
/** A function that builds what is sent to a model, not just text for it. */
const BUILDS_MESSAGES = /\bmessages\s*:|role\s*:\s*["']system["']|\binstructions\s*:/;
const CALLED = /(?<![\w$.])([A-Za-z_$][\w$]{0,40})\s*\(/g;
const NOT_A_BUILDER = /^(?:if|for|while|switch|catch|function|return|typeof|await|new|Promise|String|Number|Math|JSON|setTimeout|clearTimeout|Object|Array|Error|Boolean|Date|Set|Map|race|then|slice|map|filter|join|replace|trim|push|find|some|every|includes|split|concat|parseInt|parseFloat|requestAnimationFrame)$/;
/** A tag the code picks entries by (`(e.tags ?? []).includes("actor:referee")`). */
const TAG = /\.includes\(\s*["']([a-z][\w-]*:[\w-]+)["']\s*\)/g;
/** The fields a JSON answer must have. */
const REQUIRED = /\brequired\s*:\s*\[([^\]]{1,400})\]/;
const escapeId = (name: string) => name.replace(/\$/g, "\\$");

/** Where `function NAME(` is defined, and its first few thousand characters. */
function bodyOf(source: string, name: string): { at: number; body: string } | null {
  const def = new RegExp(String.raw`function\s+${escapeId(name)}\s*\(`).exec(source);
  return def ? { at: def.index, body: functionText(source, def.index) } : null;
}

/** A function's own text, from `function` to its closing brace: two builders
 *  written side by side must not lend each other their answers. Brackets are
 *  counted without regard to strings, so a brace inside one can end it early;
 *  never longer than 8000 characters. */
function functionText(source: string, at: number): string {
  const limit = Math.min(source.length, at + 8000);
  let i = source.indexOf("(", at);
  if (i < 0) return source.slice(at, limit);
  let depth = 0;
  for (; i < limit; i++) {
    const ch = source[i];
    if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) break;
  }
  const open = source.indexOf("{", i);
  if (open < 0 || open >= limit) return source.slice(at, limit);
  depth = 0;
  for (let j = open; j < limit; j++) {
    const ch = source[j];
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return source.slice(at, j + 1);
  }
  return source.slice(at, limit);
}

/** The fields a JSON answer must have: the schema written in the builder, or
 *  the one it names (`json_schema: dT`) and defines elsewhere. */
function requiredFields(source: string, body: string): string[] | undefined {
  const read = (text: string) => {
    const r = REQUIRED.exec(text);
    return r ? [...r[1]!.matchAll(/["']([^"']+)["']/g)].map((x) => x[1]!) : undefined;
  };
  const named = /\bjson_schema\s*:\s*([A-Za-z_$][\w$]*)|\bresponseFormat\s*:\s*([A-Za-z_$][\w$]*)/.exec(body);
  const name = named?.[1] ?? named?.[2];
  if (name) {
    const def = new RegExp(String.raw`(?<![\w$.])${escapeId(name)}\s*=`).exec(source);
    if (def) return read(source.slice(def.index, def.index + 2500));
  }
  return /responseFormat|json_schema/.test(body) ? read(body) : undefined;
}

/** The functions a stretch of code calls, nearest the end first. */
function calledIn(text: string): string[] {
  const names: string[] = [];
  let m: RegExpExecArray | null;
  CALLED.lastIndex = 0;
  while ((m = CALLED.exec(text)) !== null) if (!NOT_A_BUILDER.test(m[1]!)) names.push(m[1]!);
  return [...new Set(names.reverse())];
}

/** The keys of the first object a function takes (`function mb({persona, world, …})`,
 *  `function M5(r, {manner, transcript, facts} = {})`): what it is handed to build from. */
function paramKeys(body: string): string[] {
  const open = body.indexOf("(");
  const brace = body.indexOf("{", open);
  const close = body.indexOf(")", open);
  if (open < 0 || brace < 0 || (close >= 0 && close < brace)) return [];
  const keys: string[] = [];
  let depth = 0;
  let part = "";
  for (let i = brace + 1; i < body.length && i < brace + 2000; i++) {
    const ch = body[i]!;
    if (ch === "{" || ch === "[" || ch === "(") depth++;
    else if (ch === "}" || ch === "]" || ch === ")") {
      if (depth === 0) { keys.push(part); break; }
      depth--;
    }
    if (ch === "," && depth === 0) { keys.push(part); part = ""; continue; }
    part += ch;
  }
  return keys.map((p) => /^\s*([A-Za-z_$][\w$]*)/.exec(p)?.[1]).filter((k): k is string => !!k && k.length > 1);
}

export interface CallDescription {
  purpose?: string;
  instructions?: string;
  inputs?: string[];
  tags?: string[];
  returns?: string[];
}

/**
 * What a model call is asked, read off the code around it: the function that
 * builds its messages is usually called just before it (1984 builds each AI's
 * messages in a function of its own), and the entries it reads are picked by
 * tag in a function that one calls. The nearest builder is this call's.
 */
export function describeCallAt(source: string, at: number): CallDescription {
  const lead = source.slice(Math.max(0, at - LEAD), at);
  const out: CallDescription = {};
  const tags = new Set<string>();
  const addTags = (text: string) => {
    let m: RegExpExecArray | null;
    TAG.lastIndex = 0;
    while ((m = TAG.exec(text)) !== null) tags.add(m[1]!);
  };
  addTags(lead);
  let builder: { name: string; body: string } | null = null;
  const names = calledIn(lead).slice(0, 16);
  for (const name of names) {
    const found = bodyOf(source, name);
    if (found && BUILDS_MESSAGES.test(found.body.slice(0, 3000))) { builder = { name, body: found.body }; break; }
  }
  // The functions called alongside the builder, and those they call: where
  // the entries handed over are picked (1984's referee: `world: Fb(api.entries)`).
  for (const name of names) {
    const found = bodyOf(source, name);
    if (!found) continue;
    addTags(found.body.slice(0, 1500));
    for (const inner of calledIn(found.body.slice(0, 1500)).slice(0, 8)) {
      const deeper = bodyOf(source, inner);
      if (deeper) addTags(deeper.body.slice(0, 1200));
    }
  }
  if (builder) {
    const text = INSTRUCTION_TEXT.exec(builder.body)?.[1];
    const sentence = INSTRUCTION.exec(builder.body)?.[1];
    if (sentence) out.purpose = tidy(sentence);
    if (text) out.instructions = tidyText(text);
    const keys = paramKeys(builder.body);
    if (keys.length) out.inputs = keys;
    const fields = requiredFields(source, builder.body);
    if (fields?.length) out.returns = fields;
  } else {
    const near = source.slice(Math.max(0, at - 300), at + 300);
    const sentence = INSTRUCTION.exec(near)?.[1];
    if (sentence) out.purpose = tidy(sentence);
  }
  if (tags.size) out.tags = [...tags];
  return out;
}

function decode(s: string): string {
  return s.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function tidy(sentence: string): string {
  const one = decode(sentence).replace(/\s+/g, " ").trim();
  return one.length > 160 ? `${one.slice(0, 157)}…` : one;
}

function tidyText(text: string): string {
  const one = decode(text).replace(/\$\{[^}]*\}/g, "…").replace(/\$\{[^}]*$/, "…").replace(/[ \t]+/g, " ").trim();
  return one.length > 1500 ? `${one.slice(0, 1497)}…` : one;
}

export interface LiveVoiceCall extends CallDescription {
  file: string;
  line: number;
}

/** A live voice conversation the screen opens (`api.realtimeVoice.start({ instructions, … })`):
 *  where it starts, and what it is told, read the same way as a model call. */
export function liveVoiceCalls(files: Record<string, string>): LiveVoiceCall[] {
  const out: LiveVoiceCall[] = [];
  for (const [file, source] of Object.entries(files)) {
    if (typeof source !== "string" || !/\brealtimeVoice\b/.test(source)) continue;
    const start = /\.start\s*\(\s*\{[^}]{0,200}?\binstructions\s*:/g;
    let m: RegExpExecArray | null;
    while ((m = start.exec(source)) !== null) {
      const line = source.slice(0, m.index).split("\n").length;
      const described = describeCallAt(source, m.index);
      // `instructions: Y` where `Y = Zm({ personnel, entries, recent… })` a little
      // up: Zm is what the conversation is told, its keys what it is handed.
      const variable = /\binstructions\s*:\s*([A-Za-z_$][\w$]*)/.exec(source.slice(m.index, m.index + 400))?.[1];
      const built = variable
        ? new RegExp(String.raw`(?<![\w$.])${escapeId(variable)}\s*=\s*([A-Za-z_$][\w$]*)\s*\(`).exec(source.slice(Math.max(0, m.index - LEAD), m.index))
        : null;
      const builder = built ? bodyOf(source, built[1]!) : null;
      if (builder) {
        const keys = paramKeys(builder.body);
        if (keys.length) described.inputs = keys;
        const sentence = INSTRUCTION.exec(builder.body)?.[1];
        if (sentence && !described.purpose) described.purpose = tidy(sentence);
      }
      out.push({ file, line, ...described });
    }
  }
  return out;
}


// ── one AI per function ──

/** A hand-written file: a bundle's lines run to thousands of characters, and
 *  its function names are a minifier's, so it is read call by call. */
const HAND_WRITTEN_LINE = 300;
/** A closure shorter than this (a retry, a racer, `onDelta`) is part of the
 *  function around it, not an AI of its own. */
const SMALL_FUNCTION = 700;
/** Names a function gets for being a try, not for what it does. */
const MINIFIED_NAME = /^[\w$]{1,2}$|^(?=[\w$]*[A-Z\d$])[\w$]{3}$/;
const GENERIC_NAME = /^(?:once|go|run|ask|attempt|try\w*|retry|again|call|fire|send|request|doIt|exec|work|step|inner|write|fn|cb|handler|callback|f|g|h)$/i;
const NOT_A_NAME = /^(?:if|for|while|switch|catch|function|return|typeof|await|new|do|else|try|with|super|constructor|render|get|set|static|async)$/;
const HEADERS = [
  // function name(…) {
  /(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g,
  // const name = function (…) {   /   const name = async (…) => {   /   const name = x => {
  /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;\n]{0,80})?=\s*(?:async\s+)?(?:function\b[^(]*\(|\(|[A-Za-z_$][\w$]*\s*=>)/g,
  // a method: name(…) {
  /(?:^|[\s,{;])(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*(?::[^{;=\n]{0,80})?\{/g,
];

interface CodeFunction {
  name: string; start: number; open: number; end: number; params: string[];
  /** Written as an object's method (`post(path, body) {`): called as `x.post(…)`. */
  method?: boolean;
}

/** Each `{`'s matching `}` in literal-free code, in one pass. */
function braces(code: string): Map<number, number> {
  const out = new Map<number, number>();
  const stack: number[] = [];
  for (let i = 0; i < code.length; i++) {
    const ch = code.charCodeAt(i);
    if (ch === 123) stack.push(i);
    else if (ch === 125 && stack.length) out.set(stack.pop()!, i);
  }
  return out;
}

/** The parameter names in `(…)` from `open`: `(api, opts = {}, { a, b })` gives api, opts, a, b. */
function paramsAt(code: string, open: number): { names: string[]; close: number } {
  let depth = 0;
  let i = open;
  for (; i < code.length && i < open + 600; i++) {
    const ch = code[i];
    if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) break;
  }
  const inner = code.slice(open + 1, i);
  const names = [...inner.matchAll(/(?:^|[,{(\s])\.{0,3}([A-Za-z_$][\w$]*)\s*(?=[,=:})]|$)/g)].map((m) => m[1]!).filter((n) => !NOT_A_NAME.test(n));
  return { names: [...new Set(names)], close: i };
}

/** The named functions of a file with a body in braces, from literal-free code. */
function functionsOf(code: string): CodeFunction[] {
  const match = braces(code);
  const out: CodeFunction[] = [];
  const seen = new Set<number>();
  HEADERS.forEach((re, kind) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(code)) !== null) {
      const name = m[1]!;
      if (NOT_A_NAME.test(name)) continue;
      const nameAt = m.index + m[0].indexOf(name);
      if (afterDot(code, nameAt)) continue;
      const head = m[0];
      const one = /([A-Za-z_$][\w$]*)\s*=>$/.exec(head);
      let params: string[] = [];
      let after = m.index + head.length;
      if (one) params = [one[1]!];
      else {
        const paren = code.indexOf("(", nameAt + name.length);
        if (paren < 0 || paren > m.index + head.length) continue;
        const p = paramsAt(code, paren);
        params = p.names;
        after = p.close + 1;
      }
      const rest = /^\s*(?::[^{;=\n]{0,80})?(?:=>\s*)?\{/.exec(code.slice(after, after + 120));
      if (!rest) continue;
      const open = after + rest[0].length - 1;
      const end = match.get(open);
      if (end === undefined || seen.has(open)) continue;
      seen.add(open);
      out.push({ name, start: m.index, open, end, params, ...(kind === 2 ? { method: true } : {}) });
    }
  });
  return out.sort((x, y) => x.start - y.start);
}

/** The innermost function in `fns` around `at` that passes `ok`. */
function around(fns: CodeFunction[], at: number, ok: (f: CodeFunction) => boolean = () => true): CodeFunction | undefined {
  let best: CodeFunction | undefined;
  for (const f of fns) if (f.open < at && at < f.end && ok(f) && (!best || f.open > best.open)) best = f;
  return best;
}

/** The arguments of the call whose `(` is at `open`: each one's span. */
function argumentSpans(code: string, open: number, limit = 6000): Range[] {
  const out: Range[] = [];
  let depth = 0;
  let from = open + 1;
  const end = Math.min(code.length, open + limit);
  for (let i = open; i < end; i++) {
    const ch = code[i]!;
    if (ch === "(" || ch === "{" || ch === "[") depth++;
    else if (ch === ")" || ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) { if (code.slice(from, i).trim()) out.push([from, i]); return out; }
    } else if (ch === "," && depth === 1) { out.push([from, i]); from = i + 1; }
  }
  return out;
}

/** Names a function builds from its parameters (`var first = Object.assign({…}, opts)`). */
function derived(code: string, f: CodeFunction): Set<string> {
  const names = new Set(f.params);
  const body = code.slice(f.open, Math.min(f.end, f.open + 12000));
  const decl = /(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]{1,300})/g;
  let m: RegExpExecArray | null;
  for (let pass = 0; pass < 2; pass++) {
    decl.lastIndex = 0;
    while ((m = decl.exec(body)) !== null) if ([...names].some((n) => new RegExp(String.raw`(?<![\w$.])${escapeId(n)}(?![\w$])`).test(m![2]!))) names.add(m[1]!);
  }
  return names;
}

/** `text` names one of `names` itself: `opts`, `...opts`, not `x.opts`. */
const usesAny = (text: string, names: Set<string>) => [...names].some((n) => {
  for (const m of text.matchAll(new RegExp(String.raw`(?<![\w$])${escapeId(n)}(?![\w$])`, "g"))) {
    const before = text.slice(Math.max(0, m.index - 3), m.index);
    if (!/[^.]\.\s*$|^\.$/.test(before) || before.endsWith("...")) return true;
  }
  return false;
});
/** Writes the messages itself: what it sends is decided here, so it is an AI, not a pass-through. */
const WRITES_PROMPT = /\brole\s*:\s*["'](?:system|user)["']|\bmessages\s*:\s*\[/;

/** A short name from what an AI is asked, for a call with no name of its own: "You score one answer
 *  at a satirical hearing." gives "Score one answer". */
export function nameOfPurpose(purpose: string): string {
  let text = purpose.replace(/^(?:You are |You |Your job is to |Your job: )/, "").replace(/[.。!?！？…\s]+$/, "");
  const cut = /(?:[,:;，：；（(]| (?:at|in|for|on|about|after|where|when|that|into|from|with|as|so|and|who|which) )/g;
  let m: RegExpExecArray | null;
  while ((m = cut.exec(text)) !== null) if (m.index >= 12) { text = text.slice(0, m.index); break; }
  // "Translate this line" is "Translate line"; "the voice of…" is "Voice of…": a title, not a sentence
  text = text.replace(/^(\S+ )(?:this|the|a|an) /i, "$1").replace(/^(?:the|a|an) /i, "");
  // a few words, cut between two of them
  if (text.length > 36) text = text.slice(0, 37).replace(/\s+\S*$/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A function name a reader can read: none of its words a two-letter shorthand ("flVerify", "trTitle"). */
export function readableFunctionName(fn: string): boolean {
  const words = fn.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_$]+/g, " ").trim().toLowerCase().split(/\s+/);
  return words.every(readableWord);
}
const readableWord = (w: string) => w.length > 2 || /^(?:ai|ui|tv|to|in|on|up|of|my|go|do|be|by|is|it|at|as|or|me|we|no|ok)$/.test(w);
/** A word for a function's name: `rateRiderRaw` gives "Rate rider", `aiDecide` "AI decide". */
export function nameOfFunction(fn: string): string {
  const words = fn.replace(/(?:Raw|Fn|Impl|Inner)$/, "").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_$]+/g, " ").trim().toLowerCase().split(/\s+/);
  // a two-letter shorthand ("fl" in flVerify) is left out when something is left
  const kept = words.filter(readableWord);
  const text = (kept.length ? kept : words).map((w) => (w === "ai" ? "AI" : w)).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The card's code AIs, one per function that asks the model.
 *
 * Cards rarely call `api.ai.complete` where the work is decided: they write a
 * `complete(api, opts)` or `hedged(…)` of their own (a second model when the
 * first fails, a racer after three seconds) and call that from `driverTurn`,
 * `rateRider`, `weekEnding`. Read call by call, Ubar's Map was seven boxes
 * named brain.tsx:60 to brain.tsx:162, every one a retry inside the same
 * helper, and the driver himself nowhere. Here a function that only passes on
 * what it is handed is seen through to where it is called, and the calls made
 * in one function (its retries and backups) are one AI, named after it and
 * described by the instructions it writes.
 *
 * Bundles (lines thousands of characters long, a minifier's names) are read
 * call by call as before.
 */
export function aiCallsByFunction(files: Record<string, string>): FrontendAiCall[] {
  const hit = grouped.get(files);
  if (hit) return hit as FrontendAiCall[];
  const raw = extractAiCallsFromFiles(files);
  const out: FrontendAiCall[] = [];
  const texts = new Map<string, { source: string; text: string; code: string; fns: CodeFunction[] }>();
  const read = (file: string) => {
    let r = texts.get(file);
    if (!r) {
      const source = files[file]!;
      const { comments, literals } = lexSpans(source);
      const text = blank(source, comments);
      const code = blank(source, [...comments, ...literals].sort((a, b) => a[0] - b[0]));
      r = { source, text, code, fns: functionsOf(code) };
      texts.set(file, r);
    }
    return r;
  };
  const handWritten = (file: string) => {
    const source = files[file];
    if (typeof source !== "string") return false;
    const lines = source.split("\n").length;
    return source.length / lines < HAND_WRITTEN_LINE;
  };
  const byFile = new Map<string, FrontendAiCall[]>();
  for (const call of raw) byFile.set(call.file, [...(byFile.get(call.file) ?? []), call]);
  // every file that asks the model, or might call a helper that does
  const scanned = Object.keys(files).filter((f) => handWritten(f) && typeof files[f] === "string");
  for (const [file, calls] of byFile) if (!handWritten(file)) out.push(...calls);

  // 1. pass-through helpers: a function whose model call sends what it was handed, and writes no prompt
  const helpers = new Map<string, { file: string; fn: CodeFunction }>();
  /** A helper is called from its own file, or from one that imports it by name from there:
   *  Ubar's index.tsx has a `once` of its own that has nothing to do with brain.tsx's. */
  const reaches = (file: string, name: string) => {
    const h = helpers.get(name);
    if (!h) return false;
    if (h.file === file) return true;
    const base = h.file.replace(/\.[jt]sx?$/, "");
    return new RegExp(String.raw`import\s*\{[^}]*(?<![\w$])${escapeId(name)}(?![\w$])[^}]*\}\s*from\s*["'][./]*${escapeId(base)}(?:\.[jt]sx?)?["']`).test(files[file]!);
  };
  for (let pass = 0; pass < 4; pass++) {
    let grew = false;
    for (const file of scanned) {
      const { source, text, code, fns } = read(file);
      const sites: Array<{ at: number; open: number }> = [];
      for (const call of byFile.get(file) ?? []) {
        const at = offsetOf(source, call.line, call.column);
        const open = code.indexOf("(", at);
        if (open >= 0) sites.push({ at, open });
      }
      for (const [name, h] of helpers) if (reaches(file, name)) for (const s of callSitesOf(code, name, h.fn.method)) sites.push(s);
      for (const { at, open } of sites) {
        const f = around(fns, at);
        if (!f || helpers.has(f.name)) continue;
        if (WRITES_PROMPT.test(text.slice(f.open, Math.min(f.end, f.open + 20000)))) continue;
        const args = argumentSpans(code, open).map(([a, b]) => code.slice(a, b)).join(",");
        // the closure a helper races its calls in (`go`, `own`) belongs to the helper around it
        const outer = f.end - f.open < SMALL_FUNCTION ? around(fns, f.start, (g) => g.end - g.open >= SMALL_FUNCTION) : undefined;
        const fn = outer && !WRITES_PROMPT.test(text.slice(outer.open, Math.min(outer.end, outer.open + 20000))) ? outer : f;
        if (helpers.has(fn.name)) continue;
        if (usesAny(args, derived(code, fn)) || usesAny(args, derived(code, f))) { helpers.set(fn.name, { file, fn }); grew = true; }
      }
    }
    if (!grew) break;
  }
  const insideHelper = (file: string, at: number) => {
    for (const { file: hf, fn } of helpers.values()) if (hf === file && fn.open < at && at < fn.end) return true;
    return false;
  };

  // 2. where the work is asked: model calls outside the helpers, and every call of a helper
  const groups = new Map<string, FrontendAiCall>();
  /** Groups asked inside a `say` method: an SDK character's turn, when the file builds characters. */
  const inSay = new Set<string>();
  const addSite = (file: string, at: number, made: () => FrontendAiCall) => {
    const { code, fns } = read(file);
    if (insideHelper(file, at)) return;
    // the function the work is asked in: past the closures a call races in (`go`, `onDelta`), and when
    // nothing that size is around it, the small named one it is in (`gradeAnswer`)
    // the innermost named function it is asked in; past the closures a call is raced or retried in (`go`, `once`)
    let fn = around(fns, at, (g) => !helpers.has(g.name));
    // `var once = async function (note) {…}` inside `errandOutcome`: the name that says what it is, is the one around it
    // (a short one-word closure, `hedge` or `own`, is one of those too)
    while (fn && (GENERIC_NAME.test(fn.name) || (fn.end - fn.open < SMALL_FUNCTION && /^[a-z]+$/.test(fn.name)))) {
      const out = around(fns, fn.start, (g) => !helpers.has(g.name) && g.end - g.open < 40000);
      if (!out) break;
      fn = out;
    }
    const key = fn ? `${file}#${fn.name}#${fn.open}` : `${file}@${at}`;
    if (around(fns, at, (g) => g.name === "say")) inSay.add(key);
    const had = groups.get(key);
    if (had) { had.sites = (had.sites ?? 1) + 1; return; }
    const call = made();
    // A minifier's name (`FI`) says nothing: the AI is named by what it is asked instead.
    if (fn && !MINIFIED_NAME.test(fn.name)) call.fn = fn.name;
    call.sites = 1;
    describeFunction(files, read, file, fn, code, call);
    groups.set(key, call);
  };
  for (const file of scanned) {
    const { source, text, code } = read(file);
    for (const call of byFile.get(file) ?? []) {
      const at = offsetOf(source, call.line, call.column);
      addSite(file, at, () => ({ ...call }));
    }
    for (const name of helpers.keys()) {
      if (!reaches(file, name)) continue;
      for (const { at, open } of callSitesOf(code, name, helpers.get(name)!.fn.method)) {
        addSite(file, at, () => {
          const spans = argumentSpans(code, open);
          const span = spans.find(([a, b]) => /^\s*\{/.test(code.slice(a, b)) && /\bmessages\b/.test(code.slice(a, b)))
            ?? spans.find(([a, b]) => /^\s*\{/.test(code.slice(a, b))) ?? spans[0] ?? [open + 1, open + 1];
          return buildCall(file, source, text, code, at, "complete", positions(source, [at])[0]!, span);
        });
      }
    }
  }
  // A character the game builds with the SDK (`yumina.character(id, Card.inline({ name, entries }))`)
  // answers through `say`: the character is the AI, and the card's own `say` only carries it.
  const characters = scanned.flatMap((file) => charactersIn(file, read(file)));
  if (characters.length) for (const key of inSay) groups.delete(key);
  // A sentence every AI of the card is sent (Ubar's "You play a rideshare driver…", its shared opening)
  // says nothing about any one of them: each says the first of its own instead, or nothing.
  const asked = [...groups.values()];
  const count = new Map<string, number>();
  for (const call of asked) for (const c of new Set([...(CANDIDATES.get(call) ?? []), ...(call.purpose ? [call.purpose] : [])])) count.set(c, (count.get(c) ?? 0) + 1);
  // A role cut short by what is joined to it ("You play GreenCore chairman Chairman Qian …") says
  // nothing of the work, and how to answer ("Reply with the English line only.") is said last.
  const cut = (c: string) => /^(?:You play|You are|You voice|你是|你扮演)\b/.test(c) && /…$/.test(c);
  const format = (c: string) => /^(?:Reply|Return|Output|Answer) /.test(c);
  for (const call of asked) {
    const own = (CANDIDATES.get(call) ?? [])
      .filter((c) => (asked.length === 1 || (count.get(c) ?? 0) < 2) && !cut(c))
      .sort((x, y) => Number(format(x)) - Number(format(y)));
    if (own.length) call.purpose = own[0];
    else if (asked.length > 1 || (call.purpose && cut(call.purpose))) delete call.purpose;
  }
  out.push(...asked, ...characters);
  out.sort((x, y) => (x.file === y.file ? x.line - y.line || x.column - y.column : x.file < y.file ? -1 : 1));
  grouped.set(files, out);
  return out;
}
const grouped = new WeakMap<Record<string, string>, readonly FrontendAiCall[]>();

/** Where `name(` is called in literal-free code: not its definition, not a method of something else. */
function callSitesOf(code: string, name: string, method = false): Array<{ at: number; open: number }> {
  const out: Array<{ at: number; open: number }> = [];
  const re = new RegExp(String.raw`(?<![\w$])${escapeId(name)}\s*\(`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const before = code.slice(Math.max(0, m.index - 30), m.index);
    if (/function\s*\*?\s*$/.test(before) || /(?:const|let|var)\s+$/.test(before)) continue;
    // `api.ai.complete(` is the platform's own call, counted already; `x.complete(` of another object is not ours
    // A method of the card's own (`yumina.post(…)` of the object it builds) is called on that object.
    if (afterDot(code, m.index) && !method && !/\b(?:this|self)\s*\.\s*$/.test(before)) continue;
    if (method && /\b(?:api|ai|fetch|axios|http|client|window|document|console|Promise|JSON|Math|Object|Array)\s*\.\s*$/.test(before)) continue;
    // a method definition: `complete(options, signal) {`
    const open = m.index + m[0].length - 1;
    const { close } = paramsAt(code, open);
    if (/^\s*(?::[^{;=\n]{0,80})?\{/.test(code.slice(close + 1, close + 90)) && !/[=(,:?]\s*$/.test(before) && !/\breturn\s*$|\bawait\s*$/.test(before)) continue;
    out.push({ at: m.index, open });
  }
  return out;
}

/** A sentence that asks for the work, wherever it sits in a literal: "Now rate the passenger and write your review." */
const OWN_ASK = /(?:["'`]|[.!?]\s)\s*((?:Now (?:rate|write|score|judge|decide|pick|choose|grade|check|review|translate|summari[sz]e|describe|tell|give|generate|reply|answer|return)|You (?:play|are|write|read|score|judge|decide|pick|choose|rate|review|translate|summari[sz]e|narrate|voice|run|turn|check|grade|referee)|Your job|Write|Rate|Score|Judge|Decide|Pick|Choose|Grade|Check|Review|Translate|Summari[sz]e|Describe|Tell|Give|Generate|Create|Classify|Answer|Reply|Return|你是|你要|请你|你扮演)\b(?:[^"'`$.。!?！？]|(?<=(?:^|[^A-Za-z])[A-Z])\.|\.(?=[A-Za-z\d])|(?<=[A-Za-z])'(?=[a-z])|\\["']){12,}?(?<!(?:^|[^A-Za-z])[A-Z])[.。!?！？](?![A-Za-z\d]))/g;

/** The instruction sentences a grouped AI is sent, for telling it apart from the others. */
const CANDIDATES = new WeakMap<FrontendAiCall, string[]>();

/** How an instruction that says what the AI is opens; a line of it that only says what to avoid does not. */
const STRONG_INSTRUCTION = /^(?:You are|You play|You write|You read|You score|You judge|You decide|You run|You voice|You narrate|You speak|You turn|You translate|You pick|You referee|Your job|你是|你扮演|你要扮演)/;

/** What a function asks the model, when the call itself did not say: the
 *  instructions it writes, or those of the functions and constants it hands over. */
function describeFunction(files: Record<string, string>, read: (file: string) => { source: string; code: string; fns: CodeFunction[] },
  file: string, fn: CodeFunction | undefined, code: string, call: FrontendAiCall): void {
  if (!fn) return;
  const { source } = read(file);
  const body = source.slice(fn.start, Math.min(fn.end + 1, fn.start + 30000));
  const define = (n: string): string | undefined => {
    // its own `var sys = …` first: another function's `sys` is not what this one sends
    const own = new RegExp(String.raw`(?:function\s+${escapeId(n)}\s*\(|(?:const|let|var)\s+${escapeId(n)}\s*=)`).exec(body);
    if (own) return body.slice(own.index, own.index + 6000);
    for (const [, text] of Object.entries(files)) {
      if (typeof text !== "string" || text.length > 3_000_000 || !text.includes(n)) continue;
      const def = new RegExp(String.raw`(?:function\s+${escapeId(n)}\s*\(|(?:const|let|var)\s+${escapeId(n)}\s*=)`).exec(text);
      if (def) return text.slice(def.index, def.index + 6000);
    }
    return undefined;
  };
  // What the system message is made of comes first (`content: SYSTEM`, `content: rulesFor(who)`),
  // then the other constants and functions it names, in any file.
  const first = [...new Set([...body.matchAll(/\b(?:content|system|instructions)\s*:\s*\(?\s*([A-Za-z_$][\w$]{2,40})/g)].map((m) => m[1]!))];
  const named = [...new Set([...code.slice(fn.open, Math.min(fn.end, fn.open + 30000)).matchAll(/(?<![\w$.])([A-Za-z_$][\w$]{2,40})\b/g)].map((m) => m[1]!))]
    .filter((n) => !NOT_A_BUILDER.test(n) && n !== fn.name && !first.includes(n)).slice(0, 200);
  // Near: the function and what its messages are made of, one step further for the constants those
  // are made of (`promptWithHint` is `${BOT_PROMPT}` and a hint). Then whatever else it names.
  const near: string[] = [body];
  for (const n of first) { const d = define(n); if (d) near.push(d); }
  for (const p of near.slice(1)) {
    for (const n of new Set(p.match(/\b[A-Z][A-Z0-9_]{2,}\b/g) ?? [])) {
      const d = define(n);
      if (d) near.push(d);
    }
  }
  const places: string[] = [...near];
  for (const n of named) {
    const d = define(n);
    if (d) places.push(d);
    if (places.length > near.length + 24) break;
  }
  {
    // Every instruction sentence it is sent, in order: `aiCallsByFunction` skips the ones all its AIs share.
    const all: string[] = [];
    // first the asks written in the function itself and what its messages are made of ("Now rate the passenger…")
    const said = (text: string) => tidy(text.split(/\\n|\n/)[0]!.replace(/\\(["'])/g, "$1").replace(/^Now /, "").replace(/[:：]\s*$/, "").replace(/^./, (c) => c.toUpperCase()));
    for (const p of near) for (const m of p.matchAll(OWN_ASK)) all.push(said(m[1]!));
    // and who it plays, when that is all its own words say ("You play Mr. Leather's wife: " + …)
    const plays = /["'`]\s*((?:You play|You are|你是|你扮演)\s(?:\\["']|[^"'`\\]|\\(?!["'])){4,}?)(?:["'`]|$)/.exec(places[0]!)?.[1];
    if (plays) {
      const one = plays.split(/(?<=[a-z\d)"'][.!?。！？])\s/)[0]!;
      all.push(one === plays ? said(plays.replace(/[\s:：,，]+$/, "")) + " …" : said(one));
    }
    for (const p of near) for (const m of p.matchAll(new RegExp(INSTRUCTION.source, "g"))) all.push(tidy(m[1]!));
    if (call.purpose) all.unshift(call.purpose);
    if (all.length) CANDIDATES.set(call, [...new Set(all)]);
  }
  if (!call.purpose) {
    let any: string | undefined;
    for (const p of places) {
      for (const m of p.matchAll(new RegExp(INSTRUCTION.source, "g"))) {
        const sentence = m[1]!;
        if (STRONG_INSTRUCTION.test(sentence)) { any = sentence; break; }
        any ??= sentence;
      }
      if (any && STRONG_INSTRUCTION.test(any)) break;
    }
    // A strong opening cut short by what is joined to it (`"You play Coco: " + persona`) still beats a weak whole sentence.
    if (!any || !STRONG_INSTRUCTION.test(any)) {
      for (const p of places) {
        const open = /["'`]\s*((?:You play|You are|You write|You read|You score|You judge|You decide|You run|You voice|You narrate|你是|你扮演)[^"'`]{6,})/.exec(p)?.[1];
        if (open) { any = open.replace(/\\+$/, "").trim().replace(/[:：,，]$/, "") + (/[.。!?！？]$/.test(open.trim()) ? "" : " …"); break; }
      }
    }
    if (any) call.purpose = tidy(any);
  }
  if (!call.instructions) for (const p of places) { const s = INSTRUCTION_TEXT.exec(p)?.[1]; if (s) { call.instructions = tidyText(s); break; } }
  if (!call.returns?.length) {
    for (const p of places) {
      if (!/json/i.test(p)) continue;
      const keys = [...p.matchAll(/\\?["']([a-z][a-z_]{1,24})\\?["']\s*:\s*(?:\\?["'\[{<\d-]|true|false|null|integer|number|string)/gi)].map((m) => m[1]!)
        .filter((k) => !/^(?:role|content|type|model|messages|name|json_object|json_schema)$/i.test(k));
      if (keys.length >= 2) { call.returns = [...new Set(keys)].slice(0, 8); call.json = true; break; }
    }
  }
  if (!call.label) {
    const label = labelOf(source, fn.open);
    if (label) call.label = label;
  }
}


/** SDK characters a file builds (`Card.inline({ name: "Senator " + who.name, entries: [...] })`):
 *  one AI per place they are built, named by the literal part of their name, with what each turn
 *  hands them (the keys of `say(…, { inputs: {…} })`). */
function charactersIn(file: string, { source, text, code, fns }: { source: string; text: string; code: string; fns: CodeFunction[] }): FrontendAiCall[] {
  const out: FrontendAiCall[] = [];
  const match = braces(code);
  const seen = new Set<number>();
  const re = /\.inline\s*\(\s*\{/g;
  let m: RegExpExecArray | null;
  // what every turn is handed: the inputs of the file's `.say(` calls
  const inputs = new Set<string>();
  const says = /\.say\s*\(/g;
  while ((m = says.exec(code)) !== null) {
    const at = code.indexOf("inputs", m.index);
    if (at < 0 || at > m.index + 1500) continue;
    const open = code.indexOf("{", at);
    const end = match.get(open);
    if (end === undefined || open - at > 20) continue;
    const body = code.slice(open + 1, end);
    let depth = 0, from = 0;
    for (let i = 0; i <= body.length; i++) {
      const ch = body[i];
      if (ch === "{" || ch === "[" || ch === "(") depth++;
      else if (ch === "}" || ch === "]" || ch === ")") depth--;
      if (i === body.length || (ch === "," && depth === 0)) {
        const key = /^\s*(?:\.\.\.[^]*|([A-Za-z_$][\w$]*)\s*:?)/.exec(body.slice(from, i))?.[1];
        if (key) inputs.add(key);
        from = i + 1;
      }
    }
  }
  re.lastIndex = 0;
  while ((m = re.exec(code)) !== null) {
    const open = m.index + m[0].length - 1;
    const end = match.get(open);
    if (end === undefined) continue;
    const obj = code.slice(open, end);
    if (!/\bname\s*:/.test(obj) || !/\bentries\s*:/.test(obj)) continue;
    const fn = around(fns, m.index);
    const where = fn?.open ?? m.index;
    if (seen.has(where)) continue;
    seen.add(where);
    const nameAt = open + obj.search(/\bname\s*:/);
    const nameEnd = (() => { let depth = 0; for (let i = nameAt; i < end; i++) { const ch = code[i]; if (ch === "(" || ch === "[" || ch === "{") depth++; else if (ch === ")" || ch === "]" || ch === "}") depth--; if ((ch === "," && depth === 0) || depth < 0) return i; } return end; })();
    const name = [...text.slice(nameAt, nameEnd).matchAll(/["'`]([^"'`]*)["'`]/g)].map((x) => x[1]!).join(" ").replace(/\s+/g, " ").trim();
    const entries = source.slice(open, end);
    const sentence = INSTRUCTION.exec(entries)?.[1];
    const opening = /["'`]((?:You |你是|你扮演)[^"'`]{4,})["'`]/.exec(entries)?.[1];
    const pos = positions(source, [m.index])[0]!;
    const call: FrontendAiCall = {
      file, line: pos.line, column: pos.column, kind: "complete",
      worldbookIds: [], dynamicWorldbookIds: false, worldbookIdPrefixes: [], sessionContext: false, json: false,
      sites: 1,
      ...(name ? { label: name } : fn && !MINIFIED_NAME.test(fn.name) ? { fn: fn.name } : {}),
      ...(sentence ? { purpose: tidy(sentence) } : opening ? { purpose: tidy(opening.trim() + " …") } : {}),
      ...(inputs.size ? { inputs: [...inputs] } : {}),
    };
    out.push(call);
  }
  return out;
}
