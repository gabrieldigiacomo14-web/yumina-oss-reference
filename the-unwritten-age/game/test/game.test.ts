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
import { BELLOWS, createGame, emberCost, manaCap, MAP_ID, newWorld, odds, player, skillOf, START_TICK } from "../src/rules.ts";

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
  assert.ok(p.coins >= 20 + 1, "paid for at least one part");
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
  run(g, w, START_TICK + 6 * HOUR);
  const mira = w.ents.mira as any;
  // The first day is the Thaw-oath: at noon the town is on the green to hear the terms (DEC-0060).
  assert.ok(Math.abs(mira.x - 9) <= 4 && Math.abs(mira.y - 13) <= 4, `Mira is on the green at the Thaw-oath: ${mira.x},${mira.y}`);
  run(g, w, START_TICK + 7 * HOUR + 30 * 600);
  assert.ok(Math.abs(mira.x - 31) <= 1 && Math.abs(mira.y - 12) <= 1, `and at her afternoon's work after it: ${mira.x},${mira.y}`);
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

test("the market: prices follow stock, trades move them, and seasons show", async () => {
  const { GOOD, marketDay, money, newRegion, price, quote, region, scarcity, SP, GP, purse } = await import("../src/market.ts");
  assert.equal(money(62), "62 cp");
  assert.equal(money(150), "1 sp 50 cp");
  assert.equal(money(300), "3 sp");
  assert.equal(money(0), "0 cp");
  assert.equal(money(GP + 5), "1 gp 5 cp");
  assert.equal(money(-7), "−7 cp");
  assert.equal(purse(12345), "1 gp | 23 sp | 45 cp");
  const g = createGame();
  const w = newWorld(7);
  // At target cover every good costs its base price.
  for (const id of ["bread", "grain", "charcoal", "knife"]) assert.equal(price(w, id), GOOD[id].base, id);
  // Scarcity raises the price, plenty lowers it, within fixed bounds.
  assert.ok(scarcity(GOOD.grain, 95000) > 2000, "a quarter of the cover doubles barley (square-root answer, DEC-0041)");
  assert.equal(scarcity(GOOD.grain, 1), 6000);
  assert.equal(scarcity(GOOD.knife, 100000000), 250);
  // Buying at the stall costs the spread and takes stock; a village's worth of knives collapses the price.
  const p = player(w);
  p.x = 16; p.y = 10;
  w.core.now = 9 * 36000; // morning
  const before = quote(w, "bread", 0);
  assert.ok(before.buy > before.sell);
  const coins = p.coins;
  assert.equal(g.engine.exec(w, { type: "buy", good: "bread" }).ok, true);
  assert.equal(p.coins, coins - before.buy);
  assert.equal(p.inv.bread, 3);
  assert.equal(g.engine.exec(w, { type: "buy", good: "cloak" }).ok, false, "a cloak costs about a silver; the player has twenty coppers");
  region(w).stock.knife += 6000;
  assert.ok(price(w, "knife") < GOOD.knife.base * 0.6);
  // A year of days: grain is dearest before harvest and cheapest after it.
  const r = newRegion(0);
  w.regions[r.id] = r;
  let min = [1e9, 0], max = [0, 0];
  for (let day = 1; day <= 360; day++) {
    marketDay(r, day);
    const pr = price(w, "grain");
    if (pr < min[0]) min = [pr, day];
    if (pr > max[0]) max = [pr, day];
  }
  const month = (d: number) => Math.floor(d / 30);
  assert.ok(month(max[1]) <= 5, "dearest before the harvest month, got day " + max[1]);
  assert.ok(month(min[1]) >= 6 && month(min[1]) <= 7, "cheapest just after harvest, got day " + min[1]);
  assert.ok(max[0] <= GOOD.grain.base * 6 && min[0] >= GOOD.grain.base / 4);
  assert.ok(Math.abs(r.stock.grain - GOOD.grain.stock) < GOOD.grain.stock * 0.15, "the year roughly balances: " + r.stock.grain);
  assert.ok(SP === 100 && GP === 10000);
});

