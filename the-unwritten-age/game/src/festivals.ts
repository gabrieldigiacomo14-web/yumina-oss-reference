// Hollin's year of festivals (DEC-0060; languages-and-religions.md §festivals, geography.md: Hollin).
// Fixed days of the calendar: fairs bring traders and their stock to the market and the town to the
// green; being there lifts the spirits; the Wool Fair holds a smiths' table where a piece of one's own
// work is set against the smith's. The days are the same every year; what happens on them is not.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";

export interface Festival {
  id: string;
  name: string;
  /** 0-based day of the 360-day year */
  doy: number;
  /** what a fair's traders bring, in units added to the market's stock, and coin to its dealers */
  brings?: Record<string, number>;
  purse?: number;
  /** how the day is told at first light */
  dawn: string;
}

const at = (month: number, day: number) => (month - 1) * 30 + (day - 1);

export const FESTIVALS: Festival[] = [
  { id: "thaw-oath", name: "the Thaw-oath", doy: at(1, 1), dawn: "It is the Thaw-oath: on the green at noon the reeve reads out the terms of the year, and every bargain in Hollin is sworn again." },
  { id: "fenbloom-fair", name: "the Fenbloom Fair", doy: at(3, 15), brings: { cheese: 900, eel: 600, tinder: 800 }, purse: 3000, dawn: "It is the Fenbloom Fair. Carts have come in since before light, and the green is full of stalls." },
  { id: "wool-fair", name: "the Wool Fair", doy: at(5, 10), brings: { cloak: 40, cheese: 600, knife: 20 }, purse: 6000, dawn: "It is the Wool Fair, the great day of Hollin's year. Fleeces in bales along the Ledger Road, dealers from three valleys, and the smiths' table set out on the green." },
  { id: "eel-fair", name: "the Eel Fair", doy: at(8, 20), brings: { eel: 2500, ale: 4000 }, purse: 3000, dawn: "It is the Eel Fair. Withy End has been smoking for a week, and the whole fen smells of it." },
  { id: "long-vigil", name: "the Long Vigil", doy: at(11, 15), dawn: "It is the Long Vigil. Tonight no lamp is put out in Hollin, for the Breath." },
  { id: "the-count", name: "the Count", doy: at(12, 30), dawn: "It is the Count: the stores are tallied, and debts are named aloud on the green." },
];

export function festivalOn(day: number): Festival | null {
  const doy = ((day % 360) + 360) % 360;
  return FESTIVALS.find((f) => f.doy === doy) ?? null;
}

/** The fair's hours, when the town is at the green and the market. */
export const FAIR_HOURS: [number, number] = [10, 16];

/** The smiths' table at the Wool Fair: the smith shows a piece of his own; the best piece wins. */
export const FAIR_PRIZE = 50;
export function rivalPiece(w: World, day: number, smithAlive: boolean): number {
  // Dorn's pieces are good (3) and now and then fine (4); with no smith, a dealer's plain blade (2).
  return smithAlive ? 3 + (worldDraw(w, 100, "fair.rival", day) < 25 ? 1 : 0) : 2;
}
/** Who wins when the pieces are of one quality: the judges' eye, a keyed draw. */
export function judgesPrefer(w: World, day: number): boolean {
  return worldDraw(w, 2, "fair.judges", day) === 0;
}
