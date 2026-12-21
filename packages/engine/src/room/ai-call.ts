/**
 * An AI a card calls by name: the parts with no database in them.
 *
 * A card declares an AI once (what it is handed, its job, what it sees, the
 * fields it answers with and where each goes, what to do when the model
 * fails) and calls it from its interface or its game with one line. These
 * functions find the AI, write its prompt, check its answer and say what the
 * answer changes. yumina.io's runner (server lib/ai-call.ts) and the engine's
 * own (game/ai-function.ts) both use them, so a called AI behaves the same in
 * a chat and inside someone's game.
 */
import type { AiOutputField, Effect, GameState, ModuleStation, WorldDefinition, Worldbook } from "../types/index.js";
import type { ChatMessage } from "../prompts/prompt-builder.js";
import { checkConditions } from "../state/condition-evaluator.js";
import { computeActiveWorldbookIds } from "../lorebook/worldbook.js";
import { loreFor } from "../lorebook/lore-for.js";
import { expandVariableRefs } from "../state/variable-sets.js";
import { liveSceneMessage, type LiveScene } from "./live-scene.js";
import { renderMemoryLine, type MemoryForPrompt } from "./game-memory.js";

export interface AiCallAnswer {
  /** The spoken words: the field routed to "say", or the whole answer. */
  text: string;
  fields: Record<string, unknown>;
  /** True when every try failed and a fallback line stands in. */
  fallback: boolean;
  /** True when the last try ran out of the time the card gave it (`onError.timeoutSec`). Only ever
   *  set together with `fallback`. */
  timedOut?: boolean;
  /** Set when the AI makes a picture, speech or video: what the host is to make from `text` (game/media-ai.ts). */
  make?: { product: "picture" | "speech" | "video"; text: string };
}

/** The AI a call names — by id, station name or situation name — if it is in play. */
export function findCalledAi(world: WorldDefinition, state: GameState, ai: string): Worldbook | null {
  const books = world.worldbooks ?? [];
  const wanted = ai.trim();
  const book = books.find((b) => !!b.station && (b.id === wanted || b.station.name === wanted || b.name === wanted));
  if (!book || book.enabled === false) return null;
  const active = computeActiveWorldbookIds(books, state);
  const host = book.host;
  const inPlay = host === undefined ? active.has(book.id) : host === "card" || active.has(host);
  return inPlay ? book : null;
}

function describeField(f: AiOutputField): string {
  const kind = f.type === "number"
    ? `number${f.min !== undefined || f.max !== undefined ? ` between ${f.min ?? "-∞"} and ${f.max ?? "∞"}` : ""}`
    : f.type === "choice" ? `one of: ${(f.options ?? []).map((o) => JSON.stringify(o)).join(", ")}`
    : f.type === "list" ? `array of strings${f.options?.length ? ` (each one of: ${f.options.map((o) => JSON.stringify(o)).join(", ")})` : ""}`
    : "string";
  return `  "${f.name}": ${kind}${f.hint ? ` — ${f.hint}` : ""}`;
}

/** The closing instruction for an AI whose answer has fields: one JSON object, exactly these. */
export function fieldsInstruction(fields: AiOutputField[]): string {
  return `Answer with ONLY one JSON object, no other text, with exactly these fields:\n{\n${fields.map(describeField).join(",\n")}\n}`;
}

export function buildAiCallPrompt(args: {
  world: WorldDefinition;
  state: GameState;
  book: Worldbook;
  station: ModuleStation;
  input: string;
  history: Array<{ role: string; content: string }>;
  thread: Array<{ in: string; out: string }>;
  scene?: LiveScene | null;
  /** The last lines of the memories it names (`memoriesForAi`). Left out or empty: the prompt it always had. */
  memories?: MemoryForPrompt[];
}): ChatMessage[] {
  const { world, state, book, station } = args;
  const name = station.name?.trim() || book.name;
  const { own, card: lore } = loreFor(world, state, { kind: "called", bookId: book.id });
  // a name may be a variable or a whole set of them (state/variable-sets.ts)
  const vars = expandVariableRefs(world, station.sees?.variables)
    .map((id) => {
      const v = (world.variables ?? []).find((x) => x.id === id);
      return v ? `${v.name}: ${JSON.stringify(state.variables?.[id] ?? v.defaultValue)}` : null;
    })
    .filter(Boolean);
  const pieces = (station.pieces ?? [])
    .filter((p) => p.text.trim() && checkConditions(state, p.conditions ?? [], p.conditionLogic ?? "all"))
    .map((p) => p.text.trim());
  const fields = station.output ?? [];
  const historyText = args.history
    .map((m) => `${m.role === "user" ? "Player" : "Story"}: ${m.content}`)
    .join("\n");
  const system = [
    `You are "${name}", one AI inside an interactive story card. The card's interface has just called you.`,
    lore ? `The story:\n${lore}` : "",
    own ? `Who you are:\n${own}` : "",
    vars.length ? `Current values:\n${vars.join("\n")}` : "",
    args.scene ? liveSceneMessage(args.scene).content : "",
    historyText ? `The latest of the story:\n${historyText}` : "",
    ...(args.memories ?? []).filter((m) => m.lines.length).map((m) => `${m.name}, the latest ${m.lines.length === 1 ? "line" : `${m.lines.length} lines`}, oldest first:\n${m.lines.map(renderMemoryLine).join("\n")}`),
    station.task?.trim() ? `Your job:\n${station.task.trim()}` : "",
    station.takes?.trim() ? `What the interface hands you when it calls: ${station.takes.trim()}` : "",
    pieces.length ? pieces.join("\n\n") : "",
    fields.length
      ? fieldsInstruction(fields)
      : station.answer === "json"
      ? "Answer with ONLY one JSON object, in the shape your job describes, no other text."
      : "Answer with the words themselves only — no labels, no notes about the prompt.",
  ].filter(Boolean).join("\n\n");
  const thread = args.thread.flatMap((t) => [
    { role: "user" as const, content: t.in || "(called)" },
    { role: "assistant" as const, content: t.out },
  ]);
  return [
    { role: "system", content: system },
    ...thread,
    { role: "user", content: args.input.trim() || "(called)" },
  ];
}

