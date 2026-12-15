import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { FROZEN } from "../../uwe/src/env.ts";
import { HOUR, MINUTE } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import type { GridMap } from "../../uwe/src/space.ts";
import { castPlan, createGame, knowsWorking, MAP_ID, newWorld, player } from "../src/rules.ts";
import { overdraw, planWorking, tendency, understandingPct } from "../src/magic.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);
const said = (w: World) => w.log.filter((e) => e.k === "say").map((e) => String(e.d));
const ground = { temp: 12, moist: 0, frozen: false, rain: 0, water: false };

test("the cost of a working follows its parts: intensity, reach, the ground, teaching and understanding", () => {
  // The Ember Hand is heat, by touch, strong: 4 mana on dry ground, as it has always been.
  assert.equal(planWorking("heat", "touch", 2, 1, 14, true, 1).cost, 4);
  assert.equal(planWorking("heat", "touch", 2, 1, 14, true, 4).cost, 16);
  assert.equal(planWorking("wet", "touch", 2, 1, 5, true, 1).cost, 5);
  // Untaught, the same working costs half as much again and is 20 harder.
  const own = planWorking("heat", "touch", 2, 1, 14, true, 1);
  const raw = planWorking("heat", "touch", 1, 1, 14, false, 1);
  assert.deepEqual([raw.cost, raw.difficulty, own.difficulty], [3, 30, 15]);
  // Thrown five tiles costs two and a quarter times; spread wide costs three times.
  assert.equal(planWorking("heat", "bolt", 2, 5, 14, true, 1).cost, 9);
  assert.equal(planWorking("heat", "field", 2, 1, 14, true, 1).cost, 12);
  // Understanding: a tenth off per twenty points of the principle, to four tenths.
  assert.deepEqual([understandingPct(14), understandingPct(20), understandingPct(65), understandingPct(100)], [100, 90, 70, 60]);
  assert.equal(planWorking("heat", "field", 3, 1, 80, true, 1).cost, Math.ceil(24 * 0.6));
  // The Law of Tendency, verb by verb.
  assert.equal(tendency("heat", { ...ground, moist: 40 }).mult, 4);
  assert.deepEqual([tendency("chill", { ...ground, temp: 2 }).mult, tendency("chill", ground).mult, tendency("chill", { ...ground, temp: 300 }).mult], [1, 2, 5]);
  assert.deepEqual([tendency("wet", ground).mult, tendency("wet", { ...ground, water: true }).mult, tendency("wet", { ...ground, rain: 40 }).mult], [2, 1, 1]);
  assert.deepEqual([tendency("dry", ground).mult, tendency("dry", { ...ground, moist: 50 }).mult, tendency("dry", { ...ground, rain: 40 }).mult], [1, 2, 4]);
});

test("composition: a working nobody taught you can be tried, and three clean successes make it a technique", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w);
  const m = w.maps[MAP_ID] as GridMap;
  p.x = 12;
  p.y = 11;
  p.skills.heat = 70;
  p.manaCap = 200;
  assert.equal(g.engine.exec(w, { type: "cast", verb: "chill", form: "touch", n: 1, x: 20, y: 11 }).error, "too-far");
  assert.equal(g.engine.exec(w, { type: "cast", verb: "wet", form: "touch", n: 1, x: 12, y: 12 }).error, "you-do-not-know-the-principle");
  const before = castPlan(w, "chill", "touch", 1, 12, 12);
  assert.equal(before.known, false);
  assert.equal(before.odds.reduce((a, b) => a + b, 0), 100);
  let n = 0;
  while (!knowsWorking(p, "chill.touch.1") && n++ < 12) {
    p.mana = 200;
    assert.equal(g.engine.exec(w, { type: "cast", verb: "chill", form: "touch", n: 1, x: 12 + (n % 2), y: 12 }).error, undefined);
    run(g, w, w.core.now + MINUTE);
  }
  assert.ok(knowsWorking(p, "chill.touch.1"), "refined after " + n + " tries");
  const after = castPlan(w, "chill", "touch", 1, 12, 12);
  assert.ok(after.cost < before.cost || before.cost === 1, `cheaper once it is yours: ${before.cost} to ${after.cost}`);
  assert.equal(after.difficulty, before.difficulty - 20 + 5 * (after.mult - before.mult));
  assert.ok(said(w).some((t) => t.includes("a technique of your own now")));
  assert.ok(m.env!.temp[12 * m.w + 12] < 12, "the ground is colder for it");
});

