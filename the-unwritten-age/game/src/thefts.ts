// The record of thefts from the player and what can be learned of them (DEC-0070). Kept apart
// from night.ts so that people.ts can read it without an import cycle.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";

/** A theft found in the morning: who did it is kept, and is known to the player only if someone tells them (DEC-0070). */
export interface Theft {
  day: number;
  by: string;
  coins: number;
  bread: number;
  /** who the player has been told did it */
  told?: string | null;
  /** settled: the thief owned to it, or the matter was dropped */
  done?: boolean;
}

/** A lock fitted by the smith: most who try it give up; the one who picks it makes noise. */
export const LOCK_PRICE = 60;
export const LOCK_PICK_PER1000 = 300;
export const LOCK_WAKE_BONUS = 20;
/** Out of a thousand, the chance that a given neighbour saw the thief that night. */
export const SAW_PER1000 = 150;
/** How long a theft can be asked about or charged. */
export const THEFT_DAYS = 60;

export function openTheft(p: { thefts?: Theft[] }, day: number): Theft | null {
  const t = (p.thefts ?? []).filter((x) => !x.done && day - x.day <= THEFT_DAYS);
  return t.length ? t[t.length - 1] : null;
}

/** Whether this person saw the thief of theft t: the thief's own household never says. */
export function sawThief(w: World, n: { id: string; hh?: string; rel: { trust: number } }, t: Theft): boolean {
  const thief = w.ents[t.by] as any;
  if (n.id === t.by || (thief && thief.hh && thief.hh === n.hh)) return false;
  return n.rel.trust >= 0 && worldDraw(w, 1000, "night.saw", n.id, t.day) < SAW_PER1000;
}
