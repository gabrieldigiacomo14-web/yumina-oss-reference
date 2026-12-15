// A workshop of the player's own (DEC-0059; institutions.md §6, economy-and-professions.md §3).
// The back room of the old tollhouse, where the player lodges, can be leased from the moot with the
// reeve's leave, fitted with a hearth and an anvil, and worked without the smith's fee. Rent falls
// due each market day; two weeks unpaid and the lease lapses and the reeve takes the anvil against
// the debt. Households bring orders; kept orders bring more, missed ones fewer.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import type { Community } from "./region.ts";

/** Where the anvil and the hearth stand: inside the tollhouse, by the cot. */
export const SHOP_ANVIL: [number, number] = [8, 17];
export const SHOP_HEARTH: [number, number] = [6, 17];
/** A week's rent in coppers: a workshop is worth about two and a half cottages, and a cottage's year is 288 cp. */
export const SHOP_RENT = 13;
export const FIT_COST = { hearth: 150, anvil: 400 };
/** Hours of work to fit each part (the hearth is built; the anvil is carried in and set). */
export const FIT_HOURS = { hearth: 6, anvil: 1 };
/** What the reeve asks of someone before giving leave to work a trade in Hollin. */
export const LEAVE = { trust: 5, repute: 10 };
/** The back room bought outright from the moot (DEC-0066): about three years' rent, and two orders kept first. */
export const SHOP_PRICE = 2000;
export const BUY_AFTER_KEPT = 2;
/** A hand's wage for a week at the workshop: a labourer's day is about two coppers (SYS-ECON §1). */
export const HAND_WAGE = 12;
/** Where a hand stands to work: beside the anvil. */
export const HAND_SPOT: [number, number] = [7, 17];

export interface Hand {
  id: string;
  since: number;
  /** wages owed and not paid */
  owed: number;
  made: number;
  /** the hand's smithing, learned at the player's anvil (DEC-0069); absent in older saves means 5 */
  skill?: number;
}

/** A hand starts knowing little of the forge, whatever they did before. */
export const HAND_START_SKILL = 5;
/** A hand learns from the master's work only up to the master's own skill, and never past 60 in P1. */
export const HAND_SKILL_CAP = 60;

/**
 * The quality of one piece from a hand with this skill and discipline, for a draw r in 0..99:
 * good (3) once they know the work, plain (2) more often as they learn, otherwise poor (1).
 */
export function handQuality(skill: number, discipline: number, r: number): number {
  if (skill >= 35 && r < skill - 30) return 3;
  return r < Math.min(95, 35 + Math.trunc(discipline / 2) + Math.trunc(skill / 2)) ? 2 : 1;
}

/** What one piece teaches the hand: more when the master is well ahead of them. */
export function handLearns(skill: number, master: number): number {
  const cap = Math.min(HAND_SKILL_CAP, master);
  if (skill >= cap) return skill;
  return Math.min(cap, skill + (master >= skill + 10 ? 2 : 1));
}

export interface Order {
  id: number;
  /** the household that asked, and who came */
  hh: string;
  who: string;
  form: string;
  price: number;
  due: number;
}

export interface Shop {
  since: number;
  hearth: boolean;
  anvil: boolean;
  /** rent owed and not yet paid */
  owed: number;
  orders: Order[];
  kept: number;
  missed: number;
  seq: number;
  /** bought outright: no rent (DEC-0066) */
  owned?: boolean;
  hand?: Hand | null;
  /** made pieces set out for sale at the tollhouse door */
  forSale?: string[];
}

export const newShop = (day: number): Shop => ({ since: day, hearth: false, anvil: false, owed: 0, orders: [], kept: 0, missed: 0, seq: 0, hand: null, forSale: [] });
export const fitted = (s: Shop | null | undefined) => !!s && s.hearth && s.anvil;

/** What a trade would ask a smith for. */
const WANTS: Record<string, string> = { farmer: "sickle", shepherd: "knife", carter: "hatchet", wheelwright: "hammer", cooper: "hammer", mason: "hammer", thatcher: "sickle", "reed-cutter": "sickle", "basket-maker": "knife", "eel-fisher": "knife", "peat-cutter": "hatchet" };

/** Out of 100: the chance a household brings an order this week. Custom follows keeping one's word. */
export function custom(s: Shop): number {
  return Math.max(10, Math.min(80, 35 + 10 * s.kept - 15 * s.missed));
}

/**
 * The market day's business for the workshop: rent falls due, late orders lapse, and perhaps a new
 * one comes. `value` prices a fair piece of a form. Returns lines to tell the player; `lapsed` is
 * true when the lease ended for want of rent.
 */
export function shopWeek(w: World, s: Shop, com: Community, day: number, coins: number, value: (form: string) => number, name: (h: any) => string): { lines: string[]; paid: number; lapsed: boolean; wage: number; quit: string | null } {
  const lines: string[] = [];
  let paid = 0;
  if (!s.owned) {
    s.owed += SHOP_RENT;
    paid = Math.min(coins, s.owed);
    s.owed -= paid;
    if (paid) lines.push(`The reeve's man comes for the workshop rent: you pay ${paid} cp${s.owed ? `, and still owe ${s.owed} cp` : ""}.`);
    if (s.owed >= 2 * SHOP_RENT) {
      lines.push("Two weeks' rent is owing. The reeve ends your lease of the tollhouse back room and has the anvil carried off against the debt.");
      return { lines, paid, lapsed: true, wage: 0, quit: null };
    }
  }
  // The hand's wage comes after the rent; a hand left two weeks unpaid walks out.
  let wage = 0;
  let quit: string | null = null;
  if (s.hand) {
    s.hand.owed += HAND_WAGE;
    wage = Math.min(coins - paid, s.hand.owed);
    s.hand.owed -= wage;
    if (s.hand.owed >= 2 * HAND_WAGE) {
      quit = s.hand.id;
      s.hand = null;
    }
  }
  for (const o of s.orders.filter((x) => x.due < day)) {
    s.missed++;
    lines.push(`${o.who} has given up waiting for the ${o.form} and gone to the forge instead.`);
  }
  s.orders = s.orders.filter((x) => x.due >= day);
  if (fitted(s) && s.orders.length < 3 && worldDraw(w, 100, "shop.order", day) < custom(s)) {
    const live = com.hh.filter((h) => h.m.length > 0);
    if (live.length) {
      const h = live[worldDraw(w, live.length, "shop.who", day)];
      const form = WANTS[h.tr] ?? "knife";
      const o: Order = { id: ++s.seq, hh: h.id, who: name(h), form, price: Math.ceil((value(form) * 110) / 100), due: day + 12 };
      s.orders.push(o);
      lines.push(`${o.who} stops at the tollhouse: they want a ${form} within twelve days, and will pay ${o.price} cp for plain work or better.`);
    }
  }
  return { lines, paid, lapsed: false, wage, quit };
}

/** Whether someone would take work at the workshop: grown, not keeping an office, from a household that could use the wage, and not against the player. */
export function wouldHire(n: { born?: number; office?: string; sick?: boolean; dead?: boolean; hh?: string; rel: { trust: number; aff: number } }, day: number, band: number | undefined): string | null {
  if (n.dead || n.sick) return "they-cannot";
  if (!n.hh || n.born === undefined || day - n.born < 16 * 360) return "not-of-age";
  if (n.office) return "they-have-an-office";
  if (n.rel.trust < 0 || n.rel.aff < -10) return "they-want-nothing-from-you";
  if (band !== undefined && band >= 3) return "they-have-no-need-of-a-wage";
  return null;
}
