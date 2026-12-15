import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { HOUR, DAY } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { region } from "../src/market.ts";
import { answer, deed, repute } from "../src/people.ts";
import { memberName } from "../src/region.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);
const folk = (w: World) => Object.values(w.ents).filter((e: any) => e.kind === "npc" && e.hh !== undefined) as any[];

test("townsfolk: the housed households' people are on the map, the same people in every load", () => {
  const a = folk(newWorld(5));
  const b = folk(newWorld(5));
  assert.ok(a.length >= 14 && a.length <= 34, "people on the map: " + a.length);
  assert.deepEqual(a.map((f) => [f.id, f.name, f.x, f.y]), b.map((f) => [f.id, f.name, f.x, f.y]));
  const w = newWorld(5);
  for (const f of folk(w)) {
    const h = region(w).com!.hh.find((x) => x.id === f.hh)!;
    assert.ok(h.k.includes(f.serial), "each is a member of their household");
    assert.equal(f.name, memberName(w, h, f.serial));
  }
  // Fen households teach what they know of the reeds.
  assert.ok(folk(w).some((f) => f.teaches === "foraging"));
});

test("townsfolk keep their days: out to work in the morning, home at night", () => {
  const g = createGame();
  const w = newWorld(6);
  const ppl = folk(w);
  const home = new Map(ppl.map((f) => [f.id, [f.x, f.y]]));
  run(g, w, w.core.now + 4 * HOUR); // ten in the morning
  const moved = ppl.filter((f) => f.x !== home.get(f.id)![0] || f.y !== home.get(f.id)![1]).length;
  assert.ok(moved >= ppl.length / 3, `out and about by mid-morning: ${moved} of ${ppl.length}`);
  run(g, w, DAY + 2 * HOUR); // two in the morning, next day
  const back = ppl.filter((f) => f.x === home.get(f.id)![0] && f.y === home.get(f.id)![1]).length;
  assert.ok(back >= ppl.length - 3, `home by the small hours: ${back} of ${ppl.length}`);
});

test("townsfolk are their household's members: its sickness is theirs and so is its deaths", () => {
  const g = createGame();
  const w = newWorld(7);
  const f = folk(w).find((x) => x.serial !== undefined)!;
  const h = region(w).com!.hh.find((x) => x.id === f.hh)!;
  h.s.push(f.serial);
  run(g, w, DAY + 4 * HOUR);
  // The daily event ran at three; the sickness may have run its course in one day, or not.
  assert.equal(f.sick, h.s.includes(f.serial));
  // A death recorded at household level removes the person from the map.
  const i = h.k.indexOf(f.serial);
  h.k.splice(i, 1);
  h.m.splice(i, 1);
  h.s = h.s.filter((s) => s !== f.serial);
  f.rel.fam = 10;
  run(g, w, 2 * DAY + 4 * HOUR);
  assert.equal(f.dead, true);
  assert.ok(w.log.some((e) => String(e.d).includes(`${f.name}, whom you knew, has died`)));
});

test("talk: a townsperson's hopes come from how their household stands; what is said of you goes before you", () => {
  const g = createGame();
  const w = newWorld(8);
  const p = player(w);
  const f = folk(w).find((x) => x.trade !== undefined && x.line.startsWith('"') && !x.line.includes("strangers"))!;
  f.rel.fam = 20;
  const h = region(w).com!.hh.find((x) => x.id === f.hh)!;
  const other = h.k.find((k) => k !== f.serial);
  if (other !== undefined) {
    h.s.push(other);
    assert.ok(answer(w, f, "hopes").includes("on their feet again"));
    h.s = [];
  }
  assert.ok(!answer(w, f, "hopes").includes("on their feet"));
  // Repute: nothing is said of a newcomer; a broken debt to Dorn travels.
  assert.equal(repute(w).score, 0);
  deed(w, w.ents.dorn as any, "defaulted");
  assert.equal(repute(w).score, 0, "not yet told about");
  run(g, w, w.core.now + 2 * DAY + HOUR);
  const r = repute(w);
  assert.ok(r.score < 0 && r.said === "you did not pay back what you owed", JSON.stringify(r));
  const g2 = folk(w).find((x) => x.id !== f.id && !x.dead && x.mem.length === 0 && !x.line.includes("strangers"))!;
  g2.path = [];
  p.x = g2.x + (g2.x < 30 ? 1 : -1);
  p.y = g2.y;
  p.path = [];
  p.act = null;
  p.pending = null;
  const trust = g2.rel.trust;
  const res = g.engine.exec(w, { type: "ask", npc: g2.id, topic: "work" });
  assert.equal(res.error, undefined);
  assert.ok(g2.rel.trust < trust, "a stranger who has heard meets you warily");
  assert.ok(w.log.some((e) => String(e.d).includes("has heard of you: that you did not pay back")));
});
