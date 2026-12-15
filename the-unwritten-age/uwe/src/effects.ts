// Effects and modifiers: anything that changes a value for a time. One
// mechanism for injuries, blessings, borrowed skills, trial handicaps.
import { schedule } from "./engine.ts";
import type { Engine } from "./engine.ts";
import type { Ent, World } from "./world.ts";
import { newId } from "./world.ts";

export interface Effect {
  id: string;
  /** what caused it (a contract id, an item, a wound) */
  src: string;
  /** the stat it changes, e.g. "skill.smithing", "attr.strength", "cap.mana" */
  stat: string;
  /** added to the stat; `pct` multiplies afterwards (100 = unchanged) */
  add?: number;
  pct?: number;
  /** tick at which it ends; -1 = until removed */
  until: number;
  label?: string;
}

export function installEffects(engine: Engine): void {
  engine.on("fx.end", (w, d: [string, string]) => {
    removeEffect(w, d[0], d[1]);
  });
}

export function addEffect(w: World, entId: string, fx: Omit<Effect, "id">): Effect {
  const e = w.ents[entId];
  const full: Effect = { ...fx, id: newId(w, "x") };
  ((e.fx as Effect[] | undefined) ?? (e.fx = [])).push(full);
  if (full.until >= 0) schedule(w, full.until, "fx.end", [entId, full.id]);
  return full;
}

export function removeEffect(w: World, entId: string, fxId: string): void {
  const e = w.ents[entId];
  if (!e || !e.fx) return;
  e.fx = (e.fx as Effect[]).filter((f) => f.id !== fxId);
}

export function removeEffectsFrom(w: World, entId: string, src: string): void {
  const e = w.ents[entId];
  if (!e || !e.fx) return;
  e.fx = (e.fx as Effect[]).filter((f) => f.src !== src);
}

/** The value of a stat after all effects. Whole numbers. */
export function stat(e: Ent, name: string, base: number): number {
  let add = 0;
  let pct = 100;
  const fx = e.fx as Effect[] | undefined;
  if (fx) {
    for (const f of fx) {
      if (f.stat !== name) continue;
      add += f.add ?? 0;
      if (f.pct !== undefined) pct = Math.floor((pct * f.pct) / 100);
    }
  }
  return Math.floor(((base + add) * pct) / 100);
}
