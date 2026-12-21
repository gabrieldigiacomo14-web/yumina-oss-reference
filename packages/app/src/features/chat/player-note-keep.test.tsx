// 给 AI 的话 kept for a chat: the composer shows it again after a reload or
// when it comes back, and the host stores it per chat (src/lib/kept-note.ts).
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import {
  __resetNoteDraft,
  getNoteDraft,
  isNoteKept,
  restoreKeptNote,
  setKeptNoteReporter,
  setNoteDraft,
  setNoteKept,
  takeTurnNote,
  useNoteDraft,
} from "../../../sandbox/chat/player-note-draft";
import { loadKeptNote, saveKeptNote } from "../../lib/kept-note";

const dom = new JSDOM('<div id="root"></div>', { url: "https://yumina.test/" });
for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true })) {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}

function Field() {
  const [note] = useNoteDraft();
  return createElement("span", null, note ?? "closed");
}

async function mountComposer() {
  const host = dom.window.document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(Field)));
  return { text: () => host.textContent, unmount: () => act(async () => root.unmount()) };
}

beforeEach(() => { __resetNoteDraft(); dom.window.localStorage.clear(); });

test("the chat's stored note comes back kept, and a note written once does not survive the composer", async () => {
  restoreKeptNote("  stay in character  ");
  assert.equal(getNoteDraft(), null, "no composer yet: nothing goes out from a card's own send");
  const first = await mountComposer();
  assert.equal(first.text(), "stay in character");
  assert.equal(isNoteKept(), true);
  assert.equal(takeTurnNote(), "stay in character");
  assert.equal(getNoteDraft(), "stay in character");

  // Leaving the chat closes the field without forgetting the kept note.
  const reported: Array<string | null> = [];
  setKeptNoteReporter((note) => reported.push(note));
  await first.unmount();
  assert.equal(getNoteDraft(), null);
  assert.deepEqual(reported, []);
  const again = await mountComposer();
  assert.equal(again.text(), "stay in character");

  // Removed: gone for good, also from the next composer.
  await act(async () => setNoteDraft(null));
  assert.deepEqual(reported, [null]);
  await again.unmount();
  const third = await mountComposer();
  assert.equal(third.text(), "closed");

  // Written once, not kept: closes with the composer and does not come back.
  await act(async () => setNoteDraft("once"));
  await third.unmount();
  const fourth = await mountComposer();
  assert.equal(fourth.text(), "closed");
  await fourth.unmount();
});

test("another chat's restore replaces the kept note, or clears it when that chat keeps none", async () => {
  const view = await mountComposer();
  await act(async () => { setNoteDraft("chat A"); setNoteKept(true); });
  await act(async () => restoreKeptNote("chat B"));
  assert.equal(view.text(), "chat B");
  await act(async () => restoreKeptNote(null));
  assert.equal(view.text(), "closed");
  assert.equal(isNoteKept(), false);
  // A note the player is writing once is not the host's to clear.
  await act(async () => setNoteDraft("typing"));
  await act(async () => restoreKeptNote(null));
  assert.equal(view.text(), "typing");
  await view.unmount();
});

test("the host stores the kept note per chat, capped like any note", () => {
  saveKeptNote("s1", "slow down");
  saveKeptNote("s2", "x".repeat(600));
  assert.equal(loadKeptNote("s1"), "slow down");
  assert.equal(loadKeptNote("s2")?.length, 500);
  assert.equal(loadKeptNote("s3"), null);
  saveKeptNote("s1", null);
  assert.equal(loadKeptNote("s1"), null);
  saveKeptNote("s2", "   ");
  assert.equal(loadKeptNote("s2"), null);
  assert.equal(loadKeptNote(""), null);
});
