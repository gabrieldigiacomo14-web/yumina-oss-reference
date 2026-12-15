// P0 content: the edge of Hollin and the shore of the Greyfen. Data only.
import type { Terrain } from "../../uwe/src/space.ts";
import type { FuelProps } from "../../uwe/src/env.ts";

export const TERRAINS: (Terrain & { ch: string; colour: string })[] = [
  { ch: ".", name: "grass", cost: 7, fuel: 30, colour: "#3d6b3a" },
  { ch: "#", name: "wall", cost: 0, opaque: true, colour: "#4a4640" },
  { ch: "~", name: "marsh water", cost: 0, liquid: true, colour: "#2c4f63" },
  { ch: "_", name: "plank floor", cost: 6, fuel: 60, colour: "#8a6d4b" },
  { ch: "=", name: "road", cost: 5, colour: "#a39676" },
  { ch: ",", name: "reeds", cost: 9, fuel: 40, colour: "#6f7d3c" },
  { ch: ":", name: "mud", cost: 12, colour: "#5b4a38" },
  { ch: "o", name: "stone", cost: 6, colour: "#77736c" },
  { ch: "w", name: "river water", cost: 0, liquid: true, colour: "#2a4a66" },
  { ch: "T", name: "trees", cost: 0, opaque: true, colour: "#24402a" },
  { ch: "b", name: "bracken", cost: 9, fuel: 45, colour: "#5f6b33" },
];

export const FUELS: (FuelProps | undefined)[] = [
  { ign: 220, damp: 25, rate: 6 },
  undefined,
  undefined,
  { ign: 300, damp: 30, rate: 3 },
  undefined,
  { ign: 200, damp: 35, rate: 8 },
  undefined,
  undefined,
  undefined,
  undefined,
  { ign: 210, damp: 30, rate: 7 },
];

// 36 x 39. The smithy is the walled building in the north; the Greyfen lies to the east; East Lane with its
// cottages and the alehouse runs along row 29; the plank platforms of Withy End stand in the reeds to the south-east.
export const MAP_ROWS = [
  "####################################",
  "#..........#######.......,,,,~~~~~~#",
  "#..........#_____#......,,,,~~~~~~~#",
  "#..........#_____#.....,,,:~~~~~~~~#",
  "#..........#_____#.....,,::~~~~~~~~#",
  "#..........###_###......,,:~~~~~~~~#",
  "#.............=..........,,:~~~~~~~#",
  "#.............=...........,::~~~~~~#",
  "#==============================:~~~#",
  "#.............=..............=,:~~~#",
  "#.............=..............=,,:~~#",
  "#......ooo....=..............=.,,:~#",
  "#......o.o....=..............=..,::#",
  "#......ooo....=..............=...,,#",
  "#.............=..............=....,#",
  "#.............=..............=.....#",
  "#....######...=..............=.....#",
  "#....#____#...=..............=.....#",
  "#....#____#...=..............=.....#",
  "#....#____....=..............=.....#",
  "#....######...=..............=.....#",
  "#.............=..............=.....#",
  "#.............=..............=.....#",
  "#.............=..............=.....#",
  "#.............=..............=.....#",
  "#..#####.#####=..#####.#####.=.....#",
  "#..#___#.#___#=..#___#.#___#.=.....#",
  "#..#___#.#___#=..#___#.#___#.=.....#",
  "#..##_##.##_##=..##_##.##_##.=....,#",
  "#==================================#",
  "#..##_##.##_##=..##_##.....,,:~~~~~#",
  "#..#___#.#___#=..#___#....,,::~~~~~#",
  "#..#___#.#___#=..#___#...,,__:~~~~~#",
  "#..#####.#####=..#####..,,,__:~~~~~#",
  "#.............=.........,,,::,~~~~~#",
  "#.............=........,,__,,:~~~~~#",
  "#.............=........,,__,::~~~~~#",
  "#.............=.........,,,,:~~~~~~#",
  "####################################",
];

