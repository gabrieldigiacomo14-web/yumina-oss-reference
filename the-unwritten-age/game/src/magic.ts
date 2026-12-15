// Composed workings (04-systems/magic.md §1–5): a verb of a principle, a form, an intensity.
// cost = base × intensity × reach × unlikelihood × untaught ÷ understanding. Pure rules here;
// the command and its resolution live in rules.ts.

export type WorkVerb = "heat" | "chill" | "wet" | "dry" | "light" | "dim" | "shove";
export type WorkForm = "touch" | "bolt" | "field";

export const VERBS: Record<WorkVerb, { principle: string; /** mana in tenths at intensity 1, by touch */ base10: number; /** strength of the grammar verb at intensity 1 on a clean success */ strength: number; name: string; does: string }> = {
  heat: { principle: "heat", base10: 20, strength: 260, name: "Kindle", does: "heat gathers" },
  chill: { principle: "heat", base10: 20, strength: 30, name: "Chill", does: "the warmth drains away" },
  wet: { principle: "flow", base10: 25, strength: 30, name: "Draw water", does: "water beads out of the air" },
  dry: { principle: "flow", base10: 20, strength: 30, name: "Drive off water", does: "the damp lifts away" },
  // Light's strength is minutes the place stays lit or dimmed at intensity 1 (DEC-0044).
  light: { principle: "light", base10: 15, strength: 60, name: "Hold a light", does: "a soft, steady light gathers" },
  dim: { principle: "light", base10: 20, strength: 60, name: "Gather shadow", does: "the light thins and greys" },
  // Motion's strength is effective kilograms moved a tile at intensity 1 (DEC-0048).
  shove: { principle: "motion", base10: 25, strength: 60, name: "Shove", does: "the air thickens and leans" },
};

export const WORK_FORMS: Record<WorkForm, { name: string; /** percent of cost */ reach: number; /** added percent per tile of distance */ perTile: number; range: number; ticks: number; difficulty: number }> = {
  touch: { name: "by touch", reach: 100, perTile: 0, range: 1, ticks: 20, difficulty: 0 },
  bolt: { name: "thrown", reach: 100, perTile: 25, range: 5, ticks: 30, difficulty: 10 },
  field: { name: "spread wide", reach: 300, perTile: 0, range: 1, ticks: 60, difficulty: 10 },
};

export const INTENSITY = [0, 1, 2, 4];
export const INTENSITY_NAMES = ["", "slight", "strong", "fierce"];
/** Cost and difficulty of a working nobody has taught you and you have not yet made your own. */
export const UNTAUGHT_COST = 150;
export const UNTAUGHT_DIFFICULTY = 20;
/** Clean successes with the same parts before a composition becomes a technique of your own. */
export const REFINE_AFTER = 3;

export function workingKey(verb: string, form: string, n: number): string {
  return `${verb}.${form}.${n}`;
}

/** Knowing a principle well lets you choose the likelier path: a tenth off per twenty points of skill, to four tenths. */
export function understandingPct(skill: number): number {
  return 100 - 10 * Math.min(4, Math.floor(skill / 20));
}

export interface Ground {
  temp: number;
  moist: number;
  frozen: boolean;
  /** today's rain, 0–100 */
  rain: number;
  /** open water in or beside the cell */
  water: boolean;
  /** night, unless something is lit there */
  dark?: boolean;
  /** a grey day: cloud, fog, rain or snow */
  dull?: boolean;
  /** thin ground: a Threshold drawn down below what it gives freely */
  thin?: boolean;
}

/** The Law of Tendency for each verb: what the place makes likely is cheap. */
export function tendency(verb: WorkVerb, g: Ground): { mult: number; why: string } {
  const t = baseTendency(verb, g);
  // Drawn-down ground makes everything less likely there.
  return g.thin ? { mult: t.mult * 2, why: t.why + ", on thin ground" } : t;
}

