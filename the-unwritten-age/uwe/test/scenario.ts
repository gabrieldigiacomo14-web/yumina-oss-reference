// A neutral test world used by the tests and by experiment TE-11:
// one local map with a player and wandering NPCs, fire and water,
// twelve regions on a daily cadence and a monthly global event.
import { Engine, recurring, schedule } from "../src/engine.ts";
import type { Ctx, Recorded } from "../src/engine.ts";
import { Environment } from "../src/env.ts";
import { installEffects } from "../src/effects.ts";
import { Contracts } from "../src/contracts.ts";
import { DIRS, Space } from "../src/space.ts";
import type { Actor, GridMap, Terrain } from "../src/space.ts";
import { worldDraw } from "../src/resolve.ts";
import { addEnt, createWorld, DAY, logEvent, MONTH } from "../src/world.ts";
import type { World } from "../src/world.ts";

export const TERRAINS: Terrain[] = [
  { name: "grass", cost: 7, fuel: 30 },
  { name: "wall", cost: 0, opaque: true },
  { name: "water", cost: 0, liquid: true },
  { name: "floor", cost: 6, fuel: 60 },
  { name: "road", cost: 5 },
];
const FUELS = [{ ign: 220, damp: 25, rate: 6 }, undefined, undefined, { ign: 300, damp: 30, rate: 3 }, undefined];

export interface Region {
  id: string;
  pop: number;
  food: number;
  price: number;
  unrest: number;
}

export interface Sim {
  engine: Engine;
  space: Space;
  env: Environment;
  contracts: Contracts;
}

export function buildSim(): Sim {
  const engine = new Engine();
  const space = new Space(engine, TERRAINS);
  const env = new Environment(engine, space, FUELS);
  const contracts = new Contracts(engine);
  installEffects(engine);

  // NPCs: when ready, wait a little or take a step. The choice is a keyed draw.
  space.onReady = (w, a, ctx) => {
    if (a.kind === "player") return;
    const n = ((a.n as number) ?? 0) + 1;
    a.n = n;
    const r = worldDraw(w, 10, "npc", a.id, n);
    if (r < 8) {
      const [dx, dy] = DIRS[r];
      if (space.canStep(w, a, dx, dy) === null) {
        space.step(w, a, dx, dy);
        return;
      }
    }
    space.begin(w, a, "wait", 10 + worldDraw(w, 40, "npc-wait", a.id, n));
  };

  // Danger assist: stop the clock when fire starts within 4 tiles of the player.
  env.onEvent = (w, m, cell, event, ctx) => {
    if (event !== "ignited") return;
    logEvent(w, "ignited", cell);
    const p = w.ents.player as Actor | undefined;
    if (p && p.map === m.id && Math.abs((cell % m.w) - p.x) <= 4 && Math.abs(Math.floor(cell / m.w) - p.y) <= 4 && !w.core.attempts["seen-fire"]) {
      w.core.attempts["seen-fire"] = [0, 1];
      ctx.halt("danger", { kind: "fire", cell });
    }
  };

  engine.command("ignite", {
    validate: (w, c) => (w.maps[c.map] ? null : "no-map"),
    apply: (w, c) => env.apply(w, w.maps[c.map] as GridMap, c.x, c.y, "heat", 700),
  });
  engine.command("douse", {
    validate: (w, c) => (w.maps[c.map] ? null : "no-map"),
    apply: (w, c) => env.apply(w, w.maps[c.map] as GridMap, c.x, c.y, "wet", 80),
  });

  // Regional tier: one event per region per game day.
  recurring(engine, "region.day", DAY, (w, id: string, day) => {
    const r = w.regions[id] as Region;
    const season = Math.floor((day % 360) / 90);
    const weather = worldDraw(w, 100, "weather", id, day);
    const harvest = season === 2 ? Math.floor((r.pop * (60 + weather)) / 20) : 0;
    r.food = Math.max(0, r.food + harvest - r.pop);
    const need = r.pop * 90;
    r.price = Math.max(20, Math.min(1000, Math.floor((100 * need) / Math.max(1, r.food))));
    r.unrest = Math.max(0, Math.min(100, r.unrest + (r.price > 300 ? 2 : -1)));
    if (r.food === 0) r.pop = Math.max(10, r.pop - Math.ceil(r.pop / 200));
    else if (day % 30 === 0) r.pop += Math.floor(r.pop / 400) + 1;
  });

  // Global tier: one event per game month. Food moves from the cheapest to the dearest region.
  recurring(engine, "world.month", MONTH, (w, _id, month) => {
    const rs = Object.values(w.regions) as Region[];
    rs.sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
    const from = rs[0];
    const to = rs[rs.length - 1];
    const amount = Math.floor(from.food / 10);
    from.food -= amount;
    to.food += amount;
    if (month % 12 === 0) logEvent(w, "year", { month, trade: amount });
  });

  return { engine, space, env, contracts };
}

