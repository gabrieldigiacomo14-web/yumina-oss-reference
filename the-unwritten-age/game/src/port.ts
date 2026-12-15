// Sallowmouth's quay as a place to walk (DEC-0057): the river, the jetties, the customs house,
// the changer's bench, the market ring, the Lector's house, a copyist and an inn, with the people
// who keep them. They are as mortal as anyone in Hollin; when one dies the town, which is large,
// finds another for the work after a month, but the teacher is the one the teachers' table names
// (carriers.ts), and when that table has no one, no one teaches.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { bandOf, personDay } from "./region.ts";

export const PORT_MAP = "sallowmouth-quay";
export const PORT_TOWN = "sallowmouth";

// 32 x 18. The Sallow runs along the north with four jetties; the quay and its road below;
// customs house, warehouse, inn and a store along the road; the market street; the Lector's house,
// the market ring and the copyist's booth at the south.
export const PORT_ROWS = [
  "################################",
  "#wwwwwwwwwwwwwwwwwwwwwwwwwwwwww#",
  "#wwwwwwwwwwwwwwwwwwwwwwwwwwwwww#",
  "#ww_wwww_wwwwwwww_wwwwwwwww_www#",
  "#______________________________#",
  "#______________________________#",
  "#==============================#",
  "#..####.#####..=..######..####.#",
  "#..#__#.#___#..=..#____#..#__#.#",
  "#..#__#.#___#..=..#____#..#__#.#",
  "#..##_#.##_##..=..###_##..##_#.#",
  "#==============================#",
  "#...=..........=..........=....#",
  "#...=..##_##.ooooo..##_##.=....#",
  "#...=..#___#.o...o..#___#.=....#",
  "#...=..#___#.o...o..#___#.=....#",
  "#...=..#####.ooooo..#####.=....#",
  "################################",
];

/** Where the barges tie up, and where a traveller steps ashore. */
export const MOORING: [number, number] = [3, 4];
export const PORT_THINGS = [
  { id: "p-mooring", kind: "mooring", name: "the Hollin barges' mooring", x: 3, y: 3, glyph: "m", solid: false },
  { id: "p-changer", kind: "changer", name: "the changer's bench", x: 14, y: 5, glyph: "c", solid: true },
  { id: "p-market", kind: "portmarket", name: "the quay market", x: 15, y: 14, glyph: "$", solid: true },
  { id: "p-copyist", kind: "copyist", name: "the copyist's desk", x: 22, y: 15, glyph: "d", solid: true },
];

export type PortRole = "teacher" | "copyist" | "changer" | "dealer" | "innkeeper" | "docker";
type Cell = [number, number];
interface PortFolkDef {
  id: string;
  role: PortRole;
  names: string[];
  day: Cell;
  night: Cell;
  line: string;
}

export const PORT_FOLK: PortFolkDef[] = [
  { id: "p-callan", role: "teacher", names: ["Brother Callan"], day: [9, 15], night: [9, 14], line: "\"The Lector's house is open to anyone who can pay for the day. The laws do not care who learns them.\"" },
  { id: "p-pell", role: "copyist", names: ["Pell Ashby", "Wenna Pirr", "Doran Kell"], day: [21, 15], night: [21, 14], line: "\"Primers of the four laws, copied fair. Keep them out of the damp or you will be reading mould.\"" },
  { id: "p-ysolde", role: "changer", names: ["Ysolde Marr", "Ancel Brisk", "Tilde Orrow"], day: [15, 5], night: [4, 8], line: "\"Compact copper, is it? I'll give you Vessarine weight for it, less my cut. Everyone pays the cut.\"" },
  { id: "p-hesk", role: "dealer", names: ["Hesk the dealer", "Marra the dealer", "Joss the dealer"], day: [14, 14], night: [26, 8], line: "\"Grain, eel, iron, salt-cheese. Prices are what the river makes them, not what I'd like.\"" },
  { id: "p-garrow", role: "innkeeper", names: ["Garrow of the Gull", "Fen Garrow's widow", "Old Ranulf"], day: [20, 8], night: [20, 9], line: "\"A bench by the fire is free if you're drinking. Sleep where you like inside; I don't charge for the floor.\"" },
  { id: "p-tobin", role: "docker", names: ["Tobin", "Ewart", "Saul"], day: [10, 5], night: [10, 8], line: "\"Mind the ropes. The Hollin barge goes up again before the afternoon tide, most days.\"" },
  { id: "p-marit", role: "docker", names: ["Marit", "Briony", "Cass"], day: [24, 5], night: [21, 9], line: "\"You're off the Hollin barge? You smell of fen.\"" },
];

