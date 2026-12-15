import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { leapUntil } from "../src/leap.ts";
import { harvestDay, region } from "../src/market.ts";

const DAY = 864000, HOUR = 36000;

/** Runs the world as the interface does in a leap: on through finished shifts and nights, stopping at anything else. */
function leap(g: any, w: any, limit = 200 * DAY) {
  const p = player(w) as any;
  const end = w.core.now + limit;
  const halts: string[] = [];
  while (w.core.now < end) {
    const r = g.engine.advanceTo(w, w.core.now + 2 * HOUR, 200000);
    if (!r.halt) continue;
    halts.push(r.halt.reason);
    if (p.routine && r.halt.reason === "activity-ended") continue;
    if (p.routine && r.halt.reason !== "leap-done") g.engine.exec(w, { type: "leap", stop: true });
    break;
  }
  return halts;
}

test("leap targets: a week, the next market day, the next festival, the turn of the season", () => {
  const now = 10 * DAY + 9 * HOUR;
  assert.equal(leapUntil(now, "week").t, 17 * DAY + 6 * HOUR);
  const m = leapUntil(now, "market").t / DAY;
  assert.equal(Math.floor(m) % 6, 5);
  assert.ok(m > 10 && m <= 16);
  const f = leapUntil(now, "festival");
  assert.equal(Math.floor(f.t / DAY), 74);
  assert.equal(leapUntil(now, "season").t, 90 * DAY + 6 * HOUR);
});

test("a week lived plainly: the character works, eats and sleeps, stops for a decision, and is told what came of it", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w) as any;
  g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  const coins0 = p.coins;
  const t0 = w.core.now;
  let last = "";
  const stops: string[] = [];
  for (let i = 0; i < 10 && last !== "leap-done"; i++) {
    assert.equal(g.engine.exec(w, { type: "leap", to: "week" }).ok, true);
    const halts = leap(g, w);
    last = halts[halts.length - 1];
    if (last !== "leap-done") {
      stops.push(last);
      // The split bellows is a decision for the character: the leap stops and waits for it.
      assert.equal(p.routine, null, "the routine gives way to the decision");
      assert.ok(p.pending, "stopped for something that needs an answer: " + last);
      if (p.pending === "bellows") g.engine.exec(w, { type: "leave-it" });
      else break;
    }
  }
  const text = w.log.map((e: any) => (typeof e.d === "string" ? e.d : "")).join(" ");
  assert.equal(last, "leap-done", "stops: " + stops.join(","));
  assert.ok(w.core.now - t0 >= 7 * DAY);
  assert.ok(text.includes("days pass"));
  assert.equal(p.routine, null);
  assert.ok(p.nourish > 0, "the character ate");
  assert.ok(text.includes("The shift is done") || text.includes("Dorn drops a copper"), "and worked");
  assert.notEqual(p.coins, coins0);
});

test("a leap stops for what matters: a thief in the night ends it", () => {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  for (const h of (region(w).com as any).hh) h.hu = true;
  g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  p.coins = 200;
  g.engine.exec(w, { type: "leap", to: "season" });
  const halts = leap(g, w);
  const last = halts[halts.length - 1];
  assert.notEqual(last, "leap-done", "a season with every household hungry is not quiet");
  assert.ok(w.core.now < 90 * DAY);
});

test("across worlds the leap ends at its date or stops for a reason, never runs on unattended", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    const p = player(w) as any;
    g.engine.advanceTo(w, w.core.now + 2 * HOUR);
    g.engine.exec(w, { type: "leap", to: "market" });
    const until = p.routine.until;
    const halts = leap(g, w);
    const last = halts[halts.length - 1];
    if (last === "leap-done") assert.ok(w.core.now >= until && w.core.now < until + HOUR);
    else assert.ok(w.core.now <= until, `${seed}: ${last}`);
  }
});