test("the grammar does the rest: cold makes ice that can be walked on, and a working on your own ground dries your clothes", () => {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w);
  const m = w.maps[MAP_ID] as GridMap;
  // Marsh water lies at (29, 3); stand beside it at (27, 5)… find a water cell next to walkable ground.
  let wx = -1, wy = -1;
  for (let y = 1; y < m.h - 1 && wx < 0; y++) for (let x = 1; x < m.w - 1 && wx < 0; x++) if (g.space.terrainAt(m, x, y).liquid && g.space.cost(m, x - 1, y) > 0) { wx = x; wy = y; }
  p.x = wx - 1;
  p.y = wy;
  p.skills.heat = 90;
  p.tech = { "chill.touch.3": true };
  p.mana = p.manaCap = 300;
  assert.equal(g.space.cost(m, wx, wy), 0, "open water cannot be walked on");
  let froze = false;
  for (let i = 0; i < 6 && !froze; i++) {
    p.mana = 300;
    assert.equal(g.engine.exec(w, { type: "cast", verb: "chill", form: "touch", n: 3, x: wx, y: wy }).error, undefined);
    run(g, w, w.core.now + 100);
    froze = m.env!.st[wy * m.w + wx] === FROZEN;
  }
  assert.ok(froze, "the water has frozen");
  assert.ok(g.space.cost(m, wx, wy) > 0, "and bears a walker");
  // In a mild spring the ice does not last: the crossing must be quick, or the cold kept up.
  run(g, w, w.core.now + 5 * MINUTE);
  assert.equal(m.env!.st[wy * m.w + wx], 0, "thawed again");
  // Drying yourself.
  p.skills.flow = 60;
  p.tech["dry.touch.2"] = true;
  p.wet = 70;
  p.mana = 300;
  const plan = castPlan(w, "dry", "touch", 2, p.x, p.y);
  assert.equal(g.engine.exec(w, { type: "cast", verb: "dry", form: "touch", n: 2, x: p.x, y: p.y }).error, undefined);
  run(g, w, w.core.now + MINUTE);
  assert.ok(p.wet! < 70 || said(w).some((t) => t.startsWith("Failure")), "drier, unless the working failed: " + p.wet + " " + JSON.stringify(plan.odds));
});

test("overdraw is never forbidden and always disclosed: strain, then lasting loss, then the end", () => {
  assert.deepEqual(overdraw(10, 8, 0), { short: 0, strain: 0, capLoss: 0, fatal: false });
  assert.deepEqual(overdraw(2, 8, 0), { short: 6, strain: 18, capLoss: 0, fatal: false });
  assert.deepEqual(overdraw(0, 14, 0), { short: 14, strain: 42, capLoss: 1, fatal: false });
  assert.deepEqual(overdraw(0, 10, 42), { short: 10, strain: 72, capLoss: 3, fatal: false });
  assert.equal(overdraw(0, 34, 0).fatal, true);
  const g = createGame();
  const w = newWorld(8);
  const p = player(w);
  p.x = 12;
  p.y = 11;
  p.mana = 2;
  const plan = castPlan(w, "heat", "field", 2, 12, 12);
  assert.deepEqual([plan.cost, plan.over.short, plan.over.strain, plan.over.capLoss], [18, 16, 48, 1]);
  assert.equal(g.engine.exec(w, { type: "cast", verb: "heat", form: "field", n: 2, x: 12, y: 12 }).error, "not-enough-mana", "never by accident");
  assert.equal(g.engine.exec(w, { type: "cast", verb: "heat", form: "field", n: 2, x: 12, y: 12, overdraw: true }).error, undefined);
  assert.deepEqual([p.mana, p.strain, p.manaCap], [0, 48, 19]);
  run(g, w, w.core.now + 2 * HOUR);
  assert.equal(p.mana, 0, "nothing comes back while strained");
  assert.ok(p.strain! < 48 && p.strain! > 0);
  assert.ok(said(w).some((t) => t.includes("gone for good")));
  // And the end of that road.
  const w2 = newWorld(8);
  const p2 = player(w2);
  p2.x = 12;
  p2.y = 11;
  p2.mana = 0;
  const g2 = createGame();
  assert.equal(castPlan(w2, "heat", "field", 3, 12, 12).over.fatal, true);
  assert.equal(g2.engine.exec(w2, { type: "cast", verb: "heat", form: "field", n: 3, x: 12, y: 12, overdraw: true }).ok, true);
  assert.equal(p2.pending, "dead");
});

test("fire and beasts: heat thrown at the sow burns and frightens her; over many worlds she usually runs", () => {
  let fled = 0, hurt = 0, stood = 0, failed = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    const p = player(w);
    const sow = w.ents.sow as any;
    p.x = sow.x - 5;
    p.y = sow.y;
    p.skills.heat = 55;
    p.tech = { "heat.bolt.2": true };
    p.mana = p.manaCap = 60;
    sow.warned = true;
    assert.equal(g.engine.exec(w, { type: "cast", verb: "heat", form: "bolt", n: 2, x: sow.x, y: sow.y }).error, undefined);
    run(g, w, w.core.now + 40);
    if (sow.body.wounds.length) hurt++;
    if (sow.body.wounds.length && sow.body.morale < 2 && !sow.body.dead) assert.equal(p.pending, "fight", "hurt and not routed, she comes for whoever did it");
    if (sow.body.morale >= 2 || sow.body.dead) fled++;
    else if (said(w).some((t) => t.startsWith("Failure") || t.startsWith("Disaster"))) failed++;
    else stood++;
  }
  console.log(`heat bolt at the sow, 60 worlds: burned ${hurt}, driven off ${fled}, stood ${stood}, working failed ${failed}`);
  assert.ok(hurt >= 20, "the heat wounds: " + hurt);
  assert.ok(fled >= 10 && fled <= 55, "often, not always, she runs: " + fled);
});
