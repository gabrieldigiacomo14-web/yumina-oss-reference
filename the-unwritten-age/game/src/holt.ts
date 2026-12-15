// The Holt (DEC-0062): an old wood an hour's walk north-west of Hollin, reached by a path from the
// corner of the common. Deadwood and dry bracken to gather; a spring; and a wolf, which keeps to
// itself by day and in the full months, and comes for what it can take at dusk and in the lean
// months. It is as mortal as anything else. When it is gone the wood is empty until another comes
// down from the hills, which happens or does not by the world's own draw.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";

export const HOLT_MAP = "the-holt";

// 30 x 20. Trees (T) cannot be walked through; bracken (b) slows and hides; the path (=) runs in
// from the south-west; the spring is a pool in the middle; the den is under the rocks in the north-east.
export const HOLT_ROWS = [
  "##############################",
  "#TTTT..bbbTTTTT..TTTTbbb.oooT#",
  "#TT...bbbbTTT....TTTbbbb..o.T#",
  "#T...bb..TTT..bb..TTbbbb....T#",
  "#T..TT...TT..bbbb...bbb..TT.T#",
  "#...TTT.....bbbbbb.......TTTT#",
  "#..TTTT..b...bbbb...TT..bb..T#",
  "#.....bbbb.....~~...TTT.bbb..#",
  "#TT..bbbbb....~~~~...T...b...#",
  "#TTT..bb......~~~~.......TT..#",
  "#TT.......bb...~~...bbb..TTT.#",
  "#T...TT...bbb.......bbbb..TT.#",
  "#...TTTT...bb..TT....bb......#",
  "#..TTTT..........TT.....bb...#",
  "#=......bbb..TT...TT...bbbb..#",
  "#.=....bbbbb.TTT.......bbb..T#",
  "#..=....bbb...TT..bb......TTT#",
  "#...=.........T..bbbb...TTTTT#",
  "#....=TTT....T....bb...TTTTTT#",
  "##############################",
];

/** Where the Hollin path comes in, on each side. */
export const HOLT_GATE: [number, number] = [5, 18];
export const HOLLIN_GATE: [number, number] = [1, 1];
export const HOLT_DEN: [number, number] = [26, 2];
export const WALK_TICKS = 60 * 600; // an hour's walk
export const HOLT_THINGS = [
  { id: "h-path", map: HOLT_MAP, kind: "path", name: "the path back to Hollin", x: 5, y: 18, glyph: "/", solid: false },
  { id: "h-hollin-path", map: "hollin-east", kind: "path", name: "the path to the Holt", x: 1, y: 1, glyph: "/", solid: false },
];

export function newHoltMap(terrains: { ch: string }[]): { id: string; w: number; h: number; tiles: number[]; ambient: number; wind: [number, number]; active: number[] } {
  const tiles: number[] = [];
  for (const row of HOLT_ROWS) for (const ch of row) tiles.push(Math.max(0, terrains.findIndex((t) => t.ch === ch)));
  return { id: HOLT_MAP, w: HOLT_ROWS[0].length, h: HOLT_ROWS.length, tiles, ambient: 9, wind: [1, 0], active: [] };
}

type AddEnt = (w: World, kind: string, props: any, id: string) => unknown;
type AddWolf = (w: World, add: AddEnt, mapId: string, x: number, y: number, id: string) => void;

export interface Holt {
  /** the day the last wolf died or left, or −1 while one lives here */
  emptySince: number;
  wolves: number;
}

export function addHolt(w: World, add: AddEnt, addWolf: AddWolf, terrains: { ch: string }[]): Holt {
  w.maps[HOLT_MAP] = newHoltMap(terrains) as any;
  for (const t of HOLT_THINGS) add(w, "thing", { map: t.map, x: t.x, y: t.y, name: t.name, type: t.kind, glyph: t.glyph, solid: t.solid }, t.id);
  addWolf(w, add, HOLT_MAP, HOLT_DEN[0], HOLT_DEN[1], "wolf");
  return { emptySince: -1, wolves: 1 };
}

/** The wolf now in the Holt, if any. */
export function holtWolf(w: World): any | null {
  for (const id in w.ents) {
    const e = w.ents[id] as any;
    if (e.map === HOLT_MAP && e.foe === "wolf" && !e.gone && !e.body.dead) return e;
  }
  return null;
}

/**
 * One day in the Holt. A wolf lives about as long as wolves do; a dead one is noted; an empty wood
 * is found again after at least a year, one year in two. Returns a line for the chronicle, if any.
 */
export function holtDay(w: World, h: Holt, day: number, add: AddEnt, addWolf: AddWolf): string | null {
  const wolf = holtWolf(w);
  if (wolf) {
    // Wounds close on a beast as they do on anyone; it is whole again within a season.
    if (day % 90 === 0) {
      wolf.body.wounds = [];
      wolf.body.blood = 100;
      wolf.body.bleeding = 0;
      wolf.body.morale = 0;
    }
    wolf.age = (wolf.age ?? 3 * 360) + 1;
    if (wolf.age > 9 * 360 && worldDraw(w, 360, "holt.old", wolf.id, day) === 0) {
      wolf.gone = true;
      h.emptySince = day;
      return "No one has seen the Holt wolf since the turn of the season. They say it was old.";
    }
    return null;
  }
  if (h.emptySince < 0) {
    h.emptySince = day;
    return "The Holt wolf is dead. Shepherds on the north common let their flocks go further up.";
  }
  if (day - h.emptySince >= 360 && day % 360 === 300 && worldDraw(w, 2, "holt.return", day) === 0) {
    h.wolves++;
    addWolf(w, add, HOLT_MAP, HOLT_DEN[0], HOLT_DEN[1], `wolf-${h.wolves}`);
    h.emptySince = -1;
    return "Wolf-sign in the Holt again: a new one has come down from the hills before the lean months.";
  }
  return null;
}
