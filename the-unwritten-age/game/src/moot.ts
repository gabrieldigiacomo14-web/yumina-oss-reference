// The rising Greyfen and the Hollin moot (03-world/geography.md: the Sevrin Drain broke in 806
// and the fen has risen about a hand's breadth a year since; institutions.md: the moot as a
// commune that decides by weighted voices; DEC-0043). Nothing is scripted: the water rises from
// the rain the broken drain cannot carry off, the matter comes before the moot when someone with
// a stake raises it, and the vote is the households' interests, weighed, with any speech made.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import type { Community, Household, WeatherKind } from "./region.ts";
import { bandFor } from "./households.ts";

export interface Fen {
  /** the fen's water above its level before the drain broke, in tenths of a millimetre */
  level: number;
  /** the day the drain was mended, or null while it is broken */
  mended: number | null;
  /** work on the drain finishes on this day, when a levy has been voted */
  works: number | null;
  /** the Standing Pool, the Oshen nursery pool: clear, or drowned under the risen fen */
  pool: "clear" | "drowned";
  /** while the Pool is drowned: the first day of the present spell with the fen below the warning mark */
  lowSince?: number | null;
}

export interface Matter {
  id: "drain";
  raised: number;
  by: string;
}

export interface Moot {
  matter: Matter | null;
  /** when the matter may be raised again after the moot refused it */
  again: number;
  last: { day: number; passed: boolean; for: number; against: number } | null;
  /** when the moot next sits, while folk are gathering for it (DEC-0047) */
  sits?: number | null;
}

/** Rain into the basin in a day, in tenths of a millimetre. A clear summer day takes some back. */
const INFLOW: Record<WeatherKind, number> = { clear: 0, cloud: 0, rain: 10, storm: 30, fog: 1, snow: 5, frost: 0 };
/** What the drain carries off a day: mended, more than falls in an average year, so the fen goes down; broken, nothing. */
export const DRAIN_OUT = { mended: 5, broken: 0 };
/** The marks that matter, in tenths of a millimetre. */
export const MARKS = { warn: 5000, platforms: 9000, pool: 12000, fields: 15000 };
/** A levy for the drain: twenty-four coppers from each household. */
export const LEVY = 24;
/** How long the mending takes once voted. */
export const WORKS_DAYS = 90;

export function newFen(): Fen {
  // Six years since the break at about a hand's breadth a year.
  return { level: 6000, mended: null, works: null, pool: "clear" };
}

export function newMoot(): Moot {
  return { matter: null, again: 0, last: null };
}

/** The fen's day. Returns a line for the chronicle when something changes. */
export function fenDay(c: Community & { fen?: Fen }, kind: WeatherKind, day: number): string | null {
  const f = c.fen;
  if (!f) return null;
  if (f.works !== null && day >= f.works) {
    f.works = null;
    f.mended = day;
    return "The breach in the Sevrin Drain is closed. The Linn runs brown with the fen's water.";
  }
  const summer = Math.floor((day % 360) / 30) >= 4 && Math.floor((day % 360) / 30) <= 7;
  const inflow = INFLOW[kind] - (kind === "clear" && summer ? 10 : 0);
  const before = f.level;
  f.level = Math.max(0, f.level + inflow - (f.mended !== null ? DRAIN_OUT.mended : DRAIN_OUT.broken));
  if (before < MARKS.platforms && f.level >= MARKS.platforms) return "The fen is over the lowest platforms at Withy End. Families there are sleeping in the damp.";
  if (before < MARKS.fields && f.level >= MARKS.fields) return "The fen is in the east-end fields. The lower strips are standing water.";
  // A drowned Pool comes back when the fen has stayed below the warning mark for a full year: the
  // silt settles and the spring under it runs clean again (DEC-0058). Only a mended drain holds the
  // fen that low for that long.
  if (f.pool === "drowned") {
    if (f.level >= MARKS.warn) f.lowSince = null;
    else if (f.lowSince == null) f.lowSince = day;
    else if (day - f.lowSince >= 360) {
      f.pool = "clear";
      f.lowSince = null;
      return "The Standing Pool has cleared. The spring under it runs clean again, and the Oshen of Withy End have been down to look at it.";
    }
  }
  if (f.pool === "clear" && f.level >= MARKS.pool) {
    f.pool = "drowned";
    f.lowSince = null;
    return "The fen has come over the lip of the Standing Pool. Its water is the fen's water now, and no Oshen child will be quickened in it.";
  }
  return null;
}

