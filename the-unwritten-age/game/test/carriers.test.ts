import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorld, createGame, player } from "../src/rules.ts";
import { openKinds, ROUTES, teachersYear } from "../src/carriers.ts";
import { region } from "../src/market.ts";
import { neighbour } from "../src/trade.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { stageOf } from "../src/knowledge.ts";

test("the three-routes rule: every major capability starts with three kinds of route open", () => {
  for (const seed of [1, 2, 3]) {
    const w = newWorld(seed);
    for (const id of Object.keys(ROUTES)) {
      const kinds = openKinds(w, id);
      assert.ok(kinds.length >= 3, `${id} in world ${seed}: ${kinds.join(", ")}`);
    }
  }
});

test("carriers are lost: when teachers die and the books are gone, the experiment route is still there", () => {
  const w = newWorld(4);
  (w.ents.mira as any).dead = true;
  for (const id of ["ansels-weir", "sallowmouth"]) for (const t of neighbour(w, id).teachers!) t.dead = true;
  neighbour(w, "sallowmouth").books = 0;
  for (const id of ["principle.flow", "principle.light", "principle.motion"]) assert.deepEqual(openKinds(w, id), ["experiment"], id);
});

test("teachers die over the years; some leave an apprentice, and the chronicle says which", () => {
  const w = newWorld(5);
  const ts = Array.from({ length: 40 }, (_, i) => ({ name: `Teacher ${i}, of somewhere`, fact: "principle.light", to: 2, fee: 1 }));
  const chron: { day: number; text: string }[] = [];
  for (let y = 0; y < 40; y++) teachersYear(w, "test", ts, y * 360 + 180, chron);
  const dead = ts.filter((t) => t.dead).length;
  const heirs = ts.filter((t) => t.name.includes("apprentice")).length;
  assert.ok(dead > 5 && heirs > 5, `dead ${dead}, carried on by apprentices ${heirs}`);
  assert.ok(chron.some((e) => e.text.includes("no one was taught")) && chron.some((e) => e.text.includes("apprentice carries on")));
});

test("a primer bought in Sallowmouth teaches by reading; one soaked through is lost", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w) as any;
  g.engine.advanceTo(w, w.core.now + 10);
  p.items.push({ id: "bk", form: "primer", mats: ["leather", "linen"], q: 2, cond: 100, max: 100 });
  assert.equal(g.engine.exec(w, { type: "read", item: "bk" }).ok, true);
  let h = g.engine.advanceTo(w, w.core.now + 8 * HOUR).halt?.reason;
  while (h && h !== "read") h = g.engine.advanceTo(w, w.core.now + 8 * HOUR).halt?.reason;
  assert.equal(h, "read");
  assert.equal(stageOf(p, "principle.motion"), 2);
  assert.equal(p.facts["principle.motion"].how, "read");
  advanceExactly(g.engine, w, w.core.now + 20 * 600);
  assert.equal(p.skills.motion, 1, "understood well enough to begin");
  p.wet = 100;
  const book = p.items.find((i: any) => i.id === "bk");
  book.cond = 2;
  for (let i = 0; i < 6; i++) {
    p.wet = 100;
    advanceExactly(g.engine, w, w.core.now + 10 * 600);
    p.pending = null;
  }
  assert.ok(!p.items.some((i: any) => i.id === "bk"), "rotted away");
});

test("the Flow route by observation: rain turned aside over the fen, seen on two days", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w) as any;
  delete p.skills.flow;
  const com = region(w).com!;
  for (let d = 1; d <= 2; d++) {
    advanceExactly(g.engine, w, d * DAY + 10 * HOUR);
    p.pending = null;
    com.wx = { ...com.wx, kind: "rain", rain: 40 };
    [p.x, p.y, p.path, p.act, p.activity] = [29, 4, [], null, null];
    advanceExactly(g.engine, w, w.core.now + HOUR);
  }
  assert.equal(stageOf(p, "principle.flow"), 2);
  advanceExactly(g.engine, w, w.core.now + 20 * 600);
  assert.equal(p.skills.flow, 1);
});
