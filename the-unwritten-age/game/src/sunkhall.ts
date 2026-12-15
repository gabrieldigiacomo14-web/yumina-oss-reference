// The Sunk Hall: the first mystery and its carriers (geography.md §3.4, history.md §6.2; DEC-0054).
// The Ledger-house of Sevrin lies under the Greyfen. What is known of it lives in carriers that the
// world can lose: the Charter Roll in the reeve's chest (a text; a moot-hall fire can take it), the
// pool-keepers' work-song (living memory, kept by the Oshen of Withy End; it dies with the last of
// them who knows it), Thessane's Trace at the Standing Pool (seen on still nights by one who knows
// her name), and the hall itself. The door's terms are fixed; the other way in is different in each
// world (layer 3): through a culvert whose grate must be shoved aside, by holding the drain's water
// back, or through the roof once the fen has fallen.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { REGION_ID } from "./market.ts";

export type SideWay = "culvert" | "drain" | "roof";

export interface Hall {
  /** the Charter Roll is still in the reeve's chest */
  roll: boolean;
  /** the second way in, chosen once for this world */
  side: SideWay;
  /** day the hall was first entered, if it has been */
  opened?: number;
  /** sealed stores of the Ground Levy still inside */
  stores: number;
  /** the song is lost when nobody at Withy End keeps it */
  songLost?: number;
}

export function newHall(w: World): Hall {
  const side = (["culvert", "drain", "roof"] as SideWay[])[worldDraw(w, 3, "hall-side")];
  return { roll: true, side, stores: 240 };
}

export function hall(w: World): Hall | undefined {
  return (w.regions[REGION_ID] as any)?.com?.hall;
}

/** Who keeps the song: Oshen households of Withy End, and Mira while she lives. */
export function songKept(w: World): boolean {
  const com = (w.regions[REGION_ID] as any)?.com;
  const mira = w.ents.mira as any;
  return (!!mira && !mira.dead) || (com?.hh ?? []).some((h: any) => h.pl === "withy" && h.pe === "oshen" && h.m.length > 0);
}

/** What the side way asks: a skill and its level, or the fen low enough. Returns why not, or null. */
export function sideWayBar(w: World, skills: Record<string, number>, fenLevel: number): string | null {
  const h = hall(w)!;
  if (h.side === "culvert") return (skills.motion ?? 0) >= 10 ? null : "the culvert's grate is rusted fast and too heavy to lift: it would take Motion to shift it";
  if (h.side === "drain") return (skills.flow ?? 0) >= 10 ? null : "the drain's mouth is full of water: it would take Flow to hold it back";
  return fenLevel < 5000 ? null : "the roof is still under water; it would show if the fen fell";
}

/** The hall's yearly chronicle of loss: the song going out of the world. */
export function hallYear(w: World, day: number, chron: (t: string) => void): void {
  const h = hall(w);
  if (!h || h.songLost !== undefined) return;
  if (!songKept(w)) {
    h.songLost = day;
    chron("Nobody at Withy End sings Thessane's Shutting any more. The last who knew all of it is gone.");
  }
}
