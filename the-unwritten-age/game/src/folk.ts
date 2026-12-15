// Promotion (04-systems/world-simulation.md §3): members of the modelled households who live
// on this map appear on it as people. Each is the household member itself, by (household,
// serial): the same name in every load, the same sickness and the same death.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { bandOf, memberName } from "./region.ts";
import type { Community, Household } from "./region.ts";

type Cell = [number, number];

/** Houses on the map, in the order households are given them. Six in East Lane, two platforms at Withy End. */
export const HOMES: { place: "east" | "withy"; cells: Cell[] }[] = [
  { place: "east", cells: [[4, 26], [6, 26], [4, 27], [6, 27]] },
  { place: "east", cells: [[10, 26], [12, 26], [10, 27], [12, 27]] },
  { place: "east", cells: [[18, 26], [20, 26], [18, 27], [20, 27]] },
  { place: "east", cells: [[24, 26], [26, 26], [24, 27], [26, 27]] },
  { place: "east", cells: [[4, 31], [6, 31], [4, 32], [6, 32]] },
  { place: "east", cells: [[10, 31], [12, 31], [10, 32], [12, 32]] },
  { place: "withy", cells: [[27, 32], [28, 32], [27, 33], [28, 33]] },
  { place: "withy", cells: [[25, 35], [26, 35], [25, 36], [26, 36]] },
];
export const ALEHOUSE: Cell[] = [[18, 31], [20, 31], [18, 32], [20, 32], [19, 32]];
const FIELDS: Cell[] = [[3, 13], [5, 15], [2, 10], [11, 14], [12, 16], [4, 22], [9, 23], [12, 11]];
const FEN: Cell[] = [[27, 30], [26, 31], [25, 33], [24, 34], [26, 34], [23, 35], [25, 37], [30, 10], [31, 11]];
const MARKET: Cell[] = [[15, 10], [17, 10], [15, 8], [17, 8], [18, 9]];
const GREEN: Cell[] = [[9, 13], [7, 11], [10, 12], [6, 14], [12, 23], [16, 23]];
const OUTDOOR = new Set(["farmer", "labourer", "shepherd", "carter", "thatcher", "mason"]);
const OF_THE_FEN = new Set(["eel-fisher", "reed-cutter", "basket-maker", "fowler", "ferryman", "peat-cutter"]);

const WORK_LINE: Record<string, string> = {
  farmer: "\"Barley's in if the frost holds off. Ask me again at Seedfall whether it was worth the sowing.\"",
  labourer: "\"Whoever's hiring, that's my work. Ditching this week. Thatch next, if Thacker's back holds.\"",
  carter: "\"Wool down to Sallowmouth, salt back. The Ledger Road's sound as far as the pass. After that, pray.\"",
  weaver: "\"Two ells a day when the light's good. The fair sets the price and the fair's not till Haying.\"",
  tanner: "\"You get used to the smell. Your neighbours don't.\"",
  baker: "\"Up at the fourth hour for other folk's bread. Barley's what sets my price, not me.\"",
  cooper: "\"Casks for the eel fair. Oak staves, withy hoops, and no nails if you know your trade.\"",
  thatcher: "\"Fen reed lasts thirty years, straw ten. Tell that to them as buy straw.\"",
  alewife: "\"Small ale by the quart, and news for nothing. Sit, if you're buying.\"",
  shepherd: "\"Lambing's near done. Lost two to the wet. Could have been worse.\"",
  miller: "\"The Linn turns the wheel and the wheel turns my living. A dry summer and we all go hungry together.\"",
  wheelwright: "\"Ash for the felloes, oak for the spokes, elm for the nave. Dorn irons them for me.\"",
  mason: "\"There's stone under this town older than the town. I don't dig where it's dressed.\"",
  "eel-fisher": "\"The eels run on the dark of the moon. You set your traps by the water, not by the day.\"",
  "reed-cutter": "\"Cut it when it's dead and dry and not before. The fen tells you when, if you look.\"",
  "basket-maker": "\"Withies cut in the cold, soaked a week, worked wet. Anything else cracks.\"",
  fowler: "\"Duck at dawn, snipe at dusk. And you leave the old wallow well alone.\"",
  ferryman: "\"A copper over, a copper back. The river's a hand higher than my father ever saw it.\"",
  "peat-cutter": "\"A spade deep and no deeper. What's under the second spit isn't ours to burn.\"",
};

