import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly, replay } from "../../uwe/src/engine.ts";
import type { Recorded } from "../../uwe/src/engine.ts";
import { hashState } from "../../uwe/src/hash.ts";
import { BURNING } from "../../uwe/src/env.ts";
import type { GridMap } from "../../uwe/src/space.ts";
import type { Contract } from "../../uwe/src/contracts.ts";
import { HOUR, MINUTE, DAY } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { BELLOWS, createGame, emberCost, manaCap, MAP_ID, newWorld, odds, player, START_TICK } from "../src/rules.ts";

const lines = (w: World) => w.log.filter((e) => e.k === "say").map((e) => e.d as string);
/** Advance, passing through halts, like a player who keeps pressing "continue". */
function run(g: ReturnType<typeof createGame>, w: World, t: number) {
  advanceExactly(g.engine, w, t);
}
function walk(g: ReturnType<typeof createGame>, w: World, x: number, y: number) {
  const r = g.engine.exec(w, { type: "go", actor: "player", x, y });
  assert.equal(r.ok, true);
  run(g, w, w.core.now + 5 * MINUTE);
  assert.deepEqual([player(w).x, player(w).y], [x, y]);
}

test("a morning: walk to the forge, work a shift, get paid, improve", () => {
  const g = createGame();
  const w = newWorld(1);
  assert.equal(g.engine.exec(w, { type: "work" }).error, "not-at-forge");
  walk(g, w, 14, 4);
  assert.equal(g.engine.exec(w, { type: "work" }).ok, true);
  const p = player(w);
  let guard = 0;
  while (p.activity && guard++ < 10) {
    run(g, w, w.core.now + 30 * MINUTE);
    if (p.pending === "bellows") {
      const o = odds(w, BELLOWS);
      assert.equal(o.reduce((a, b) => a + b, 0), 100);
      g.engine.exec(w, { type: "patch" });
    }
  }
  assert.ok(p.coins >= 5 + 2, "paid for at least one part");
  assert.ok(p.fatigue > 10);
  assert.ok((p.lu.smithing ?? 0) > 0 || p.skills.smithing > 12);
  assert.ok(lines(w).some((l) => l.includes("coppers")));
});

test("magic follows the grammar: tinder in the fire ring lights; the same working costs more on wet ground", () => {
  const g = createGame();
  const w = newWorld(2);
  const m = w.maps[MAP_ID] as GridMap;
  walk(g, w, 8, 13);
  const dry = emberCost(m, 8, 12);
  g.env.apply(w, m, 9, 14, "wet", 80);
  assert.equal(emberCost(m, 9, 14), dry * 4);
  assert.equal(g.engine.exec(w, { type: "lay-tinder", x: 8, y: 12 }).ok, true);
  let lit = false;
  for (let i = 0; i < 6 && !lit; i++) {
    if (player(w).mana < dry) break;
    assert.equal(g.engine.exec(w, { type: "cast-ember", x: 8, y: 12 }).ok, true);
    run(g, w, w.core.now + 30 * 10);
    lit = m.env!.st[12 * m.w + 8] === BURNING || lines(w).some((l) => l.includes("Fire catches"));
  }
  assert.ok(lit, "the fire ring was lit within the mana available");
  assert.ok(player(w).mana < 20, "mana was spent");
  run(g, w, w.core.now + HOUR);
  assert.equal(m.env!.st.filter((s) => s === BURNING).length, 0, "the fire burned out");
  assert.ok(m.env!.fuel[11 * m.w + 5] > 0, "the stone ring kept it from the grass beyond");
});

test("the Leaning Stone: a bargain's price is paid at once and its edge is used once", () => {
  const g = createGame();
  const w = newWorld(3);
  walk(g, w, 26, 7);
  const id = g.engine.exec(w, { type: "ask-stone", form: "bargain" }).result as string;
  const d = g.contracts.disclose(w.contracts[id] as Contract);
  assert.deepEqual(d.grant, ["+25 to your next smithing attempt"]);
  assert.deepEqual(d.price, ["Fatigue +30, at once"]);
  const before = odds(w, BELLOWS);
  const f0 = player(w).fatigue;
  g.engine.exec(w, { type: "contract.accept", id });
  assert.equal(player(w).fatigue, f0 + 30);
  const after = odds(w, BELLOWS);
  assert.ok(after[3] + after[4] > before[3] + before[4], "the odds improved");
  assert.equal(g.engine.exec(w, { type: "ask-stone", form: "bargain" }).error, "already-holding-an-edge");
});

