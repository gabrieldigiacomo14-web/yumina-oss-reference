import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player, MAP_ID } from "../src/rules.ts";
import { HOLLIN_GATE, HOLT_DEN, HOLT_GATE, HOLT_MAP, holtDay, holtWolf } from "../src/holt.ts";
import { addWolf } from "../src/encounter.ts";
import { TERRAINS } from "../src/data.ts";
import { addEnt } from "../../uwe/src/world.ts";

const DAY = 864000, HOUR = 36000;

/** The player in the Holt, south-west of the den, on a given day of the year and hour. */
function inHolt(seed: number, doy: number, hour: number, evasion = 15) {
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w) as any;
  w.core.now = (360 + doy) * DAY + hour * HOUR;
  w.core.q = [];
  Object.assign(p, { map: HOLT_MAP, x: 17, y: 12, pending: null, act: null, activity: null, path: [] });
  p.skills.evasion = evasion;
  const run = () => {
    let h: string | null = null;
    for (let i = 0; i < 12 && !h; i++) {
      const r = g.engine.advanceTo(w, w.core.now + 600);
      h = r.halt ? r.halt.reason : null;
      if (!p.path?.length && !p.act) break;
    }
    return h;
  };
  return { g, w, p, run };
}
const said = (w: any) => w.log.map((e: any) => (typeof e.d === "string" ? e.d : "")).join(" ");

test("the Holt is a wood on its own map, with paths at both ends and a wolf at its den", () => {
  const w = newWorld(1);
  const m = w.maps[HOLT_MAP] as any;
  assert.ok(m && w.ents["h-path"] && w.ents["h-hollin-path"]);
  const wolf = holtWolf(w);
  assert.ok(wolf && wolf.x === HOLT_DEN[0] && wolf.y === HOLT_DEN[1]);
  // Every open tile of the wood, the den's included, can be walked to from the path.
  const seen = new Set([HOLT_GATE[1] * m.w + HOLT_GATE[0]]);
  const todo = [...seen];
  while (todo.length) {
    const c = todo.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = c + dy * m.w + dx;
      if (!seen.has(n) && TERRAINS[m.tiles[n]].cost > 0) (seen.add(n), todo.push(n));
    }
  }
  const open = m.tiles.filter((t: number) => TERRAINS[t].cost > 0).length;
  assert.equal(seen.size, open, "no pocket of the wood is walled off");
  assert.ok(seen.has(HOLT_DEN[1] * m.w + HOLT_DEN[0]));
});

test("the path takes an hour each way, and only from where it starts", () => {
  const g = createGame();
  const w = newWorld(2);
  const p = player(w) as any;
  w.core.now = 100 * DAY + 9 * HOUR;
  w.core.q = [];
  assert.equal(g.engine.exec(w, { type: "walk", to: "holt" }).ok, false, "not from the smithy");
  [p.x, p.y] = HOLLIN_GATE;
  const t0 = w.core.now;
  assert.equal(g.engine.exec(w, { type: "walk", to: "holt" }).ok, true);
  const r = g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  assert.equal(r.halt?.reason, "arrived");
  assert.equal(p.map, HOLT_MAP);
  assert.deepEqual([p.x, p.y], HOLT_GATE);
  assert.ok(w.core.now - t0 >= HOUR);
  assert.equal(g.engine.exec(w, { type: "walk", to: "holt" }).ok, false, "already here");
  assert.equal(g.engine.exec(w, { type: "walk", to: "hollin" }).ok, true);
  g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  assert.equal(p.map, MAP_ID);
  assert.deepEqual([p.x, p.y], HOLLIN_GATE);
});

test("by day in the full months the wolf shows itself and goes; at night it comes, or is slipped past", () => {
  const day = inHolt(3, 150, 11);
  assert.equal(day.g.engine.exec(day.w, { type: "go", actor: "player", x: 25, y: 3 }).ok, true);
  assert.equal(day.run(), "sign");
  assert.ok(said(day.w).includes("wolf hunts this wood"));
  assert.ok((day.p.facts["sp.grey-wolf"]?.s ?? 0) >= 1);
  day.g.engine.exec(day.w, { type: "go", actor: "player", x: 25, y: 3 });
  day.run();
  assert.equal(day.p.fight ?? null, null, "no fight by day");
  assert.ok(said(day.w).includes("it is gone"));

  // At night: across worlds, a quiet-footed character gets past far more often than a clumsy one.
  const tally = (evasion: number) => {
    let fights = 0, slips = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const n = inHolt(seed, 150, 22, evasion);
      n.g.engine.exec(n.w, { type: "go", actor: "player", x: 25, y: 3 });
      n.run();
      n.g.engine.exec(n.w, { type: "go", actor: "player", x: 25, y: 3 });
      const h = n.run();
      if (h === "fight") fights++;
      else if (said(n.w).includes("it does not come")) slips++;
    }
    return { fights, slips };
  };
  const clumsy = tally(5), quiet = tally(60);
  assert.ok(clumsy.fights > quiet.fights, JSON.stringify({ clumsy, quiet }));
  assert.ok(quiet.slips > clumsy.slips, JSON.stringify({ clumsy, quiet }));
  assert.ok(clumsy.fights >= 25, "most clumsy walkers are caught: " + clumsy.fights);
});

test("a wolf fight can be ended by facing it and giving ground", () => {
  const n = inHolt(7, 150, 22, 0);
  n.g.engine.exec(n.w, { type: "go", actor: "player", x: 25, y: 3 });
  n.run();
  n.g.engine.exec(n.w, { type: "go", actor: "player", x: 25, y: 3 });
  assert.equal(n.run(), "fight");
  assert.ok(said(n.w).includes("low and grey"));
  let turns = 0;
  while (n.p.fight && turns++ < 10) {
    assert.equal(n.g.engine.exec(n.w, { type: "fight", choice: "back" }).ok, true);
    let h = n.run();
    while (n.p.fight && h !== "your-move" && h !== "death" && h !== "fight-ended") h = n.run();
  }
  assert.equal(n.p.fight ?? null, null);
  assert.ok(turns <= 6);
});

test("a dead wolf is news; a year on, another may come down from the hills", () => {
  const w = newWorld(4);
  const h = (w.regions as any)["hollin"]?.holt ?? Object.values(w.regions).find((r: any) => r.holt)!.holt;
  const wolf = holtWolf(w)!;
  wolf.body.dead = true;
  assert.ok(holtDay(w, h, 400, addEnt as any, addWolf as any)!.includes("dead"));
  assert.equal(h.emptySince, 400);
  let back = -1;
  for (let year = 1; year <= 8 && back < 0; year++) {
    const d = 360 * (1 + year) + 300;
    if (holtDay(w, h, d, addEnt as any, addWolf as any)) back = d;
  }
  assert.ok(back > 760, "not before a year is out: " + back);
  assert.ok(holtWolf(w) && holtWolf(w).id !== wolf.id);
});