export interface FolkProps {
  hh: string;
  serial: number;
  trade: string;
  name: string;
  line: string;
  x: number;
  y: number;
  sched: Record<string, Cell>;
  teaches?: string;
  teaching?: number;
}

/** The people of the eight housed households who are old enough to be out: who they are and where their days go. */
export function folkOf(w: World, com: Community, day: number): FolkProps[] {
  const out: FolkProps[] = [];
  const pick = (cells: Cell[], ...key: (string | number)[]) => cells[worldDraw(w, cells.length, "folk", ...key)];
  const houses: Record<string, number> = { east: 0, withy: 0 };
  for (const h of com.hh) {
    const home = HOMES.filter((x) => x.place === h.pl)[houses[h.pl]];
    if (!home) continue;
    houses[h.pl]++;
    let slot = 0;
    h.m.forEach((born, i) => {
      const serial = h.k[i];
      const band = bandOf(h.pe, day - born);
      const age = Math.floor((day - born) / 360);
      if (slot >= home.cells.length || (band === 0 && age < 6)) return;
      const at = home.cells[slot++];
      const id = `${h.id}.${serial}`;
      const work = OF_THE_FEN.has(h.tr) ? pick(FEN, id, "w") : OUTDOOR.has(h.tr) ? pick(FIELDS, id, "w") : at;
      const noon = band === 0 ? at : worldDraw(w, 100, "folk", id, "n") < 50 ? pick(MARKET, id, "m") : work;
      const dusk = band === 1 && worldDraw(w, 100, "folk", id, "e") < 50 ? pick(ALEHOUSE, id, "a") : at;
      const sched: Record<string, Cell> = band === 0 ? { dawn: at, morning: pick(GREEN, id, "g"), midday: at, afternoon: pick(GREEN, id, "h"), evening: at, night: at } : band === 2 ? { dawn: at, morning: at, midday: pick(MARKET, id, "m"), afternoon: at, evening: at, night: at } : { dawn: at, morning: work, midday: noon, afternoon: work, evening: dusk, night: at };
      const f: FolkProps = { hh: h.id, serial, trade: h.tr, name: memberName(w, h, serial), line: band === 0 ? "\"I'm not to talk to strangers. Are you a stranger?\"" : (WORK_LINE[h.tr] ?? "\"Work's work.\""), x: at[0], y: at[1], sched };
      if (band >= 1 && OF_THE_FEN.has(h.tr)) {
        f.teaches = "foraging";
        f.teaching = 30;
      }
      out.push(f);
    });
  }
  return out;
}

export function householdOf(com: Community | undefined, hh: string): Household | undefined {
  return com?.hh.find((h) => h.id === hh);
}

/** Someone's day of birth: their own, or, for household folk, their household's record of it. */
export function bornOf(com: Community | undefined, n: { born?: number; hh?: string; serial?: number }): number | undefined {
  if (n.born !== undefined) return n.born;
  const h = n.hh ? householdOf(com, n.hh) : undefined;
  const i = h && n.serial !== undefined ? h.k.indexOf(n.serial) : -1;
  return i >= 0 ? h!.m[i] : undefined;
}

/** What someone hopes for, from how their household stands today. */
export function hopeOf(w: World, com: Community | undefined, n: { hh: string; serial: number; trade: string }, day: number): string {
  const h = householdOf(com, n.hh);
  if (!h) return "To be left in peace.";
  const i = h.k.indexOf(n.serial);
  const band = i >= 0 ? bandOf(h.pe, day - h.m[i]) : 1;
  const ill = h.s.find((s) => s !== n.serial);
  if (ill !== undefined) return `To see ${memberName(w, h, ill).split(" ")[0]} on their feet again. Nothing else, till then.`;
  if (band === 0) return "To be let go to the eel fair this year. All day.";
  if (h.w <= 1) return "Enough put by to see the winter out without borrowing. That's all.";
  if (band === 2) return "To see the roof sound and the young ones settled before I'm under the sod.";
  if (h.w >= 3) return "A second holding, if one comes up. And a good match for the eldest.";
  return h.pl === "withy" ? "For the water to stop where it is. It won't." : "A dry Haying and a fair price at the fair.";
}
