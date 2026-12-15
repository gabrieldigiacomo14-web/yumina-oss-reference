import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { HOUR, MINUTE, DAY } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import type { GridMap } from "../../uwe/src/space.ts";
import { createGame, MAP_ID, newWorld, player } from "../src/rules.ts";
import { describe, makeItem } from "../src/items.ts";
import { factText, journalOf, showOdds, stageOf, TOPICS } from "../src/knowledge.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);
const said = (w: World) => w.log.filter((e) => e.k === "say").map((e) => String(e.d));

test("knowledge: a new character knows a smith's boy's share, and the screen shows no more than that", () => {
  const w = newWorld(1);
  const p = player(w);
  assert.equal(stageOf(p, "mat.iron"), 2);
  assert.equal(stageOf(p, "mat.steel"), 1);
  assert.equal(stageOf(p, "mat.bronze"), 0);
  const bronze = makeItem("b", "knife", 2, ["bronze", "ash"]);
  assert.equal(describe(bronze, stageOf(p, "mat.bronze") >= 2), "plain knife of a yellow metal, sound");
  assert.equal(stageOf(p, "sp.fen-boar"), 0);
  assert.ok(Object.keys(TOPICS).length >= 24, "topics: " + Object.keys(TOPICS).length);
  for (const id in TOPICS) assert.ok(TOPICS[id].text.length >= 2 && factText(id, 1).length > 10, id);
  // Odds as the character can judge them.
  const o = [3, 22, 41, 30, 4];
  assert.ok(showOdds(o, 3).includes("success 30%"));
  assert.equal(showOdds(o, 2), "roughly: goes well 30% · half-way 40% · goes badly 30%");
  assert.equal(showOdds(o, 0), "You cannot tell how it will go.");
  assert.equal(showOdds([0, 5, 15, 60, 20], 1), "You think it should go well.");
  assert.equal(showOdds([30, 45, 15, 10, 0], 0), "You think it will go badly.");
});

test("knowledge by experiment: the same working on different ground teaches the rule, and repeating a trial teaches nothing", () => {
  const g = createGame();
  const w = newWorld(2);
  const p = player(w);
  const m = w.maps[MAP_ID] as GridMap;
  p.x = 12;
  p.y = 11;
  p.manaCap = 400;
  const cast = (x: number, y: number) => {
    p.mana = 400;
    assert.equal(g.engine.exec(w, { type: "cast-ember", x, y }).error, undefined);
    run(g, w, w.core.now + MINUTE);
  };
  cast(12, 12);
  assert.equal(stageOf(p, "law.tendency.wet"), 0, "dry ground alone shows nothing");
  g.env.apply(w, m, 13, 11, "wet", 15);
  cast(13, 11);
  assert.equal(stageOf(p, "law.tendency.wet"), 1);
  g.env.apply(w, m, 13, 12, "wet", 15);
  cast(13, 12);
  assert.equal(stageOf(p, "law.tendency.wet"), 1, "the same condition again is no new evidence");
  cast(11, 11);
  assert.equal(stageOf(p, "law.tendency.wet"), 2, "dry against damp: a comparison");
  g.env.apply(w, m, 11, 12, "wet", 50);
  cast(11, 12);
  assert.equal(stageOf(p, "law.tendency.wet"), 3);
  const j = journalOf(p).find((x) => x.id === "law.tendency.wet")!;
  assert.deepEqual([j.stage, j.how], ["understood", "tested"]);
  assert.ok(j.text.includes("four times on soaked ground"));
  assert.ok(said(w).some((t) => t.startsWith("You note (tested):")));
});

