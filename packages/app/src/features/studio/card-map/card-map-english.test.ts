import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CARD_MAP_ENGLISH, CARD_MAP_ENGLISH_GROUPS, CARD_MAP_ENGLISH_SINGLES } from "../../../../../engine/src/card-map/english";

// The Studio assistant and the MCP read the Map in the app's own English, copied into the engine by
// packages/engine/scripts/gen-card-map-english.mjs. One wording: a change here must be copied there.
const en = (JSON.parse(readFileSync(new URL("../../../locales/en/editor.json", import.meta.url), "utf8")) as { blueprint: Record<string, unknown> }).blueprint;
const copied = (CARD_MAP_ENGLISH as { blueprint: Record<string, unknown> }).blueprint;
const at = (from: Record<string, unknown>, path: string) => path.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], from);
const HINT = "run: node packages/engine/scripts/gen-card-map-english.mjs";

test("the engine's English for the canvas rows and the Map is the app's English", () => {
  for (const group of CARD_MAP_ENGLISH_GROUPS) assert.deepEqual(copied[group], en[group], `blueprint.${group} changed; ${HINT}`);
  for (const path of CARD_MAP_ENGLISH_SINGLES) assert.equal(at(copied, path), at(en, path), `blueprint.${path} changed; ${HINT}`);
});