/** Withy End is damp once the fen is over the platforms: the same as an unheated house in frost. */
export function damp(c: Community & { fen?: Fen }, h: Household): boolean {
  return !!c.fen && h.pl === "withy" && c.fen.level >= MARKS.platforms;
}

/** How a household leans on mending the drain: its stake in the fen against what the levy costs it. */
export function leaning(w: World, c: Community & { fen?: Fen }, h: Household, day: number): number {
  const lvl = c.fen?.level ?? 0;
  let stake = h.pl === "withy" ? 3 + (lvl >= MARKS.platforms ? 2 : 0) + (h.pe === "oshen" && c.fen?.pool === "clear" ? 2 : 0) : 0;
  // Fields on the fen edge flood first; the farmers and graziers of the east end see it next;
  // once Withy End is under, the midges and the fever reach the whole town.
  const onLand = ["farmer", "shepherd", "labourer"].includes(h.tr);
  if (h.pl === "east") stake += (onLand && lvl >= MARKS.warn ? 1 : 0) + (lvl >= MARKS.platforms ? 1 : 0) + (lvl >= MARKS.fields ? (onLand ? 3 : 1) : 0);
  const cost = h.w <= 1 ? 3 : h.w === 2 ? 2 : 1;
  return stake - cost + worldDraw(w, 3, "lean", h.id, day) - 1;
}

/** A voice in the moot is weighed by standing: households of means are heard more. */
export function weightOf(h: Household): number {
  return 1 + Math.floor(h.w / 2);
}

export interface Speech {
  side: "for" | "against";
  /** the speaker's Persuasion check, already resolved: band 0–4 */
  band: number;
  /** a speaker without a good name (a newcomer, or worse) is heard by half */
  half: boolean;
}

/** The sum of weighed voices for and against, with a speech swaying those who had not made up their minds. */
export function tally(w: World, c: Community & { fen?: Fen }, day: number, speeches: Speech[]): { for: number; against: number } {
  let yes = 0, no = 0;
  for (const h of c.hh) {
    if (h.m.length === 0) continue;
    let lean = leaning(w, c, h, day);
    if (Math.abs(lean) <= 1)
      for (const s of speeches) {
        const sway = [-2, 0, 1, 2, 3][s.band] * (s.side === "for" ? 1 : -1);
        lean += s.half ? Math.trunc(sway / 2) : sway;
      }
    if (lean > 0) yes += weightOf(h);
    else if (lean < 0) no += weightOf(h);
  }
  return { for: yes, against: no };
}

/** The matter comes before the moot when the water has passed a mark and someone with a stake will raise it. */
export function raiseMatter(c: Community & { fen?: Fen; moot?: Moot }, day: number, speaker: string | null): boolean {
  const f = c.fen, m = c.moot;
  if (!f || !m || m.matter || f.mended !== null || f.works !== null || day < m.again || f.level < MARKS.warn || !speaker) return false;
  m.matter = { id: "drain", raised: day, by: speaker };
  return true;
}

/** The moot decides. A levy voted is paid by every household at once, from savings or into debt. */
export function decide(w: World, c: Community & { fen?: Fen; moot?: Moot }, day: number, speeches: Speech[]): { passed: boolean; for: number; against: number } {
  const t = tally(w, c, day, speeches);
  const passed = t.for > t.against;
  c.moot!.last = { day, passed, ...t };
  c.moot!.matter = null;
  if (passed) {
    for (const h of c.hh) {
      h.$ = Math.max(-120, (h.$ ?? 0) - LEVY);
      h.w = bandFor(h.$);
    }
    c.fen!.works = day + WORKS_DAYS;
  } else c.moot!.again = day + 60;
  return { passed, ...t };
}
