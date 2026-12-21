import assert from "node:assert/strict";
import { test } from "node:test";
import { cardMapEnglish, cardMapOf, migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { driving, scam } from "../../../../engine/src/card-map/__tests__/samples.js";
import { ADVISOR_READ_TOOLS } from "../studio-advisor.js";
import { WORLD_OPS, worldOpKind } from "../world-ops.js";
import { VARIANT_TOOL_NAMES } from "./language-variants.js";
import { executeReadMap } from "./tool-executor.js";
import { READ_TOOL_NAMES, STUDIO_TOOLS } from "./tools.js";

const card = (world: WorldDefinition) => migrateWorldDefinition(world as never) as WorldDefinition;

test("read_map is a read the assistant, the advisor and an outside AI all have", () => {
  assert.ok(READ_TOOL_NAMES.has("read_map"));
  assert.ok(STUDIO_TOOLS.some((t) => t.function.name === "read_map"));
  assert.ok((ADVISOR_READ_TOOLS as readonly string[]).includes("read_map"));
  assert.ok(VARIANT_TOOL_NAMES.has("read_map"), "it reads one card, so it takes a language variant");
  const outside = WORLD_OPS.find((t) => t.function.name === "read_map");
  assert.ok(outside, "the MCP lists it");
  assert.equal(worldOpKind("read_map"), "read");
  assert.ok("focus" in ((outside!.function.parameters as { properties: Record<string, unknown> }).properties));
});

test("a game with one character: the text is the Map the Studio draws", () => {
  const world = card(driving());
  const { map } = executeReadMap(world);
  assert.equal(map, [
    'The canvas of "Teach Your Sister to Drive"',
    "Left of the canvas: what the card holds. Right, in the AI column: who acts. [ids] are the links between them.",
    "",
    "GAME",
    "[game] The game · its own code · calls the AIs by name · calls: Mia",
    "  speed, gear, what just happened, what the player said",
    "",
    "LOREBOOKS",
    "[lore:card] Teach Your Sister to Drive · 1 entry · used by: Mia",
    "  - The road rules",
    "[lore:sister] Mia · 2 entries · used by: Mia",
    "  - Mia",
    "  - How she drives",
    "",
    "VARIABLES",
    "[val:] Variables · 2 variables · used by: Mia",
    "  Nerves, Trust in you",
    "",
    "MEMORY",
    "[mem:thread:sister] Mia's history · its own earlier calls · used by: Mia",
    "",
    "WHO ACTS",
    'AI "Mia" (id sister) · when the game calls it · Text · the player\'s model',
    '  call: callAi("Mia")',
    "  gets: speed, gear, what just happened, what the player said (from The game)",
    "  knows: Teach Your Sister to Drive (only what's always sent) [lore:card]; Mia [lore:sister]; Variables (2) [val:]; Mia's history [mem:thread:sister]",
    "  does: say, does -> [game]; sets Nerves -> [val:]; sets Trust in you -> [val:]; saved to Mia's history -> [mem:thread:sister]",
  ].join("\n"));
  // Every box and AI the Map page would draw is in the text, and nothing else is.
  const view = cardMapOf(world, cardMapEnglish);
  for (const box of view.boxes) assert.ok(map.includes(`[${box.id}] ${box.title}`), box.id);
  for (const ai of view.ais) assert.ok(map.includes(`AI "${ai.name}"`), ai.name);
});

test("a game with several characters: each AI, its call, its own lorebook and thread", () => {
  const world = card(scam());
  const { map } = executeReadMap(world);
  for (const name of ["Mrs. Wu", "Bank clerk", "Officer Lin", "Referee"]) {
    assert.ok(map.includes(`AI "${name}"`), name);
    assert.ok(map.includes(`call: callAi("${name}")`), `${name}'s call`);
  }
  assert.ok(map.includes("[game] The game · its own code · calls the AIs by name · calls: Mrs. Wu, Bank clerk, Officer Lin, Referee"));
  assert.ok(map.includes("[val:call] This call · 3 variables · used by: Mrs. Wu, Bank clerk, Referee"));
  assert.ok(map.includes("  knows: Officer Lin [lore:cop]; Your record (2) [val:career]; Officer Lin's history [mem:thread:cop]"));
  assert.ok(!map.includes("The conversation"), "nobody types to this card");
});

test("focus narrows the text to one AI or one box; a stray value is ignored", () => {
  const world = card(scam());
  const one = executeReadMap(world, { focus: "Mrs. Wu" }).map;
  assert.ok(one.includes('Only "Mrs. Wu" and the boxes it is linked to.'));
  assert.ok(!one.includes('AI "Referee"'));
  const box = executeReadMap(world, { focus: "game" }).map;
  assert.ok(box.includes('Only "The game" and the AIs linked to it.'));
  assert.ok(!box.includes("[val:career] Your record"), "other boxes are not written out");
  assert.equal(executeReadMap(world, { focus: 7 }).map, executeReadMap(world).map);
});
