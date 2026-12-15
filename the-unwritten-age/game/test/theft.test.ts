import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR, MINUTE } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { region } from "../src/market.ts";
import { officeOf } from "../src/offices.ts";
import { repute } from "../src/people.ts";
import { keeperOf, noticeChance } from "../src/theft.ts";

type G = ReturnType<typeof createGame>;
const run = (g: G, w: World, t: number) => advanceExactly(g.engine, w, t);

/** Mid-morning, the keeper behind the stall and the player standing at it. */
function atStall(seed: number) {
  const g = createGame();
  const w = newWorld(seed);
  run(g, w, 4 * HOUR);
  const k = keeperOf(w) as any;
  assert.ok(k, "this world has a stall keeper");
  const p = player(w);
  p.x = 15;
  p.y = 9;
  k.x = 17;
  k.y = 9;
  p.coins = 40;
  return { g, w, p, k };
}

const stealBread = (g: G, w: World) => g.engine.exec(w, { type: "steal", good: "bread" });

test("someone on the map keeps the stall from the start, chosen from the trades that would", () => {
  const w = newWorld(3);
  const o = officeOf(w, "stall")!;
  const k = keeperOf(w) as any;
  assert.equal(o.holder, k.id);
  assert.ok(o.from.includes(k.trade));
  assert.deepEqual(k.sched.morning, [17, 9]);
  assert.equal(k.keeps, true);
});

test("seen by the keeper: caught at once; paying puts it right, though the theft is remembered", () => {
  const { g, w, p, k } = atStall(3);
  const stock = region(w).stock.bread;
  const r = stealBread(g, w);
  assert.equal(r.ok, true, r.error);
  assert.equal(p.pending, "reckoning", "a keeper two steps away sees a hand go into the stall");
  assert.equal(p.inv.bread, 3);
  assert.equal(region(w).stock.bread, stock - 1);
  assert.equal(g.engine.exec(w, { type: "rest" }).ok, false, "nothing else until it is answered");
  const owed = k.grudge.owed;
  assert.equal(g.engine.exec(w, { type: "reckon", choice: "pay" }).ok, true);
  assert.equal(p.coins, 40 - owed, "the good back and its price");
  assert.equal(p.inv.bread, 2);
  assert.equal(region(w).stock.bread, stock);
  assert.equal(p.pending, null);
  assert.equal(k.held, false);
  assert.ok(k.mem.some((m: any) => m.deed === "stole") && k.mem.some((m: any) => m.deed === "made-good"));
  assert.ok(k.rel.trust < 0, "paying does not undo having stolen");
});

test("denying it: the keeper stands and fights, or names the thief to everyone; either way the world remembers", () => {
  let fights = 0;
  let shamings = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    if (!keeperOf(w)) continue;
    run(g, w, 4 * HOUR);
    const k = keeperOf(w) as any;
    const p = player(w);
    [p.x, p.y, k.x, k.y] = [15, 9, 17, 9];
    stealBread(g, w);
    if (p.pending !== "reckoning") continue;
    assert.equal(g.engine.exec(w, { type: "reckon", choice: "deny" }).ok, true);
    if (p.fight) {
      fights++;
      assert.ok(g.fightView(w)!.options.includes("yield"), "a person can be yielded to; a beast cannot");
      // Yield at once: the keeper takes back what was taken, and says so to everyone.
      assert.equal(g.engine.exec(w, { type: "fight", choice: "yield" }).ok, true);
      assert.equal(p.fight, null);
      assert.equal(p.inv.bread, 2, "the loaf is taken back");
    } else shamings++;
    assert.equal(p.pending, null);
    assert.equal(k.held, false);
    const others = Object.values(w.ents).filter((e: any) => e.kind === "npc" && !e.dead && e !== k) as any[];
    assert.ok(others.every((n) => n.mem.some((m: any) => m.deed === "shamed")), "named a thief before the whole lane");
    assert.equal(g.engine.exec(w, { type: "buy", good: "bread" }).error, "the-keeper-will-not-serve-you");
    run(g, w, w.core.now + 3 * DAY);
    assert.ok(repute(w).score < 0, "what is said of you, days later");
  }
  assert.ok(fights > 0 && shamings > 0, `both answers happen across worlds: ${fights} fights, ${shamings} shamings`);
});

test("a brawl is a real fight: it can end with the keeper beaten, or dead and the office empty", () => {
  const ends: Record<string, number> = {};
  for (let seed = 1; seed <= 16; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    if (!keeperOf(w)) continue;
    run(g, w, 4 * HOUR);
    const k = keeperOf(w) as any;
    const p = player(w);
    [p.x, p.y, k.x, k.y] = [15, 9, 17, 9];
    stealBread(g, w);
    if (p.pending !== "reckoning") continue;
    g.engine.exec(w, { type: "reckon", choice: "fight" });
    assert.ok(p.fight, "the fight starts");
    let n = 0;
    while (p.fight && n++ < 400) {
      assert.equal(g.engine.exec(w, { type: "fight", choice: "strike" }).ok, true);
      let h = g.engine.advanceTo(w, w.core.now + 400).halt?.reason;
      while (p.fight && h !== "your-move" && h !== "death" && h !== "fight-ended") h = g.engine.advanceTo(w, w.core.now + 400).halt?.reason;
    }
    const how = k.dead ? "dead" : p.pending === "dead" ? "player-dead" : (k.refuses ?? 0) > w.core.now + 20 * DAY ? "beaten" : "lost";
    ends[how] = (ends[how] ?? 0) + 1;
    assert.equal(k.held, false);
    if (k.dead) {
      const com = region(w).com!;
      const h = com.hh.find((x) => x.id === k.hh)!;
      assert.ok(!h.k.includes(k.serial), "the household has lost them");
      assert.ok(com.chron.some((e) => e.text.includes("killed in a brawl")));
      run(g, w, (Math.floor(w.core.now / DAY) + 1) * DAY + 4 * HOUR);
      assert.notEqual(officeOf(w, "stall")!.holder, k.id, "the stall passes on, or stands empty");
    }
  }
  assert.ok((ends.beaten ?? 0) + (ends.dead ?? 0) > 0, "a hedge-knife against a stick can win: " + JSON.stringify(ends));
});

