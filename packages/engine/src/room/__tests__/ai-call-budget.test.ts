import { describe, expect, it } from "vitest";
import type { WorldDefinition } from "../../types/index.js";
import { AI_CALL_MIN_TIMEOUT_SEC, moduleStationSchema, worldAiSchema } from "../../world/schema.js";
import { aisToStations, stationsToAis } from "../../world/ais.js";
import { aiCallRetries, modelCannotServe } from "../ai-call.js";
import { continueAiCall, runAiCall, startAiCall } from "../../game/ai-function.js";

const card = (onError: Record<string, unknown> | undefined, more: Record<string, unknown> = {}) => ({
  id: "c", version: "21.0.0", name: "Guard post", description: "", author: "", components: [], audioTracks: [], settings: {}, reactions: [], rules: [], entries: [],
  variables: [{ id: "alarm", name: "Alarm", type: "number", defaultValue: 0 }],
  worldbooks: [{
    id: "guard", name: "Guard", activation: { mode: "always" }, host: "card", order: 1,
    station: { kind: "worker", trigger: { on: "ui" }, task: "Say one line.", say: "none", ...(onError ? { onError } : {}), ...more },
  }],
}) as unknown as Record<string, unknown>;

describe("the time a called AI is given", () => {
  it("may be a fraction of a second, down to the floor and no lower", () => {
    const station = (timeoutSec: number) => moduleStationSchema.safeParse({ kind: "worker", onError: { timeoutSec } }).success;
    expect(AI_CALL_MIN_TIMEOUT_SEC).toBe(1.5);
    expect(station(1.5)).toBe(true);
    expect(station(1.6)).toBe(true);
    expect(station(2.5)).toBe(true);
    expect(station(1.4)).toBe(false);
    expect(station(120)).toBe(true);
    expect(station(121)).toBe(false);
    // the whole seconds cards already use are untouched
    for (const whole of [5, 20, 25, 60]) expect(station(whole)).toBe(true);
  });

  it("is handed to the host as the card wrote it", () => {
    expect(startAiCall({ card: card({ timeoutSec: 2.5 }), ai: "Guard" }).call?.timeoutSec).toBe(2.5);
    expect(startAiCall({ card: card(undefined), ai: "Guard" }).call?.timeoutSec).toBe(25);
  });

  it("under five seconds is one try unless the card asks for more; otherwise one retry as before", () => {
    expect(aiCallRetries(undefined)).toBe(1);
    expect(aiCallRetries({})).toBe(1);
    expect(aiCallRetries({ timeoutSec: 25 })).toBe(1);
    expect(aiCallRetries({ timeoutSec: 5 })).toBe(1);
    expect(aiCallRetries({ timeoutSec: 4.9 })).toBe(0);
    expect(aiCallRetries({ timeoutSec: 1.6 })).toBe(0);
    expect(aiCallRetries({ timeoutSec: 1.6, retries: 2 })).toBe(2);
    expect(aiCallRetries({ timeoutSec: 60, retries: 0 })).toBe(0);
  });
});

describe("a call that runs out of time", () => {
  it("ends with the fallback line and says it timed out", async () => {
    let asked = 0;
    const step = await runAiCall({
      card: card({ timeoutSec: 1.6, fallback: ["He says nothing."] }), ai: "Guard",
      llm: async () => { asked++; const error = new Error("The operation was aborted due to timeout"); error.name = "TimeoutError"; throw error; },
    });
    expect(asked).toBe(1);
    expect(step.done).toBe(true);
    expect(step.answer).toEqual({ text: "He says nothing.", fields: {}, fallback: true, timedOut: true });
  });

  it("with no fallback line ends with empty words the caller can test", async () => {
    const step = await runAiCall({ card: card({ timeoutSec: 2 }), ai: "Guard", llm: async () => { throw new Error("timeout"); } });
    expect(step.answer).toEqual({ text: "", fields: {}, fallback: true, timedOut: true });
  });

  it("a failure that is not the clock is a plain fallback, as before", async () => {
    const step = await runAiCall({ card: card({ fallback: ["..."] }), ai: "Guard", llm: async () => { throw new Error("OpenRouter error (500): upstream"); } });
    expect(step.answer).toEqual({ text: "...", fields: {}, fallback: true });
  });

  it("an answer that arrives in time carries no mark", () => {
    const step = continueAiCall(startAiCall({ card: card({ timeoutSec: 2 }), ai: "Guard" }), "Halt.");
    expect(step.answer).toEqual({ text: "Halt.", fields: {}, fallback: false });
  });

  it("a timed-out call still writes nothing it was not asked to: no variable changes", async () => {
    const withField = card({ timeoutSec: 2, fallback: ["..."] }, { output: [{ name: "alarm", type: "number", min: 0, max: 9, to: { kind: "variable", variableId: "alarm" } }] });
    const step = await runAiCall({ card: withField, ai: "Guard", llm: async () => { throw new Error("timeout"); } });
    expect(step.answer?.timedOut).toBe(true);
    expect(step.events.some((e) => e.type === "state")).toBe(false);
    expect((step.session.state.variables as Record<string, unknown>).alarm).toBe(0);
  });
});

describe("when to try another model", () => {
  it("only when the model itself cannot serve", () => {
    for (const message of [
      "OpenRouter error (404): No endpoints found for google/retired-model.",
      "OpenRouter error (404): inclusionai/ling-2.6-flash is no longer available as a free model",
      "OpenRouter error (400): some/model is not a valid model ID",
      "No provider/API key is available for the selected summary model",
      "The model `x-9` does not exist",
    ]) expect(modelCannotServe(message), message).toBe(true);
  });

  it("not for a refusal, a rate limit, a server error, a timeout or a spent balance", () => {
    for (const message of [
      "OpenRouter error (400): PROHIBITED_CONTENT",
      "The selected upstream provider rejected this request under its Terms of Service.",
      "OpenRouter error (403): content flagged by moderation, model not available for this content",
      "OpenRouter error (429): rate limited",
      "OpenRouter error (502): Provider returned error",
      "The operation was aborted due to timeout",
      "INSUFFICIENT_CREDITS",
      "CONSENT_NEEDED",
      "",
    ]) expect(modelCannotServe(message), message).toBe(false);
  });
});

describe("the fallback model on the card", () => {
  it("is \"player\" or nothing", () => {
    expect(moduleStationSchema.safeParse({ kind: "worker", onError: { fallbackModel: "player" } }).success).toBe(true);
    expect(moduleStationSchema.safeParse({ kind: "worker", onError: { fallbackModel: "openai/gpt-x" } }).success).toBe(false);
  });

  it("sits with the model on an AI record and goes back to the station exactly", () => {
    for (const onError of [{ fallbackModel: "player" }, { timeoutSec: 2.5, fallbackModel: "player" }, { timeoutSec: 1.6, retries: 0, fallback: ["..."], fallbackModel: "player" }]) {
      const world = card(onError, { model: "google/gemini-3-flash-preview" }) as unknown as WorldDefinition;
      const lifted = stationsToAis(world);
      const ai = (lifted.ais ?? []).find((a) => a.id === "guard")!;
      expect(ai.model.fallback).toBe("player");
      expect(worldAiSchema.safeParse(ai).success).toBe(true);
      const back = aisToStations(lifted);
      expect(back.worldbooks).toEqual(world.worldbooks);
    }
  });

  it("an AI with no fallback keeps a station with no failure settings", () => {
    const world = card(undefined) as unknown as WorldDefinition;
    expect(aisToStations(stationsToAis(world)).worldbooks).toEqual(world.worldbooks);
  });
});
