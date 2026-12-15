import { test } from "node:test";
import assert from "node:assert/strict";
import { hashState } from "../src/hash.ts";
import { advanceExactly, replay } from "../src/engine.ts";
import { DAY, HOUR, YEAR } from "../src/world.ts";
import { buildWorld, lcg, makeSim, playLive } from "./scenario.ts";

test("order invariance: one long advance equals many uneven short ones", () => {
  const sim = makeSim();
  const a = buildWorld(7);
  const b = buildWorld(7);
  sim.engine.exec(a, { type: "ignite", map: "m1", x: 20, y: 12 });
  sim.engine.exec(b, { type: "ignite", map: "m1", x: 20, y: 12 });
  advanceExactly(sim.engine, a, 2 * HOUR);
  const rnd = lcg(99);
  while (b.core.now < 2 * HOUR) advanceExactly(sim.engine, b, Math.min(2 * HOUR, b.core.now + 1 + Math.floor(rnd() * 300)));
  assert.equal(hashState(a), hashState(b));
});

test("order invariance across tiers: three years in one leap equals day by day", () => {
  const sim = makeSim();
  const a = buildWorld(11, 0);
  const b = buildWorld(11, 0);
  advanceExactly(sim.engine, a, 3 * YEAR);
  for (let d = 1; d <= 3 * 360; d++) advanceExactly(sim.engine, b, d * DAY);
  assert.equal(hashState(a), hashState(b));
  assert.ok(a.log.some((e) => e.k === "year"));
});

test("deterministic replay: a recorded live session replays to the same state", () => {
  for (const seed of [1, 2, 3]) {
    const sim = makeSim();
    const live = buildWorld(42);
    const script = playLive(sim, live, seed, HOUR);
    assert.ok(script.length > 20, "the session issued commands");
    const again = buildWorld(42);
    replay(makeSim().engine, again, script, live.core.now);
    assert.equal(hashState(again), hashState(live));
  }
});

test("save and load in the middle changes nothing", () => {
  const sim = makeSim();
  const a = buildWorld(5);
  const b0 = buildWorld(5);
  sim.engine.exec(a, { type: "ignite", map: "m1", x: 10, y: 20 });
  sim.engine.exec(b0, { type: "ignite", map: "m1", x: 10, y: 20 });
  advanceExactly(sim.engine, a, HOUR);
  advanceExactly(sim.engine, b0, HOUR / 2);
  const b = JSON.parse(JSON.stringify(b0));
  advanceExactly(makeSim().engine, b, HOUR);
  assert.equal(hashState(a), hashState(b));
});

test("different seeds give different worlds", () => {
  const sim = makeSim();
  const a = buildWorld(1);
  const b = buildWorld(2);
  advanceExactly(sim.engine, a, HOUR);
  advanceExactly(sim.engine, b, HOUR);
  assert.notEqual(hashState(a), hashState(b));
});

test("a halt stops the clock at the event and can be resumed", () => {
  const sim = makeSim();
  const w = buildWorld(3);
  sim.engine.exec(w, { type: "ignite", map: "m1", x: 21, y: 15 });
  const r = sim.engine.advanceTo(w, HOUR);
  assert.equal(r.halt?.reason, "danger");
  assert.ok(w.core.now < HOUR);
  const r2 = sim.engine.advanceTo(w, HOUR);
  assert.equal(r2.halt, undefined);
  assert.equal(w.core.now, HOUR);
});