/** Pull one JSON object out of an answer: bare, fenced, or among words. */
export function extractJson(raw: string): unknown {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(text); } catch { /* look inside */ }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch { /* not JSON */ }
  }
  return undefined;
}

/** The fields as asked, or the reason they are not. Numbers are clamped;
 *  a choice outside its options, or a missing field, fails the answer. */
export function validateFields(fields: AiOutputField[], value: unknown): { ok: true; fields: Record<string, unknown> } | { ok: false; reason: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, reason: "not a JSON object" };
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = obj[f.name];
    if (v === undefined || v === null) return { ok: false, reason: `missing "${f.name}"` };
    if (f.type === "number") {
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isFinite(n)) return { ok: false, reason: `"${f.name}" is not a number` };
      out[f.name] = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, n));
    } else if (f.type === "choice") {
      const s = String(v).trim();
      if (f.options?.length && !f.options.includes(s)) return { ok: false, reason: `"${f.name}" must be one of ${f.options.join(", ")}` };
      out[f.name] = s;
    } else if (f.type === "list") {
      if (!Array.isArray(v)) return { ok: false, reason: `"${f.name}" is not a list` };
      const items = v.map((x) => String(x).trim()).filter(Boolean);
      out[f.name] = f.options?.length ? items.filter((x) => f.options!.includes(x)) : items;
    } else {
      out[f.name] = String(v);
    }
  }
  return { ok: true, fields: out };
}

/**
 * What the answer changes: variables to write and events to set off.
 *
 * `may` says whether this AI may change a variable (`station.writes.variables`,
 * see `writesOf`). A field aimed at one it may not is not written: its value
 * is still in the answer the caller gets, and the variable is listed in
 * `skipped`. Left out, every routed field is written, as before.
 */
export function routeFields(
  fields: AiOutputField[],
  values: Record<string, unknown>,
  may?: (variableId: string) => boolean,
): { effects: Effect[]; events: string[]; say: string | null; skipped: string[] } {
  const effects: Effect[] = [];
  const events: string[] = [];
  const skipped: string[] = [];
  let say: string | null = null;
  for (const f of fields) {
    const v = values[f.name];
    if (v === undefined || !f.to) continue;
    if (f.to.kind === "say") say = String(v);
    else if (f.to.kind === "event") {
      const name = (f.to.name?.trim() || String(v)).trim();
      if (name) events.push(name);
    } else if (f.to.kind === "variable") {
      if (may && !may(f.to.variableId)) { skipped.push(f.to.variableId); continue; }
      const op = f.to.op ?? "set";
      // Adding to a list adds something or nothing: an AI told 「没有就留空」 answers "",
      // and that is not a row.
      if (op === "push") {
        for (const item of Array.isArray(v) ? v : [v]) {
          if (item === null || (typeof item === "string" && !item.trim())) continue;
          effects.push({ variableId: f.to.variableId, operation: op, value: item as string });
        }
      } else effects.push({ variableId: f.to.variableId, operation: op, value: v as number | string });
    }
  }
  return { effects, events, say, skipped };
}

/** Every try failed and the AI must still move: a random allowed option for
 *  each choice, the low end for numbers, nothing for lists, the fallback line
 *  for text. */
export function randomFields(fields: AiOutputField[], line: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.type === "choice") {
      const opts = f.options ?? [];
      if (opts.length) out[f.name] = opts[Math.floor(Math.random() * opts.length)];
    } else if (f.type === "number") out[f.name] = f.min ?? 0;
    else if (f.type === "list") out[f.name] = [];
    else out[f.name] = line;
  }
  return out;
}


/** Tries after the first. A card that gives an AI less than five seconds is racing a clock: it is cut
 *  off once and answered with its fallback, not asked again, unless the card says otherwise. */
export function aiCallRetries(onError: { timeoutSec?: number; retries?: number } | undefined): number {
  if (typeof onError?.retries === "number") return onError.retries;
  return typeof onError?.timeoutSec === "number" && onError.timeoutSec < 5 ? 0 : 1;
}

const REFUSED = /prohibited[_\s-]?content|content[_\s-]?filter|safety|moderat(?:ion|ed)|inappropriate content|flagged|terms of service/i;
const CANNOT_SERVE = /\berror \(404\)|no endpoints found|not a valid model id|no longer available|model[^.\n]{0,40}(?:not found|does not exist|is not available|unavailable)|no provider\/api key is available/i;

/**
 * Whether a model call failed because the MODEL cannot serve (retired, no endpoint, no key for it),
 * as against the request being refused, too slow or badly answered. Only the first kind is worth a
 * different model (`onError.fallbackModel`): a refusal would be refused again, and a timeout or a
 * bad answer is what `retries` is for.
 */
export function modelCannotServe(message: string): boolean {
  return !REFUSED.test(message) && CANNOT_SERVE.test(message);
}
