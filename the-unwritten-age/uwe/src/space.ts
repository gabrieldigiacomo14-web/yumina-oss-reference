// Local maps: a tile grid, actors that move tile to tile with durations
// (DEC-0006), and path finding. Positions are whole numbers; the screen
// interpolates a move between its start and end time.
import { schedule } from "./engine.ts";
import type { Ctx, Engine } from "./engine.ts";
import type { Ent, World } from "./world.ts";

export interface Terrain {
  name: string;
  /** Ticks to enter one tile at a walk; 0 = impassable. */
  cost: number;
  /** Blocks sight and light. */
  opaque?: boolean;
  /** Starting fuel of the ground (0-100). */
  fuel?: number;
  /** Material id for the simulation grammar. */
  material?: string;
  /** Standing water: impassable unless frozen. */
  liquid?: boolean;
}

export interface GridMap {
  id: string;
  w: number;
  h: number;
  /** terrain index per cell, row by row */
  tiles: number[];
  /** ambient temperature in degrees C */
  ambient: number;
  /** wind as a step per environment update: [dx, dy], each -1..1 */
  wind: [number, number];
  /** environment quantities, present once the map has been touched */
  env?: Env;
  /** sorted list of active cell indices */
  active: number[];
  /** true while an environment event is scheduled */
  ticking?: boolean;
}

export interface Env {
  temp: number[];
  moist: number[];
  fuel: number[];
  vap: number[];
  /** 1 when burning, 2 when frozen, else 0 */
  st: number[];
}

/** The action an actor is carrying out. */
export interface Act {
  k: string;
  t0: number;
  t1: number;
  /** for a move: where the actor came from */
  fx?: number;
  fy?: number;
  [k: string]: unknown;
}

export interface Actor extends Ent {
  map: string;
  x: number;
  y: number;
  act?: Act | null;
  /** remaining steps of a planned route, as cell indices */
  path?: number[];
  /** multiplier for move duration in percent (100 = normal) */
  pace?: number;
  /** crosses open water as a swimmer (an Oshen, say) */
  swims?: boolean;
}

export const DIRS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];

export class Space {
  terrains: Terrain[];
  /** Called when an actor has finished an action and has nothing planned. */
  onReady: (w: World, a: Actor, ctx: Ctx) => void = () => {};
  /** Called after an actor enters a tile. */
  onEnter: (w: World, a: Actor, ctx: Ctx) => void = () => {};

  constructor(engine: Engine, terrains: Terrain[]) {
    this.terrains = terrains;
    engine.on("act.done", (w, id: string, ctx) => this.actDone(w, id, ctx));
    engine.command("move", {
      validate: (w, c) => this.canStep(w, w.ents[c.actor] as Actor, c.dx, c.dy),
      apply: (w, c) => this.step(w, w.ents[c.actor] as Actor, c.dx, c.dy),
    });
    engine.command("go", {
      validate: (w, c) => {
        const a = w.ents[c.actor] as Actor;
        if (!a) return "no-actor";
        const m = w.maps[a.map] as GridMap;
        if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return "out-of-map";
        return null;
      },
      apply: (w, c, ctx) => {
        const a = w.ents[c.actor] as Actor;
        const p = this.findPath(w, a.map, a.x, a.y, c.x, c.y, 4000, !!a.swims);
        a.path = p ?? [];
        if (!a.act) this.next(w, a, ctx);
        return { steps: a.path.length + (a.act ? 1 : 0), found: p !== null };
      },
    });
    engine.command("stop", {
      validate: (w, c) => (w.ents[c.actor] ? null : "no-actor"),
      apply: (w, c) => {
        (w.ents[c.actor] as Actor).path = [];
      },
    });
  }

  map(w: World, id: string): GridMap {
    return w.maps[id] as GridMap;
  }

  terrainAt(m: GridMap, x: number, y: number): Terrain {
    return this.terrains[m.tiles[y * m.w + x]];
  }

