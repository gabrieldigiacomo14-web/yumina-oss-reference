import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test, { mock } from "node:test";
import { transform } from "sucrase";

const require = createRequire(import.meta.url);
type Result = { ok: boolean; reason?: string };
function harness() {
  let finish: ((result: Result) => void) | undefined;
  let state: unknown = null;
  const played: Array<{ key: string; url: string; opts: unknown }> = [];
  const preloaded: string[] = [];
  const store = { getState: () => ({
    get voicePlayback() { return state; },
    setVoicePlayback(value: unknown) { state = value; },
    stopVoice() { state = null; finish?.({ ok: false, reason: "cancelled" }); finish = undefined; },
    playVoice(key: string, url: string, opts?: unknown) {
      played.push({ key, url, opts });
      return new Promise<Result>((resolve) => { finish = resolve; });
    },
  }) };
  const deps: Record<string, unknown> = {
    sonner: { toast: { error() {}, info() {} } },
    "@/lib/i18n": { default: { language: "en", t: (_key: string, fallback: string) => fallback } },
    "@/stores/audio": { useAudioStore: store, preloadVoiceClip: (url: string) => { preloaded.push(url); } },
    "@/stores/user-profile": { useUserProfileStore: { getState: () => ({ profile: { preferences: { ttsEnabled: true } } }) } },
    "@/stores/chat": { useChatStore: { getState: () => ({ messages: [] }) } },
    "@/lib/tts-stop-signal": { registerTtsHalt() {}, consumeTtsUserStop: () => false },
    "@/lib/tts-card-voice": { resolveCardVoice: () => undefined },
  };
  const module = { exports: {} as typeof import("./tts-playback") };
  const source = readFileSync(new URL("./tts-playback.ts", import.meta.url), "utf8").replaceAll("import.meta.env.VITE_API_URL", '""');
  new Function("require", "module", "exports", transform(source, { transforms: ["typescript", "imports"] }).code)((id: string) => deps[id] ?? require(id), module, module.exports);
  return { ...module.exports, played, preloaded, finish(result: Result) { finish?.(result); }, state: () => state };
}
async function flush() { for (let i = 0; i < 20; i++) await Promise.resolve(); }

