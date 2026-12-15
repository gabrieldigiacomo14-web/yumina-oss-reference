import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { createGame, newWorld, player, underfoot, castPlan } from "../src/rules.ts";
import { canEnter, drag, shoveTiles } from "../src/motion.ts";
import { tendency } from "../src/magic.ts";

const ground = (name: string, extra: Partial<{ liquid: boolean; frozen: boolean; wall: boolean }> = {}) => ({ name, liquid: false, wall: false, frozen: false, ...extra });

test("drag: wheels, mud, ice and water decide how hard a thing is to move", () => {
  const cart = { mass: 80, rolls: true };
  const log = { mass: 300, floats: true };
  assert.equal(drag(cart, ground("road")), 12);
  assert.equal(drag(cart, ground("mud")), 48, "wheels sink in mud");
  assert.equal(drag(log, ground("grass")), 180);
  assert.equal(drag(log, ground("grass", { frozen: true })), 60, "ice lets it slide");
  assert.equal(drag(log, ground("marsh water", { liquid: true })), 75, "water bears it up");
  assert.equal(drag(cart, ground("marsh water", { liquid: true })), Infinity);
  assert.equal(canEnter(cart, ground("marsh water", { liquid: true })), false);
  assert.equal(canEnter(log, ground("marsh water", { liquid: true })), true);
  assert.equal(shoveTiles(240, 180), 1);
  assert.equal(shoveTiles(240, 60), 3, "never more than three strides");
  assert.equal(tendency("shove", { temp: 10, moist: 0, frozen: false, rain: 0, water: false }).mult, 2);
  assert.equal(tendency("shove", { temp: 10, moist: 0, frozen: false, rain: 0, water: true }).mult, 1);
});

function beside(id: string, dx: number, dy: number) {
  const g = createGame();
  const w = newWorld(3);
  g.engine.advanceTo(w, w.core.now + 10);
  const t = w.ents[id] as any;
  const p = player(w) as any;
  for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc") [e.x, e.y, e.path] = [1, 1 + (Math.abs(e.x * 7 + e.y) % 30), []];
  [p.x, p.y, p.path] = [t.x - dx, t.y - dy, []];
  const wait = () => {
    advanceExactly(g.engine, w, w.core.now + 400);
    p.pending = null;
  };
  return { g, w, p, t, wait };
}

test("a handcart goes where it is pushed; it stops at a wall or someone in the way", () => {
  const { g, w, p, t, wait } = beside("cart", 1, 0);
  const x0 = t.x;
  assert.equal(g.engine.exec(w, { type: "push", thing: "cart" }).ok, true);
  assert.equal(t.x, x0 + 1);
  wait();
  [p.x, p.y] = [t.x - 1, t.y];
  const n = w.ents.dorn as any;
  [n.x, n.y, n.path] = [t.x + 1, t.y, []];
  n.held = true;
  assert.equal(g.engine.exec(w, { type: "push", thing: "cart" }).ok, true);
  assert.equal(t.x, x0 + 1, "Dorn is in the way");
  assert.equal(g.engine.exec(w, { type: "push", thing: "nothing" }).ok, false);
});

test("the drift log is too heavy for one pair of hands; straining at it on three days, someone who steers heat learns Motion", () => {
  const { g, w, p, t, wait } = beside("log", 0, -1);
  assert.equal(p.skills.motion ?? 0, 0);
  for (let d = 0; d < 3; d++) {
    [p.x, p.y] = [t.x, t.y + 1];
    assert.equal(g.engine.exec(w, { type: "push", thing: "log" }).ok, true);
    assert.equal(t.x, 27);
    assert.equal(t.y, 32, "it does not shift");
    if (d === 0) {
      // Pushing twice on the same day proves nothing new.
      wait();
      g.engine.exec(w, { type: "push", thing: "log" });
      assert.equal(p.facts["principle.motion"].seen.length, 1);
    }
    advanceExactly(g.engine, w, (Math.floor(w.core.now / DAY) + 1) * DAY + 9 * HOUR);
    p.pending = null;
    p.fatigue = 0;
  }
  assert.equal(p.skills.motion, 1);
  // Shove the log east, off the boards and into the fen, where water bears it.
  [p.x, p.y, p.path] = [26, 32, []];
  p.mana = 20;
  const plan = castPlan(w, "shove", "touch", 3, 27, 32);
  assert.ok(plan.cost > 0);
  p.skills.motion = 60;
  let moved = false;
  for (let i = 0; i < 6 && !moved; i++) {
    [p.x, p.y] = [t.x - 1, t.y];
    p.mana = 40;
    const r = g.engine.exec(w, { type: "cast", verb: "shove", form: "touch", n: 3, x: t.x, y: t.y, overdraw: true });
    assert.equal(r.ok, true, JSON.stringify(r));
    advanceExactly(g.engine, w, w.core.now + 10 * 60 * 10);
    p.pending = null;
    moved = t.x > 27;
  }
  assert.ok(moved, "a fierce shove moves what hands could not");
  if (underfoot(w, t.x, t.y).name !== "plank floor") assert.equal(t.name, "a drift log");
});
