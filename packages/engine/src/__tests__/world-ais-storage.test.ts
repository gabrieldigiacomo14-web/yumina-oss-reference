/**
 * A card saved with its AIs in `ais` reads back as the card it was.
 *
 * Two things are held here. Every station the schema allows goes to an AI and
 * back unchanged (stations are drawn at random from the schema's own enums
 * and optional fields, with a fixed seed). And `worldForStorage`, the shape a
 * card is saved in, gives the same loaded card through `migrateWorldDefinition`
 * as the card had before: nothing an AI is sent or may change depends on which
 * shape was stored.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { WorldAi, WorldDefinition, Worldbook } from "../types/index.js";
import { resolveStation } from "../lorebook/station.js";
import { worldAiSchema, worldbookSchema, worldDefinitionSchema } from "../world/schema.js";
import { WORLD_AIS_VERSION, aiRoundTripDiff, aisToStations, readAis, stationsToAis, worldForStorage } from "../world/ais.js";
import { migrateWorldDefinition } from "../migration/migrate-v1-to-v2.js";
import { memoriesOf } from "../room/memories.js";
import { writesOf } from "../state/variable-activation.js";

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ── stations drawn from the schema's enums and optional fields ──
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Rand = ReturnType<typeof rng>;
const pick = <T>(r: Rand, items: readonly T[]): T => items[Math.floor(r() * items.length)]!;
/** Absent about half the time, so every optional field is seen both ways. */
const maybe = <T>(r: Rand, make: () => T): T | undefined => (r() < 0.5 ? make() : undefined);
const clean = <T extends object>(o: T): T => { for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]; return o; };