test("knowledge from people and from the Stone: told is marked as told; what is done is marked as tested", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w);
  const mira = w.ents.mira as any;
  mira.path = [];
  p.x = mira.x + 1;
  p.y = mira.y;
  assert.equal(g.engine.exec(w, { type: "ask", npc: "mira", topic: "sow" }).ok, true);
  run(g, w, w.core.now + 3 * MINUTE);
  let j = journalOf(p).find((x) => x.id === "sp.fen-boar")!;
  assert.deepEqual([j.stage, j.how, j.from], ["familiar", "told", "Mira of Withy End"]);
  assert.equal(stageOf(p, "place.wallow"), 2);
  // A stranger is not taught the sky; a friend is.
  p.x = mira.x + 1;
  p.y = mira.y;
  assert.equal(g.engine.exec(w, { type: "ask", npc: "mira", topic: "weather" }).ok, true);
  run(g, w, w.core.now + 3 * MINUTE);
  assert.equal(stageOf(p, "sign.storm"), 0);
  mira.rel.fam = 20;
  mira.path = [];
  p.x = mira.x + 1;
  p.y = mira.y;
  assert.equal(g.engine.exec(w, { type: "ask", npc: "mira", topic: "weather" }).ok, true);
  run(g, w, w.core.now + 3 * MINUTE);
  assert.deepEqual([stageOf(p, "sign.storm"), stageOf(p, "sign.snow"), stageOf(p, "sign.frost")], [2, 2, 2]);
  // The Stone: seeing the terms is one thing, having paid them another.
  p.x = 26;
  p.y = 6;
  p.path = [];
  p.act = null;
  const r = g.engine.exec(w, { type: "ask-stone", form: "bargain" });
  assert.equal(r.ok, true, String(r.error));
  assert.deepEqual([stageOf(p, "law.exchange.price"), stageOf(p, "law.exchange.bargain"), stageOf(p, "place.stone")], [2, 2, 2]);
  assert.equal(g.engine.exec(w, { type: "contract.accept", id: r.result }).ok, true);
  j = journalOf(p).find((x) => x.id === "law.exchange.bargain")!;
  assert.deepEqual([j.stage, j.how], ["understood", "tested"]);
});

test("knowledge by watching: a sign in the sky is only a sight until it has twice come true", () => {
  const g = createGame();
  const w = newWorld(7);
  const p = player(w);
  let first = -1;
  let known = -1;
  for (let day = 1; day <= 500 && known < 0; day++) {
    p.nourish = 100;
    run(g, w, day * DAY + 7 * HOUR);
    const stages = ["storm", "snow", "frost"].map((k) => stageOf(p, "sign." + k));
    if (first < 0 && stages.some((s) => s >= 1)) first = day;
    if (stages.some((s) => s >= 2)) known = day;
  }
  assert.ok(first > 0 && known > first, `noticed on day ${first}, known on day ${known}`);
  const kind = ["storm", "snow", "frost"].find((k) => stageOf(p, "sign." + k) >= 2)!;
  const j = journalOf(p).find((x) => x.id === "sign." + kind)!;
  assert.deepEqual([j.stage, j.how], ["familiar", "seen"]);
  assert.ok(j.text.includes("mean"));
  assert.notEqual(p.pending, "dead");
});

test("knowledge by doing: three pieces at the anvil make the method understood; the boar is known by her signs and then by the fight", () => {
  const g = createGame();
  const w = newWorld(4);
  const p = player(w);
  p.x = 14;
  p.y = 4;
  (w.ents.dorn as any).rel.fam = 10;
  p.skills.smithing = 60;
  w.core.now = 8 * HOUR;
  assert.equal(stageOf(p, "method.forging"), 1);
  let made = 0;
  for (let i = 0; i < 12 && made < 3; i++) {
    p.coins = 100;
    p.fatigue = 0;
    const n = p.items.length;
    assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "quick" }).error, undefined);
    run(g, w, w.core.now + 55 * MINUTE);
    if (p.items.length > n) made++;
  }
  assert.equal(made, 3);
  assert.equal(stageOf(p, "method.forging"), 3);
  assert.equal(stageOf(p, "mat.iron"), 3);
  // The sow: her rootings are seen before she is.
  const g2 = createGame();
  const w2 = newWorld(4);
  const p2 = player(w2);
  p2.x = 26;
  p2.y = 14;
  g2.engine.exec(w2, { type: "go", actor: "player", x: 31, y: 14 });
  g2.engine.advanceTo(w2, w2.core.now + 5 * MINUTE);
  assert.equal(stageOf(p2, "sp.fen-boar"), 1);
  assert.equal(journalOf(p2).find((x) => x.id === "sp.fen-boar")!.how, "seen");
});
