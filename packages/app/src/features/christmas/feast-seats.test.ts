import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { POSES, POSE_CODE, dishSlots, seatDishes, seatPose } from "./feast-seats";

describe("feast table seats", () => {
  it("the pose code only names real poses and uses each of them", () => {
    const used = new Set([...POSE_CODE].map((c) => parseInt(c, 36)));
    for (const n of used) assert.ok(n >= 0 && n < POSES.length, `pose ${n}`);
    assert.equal(used.size, POSES.length);
    assert.ok(POSES.length >= 7);
  });

  it("the same pose is never within 5 seats of itself, across the wrap too", () => {
    for (let i = 0; i < POSE_CODE.length * 3; i++) {
      for (let d = 1; d <= 5; d++) assert.notEqual(seatPose(i).src, seatPose(i + d).src, `seats ${i} and ${i + d}`);
    }
  });

  it("a seat's treats, most-baked first, laid out without overlapping slots", () => {
    const recipes = ["cocoa", "gingerbread", "cookies", "eggnog", "yule", "tart"] as const;
    assert.deepEqual(seatDishes({ name: "A", counts: [1, 0, 3, 0, 3, 2] }, recipes), [
      { id: "cookies", n: 3 }, { id: "yule", n: 3 }, { id: "tart", n: 2 }, { id: "cocoa", n: 1 },
    ]);
    for (let n = 1; n <= 6; n++) assert.equal(dishSlots(n).length, n);
    assert.deepEqual(dishSlots(0), []);
  });
});
