import "../test/database-fixture.js";
import assert from "node:assert/strict";
import { before, beforeEach, mock, test } from "node:test";
import { eq } from "drizzle-orm";
import type { GameState, WorldDefinition } from "@yumina/engine";
import { db } from "../db/index.js";
import { playSessions, user, worlds } from "../db/schema.js";
import * as compaction from "./session-compaction.js";
import * as roleModel from "./role-model.js";

// A worker the turn wakes, whose answer has fields routed to variables: the
// fields land in the session like a called AI's. They used to be dropped, so
// a card's "every 3 turns, set npc1_location" never moved anything.
let script: string[] = [];
const prompts: string[] = [];
mock.module(new URL("./session-compaction.ts", import.meta.url).href, { namedExports: { ...compaction,
  generateStorySummaryText: async (args: { prompt: Array<{ content: string }> }) => {
    prompts.push(args.prompt.map((m) => m.content).join("\n"));
    const next = script.shift();
    if (next === undefined) throw new Error("no more answers scripted");
    return next;
  },
} });
mock.module(new URL("./role-model.ts", import.meta.url).href, { namedExports: { ...roleModel,
  worldAiModel: async () => "players/own-model",
} });
const { runWorkerNow } = await import("./worker-station.js");

const p = `wf-${crypto.randomUUID().slice(0, 8)}`;
const owner = `${p}-owner`;
const sessionId = `${p}-s`;
const generation = "g1";

function world(station: Record<string, unknown>, more: Partial<WorldDefinition> = {}): WorldDefinition {
  return {
    id: "w", name: "Town", entries: [], rules: [], reactions: [],
    variables: [
      { id: "loc", name: "NPC location", type: "string", defaultValue: "tavern" },
      { id: "runs", name: "Runs", type: "number", defaultValue: 0 },
      { id: "locked", name: "Locked", type: "number", defaultValue: 0 },
      { id: "seenRun", name: "Seen", type: "boolean", defaultValue: false },
    ],
    worldbooks: [{
      id: "director", name: "Director", order: 0, activation: { mode: "always" },
      station: { kind: "worker", task: "Move the NPC.", trigger: { on: "turns", every: 3 }, ...station },
    }],
    ...more,
  } as unknown as WorldDefinition;
}
const fields = [
  { name: "loc", type: "choice", options: ["tavern", "square"], to: { kind: "variable", variableId: "loc" } },
  { name: "runs", type: "number", min: 1, max: 1, to: { kind: "variable", variableId: "runs", op: "add" } },
];
const startState = { variables: { loc: "tavern", runs: 0, locked: 0, seenRun: false }, turnCount: 3, metadata: {} };
const stored = async () => (await db.select({ state: playSessions.state, runMemories: playSessions.runMemories }).from(playSessions).where(eq(playSessions.id, sessionId)))[0]!;
const run = (w: WorldDefinition, expectedGeneration = generation) => runWorkerNow({
  sessionId, userId: owner, worldName: w.name, worldDef: w, book: w.worldbooks![0]!,
  state: startState as unknown as GameState, cause: { on: "turns", turn: 3 }, expectedGeneration,
});

before(async () => {
  await db.insert(user).values({ id: owner, name: "Owner", email: `${owner}@test.invalid` });
  const [row] = await db.insert(worlds).values({ creatorId: owner, name: "Town", status: "published", schema: world({}) as unknown as Record<string, unknown> }).returning();
  await db.insert(playSessions).values({ id: sessionId, userId: owner, worldId: row!.id });
});
beforeEach(async () => {
  script = [];
  prompts.length = 0;
  await db.update(playSessions).set({ state: startState, runMemories: { generation } }).where(eq(playSessions.id, sessionId));
});

test("a turns worker with fields writes them to its variables and leaves the values for its readers", async () => {
  script = ["```json\n{\"loc\":\"square\",\"runs\":1}\n```"];
  await run(world({ output: fields, sees: { variables: ["loc", "runs"] } }));
  const row = await stored();
  const vars = (row.state as { variables: Record<string, unknown> }).variables;
  assert.equal(vars.loc, "square");
  assert.equal(vars.runs, 1);
  const slot = (row.runMemories as { workers: Array<{ status: string; text?: string }> }).workers[0]!;
  assert.equal(slot.status, "ready");
  assert.equal(slot.text, "loc: square\nruns: 1");
  assert.match(prompts[0]!, /Answer with ONLY one JSON object/);
  assert.match(prompts[0]!, /NPC location: "tavern"/, "it sees the variables it was given");
});

test("a bad answer is asked again once; a second bad one writes nothing and leaves the fallback line", async () => {
  script = ["the NPC wanders off", "{\"loc\":\"moon\"}"];
  await run(world({ output: fields, onError: { fallback: ["Nothing moved."] } }));
  assert.equal(prompts.length, 2);
  assert.match(prompts[1]!, /That answer was not usable/);
  const row = await stored();
  assert.equal((row.state as { variables: Record<string, unknown> }).variables.loc, "tavern");
  assert.equal((row.runMemories as { workers: Array<{ text?: string }> }).workers[0]!.text, "Nothing moved.");
});

test("a field aimed outside what the worker names (writes.variables) is not written", async () => {
  script = ["{\"loc\":\"square\",\"runs\":1}"];
  await run(world({ output: fields, writes: { variables: ["runs"] } }));
  const vars = ((await stored()).state as { variables: Record<string, unknown> }).variables;
  assert.equal(vars.loc, "tavern");
  assert.equal(vars.runs, 1);
});

test("its writes wake the behaviors that watch them", async () => {
  script = ["{\"loc\":\"square\",\"runs\":1}"];
  const reactions = [{
    id: "saw", name: "Saw it run", priority: 0, enabled: true, conditions: [], conditionLogic: "all",
    when: { eventType: "state:changed", match: { variableId: { operator: "eq", value: "runs" } } },
    then: [{ type: "set", path: "seenRun", value: true, operation: "set" }],
  }];
  await run(world({ output: fields }, { reactions } as unknown as Partial<WorldDefinition>));
  assert.equal(((await stored()).state as { variables: Record<string, unknown> }).variables.seenRun, true);
});

test("a session rewound while it thought is left alone", async () => {
  script = ["{\"loc\":\"square\",\"runs\":1}"];
  await db.update(playSessions).set({ runMemories: { generation: "g2" } }).where(eq(playSessions.id, sessionId));
  await run(world({ output: fields }), "g1");
  assert.equal(prompts.length, 0, "a stale run does not even ask");
  assert.equal(((await stored()).state as { variables: Record<string, unknown> }).variables.loc, "tavern");
});

test("a worker without fields still writes plain prose for its readers and changes no variable", async () => {
  script = ["The NPC drifts toward the square."];
  await run(world({}));
  const row = await stored();
  assert.equal((row.state as { variables: Record<string, unknown> }).variables.loc, "tavern");
  assert.equal((row.runMemories as { workers: Array<{ text?: string }> }).workers[0]!.text, "The NPC drifts toward the square.");
  assert.match(prompts[0]!, /Write plain prose/);
});
