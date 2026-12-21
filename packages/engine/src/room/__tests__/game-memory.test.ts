import { describe, it, expect } from "vitest";
import type { GameState, ModuleStation, WorldDefinition, Worldbook } from "../../types/index.js";
import {
  GAME_MEMORIES_KEY, MEMORY_DATA_CHARS, MEMORY_LINE_CHARS, MEMORY_LINES_KEPT, MEMORY_READ_DEFAULT, MEMORY_READ_MAX, MEMORY_WHO_CHARS,
  addAiWords, addMemoryLine, memoriesCodeAddsTo, memoriesForAi, renderMemoryLine, storedMemories, writtenMemories, type StoredMemories,
} from "../game-memory.js";
import { buildAiCallPrompt } from "../ai-call.js";
import { memoriesOf } from "../memories.js";
import { worldDefinitionSchema } from "../../world/schema.js";
import { aisToStations, stationsToAis } from "../../world/ais.js";
import { addToWorldMemory, continueAiCall, startAiCall } from "../../game/ai-function.js";

const book = (id: string, name: string, station?: Partial<ModuleStation>, more: Partial<Worldbook> = {}): Worldbook => ({
  id, name, order: 0, activation: { mode: "always" }, host: "card", ...(station ? { station: station as ModuleStation } : {}), ...more,
} as Worldbook);
const card = (worldbooks: Worldbook[], more: Partial<WorldDefinition> = {}): WorldDefinition => ({
  id: "ministry", version: "21.0.0", name: "The Ministry", description: "", author: "", entries: [], variables: [], rules: [], components: [], audioTracks: [], settings: {},
  worldbooks, ...more,
} as unknown as WorldDefinition);
const called = (more: Partial<ModuleStation> = {}): Partial<ModuleStation> => ({ kind: "worker", trigger: { on: "ui" }, task: "Mark what was said.", say: "none", ...more });
const MORNING = { id: "morning", name: "This morning", kind: "transcript" as const };
const state = (memories?: StoredMemories): GameState => ({ variables: {}, turnCount: 0, metadata: memories ? { [GAME_MEMORIES_KEY]: memories } : {} } as unknown as GameState);
const fill = (world: WorldDefinition, n: number): StoredMemories => {
  let stored: StoredMemories = {};
  for (let i = 1; i <= n; i++) {
    const added = addMemoryLine(world, stored, "morning", { who: i % 2 ? "Player" : "Official", text: `line ${i}` });
    if (added.ok) stored = added.memories;
  }
  return stored;
};