test("the Leaning Stone: a trial halves mana until three hard workings, then raises capacity for good", () => {
  const g = createGame();
  const w = newWorld(4);
  const m = w.maps[MAP_ID] as GridMap;
  walk(g, w, 26, 7);
  const id = g.engine.exec(w, { type: "ask-stone", form: "trial" }).result as string;
  g.engine.exec(w, { type: "contract.accept", id });
  const p = player(w);
  assert.equal(manaCap(p), 10);
  assert.equal(p.mana, 10);
  // easy workings do not count
  g.engine.exec(w, { type: "cast-ember", x: 26, y: 8 });
  run(g, w, w.core.now + 30);
  assert.equal((w.contracts[id] as Contract).done, 0);
  // hard workings: damp ground costs double and counts when it succeeds at all
  let guard = 0;
  while ((w.contracts[id] as Contract).state === "active" && guard++ < 200) {
    g.env.apply(w, m, 26, 8, "wet", 20);
    if (p.mana < emberCost(m, 26, 8)) {
      g.engine.exec(w, { type: "rest" });
      run(g, w, w.core.now + 2 * HOUR);
      g.engine.exec(w, { type: "halt-activity" });
      continue;
    }
    assert.equal(g.engine.exec(w, { type: "cast-ember", x: 26, y: 8 }).ok, true);
    run(g, w, w.core.now + 30);
  }
  assert.equal((w.contracts[id] as Contract).state, "settled");
  assert.equal(p.manaCap, 24);
  assert.equal(manaCap(p), 24);
  assert.equal(g.engine.exec(w, { type: "ask-stone", form: "trial" }).error, "the-stone-is-silent");
});

test("reloading does not reroll: the same attempt from the same save gives the same result", () => {
  const results = [];
  for (let i = 0; i < 2; i++) {
    const g = createGame();
    const w = newWorld(5);
    walk(g, w, 14, 4);
    g.engine.exec(w, { type: "work" });
    const saved = JSON.stringify(w);
    const w2 = JSON.parse(saved) as World;
    const g2 = createGame();
    run(g2, w2, w2.core.now + 4 * HOUR);
    if (player(w2).pending === "bellows") g2.engine.exec(w2, { type: "patch" });
    results.push(hashState(w2));
  }
  assert.equal(results[0], results[1]);
});

test("people keep their schedules, and a whole recorded day replays exactly", () => {
  const g = createGame();
  const w = newWorld(6);
  const script: Recorded[] = [];
  const issue = (cmd: any) => {
    script.push([w.core.now, w.core.done, cmd]);
    g.engine.exec(w, cmd);
  };
  issue({ type: "go", actor: "player", x: 20, y: 8 });
  run(g, w, START_TICK + 3 * HOUR);
  issue({ type: "forage", x: 0, y: 0 });
  issue({ type: "go", actor: "player", x: 24, y: 9 });
  run(g, w, START_TICK + 7 * HOUR);
  const mira = w.ents.mira as any;
  assert.ok(Math.abs(mira.x - 20) <= 1 && Math.abs(mira.y - 8) <= 1, "Mira is on the road at midday");
  run(g, w, START_TICK + DAY);
  const again = newWorld(6);
  replay(createGame().engine, again, script, w.core.now);
  assert.equal(hashState(again), hashState(w));
});

test("learning follows the formula: challenge, daily limits and the cost of the next point", async () => {
  const { challengePct, costOfNext, learn } = await import("../src/character.ts");
  assert.equal(costOfNext(12), 1640);
  assert.deepEqual([-31, -20, -10, 0, 20, 40].map(challengePct), [0, 25, 60, 100, 60, 25]);
  const w = newWorld(5);
  const p = player(w);
  // One part at full challenge with a teacher (+35): 135 units.
  assert.equal(learn(w, p, "smithing", { difficulty: 17, bonus: 35 }), 135);
  // A trivial task and a certain outcome teach nothing.
  assert.equal(learn(w, p, "smithing", { difficulty: -30 }), 0);
  assert.equal(learn(w, p, "smithing", { difficulty: 17, certain: true }), 0);
  // After twelve parts in one skill in a day, learning halves; after twenty-four, quarters.
  for (let i = 0; i < 9; i++) learn(w, p, "smithing", { difficulty: 17 });
  assert.equal(learn(w, p, "smithing", { difficulty: p.skills.smithing + 5 }), 50);
  for (let i = 0; i < 11; i++) learn(w, p, "smithing", { difficulty: p.skills.smithing + 5 });
  assert.equal(learn(w, p, "smithing", { difficulty: p.skills.smithing + 5 }), 25);
  // Hunger cuts learning to three quarters; another skill still has its own fresh allowance.
  p.nourish = 20;
  assert.equal(learn(w, p, "foraging", { difficulty: 10 }), 75);
});

test("hunger arrives over a day and eating answers it", () => {
  const g = createGame();
  const w = newWorld(6);
  const p = player(w);
  assert.equal(p.nourish, 60);
  g.engine.advanceTo(w, w.core.now + 12 * 36000);
  assert.ok(p.nourish <= 26 && p.nourish >= 22, "about −36 in twelve waking hours, got " + p.nourish);
  assert.ok(w.log.some((e: any) => String(e.text ?? e[2] ?? "").includes("hungry")) || JSON.stringify(w.log).includes("hungry"));
  const r = g.engine.exec(w, { type: "eat" });
  assert.equal(r.ok, true);
  assert.equal(player(w).nourish, p.nourish);
  assert.ok(p.nourish >= 50);
  assert.equal(p.inv.bread, 1);
});
