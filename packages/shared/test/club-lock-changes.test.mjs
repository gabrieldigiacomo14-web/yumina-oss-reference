import assert from "node:assert/strict";
import { test } from "node:test";
import { clubLockChanges, withClubLockChanges } from "../dist/index.js";

// A save of member-only marks sends what changed, never the whole set (club-parts.ts).

test("the changes between two sets name only the parts whose mark differs", () => {
  const before = { entries: { a: "tower", b: "tower" }, folders: { vault: "keeper" }, variables: { love: "lamp" } };
  const after = { entries: { a: "tower", b: "keeper", c: "lamp" }, folders: {}, voices: { v: "keeper" } };
  assert.deepEqual(clubLockChanges(before, after), [
    { kind: "entries", id: "b", rankId: "keeper" },
    { kind: "entries", id: "c", rankId: "lamp" },
    { kind: "folders", id: "vault", rankId: "" },
    { kind: "variables", id: "love", rankId: "" },
    { kind: "voices", id: "v", rankId: "keeper" },
  ]);
  assert.deepEqual(clubLockChanges(before, before), []);
  assert.deepEqual(clubLockChanges(null, null), []);
  assert.deepEqual(clubLockChanges(null, { entries: { a: "tower" }, folders: {} }), [{ kind: "entries", id: "a", rankId: "tower" }]);
});

test("changes applied to a set leave every other mark where it was", () => {
  // what the server holds by now: another tab marked "elsewhere" after this page read the marks
  const stored = { entries: { a: "tower", elsewhere: "keeper" }, folders: {}, assets: { file: "keeper" } };
  const next = withClubLockChanges(stored, [{ kind: "entries", id: "b", rankId: "lamp" }, { kind: "entries", id: "a", rankId: "" }]);
  assert.deepEqual(next, { entries: { elsewhere: "keeper", b: "lamp" }, folders: {}, assets: { file: "keeper" } });
  assert.deepEqual(stored.entries, { a: "tower", elsewhere: "keeper" }, "the set given is not changed");
});

test("applying the changes between two sets to the first gives the second", () => {
  const before = { entries: { a: "tower" }, folders: { vault: "keeper" }, loras: { model: "lamp" } };
  const after = { entries: { b: "tower" }, folders: { vault: "lamp" }, worldbooks: { moon: "tower" } };
  assert.deepEqual(withClubLockChanges(before, clubLockChanges(before, after)), after);
});

test("the last mark taken off leaves no set; a kind left empty is dropped", () => {
  assert.equal(withClubLockChanges({ entries: { a: "tower" }, folders: {} }, [{ kind: "entries", id: "a", rankId: "" }]), null);
  assert.deepEqual(
    withClubLockChanges({ entries: { a: "tower" }, folders: {}, voices: { v: "keeper" } }, [{ kind: "voices", id: "v", rankId: "" }]),
    { entries: { a: "tower" }, folders: {} },
  );
  assert.equal(withClubLockChanges(null, []), null);
});