const IDS = ["a", "b", "c", "d"] as const;
const condition = (r: Rand) => ({ variableId: pick(r, ["hp", "day", "mood"]), operator: pick(r, ["eq", "gte", "lte"]), value: pick(r, [0, 3, "x"]) });
const input = (r: Rand) => {
  const from = pick(r, ["core", "*", ...IDS]);
  const as = maybe(r, () => pick(r, ["history", "lore"] as const));
  const kind = pick(r, ["memory", "worker", "variables", "transcript"] as const);
  if (kind === "transcript") return clean({ kind, from: from === "*" ? "core" : from, limit: pick(r, [1, 12, 40]), as });
  if (kind === "variables") return clean({ kind, from: from === "*" ? "core" : from, as });
  return clean({ kind, from, as, limit: maybe(r, () => pick(r, [1, 3, 20])) });
};
const trigger = (r: Rand) => pick(r, [
  () => ({ on: "module-closed" as const, from: pick(r, ["*", ...IDS]) }),
  () => clean({ on: "conditions" as const, conditions: [condition(r)], conditionLogic: maybe(r, () => pick(r, ["all", "any"] as const)) }),
  () => ({ on: "turns" as const, every: pick(r, [1, 5, 100]) }),
  () => ({ on: "after" as const, from: pick(r, ["core", ...IDS]) }),
  () => ({ on: "quiet" as const, seconds: pick(r, [15, 60, 3600]) }),
  () => ({ on: "ui" as const }),
])();
const field = (r: Rand) => clean({
  name: pick(r, ["say", "mood", "choice"]), type: pick(r, ["text", "number", "choice", "list"] as const),
  options: maybe(r, () => ["yes", "no"]), min: maybe(r, () => -5), max: maybe(r, () => 5), hint: maybe(r, () => "how it went"),
  to: maybe(r, () => pick(r, [{ kind: "say" as const }, clean({ kind: "variable" as const, variableId: "mood", op: maybe(r, () => pick(r, ["set", "add", "push"] as const)) }), clean({ kind: "event" as const, name: maybe(r, () => "judged") })])),
});
const station = (r: Rand) => clean({
  kind: pick(r, ["narrator", "worker", "custom"] as const),
  makes: maybe(r, () => pick(r, ["picture", "speech", "video", "words", "fields"])),
  model: maybe(r, () => pick(r, ["", "some/model-id"])),
  inputs: maybe(r, () => Array.from({ length: Math.floor(r() * 3) }, () => input(r))),
  history: maybe(r, () => pick(r, ["shared", "own"] as const)),
  historyLimit: maybe(r, () => pick(r, [1, 30, 500])),
  memoryPool: maybe(r, () => pick(r, ["cellar", "a"])),
  onClose: maybe(r, () => pick(r, ["archive", "keep"] as const)),
  archivePrompt: maybe(r, () => pick(r, ["", "Record how it ended."])),
  trigger: maybe(r, () => trigger(r)),
  task: maybe(r, () => pick(r, ["", "Judge the reply."])),
  name: maybe(r, () => pick(r, ["", "  ", "Rat King", "Module a"])),
  takes: maybe(r, () => pick(r, ["", "what the player said"])),
  sees: maybe(r, () => clean({
    variables: maybe(r, () => pick(r, [[], ["hp"], ["set-1", "day"]])), history: maybe(r, () => pick(r, [0, 12, 60])),
    ownThread: maybe(r, () => r() < 0.5), lore: maybe(r, () => pick(r, [[], ["card"], ["card", "b"]])),
  })),
  writes: maybe(r, () => clean({ variables: maybe(r, () => pick(r, [[], ["mood"]])) })),
  pieces: maybe(r, () => pick(r, [[], [clean({ conditions: [condition(r)], conditionLogic: maybe(r, () => "any" as const), text: "Be kind." })]])),
  output: maybe(r, () => Array.from({ length: Math.floor(r() * 3) }, () => field(r))),
  say: maybe(r, () => pick(r, ["story", "none", "phone"])),
  onError: maybe(r, () => clean({
    timeoutSec: maybe(r, () => pick(r, [1.5, 2.5, 5, 120])), retries: maybe(r, () => pick(r, [0, 3])),
    fallback: maybe(r, () => pick(r, [[], ["..."]])), randomChoice: maybe(r, () => r() < 0.5),
    fallbackModel: maybe(r, () => "player" as const),
  })),
  cooldownSec: maybe(r, () => pick(r, [0, 30, 3600])),
  maxTokens: maybe(r, () => pick(r, [50, 900, 4000])),
  temperature: maybe(r, () => pick(r, [0, 0.7, 1.5])),
  answer: maybe(r, () => pick(r, ["text", "json"] as const)),
});
const module_ = (r: Rand, id: string): Worldbook => clean({
  id, name: pick(r, [`Module ${id}`, "Rat King", ""]),
  description: maybe(r, () => "where it happens"), note: maybe(r, () => "remember the torch"), enabled: maybe(r, () => r() < 0.5),
  activation: pick(r, [{ mode: "always" as const }, { mode: "keywords" as const, keywords: ["cellar"], exclusive: true }]),
  station: maybe(r, () => station(r)),
  host: maybe(r, () => pick(r, ["card", "unplaced", id, ...IDS])),
  narratorHere: maybe(r, () => r() < 0.5),
  runScoped: maybe(r, () => r() < 0.5), runSummaryPrompt: maybe(r, () => "What was lost."),
  memorySubscriptions: maybe(r, () => pick(r, [[], [clean({ sourceBookId: "a", as: maybe(r, () => "lore" as const), limit: maybe(r, () => 2) })]])),
  order: pick(r, [0, 1, 7]), color: maybe(r, () => "#aabbcc"),
}) as unknown as Worldbook;

const CASES = 1500;
const cards = (() => {
  const r = rng(20261214);
  return Array.from({ length: CASES }, () => ({ worldbooks: IDS.slice(0, 1 + Math.floor(r() * IDS.length)).map((id) => module_(r, id)) }));
})();

