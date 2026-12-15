// Light (04-systems/magic.md §2, DEC-0044): a working of Light leaves a cell lit or dimmed for a
// while. Darkness is the night's, less what is lit, more what is dimmed. What darkness does is
// decided where it matters (who sees a thief, theft.ts); nothing else needs to know how it came.
import { calendar } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import type { GridMap } from "../../uwe/src/space.ts";

type Lit = GridMap & { lit?: Record<number, number>; dimmed?: Record<number, number> };

export function isNight(w: World): boolean {
  return ["evening", "night"].includes(calendar(w.core.now).slot);
}

/** Leave a cell lit or dimmed until a tick. A later working replaces an earlier one of the other kind. */
export function setLight(m: GridMap, cell: number, verb: "light" | "dim", until: number): void {
  const g = m as Lit;
  const mine = verb === "light" ? (g.lit ??= {}) : (g.dimmed ??= {});
  const other = verb === "light" ? g.dimmed : g.lit;
  mine[cell] = Math.max(mine[cell] ?? 0, until);
  if (other) delete other[cell];
}

/** Whether a place is dark now: night unless lit, or dimmed at any hour. */
export function darkAt(w: World, m: GridMap, x: number, y: number): boolean {
  const g = m as Lit;
  const cell = y * m.w + x;
  if ((g.dimmed?.[cell] ?? 0) > w.core.now) return true;
  if ((g.lit?.[cell] ?? 0) > w.core.now) return false;
  return isNight(w);
}

/** Forget workings that have run out, so the save does not grow. */
export function pruneLight(w: World, m: GridMap): void {
  const g = m as Lit;
  for (const t of [g.lit, g.dimmed]) if (t) for (const k of Object.keys(t)) if (t[k as any] <= w.core.now) delete t[k as any];
}

// ----- stores (items-materials-crafting.md §7) -----

/** A sealed glass phial holds this much mana. */
export const STORE_CAP = 10;
/** Leaks about 3% of what it can hold a month: a point every hundred days. */
export const LEAK_DAYS = 100;

export interface StoreItem {
  id: string;
  form: string;
  mana?: number;
  /** accumulated leakage toward the next point lost */
  lk?: number;
}

/** One day of leaking for a store. Returns true if a point was lost. */
export function leak(it: StoreItem): boolean {
  if (!it.mana) return false;
  it.lk = (it.lk ?? 0) + 1;
  if (it.lk < LEAK_DAYS) return false;
  it.lk = 0;
  it.mana--;
  return true;
}

/** Rich ground at a Threshold: what is left to draw, and how fast it comes back. */
export const STONE_GROUND = 80;
/** The ground no longer gives once it is this thin. */
export const STONE_FLOOR = 30;
