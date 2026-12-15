import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorld } from "../src/rules.ts";
import { marketDay, priceIn, region, REGION_ID } from "../src/market.ts";
import { neighbour, trade, tradeDay } from "../src/trade.ts";
import { weatherFor } from "../src/region.ts";

/** The markets and the barges alone, day by day, with Hollin's news collected. */
function run(seed: number, days: number, each?: (w: any, day: number) => void) {
  const w = newWorld(seed);
  const r = region(w);
  const news: { day: number; text: string }[] = [];
  for (let day = 1; day <= days; day++) {
    r.com!.wx = weatherFor(w, r.id, day, r.com!.wx.kind);
    marketDay(r, day);
    each?.(w, day);
    tradeDay(w, day, (text) => news.push({ day, text }));
  }
  return { w, news };
}

test("news from Sallowmouth reaches Hollin only with the barges, days old", () => {
  let told = -1;
  const { news } = run(4, 60, (w, day) => {
    if (day === 5) {
      neighbour(w, "sallowmouth").chron.push({ day, text: "A Vessarine envoy has come to the customs house." });
      told = day;
    }
  });
  const got = news.find((n) => n.text.includes("envoy"));
  assert.ok(got, "the word arrives");
  assert.ok(got!.day - told >= 5, "not before a barge could carry it up: " + (got!.day - told));
  assert.match(got!.text, /^Word from Sallowmouth \(\d+ days old\)/);
  assert.equal(news.filter((n) => n.text.includes("envoy")).length, 1, "told once");
});

test("the barges carry Hollin's barley down and bring iron up; a closed Tolbridge makes iron dear in the vale", () => {
  const open = run(7, 360);
  const ironOpen = priceIn(region(open.w), "iron");
  const closed = run(7, 360, (w) => {
    neighbour(w, "sallowmouth").toll = 100; // nothing is worth carrying through
    (w.regions.sallowmouth as any).fx = [];
  });
  const ironClosed = priceIn(region(closed.w), "iron");
  assert.ok(ironOpen <= 90, "with the river open, iron stays near its price: " + ironOpen);
  assert.ok(ironClosed > ironOpen * 2, `shut, the vale runs short of iron: ${ironOpen} open, ${ironClosed} shut`);
});

test("a fleet trades on what it last saw: the far end's prices change after it leaves, its memory does not", () => {
  let snapshot: Record<string, number> | null = null;
  let checked = false;
  run(3, 80, (w, day) => {
    const f = trade(w).fleets[0];
    // On the day it sets out from Sallowmouth its memory is that day's prices; check it again days later, still on the river.
    if (!snapshot && f.at === REGION_ID && f.arrive > day + 2) snapshot = { ...f.seen.sallowmouth, day };
    else if (snapshot && !checked && f.at === REGION_ID && day >= snapshot.day + 2) {
      const { day: _d, ...mem } = snapshot;
      assert.deepEqual(f.seen.sallowmouth, mem, "nothing new is known on the river");
      const now = Object.fromEntries(Object.keys(mem).map((g) => [g, priceIn(w.regions.sallowmouth as any, g)]));
      assert.notDeepEqual(now, mem, "while the port's prices have moved");
      checked = true;
    }
  });
  assert.ok(checked);
});

test("trade state stays small", () => {
  const { w } = run(3, 40);
  assert.ok(JSON.stringify([w.regions.trade, w.regions.sallowmouth, w.regions["ansels-weir"]]).length < 12000);
});

test("the same world trades the same way", () => {
  const a = run(9, 120).w, b = run(9, 120).w;
  assert.deepEqual(a.regions.trade, b.regions.trade);
  assert.deepEqual((a.regions.sallowmouth as any).stock, (b.regions.sallowmouth as any).stock);
});

test("the player takes passage to Ansel's Weir, deals in its market, hears its news and comes home days later", async () => {
  const { createGame, player } = await import("../src/rules.ts");
  const { advanceExactly } = await import("../../uwe/src/engine.ts");
  const { DAY, HOUR } = await import("../../uwe/src/world.ts");
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  p.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
  p.worn.push("tc");
  p.coins = 300;
  // Wait at the landing for a day the Weir barges are in.
  let day = 0;
  for (let d = 1; d < 20 && !day; d++) {
    advanceExactly(g.engine, w, d * DAY + 9 * HOUR);
    p.pending = null;
    if (trade(w).fleets.some((f) => f.far === "ansels-weir" && f.lastIn === d)) day = d;
  }
  assert.ok(day, "the Weir barges put in within a few days");
  [p.x, p.y, p.path] = [1, 8, []];
  p.act = null;
  assert.equal(g.engine.exec(w, { type: "passage", to: "sallowmouth" }).ok, trade(w).fleets.some((f) => f.far === "sallowmouth" && f.lastIn === day));
  if (p.away) {
    p.away = null;
    p.act = null;
    p.coins = 300;
  }
  neighbour(w, "ansels-weir").chron.push({ day, text: "The miller's daughter is to marry a Tolbridge man." });
  const r = g.engine.exec(w, { type: "passage", to: "ansels-weir" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(p.coins, 300 - 10);
  const left = w.core.now;
  let h = g.engine.advanceTo(w, w.core.now + 5 * DAY).halt?.reason;
  while (h && h !== "port") h = g.engine.advanceTo(w, w.core.now + 5 * DAY).halt?.reason;
  assert.equal(h, "port");
  assert.equal(p.pending, "port");
  assert.ok(w.core.now - left >= DAY, "it takes a day or more");
  assert.ok(w.log.slice(-3).some((e: any) => JSON.stringify(e).includes("miller's daughter")), "the quay's talk is heard");
  const cloakHere = priceIn(neighbour(w, "ansels-weir") as any, "cloak");
  assert.equal(g.engine.exec(w, { type: "port", choice: "buy", good: "cloak" }).ok, true);
  assert.ok(p.coins >= 290 - Math.ceil(cloakHere * 1.1) - 1);
  // In port the player has a decision and nothing in hand, so the interface holds the clock (DEC-0005).
  assert.ok(p.pending && !p.act);
  assert.equal(g.engine.exec(w, { type: "port", choice: "home" }).ok, true);
  h = g.engine.advanceTo(w, w.core.now + 5 * DAY).halt?.reason;
  while (h && h !== "home") h = g.engine.advanceTo(w, w.core.now + 5 * DAY).halt?.reason;
  assert.equal(h, "home");
  assert.deepEqual([p.x, p.y], [1, 8]);
  assert.equal(p.away, null);
  assert.ok(p.nourish >= 40, "fed aboard");
  assert.ok(p.items.filter((i: any) => i.form === "cloak").length >= 2, "with a Weir cloak in the pack");
});

test("a changer stands between Compact coin and Sallowmouth's market, and wants more when Tolbridge is tense", async () => {
  const { changerCut } = await import("../src/trade.ts");
  const w = newWorld(3);
  neighbour(w, "sallowmouth").toll = 0;
  assert.equal(changerCut(w, "sallowmouth"), 5);
  neighbour(w, "sallowmouth").toll = 30;
  assert.equal(changerCut(w, "sallowmouth"), 8);
  assert.equal(changerCut(w, "ansels-weir"), 0, "the Weir is a Compact town");
});
