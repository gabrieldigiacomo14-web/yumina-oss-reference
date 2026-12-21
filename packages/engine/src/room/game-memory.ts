/**
 * A memory the game writes to.
 *
 * A card's other memories exist because a turn makes them: the conversation,
 * a scenario's own memory, a called AI's thread, a worker's notes. A game with
 * no chat has none of those to give its AIs, so it kept a transcript by hand
 * in a variable and pasted the last lines into every prompt (four of our own
 * seven games did). This is that transcript, kept by the engine.
 *
 * The card declares it (`memories: [{ id, name, kind: "transcript" }]`). Lines
 * are added to it by the card's code (`api.addToMemory`) and by an AI whose
 * station says so (`addsTo`). An AI reads the last lines of it by naming it
 * (`sees.memories: [{ id, limit }]`). A line may carry a small stamp of data
 * (the room at that moment), shown to the reader beside the words.
 *
 * It lives in the session's metadata beside the AI threads
 * (`state.metadata.memories`), for this session only. Nothing here touches a
 * database: the host stores the metadata as it stores the rest of the state.
 */
import type { GameState, ModuleStation, WorldDefinition } from "../types/index.js";

/** In `memories[].kind`: a memory the game and its AIs add lines to. */
export const TRANSCRIPT_MEMORY = "transcript";
/** Where the lines are kept in a session: `state.metadata[GAME_MEMORIES_KEY][memoryId]`. */
export const GAME_MEMORIES_KEY = "memories";

/**
 * Lines kept per memory. An AI may read at most MEMORY_READ_MAX (60, the same
 * ceiling as `sees.history`); twice that is kept so the oldest line a reader is
 * shown is never the first line there is. 1984, the busiest of our games,
 * reads 40 at most.
 */
export const MEMORY_LINES_KEPT = 120;
/** One line's words. 1984's longest spoken turn is a few hundred characters; this leaves room for a paragraph. */
export const MEMORY_LINE_CHARS = 2000;
/** The speaker's name, as long as an AI's name may be shown (station.name is 60). */
export const MEMORY_WHO_CHARS = 60;
/** The stamp, as JSON. Enough for a handful of facts about the moment; not a place to keep state. */
export const MEMORY_DATA_CHARS = 600;
/** The most lines one AI may be handed from one memory: the ceiling `sees.history` has. */
export const MEMORY_READ_MAX = 60;
/** Lines handed when the AI names a memory without saying how many: what a thread keeps (20 exchanges). */
export const MEMORY_READ_DEFAULT = 20;
/** Memories a card may declare for the game to write to. */
export const MEMORIES_WRITTEN_MAX = 8;

export interface MemoryLine {
  /** Who said or did it, as the reader is to see it ("Player", "Mia", "Narration"). */
  who: string;
  text: string;
  /** A small stamp for the moment, shown beside the words. */
  data?: unknown;
}

export type StoredMemories = Record<string, MemoryLine[]>;

type MemoryWorld = Partial<Pick<WorldDefinition, "memories">>;

/** The memories this card lets the game write to, in the card's order. */
export function writtenMemories(world: MemoryWorld): Array<{ id: string; name: string }> {
  return (world.memories ?? [])
    .filter((memory) => memory.kind === TRANSCRIPT_MEMORY)
    .slice(0, MEMORIES_WRITTEN_MAX)
    .map((memory) => ({ id: memory.id, name: memory.name }));
}

const isLine = (value: unknown): value is MemoryLine =>
  !!value && typeof value === "object" && typeof (value as MemoryLine).who === "string" && typeof (value as MemoryLine).text === "string";

/** The lines a session holds, whatever shape its metadata is in. */
export function storedMemories(state: Pick<GameState, "metadata"> | null | undefined): StoredMemories {
  const raw = state?.metadata?.[GAME_MEMORIES_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: StoredMemories = {};
  for (const [id, lines] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(lines)) out[id] = lines.filter(isLine);
  }
  return out;
}

/** The stamp as it is kept: JSON-safe and within its size, or left off. */
function keptData(data: unknown): unknown {
  if (data === undefined || data === null || data === "") return undefined;
  let json: string;
  try { json = JSON.stringify(data); } catch { return undefined; }
  if (json === undefined) return undefined;
  if (json.length <= MEMORY_DATA_CHARS) return JSON.parse(json) as unknown;
  // Too big to keep whole: the start of it as text, so the reader still sees something true.
  return (typeof data === "string" ? data : json).slice(0, MEMORY_DATA_CHARS);
}

export type AddMemoryLineResult =
  | { ok: true; memories: StoredMemories; line: MemoryLine }
  | { ok: false; reason: "unknown-memory" | "empty" };

