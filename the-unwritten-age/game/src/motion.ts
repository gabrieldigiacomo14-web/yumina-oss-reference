// Motion, the fourth principle of P1, and the things it acts on (04-systems/magic.md §2; DEC-0048).
// A few things on the map can be moved: by hand if they are light enough for the ground they
// rest on, by a working of Motion if not. Weight is in kilograms; how hard a thing is to move is
// its drag, which depends on wheels, on the ground and on whether water bears it up.
import type { World } from "../../uwe/src/world.ts";

export interface Movable {
  id: string;
  x: number;
  y: number;
  map: string;
  name: string;
  /** kilograms */
  mass: number;
  rolls?: boolean;
  floats?: boolean;
  solid?: boolean;
}

export interface Underfoot {
  /** terrain name: mud and reeds grip, plank and road do not */
  name: string;
  liquid: boolean;
  /** impassable rock or wall */
  wall: boolean;
  frozen: boolean;
}

/** The effective kilograms that must be shifted to move a thing one tile over this ground. */
export function drag(t: Pick<Movable, "mass" | "rolls" | "floats">, g: Underfoot): number {
  if (g.liquid) return t.floats ? Math.ceil(t.mass / 4) : Infinity;
  let pct = t.rolls ? 15 : 60;
  if (g.frozen) pct = Math.ceil(pct / 3);
  else if (g.name === "mud" || g.name === "reeds") pct *= t.rolls ? 4 : 2;
  return Math.ceil((t.mass * pct) / 100);
}

/** What a person can shove a tile by main strength: about their Strength in effective kilograms. */
export function handLimit(str: number): number {
  return str;
}

/** Can the thing go onto this ground at all? */
export function canEnter(t: Pick<Movable, "floats">, g: Underfoot): boolean {
  return !g.wall && (!g.liquid || !!t.floats);
}

/** Tiles a working of Motion moves a thing: the force delivered against its drag, up to three. */
export function shoveTiles(force: number, dragKg: number): number {
  return dragKg === Infinity ? 0 : Math.min(3, Math.floor(force / Math.max(1, dragKg)));
}

export function movables(w: World): Movable[] {
  return Object.values(w.ents).filter((e: any) => e.kind === "thing" && e.mass) as unknown as Movable[];
}