export function buildWorld(seed: number, npcs: number = 20, regions: number = 12): World {
  const w = createWorld(seed);
  const W = 48;
  const H = 32;
  const tiles: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let t = 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) t = 1;
      else if (y === 16 && x > 4 && x < 40) t = 4;
      else if (x > 30 && x < 36 && y > 20 && y < 27) t = 2;
      else if (x > 8 && x < 16 && y > 4 && y < 11) t = x === 9 || x === 15 || y === 5 || y === 10 ? (x === 12 && y === 10 ? 3 : 1) : 3;
      tiles.push(t);
    }
  }
  const map: GridMap = { id: "m1", w: W, h: H, tiles, ambient: 15, wind: [1, 0], active: [] };
  w.maps.m1 = map;
  addEnt(w, "player", { map: "m1", x: 20, y: 16 }, "player");
  for (let i = 0; i < npcs; i++) {
    const a = addEnt(w, "npc", { map: "m1", x: 3 + ((i * 7) % 40), y: 13 + (i % 3) * 2 + (i % 2) }) as Actor;
    schedule(w, 1 + i, "npc.start", a.id);
  }
  for (let i = 0; i < regions; i++) {
    const id = "r" + i;
    w.regions[id] = { id, pop: 800 + i * 350, food: (800 + i * 350) * 200, price: 100, unrest: 0 } as Region;
    schedule(w, DAY, "region.day", id);
  }
  schedule(w, MONTH, "world.month", "world");
  return w;
}

/** NPCs take their first decision through the same path as every later one. */
export function installStart(sim: Sim): void {
  sim.engine.on("npc.start", (w: World, id: string, ctx: Ctx) => sim.space.next(w, w.ents[id] as Actor, ctx));
}

export function makeSim(): Sim {
  const sim = buildSim();
  installStart(sim);
  return sim;
}

/** A deterministic pseudo-random source for building test scripts (not used inside the simulation). */
export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Plays a "live" session: time advances in uneven frame-sized slices, the player
 * issues commands at arbitrary moments, halts stop the clock. Returns the recording.
 */
export function playLive(sim: Sim, w: World, seed: number, gameTicks: number): Recorded[] {
  const rnd = lcg(seed);
  const script: Recorded[] = [];
  const end = w.core.now + gameTicks;
  const issue = (cmd: any) => {
    script.push([w.core.now, w.core.done, cmd]);
    sim.engine.exec(w, cmd);
  };
  while (w.core.now < end) {
    const dt = 1 + Math.floor(rnd() * 5); // 1..5 ticks per frame: uneven frames
    const r = sim.engine.advanceTo(w, Math.min(end, w.core.now + dt));
    const x = rnd();
    if (r.halt) issue({ type: "go", actor: "player", x: 4 + Math.floor(rnd() * 40), y: 12 + Math.floor(rnd() * 8) });
    else if (x < 0.02) issue({ type: "go", actor: "player", x: 2 + Math.floor(rnd() * 44), y: 2 + Math.floor(rnd() * 28) });
    else if (x < 0.05) issue({ type: "move", actor: "player", dx: Math.floor(rnd() * 3) - 1, dy: Math.floor(rnd() * 3) - 1 });
    else if (x < 0.055) issue({ type: "ignite", map: "m1", x: 2 + Math.floor(rnd() * 44), y: 2 + Math.floor(rnd() * 28) });
    else if (x < 0.058) issue({ type: "douse", map: "m1", x: 2 + Math.floor(rnd() * 44), y: 2 + Math.floor(rnd() * 28) });
  }
  return script;
}
