/**
 * The story text a player sees, from text that may still hold state
 * bookkeeping: a reply streaming in, or a stored reply from before a parser
 * change. One implementation for the server and every client: it is the
 * response parser's own clean text, so what streams is what will be saved.
 *
 * The client carries variable ids and the card's visible reply-rule matches.
 * Without ids the bracket-line rule falls back to its generic
 * criteria (placeholder keys, operation words); the saved reply, cleaned on
 * the server with the full world, is authoritative.
 */
import { ResponseParser } from "./response-parser.js";
import type { ReplyRule } from "./reply-rules.js";
import { PARTIAL_BOOKKEEPING_TAIL_RE } from "./bookkeeping-blocks.js";
import { stripTrailingDirectiveLabel } from "./directive-label.js";
import { isPartialLeadingSpeakerTag, parseLeadingSpeakerTag, stripFaceLines } from "../prompts/speaker-tag.js";

export interface DisplayTextOptions {
  /** The world's variable ids (keys of the game state), when known. */
  variableIds?: Iterable<string>;
  /** Rules whose matched display blocks the author explicitly retains. */
  replyRules?: readonly ReplyRule[];
  /** The reply is still arriving: hold back what is not finished yet. */
  streaming?: boolean;
  /** Keep a leading `[speaker: Name]` / `[face: …]` (normalised onto their
   *  own lines) for the bubble to pick the face; a partial one is returned as is. */
  keepSpeakerTag?: boolean;
}

const parser = new ResponseParser();

/** `[id: …` with no `]` yet, at the very end. */
const TRAILING_INCOMPLETE = /\[[\w\p{L}\p{N}$·・-]+(?:\.[\w\p{L}\p{N}$·・-]+(?: [\w\p{L}\p{N}$·・-]+)*)*(?:@[^\]:：\n"]{0,60})?\s*:[^\]]*$/u;
/** `[id: set {` / `[id.path: push [`: a directive whose value is an object or a list. */
const VALUE_DIRECTIVE_OPENER = /\[\s*[\w\p{L}\p{N}$·・-]+(?:\.[\w\p{L}\p{N}$·・-]+(?: [\w\p{L}\p{N}$·・-]+)*)*\s*:\s*(?:set|merge|push|delete)\s+(?=[{[])/gu;

/**
 * Whether the object or list that starts at `from` has ended, and with it the
 * directive that holds it. Counts brackets the way the response parser does
 * (text inside JSON strings does not count). A paragraph break before the end
 * means the story went on, so that is not a directive still arriving.
 */
function valueDirectiveEnded(text: string, from: number): boolean {
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\n" && text[i + 1] === "\n") return true;
    if (escape) { escape = false; continue; }
    if (c === "\\") { escape = true; continue; }
    if (inString) { if (c === '"') inString = false; continue; }
    if (c === '"') inString = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
    // The value is whole: the directive has ended once anything follows it.
    if (depth === 0) return text.slice(i + 1).trim().length > 0;
  }
  return false;
}

/**
 * Cut an `[id: set {…` directive that is still arriving. Its value closes
 * inner lists (`"tags":["a","b"]`) long before the directive itself ends, so
 * "no `]` yet" does not find it.
 */
function holdBackUnfinishedValueDirective(text: string): string {
  VALUE_DIRECTIVE_OPENER.lastIndex = 0;
  for (let m = VALUE_DIRECTIVE_OPENER.exec(text); m; m = VALUE_DIRECTIVE_OPENER.exec(text)) {
    if (!valueDirectiveEnded(text, m.index + m[0].length)) return text.slice(0, m.index);
  }
  return text;
}

/** A last line that opened a bracket and has not closed it (`[sta`). */
const TRAILING_OPEN_BRACKET_LINE = /(^|\n)[ \t]*\[[^\]\n]*$/;
/** `[image: handle]` — the server turns it into an embed after the reply. */
const BARE_IMAGE_HANDLE = /\[\s*image:\s*[\p{L}\p{N}_-]+\s*\]/giu;
/** `[bg: id]` — read by the background resolver, never body text. */
const BG_TAG = /\[\s*bg\s*:\s*[^\]\n]{1,80}\]/gi;

export function cleanDisplayText(text: string, opts: DisplayTextOptions = {}): string {
  if (opts.keepSpeakerTag) {
    if (isPartialLeadingSpeakerTag(text)) return text;
    const tag = parseLeadingSpeakerTag(text);
    // The face tag rides along: a live character beside the chat reads it.
    if (tag.speaker || tag.face) {
      const head = (tag.speaker ? `[speaker: ${tag.speaker}]\n` : "") + (tag.face ? `[face: ${tag.face}]\n` : "");
      return head + cleanDisplayText(tag.text, { ...opts, keepSpeakerTag: false });
    }
  }
  const visibleRules = opts.replyRules?.filter((rule) => !rule.hide);
  let out = stripFaceLines(parser.parse(text, undefined, { variableIds: opts.variableIds, replyRules: visibleRules }).cleanText).text
    .replace(BG_TAG, "")
    .replace(TRAILING_INCOMPLETE, "");
  if (opts.streaming) {
    out = holdBackUnfinishedValueDirective(out)
      .replace(BARE_IMAGE_HANDLE, "")
      .replace(PARTIAL_BOOKKEEPING_TAIL_RE, "")
      .replace(TRAILING_OPEN_BRACKET_LINE, "$1");
  }
  // "Directives follow." in front of a directive still arriving (held back
  // above), or of nothing yet while streaming: its directives come next.
  return stripTrailingDirectiveLabel(out.trimEnd(), text, { force: opts.streaming });
}
