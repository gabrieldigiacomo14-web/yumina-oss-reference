import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { db } from "../db/index.js";
import { agentRuns, studioConversations, user, worlds } from "../db/schema.js";
import { agentRoutes, streamAgentLoop, type AgentLoopParams } from "./agent.js";
import type { ChatMessage, GenerateParams, LLMProvider, StreamChunk, ToolCall, ToolDefinition } from "../lib/llm/types.js";
import { UPDATE_PLAN_TOOL } from "../lib/studio-tools/plan.js";

before(async () => { await import(new URL("../../scripts/test-local-schema.mjs", import.meta.url).href); });

// Run only through scripts/test-local.mjs (isolated in-memory database, no Redis).
const TOOLS: ToolDefinition[] = [UPDATE_PLAN_TOOL, { type: "function", function: {
  name: "write_variable", description: "Create a test variable",
  parameters: { type: "object", properties: { id: { type: "string" } } },
} }];
type Script = (params: GenerateParams) => AsyncIterable<StreamChunk>;
class ScriptedProvider implements LLMProvider {
  calls: GenerateParams[] = [];
  constructor(private scripts: Script[]) {}
  async *generateStream(params: GenerateParams) {
    const script = this.scripts[this.calls.length];
    this.calls.push(params);
    assert.ok(script, "The loop must not issue an unplanned provider request");
    yield* script(params);
  }
  async listModels() { return []; }
}
const usage = { promptTokens: 10, completionTokens: 10, totalTokens: 20 };
const call = (name: string, args: unknown): ToolCall =>
  ({ id: `call-${crypto.randomUUID()}`, type: "function", function: { name, arguments: JSON.stringify(args) } });
function tools(calls: ToolCall[], during?: () => Promise<unknown>): Script {
  return async function* () {
    await during?.();
    for (const [index, toolCall] of calls.entries()) yield { type: "tool_call_end", content: "", toolCallIndex: index, toolCall };
    yield { type: "done", content: "", usage, stopReason: "tool_use" };
  };
}
function text(content: string, during?: () => Promise<unknown>): Script {
  return async function* () {
    await during?.();
    yield { type: "text", content };
    yield { type: "done", content: "", usage, stopReason: "end_turn" };
  };
}

async function fixture() {
  const userId = crypto.randomUUID();
  const worldId = crypto.randomUUID();
  const world = migrateWorldDefinition({ id: worldId, version: "19.0.0", name: "Unknown tool", description: "", author: "t",
    entries: [], variables: [], rules: [], reactions: [], components: [], audioTracks: [], customUI: [],
    settings: { maxTokens: 4000, temperature: 1, playerName: "User" },
  } as unknown as WorldDefinition);
  await db.insert(user).values({ id: userId, name: "Unknown tool", email: `${userId}@test.local` });
  await db.insert(worlds).values({ id: worldId, creatorId: userId, name: world.name, status: "draft",
    schema: world as unknown as Record<string, unknown> });
  const [conversation] = await db.insert(studioConversations).values({ worldId, userId }).returning();
  const [run] = await db.insert(agentRuns).values({ worldId, userId, conversationId: conversation!.id,
    model: "test/byok", status: "running", messages: [{ role: "user", content: "Build affection." }] }).returning();
  return { userId, worldId, runId: run!.id, conversationId: conversation!.id, world };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;

async function runLoop(f: Fixture, provider: LLMProvider, extra: Partial<AgentLoopParams> = {}) {
  const params: AgentLoopParams = {
    runId: f.runId, conversationId: f.conversationId, worldId: f.worldId, userId: f.userId,
    world: f.world, messages: [{ role: "user", content: "Build affection." }], model: "test/byok",
    provider, isByok: true, apiKeyTier: "regular", iteration: 0, maxIterations: 6, tools: TOOLS, ...extra,
  };
  const app = new Hono();
  app.post("/loop", c => streamAgentLoop(c, params));
  const body = await (await app.request("/loop", { method: "POST" })).text();
  return body.split(/\r?\n\r?\n/).flatMap(frame => {
    const event = /^event: ?(.+)$/m.exec(frame)?.[1]?.trim();
    const data = /^data: ?(.+)$/m.exec(frame)?.[1];
    return event && data ? [{ event, data: JSON.parse(data) as Record<string, unknown> }] : [];
  });
}
describe("a call to a tool the run was not given", { concurrency: false }, () => {
  it("is answered with an error and the run carries on", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([
      tools([call("edit_entities", { id: "affection" }), call("write_variable", { id: "affection", name: "affection", type: "number", defaultValue: 0 })]),
      text("Done."),
    ]);
    await runLoop(f, provider);
    assert.equal(provider.calls.length, 2, "The run asked the model again instead of dying");
    const results = provider.calls[1]!.messages.filter((m) => m.role === "tool");
    const invented = results.find((m) => /no tool named .*edit_entities/.test(String(m.content)));
    assert.ok(invented, "The invented call has its own result");
    assert.equal(results.length, 2, "Each call has exactly one result");
    const [run] = await db.select({ status: agentRuns.status }).from(agentRuns).where(eq(agentRuns.id, f.runId));
    assert.equal(run!.status, "completed");
  });

  it("does not run a known tool that this run was not offered", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([
      tools([call("write_entry", { name: "x", content: "y" })]),
      text("Done."),
    ]);
    await runLoop(f, provider);
    const [world] = await db.select({ schema: worlds.schema }).from(worlds).where(eq(worlds.id, f.worldId));
    assert.equal(((world!.schema as { entries?: unknown[] }).entries ?? []).length, 0, "No entry was written");
    assert.match(String(provider.calls[1]!.messages.at(-1)!.content), /no tool named .*write_entry/);
  });
});
