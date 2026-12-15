// The simulation grammar on local maps: rule set v1 (FND-PHYS).
// Whole numbers only. Runs every ENV_STEP ticks on active cells; a quiet map costs nothing.
import { schedule } from "./engine.ts";
import type { Ctx, Engine } from "./engine.ts";
import type { Env, GridMap, Space } from "./space.ts";
import type { World } from "./world.ts";

export const ENV_STEP = 50; // 5 game seconds
export const BURNING = 1;
export const FROZEN = 2;

export interface FuelProps {
  /** ignition temperature in degrees C */
  ign: number;
  /** moisture at or above which it will not catch */
  damp: number;
  /** fuel consumed per step while burning */
  rate: number;
}

/** Used when fuel has been laid on ground that does not burn by itself (tinder on stone). */
export const DEFAULT_FUEL: FuelProps = { ign: 220, damp: 25, rate: 6 };

export type Verb = "heat" | "chill" | "wet" | "dry" | "gust";

export class Environment {
  space: Space;
  /** fuel behaviour per terrain index; missing = does not burn */
  fuels: (FuelProps | undefined)[];
  /** Called for grammar events: ignited, extinguished, froze, thawed, boiled. */
  onEvent: (w: World, m: GridMap, cell: number, event: string, ctx: Ctx) => void = () => {};
  /** Called once per environment step on a map, after the rules ran. */
  onStep: (w: World, m: GridMap, ctx: Ctx) => void = () => {};

  constructor(engine: Engine, space: Space, fuels: (FuelProps | undefined)[]) {
    this.space = space;
    this.fuels = fuels;
    engine.on("env.step", (w, mapId: string, ctx) => this.stepMap(w, w.maps[mapId] as GridMap, ctx));
  }

  env(m: GridMap): Env {
    if (!m.env) {
      const n = m.w * m.h;
      const e: Env = { temp: new Array(n), moist: new Array(n), fuel: new Array(n), vap: new Array(n), st: new Array(n) };
      for (let i = 0; i < n; i++) {
        const t = this.space.terrains[m.tiles[i]];
        e.temp[i] = m.ambient;
        e.moist[i] = t.liquid ? 100 : 0;
        e.fuel[i] = t.fuel ?? 0;
        e.vap[i] = 0;
        e.st[i] = 0;
      }
      m.env = e;
    }
    return m.env;
  }

