import assert from "node:assert/strict";
import test from "node:test";
import { noteNewCardEdits, takeUntouchedNewCard, touchNewCard, watchNewCard } from "./untouched-card";

const clean = (worldId: string) => ({ serverWorldId: worldId, isDirty: false, canUndo: false, canRedo: false, worldIsPublished: false });

test("a new card left with nothing done to it is taken back out, once", () => {
  watchNewCard("w1");
  assert.equal(takeUntouchedNewCard("w1", clean("w1")), true);
  assert.equal(takeUntouchedNewCard("w1", clean("w1")), false);
});

test("a card nobody marked as new is never taken", () => {
  assert.equal(takeUntouchedNewCard("old", clean("old")), false);
  watchNewCard("w1");
  assert.equal(takeUntouchedNewCard("other", clean("other")), false);
  assert.equal(takeUntouchedNewCard("w1", clean("w1")), true);
});

test("an edit keeps the card even after it has been saved", () => {
  watchNewCard("w1");
  noteNewCardEdits({ serverWorldId: "w1", isDirty: true });
  // Saved since: the flags are clean again.
  assert.equal(takeUntouchedNewCard("w1", clean("w1")), false);
});

test("an edit to another card does not count", () => {
  watchNewCard("w1");
  noteNewCardEdits({ serverWorldId: "w2", isDirty: true });
  touchNewCard("w2");
  touchNewCard(null);
  assert.equal(takeUntouchedNewCard("w1", clean("w1")), true);
});

test("an assistant message, an outside save or a test session keeps the card", () => {
  watchNewCard("w1");
  touchNewCard("w1");
  assert.equal(takeUntouchedNewCard("w1", clean("w1")), false);
});

test("anything still unsaved or undoable keeps the card", () => {
  for (const signal of ["isDirty", "canUndo", "canRedo", "worldIsPublished"] as const) {
    watchNewCard("w1");
    assert.equal(takeUntouchedNewCard("w1", { ...clean("w1"), [signal]: true }), false, signal);
  }
});

test("the editor holding a different card keeps this one", () => {
  watchNewCard("w1");
  assert.equal(takeUntouchedNewCard("w1", clean("w2")), false);
});