export interface ThingDef {
  id: string;
  kind: string;
  name: string;
  x: number;
  y: number;
  glyph: string;
  solid?: boolean;
  mass?: number;
  rolls?: boolean;
  floats?: boolean;
}

export const THINGS: ThingDef[] = [
  { id: "forge", kind: "forge", name: "Dorn's forge", x: 14, y: 3, glyph: "F", solid: true },
  { id: "firepit", kind: "firepit", name: "the old fire ring", x: 8, y: 12, glyph: "o", solid: false },
  { id: "stone", kind: "threshold", name: "the Leaning Stone", x: 27, y: 6, glyph: "T", solid: true },
  { id: "bed", kind: "bed", name: "your cot", x: 7, y: 18, glyph: "b", solid: false },
  { id: "stall", kind: "stall", name: "the crossroads stall", x: 16, y: 9, glyph: "$", solid: true },
  // Things that can be moved (DEC-0048): kilograms, wheels, whether water bears them up.
  { id: "cart", kind: "cart", name: "a handcart", x: 20, y: 10, glyph: "c", solid: true, mass: 80, rolls: true },
  { id: "log", kind: "log", name: "a drift log across the Withy End boards", x: 27, y: 32, glyph: "=", solid: true, mass: 300, floats: true },
];

export interface NpcDef {
  id: string;
  name: string;
  x: number;
  y: number;
  /** where the person goes in each part of the day: [x, y] */
  schedule: Record<string, [number, number]>;
  line: string;
  /** what the person is working toward; told once they know the player a little */
  goal: string;
  teaches?: string;
  teaching?: number;
  shows?: string;
  lends?: boolean;
  age: number;
  /** people (species), for life stages: human unless given (03-world/races.md) */
  pe?: "human" | "oshen";
}

export const NPCS: NpcDef[] = [
  { id: "dorn", age: 46, name: "Dorn the smith", goal: "A second pair of hands I can trust at the anvil before the Wool Fair. The last one drank.", lends: true, x: 13, y: 3, line: "Dorn nods at the bellows. \"A shift pays a copper the half hour, four for the two hours. The forge is there.\"", schedule: { dawn: [13, 3], morning: [13, 3], midday: [14, 7], afternoon: [13, 3], evening: [8, 18], night: [8, 18] } },
  { id: "mira", age: 57, pe: "oshen", name: "Mira of Withy End", goal: "To have the moot hear that the water is rising, before the Standing Pool is drowned and not after.", teaches: "foraging", teaching: 40, shows: "quench", x: 25, y: 9, line: "Mira points east with her sickle. \"The Leaning Stone keeps its word. Mind what you ask of it.\"", schedule: { dawn: [25, 9], morning: [26, 4], midday: [20, 8], afternoon: [31, 12], evening: [16, 8], night: [3, 2] } },
  { id: "wynn", age: 11, name: "Wynn, the miller's girl", goal: "To see somebody do a working. A real one. Gran says I ask too much.", x: 5, y: 9, line: "Wynn grins. \"Bet you can't light the old ring without a flint.\"", schedule: { dawn: [3, 3], morning: [9, 9], midday: [18, 8], afternoon: [9, 13], evening: [3, 3], night: [3, 3] } },
];

export const SKILL_NAMES: Record<string, string> = { smithing: "Smithing", foraging: "Foraging", heat: "Heat (principle)", blades: "Blades", evasion: "Evasion", persuasion: "Persuasion", flow: "Flow (principle)", light: "Light (principle)", motion: "Motion (principle)" };
export const RANKS = ["Untrained", "Novice", "Apprentice", "Practitioner", "Expert", "Master", "Grandmaster"];
export function rankOf(v: number): string {
  return RANKS[v < 10 ? 0 : v < 25 ? 1 : v < 40 ? 2 : v < 55 ? 3 : v < 70 ? 4 : v < 85 ? 5 : 6];
}
export const BAND_WORDS = ["Disaster", "Failure", "Partial success", "Success", "Great success"];
