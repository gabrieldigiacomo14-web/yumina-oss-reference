import assert from "node:assert/strict";
import test from "node:test";
import { normalizePersonaChatFace, PERSONA_CHAT_FACE_PREF_KEY } from "@yumina/shared";

// preferences.personaChatFace: the persona ids whose picture shows beside the player's own lines. Off by default.
test("the chat-face list keeps only distinct persona ids and reads anything else as none", () => {
  assert.equal(PERSONA_CHAT_FACE_PREF_KEY, "personaChatFace");
  assert.deepEqual(normalizePersonaChatFace(undefined), []);
  assert.deepEqual(normalizePersonaChatFace({ p1: true }), []);
  assert.deepEqual(normalizePersonaChatFace(["p1", "p1", 3, "", "x".repeat(65), "p2"]), ["p1", "p2"]);
  assert.equal(normalizePersonaChatFace(Array.from({ length: 500 }, (_, i) => `p${i}`)).length, 200);
});