describe("a memory the game writes to", () => {
  const world = card([book("judge", "Judge", called({ sees: { memories: [{ id: "morning", limit: 3 }] } }))], { memories: [MORNING, { id: "conversation", name: "The chat" }] });

  it("is the card's to declare: only an entry of kind transcript can be written to", () => {
    expect(writtenMemories(world)).toEqual([{ id: "morning", name: "This morning" }]);
    expect(writtenMemories({})).toEqual([]);
    expect(addMemoryLine(world, {}, "conversation", { who: "Player", text: "hello" })).toEqual({ ok: false, reason: "unknown-memory" });
    expect(addMemoryLine(world, {}, "evening", { who: "Player", text: "hello" })).toEqual({ ok: false, reason: "unknown-memory" });
    expect(worldDefinitionSchema.safeParse(world).success).toBe(true);
  });

  it("a line is who, the words, and a small stamp; a line with no words is refused", () => {
    const added = addMemoryLine(world, {}, "morning", { who: "  Winston \n Smith ", text: "  I was at my desk.  ", data: { room: "flat", telescreen: true } });
    expect(added).toEqual({ ok: true, line: { who: "Winston Smith", text: "I was at my desk.", data: { room: "flat", telescreen: true } }, memories: { morning: [{ who: "Winston Smith", text: "I was at my desk.", data: { room: "flat", telescreen: true } }] } });
    expect(addMemoryLine(world, {}, "morning", { who: "Player", text: "   " })).toEqual({ ok: false, reason: "empty" });
    // nobody named: the game said it
    expect(addMemoryLine(world, {}, "morning", { text: "A knock at the door." })).toMatchObject({ ok: true, line: { who: "Game", text: "A knock at the door." } });
  });

  it("keeps the last lines only, and cuts what is too long", () => {
    const stored = fill(world, MEMORY_LINES_KEPT + 15);
    expect(stored.morning).toHaveLength(MEMORY_LINES_KEPT);
    expect(stored.morning![0]!.text).toBe("line 16");
    expect(stored.morning!.at(-1)!.text).toBe(`line ${MEMORY_LINES_KEPT + 15}`);
    const long = addMemoryLine(world, {}, "morning", { who: "x".repeat(200), text: "y".repeat(MEMORY_LINE_CHARS + 500), data: { blob: "z".repeat(MEMORY_DATA_CHARS * 2) } });
    expect(long.ok && long.line.who.length).toBe(MEMORY_WHO_CHARS);
    expect(long.ok && long.line.text.length).toBe(MEMORY_LINE_CHARS);
    expect(long.ok && typeof long.line.data === "string" && long.line.data.length).toBe(MEMORY_DATA_CHARS);
    // a stamp that cannot be written down is left off, and the line is still kept
    const loop: Record<string, unknown> = {}; loop.self = loop;
    expect(addMemoryLine(world, {}, "morning", { who: "Player", text: "hm", data: loop })).toMatchObject({ ok: true, line: { who: "Player", text: "hm" } });
  });

  it("adding a line leaves what was there untouched", () => {
    const before = fill(world, 2);
    const copy = JSON.parse(JSON.stringify(before)) as StoredMemories;
    addMemoryLine(world, before, "morning", { who: "Player", text: "three" });
    expect(before).toEqual(copy);
  });

  it("reads back from a session whatever shape its metadata is in", () => {
    expect(storedMemories(null)).toEqual({});
    expect(storedMemories(state())).toEqual({});
    expect(storedMemories({ metadata: { [GAME_MEMORIES_KEY]: { morning: [{ who: "Player", text: "hi" }, "junk", { who: 1 }], other: "junk" } } } as never)).toEqual({ morning: [{ who: "Player", text: "hi" }] });
  });

  it("an AI is handed the last lines of the memories it names, with the stamp beside the words", () => {
    const stored = fill(world, 10);
    const judge = world.worldbooks![0]!.station!;
    expect(memoriesForAi(world, judge, stored)).toEqual([{ id: "morning", name: "This morning", lines: stored.morning!.slice(-3) }]);
    expect(renderMemoryLine({ who: "Player", text: "I was\nat my desk.", data: { room: "flat" } })).toBe('Player: I was at my desk.  [{"room":"flat"}]');
    expect(renderMemoryLine({ who: "Official", text: "Stand up." })).toBe("Official: Stand up.");
    expect(renderMemoryLine({ who: "Player", text: "Yes.", data: "standing, card in view" })).toBe("Player: Yes.  [standing, card in view]");
  });

  it("how many lines: what it asks for, 20 when it does not say, never more than 60", () => {
    const stored = fill(world, 100);
    const lines = (limit?: number) => memoriesForAi(world, { sees: { memories: [{ id: "morning", ...(limit !== undefined ? { limit } : {}) }] } }, stored)[0]!.lines.length;
    expect(lines()).toBe(MEMORY_READ_DEFAULT);
    expect(lines(40)).toBe(40);
    expect(lines(500)).toBe(MEMORY_READ_MAX);
    expect(lines(0)).toBe(1);
  });

  it("a memory with no lines yet, one the card does not declare, or one named twice is not handed over", () => {
    expect(memoriesForAi(world, { sees: { memories: [{ id: "morning" }] } }, {})).toEqual([]);
    expect(memoriesForAi(world, { sees: { memories: [{ id: "evening" }, { id: "conversation" }] } }, { evening: [{ who: "a", text: "b" }], conversation: [{ who: "a", text: "b" }] })).toEqual([]);
    expect(memoriesForAi(world, { sees: { memories: [{ id: "morning", limit: 2 }, { id: "morning", limit: 9 }] } }, fill(world, 5))).toHaveLength(1);
    expect(memoriesForAi(world, { sees: {} }, fill(world, 5))).toEqual([]);
    expect(memoriesForAi(world, null, fill(world, 5))).toEqual([]);
  });

  it("an AI's words go into the memories its station adds to", () => {
    const official = { addsTo: ["morning", "morning", "evening"] };
    const after = addAiWords(world, {}, official, "The official", "You were late.");
    expect(after).toEqual({ morning: [{ who: "The official", text: "You were late." }] });
    const same: StoredMemories = {};
    expect(addAiWords(world, same, official, "The official", "   ")).toBe(same);
    expect(addAiWords(world, same, {}, "The official", "Words")).toBe(same);
  });
});

