import assert from "node:assert/strict";
import test from "node:test";
import { CustomProvider } from "./custom.js";
import { toTemplateSafeMessages, TEMPLATE_OPENING_TURN } from "./post-process.js";
import type { ChatMessage } from "./types.js";

/**
 * A Qwen GGUF in LM Studio, reached through a tunnel as a personal API
 * connection (12/13): the connection test passed (one user line) but every
 * story turn failed, because the model's template refuses any system message
 * after the first. The provider now resends such a turn template-safe.
 */

const story: ChatMessage[] = [
  { role: "system", content: "Preset" },
  { role: "system", content: "Lore" },
  { role: "assistant", content: "Greeting" },
  { role: "user", content: "Hello" },
  { role: "system", content: "Depth lore" },
  { role: "assistant", content: "Reply" },
  { role: "user", content: "Next" },
  { role: "system", content: "Post-history" },
];

const QWEN_REFUSAL = 'data: {"error":{"code":500,"message":"Engine protocol predict request returned 500: {\\"error\\":{\\"message\\":\\"While executing CallExpression at line 85: raise_exception(\'System message must be at the beginning.\')\\"}}"}}\n\n';

test("the template-safe shape: one leading system message, later system text in place, alternating roles", () => {
  assert.deepEqual(toTemplateSafeMessages(story), [
    { role: "system", content: "Preset\n\nLore" },
    { role: "user", content: TEMPLATE_OPENING_TURN },
    { role: "assistant", content: "Greeting" },
    { role: "user", content: "Hello\n\nDepth lore" },
    { role: "assistant", content: "Reply" },
    { role: "user", content: "Next\n\nPost-history" },
  ]);
});

test("image parts survive the merge", () => {
  const out = toTemplateSafeMessages([
    { role: "system", content: "S" },
    { role: "user", content: [{ type: "text", text: "Look" }, { type: "image_url", image_url: { url: "data:x" } }] },
    { role: "system", content: "Note" },
  ]);
  assert.deepEqual(out[1], { role: "user", content: [{ type: "text", text: "Look" }, { type: "image_url", image_url: { url: "data:x" } }, { type: "text", text: "Note" }] });
});

test("a turn the chat template refuses is resent template-safe, and later turns go out that way at once", async (t) => {
  const bodies: Array<{ messages: Array<{ role: string }> }> = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    bodies.push(body);
    const systems = body.messages.filter((m: { role: string }) => m.role === "system").length;
    if (systems > 1) return new Response(QWEN_REFUSAL, { headers: { "Content-Type": "text/event-stream" } });
    return new Response('data: {"choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n', { headers: { "Content-Type": "text/event-stream" } });
  });
  const provider = new CustomProvider("key", "https://tunnel-a.example.com/v1");
  const run = async () => {
    const chunks = [];
    for await (const chunk of provider.generateStream({ model: "custom/qwen3.6-35b", messages: story })) chunks.push(chunk);
    return chunks;
  };

  const first = await run();
  assert.deepEqual(first.map((c) => c.type), ["text", "done"]);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1]!.messages.filter((m) => m.role === "system").length, 1);

  const second = await run();
  assert.deepEqual(second.map((c) => c.type), ["text", "done"]);
  assert.equal(bodies.length, 3, "remembered: no refused request first");
});

test("an endpoint that accepts several system messages keeps getting them as they are", async (t) => {
  const bodies: Array<{ messages: Array<{ role: string }> }> = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response('data: {"choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  });
  for await (const _ of new CustomProvider("key", "https://api.example-b.com/v1").generateStream({ model: "custom/m", messages: story })) { /* drain */ }
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0]!.messages.filter((m) => m.role === "system").length, 4);
});

test("a different error is not mistaken for a template refusal", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response('data: {"error":{"code":"context_length_exceeded","message":"Your prompt has 40034 tokens."}}\n\n');
  });
  const chunks = [];
  for await (const chunk of new CustomProvider("key", "https://api.example-c.com/v1").generateStream({ model: "custom/m", messages: story })) chunks.push(chunk);
  assert.equal(calls, 1);
  assert.equal(chunks.at(-1)?.type, "error");
});
