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

test("a sleeper who does not wake finds the loss in the morning, and is not told who", () => {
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

/** A world in which a quiet theft happened, with the theft recorded. */
function quietTheft(from = 1) {
  for (let seed = from; seed <= from + 400; seed++) {
    const n = night(seed);
    n.run();
    if (n.p.coins < 100 && n.p.pending !== "intruder") return n;
  }
  throw new Error("no quiet thief");
}

test("a lock turns most thieves away and leaves scratches (DEC-0070)", () => {
  let came = 0, turned = 0, robbed = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const n = night(seed);
    n.p.lock = true;
    n.run();
    if (n.p.tried) {
      turned++;
      n.g.engine.handlers["dawn"](n.w, "world", { engine: n.g.engine, halt: () => {} } as any);
      assert.ok(said(n.w).includes("Someone tried it in the night"));
    } else if (n.p.coins < 100) robbed++;
    if (n.p.tried || n.p.coins < 100) came++;
  }
  assert.ok(came > 10, "thieves still come");
  assert.ok(turned > robbed, `most are turned away (${turned} turned, ${robbed} got in)`);
});

test("a quiet theft is recorded; neighbours may have seen; the thief's own house never says", async () => {
  const { sawThief, openTheft } = await import("../src/thefts.ts");
  const n = quietTheft();
  const t = openTheft(n.p, 20)!;
  assert.ok(t && t.by && t.coins === 40);
  const thief = n.w.ents[t.by] as any;
  const folk = Object.values(n.w.ents).filter((e: any) => e.kind === "npc" && e.rel && !e.dead) as any[];
  assert.ok(folk.filter((x) => x.hh === thief.hh).every((x) => !sawThief(n.w, x, t)));
  const seen = folk.filter((x) => sawThief(n.w, x, t)).length;
  assert.ok(seen < folk.length / 2, "most saw nothing");
});

test("accusing: the wrong person resents it; the right one may own to it and pay back", () => {
  let owned = 0;
  for (let from = 1; from < 200 && owned === 0; from += 7) {
    const n = quietTheft(from);
    const t = n.p.thefts.at(-1);
    const thief = n.w.ents[t.by] as any;
    const other = Object.values(n.w.ents).find((e: any) => e.kind === "npc" && e.rel && !e.dead && e.id !== t.by && e.map === n.p.map) as any;
    Object.assign(n.p, { pending: null, activity: null, x: other.x, y: other.y + 1 });
    const r = n.g.engine.exec(n.w, { type: "accuse", npc: other.id });
    assert.ok(r.ok, String(r.error));
    assert.ok(other.mem.some((m: any) => m.deed === "accused-wrongly"));
    n.p.x = thief.x; n.p.y = thief.y + 1; n.p.map = thief.map;
    t.told = t.by;
    const before = n.p.coins;
    assert.ok(n.g.engine.exec(n.w, { type: "accuse", npc: thief.id }).ok);
    assert.ok(thief.mem.some((m: any) => m.deed === "accused"));
    if (t.done) {
      owned++;
      assert.ok(n.p.coins >= before);
      assert.equal(n.g.engine.exec(n.w, { type: "accuse", npc: thief.id }).error, "nothing-to-accuse");
    }
  }
  assert.ok(owned > 0, "some thief owns to it");
});

test("Dorn the smith fits the lock, for its price, once", async () => {
  const { LOCK_PRICE } = await import("../src/thefts.ts");
  const g = createGame();
  const w = newWorld(9);
  const p = player(w) as any;
  const dorn = w.ents.dorn as any;
  p.coins = 100;
  assert.equal(g.engine.exec(w, { type: "fit-lock" }).error, "no-smith-here");
  Object.assign(p, { map: dorn.map, x: dorn.x + 1, y: dorn.y, path: [] });
  assert.ok(g.engine.exec(w, { type: "fit-lock" }).ok);
  assert.equal(p.coins, 100 - LOCK_PRICE);
  assert.equal(p.lock, true);
  assert.equal(g.engine.exec(w, { type: "fit-lock" }).error, "already-locked");
});
