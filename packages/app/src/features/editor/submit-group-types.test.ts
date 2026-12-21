import assert from "node:assert/strict";
import { it } from "node:test";
import { groupOthers, versionLabels, type GroupVariant } from "./submit-group-types";

const v = (worldId: string, language: string | null, state: GroupVariant["state"], extra: Partial<GroupVariant> = {}): GroupVariant => ({
  worldId, name: `Card ${worldId}`, language, variantLabel: null, isPrimaryVariant: false, state, reasons: [], note: null, ...extra,
});

it("sorts the other versions by what the submit panel says about them", () => {
  const list = [v("a", "zh", "held"), v("b", "en", "rejected"), v("c", "ja", "no_changes"), v("d", "ko", "in_review"), v("e", "es", "not_published"), v("f", "ru", "held")];
  const g = groupOthers(list, "a");
  assert.deepEqual(g.submittable.map((x) => x.worldId), ["b", "f"]);
  assert.deepEqual(g.noChanges.map((x) => x.worldId), ["c"]);
  assert.deepEqual(g.inReview.map((x) => x.worldId), ["d"]);
  assert.deepEqual(g.notPublished.map((x) => x.worldId), ["e"]);
  assert.equal(g.others.length, 5, "the card being edited is not among the others");
});

it("names a version by its language, and tells two of one language apart", () => {
  const labels = versionLabels([
    v("a", "en", "held"),
    v("b", "zh", "held", { variantLabel: "轻量版" }),
    v("c", "zh", "held", { name: "深度版" }),
  ]);
  assert.equal(labels.get("a"), "English");
  assert.equal(labels.get("b"), "中文 · 轻量版");
  assert.equal(labels.get("c"), "中文 · 深度版");
});