test("a Borrowing: a skill held for a day, no learning from it, and a price when it ends", () => {
  const g = createGame();
  const w = newWorld(31);
  const p = player(w) as any;
  p.x = 26; p.y = 6;
  // A day and more is spent out of doors here: dressed for it.
  p.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
  p.worn.push("tc");
  const r = g.engine.exec(w, { type: "ask-stone", form: "borrowing" });
  assert.equal(r.ok, true, String(r.error));
  const c = w.contracts[r.result as string] as any;
  const d = g.contracts.disclose(c);
  assert.ok(d.grant.join(" ").includes("lent by the smith you may yet become"));
  assert.ok(d.price.join(" ").includes("−8 for 3 days"), "the whole price is disclosed before acceptance: " + d.price.join(" | "));
  const base = skillOf(p, "smithing");
  assert.equal(g.engine.exec(w, { type: "contract.accept", id: c.id }).ok, true);
  assert.equal(skillOf(p, "smithing"), base + 30);
  // Work with the borrowed hand: paid as usual, but nothing is learned.
  p.x = 14; p.y = 4; w.core.now = Math.max(w.core.now, 9 * 36000);
  const lu = p.lu.smithing ?? 0, raw = p.skills.smithing;
  assert.equal(g.engine.exec(w, { type: "work" }).ok, true);
  for (let i = 0; i < 6 && p.activity; i++) { g.engine.advanceTo(w, w.core.now + 36000); if (p.pending === "bellows") g.engine.exec(w, { type: "leave-it" }); }
  assert.equal(p.lu.smithing ?? 0, lu);
  assert.equal(p.skills.smithing, raw);
  // A day later it ends: the skill is gone and the hand is dulled for three days.
  const fatigue = p.fatigue;
  // (a day and more awake: the character drops asleep on their feet at some point, and the clock runs on)
  advanceExactly(g.engine, w, w.core.now + 864000);
  assert.equal(c.state, "settled");
  assert.equal(skillOf(p, "smithing"), raw - 8);
  assert.ok(p.fatigue >= Math.min(100, fatigue) || p.fatigue >= 20);
  advanceExactly(g.engine, w, w.core.now + 3 * 864000 + 10);
  assert.equal(skillOf(p, "smithing"), raw);
  // Borrowing again from the same future is dearer.
  if (p.activity) g.engine.exec(w, { type: "halt-activity" }); // woken, if asleep where they fell
  advanceExactly(g.engine, w, w.core.now + 600);
  p.x = 26; p.y = 6; p.path = [];
  const r2 = g.engine.exec(w, { type: "ask-stone", form: "borrowing" });
  assert.equal(r2.ok, true, String(r2.error));
  assert.ok(g.contracts.disclose(w.contracts[r2.result as string] as any).price.join(" ").includes("−12 for 4 days"));
});

test("the Quenching Palm must be learned, and puts out a fire", () => {
  const g = createGame();
  const w = newWorld(32);
  const p = player(w) as any;
  p.x = 8; p.y = 13;
  assert.equal(g.engine.exec(w, { type: "cast-quench", x: 8, y: 12 }).error, "you-do-not-know-how");
  p.tech = { quench: true };
  p.skills.flow = 60; // a practised hand, so the outcome is not in doubt
  p.skills.heat = 70;
  p.inv.tinder = 3;
  g.engine.exec(w, { type: "lay-tinder", x: 8, y: 12 });
  g.engine.exec(w, { type: "cast-ember", x: 8, y: 12 });
  g.engine.advanceTo(w, w.core.now + 400);
  const m = w.maps["hollin-east"] as any;
  const i = 12 * m.w + 8;
  assert.equal(m.env.st[i], 1, "the tinder is alight");
  p.mana = 20;
  assert.equal(g.engine.exec(w, { type: "cast-quench", x: 8, y: 12 }).ok, true);
  g.engine.advanceTo(w, w.core.now + 600);
  assert.notEqual(m.env.st[i], 1, "the fire is out");
});
