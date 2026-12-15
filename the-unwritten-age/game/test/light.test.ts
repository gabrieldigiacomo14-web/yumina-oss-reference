import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR, MINUTE } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import type { GridMap } from "../../uwe/src/space.ts";
import { castPlan, createGame, MAP_ID, newWorld, player } from "../src/rules.ts";
import { tendency } from "../src/magic.ts";
import { darkAt, leak, setLight, STONE_FLOOR, STORE_CAP } from "../src/light.ts";
import { region } from "../src/market.ts";
import { stageOf } from "../src/knowledge.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);
const ground = { temp: 12, moist: 0, frozen: false, rain: 0, water: false };

test("Light's Tendency: light is cheap where there is light to borrow, shadow cheap at night and dear at noon", () => {
  assert.equal(tendency("light", { ...ground, dark: false }).mult, 1);
  assert.equal(tendency("light", { ...ground, dark: true }).mult, 2);
  assert.equal(tendency("dim", { ...ground, dark: true }).mult, 1);
  assert.equal(tendency("dim", { ...ground, dull: true }).mult, 2);
  assert.equal(tendency("dim", ground).mult, 4);
  assert.equal(tendency("heat", { ...ground, thin: true }).mult, 2, "drawn-down ground makes every working less likely");
});

test("a place is dark at night unless lit, and at any hour once dimmed", () => {
  const w = newWorld(1);
  const m = w.maps[MAP_ID] as GridMap;
  assert.equal(darkAt(w, m, 5, 5), false, "morning");
  setLight(m, 5 * m.w + 5, "dim", w.core.now + HOUR);
  assert.equal(darkAt(w, m, 5, 5), true);
  w.core.now += 14 * HOUR; // night
  assert.equal(darkAt(w, m, 6, 6), true);
  setLight(m, 6 * m.w + 6, "light", w.core.now + HOUR);
  assert.equal(darkAt(w, m, 6, 6), false);
});

test("still nights at the fen's edge teach that light can be held; then the player can work it", () => {
  const g = createGame();
  const w = newWorld(2);
  const p = player(w) as any;
  // Dressed for a night out, at the fen's edge east of the stone.
  p.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
  p.worn.push("tc");
  [p.x, p.y] = [26, 3];
  assert.equal(g.engine.exec(w, { type: "cast", verb: "light", form: "touch", n: 1, x: 26, y: 3 }).error, "you-do-not-know-the-principle");
  for (let night = 0; night < 6 && !p.skills.light; night++) {
    run(g, w, (night + 1) * DAY + 2 * HOUR);
    if (p.activity) g.engine.exec(w, { type: "halt-activity" });
    p.fatigue = 20;
    p.nourish = 60;
    [p.x, p.y] = [26, 3];
    p.path = [];
  }
  assert.ok(stageOf(p, "principle.light") >= 2, "seen on two nights");
  assert.equal(p.skills.light, 1);
  const r = g.engine.exec(w, { type: "cast", verb: "light", form: "touch", n: 1, x: 26, y: 3, overdraw: true });
  assert.equal(r.ok, true, String(r.error));
});

test("a store: bought full, spent before the reserve, leaking slowly; filled again at the Stone, which the ground pays for", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w) as any;
  run(g, w, 3 * HOUR);
  [p.x, p.y] = [15, 9];
  p.coins = 400;
  assert.equal(g.engine.exec(w, { type: "buy", good: "store" }).ok, true);
  const st = p.items.find((i: any) => i.form === "phial");
  assert.equal(st.mana, STORE_CAP);
  // An Ember Hand paid out of the phial: the reserve is untouched.
  const mana = p.mana;
  [p.x, p.y] = [10, 12];
  const plan = castPlan(w, "heat", "touch", 2, 10, 12);
  assert.equal(g.engine.exec(w, { type: "cast", verb: "heat", form: "touch", n: 2, x: 10, y: 12, store: st.id }).ok, true);
  assert.equal(st.mana, STORE_CAP - plan.cost);
  assert.equal(p.mana, mana);
  run(g, w, w.core.now + 10 * MINUTE);
  // Leaking: about a point in a hundred days.
  const copy = { id: "x", form: "phial", mana: 5 };
  let lost = 0;
  for (let d = 0; d < 300; d++) if (leak(copy)) lost++;
  assert.equal(lost, 3);
  // At the Leaning Stone it fills again, and the ground there thins.
  p.skills.heat = 25;
  [p.x, p.y] = [26, 6];
  p.path = [];
  const before = (region(w).com as any).ground?.stone ?? 80;
  const r = g.engine.exec(w, { type: "draw-store", item: st.id });
  assert.equal(r.ok, true, String(r.error));
  assert.equal(st.mana, STORE_CAP);
  assert.equal((region(w).com as any).ground.stone, before - plan.cost);
  // Drawn down far enough, the ground gives nothing, and workings there grow dear.
  (region(w).com as any).ground.stone = STONE_FLOOR;
  st.mana = 0;
  run(g, w, w.core.now + 2 * HOUR);
  assert.equal(g.engine.exec(w, { type: "draw-store", item: st.id }).error, "the-ground-here-is-drawn-thin");
  assert.equal(castPlan(w, "heat", "touch", 2, 27, 7).why.includes("thin ground"), true);
});

test("darkness, made or natural, is what hides a thief", async () => {
  const { noticeChance } = await import("../src/theft.ts");
  assert.ok(noticeChance(2, true, true) < noticeChance(2, true, false));
});
