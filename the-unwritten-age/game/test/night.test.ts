import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { BED, nightCandidates } from "../src/night.ts";
import { region } from "../src/market.ts";

const DAY = 864000, HOUR = 36000;
const said = (w: any) => w.log.map((e: any) => (typeof e.d === "string" ? e.d : "")).join(" ");

/** The player asleep on the cot with coin, on day 20 at three in the morning; every household on the map short of bread if `want`. */
function night(seed: number, want = true, evasion = 15) {
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w) as any;
  const com = region(w).com as any;
  if (want) for (const h of com.hh) h.hu = true;
  w.core.now = 20 * DAY + 3 * HOUR;
  w.core.q = [];
  Object.assign(p, { x: BED[0], y: BED[1], coins: 100, pending: null, act: null, path: [], activity: { kind: "rest", parts: 16, done: 0 } });
  p.inv.bread = 2;
  p.skills.evasion = evasion;
  const halts: string[] = [];
  const ctx = { engine: g.engine, halt: (r: string) => halts.push(r) } as any;
  const run = () => g.engine.handlers["region.day"](w, "world", ctx);
  return { g, w, p, com, halts, run };
}

test("only want sends anyone to a door at night, and the scrupulous stay home even then", () => {
  const a = night(1, false);
  assert.equal(nightCandidates(a.w, "hollin-east").length, 0, "no one comes when no household is short");
  const b = night(1, true);
  const c = nightCandidates(b.w, "hollin-east");
  assert.ok(c.length > 0);
  assert.ok(c.every((x) => x.per1000 <= 30));
  // Over a year of nights with no want, nothing is ever taken.
  let taken = 0;
  for (let d = 0; d < 360; d++) {
    const n = night(2, false);
    n.w.core.now = (20 + d) * DAY + 3 * HOUR;
    n.run();
    if (n.p.coins < 100) taken++;
  }
  assert.equal(taken, 0);
});

test("a sleeper who does not wake finds the loss in the morning, and is never told who", () => {
  let found = false;
  for (let seed = 1; seed <= 400 && !found; seed++) {
    const n = night(seed);
    n.run();
    if (n.p.coins === 100 || n.p.pending === "intruder") continue;
    found = true;
    assert.equal(n.p.coins, 60);
    assert.equal(n.p.inv.bread, 0);
    n.g.engine.handlers["dawn"](n.w, "world", { engine: n.g.engine, halt: () => {} } as any);
    assert.ok(said(n.w).includes("Someone was in the room while you slept"));
    assert.equal(n.p.robbed, null);
  }
  assert.ok(found, "some world has a quiet thief");
});

/** A world where the sleeper wakes to someone in the room. */
function woken(from = 1, evasion = 60) {
  for (let seed = from; seed < from + 400; seed++) {
    const n = night(seed, true, evasion);
    n.run();
    if (n.p.pending === "intruder") return n;
  }
  throw new Error("no one woke");
}

test("woken: they can be talked round, let go, or shouted out; each is remembered", () => {
  const a = woken(1);
  assert.deepEqual(a.halts, ["intruder"]);
  assert.equal(a.p.coins, 60);
  const thief = a.w.ents[a.p.intruder.id] as any;
  assert.equal(a.g.engine.exec(a.w, { type: "intruder", choice: "let-go" }).ok, true);
  assert.equal(a.p.coins, 60, "let go with it");
  assert.equal(a.p.pending, null);
  assert.ok(thief.mem.some((m: any) => m.deed === "spared"));
  assert.ok(!thief.held && !thief.intruding);

  const b = woken(1);
  b.g.engine.exec(b.w, { type: "intruder", choice: "shout" });
  assert.ok(Object.values(b.w.ents).some((e: any) => e.mem?.some((m: any) => m.deed === "named-thief")), "the thief remembers being named");
  assert.ok(b.com.chron.some((e: any) => e.text.includes("seen running from the newcomer's door")));

  // Talking: a persuasive character gets it back more often than a tongue-tied one.
  const back = (pers: number) => {
    let n = 0;
    for (let s = 1; s <= 30; s++) {
      const x = woken(s * 7);
      x.p.skills.persuasion = pers;
      x.g.engine.exec(x.w, { type: "intruder", choice: "talk" });
      if (x.p.coins === 100) n++;
    }
    return n;
  };
  const tongueTied = back(0), persuasive = back(70);
  assert.ok(persuasive > tongueTied, `${persuasive} vs ${tongueTied}`);
});

test("taking hold of them is a fight with someone who wants to get away; it can be talked down", () => {
  const a = woken(3);
  assert.equal(a.g.engine.exec(a.w, { type: "intruder", choice: "seize" }).ok, true);
  assert.ok(a.p.fight);
  const v = a.g.fightView(a.w)!;
  assert.ok(v.options.includes("talk"));
  a.p.skills.persuasion = 80;
  let turns = 0;
  while (a.p.fight && turns++ < 30) {
    assert.equal(a.g.engine.exec(a.w, { type: "fight", choice: "talk" }).ok, true);
    let h: string | null = null;
    while (a.p.fight && h !== "your-move" && h !== "death" && h !== "fight-ended") {
      const r = a.g.engine.advanceTo(a.w, a.w.core.now + 400);
      h = r.halt ? r.halt.reason : null;
    }
  }
  assert.equal(a.p.fight ?? null, null);
  assert.equal(a.p.intruder, null, "the night is over one way or another");
  assert.equal(a.p.pending === "intruder", false);
});

test("a beast cannot be talked to", () => {
  const g = createGame();
  const w = newWorld(1);
  const p = player(w) as any;
  p.fight = { foe: "sow", first: false, backing: -1 };
  p.pending = "fight";
  assert.equal(g.engine.exec(w, { type: "fight", choice: "talk" }).error, "a-beast-does-not-listen");
});
