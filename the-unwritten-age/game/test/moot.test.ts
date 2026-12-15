import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { region } from "../src/market.ts";
import { holderOf } from "../src/offices.ts";
import { decide, fenDay, MARKS, newFen, tally } from "../src/moot.ts";
import { healthDay } from "../src/region.ts";

test("the fen rises about a hand's breadth a year while the drain is broken, and falls once it is mended", () => {
  const c: any = { fen: newFen() };
  const kinds = ["clear", "cloud", "rain", "cloud", "rain", "storm", "fog", "clear", "cloud", "rain", "clear", "cloud"] as const;
  for (let d = 1; d <= 360; d++) fenDay(c, kinds[d % kinds.length], d);
  const rose = c.fen.level - 6000;
  assert.ok(rose > 700 && rose < 1600, "a year's rise in tenths of a millimetre: " + rose);
  c.fen.mended = 360;
  const high = c.fen.level;
  for (let d = 361; d <= 720; d++) fenDay(c, kinds[d % kinds.length], d);
  assert.ok(c.fen.level < high, "mended, the drain takes more than the rain brings");
});

test("a drowned Standing Pool ends Oshen births at Withy End; human births go on", () => {
  const w = newWorld(4);
  const c = region(w).com!;
  c.fen!.level = MARKS.pool;
  c.fen!.pool = "drowned";
  const oshen0 = c.births;
  const kids = (pe: string) => c.hh.filter((h) => h.pe === pe).reduce((a, h) => a + h.m.filter((b) => b > 0).length, 0);
  for (let d = 1; d <= 3 * 360; d++) healthDay(w, c, d, 1000, true);
  assert.equal(kids("oshen"), 0, "no Oshen child is born once the pool is gone");
  assert.ok(kids("human") > 0 && c.births > oshen0);
});

test("the moot weighs households' interests: the fen's people for, the poor of the east end against, until the water reaches them", () => {
  const w = newWorld(6);
  const c = region(w).com!;
  const low = tally(w, c, 5, []);
  assert.ok(low.against > low.for, "a levy for someone else's water is refused at first");
  c.fen!.level = MARKS.fields;
  const high = tally(w, c, 5, []);
  assert.ok(high.for > high.against, "with the fields under water, the east end pays");
  const r = decide(w, c, 5, []);
  assert.equal(r.passed, true);
  assert.equal(c.fen!.works, 5 + 90);
  assert.equal(c.moot!.matter, null);
});

test("the first market day: Mira asks, the moot sits; the player there may speak, and the vote is chronicled", () => {
  const g = createGame();
  const w = newWorld(6);
  const c = region(w).com!;
  assert.ok(holderOf(w, "reeve"), "this world has a reeve");
  const p = player(w) as any;
  advanceExactly(g.engine, w, 5 * DAY + 11 * HOUR);
  assert.ok(c.moot!.matter && c.moot!.matter.by === "Mira of Withy End", "Mira has the drain put before the moot");
  [p.x, p.y] = [9, 14];
  p.path = [];
  const r = g.engine.advanceTo(w, 5 * DAY + 13 * HOUR);
  assert.equal(r.halt?.reason, "moot");
  assert.equal(p.pending, "moot");
  const before = (w.ents.mira as any).rel.aff;
  assert.equal(g.engine.exec(w, { type: "moot", choice: "for" }).ok, true);
  assert.equal(p.pending, null);
  assert.ok((w.ents.mira as any).rel.aff > before, "Mira remembers who spoke for it");
  assert.ok(c.chron.some((e) => /The moot (voted|heard)/.test(e.text)));
  assert.ok(c.moot!.last && c.moot!.last.day === 5);
  if (!c.moot!.last.passed) assert.ok(c.moot!.again > 5, "refused, it can be raised again later");
});

test("with nobody there, the moot sits and decides without the player", () => {
  const g = createGame();
  const w = newWorld(6);
  advanceExactly(g.engine, w, 6 * DAY);
  const c = region(w).com!;
  assert.ok(c.moot!.last && c.moot!.last.day === 5);
  assert.equal(player(w).pending ?? null, null);
});

test("the town walks to the green for the moot and goes home after it rises", () => {
  const g = createGame();
  const w = newWorld(6);
  const p = player(w) as any;
  const greenCount = () => Object.values(w.ents).filter((e: any) => e.kind === "npc" && !e.dead && Math.max(Math.abs(e.x - 9), Math.abs(e.y - 13)) <= 3).length;
  advanceExactly(g.engine, w, 5 * DAY + 10 * HOUR);
  const before = greenCount();
  advanceExactly(g.engine, w, 5 * DAY + 11 * HOUR + 50 * 600);
  const during = greenCount();
  const grown = Object.values(w.ents).filter((e: any) => e.kind === "npc" && !e.dead && !e.sick && (e.born === undefined || 5 - e.born >= 14 * 360)).length;
  assert.ok(during >= Math.max(before + 3, Math.floor(grown / 2)), `gathered: ${before} before, ${during} of ${grown} grown folk at the sitting`);
  assert.ok(region(w).com!.moot!.sits, "the moot is sitting");
  advanceExactly(g.engine, w, 5 * DAY + 15 * HOUR);
  p.pending = null;
  assert.equal(region(w).com!.moot!.sits ?? null, null);
  assert.ok(greenCount() < during, `dispersed: ${greenCount()} left on the green`);
});

test("a drowned Pool clears after a year with the fen held low, and only then do Oshen kin come for it", async () => {
  const { fenDay, newFen } = await import("../src/moot.ts");
  const { oshenArrive, peoplePct } = await import("../src/region.ts");
  const { newWorld } = await import("../src/rules.ts");
  const { region } = await import("../src/market.ts");
  const w = newWorld(3);
  const c = region(w).com! as any;
  c.fen = { ...newFen(), level: 6000, pool: "drowned", mended: 10 }; // drowned years ago; the water is falling
  peoplePct(c, "oshen"); // the first count, as the daily event takes it on the first day
  // The Withy End Oshen are down to a remnant.
  c.hh = c.hh.filter((h: any) => h.pe !== "oshen" || h.id === c.hh.find((x: any) => x.pe === "oshen").id);
  let cleared = -1;
  for (let day = 20; day < 2000 && cleared < 0; day++) {
    if (oshenArrive(w, c, day, "sallow-mid")) assert.fail("no one comes to a drowned Pool");
    if (fenDay(c, "clear", day)?.includes("Pool has cleared")) cleared = day;
  }
  assert.ok(cleared > 0, "the mended drain lets the fen fall and the Pool clear");
  assert.ok(cleared - 20 >= 360, "not before a full year below the warning mark");
  let came = 0;
  for (let day = cleared; day < cleared + 360 * 6; day += 360) if (oshenArrive(w, c, day, "sallow-mid")) came++;
  assert.ok(came >= 1, "kin come up the river to a clear Pool");
});
