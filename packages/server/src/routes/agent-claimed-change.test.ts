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
  const world = migrateWorldDefinition({ id: worldId, version: "19.0.0", name: "Claimed change", description: "", author: "t",
    entries: [], variables: [], rules: [], reactions: [], components: [], audioTracks: [], customUI: [],
    settings: { maxTokens: 4000, temperature: 1, playerName: "User" },
  } as unknown as WorldDefinition);
  await db.insert(user).values({ id: userId, name: "Claimed change", email: `${userId}@test.local` });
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
const NOTE = /says the card was changed, but nothing was changed/;

describe("a reply that says the card changed when nothing was written", { concurrency: false }, () => {
  it("is asked once to make the change, and the change is made", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([
      text("改好了。好感度变量已经加上，开局是 0。"),
      tools([call("write_variable", { id: "affection", name: "affection", type: "number", defaultValue: 0 })]),
      text("加好了：affection，开局 0。"),
    ]);
    await runLoop(f, provider);
    assert.equal(provider.calls.length, 3);
    assert.match(String(provider.calls[1]!.messages.at(-1)!.content), NOTE);
    const [world] = await db.select({ schema: worlds.schema }).from(worlds).where(eq(worlds.id, f.worldId));
    assert.equal(((world!.schema as { variables?: unknown[] }).variables ?? []).length, 1, "The variable now exists");
  });

  it("asks only once: a model that says nothing needed changing ends the run", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([
      text("Fixed. The prompt below now has the mask removed."),
      text("The card itself was not changed; the prompt above is for you to copy."),
    ]);
    await runLoop(f, provider);
    assert.equal(provider.calls.length, 2);
    const [run] = await db.select({ status: agentRuns.status }).from(agentRuns).where(eq(agentRuns.id, f.runId));
    assert.equal(run!.status, "completed");
  });

  it("leaves a run that wrote something alone", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([
      tools([call("write_variable", { id: "affection", name: "affection", type: "number", defaultValue: 0 })]),
      text("改好了，好感度已经加上。"),
    ]);
    await runLoop(f, provider);
    assert.equal(provider.calls.length, 2);
  });

  it("leaves an answer that does not report a change alone", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([text("好感度现在开局是 0，最高 100。")]);
    await runLoop(f, provider);
    assert.equal(provider.calls.length, 1);
  });

  it("is not used in discussion mode", async () => {
    const f = await fixture();
    const provider = new ScriptedProvider([text("已经改好了的话，下一步可以加结局。")]);
    await runLoop(f, provider, { context: { mode: "advise" } } as Partial<AgentLoopParams>);
    assert.equal(provider.calls.length, 1);
  });
});