/**
 * One more line in a memory. Pure: the caller stores `memories` back in the
 * session's metadata under GAME_MEMORIES_KEY.
 *
 * Refused when the card declares no such memory (a typo would otherwise fill a
 * memory nobody reads) and when the line has no words.
 */
export function addMemoryLine(world: MemoryWorld, stored: StoredMemories, memoryId: string, line: { who?: unknown; text?: unknown; data?: unknown }): AddMemoryLineResult {
  const id = String(memoryId ?? "").trim();
  if (!writtenMemories(world).some((memory) => memory.id === id)) return { ok: false, reason: "unknown-memory" };
  const text = (typeof line?.text === "string" ? line.text : line?.text === undefined || line?.text === null ? "" : String(line.text)).trim().slice(0, MEMORY_LINE_CHARS);
  if (!text) return { ok: false, reason: "empty" };
  const who = (typeof line?.who === "string" ? line.who : "").replace(/\s+/g, " ").trim().slice(0, MEMORY_WHO_CHARS) || "Game";
  const data = keptData(line?.data);
  const kept: MemoryLine = { who, text, ...(data !== undefined ? { data } : {}) };
  return { ok: true, line: kept, memories: { ...stored, [id]: [...(stored[id] ?? []), kept].slice(-MEMORY_LINES_KEPT) } };
}

/** A line as a reader is shown it: the speaker, the words, and the stamp when there is one. */
export function renderMemoryLine(line: MemoryLine): string {
  const words = line.text.replace(/\s*\n+\s*/g, " ").trim();
  if (line.data === undefined) return `${line.who}: ${words}`;
  const stamp = typeof line.data === "string" ? line.data : JSON.stringify(line.data);
  return `${line.who}: ${words}  [${stamp}]`;
}

export interface MemoryForPrompt { id: string; name: string; lines: MemoryLine[] }

/**
 * What an AI is handed from the memories it names (`sees.memories`): the last
 * `limit` lines of each, in the order it names them. A memory the card does
 * not declare, or one with no lines yet, is left out. An AI that names none
 * gets nothing, so its prompt is what it always was.
 */
export function memoriesForAi(world: MemoryWorld, station: Pick<ModuleStation, "sees"> | null | undefined, stored: StoredMemories): MemoryForPrompt[] {
  const wanted = station?.sees?.memories;
  if (!Array.isArray(wanted) || wanted.length === 0) return [];
  const declared = new Map(writtenMemories(world).map((memory) => [memory.id, memory.name]));
  const out: MemoryForPrompt[] = [];
  const seen = new Set<string>();
  for (const want of wanted) {
    const name = declared.get(want.id);
    if (name === undefined || seen.has(want.id)) continue;
    seen.add(want.id);
    const limit = Math.max(1, Math.min(MEMORY_READ_MAX, Math.floor(want.limit ?? MEMORY_READ_DEFAULT)));
    const lines = (stored[want.id] ?? []).slice(-limit);
    if (lines.length) out.push({ id: want.id, name, lines });
  }
  return out;
}

/**
 * An AI's own words, added to every memory its station names (`addsTo`).
 * Returns the memories unchanged when it names none or said nothing.
 */
export function addAiWords(world: MemoryWorld, stored: StoredMemories, station: Pick<ModuleStation, "addsTo"> | null | undefined, who: string, text: string): StoredMemories {
  const targets = station?.addsTo;
  if (!Array.isArray(targets) || !text.trim()) return stored;
  let next = stored;
  for (const id of new Set(targets)) {
    const added = addMemoryLine(world, next, id, { who, text });
    if (added.ok) next = added.memories;
  }
  return next;
}

/** Card code that adds a line itself: `api.addToMemory("id", …)`, or the SDK's `world.addToMemory("id", …)`. */
const CODE_ADDS = /\baddToMemory\s*\(\s*(["'`])([^"'`\n]{1,128})\1/g;
/** The same call with a name worked out at run time: which memory it fills cannot be read from the code. */
const CODE_ADDS_ANY = /\baddToMemory\s*\(\s*(?!["'`])/;

/** The memories the card's own screen code adds to, by id; `any` when a call names its memory at run time. */
export function memoriesCodeAddsTo(files: Record<string, unknown> | null | undefined): { ids: Set<string>; any: boolean } {
  const ids = new Set<string>();
  let any = false;
  for (const source of Object.values(files ?? {})) {
    if (typeof source !== "string") continue;
    for (const match of source.matchAll(CODE_ADDS)) ids.add(match[2]!);
    if (CODE_ADDS_ANY.test(source)) any = true;
  }
  return { ids, any };
}
