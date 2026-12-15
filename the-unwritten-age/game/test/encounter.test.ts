import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { hashState } from "../../uwe/src/hash.ts";

/** Walks the player to the sow's ground and plays a fixed policy. Returns what happened. */
function play(seed: number, policy: (n: number, view: any) => string) {
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w);
  p.x = 24;
  p.y = 14;
  const halts: string[] = [];
  const run = (limit: number) => {
    const r = g.engine.advanceTo(w, w.core.now + limit);
    if (r.halt) halts.push(r.halt.reason);
    return r.halt ? r.halt.reason : null;
  };
  assert.equal(g.engine.exec(w, { type: "go", actor: "player", x: 32, y: 14 }).ok, true);
  assert.equal(run(600), "sign", "the rootings are seen before the sow is");
  assert.equal(p.fight ?? null, null);
  assert.ok(Math.abs(p.x - 33) > 3, "the warning comes outside her charging distance");
  // Going on regardless.
  g.engine.exec(w, { type: "go", actor: "player", x: 32, y: 14 });
  assert.equal(run(600), "fight");
  assert.equal(p.pending, "fight");
  assert.equal(g.engine.exec(w, { type: "rest" }).ok, false, "nothing else can be started in a fight");
  const v0 = g.fightView(w)!;
  assert.equal(v0.guardOdds.length, 5);
  let n = 0;
  while (p.fight && n < 60) {
    const choice = policy(n++, g.fightView(w));
    const r = g.engine.exec(w, { type: "fight", choice });
    assert.equal(r.ok, true, "choice accepted: " + choice + " " + r.error);
    let h = run(400);
    while (p.fight && h !== "your-move" && h !== "death" && h !== "fight-ended") h = run(400);
  }
  return { g, w, p, halts, turns: n };
}

test("signs come first; the fight stops for each choice; backing away ends it", () => {
  const a = play(3, (n) => (n === 0 ? "guard" : "back"));
  assert.equal(a.p.fight ?? null, null);
  assert.ok(a.halts.includes("fight-ended") || a.halts.includes("death"));
  assert.ok(a.turns <= 6, "retreat takes a few seconds, not a war: " + a.turns);
  const text = a.w.log.map((e: any) => (typeof e.d === "string" ? e.d : "")).join(" ");
  assert.ok(text.includes("wallow"));
  assert.ok(text.includes("comes at you"));
  // Same seed and same choices: the same fight, blow for blow.
  const b = play(3, (n) => (n === 0 ? "guard" : "back"));
  assert.equal(hashState(a.w), hashState(b.w));
  // A different choice is a different fight.
  const c = play(3, () => "strike");
  assert.notEqual(hashState(a.w), hashState(c.w));
});

test("across seeds: standing to fight with a knife is far worse than giving ground", () => {
  const tally = (policy: (n: number) => string) => {
    let grave = 0, dead = 0, unhurt = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const r = play(seed, policy);
      const worst = (r.p.body?.wounds ?? []).reduce((m: number, x: any) => Math.max(m, x.severity), 0);
      if (r.p.pending === "dead") dead++;
      else if (worst >= 4) grave++;
      else if (worst === 0) unhurt++;
    }
    return { grave, dead, unhurt };
  };
  const back = tally((n) => (n === 0 ? "guard" : "back"));
  const stand = tally(() => "strike");
  console.log("give ground:", JSON.stringify(back), "stand and strike:", JSON.stringify(stand));
  assert.ok(back.grave + back.dead < stand.grave + stand.dead);
  assert.ok(back.unhurt > 10, "many who give ground at once are never touched: " + back.unhurt);
});

test("wounds bleed after the fight until they are bound", () => {
  // Find a seed where the retreat costs a bleeding wound.
  for (let seed = 1; seed <= 60; seed++) {
    const r = play(seed, (n) => (n === 0 ? "guard" : "back"));
    const body = r.p.body!;
    if (r.p.pending === "dead" || body.bleeding <= 0) continue;
    const blood = body.blood;
    r.g.engine.advanceTo(r.w, r.w.core.now + 15 * 600);
    if (r.p.pending === "dead") continue;
    assert.ok(body.blood < blood, "blood is lost while the wound is open");
    assert.equal(r.g.engine.exec(r.w, { type: "bandage" }).ok, true);
    const after = body.blood;
    const bleeding = body.bleeding;
    assert.ok(bleeding <= 1);
    r.g.engine.advanceTo(r.w, r.w.core.now + 10 * 600);
    assert.ok(after - body.blood <= 10 * bleeding);
    return;
  }
  assert.fail("no seed produced a bleeding wound");
});

test("someone who knows wound-herbs stops a grave wound seeping and shortens its healing", () => {
  const g = createGame();
  const w = newWorld(9);
  const p = player(w) as any;
  g.engine.advanceTo(w, w.core.now + 10);
  const mira = w.ents.mira as any;
  assert.equal(g.engine.exec(w, { type: "treat", npc: "mira" }).ok, false, "nothing to treat yet");
  // A grave wound, self-bound: it still seeps.
  g.fightView(w); // no fight
  p.body = { ...woundedBody(), wounds: [{ zone: "chest", type: "pierce", severity: 4, t: w.core.now }], bleeding: 4, blood: 80 };
  assert.equal(g.engine.exec(w, { type: "bandage" }).ok, true);
  assert.equal(p.body.bleeding, 1);
  g.engine.advanceTo(w, w.core.now + 6 * 600);
  p.x = mira.x + 1; p.y = mira.y; p.path = [];
  const coins = p.coins;
  const r = g.engine.exec(w, { type: "treat", npc: "mira" });
  assert.equal(r.ok, true, String(r.error));
  assert.equal(p.body.bleeding, 0);
  assert.equal(p.coins, coins - 4);
  assert.equal(p.body.wounds[0].tended, true);
  const blood = p.body.blood;
  g.engine.advanceTo(w, w.core.now + 3 * 36000);
  assert.ok(p.body.blood >= blood, "no more blood is lost");
});

function woundedBody() {
  return { id: "player", name: "You", attack: 10, defence: 15, str: 50, agi: 50, wil: 50, vit: 50, size: 100, weapon: { name: "hedge-knife", force: 8, type: "cut", ticks: 12 }, cover: {}, resolve: 55, morale: 0, stamina: 100, pain: 50, defended: 0 };
}