function baseTendency(verb: WorkVerb, g: Ground): { mult: number; why: string } {
  // A thing at rest keeps to rest unless the place already makes it apt to slide.
  if (verb === "shove") return g.frozen ? { mult: 1, why: "ice to slide on" } : g.water ? { mult: 1, why: "water to bear it" } : { mult: 2, why: "the ground holds what rests on it" };
  if (verb === "light") return g.dark ? { mult: 2, why: "dark all round" } : { mult: 1, why: "daylight to borrow" };
  if (verb === "dim") return g.dark ? { mult: 1, why: "night already" } : g.dull ? { mult: 2, why: "a grey day" } : { mult: 4, why: "full daylight" };
  if (verb === "heat") return g.frozen ? { mult: 6, why: "frozen" } : g.moist >= 35 ? { mult: 4, why: "soaked" } : g.moist >= 10 ? { mult: 2, why: "damp" } : { mult: 1, why: "dry" };
  if (verb === "chill") return g.temp < 5 ? { mult: 1, why: "already cold" } : g.temp < 20 ? { mult: 2, why: "mild" } : g.temp < 40 ? { mult: 3, why: "warm" } : { mult: 5, why: "hot" };
  if (verb === "wet") return g.frozen ? { mult: 3, why: "locked in ice" } : g.water || g.rain > 0 ? { mult: 1, why: "water at hand" } : { mult: 2, why: "only the air to draw on" };
  return g.rain > 0 ? { mult: 4, why: "against the rain" } : g.moist >= 35 ? { mult: 2, why: "soaked through" } : { mult: 1, why: "little to drive off" };
}

export interface WorkingPlan {
  key: string;
  cost: number;
  difficulty: number;
  ticks: number;
  /** strength on a clean success */
  strength: number;
}

export function planWorking(verb: WorkVerb, form: WorkForm, n: number, dist: number, skill: number, known: boolean, mult: number): WorkingPlan {
  const v = VERBS[verb];
  const f = WORK_FORMS[form];
  const reach = f.reach + f.perTile * dist;
  // Tenths of mana × percentages; one rounding up at the end.
  const cost = Math.ceil((v.base10 * INTENSITY[n] * reach * mult * (known ? 100 : UNTAUGHT_COST) * understandingPct(skill)) / 10000000);
  return { key: workingKey(verb, form, n), cost, difficulty: 5 + 5 * n + f.difficulty + (known ? 0 : UNTAUGHT_DIFFICULTY) + 5 * (mult - 1), ticks: f.ticks, strength: v.strength * INTENSITY[n] };
}

/** Strength actually delivered for an outcome band 2–4. */
export function delivered(strength: number, band: number): number {
  return band === 4 ? Math.floor((strength * 125) / 100) : band === 2 ? Math.floor((strength * 60) / 100) : strength;
}

// ----- overdraw (magic.md §4): spending past an empty reserve spends your own future -----

/** Strain taken per point of mana overdrawn. */
export const STRAIN_PER_MANA = 3;
/** Above this strain, each further ten points closes a point of capacity for good. */
export const STRAIN_HARM = 30;
export const STRAIN_FATAL = 100;

export interface Overdraw {
  short: number;
  strain: number;
  /** points of mana capacity lost for good */
  capLoss: number;
  fatal: boolean;
}

/** What a working would cost beyond the reserve. Disclosed in full before the character commits. */
export function overdraw(mana: number, cost: number, strain: number): Overdraw {
  const short = Math.max(0, cost - mana);
  const next = strain + STRAIN_PER_MANA * short;
  const capLoss = Math.floor(Math.max(0, next - STRAIN_HARM) / 10) - Math.floor(Math.max(0, strain - STRAIN_HARM) / 10);
  return { short, strain: next, capLoss, fatal: next >= STRAIN_FATAL };
}

export function strainWord(strain: number): string {
  return strain <= 0 ? "" : strain < STRAIN_HARM ? "strained" : strain < 60 ? "burned hollow" : "near the end of yourself";
}