  activate(w: World, m: GridMap, cell: number): void {
    const a = m.active;
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid] < cell) lo = mid + 1;
      else hi = mid;
    }
    if (a[lo] !== cell) a.splice(lo, 0, cell);
    if (!m.ticking) {
      m.ticking = true;
      schedule(w, w.core.now + ENV_STEP, "env.step", m.id);
    }
  }

  /** Everything that acts on the world does it through a verb. */
  apply(w: World, m: GridMap, x: number, y: number, verb: Verb, strength: number): void {
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
    const e = this.env(m);
    const i = y * m.w + x;
    const liquid = this.space.terrains[m.tiles[i]].liquid;
    if (verb === "heat") e.temp[i] = Math.min(1500, e.temp[i] + strength);
    else if (verb === "chill") e.temp[i] = Math.max(-60, e.temp[i] - strength);
    else if (verb === "wet") e.moist[i] = Math.min(100, e.moist[i] + strength);
    else if (verb === "dry") {
      if (!liquid) e.moist[i] = Math.max(0, e.moist[i] - strength);
    } else if (verb === "gust") e.vap[i] = Math.max(0, e.vap[i] - strength);
    this.activate(w, m, i);
  }

  private stepMap(w: World, m: GridMap, ctx: Ctx): void {
    const e = this.env(m);
    const W = m.w;
    const H = m.h;
    const terr = this.space.terrains;
    const act = m.active;
    const stepIndex = Math.floor(w.core.now / ENV_STEP);
    const dT = new Map<number, number>();
    const dV = new Map<number, number>();
    const add = (mp: Map<number, number>, c: number, v: number) => mp.set(c, (mp.get(c) ?? 0) + v);
    const isActive = new Set(act);

    // 1. Heat flows between neighbours (computed from the old values, applied afterwards).
    for (const c of act) {
      const x = c % W;
      const y = (c - x) / W;
      const ns = [x + 1 < W ? c + 1 : -1, y + 1 < H ? c + W : -1, x > 0 ? c - 1 : -1, y > 0 ? c - W : -1];
      for (let k = 0; k < 4; k++) {
        const n = ns[k];
        if (n < 0 || terr[m.tiles[n]].opaque) continue;
        if (k >= 2 && isActive.has(n)) continue; // that pair is handled from the other side
        const flow = Math.trunc((e.temp[c] - e.temp[n]) / 8);
        if (flow !== 0) {
          add(dT, c, -flow);
          add(dT, n, flow);
        }
      }
    }
    for (const [c, v] of dT) {
      e.temp[c] += v;
      isActive.add(c);
    }

    // 2. Rules per cell, in ascending cell order.
    const cells = Array.from(isActive).sort((a, b) => a - b);
    const still: number[] = [];
    for (const c of cells) {
      const t = terr[m.tiles[c]];
      const liquid = !!t.liquid;
      // heat.ambient
      const d = e.temp[c] - m.ambient;
      if (d !== 0) e.temp[c] -= Math.abs(d) < 10 ? Math.sign(d) : Math.trunc(d / 10);
      // fire.burn / fire.out
      if (e.st[c] === BURNING) {
        const f = this.fuels[m.tiles[c]];
        e.fuel[c] = Math.max(0, e.fuel[c] - (f ? f.rate : 5));
        e.temp[c] = Math.min(900, e.temp[c] + 160);
        e.vap[c] = Math.min(100, e.vap[c] + 12);
        if (e.fuel[c] === 0 || e.moist[c] >= 60) {
          e.st[c] = 0;
          this.onEvent(w, m, c, "extinguished", ctx);
        }
      } else if (e.st[c] !== FROZEN) {
        // fire.ignite
        const f = this.fuels[m.tiles[c]] ?? DEFAULT_FUEL;
        if (e.fuel[c] > 0 && e.temp[c] >= f.ign && e.moist[c] < f.damp) {
          e.st[c] = BURNING;
          this.onEvent(w, m, c, "ignited", ctx);
        }
      }
      // water.boil
      if (e.moist[c] > 0 && e.temp[c] >= 100) {
        const amount = Math.min(e.moist[c], 5 + Math.floor((e.temp[c] - 100) / 5), liquid ? 20 : 100);
        if (!liquid) e.moist[c] -= amount;
        e.vap[c] = Math.min(100, e.vap[c] + amount);
        e.temp[c] -= amount * 2;
        this.onEvent(w, m, c, "boiled", ctx);
      }
      // water.freeze / water.thaw
      if (e.st[c] === FROZEN) {
        if (e.temp[c] > 0) {
          e.st[c] = 0;
          this.onEvent(w, m, c, "thawed", ctx);
        }
      } else if (e.st[c] === 0 && e.moist[c] >= 20 && e.temp[c] <= 0) {
        e.st[c] = FROZEN;
        this.onEvent(w, m, c, "froze", ctx);
      }
      // water.dry
      if (!liquid && e.moist[c] > 0 && e.st[c] !== FROZEN) {
        if (e.temp[c] > 30) e.moist[c] = Math.max(0, e.moist[c] - 1 - Math.floor((e.temp[c] - 30) / 20));
        else if (e.temp[c] > 5 && stepIndex % 4 === 0) e.moist[c] -= 1;
      }
      // vapour.drift
      if (e.vap[c] > 0) {
        const lost = 2 + Math.floor(e.vap[c] / 10);
        const moved = Math.floor(e.vap[c] / 2);
        e.vap[c] = Math.max(0, e.vap[c] - lost - moved);
        const x = c % W;
        const y = (c - x) / W;
        const nx = x + m.wind[0];
        const ny = y + m.wind[1];
        if ((m.wind[0] !== 0 || m.wind[1] !== 0) && nx >= 0 && ny >= 0 && nx < W && ny < H && !terr[m.tiles[ny * W + nx]].opaque) add(dV, ny * W + nx, moved);
      }
      const drying = !liquid && e.moist[c] > 0 && e.st[c] !== FROZEN && e.temp[c] > 5;
      if (e.st[c] === BURNING || Math.abs(e.temp[c] - m.ambient) > 2 || e.vap[c] > 0 || drying) still.push(c);
    }
    for (const [c, v] of dV) {
      e.vap[c] = Math.min(100, e.vap[c] + v);
      if (still.indexOf(c) < 0) still.push(c);
    }
    still.sort((a, b) => a - b);
    m.active = still;
    this.onStep(w, m, ctx);
    if (still.length) schedule(w, w.core.now + ENV_STEP, "env.step", m.id);
    else m.ticking = false;
  }
}

/** Words for the interface: numbers inside, words outside. */
export function tempWord(t: number): string {
  if (t <= 0) return "freezing";
  if (t < 10) return "cold";
  if (t < 25) return "mild";
  if (t < 40) return "warm";
  if (t < 100) return "hot";
  return "searing";
}