describe("every station the schema allows", () => {
  it("is what the generator makes: each module passes the schema it is stored under, and every part of it comes up", () => {
    const seen = new Set<string>();
    for (const card of cards) for (const book of card.worldbooks) {
      const parsed = worldbookSchema.safeParse(book);
      expect(parsed.success, JSON.stringify(book)).toBe(true);
      if (book.station) for (const key of Object.keys(book.station)) seen.add(key);
      if (book.station) { seen.add(`kind:${book.station.kind}`); if (book.station.trigger) seen.add(`on:${book.station.trigger.on}`); }
    }
    for (const key of ["kind", "makes", "model", "inputs", "history", "historyLimit", "memoryPool", "onClose", "archivePrompt", "trigger", "task", "name",
      "takes", "sees", "writes", "pieces", "output", "say", "onError", "cooldownSec", "maxTokens", "temperature", "answer",
      "kind:narrator", "kind:worker", "kind:custom", "on:module-closed", "on:conditions", "on:turns", "on:after", "on:quiet", "on:ui"]) expect(seen.has(key), key).toBe(true);
  });

  it("goes to an AI and comes back exactly as it was", () => {
    for (const card of cards) {
      const lifted = stationsToAis(json(card));
      expect(aisToStations(json(lifted)), JSON.stringify(card)).toEqual(card);
      expect(aiRoundTripDiff(card)).toEqual([]);
    }
  });

  it("is an AI the list can hold", () => {
    for (const card of cards) for (const ai of stationsToAis(json(card)).ais) expect(worldAiSchema.safeParse(ai).success, JSON.stringify(ai)).toBe(true);
  });

  it("means the same to the code that runs it, before and after", () => {
    for (const card of cards) {
      const back = aisToStations(stationsToAis(json(card))).worldbooks!;
      card.worldbooks.forEach((book, i) => expect(resolveStation(back[i]!)).toEqual(resolveStation(book)));
    }
  });

  it("does not touch the card it is given", () => {
    const card = cards[7]!, before = json(card);
    aisToStations(stationsToAis(card));
    worldForStorage({ ...card, version: "21.0.0" });
    expect(card).toEqual(before);
  });
});

// ── the shape a card is saved in ──
const world = (worldbooks: Worldbook[], more: Record<string, unknown> = {}): WorldDefinition => ({
  id: "w", version: "21.0.0", name: "Tavern", description: "", author: "",
  entries: [{ id: "e1", name: "Who she is", content: "You are the Rat King.", role: "character", section: "system-presets", position: 0, alwaysSend: true, keywords: [], conditions: [], conditionLogic: "all", enabled: true, worldbookId: "a" }],
  variables: [{ id: "mood", name: "Mood", type: "number", defaultValue: 0 }, { id: "hp", name: "HP", type: "number", defaultValue: 3 }],
  rules: [], reactions: [], components: [], audioTracks: [], settings: {}, worldbooks, ...more,
} as unknown as WorldDefinition);

