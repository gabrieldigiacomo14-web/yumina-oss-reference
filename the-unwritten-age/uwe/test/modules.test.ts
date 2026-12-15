import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly, Engine } from "../src/engine.ts";
import { bandOf, oddsCounts, oddsPercent, resolveCheck, spread } from "../src/resolve.ts";
import { keyHash } from "../src/hash.ts";
import { BURNING, FROZEN } from "../src/env.ts";
import { addEffect, installEffects, stat } from "../src/effects.ts";
import { Contracts } from "../src/contracts.ts";
import type { GridMap, Actor } from "../src/space.ts";
import { addEnt, calendar, createWorld, DAY, HOUR, MINUTE } from "../src/world.ts";
import { buildWorld, makeSim } from "./scenario.ts";

test("resolution: odds are exact, sum to 100 and improve with skill", () => {
  for (const base of [-80, -30, 0, 15, 60]) {
    assert.equal(oddsCounts(base).reduce((a, b) => a + b, 0), 2601);
    assert.equal(oddsPercent(base).reduce((a, b) => a + b, 0), 100);
  }
  const low = oddsCounts(-20);
  const high = oddsCounts(20);
  assert.ok(high[3] + high[4] > low[3] + low[4]);
  assert.deepEqual(oddsPercent(200), [0, 0, 0, 0, 100]);
  assert.deepEqual(oddsPercent(-200), [100, 0, 0, 0, 0]);
});

test("resolution: the spread matches its stated distribution", () => {
  const counts = [0, 0, 0, 0, 0];
  const N = 200000;
  for (let i = 0; i < N; i++) counts[bandOf(spread(keyHash(1, "t", i)))]++;
  const exact = oddsCounts(0);
  for (let b = 0; b < 5; b++) assert.ok(Math.abs(counts[b] / N - exact[b] / 2601) < 0.005, "band " + b);
});

test("resolution: same attempt, same result; circumstances change odds, not the draw", () => {
  const check = { stream: "craft", actor: "p", verb: "pick", target: "lock1", base: 0, window: HOUR };
  const a = createWorld(9);
  const b = createWorld(9);
  const ra = resolveCheck(a, check);
  const rb = resolveCheck(b, { ...check, base: 25 });
  assert.equal(rb.margin - ra.margin, 25, "the draw itself did not change");
  assert.equal(ra.attempt, 1);
  const retry = resolveCheck(a, check);
  assert.equal(retry.attempt, 2);
  // a reload restores the counter, so the first attempt repeats exactly
  const c = createWorld(9);
  assert.deepEqual(resolveCheck(c, check), ra);
  // a new time window is a new draw and resets the count
  a.core.now += HOUR;
  assert.equal(resolveCheck(a, check).attempt, 1);
});

test("grammar: dry grass burns, wet grass does not, fire burns out and the map goes quiet", () => {
  const sim = makeSim();
  const w = buildWorld(1, 0, 0);
  const m = w.maps.m1 as GridMap;
  sim.env.apply(w, m, 20, 8, "wet", 80);
  sim.env.apply(w, m, 20, 8, "heat", 300);
  sim.env.apply(w, m, 30, 8, "heat", 700);
  advanceExactly(sim.engine, w, 2 * MINUTE);
  assert.ok(w.log.some((e) => e.k === "ignited"), "something caught fire");
  const e = m.env!;
  assert.notEqual(e.st[8 * m.w + 20], BURNING, "the soaked cell did not catch");
  advanceExactly(sim.engine, w, 6 * HOUR);
  assert.equal(m.active.length, 0, "no active cells remain");
  assert.equal(m.ticking, false);
  assert.ok(e.fuel[8 * m.w + 30] === 0, "the fuel where it started is gone");
  assert.ok(e.fuel.some((f, i) => f > 0 && m.tiles[i] === 0), "the fire did not burn the whole map");
});

test("grammar: heat on a wet floor makes steam; cold freezes water so it can be crossed", () => {
  const sim = makeSim();
  const w = buildWorld(1, 0, 0);
  const m = w.maps.m1 as GridMap;
  sim.env.apply(w, m, 12, 7, "wet", 60);
  sim.env.apply(w, m, 12, 7, "heat", 250);
  advanceExactly(sim.engine, w, 100);
  assert.ok(m.env!.vap[7 * m.w + 12] > 0 || m.env!.vap[7 * m.w + 13] > 0, "steam where the hot wet floor is, or downwind");
  const p = w.ents.player as Actor;
  p.x = 30;
  p.y = 22;
  assert.equal(sim.space.canStep(w, p, 1, 0), "blocked");
  for (let y = 21; y <= 26; y++) for (let x = 31; x <= 35; x++) sim.env.apply(w, m, x, y, "chill", 60);
  advanceExactly(sim.engine, w, w.core.now + 50);
  assert.equal(m.env!.st[22 * m.w + 31], FROZEN);
  assert.equal(sim.space.canStep(w, p, 1, 0), null);
});

test("movement: a route is walked step by step with durations, and the screen can interpolate", () => {
  const sim = makeSim();
  const w = buildWorld(1, 0, 0);
  const r = sim.engine.exec(w, { type: "go", actor: "player", x: 26, y: 16 });
  assert.equal(r.ok, true);
  const p = w.ents.player as Actor;
  assert.equal(p.act?.k, "move");
  advanceExactly(sim.engine, w, 2);
  assert.equal(p.x, 21);
  advanceExactly(sim.engine, w, 6 * 5);
  assert.equal(p.x, 26);
  assert.equal(p.act, null);
  assert.equal(sim.engine.exec(w, { type: "move", actor: "player", dx: 0, dy: -9 }).error, "bad-direction");
});

