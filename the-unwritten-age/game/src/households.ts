// Households earn and spend at the valley's prices (04-systems/economy-and-professions.md §2;
// world-simulation.md §2 steps 3–5; DEC-0041). A household keeps its savings in farthings;
// its earners work at their trade, at a day's pay that follows the price of what they make;
// everyone eats bread at the day's price. Wealth bands, and hunger, follow from the savings.
// The valley's stocks stand for about 21,000 people, so these 48 households do not move them:
// prices reach the households, not the other way round. The harvest moves prices.
import type { World } from "../../uwe/src/world.ts";
import { worldDraw } from "../../uwe/src/resolve.ts";
import { GOOD, scarcity } from "./market.ts";
import type { Region } from "./market.ts";
import { bandOf } from "./region.ts";
import type { Community, Household } from "./region.ts";

/** A working adult's day's pay in farthings at the base price of what the trade makes. */
export const WAGE: Record<string, number> = {
  farmer: 14, labourer: 12, carter: 16, weaver: 14, tanner: 14, baker: 14, cooper: 16, thatcher: 14, alewife: 14, shepherd: 12, miller: 18, wheelwright: 18, mason: 18,
  "eel-fisher": 13, "reed-cutter": 11, "basket-maker": 12, fowler: 11, ferryman: 13, "peat-cutter": 11,
};
/** What a trade's pay follows: the price of this good, in proportion. */
const SELLS: Record<string, string> = { farmer: "grain", baker: "bread", miller: "grain", alewife: "ale", "eel-fisher": "eel", shepherd: "cheese", "reed-cutter": "tinder" };
/** Loaves a day, by life stage: child, adult, elder. */
const LOAVES = [1, 2, 1];
/** Savings at which each wealth band begins, in farthings. */
export const BAND_AT = [0, 60, 240, 960, 3840];
/** How far a household can run into debt before it simply goes without. */
export const DEBT_LIMIT = -120;

export function bandFor(savings: number): number {
  let b = 0;
  for (let i = 1; i < BAND_AT.length; i++) if (savings >= BAND_AT[i]) b = i;
  return b;
}

/** The day's price of a good, in thousandths of its base price. */
function priceRatio(r: Region, id: string): number {
  return scarcity(GOOD[id], r.stock[id]);
}

export interface DayBook {
  income: number;
  food: number;
  upkeep: number;
}

/** One household's day. Returns its book for tests and the chronicle. */
export function householdDay(w: World, r: Region, h: Household, day: number): DayBook {
  if (h.$ === undefined) h.$ = BAND_AT[h.w] + (h.w < 4 ? worldDraw(w, BAND_AT[h.w + 1] - BAND_AT[h.w], "hh.$", h.id) : 0);
  const sells = SELLS[h.tr];
  const pay = Math.floor(((WAGE[h.tr] ?? 9) * (sells ? priceRatio(r, sells) : 1000)) / 1000);
  const loaf = Math.max(1, Math.round((GOOD.bread.base * priceRatio(r, "bread")) / 1000));
  let halves = 0; // earners, in halves: an elder works half a day
  let loaves = 0;
  h.m.forEach((born, i) => {
    const band = bandOf(h.pe, day - born);
    loaves += LOAVES[band];
    if (h.s.includes(h.k[i])) return;
    if (band === 1) halves += 2;
    else if (band === 2) halves += 1;
  });
  const income = Math.floor((halves * pay) / 2);
  const food = loaves * loaf;
  // What is put by is spent down slowly (clothes, rent, tithe, a cow): savings settle near thirty days' surplus.
  const upkeep = h.$ > 0 ? Math.floor(h.$ / 30) : 0;
  const before = h.$;
  h.$ = Math.max(DEBT_LIMIT, h.$ + income - food - upkeep);
  // Hungry when today's bread could not be paid for in full.
  h.hu = before + income - upkeep < food;
  h.w = bandFor(h.$);
  return { income, food, upkeep };
}

export function householdsDay(w: World, r: Region, c: Community, day: number): void {
  for (const h of c.hh) householdDay(w, r, h, day);
}