describe("worldForStorage: a card saved with its AIs in `ais`", () => {
  it("loads as the card it was, for every station the schema allows", () => {
    for (const card of cards) {
      const before = world(json(card.worldbooks));
      const stored = worldForStorage(json(before));
      expect(stored.version).toBe(WORLD_AIS_VERSION);
      expect(Array.isArray(stored.ais)).toBe(true);
      // none of the listed AIs is still on a module
      for (const ai of stored.ais) if (ai.id !== "story") expect(stored.worldbooks!.find((b) => b.id === ai.id)).not.toHaveProperty("station");
      expect(migrateWorldDefinition(json(stored) as unknown as WorldDefinition)).toEqual(migrateWorldDefinition(json(before)));
    }
  });

  it("changes nothing an AI is sent or may change: its memories and its writes are the same after a save and a load", () => {
    for (const card of cards.slice(0, 300)) {
      const before = migrateWorldDefinition(world(json(card.worldbooks)));
      const after = migrateWorldDefinition(json(worldForStorage(json(before))) as unknown as WorldDefinition);
      expect(memoriesOf(after)).toEqual(memoriesOf(before));
      for (const book of before.worldbooks ?? []) expect(writesOf(after, book.id)).toEqual(writesOf(before, book.id));
      expect(writesOf(after, null)).toEqual(writesOf(before, null));
    }
  });

  it("is kept whole by the card's schema, so validating a stored card does not drop its AIs", () => {
    const stored = worldForStorage(world(json(cards[3]!.worldbooks)));
    const parsed = worldDefinitionSchema.safeParse(json(stored));
    expect(parsed.success).toBe(true);
    expect((parsed.data as { ais?: unknown[] }).ais).toEqual(json(stored.ais));
    expect(readAis((parsed.data as { ais?: unknown }).ais)).toHaveLength(stored.ais.length);
  });

  it("saves twice to the same thing, and a save after a load is the same save", () => {
    const before = world(json(cards[11]!.worldbooks));
    const once = worldForStorage(json(before));
    expect(worldForStorage(json(once))).toEqual(once);
    expect(worldForStorage(migrateWorldDefinition(json(once) as unknown as WorldDefinition))).toEqual(once);
  });

  it("leaves on its module an AI the list could not give back, and the card still loads the same", () => {
    const long = "x".repeat(140);
    const st = { kind: "worker" as const, trigger: { on: "ui" as const }, task: "Tell a fortune." };
    const odd = [
      { id: "twin", name: "First", activation: { mode: "always" }, order: 0, station: st },
      { id: "twin", name: "Second", activation: { mode: "always" }, order: 1, station: { ...st, task: "Tell another." } },
      { id: long, name: "Long id", activation: { mode: "always" }, order: 2, station: st },
      { id: "story", name: "A module called story", activation: { mode: "always" }, order: 3, station: st },
      { id: "extra", name: "Extra", activation: { mode: "always" }, order: 4, entries: [], station: { ...st, somethingLater: { deep: [1, 2] } }, sourceBundleId: "pack-1" },
    ] as unknown as Worldbook[];
    const before = world(json(odd));
    const stored = worldForStorage(json(before));
    expect(stored.ais.map((a) => a.id)).toEqual(["story", "twin", "extra"]);
    expect(stored.worldbooks![1]).toEqual(odd[1]);
    expect(stored.worldbooks![2]).toEqual(odd[2]);
    expect(stored.worldbooks![3]).toEqual(odd[3]);
    expect(migrateWorldDefinition(json(stored) as unknown as WorldDefinition)).toEqual(migrateWorldDefinition(json(before)));
    expect((migrateWorldDefinition(json(stored) as unknown as WorldDefinition).worldbooks ?? [])).toEqual(odd);
  });

  it("gives the new number only to a card at the loaded version; any other keeps its own and is read by its list", () => {
    const books = json(cards[5]!.worldbooks);
    for (const version of ["20.0.0", "3.1", "21.0"]) {
      const stored = worldForStorage(world(json(books), { version }));
      expect(stored.version).toBe(version);
      expect(Array.isArray(stored.ais)).toBe(true);
    }
    const stored = worldForStorage(world(json(books)));
    expect(stored.version).toBe("22.0.0");
    expect(migrateWorldDefinition(json(stored) as unknown as WorldDefinition).version).toBe("21.0.0");
  });

  it("a pack has no story AI of its own", () => {
    const pack = { bundleVersion: 1, worldbooks: json(cards[2]!.worldbooks) };
    const stored = worldForStorage(pack, { story: false }) as unknown as { ais: WorldAi[]; worldbooks: Worldbook[] };
    expect(stored.ais.some((a) => a.id === "story")).toBe(false);
    expect(aisToStations(json(stored))).toEqual(pack);
  });
});

// ── every card and pack kept in the repository ──
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
function jsonFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) jsonFiles(path, out);
    else if (name.endsWith(".json")) out.push(path);
  }
  return out;
}
const samples = [
  join(repo, "packages/app/public/experiments/unperson/world.json"),
  ...jsonFiles(join(repo, "cardtemplates/bundles")),
  ...jsonFiles(join(repo, "worlds")),
].filter((path) => existsSync(path)).flatMap((path) => {
  try {
    const data = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    return Array.isArray(data.entries) && typeof data.name === "string" && !("bundleVersion" in data) ? [{ path: path.slice(repo.length + 1), data }] : [];
  } catch { return []; }
});

// The open-source export carries none of these files; there the generated cards above stand alone.
describe.skipIf(samples.length === 0)("the cards kept in the repository, saved with `ais` and loaded", () => {
  it.each(samples.map((s) => [s.path, s.data] as const))("%s loads to the same card, with the same stations", (_path, data) => {
    const before = migrateWorldDefinition(json(data) as unknown as WorldDefinition);
    const stored = worldForStorage(json(before));
    const after = migrateWorldDefinition(json(stored) as unknown as WorldDefinition);
    expect(after).toEqual(before);
    expect((after.worldbooks ?? []).map((b) => resolveStation(b))).toEqual((before.worldbooks ?? []).map((b) => resolveStation(b)));
    expect(memoriesOf(after)).toEqual(memoriesOf(before));
    // and straight from the file, before any load: the list alone is what is read
    expect(migrateWorldDefinition(json(worldForStorage(json(data) as unknown as WorldDefinition)) as unknown as WorldDefinition)).toEqual(before);
  });
});
