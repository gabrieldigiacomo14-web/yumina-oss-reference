import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { region } from "../src/market.ts";
import { stageOf } from "../src/knowledge.ts";
import { hall, songKept } from "../src/sunkhall.ts";
import { openKinds } from "../src/carriers.ts";
import { holderOf } from "../src/offices.ts";

function setup(seed: number) {
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w) as any;
  p.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
  p.worn.push("tc");
  g.engine.advanceTo(w, w.core.now + 10);
  const stand = (id: string) => {
    const n = w.ents[id] as any;
    n.path = [];
    [p.x, p.y, p.path, p.act, p.activity, p.pending] = [n.x + 1, n.y, [], null, null, null];
    return n;
  };
  const until = (reason: string, span: number) => {
    let h = g.engine.advanceTo(w, w.core.now + span).halt?.reason;
    for (let i = 0; i < 50 && h !== reason; i++) h = g.engine.advanceTo(w, w.core.now + span).halt?.reason;
    return h;
  };
  return { g, w, p, stand, until };
}

test("the song, the Trace and the door: the whole way into the drowned hall, and what it costs with the fen families", () => {
  const { g, w, p, stand, until } = setup(3);
  const mira = stand("mira");
  mira.rel.aff = 30;
  assert.equal(g.engine.exec(w, { type: "ask", npc: "mira", topic: "song" }).ok, true);
  assert.equal(stageOf(p, "hist.keeper"), 2);
  assert.equal(stageOf(p, "hist.way"), 1);
  // A still night at the fen's edge: calling her name brings the Trace.
  let night = 0;
  for (let d = 1; d < 30 && stageOf(p, "hist.terms") < 2; d++) {
    advanceExactly(g.engine, w, d * DAY + 23 * HOUR);
    [p.x, p.y, p.path, p.act, p.activity, p.pending] = [28, 32, [], null, null, null];
    p.fatigue = 0;
    advanceExactly(g.engine, w, w.core.now + HOUR);
    night = d;
  }
  assert.equal(stageOf(p, "hist.terms"), 2, "the Trace was seen within a month of nights");
  assert.equal(stageOf(p, "hist.way"), 2);
  // By day, with a full store, to the door.
  advanceExactly(g.engine, w, (night + 1) * DAY + 9 * HOUR);
  [p.x, p.y, p.path, p.act, p.activity, p.pending] = [28, 32, [], null, null, null];
  assert.equal(g.engine.exec(w, { type: "hall", way: "door" }).ok, false, "no full store yet");
  p.items.push({ id: "ph", form: "phial", mats: ["glass"], q: 2, cond: 100, max: 100, mana: 10 });
  const r = g.engine.exec(w, { type: "hall", way: "door" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(until("hall", 2 * HOUR), "hall");
  assert.ok(hall(w)!.opened !== undefined, "the hall is open");
  assert.equal(stageOf(p, "hist.closing"), 2, "the book on the desk");
  assert.equal(p.items.filter((i: any) => i.form === "phial" && i.mana === 10).length, 2, "two Levy stores taken");
  assert.ok(mira.mem.some((m: any) => m.deed === "dug-hall"), "Mira knows, and minds");
  assert.ok(region(w).com!.chron.some((e) => e.text.includes("hall has been opened")));
});

test("the Charter Roll is read with the reeve's trust, and burns with the moot-hall", () => {
  const { g, w, p, stand } = setup(6);
  const reeve = holderOf(w, "reeve") as any;
  assert.ok(reeve);
  stand(reeve.id);
  reeve.rel.trust = 0;
  g.engine.exec(w, { type: "ask", npc: reeve.id, topic: "charter" });
  assert.equal(stageOf(p, "hist.hall"), 0);
  advanceExactly(g.engine, w, w.core.now + HOUR);
  stand(reeve.id);
  reeve.rel.trust = 20;
  assert.equal(g.engine.exec(w, { type: "ask", npc: reeve.id, topic: "charter" }).ok, true);
  assert.equal(stageOf(p, "hist.hall"), 2);
  assert.equal(p.facts["hist.hall"].from, "the Hollin Charter Roll");
  hall(w)!.roll = false;
  assert.ok(!openKinds(w, "hist.hall").includes("text"), "with the Roll burned, the text route is closed");
});

test("the song dies with the last who keep it, and the other way in differs between worlds", () => {
  const w = newWorld(4);
  assert.ok(songKept(w));
  (w.ents.mira as any).dead = true;
  for (const h of region(w).com!.hh) if (h.pl === "withy" && h.pe === "oshen") h.m = [];
  assert.equal(songKept(w), false);
  assert.deepEqual(openKinds(w, "hist.hall").sort(), ["experiment", "text"]);
  const sides = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => hall(newWorld(s))!.side));
  assert.ok(sides.size >= 2, [...sides].join(","));
});

test("seen going out to the hall, the player is named under the Charter's ban and the stall shuts to them", () => {
  const { g, w, p, until } = setup(6);
  advanceExactly(g.engine, w, DAY + 9 * HOUR);
  p.facts["hist.way"] = { s: 2, how: "seen", t: w.core.now };
  p.facts["hist.terms"] = { s: 2, how: "seen", t: w.core.now };
  p.items.push({ id: "ph", form: "phial", mats: ["glass"], q: 2, cond: 100, max: 100, mana: 10 });
  [p.x, p.y, p.path, p.act, p.activity, p.pending] = [28, 32, [], null, null, null];
  const wit = w.ents.wynn as any;
  [wit.x, wit.y, wit.path] = [27, 31, []];
  assert.equal(g.engine.exec(w, { type: "hall", way: "door" }).ok, true);
  assert.equal(until("hall", 2 * HOUR), "hall");
  const reeve = holderOf(w, "reeve");
  if (reeve) {
    assert.ok(region(w).com!.chron.some((e) => e.text.includes("Charter's ban")));
    assert.ok(((holderOf(w, "stall") as any)?.refuses ?? Infinity) > w.core.now + 20 * DAY);
  }
  assert.ok(wit.mem.some((m: any) => m.deed === "dug-hall"));
});
