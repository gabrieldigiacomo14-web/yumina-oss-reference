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
}

export const newShop = (day: number): Shop => ({ since: day, hearth: false, anvil: false, owed: 0, orders: [], kept: 0, missed: 0, seq: 0 });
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
export function shopWeek(w: World, s: Shop, com: Community, day: number, coins: number, value: (form: string) => number, name: (h: any) => string): { lines: string[]; paid: number; lapsed: boolean } {
  const lines: string[] = [];
  s.owed += SHOP_RENT;
  const paid = Math.min(coins, s.owed);
  s.owed -= paid;
  if (paid) lines.push(`The reeve's man comes for the workshop rent: you pay ${paid} cp${s.owed ? `, and still owe ${s.owed} cp` : ""}.`);
  if (s.owed >= 2 * SHOP_RENT) {
    lines.push("Two weeks' rent is owing. The reeve ends your lease of the tollhouse back room and has the anvil carried off against the debt.");
    return { lines, paid, lapsed: true };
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
  return { lines, paid, lapsed: false };
}