const sched = (d: PortFolkDef) => ({ dawn: d.night, morning: d.day, midday: d.day, afternoon: d.day, evening: d.role === "docker" ? ([20, 9] as Cell) : d.day, night: d.night });

export function newPortMap(terrains: { ch: string }[]): { id: string; w: number; h: number; tiles: number[]; ambient: number; wind: [number, number]; active: number[] } {
  const tiles: number[] = [];
  for (const row of PORT_ROWS) for (const ch of row) tiles.push(Math.max(0, terrains.findIndex((t) => t.ch === ch)));
  return { id: PORT_MAP, w: PORT_ROWS[0].length, h: PORT_ROWS.length, tiles, ambient: 12, wind: [1, 0], active: [] };
}

type AddEnt = (w: World, kind: string, props: any, id: string) => unknown;

/** Put one holder of a port role on the quay, drawn by keyed draws from the role's names. */
export function addPortPerson(w: World, add: AddEnt, d: PortFolkDef, gen: number, day: number, props: (id: string) => object): string {
  const id = gen === 0 ? d.id : `${d.id}-${gen}`;
  const name = d.names[gen % d.names.length] + (gen >= d.names.length ? " the younger" : "");
  const age = d.role === "teacher" ? 50 : 20 + worldDraw(w, 25, "port.age", id);
  const at = d.day;
  add(w, "npc", { map: PORT_MAP, x: at[0], y: at[1], name, port: d.role, portDef: d.id, gen, born: day - age * 360 - worldDraw(w, 360, "port.born", id), line: d.line, sched: sched(d), goal: "", ...props(id) }, id);
  return id;
}

export function addPort(w: World, add: AddEnt, day: number, props: (id: string) => object, terrains: { ch: string }[]): string[] {
  w.maps[PORT_MAP] = newPortMap(terrains) as any;
  for (const t of PORT_THINGS) add(w, "thing", { map: PORT_MAP, x: t.x, y: t.y, name: t.name, type: t.kind, glyph: t.glyph, solid: t.solid }, t.id);
  return PORT_FOLK.map((d) => addPortPerson(w, add, d, 0, day, props));
}

/** The person now in a role on the quay, if anyone is. */
export function portHolder(w: World, role: PortRole): any | null {
  for (const id in w.ents) {
    const e = w.ents[id] as any;
    if (e.map === PORT_MAP && e.port === role && !e.dead) return e;
  }
  return null;
}

/**
 * One day on the quay: the same health rates as everyone else; a role left empty by a death is
 * taken up a month later. The teacher follows the teachers' table, which has its own deaths.
 * Returns the ids of people newly put on the quay, so the caller can start their days.
 */
export function portDay(w: World, add: AddEnt, day: number, props: (id: string) => object, chron: (text: string) => void): string[] {
  const started: string[] = [];
  const n = w.regions[PORT_TOWN] as any;
  for (const d of PORT_FOLK) {
    const all = Object.values(w.ents).filter((e: any) => e.portDef === d.id) as any[];
    const cur = all.find((e) => !e.dead);
    if (d.role === "teacher") {
      const live = (n?.teachers ?? []).find((t: any) => !t.dead);
      if (cur && !live) {
        cur.dead = true;
        cur.solid = false;
      } else if (cur && live) cur.name = live.name.split(",")[0];
      continue;
    }
    if (cur) {
      const band = bandOf("human", day - cur.born);
      const what = personDay(w, "port.day." + cur.id, !!cur.sick, band, { fever: false, healer: false }, day);
      if (what === "fell-sick") cur.sick = true;
      else if (what === "recovered") cur.sick = false;
      else if (what === "died") {
        cur.dead = true;
        cur.sick = false;
        cur.solid = false;
        cur.diedDay = day;
        cur.path = [];
        chron(`${cur.name} of the Sallowmouth quay has died.`);
      }
      continue;
    }
    const last = all.reduce((a: any, e: any) => (!a || e.gen > a.gen ? e : a), null);
    if (last && day - (last.diedDay ?? day) >= 30) {
      for (const e of all) delete w.ents[e.id];
      started.push(addPortPerson(w, add, d, last.gen + 1, day, props));
    }
  }
  return started;
}