test("opt-in speak waits for actual clip completion; ordinary speak returns once queued", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ url: "/clip.mp3" }));
  const h = harness();
  try {
    let settled = false;
    const receipt = h.speakMessage("session", { text: "Test", waitForEnd: true }).then(result => { settled = true; return result; });
    await flush();
    assert.equal(h.played.length, 1);
    assert.equal((h.played[0]!.opts as { measureLevel?: boolean }).measureLevel, true);
    assert.equal(settled, false);
    h.finish({ ok: true });
    assert.deepEqual(await receipt, { ok: true });
    assert.deepEqual(await h.speakMessage("session", { text: "Ordinary" }), { ok: true });
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("opt-in speak stops a clip sequence on playback rejection", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ segments: [{ url: "/first.mp3" }, { url: "/second.mp3" }] }));
  const h = harness();
  try {
    const receipt = h.speakMessage("session", { text: "Test", waitForEnd: true });
    await flush();
    h.finish({ ok: false, reason: "playback-blocked" });
    assert.deepEqual(await receipt, { ok: false, reason: "playback-blocked" });
    assert.equal(h.played.length, 1);
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("stop cancels synthesis immediately and ignores a late response", async () => {
  const original = globalThis.fetch;
  let release!: (res: Response) => void;
  globalThis.fetch = () => new Promise(resolve => { release = resolve; });
  const h = harness();
  try {
    const receipt = h.speakMessage("session", { text: "Test", waitForEnd: true });
    await flush();
    h.stopSpeaking();
    assert.deepEqual(await receipt, { ok: false, reason: "cancelled" });
    release(new Response(JSON.stringify({ url: "/late.mp3" })));
    await flush();
    assert.equal(h.played.length, 0);
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("opt-in synthesis has a host deadline and releases its loading state", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const original = globalThis.fetch;
  globalThis.fetch = () => new Promise(() => {});
  const h = harness();
  try {
    const receipt = h.speakMessage("session", { text: "Test", waitForEnd: true });
    await flush();
    mock.timers.tick(150_001);
    assert.deepEqual(await receipt, { ok: false, reason: "timeout" });
    assert.equal(h.state(), null);
  } finally { h.stopSpeaking(); globalThis.fetch = original; mock.timers.reset(); }
});

test("a cancelled response body cannot clear the replacement line's loading state", async () => {
  const original = globalThis.fetch;
  let releaseBody!: (body: unknown) => void;
  let calls = 0;
  globalThis.fetch = async () => {
    if (calls++ === 0) return { ok: true, status: 200, json: () => new Promise(resolve => { releaseBody = resolve; }) } as Response;
    return new Promise<Response>(() => {});
  };
  const h = harness();
  try {
    const first = h.speakMessage("session", { text: "Old", key: "old", waitForEnd: true });
    await flush();
    const second = h.speakMessage("session", { text: "New", key: "new", waitForEnd: true });
    await flush();
    assert.deepEqual(await first, { ok: false, reason: "cancelled" });
    releaseBody({});
    await flush();
    assert.deepEqual(h.state(), { key: "new", status: "loading" });
    h.stopSpeaking();
    assert.deepEqual(await second, { ok: false, reason: "cancelled" });
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("prefetch synthesizes a card line without playing it; speaking the same line then plays its clip without asking again", async () => {
  const original = globalThis.fetch;
  const bodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(JSON.stringify({ url: `/clip${bodies.length}.mp3`, cached: false }));
  };
  const h = harness();
  const voice = "b450b19370434173b121446057622e9b";
  try {
    assert.deepEqual(await h.prefetchSpeech("session", { text: " 次の文。 ", voice }), { ok: true });
    assert.equal(h.played.length, 0);
    assert.equal(h.state(), null);
    assert.equal(bodies[0]!.text, "次の文。");
    assert.equal(bodies[0]!.voice, voice);
    assert.equal(bodies[0]!.casting, undefined);
    assert.deepEqual(h.preloaded, ["/clip1.mp3"]);
    const receipt = h.speakMessage("session", { text: "次の文。", voice, waitForEnd: true });
    await flush();
    assert.equal(bodies.length, 1, "the line made ahead is not asked for a second time");
    assert.equal(h.played.length, 1);
    assert.equal(h.played[0]!.url, "/clip1.mp3");
    h.finish({ ok: true });
    assert.deepEqual(await receipt, { ok: true });
    // Another line, the same line in another voice, and the same line in another session were not made ahead.
    const others: Array<{ session: string; text: string; voice: string }> = [
      { session: "session", text: "別の文。", voice },
      { session: "session", text: "次の文。", voice: "802e3bc2b27e49c2995d23ef70e6ac89" },
      { session: "other", text: "次の文。", voice },
    ];
    for (const other of others) {
      const asked: number = bodies.length;
      const again = h.speakMessage(other.session, { text: other.text, voice: other.voice, waitForEnd: true });
      await flush();
      assert.equal(bodies.length, asked + 1);
      h.finish({ ok: true });
      assert.deepEqual(await again, { ok: true });
    }
    assert.deepEqual(await h.prefetchSpeech("session", { text: "   " }), { ok: false, reason: "empty" });
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("a line spoken while its prefetch is still on the way waits for it instead of making the line twice", async () => {
  const original = globalThis.fetch;
  let release!: (res: Response) => void;
  let calls = 0;
  globalThis.fetch = () => { calls++; return new Promise<Response>((resolve) => { release = resolve; }); };
  const h = harness();
  const voice = "b450b19370434173b121446057622e9b";
  try {
    const ahead = h.prefetchSpeech("session", { text: "Second half.", voice });
    const receipt = h.speakMessage("session", { text: "Second half.", voice, waitForEnd: true });
    await flush();
    assert.equal(calls, 1);
    assert.equal(h.played.length, 0);
    release(new Response(JSON.stringify({ url: "/half.mp3" })));
    assert.deepEqual(await ahead, { ok: true });
    await flush();
    assert.equal(calls, 1);
    assert.equal(h.played[0]!.url, "/half.mp3");
    h.finish({ ok: true });
    assert.deepEqual(await receipt, { ok: true });
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("a clip made ahead that will not play is made again the usual way", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => new Response(JSON.stringify({ url: `/take${++calls}.mp3` }));
  const h = harness();
  const voice = "b450b19370434173b121446057622e9b";
  try {
    assert.deepEqual(await h.prefetchSpeech("session", { text: "Gone.", voice }), { ok: true });
    const receipt = h.speakMessage("session", { text: "Gone.", voice, waitForEnd: true });
    await flush();
    assert.equal(h.played[0]!.url, "/take1.mp3");
    h.finish({ ok: false, reason: "playback-error" });
    await flush();
    assert.equal(calls, 2);
    assert.equal(h.played[1]!.url, "/take2.mp3");
    h.finish({ ok: true });
    assert.deepEqual(await receipt, { ok: true });
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("a failed prefetch leaves nothing behind: the line is asked for when it is spoken", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => (++calls === 1 ? new Response("{}", { status: 429 }) : new Response(JSON.stringify({ url: "/late.mp3" })));
  const h = harness();
  const voice = "b450b19370434173b121446057622e9b";
  try {
    assert.deepEqual(await h.prefetchSpeech("session", { text: "Busy.", voice }), { ok: false, reason: "rate-limited" });
    assert.deepEqual(h.preloaded, []);
    const receipt = h.speakMessage("session", { text: "Busy.", voice, waitForEnd: true });
    await flush();
    assert.equal(calls, 2);
    assert.equal(h.played[0]!.url, "/late.mp3");
    h.finish({ ok: true });
    assert.deepEqual(await receipt, { ok: true });
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});

test("each readout clip remembers who says it, and playback says what it is: a chat readout or the card's own line", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ url: "/n.mp3", segments: [
    { url: "/n.mp3", kind: "narration" },
    { url: "/mia.mp3", kind: "dialogue", speaker: "Mia", emotion: "happy" },
  ] }));
  const h = harness();
  try {
    assert.deepEqual(await h.speakMessage("session", { messageId: "m1" }), { ok: true });
    await flush();
    assert.equal((h.played[0]!.opts as { source?: string }).source, "readout");
    const words = require("./voice-words") as typeof import("./voice-words");
    assert.deepEqual(words.voiceSegmentFor("/mia.mp3"), { speaker: "Mia", kind: "dialogue", emotion: "happy" });
    assert.deepEqual(words.voiceSegmentFor("/n.mp3"), { kind: "narration" });
    h.stopSpeaking();
    assert.deepEqual(await h.speakMessage("session", { text: "A line." }), { ok: true });
    await flush();
    assert.equal((h.played.at(-1)!.opts as { source?: string }).source, "card");
  } finally { h.stopSpeaking(); globalThis.fetch = original; }
});
