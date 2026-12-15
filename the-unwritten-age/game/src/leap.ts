// The leap (core-loop.md §4, world-simulation.md §10; DEC-0064): days lived plainly while the world
// runs fast. The character keeps a plain routine (the forge shift by day if the smith will have them,
// bread when it runs low, the cot at night) and the leap stops at once for anything that concerns
// them: a sign, a danger, a fight, someone at the door, a decision. At the end, a summary of what changed.
import { FESTIVALS } from "./festivals.ts";

const DAY = 864000, HOUR = 36000;

export type LeapTarget = "week" | "market" | "festival" | "season";

/** The day the leap runs to, waking at six that morning. */
export function leapUntil(now: number, to: LeapTarget): { t: number; label: string } {
  const day = Math.floor(now / DAY);
  const doy = day % 360;
  let target = day + 7;
  let label = "the week's end";
  if (to === "market") {
    target = day + 1 + ((5 - ((day + 1) % 6) + 6) % 6);
    label = "market day";
  } else if (to === "festival") {
    const next = [...FESTIVALS].map((f) => ((f.doy - doy + 360) % 360) || 360).sort((a, b) => a - b)[0];
    target = day + next;
    label = FESTIVALS.find((f) => f.doy === (doy + next) % 360)!.name;
  } else if (to === "season") {
    target = day + (90 - (doy % 90));
    label = "the turn of the season";
  }
  return { t: target * DAY + 6 * HOUR, label };
}

export interface Routine {
  from: number;
  until: number;
  label: string;
  /** the tick of the step now scheduled: any other is stale */
  next: number;
  coins: number;
  skills: Record<string, number>;
  chron: number;
  /** what the days are spent on (DEC-0073): forge shifts (the default), foraging, or the player's own workshop */
  work?: "forge" | "forage" | "shop";
  /** the reed bed chosen for foraging */
  spot?: [number, number] | null;
}

/** What the days came to, in a few lines. */
export function leapSummary(r: Routine, now: number, p: { coins: number; skills: Record<string, number> }, chron: { text: string }[]): string {
  const days = Math.max(1, Math.round((now - r.from) / DAY));
  const dc = p.coins - r.coins;
  const rose = Object.keys(p.skills).filter((k) => Math.floor(p.skills[k]) > Math.floor(r.skills[k] ?? 0));
  const said = chron.slice(r.chron).slice(-3).map((e) => e.text);
  return `${days} day${days > 1 ? "s" : ""} pass${days > 1 ? "" : "es"}. ` + (dc > 0 ? `You are ${dc} coppers better off. ` : dc < 0 ? `You have spent ${-dc} coppers more than you earned. ` : "") + (rose.length ? `You are surer at ${rose.join(", ")}. ` : "") + (said.length ? `In Hollin: ${said.join(" ")}` : "Nothing much has happened in Hollin.");
}
