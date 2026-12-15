// Character rules shared by the player and, later, by other people:
// attributes, the learning formula and daily needs (04-systems/character-progression.md §2–§7).
// Integer arithmetic only.
import { DAY, logEvent } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";

export interface Learner {
  id: string;
  attrs: Record<string, number>;
  skills: Record<string, number>;
  /** learning units banked toward the next point of each skill */
  lu: Record<string, number>;
  /** today's learning, in hundredths of a part */
  learnDay?: { day: number; total: number; by: Record<string, number> };
  fatigue: number;
  nourish: number;
  spirits: number;
}

/** Primary and secondary attribute of each skill. */
export const SKILL_ATTRS: Record<string, [string, string]> = {
  smithing: ["str", "dex"],
  foraging: ["per", "mem"],
  heat: ["ctl", "con"],
  flow: ["ctl", "con"],
  blades: ["agi", "str"],
  evasion: ["agi", "per"],
  persuasion: ["wil", "int"],
};

export const DEFAULT_ATTRS: Record<string, number> = { str: 50, agi: 50, dex: 50, end: 50, vit: 50, int: 50, mem: 50, per: 50, con: 50, wil: 50, cap: 50, ctl: 50, rec: 50, sen: 50, res: 50 };

/** −10 … +10 from the skill's two attributes. */
export function attrMod(p: { attrs: Record<string, number> }, skill: string): number {
  const pair = SKILL_ATTRS[skill];
  if (!pair) return 0;
  return Math.trunc((2 * (p.attrs[pair[0]] ?? 50) + (p.attrs[pair[1]] ?? 50) - 150) / 15);
}

/** Learning units needed to go from value v to v + 1. */
export function costOfNext(v: number): number {
  return 200 + 10 * v * v;
}

/** How much a task teaches, from its difficulty relative to skill. */
export function challengePct(d: number): number {
  if (d < -30) return 0;
  if (d <= -16) return 25;
  if (d <= -6) return 60;
  if (d <= 15) return 100;
  if (d <= 30) return 60;
  return 25;
}

function stepPct(parts100: number, full: number, half: number, quarter: number): number {
  if (parts100 < full * 100) return 100;
  if (parts100 < (full + half) * 100) return 50;
  if (parts100 < (full + half + quarter) * 100) return 25;
  return 0;
}

/** Learning falls off within a day: per skill after 12 parts, overall after the daily capacity. */
export function dayPct(p: Learner, skill: string): number {
  const d = p.learnDay;
  if (!d) return 100;
  const s = stepPct(d.by[skill] ?? 0, 12, 12, 12);
  const capacity = 36 + Math.trunc((p.attrs.mem ?? 50) / 10);
  const t = d.total < capacity * 100 ? 100 : d.total < (capacity + 24) * 100 ? 50 : 25;
  return Math.min(s, t);
}

export function bodyPct(p: Learner): number {
  let pct = p.fatigue >= 80 ? 40 : p.fatigue >= 60 ? 75 : 100;
  if (p.nourish < 30) pct = Math.trunc((pct * 75) / 100);
  return pct;
}

export interface LearnOpts {
  /** task difficulty; omit for an untaught drill (own skill, capped at 40) */
  difficulty?: number;
  /** hundredths of a ten-minute part; 100 = one part */
  parts100?: number;
  /** percentage points added: teacher, tool, talent, theory */
  bonus?: number;
  /** result band of a draw inside this part, if any */
  band?: number;
  /** a certain outcome teaches nothing */
  certain?: boolean;
}

/** Bank learning units for a part of practice. Returns the units gained. */
export function learn(w: World, p: Learner, skill: string, o: LearnOpts = {}): number {
  const day = Math.floor(w.core.now / DAY);
  if (!p.learnDay || p.learnDay.day !== day) p.learnDay = { day, total: 0, by: {} };
  const parts = o.parts100 ?? 100;
  const v = p.skills[skill] ?? 0;
  const difficulty = o.difficulty ?? Math.min(v, 40);
  const ch = o.certain ? 0 : challengePct(difficulty - v);
  const spirits = p.spirits >= 70 ? 10 : p.spirits < 30 ? -25 : 0;
  const add = 100 + (o.bonus ?? 0) + spirits;
  const outcome = o.band === 0 ? 50 : o.band === 4 ? 120 : 100;
  // 100 LU per part × six percentages; one truncation at the end.
  const gained = Math.trunc((parts * ch * dayPct(p, skill) * add * bodyPct(p) * outcome) / 10000000000);
  p.learnDay.total += parts;
  p.learnDay.by[skill] = (p.learnDay.by[skill] ?? 0) + parts;
  if (gained <= 0 || v >= 100) return 0;
  p.lu[skill] = (p.lu[skill] ?? 0) + gained;
  while ((p.skills[skill] ?? 0) < 100 && p.lu[skill] >= costOfNext(p.skills[skill] ?? 0)) {
    p.lu[skill] -= costOfNext(p.skills[skill] ?? 0);
    p.skills[skill] = (p.skills[skill] ?? 0) + 1;
    logEvent(w, "say", `Your ${skill} improves to ${p.skills[skill]}.`);
  }
  return gained;
}

/** Needs change once a game minute. `asleep` slows hunger. Returns a condition that began, if any. */
export function needsMinute(w: World, p: Learner, minuteIndex: number, asleep: boolean): string | null {
  let began: string | null = null;
  if (minuteIndex % (asleep ? 60 : 20) === 0 && p.nourish > 0) {
    p.nourish--;
    if (p.nourish === 29) began = "hungry";
    if (p.nourish === 9) began = "starving";
  }
  // Spirits: hunger wears them down; otherwise they drift one point a day toward 50.
  if (p.nourish < 30 && minuteIndex % 120 === 0 && p.spirits > 0) p.spirits--;
  else if (minuteIndex % 1440 === 0 && p.spirits !== 50) p.spirits += p.spirits < 50 ? 1 : -1;
  return began;
}

export function eat(p: Learner, nourish: number, spirits: number): void {
  p.nourish = Math.min(100, p.nourish + nourish);
  p.spirits = Math.min(100, p.spirits + spirits);
}

/** Penalty on checks from the body's state. */
export function bodyPenalty(p: Learner): number {
  return (p.fatigue >= 80 ? -10 : p.fatigue >= 60 ? -5 : 0) + (p.nourish < 10 ? -10 : 0);
}
