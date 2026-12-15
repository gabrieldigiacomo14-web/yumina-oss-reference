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
import { bandOf, LIFE, memberName } from "./region.ts";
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

// ----- new households (world-simulation.md §3; DEC-0042) -----

/** A grown child sets up house, on average, about two and a half years after they are able to. */
export const LEAVE_ODDS = 900;
/** The most households the state keeps at the household level; beyond this the young go to the crowd. */
export const MAX_HOUSEHOLDS = 120;

interface Mover {
  h: Household;
  i: number;
}

/** Grown children: adults who are not one of the household's two eldest adults, young enough to marry, and well. */
function grownChildren(h: Household, day: number): number[] {
  const life = LIFE[h.pe];
  const adults = h.m.map((b, i) => [b, i] as [number, number]).filter(([b]) => bandOf(h.pe, day - b) === 1).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return adults.slice(2).map(([, i]) => i).filter((i) => day - h.m[i] < (life.adult + 14) * 360 && !h.s.includes(h.k[i]));
}

/** A head of household left alone while still young enough to marry again: the one adult, under 45. */
function loneHead(h: Household, day: number): number {
  const adults = h.m.map((b, i) => i).filter((i) => bandOf(h.pe, day - h.m[i]) === 1);
  return adults.length === 1 && day - h.m[adults[0]] < 45 * 360 && !h.s.includes(h.k[adults[0]]) ? adults[0] : -1;
}

function origin(h: Household, i: number): [string, number] {
  return h.o?.[h.k[i]] ?? [h.id, h.k[i]];
}

/** Take a member out of their household, with a quarter of what it has put by. Returns their birth day and the money. */
function takeOut(h: Household, i: number): { born: number; from: [string, number]; dowry: number } {
  const from = origin(h, i);
  const born = h.m[i];
  const serial = h.k[i];
  h.m.splice(i, 1);
  h.k.splice(i, 1);
  if (h.o) delete h.o[serial];
  const dowry = Math.max(0, Math.floor((h.$ ?? 0) / 4));
  h.$ = (h.$ ?? 0) - dowry;
  return { born, from, dowry };
}

/**
 * Once a day: grown children marry and found households of their own, a pair from two
 * households of the same people, or now and then someone alone. People shown on the map
 * keep their place and their name; the map entity is pointed at their new household.
 */
export function formHouseholds(w: World, c: Community & { nextHh?: number }, day: number, moved: (from: [string, number], to: [string, number]) => void = () => {}): void {
  if (c.hh.length >= MAX_HOUSEHOLDS) return;
  const ready: Mover[] = [];
  for (const h of c.hh) for (const i of grownChildren(h, day)) ready.push({ h, i });
  for (const a of ready) {
    if (c.hh.length >= MAX_HOUSEHOLDS) return;
    if (a.h.k[a.i] === undefined) continue; // already gone today
    const [ah, as] = origin(a.h, a.i);
    if (worldDraw(w, LEAVE_ODDS, "leave", ah, as, day) !== 0) continue;
    const partners = ready.filter((b) => b.h !== a.h && b.h.pe === a.h.pe && b.h.k[b.i] !== undefined && grownChildren(b.h, day).includes(b.i));
    // Someone widowed young may be the match instead: then the newcomer marries into their household.
    const lone = c.hh.filter((h) => h !== a.h && h.pe === a.h.pe && loneHead(h, day) >= 0);
    const pick = worldDraw(w, partners.length + lone.length + 1, "match", ah, as, day);
    if (pick >= partners.length && pick < partners.length + lone.length) {
      const into = lone[pick - partners.length];
      const head = memberName(w, into, into.k[loneHead(into, day)]);
      const name = memberName(w, a.h, a.h.k[a.i]);
      const old: [string, number] = [a.h.id, a.h.k[a.i]];
      const x = takeOut(a.h, a.i);
      const serial = into.n++;
      into.m.push(x.born);
      into.k.push(serial);
      into.o = { ...(into.o ?? {}), [serial]: x.from };
      into.$ = (into.$ ?? 0) + x.dowry;
      into.w = bandFor(into.$);
      moved(old, [into.id, serial]);
      c.chron.push({ day, text: `${name} has married ${head} and gone to live with them.` });
      if (c.chron.length > 40) c.chron.splice(0, c.chron.length - 40);
      continue;
    }
    const alone = pick === partners.length + lone.length || partners.length === 0;
    if (alone && worldDraw(w, 100, "alone", ah, as, day) >= 15) continue;
    const b = alone ? null : partners[pick];
    if (c.nextHh === undefined) c.nextHh = 1 + Math.max(...c.hh.map((h) => Number(h.id.slice(1)) || 0), 47);
    const id = "h" + c.nextHh++;
    const nameA = memberName(w, a.h, a.h.k[a.i]);
    const nameB = b ? memberName(w, b.h, b.h.k[b.i]) : "";
    const oldA: [string, number] = [a.h.id, a.h.k[a.i]];
    const oldB: [string, number] | null = b ? [b.h.id, b.h.k[b.i]] : null;
    // Take the later index first if both are in one household (they never are: partners come from another).
    const x = takeOut(a.h, a.i);
    const y = b ? takeOut(b.h, b.i) : null;
    const h: Household = { id, pl: a.h.pl, pe: a.h.pe, tr: a.h.tr, w: 0, m: [x.born], k: [0], s: [], n: 1, $: x.dowry, o: { 0: x.from } };
    moved(oldA, [id, 0]);
    if (y && oldB) {
      h.m.push(y.born);
      h.k.push(1);
      h.n = 2;
      h.o![1] = y.from;
      h.$! += y.dowry;
      moved(oldB, [id, 1]);
    }
    h.w = bandFor(h.$!);
    c.hh.push(h);
    c.chron.push({ day, text: b ? `${nameA} and ${nameB} were married and have set up house together.` : `${nameA} has left home and set up house alone.` });
    if (c.chron.length > 40) c.chron.splice(0, c.chron.length - 40);
  }
}