test("the harvest is tallied from the weather and called when the last sheaf is in", () => {
  const com: any = {};
  for (let d = 150; d < 210; d++) assert.equal(harvestDay(com, d, d % 3 === 0 ? "storm" : "rain"), null);
  const poor = harvestDay(com, 210, "clear")!;
  assert.equal(poor.grade, "poor");
  assert.ok(poor.text.includes("dear"));
  for (let d = 510; d < 570; d++) harvestDay(com, d, "clear");
  assert.equal(harvestDay(com, 570, "clear")!.grade, "good");
  assert.equal(harvestDay(com, 571, "clear"), null);
});

/** Repeats a leap through any bellows decision, as a player leaving it to the smith would. */
function liveWeek(g: any, w: any, work: string) {
  const p = player(w) as any;
  let last = "";
  for (let i = 0; i < 10 && last !== "leap-done"; i++) {
    const r = g.engine.exec(w, { type: "leap", to: "week", work });
    assert.ok(r.ok, String(r.error));
    const halts = leap(g, w);
    last = halts[halts.length - 1];
    if (last !== "leap-done") {
      if (p.pending === "bellows") g.engine.exec(w, { type: "leave-it" });
      else break;
    }
  }
  return last;
}

test("a week in the reeds: the character gathers by day and sleeps at night (DEC-0073)", () => {
  const g = createGame();
  const w = newWorld(4);
  const p = player(w) as any;
  g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  const tinder = p.inv.tinder ?? 0;
  const last = liveWeek(g, w, "forage");
  if (last !== "leap-done") assert.ok(p.pending, "only a decision stops it: " + last);
  assert.ok((p.inv.tinder ?? 0) > tinder, "gathered something");
  assert.equal(g.engine.exec(w, { type: "leap", to: "week", work: "digging" }).error, "no-such-work");
});

test("a week at your own anvil: careful knives from your own iron, hung by the door (DEC-0073)", async () => {
  const { newShop } = await import("../src/shop.ts");
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  assert.equal(g.engine.exec(w, { type: "leap", to: "week", work: "shop" }).error, "no-workshop");
  p.shop = newShop(2);
  p.shop.hearth = true;
  p.shop.anvil = true;
  p.inv.iron = 4;
  p.coins = 500;
  const items = p.items.length;
  const last = liveWeek(g, w, "shop");
  if (last !== "leap-done") assert.ok(p.pending, "only a decision stops it: " + last);
  assert.ok(p.inv.iron < 4, "iron was worked");
  const made = p.items.slice(items).filter((i: any) => i.maker === "you");
  assert.ok(made.length >= 1, "a piece was made");
  assert.ok((p.shop.forSale ?? []).length >= 1, "and hung by the door");
});

test("falling sick stops the clock, and a sick character living plainly stays in bed (DEC-0074)", () => {
  const g = createGame();
  let w: any, p: any;
  const halts: string[] = [];
  const ctx = { engine: g.engine, halt: (r: string) => halts.push(r) } as any;
  // Day after day of the regional event alone, until the world's own draw makes the character ill;
  // a world where a mischance kills them first is passed over.
  for (let seed = 3; seed < 12; seed++) {
    w = newWorld(seed);
    p = player(w) as any;
    halts.length = 0;
    for (let d = 1; d < 1500 && !p.sick && p.pending !== "dead"; d++) {
      w.core.now = d * DAY + 3 * HOUR;
      w.core.q = [];
      g.engine.handlers["region.day"](w, "world", ctx);
    }
    if (p.sick) break;
  }
  assert.ok(p.sick, "the character fell sick in some world");
  assert.ok(halts.includes("fell-sick"));
  // Ill at ten in the morning with a leap running: the routine goes to bed, not to the forge.
  w.core.now = Math.floor(w.core.now / DAY) * DAY + 10 * HOUR;
  Object.assign(p, { pending: null, act: null, path: [], activity: null, fatigue: 30, x: 7, y: 18 });
  assert.ok(g.engine.exec(w, { type: "leap", to: "week" }).ok);
  g.engine.advanceTo(w, w.core.now + 20 * 600, 20000);
  assert.ok(!p.activity || p.activity.kind === "rest", "resting, not working: " + p.activity?.kind);
  assert.ok(Math.abs(p.x - 7) <= 1 && Math.abs(p.y - 18) <= 1, "by the cot");
});