describe("a called AI's prompt", () => {
  const judgeBook = book("judge", "Judge", called({ sees: { memories: [{ id: "morning", limit: 2 }] } }));
  const plainBook = book("clerk", "Clerk", called());
  const world = card([judgeBook, plainBook], { memories: [MORNING] });
  const stored: StoredMemories = { morning: [{ who: "Player", text: "one" }, { who: "Official", text: "two", data: { order: "stand" } }, { who: "Player", text: "three" }] };

  it("carries the lines, oldest first, under the memory's name", () => {
    const prompt = buildAiCallPrompt({ world, state: state(stored), book: judgeBook, station: judgeBook.station!, input: "review", history: [], thread: [], memories: memoriesForAi(world, judgeBook.station, stored) });
    expect(prompt[0]!.content).toContain('This morning, the latest 2 lines, oldest first:\nOfficial: two  [{"order":"stand"}]\nPlayer: three');
    expect(prompt[0]!.content).not.toContain("Player: one");
  });

  it("is exactly what it was for an AI that names no such memory, even when the session holds lines", () => {
    const args = { world, state: state(stored), book: plainBook, station: plainBook.station!, input: "hello", history: [{ role: "user", content: "hi" }], thread: [{ in: "a", out: "b" }] };
    const before = buildAiCallPrompt(args);
    expect(buildAiCallPrompt({ ...args, memories: memoriesForAi(world, plainBook.station, stored) })).toEqual(before);
    expect(buildAiCallPrompt({ ...args, memories: [] })).toEqual(before);
    // and the same card with no memory declared, in a session with none
    const bare = card([plainBook]);
    expect(buildAiCallPrompt({ ...args, world: bare, state: state() })).toEqual(before);
    expect(JSON.stringify(before)).not.toContain("oldest first");
  });
});