  /** Ticks to enter a tile at a walk; 0 = impassable. Frozen water can be crossed; a swimmer crosses open water at about walking pace. */
  cost(m: GridMap, x: number, y: number, swims: boolean = false): number {
    const t = this.terrains[m.tiles[y * m.w + x]];
    if (t.liquid) return m.env && m.env.st[y * m.w + x] === 2 ? 10 : swims ? SWIM_COST : 0;
    return t.cost;
  }

  occupant(w: World, mapId: string, x: number, y: number): Actor | null {
    for (const id in w.ents) {
      const e = w.ents[id] as Actor;
      if (e.map === mapId && e.x === x && e.y === y && e.solid !== false) return e;
    }
    return null;
  }

  canStep(w: World, a: Actor | undefined, dx: number, dy: number): string | null {
    if (!a) return "no-actor";
    if (a.act) return "busy";
    if (dx < -1 || dx > 1 || dy < -1 || dy > 1 || (dx === 0 && dy === 0)) return "bad-direction";
    const m = this.map(w, a.map);
    const x = a.x + dx;
    const y = a.y + dy;
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return "edge";
    const sw = !!a.swims;
    if (this.cost(m, x, y, sw) === 0) return "blocked";
    if (dx !== 0 && dy !== 0 && (this.cost(m, a.x + dx, a.y, sw) === 0 || this.cost(m, a.x, a.y + dy, sw) === 0)) return "corner";
    if (this.occupant(w, a.map, x, y)) return "occupied";
    return null;
  }

  /** Duration in ticks of a step into (x, y). Diagonals take 7/5 as long. */
  stepTicks(w: World, a: Actor, x: number, y: number, diagonal: boolean): number {
    const m = this.map(w, a.map);
    let t = this.cost(m, x, y, !!a.swims);
    if (m.env && m.env.st[y * m.w + x] === 2) t += 3; // ice: careful footing
    t = Math.floor((t * (a.pace ?? 100)) / 100);
    if (diagonal) t = Math.floor((t * 7) / 5);
    return Math.max(1, t);
  }

  /** Start a step. The actor occupies the new tile at once; the screen slides it over [t0, t1]. */
  step(w: World, a: Actor, dx: number, dy: number): Act {
    const x = a.x + dx;
    const y = a.y + dy;
    const t1 = w.core.now + this.stepTicks(w, a, x, y, dx !== 0 && dy !== 0);
    const act: Act = { k: "move", t0: w.core.now, t1, fx: a.x, fy: a.y };
    a.x = x;
    a.y = y;
    a.act = act;
    schedule(w, t1, "act.done", a.id);
    return act;
  }

  /** Begin any timed action. `act.done` fires at its end. */
  begin(w: World, a: Actor, k: string, ticks: number, extra?: Record<string, unknown>): Act {
    const act: Act = { ...extra, k, t0: w.core.now, t1: w.core.now + Math.max(1, ticks) };
    a.act = act;
    schedule(w, act.t1, "act.done", a.id);
    return act;
  }

  private actDone(w: World, id: string, ctx: Ctx): void {
    const a = w.ents[id] as Actor | undefined;
    if (!a || !a.act || a.act.t1 !== w.core.now) return; // the action was replaced or the actor is gone
    const was = a.act;
    a.act = null;
    if (was.k === "move") this.onEnter(w, a, ctx);
    if (!a.act) this.next(w, a, ctx);
  }

  /** Continue a planned route, or report that the actor is ready. */
  next(w: World, a: Actor, ctx: Ctx): void {
    if (a.path && a.path.length) {
      const m = this.map(w, a.map);
      const c = a.path[0];
      const dx = (c % m.w) - a.x;
      const dy = Math.floor(c / m.w) - a.y;
      if (this.canStep(w, a, dx, dy) === null) {
        a.path.shift();
        this.step(w, a, dx, dy);
        return;
      }
      a.path = []; // the way is blocked: give control back
    }
    this.onReady(w, a, ctx);
  }

