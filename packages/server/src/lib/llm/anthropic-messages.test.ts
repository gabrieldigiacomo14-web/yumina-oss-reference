import assert from "node:assert/strict";
import test from "node:test";
import { toAnthropicMessages } from "./anthropic-messages.js";
import { AnthropicProvider } from "./anthropic.js";
import type { ChatMessage, ToolDefinition } from "./types.js";

const call = (id: string, name: string, args: string) => ({ id, type: "function" as const, function: { name, arguments: args } });

/** What the Studio assistant sends on its second step: the first step's tool
 *  calls and their results, with the cache breakpoint on the last message. */
const secondStep: ChatMessage[] = [
  { role: "system", content: "You build cards." },
  { role: "user", content: "Translate this whole card." },
  { role: "assistant", content: "", tool_calls: [call("toolu_01", "read_entities", '{"ids":["a"]}'), call("toolu_02", "grep_world", '{"query":"x"}')] },
  { role: "tool", tool_call_id: "toolu_01", content: "entry a" },
  { role: "tool", tool_call_id: "toolu_02", content: "2 matches" },
];

test("tool calls and results take Anthropic's shape", () => {
  const out = toAnthropicMessages(secondStep, { breakpoints: [secondStep.length - 1], ttl: "5m" });
  assert.deepEqual(out, [
    { role: "user", content: "Translate this whole card." },
    {
      role: "assistant",
      content: [
        { type: "tool_use", id: "toolu_01", name: "read_entities", input: { ids: ["a"] } },
        { type: "tool_use", id: "toolu_02", name: "grep_world", input: { query: "x" } },
      ],
    },
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_01", content: "entry a" },
        { type: "tool_result", tool_use_id: "toolu_02", content: "2 matches", cache_control: { type: "ephemeral", ttl: "5m" } },
      ],
    },
  ]);
});

test("only user and assistant turns are sent", () => {
  const roles = toAnthropicMessages(secondStep).map((m) => m.role);
  assert.deepEqual(roles, ["user", "assistant", "user"]);
});

test("what the assistant said before calling a tool stays ahead of the call", () => {
  const out = toAnthropicMessages([
    { role: "user", content: "hi" },
    { role: "assistant", content: "Reading the card first.", tool_calls: [call("toolu_01", "read_entities", "{}")] },
    { role: "tool", tool_call_id: "toolu_01", content: "ok" },
  ]);
  assert.deepEqual(out[1]!.content, [
    { type: "text", text: "Reading the card first." },
    { type: "tool_use", id: "toolu_01", name: "read_entities", input: {} },
  ]);
});

test("ids another provider made are rewritten the same way on both sides", () => {
  const out = toAnthropicMessages([
    { role: "user", content: "hi" },
    { role: "assistant", content: "", tool_calls: [call("functions.read:0", "read_entities", "{}")] },
    { role: "tool", tool_call_id: "functions.read:0", content: "ok" },
  ]);
  const use = (out[1]!.content as Record<string, unknown>[])[0]!;
  const result = (out[2]!.content as Record<string, unknown>[])[0]!;
  assert.equal(use.id, "functions_read_0");
  assert.equal(result.tool_use_id, use.id);
});

test("arguments that are not a JSON object go back as an empty input", () => {
  const out = toAnthropicMessages([
    { role: "user", content: "hi" },
    { role: "assistant", content: "", tool_calls: [call("a", "write_entry", '{"text":"cut off'), call("b", "write_entry", "[1]"), call("c", "validate_world", "")] },
    { role: "tool", tool_call_id: "a", content: "invalid JSON" },
    { role: "tool", tool_call_id: "b", content: "invalid input" },
    { role: "tool", tool_call_id: "c", content: "" },
  ]);
  assert.deepEqual((out[1]!.content as Record<string, unknown>[]).map((b) => b.input), [{}, {}, {}]);
  // An empty result is sent without a content field.
  assert.deepEqual((out[2]!.content as Record<string, unknown>[])[2], { type: "tool_result", tool_use_id: "c" });
});

test("each assistant turn's results are one user message; a creator's message after them stays its own", () => {
  const out = toAnthropicMessages([
    { role: "user", content: "go" },
    { role: "assistant", content: "", tool_calls: [call("t1", "read_entities", "{}")] },
    { role: "tool", tool_call_id: "t1", content: "one" },
    { role: "user", content: "also do this" },
    { role: "assistant", content: "", tool_calls: [call("t2", "grep_world", "{}")] },
    { role: "tool", tool_call_id: "t2", content: "two" },
  ], { breakpoints: [3], ttl: "5m" });
  assert.deepEqual(out.map((m) => m.role), ["user", "assistant", "user", "user", "assistant", "user"]);
  assert.deepEqual(out[2]!.content, [{ type: "tool_result", tool_use_id: "t1", content: "one" }]);
  assert.deepEqual(out[3]!.content, [{ type: "text", text: "also do this", cache_control: { type: "ephemeral", ttl: "5m" } }]);
  assert.deepEqual(out[5]!.content, [{ type: "tool_result", tool_use_id: "t2", content: "two" }]);
});

test("a conversation without tools is sent as before", () => {
  const plain: ChatMessage[] = [
    { role: "system", content: "sys" },
    { role: "user", content: [{ type: "text", text: "look" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] },
    { role: "assistant", content: "A cat." },
    { role: "user", content: "thanks" },
  ];
  assert.deepEqual(toAnthropicMessages(plain), [
    { role: "user", content: [{ type: "text", text: "look" }, { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } }] },
    { role: "assistant", content: "A cat." },
    { role: "user", content: "thanks" },
  ]);
  // Breakpoints count system messages, as the callers' indexes do.
  const cached = toAnthropicMessages(plain, { breakpoints: [3], ttl: "1h" });
  assert.deepEqual(cached[2]!.content, [{ type: "text", text: "thanks", cache_control: { type: "ephemeral", ttl: "1h" } }]);
  assert.equal(cached[1]!.content, "A cat.");
});

test("the provider sends the converted messages", async () => {
  const tools: ToolDefinition[] = [{ type: "function", function: { name: "read_entities", description: "Read entries", parameters: { type: "object", properties: {} } } }];
  const realFetch = globalThis.fetch;
  let sent: Record<string, unknown> | undefined;
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response('data: {"type":"message_stop"}\n\n', { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as typeof fetch;
  try {
    const chunks = [];
    for await (const chunk of new AnthropicProvider("test-key").generateStream({
      model: "anthropic/claude-sonnet-5", messages: secondStep, maxTokens: 64000, temperature: 0.7,
      tools, toolChoice: "auto", cacheBreakpoints: [secondStep.length - 1], cacheTtl: "5m",
    })) chunks.push(chunk.type);
    assert.deepEqual(chunks, ["done"]);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.ok(sent);
  assert.equal(sent.model, "claude-sonnet-5");
  const messages = sent.messages as { role: string; content: unknown }[];
  assert.deepEqual(messages.map((m) => m.role), ["user", "assistant", "user"]);
  assert.deepEqual(messages[2]!.content, [
    { type: "tool_result", tool_use_id: "toolu_01", content: "entry a" },
    { type: "tool_result", tool_use_id: "toolu_02", content: "2 matches", cache_control: { type: "ephemeral", ttl: "5m" } },
  ]);
  assert.equal(JSON.stringify(sent).includes('"role":"tool"'), false);
});