describe("the list of what a card remembers", () => {
  const stations = [
    book("judge", "Judge", called({ sees: { memories: [{ id: "morning", limit: 40 }] } })),
    book("writer", "The official's line", called({ sees: { memories: [{ id: "morning" }] }, addsTo: ["morning"] })),
    book("clerk", "Clerk", called()),
    book("off", "Switched off", called({ sees: { memories: [{ id: "morning" }] }, addsTo: ["morning"] }), { enabled: false }),
  ];

  it("names a memory the game writes to, with who reads it and whose words go in", () => {
    const world = card(stations, { memories: [{ ...MORNING, note: "everything said this morning" }] });
    expect(memoriesOf(world).find((memory) => memory.id === "morning")).toEqual({
      id: "morning", kind: "transcript", name: "This morning", note: "everything said this morning", where: "card", readers: ["judge", "writer"], writers: ["writer"],
    });
  });

  it("says when the card's own code adds to it", () => {
    const files = { "index.tsx": 'api.addToMemory("morning", { who: "Player", text: said });', "other.tsx": "const x = 1;" };
    expect(memoriesCodeAddsTo(files)).toEqual({ ids: new Set(["morning"]), any: false });
    expect(memoriesCodeAddsTo({ "a.ts": "world.addToMemory(which, line)" })).toEqual({ ids: new Set(), any: true });
    expect(memoriesCodeAddsTo(null)).toEqual({ ids: new Set(), any: false });
    const world = card(stations, { memories: [MORNING, { id: "cell", name: "The cell", kind: "transcript" }], rootComponent: { id: "r", name: "Screen", entryFile: "index.tsx", updatedAt: "", files } } as never);
    expect(memoriesOf(world).find((memory) => memory.id === "morning")).toMatchObject({ byCode: true });
    expect(memoriesOf(world).find((memory) => memory.id === "cell")).toEqual({ id: "cell", kind: "transcript", name: "The cell", where: "card", readers: [], writers: [] });
  });

  it("is unchanged for a card that declares none", () => {
    const world = card(stations);
    expect(memoriesOf(world).some((memory) => memory.kind === "transcript")).toBe(false);
    expect(memoriesOf(world)).toEqual(memoriesOf(card(stations, { memories: [{ id: "conversation", name: "The conversation" }] })));
  });

  it("survives a trip through the one-record-per-AI shape", () => {
    const world = card(stations, { memories: [MORNING] });
    const back = aisToStations(stationsToAis(world));
    expect(back.worldbooks!.find((b) => b.id === "writer")!.station).toMatchObject({ sees: { memories: [{ id: "morning" }] }, addsTo: ["morning"] });
    expect(back.worldbooks!.find((b) => b.id === "judge")!.station).toMatchObject({ sees: { memories: [{ id: "morning", limit: 40 }] } });
    expect(memoriesOf(back)).toEqual(memoriesOf(world));
  });
});

describe("a game that keeps the session with its save", () => {
  const raw = {
    id: "ministry", version: "21.0.0", name: "The Ministry", description: "", author: "", entries: [], variables: [], rules: [], components: [], audioTracks: [], settings: {},
    memories: [MORNING],
    worldbooks: [
      book("judge", "Judge", called({ sees: { memories: [{ id: "morning", limit: 5 }] } })),
      book("official", "The official", called({ addsTo: ["morning"], sees: { memories: [{ id: "morning", limit: 5 }] } })),
    ],
  } as unknown as Record<string, unknown>;

  it("adds a line with no model call, and the next AI it calls is shown it", () => {
    const first = addToWorldMemory({ card: raw, memory: "morning", line: { who: "Player", text: "I was at my desk.", data: { room: "flat" } } });
    expect(first.line).toEqual({ who: "Player", text: "I was at my desk.", data: { room: "flat" } });
    const step = startAiCall({ card: raw, ai: "Judge", input: "review", session: first.session });
    expect(step.call!.messages[0]!.content).toContain('Player: I was at my desk.  [{"room":"flat"}]');
  });

  it("an AI that adds its words to a memory does so when it answers, and the next call reads them", () => {
    const start = startAiCall({ card: raw, ai: "The official", input: "speak" });
    expect(start.call!.messages[0]!.content).not.toContain("oldest first");
    const done = continueAiCall(start, "Stand up, Smith.");
    expect(done.done).toBe(true);
    expect(storedMemories(done.session.state)).toEqual({ morning: [{ who: "The official", text: "Stand up, Smith." }] });
    const next = startAiCall({ card: raw, ai: "Judge", input: "review", session: done.session, now: Date.now() + 1000 });
    expect(next.call!.messages[0]!.content).toContain("This morning, the latest line, oldest first:\nThe official: Stand up, Smith.");
  });

  it("refuses a memory the card does not declare, and a line with no words", () => {
    expect(() => addToWorldMemory({ card: raw, memory: "evening", line: { who: "Player", text: "hi" } })).toThrow(/declares no memory "evening"/);
    expect(() => addToWorldMemory({ card: raw, memory: "morning", line: { who: "Player", text: " " } })).toThrow(/no words/);
  });
});
