import { strict as assert } from "node:assert";
import { test } from "node:test";
import { MUSIC_MARKUP, MUSIC_MODELS, isMusicLength } from "@yumina/shared";
import { providerCostUsdToCredits } from "../provider-cost.js";
import { generateMusic, readMusicSsePayload } from "./openrouter-music.js";

test("audio slices, format and cost are read off the stream", () => {
  const a = readMusicSsePayload(JSON.stringify({ choices: [{ delta: { audio: { data: "AAEC", format: "mp3" } } }] }));
  assert.deepEqual(a.audioBase64, ["AAEC"]);
  assert.equal(a.format, "mp3");
  assert.equal(a.error, null);
  const b = readMusicSsePayload(JSON.stringify({ choices: [{ delta: { content: "<instrumental>" } }], usage: { cost: 0.04 } }));
  assert.deepEqual(b.audioBase64, []);
  assert.equal(b.costUsd, 0.04);
});

test("a provider error in the stream is surfaced, and noise is ignored", () => {
  assert.equal(readMusicSsePayload(JSON.stringify({ error: { message: "Audio output requires stream: true", code: 400 } })).error, "Audio output requires stream: true");
  assert.deepEqual(readMusicSsePayload("[DONE]").audioBase64, []);
  assert.deepEqual(readMusicSsePayload("not json").audioBase64, []);
  assert.deepEqual(readMusicSsePayload("").audioBase64, []);
});

test("Lyria 4 is its own pick: sent to OpenRouter as google/lyria-4, listed at $0.10 a piece", async () => {
  assert.ok(isMusicLength("lyria4"));
  assert.equal(MUSIC_MODELS.lyria4.id, "google/lyria-4");
  assert.equal(providerCostUsdToCredits(MUSIC_MODELS.lyria4.priceUsd, MUSIC_MARKUP), 120);
  const realFetch = globalThis.fetch;
  let sent: Record<string, unknown> | null = null;
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
    const body = `data: ${JSON.stringify({ choices: [{ delta: { audio: { data: Buffer.from("ID3song").toString("base64") } } }], usage: { cost: 0.1 } })}\n\ndata: [DONE]\n\n`;
    return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as typeof fetch;
  try {
    const out = await generateMusic("test-key", { length: "lyria4", prompt: "calm piano. About 60 seconds long." });
    assert.equal(sent!.model, "google/lyria-4");
    assert.equal(sent!.stream, true);
    assert.equal(out.costUsd, 0.1);
    assert.equal(out.audio.toString(), "ID3song");
  } finally {
    globalThis.fetch = realFetch;
  }
});