test("told rather than seen: the keeper finds the thief next time they meet", () => {
  const { g, w, p, k } = atStall(3);
  p.inv.bread = 0;
  k.grudge = { good: "bread", owed: 3, saw: false, t: w.core.now - MINUTE };
  run(g, w, w.core.now + 2 * MINUTE);
  assert.equal(p.pending, "reckoning");
  assert.ok(k.mem.some((m: any) => m.deed === "stole"), "the keeper now holds it against you");
  assert.equal(g.engine.exec(w, { type: "reckon", choice: "pay" }).ok, true);
  assert.equal(p.coins, 40 - 6, "the loaf is gone, so twice its price");
});

test("in the dark, at a shut stall, with nobody near: no one sees", () => {
  assert.equal(noticeChance(4, false, true), 0);
  assert.ok(noticeChance(1, true, false) > noticeChance(5, false, false));
  const g = createGame();
  const w = newWorld(3);
  run(g, w, DAY + 2 * HOUR); // the small hours
  const p = player(w);
  [p.x, p.y] = [15, 9];
  const near = Object.values(w.ents).filter((e: any) => e.kind === "npc" && !e.dead && Math.max(Math.abs(e.x - 15), Math.abs(e.y - 9)) <= 2);
  assert.equal(near.length, 0, "the crossroads is empty at night");
  assert.equal(stealBread(g, w).ok, true);
  assert.equal(p.pending ?? null, null);
  assert.equal((keeperOf(w) as any).grudge ?? null, null);
  assert.ok(Object.values(w.ents).every((e: any) => e.kind !== "npc" || !e.mem.some((m: any) => m.deed === "stole")));
  assert.equal(p.act?.k, "steal", "forcing a shutter takes time");
});

test("onlookers step in: a stranger parts the two, the keeper's own kin seize the thief, and parted is not settled", () => {
  const ends: Record<string, number> = {};
  for (let seed = 1; seed <= 16; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    if (!keeperOf(w)) continue;
    run(g, w, 4 * HOUR);
    const k = keeperOf(w) as any;
    const p = player(w) as any;
    [p.x, p.y, k.x, k.y] = [15, 9, 17, 9];
    // A grown, merciful bystander at the crossroads; in half the worlds, of the keeper's household.
    const x = Object.values(w.ents).find((e: any) => e.kind === "npc" && e !== k && !e.dead && e.born !== undefined && Math.floor(w.core.now / DAY) - e.born > 20 * 360) as any;
    if (!x) continue;
    for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc" && e !== k && e !== x) e.sick = true; // the rest are elsewhere
    [x.x, x.y, x.path, x.held, x.sick] = [15, 11, [], true, false];
    x.traits.mercy = 60;
    x.traits.courage = 60;
    const kin = seed % 2 === 0;
    if (kin) x.hh = k.hh;
    else if (x.hh === k.hh) x.hh = -1;
    stealBread(g, w);
    if (p.pending !== "reckoning") continue;
    x.held = false;
    g.engine.exec(w, { type: "reckon", choice: "fight" });
    let n = 0;
    while (p.fight && n++ < 400) {
      [x.x, x.y, x.path] = [15, 11, []];
      g.engine.exec(w, { type: "fight", choice: "guard" });
      let h = g.engine.advanceTo(w, w.core.now + 400).halt?.reason;
      while (p.fight && h !== "your-move" && h !== "death" && h !== "fight-ended") h = g.engine.advanceTo(w, w.core.now + 400).halt?.reason;
    }
    const parted = x.mem.some((m: any) => m.deed === "parted");
    const seized = x.mem.some((m: any) => m.deed === "seized");
    if (parted) {
      assert.ok(!kin);
      assert.ok(k.grudge, "the keeper has not forgotten");
      assert.equal(k.held, false);
      assert.ok(k.grudge.t > w.core.now, "but waits for tempers to cool");
    }
    if (seized) {
      assert.ok(kin);
      assert.equal(k.grudge, null);
      assert.ok((k.refuses ?? 0) > w.core.now, "seized and shamed");
    }
    const how = parted ? "parted" : seized ? "seized" : "fought-out";
    ends[how] = (ends[how] ?? 0) + 1;
  }
  assert.ok((ends.parted ?? 0) > 0 && (ends.seized ?? 0) > 0, JSON.stringify(ends));
});
