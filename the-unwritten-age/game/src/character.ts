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
  learnDay?: LearnDay;
  fatigue: number;
  nourish: number;
  spirits: number;
  /** 0–100: how far the cold has got into the body */
  cold?: number;
  /** 0–100: how wet clothes and skin are */
  wet?: number;
  /** ten-minute steps spent at the worst of the cold */
  exposed?: number;
  /** 0–100: what overdrawn workings have taken out of the character (magic.md §4) */
  strain?: number;
  /** down with a sickness (region.ts: the same rates as everyone's) */
  sick?: boolean;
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

/**
 * The character's own day, from sleep to sleep (character-progression.md §5): what has been
 * practised since the last real sleep, and how much sleep has been had since then.
 */
export interface LearnDay {
  /** the calendar day it began, for display only */
  day: number;
  total: number;
  by: Record<string, number>;
  /** when it began */
  since?: number;
  /** minutes slept since it began, counted only once eight hours into it */
  slept?: number;
}

/** Four hours of sleep, at least twelve hours after the last such reset, begin a new learning day. */
export const SLEEP_RESET_MINUTES = 240;
export const LEARN_DAY_MIN = 12 * 36000;

/** Whether sleeping now would count toward a new learning day: people sleep on until they have had it. */
export function sleepOwed(w: World, p: Learner): boolean {
  const d = p.learnDay;
  return !!d && d.total > 0 && w.core.now - (d.since ?? 0) >= 8 * 36000;
}

/** Count sleep toward the next learning day. Returns true if a new one began. */
export function slept(w: World, p: Learner, minutes: number): boolean {
  const d = p.learnDay;
  if (!d) return false;
  const since = d.since ?? 0;
  if (w.core.now - since < 8 * 36000) return false;
  d.slept = (d.slept ?? 0) + minutes;
  if (d.slept < SLEEP_RESET_MINUTES || w.core.now - since < LEARN_DAY_MIN) return false;
  p.learnDay = { day: Math.floor(w.core.now / DAY), total: 0, by: {}, since: w.core.now, slept: 0 };
  return true;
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
  if (!p.learnDay) p.learnDay = { day, total: 0, by: {}, since: w.core.now, slept: 0 };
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
export function needsMinute(w: World, p: Learner, minuteIndex: number, asleep: boolean, resting: boolean = asleep): string | null {
  let began: string | null = null;
  if (minuteIndex % (asleep ? 60 : 20) === 0 && p.nourish > 0) {
    p.nourish--;
    if (p.nourish === 29) began = "hungry";
    if (p.nourish === 9) began = "starving";
  }
  // Spirits: hunger wears them down; otherwise they drift one point a day toward 50.
  if ((p.nourish < 30 || (p.cold ?? 0) >= 40 || p.sick) && minuteIndex % 120 === 0 && p.spirits > 0) p.spirits--;
  // Being awake tires (0.3 a ten-minute part); sickness wears at the body faster. Lying still costs nothing.
  if (!resting && minuteIndex % (p.sick ? 30 : 33) === 0) p.fatigue = Math.min(100, p.fatigue + 1);
  else if (minuteIndex % 1440 === 0 && p.spirits !== 50) p.spirits += p.spirits < 50 ? 1 : -1;
  return began;
}

export function eat(p: Learner, nourish: number, spirits: number): void {
  p.nourish = Math.min(100, p.nourish + nourish);
  p.spirits = Math.min(100, p.spirits + spirits);
}

/** Penalty on checks from the body's state. */
export function bodyPenalty(p: Learner): number {
  return (p.fatigue >= 80 ? -10 : p.fatigue >= 60 ? -5 : 0) + (p.nourish < 10 ? -10 : 0) + ((p.cold ?? 0) >= 70 ? -10 : (p.cold ?? 0) >= 40 ? -5 : 0) + ((p.strain ?? 0) >= 30 ? -10 : (p.strain ?? 0) > 0 ? -5 : 0) + (p.sick ? -10 : 0);
}

// ----- warmth (SYS-PROG needs; clothing in SYS-ITEMS §3) -----

/** Outdoor air against the map's baseline, by month (1–12) and time of day. Weather will add to this. */
const SEASON_AIR = [-8, -4, 0, 4, 8, 10, 10, 6, 2, -3, -8, -12];
const SLOT_AIR: Record<string, number> = { night: -4, dawn: -3, morning: 0, midday: 3, afternoon: 3, evening: -1 };
export function airOffset(month: number, slot: string): number {
  return SEASON_AIR[(month - 1) % 12] + (SLOT_AIR[slot] ?? 0);
}

/** Below this felt temperature the body loses heat. */
export const COMFORT = 18;
/** Ten-minute steps at the worst of the cold before it kills: six hours. */
export const EXPOSURE_STEPS = 36;

/**
 * One ten-minute step of warmth. `felt` is the air where the character stands plus what
 * their clothes add. Returns a condition that began: "cold", "chilled", "freezing", "dead".
 */
export function coldStep(p: Learner, felt: number): string | null {
  const before = p.cold ?? 0;
  const d = COMFORT - felt;
  const c = Math.max(0, Math.min(100, before + (d > 0 ? Math.ceil(d / 3) : -(3 + Math.floor(-d / 4)))));
  p.cold = c;
  if (c >= 100) {
    p.exposed = (p.exposed ?? 0) + 1;
    p.fatigue = Math.min(100, p.fatigue + 2);
    if (p.exposed >= EXPOSURE_STEPS) return "dead";
  } else if (c < 70) p.exposed = 0;
  if (before < 100 && c >= 100) return "freezing";
  if (before < 70 && c >= 70) return "chilled";
  if (before < 40 && c >= 40) return "cold";
  return null;
}