test("effects end on time; stats combine additions and percentages", () => {
  const engine = new Engine();
  installEffects(engine);
  const w = createWorld(1);
  const e = addEnt(w, "npc", {});
  addEffect(w, e.id, { src: "wound", stat: "attr.strength", add: -10, until: 500 });
  addEffect(w, e.id, { src: "trial", stat: "attr.strength", pct: 50, until: -1 });
  assert.equal(stat(e, "attr.strength", 60), 25);
  advanceExactly(engine, w, 500);
  assert.equal(stat(w.ents[e.id], "attr.strength", 60), 30);
});

test("contracts: a bargain's price is paid on acceptance; a trial rewards completion; a borrowing ends and bills", () => {
  const engine = new Engine();
  installEffects(engine);
  const contracts = new Contracts(engine);
  const w = createWorld(1);
  const p = addEnt(w, "player", { coins: 100 }, "p");
  contracts
    .kind("effect", {
      apply: (w, c, t) => void addEffect(w, c.parties[0], { src: c.id, stat: t.stat as string, add: t.add as number, pct: t.pct as number | undefined, until: t.ticks ? w.core.now + (t.ticks as number) : -1 }),
      revoke: (w, c) => {
        p.fx = ((p.fx as any[]) ?? []).filter((f) => f.src !== c.id || f.keep);
      },
      describe: (t) => `${t.stat} ${(t.add as number) >= 0 ? "+" : ""}${t.add ?? ""}${t.pct ? " x" + t.pct + "%" : ""}`,
    })
    .kind("coins", { apply: (w, c, t) => void ((w.ents[c.parties[0]].coins as number) += t.amount as number), describe: (t) => `${t.amount} coins` });

  const bargain = contracts.offer(w, { form: "bargain", parties: ["p"], binding: "an Unbegun", title: "The sure hand", grant: [], price: [{ kind: "coins", amount: -40 }], priceAt: "accept", duration: 0 });
  const d = contracts.disclose(bargain);
  assert.deepEqual(d.price, ["-40 coins"]);
  assert.ok(d.conditions.some((s) => s.includes("whatever happens")));
  engine.exec(w, { type: "contract.accept", id: bargain.id });
  assert.equal(p.coins, 60);
  assert.equal(engine.exec(w, { type: "contract.accept", id: bargain.id }).error, "not-offered");

  const trial = contracts.offer(w, { form: "trial", parties: ["p"], binding: "a rite", title: "Lean season", grant: [{ kind: "effect", stat: "cap.mana", pct: 50 }], price: [], priceAt: "end", reward: [{ kind: "coins", amount: 7 }], duration: 0, need: 2, qualifies: "fights" });
  engine.exec(w, { type: "contract.accept", id: trial.id });
  assert.equal(stat(p, "cap.mana", 80), 40);
  contracts.progress(w, "fights", "p", { engine, halt() {} });
  contracts.progress(w, "fights", "p", { engine, halt() {} });
  assert.equal((w.contracts[trial.id] as any).state, "settled");
  assert.equal(stat(p, "cap.mana", 80), 80);
  assert.equal(p.coins, 67);

  const borrow = contracts.offer(w, { form: "borrowing", parties: ["p"], binding: "a rite", title: "The smith you might be", grant: [{ kind: "effect", stat: "skill.smithing", add: 40 }], price: [{ kind: "coins", amount: -10 }], priceAt: "end", duration: DAY });
  engine.exec(w, { type: "contract.accept", id: borrow.id });
  assert.equal(stat(p, "skill.smithing", 10), 50);
  advanceExactly(engine, w, DAY + 1);
  assert.equal(stat(p, "skill.smithing", 10), 10);
  assert.equal(p.coins, 57);
});

test("calendar: ticks map to dates and schedule labels", () => {
  const c = calendar(360 * DAY + 45 * DAY + 13 * HOUR + 30 * MINUTE, 812);
  assert.deepEqual([c.year, c.month, c.day, c.hour, c.minute, c.slot], [813, 2, 16, 13, 30, "afternoon"]);
});

test("movement: a route goes round whatever stands in the way, and stops beside an occupied goal", () => {
  const sim = makeSim();
  const w = buildWorld(1, 0, 0);
  const p = w.ents.player as Actor;
  // A solid thing squarely on the straight line east.
  addEnt(w, "thing", { map: p.map, x: p.x + 2, y: p.y, solid: true }, "post");
  const cell = (p.y) * (w.maps[p.map] as GridMap).w + p.x + 2;
  const path = sim.space.findPath(w, p.map, p.x, p.y, p.x + 4, p.y)!;
  assert.ok(path.length > 0 && !path.includes(cell), "the path avoids the post");
  const x0 = p.x;
  assert.equal(sim.engine.exec(w, { type: "go", actor: "player", x: x0 + 4, y: p.y }).ok, true);
  advanceExactly(sim.engine, w, w.core.now + 10 * 10);
  assert.equal(p.x, x0 + 4);
  // Walking "to" the post ends on a tile next to it.
  assert.equal(sim.engine.exec(w, { type: "go", actor: "player", x: x0 + 2, y: p.y }).ok, true);
  advanceExactly(sim.engine, w, w.core.now + 10 * 10);
  assert.equal(Math.max(Math.abs(p.x - (x0 + 2)), Math.abs(p.y - (w.ents.post as Actor).y)), 1);
});
