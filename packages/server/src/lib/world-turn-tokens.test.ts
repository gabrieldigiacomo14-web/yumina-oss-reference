import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateTokens } from "@yumina/engine";
import { estimateWorldCopyTokens } from "./world-copy-material.js";
import { estimateWorldTurnTokens, worldTurnTokenBreakdown } from "./world-turn-tokens.js";

const ALWAYS = "The innkeeper Mara runs the Copper Kettle and knows every traveller by name.";
const KEYWORD = "The old mine under the hill flooded forty years ago; nobody goes there now. ".repeat(20);
const DISABLED = "A cut subplot about a dragon that the author switched off. ".repeat(10);

function entry(id: string, content: string, extra: Record<string, unknown> = {}) {
  return { id, name: id, content, role: "system", section: "system-presets", position: 0, keywords: [], conditions: [], conditionLogic: "all", enabled: true, alwaysSend: false, ...extra };
}

test("only every-turn entries count: keyword-triggered and disabled ones do not", () => {
  const schema = {
    entries: [
      entry("always", ALWAYS, { alwaysSend: true, role: "character" }),
      entry("mine", KEYWORD, { keywords: ["mine"] }),
      entry("dragon", DISABLED, { alwaysSend: true, enabled: false }),
    ],
    variables: [],
  };
  const b = worldTurnTokenBreakdown(schema);
  assert.equal(b.coreEntryTokens, estimateTokens(ALWAYS));
  assert.equal(b.turnTokens, estimateTokens(ALWAYS));
  assert.equal(estimateWorldTurnTokens(schema), estimateTokens(ALWAYS));
  // The stored total still counts everything, which is what Detailed reads.
  assert.ok(estimateWorldCopyTokens(schema) > estimateTokens(ALWAYS) + estimateTokens(KEYWORD));
});

test("openings, condition-gated, link-gated, interface-bound and unplaced entries are not sent every turn", () => {
  const schema = {
    entries: [
      entry("opening", ALWAYS, { alwaysSend: true, role: "greeting" }),
      entry("gated", ALWAYS, { alwaysSend: true, conditions: [{ variableId: "hp", operator: "lt", value: 10 }] }),
      entry("bound", ALWAYS, { alwaysSend: true, variableBound: true }),
      entry("target", KEYWORD, { keywords: ["mine"] }),
      entry("depends", ALWAYS, { alwaysSend: true, links: [{ kind: "depends", to: "target" }] }),
      entry("slot", ALWAYS, { alwaysSend: true }),
      entry("unplaced", ALWAYS, { alwaysSend: true, worldbookId: "unplaced" }),
    ],
    loreUiBindings: [{ slotId: "codex", entryId: "slot" }],
    variables: [],
  };
  assert.equal(worldTurnTokenBreakdown(schema).turnTokens, 0);
  assert.equal(estimateWorldTurnTokens(schema), 1, "a readable card that sends nothing every turn is stored as 1, not unknown");
});

test("always-on situations count in full; switching ones count as the heaviest; worker AIs not at all", () => {
  const small = "A short note for the forest route.";
  const big = "The city route has a long political backstory with many factions. ".repeat(30);
  const schema = {
    entries: [
      entry("core", ALWAYS, { alwaysSend: true }),
      entry("always-book", small, { alwaysSend: true, worldbookId: "wb-always" }),
      entry("forest", small, { alwaysSend: true, worldbookId: "wb-forest" }),
      entry("city", big, { alwaysSend: true, worldbookId: "wb-city" }),
      entry("worker", big, { alwaysSend: true, worldbookId: "wb-worker" }),
      entry("off", big, { alwaysSend: true, worldbookId: "wb-off" }),
      entry("orphan", small, { alwaysSend: true, worldbookId: "deleted-book" }),
    ],
    worldbooks: [
      { id: "wb-always", name: "Always", activation: { mode: "always" } },
      { id: "wb-forest", name: "Forest", activation: { mode: "greeting", greetingIds: ["g1"] } },
      { id: "wb-city", name: "City", activation: { mode: "greeting", greetingIds: ["g2"] } },
      { id: "wb-worker", name: "Judge", activation: { mode: "always" }, station: { kind: "worker" } },
      { id: "wb-off", name: "Off", enabled: false, activation: { mode: "always" } },
    ],
    variables: [],
  };
  const b = worldTurnTokenBreakdown(schema);
  assert.equal(b.coreEntryTokens, estimateTokens(ALWAYS) + 2 * estimateTokens(small));
  assert.equal(b.situationEntryTokens, estimateTokens(big));
});

test("the pinned note, variable rules and the game-state lines count; hidden variables do not", () => {
  const schema = {
    entries: [entry("core", ALWAYS, { alwaysSend: true })],
    settings: { pinnedNote: { content: "Keep replies under 300 words." } },
    variables: [
      { id: "hp", name: "HP", type: "number", defaultValue: 100, behaviorRules: "Lose 10 when hit." },
      { id: "secret", name: "Secret", type: "string", defaultValue: "the butler did it", behaviorRules: "Never reveal.", aiAccess: "none" },
      { id: "ui_tab", name: "Tab", type: "string", defaultValue: "map", internal: true },
    ],
  };
  const b = worldTurnTokenBreakdown(schema);
  assert.equal(b.pinnedNoteTokens, estimateTokens("Keep replies under 300 words."));
  assert.equal(b.behaviorRulesTokens, estimateTokens("Lose 10 when hit."));
  assert.equal(b.stateTokens, estimateTokens("hp: 100"));
  const hidden = worldTurnTokenBreakdown({ ...schema, settings: { variablesToAi: "none" } });
  assert.equal(hidden.stateTokens, 0, "no game-state lines when the author shows the AI none");
});

test("an unreadable or empty schema is unknown (0), never Light", () => {
  assert.equal(estimateWorldTurnTokens(null), 0);
  assert.equal(estimateWorldTurnTokens({}), 0);
  assert.equal(estimateWorldTurnTokens({ entries: "not-an-array" }), 0);
  assert.equal(estimateWorldTurnTokens({ entries: [] }), 0);
  assert.equal(estimateWorldTurnTokens({ entries: [null, "bad", { content: 42, alwaysSend: true }] }), 1);
});