  /**
   * A* on the grid. Returns cell indices after the start, or null when there is no way.
   * A tile someone stands on is not a wall but a wait: it costs OCCUPIED extra, so a route goes
   * round a person when there is room and through the doorway they block when there is not
   * (the walker then waits at it). A goal shut off by walls alone is the only failure.
   */
  findPath(w: World, mapId: string, sx: number, sy: number, tx: number, ty: number, limit: number = 4000, swims: boolean = false): number[] | null {
    const m = this.map(w, mapId);
    const W = m.w;
    const start = sy * W + sx;
    const goal = ty * W + tx;
    if (start === goal) return [];
    if (this.cost(m, tx, ty, swims) === 0) return null;
    const taken = new Set<number>();
    for (const id in w.ents) {
      const e = w.ents[id] as Actor;
      if (e.map === mapId && e.solid !== false) taken.add(e.y * W + e.x);
    }
    taken.delete(start);
    taken.delete(goal);
    const g = new Map<number, number>([[start, 0]]);
    const from = new Map<number, number>();
    const closed = new Set<number>();
    const heap = new MinHeap();
    heap.push(0, 0, start);
    let order = 1;
    let seen = 0;
    while (heap.size && seen < limit) {
      const cur = heap.pop();
      if (closed.has(cur)) continue;
      closed.add(cur);
      seen++;
      if (cur === goal) {
        const out: number[] = [];
        for (let c = goal; c !== start; c = from.get(c) as number) out.push(c);
        return out.reverse();
      }
      const cx = cur % W;
      const cy = Math.floor(cur / W);
      for (const [dx, dy] of DIRS) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= W || y >= m.h) continue;
        const n = y * W + x;
        const cost = this.cost(m, x, y, swims);
        if (cost === 0 || closed.has(n)) continue;
        if (dx !== 0 && dy !== 0 && (this.cost(m, cx + dx, cy, swims) === 0 || this.cost(m, cx, cy + dy, swims) === 0)) continue;
        const ng = (g.get(cur) as number) + (dx !== 0 && dy !== 0 ? Math.floor((cost * 7) / 5) : cost) + (taken.has(n) ? OCCUPIED : 0);
        if (g.has(n) && (g.get(n) as number) <= ng) continue;
        g.set(n, ng);
        from.set(n, cur);
        const hx = Math.abs(tx - x);
        const hy = Math.abs(ty - y);
        heap.push(ng + 5 * Math.max(hx, hy) + 2 * Math.min(hx, hy), order++, n);
      }
    }
    return null;
  }
}

/** Ticks for a swimmer to cross a tile of open water: a little slower than grass. */
export const SWIM_COST = 8;

/** Extra route cost of a tile someone is standing on: about four steps' worth. */
export const OCCUPIED = 25;

/** A binary heap ordered by (priority, insertion order): deterministic ties. */
class MinHeap {
  private f: number[] = [];
  private o: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.v.length;
  }
  private less(a: number, b: number): boolean {
    return this.f[a] < this.f[b] || (this.f[a] === this.f[b] && this.o[a] < this.o[b]);
  }
  private swap(a: number, b: number): void {
    [this.f[a], this.f[b]] = [this.f[b], this.f[a]];
    [this.o[a], this.o[b]] = [this.o[b], this.o[a]];
    [this.v[a], this.v[b]] = [this.v[b], this.v[a]];
  }
  push(f: number, o: number, v: number): void {
    this.f.push(f);
    this.o.push(o);
    this.v.push(v);
    let i = this.v.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.v[0];
    const last = this.v.length - 1;
    this.swap(0, last);
    this.f.pop();
    this.o.pop();
    this.v.pop();
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let s = i;
      if (l < this.v.length && this.less(l, s)) s = l;
      if (r < this.v.length && this.less(r, s)) s = r;
      if (s === i) break;
      this.swap(i, s);
      i = s;
    }
    return top;
  }
}

/** Where to draw an actor at time `t` (fractions of a tile), for smooth movement. */
export function drawPos(a: Actor, t: number): [number, number] {
  const act = a.act;
  if (act && act.k === "move" && t < act.t1) {
    const f = Math.max(0, Math.min(1, (t - act.t0) / (act.t1 - act.t0)));
    return [(act.fx as number) + (a.x - (act.fx as number)) * f, (act.fy as number) + (a.y - (act.fy as number)) * f];
  }
  return [a.x, a.y];
}
