// Money and the regional market (04-systems/economy-and-professions.md §1–§2).
// Prices are not a table: they follow from stock and daily use, updated once a game day.
// Money (DEC-0046): copper, silver and gold at a hundred to one, as in the director's Eldoria.
// Every sum is kept as a single whole number of coppers, so change is always exact; silver and
// gold exist only in how a sum is shown and counted out. A labourer earns about a dozen coppers
// a day, so a silver is a week's work and a gold piece is years of it: Hollin seldom sees one.
import type { World } from "../../uwe/src/world.ts";

export const CP = 1;
export const SP = 100 * CP;
export const GP = 100 * SP;

function parts(q: number): [number, number, number] {
  return [Math.floor(q / GP), Math.floor((q % GP) / SP), q % SP];
}

/** A sum in prose: "1 sp 50 cp", "18 cp", "2 gp 5 cp". */
export function money(q: number): string {
  const neg = q < 0;
  const [g, s, c] = parts(Math.abs(q));
  const out = [g ? g + " gp" : "", s ? s + " sp" : "", c || (!g && !s) ? c + " cp" : ""].filter(Boolean).join(" ");
  return (neg ? "−" : "") + out;
}

/** A purse as the ledger shows it: "0 gp | 1 sp | 50 cp". */
export function purse(q: number): string {
  const [g, s, c] = parts(Math.max(0, q));
  return `${g} gp | ${s} sp | ${c} cp`;
}

export interface Good {
  id: string;
  name: string;
  unit: string;
  /** price in coppers when the region holds its target cover */
  base: number;
  /** days of supply at which the price is the base price */
  cover: number;
  /** how sharply price answers scarcity: 1 = square root, 2 = linear, 4 = square */
  steep: 1 | 2 | 4;
  /** units made per day in each month (index 0 = Icebreak), and used per day */
  make: number[];
  use: number;
  stock: number;
  /** what eating one unit restores: [nourishment, spirits] */
  food?: [number, number];
}

const all = (n: number): number[] => new Array(12).fill(n);

// The middle Sallow Vale, about 21,000 people. Placeholder quantities.
export const GOODS: Good[] = [
  { id: "bread", name: "small loaf", unit: "loaf", base: 2, cover: 3, steep: 4, make: all(21000), use: 21000, stock: 63000, food: [30, 1] },
  { id: "grain", name: "barley", unit: "bushel", base: 20, cover: 230, steep: 1, make: [0, 0, 0, 0, 0, 14000, 7000, 0, 0, 0, 0, 0], use: 1750, stock: 402500 },
  { id: "ale", name: "small ale", unit: "quart", base: 1, cover: 10, steep: 2, make: all(30000), use: 30000, stock: 300000, food: [5, 3] },
  { id: "eel", name: "smoked eel", unit: "eel", base: 3, cover: 60, steep: 2, make: [200, 200, 300, 400, 400, 500, 1500, 2500, 800, 300, 200, 200], use: 620, stock: 30000, food: [35, 4] },
  { id: "cheese", name: "hard cheese", unit: "wedge", base: 4, cover: 90, steep: 2, make: [300, 900, 1200, 1200, 1100, 900, 700, 400, 200, 100, 100, 200], use: 610, stock: 40000, food: [25, 3] },
  { id: "tinder", name: "reed-down tinder", unit: "handful", base: 1, cover: 30, steep: 1, make: all(900), use: 900, stock: 27000 },
  { id: "charcoal", name: "charcoal", unit: "sack", base: 12, cover: 60, steep: 2, make: all(120), use: 120, stock: 7200 },
  { id: "iron", name: "bar iron", unit: "bar", base: 60, cover: 120, steep: 2, make: all(14), use: 14, stock: 1680 },
  { id: "knife", name: "plain knife", unit: "knife", base: 40, cover: 300, steep: 1, make: all(6), use: 6, stock: 1800 },
  { id: "store", name: "mana store (sealed glass phial)", unit: "phial", base: 150, cover: 300, steep: 1, make: all(1), use: 1, stock: 240 },
  { id: "cloak", name: "wool cloak", unit: "cloak", base: 96, cover: 300, steep: 1, make: all(5), use: 5, stock: 1500 },
];
export const GOOD: Record<string, Good> = Object.fromEntries(GOODS.map((g) => [g.id, g]));

export interface Region {
  id: string;
  day: number;
  stock: Record<string, number>;
  /** coin the market's dealers can pay out, in coppers */
  purse: number;
  /** weather, households, the rest of the town and the chronicle (region.ts) */
  com?: import("./region.ts").Community;
  /** for a neighbouring region (trade.ts): what it makes and uses, in percent of the vale's, by good */
  mk?: Record<string, number>;
  us?: Record<string, number>;
}

export const REGION_ID = "sallow-mid";

export function newRegion(day: number): Region {
  return { id: REGION_ID, day, stock: Object.fromEntries(GOODS.map((g) => [g.id, g.stock])), purse: 384 * SP };
}

export function region(w: World): Region {
  return w.regions[REGION_ID] as Region;
}

function isqrt(n: number): number {
  let r = Math.floor(Math.sqrt(n));
  while (r * r > n) r--;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
}

/** Price multiplier in thousandths, from days of cover against the target: 250 … 6000. */
export function scarcity(g: Good, stock: number, usePct: number = 100): number {
  const coverDays1000 = Math.floor((Math.max(0, stock) * 1000) / Math.max(1, Math.floor((g.use * usePct) / 100)));
  const r = Math.min(40000, Math.floor((g.cover * 1000000) / Math.max(1, coverDays1000))); // target / cover, in thousandths
  const m = g.steep === 2 ? r : g.steep === 4 ? Math.floor((r * r) / 1000) : isqrt(r * 1000);
  return Math.max(250, Math.min(6000, m));
}

/** The regional price of one unit, in coppers. */
export function price(w: World, id: string): number {
  return priceIn(region(w), id);
}

/** How scarce a good is in a region's market, counting how many people there use it. */
export function scarcityIn(r: Region, id: string): number {
  return scarcity(GOOD[id], r.stock[id], r.us?.[id] ?? 100);
}

/** The price of one unit in any region's market, in coppers. */
export function priceIn(r: Region, id: string): number {
  const g = GOOD[id];
  return Math.max(1, Math.round((g.base * scarcity(g, r.stock[id], r.us?.[id] ?? 100)) / 1000));
}

/** The sixth day is market day: more dealers, a narrower spread. */
export function isMarketDay(day: number): boolean {
  return day % 6 === 5;
}

/** What the player pays and receives at the stall. The spread is the dealers' living. */
export function quote(w: World, id: string, day: number): { buy: number; sell: number } {
  const p = price(w, id);
  const spread = isMarketDay(day) ? 8 : 20;
  return { buy: Math.max(1, Math.ceil((p * (100 + spread)) / 100)), sell: Math.floor((p * (100 - spread)) / 100) };
}

/** The share of a harvest day's grain the weather allows, in percent: lodged by storms, sprouting in the rain. Averages about 102 over a summer. */
export const HARVEST: Record<string, number> = { clear: 125, cloud: 110, fog: 95, rain: 70, storm: 30, snow: 0, frost: 60 };

/**
 * The barley harvest as the vale sees it (DEC-0064): each harvest day's weather is tallied, and when
 * the last sheaf is in (the first of Brightening) it is called poor, thin, fair or good. Returns what is said.
 */
export function harvestDay(com: { harvest?: { sum: number; n: number } }, day: number, sky: string): { text: string; grade: string } | null {
  const doy = day % 360;
  if (doy >= 150 && doy < 210) {
    const h = (com.harvest ??= { sum: 0, n: 0 });
    if (doy === 150) [h.sum, h.n] = [0, 0];
    h.sum += HARVEST[sky] ?? 100;
    h.n++;
    return null;
  }
  if (doy !== 210 || !com.harvest || com.harvest.n === 0) return null;
  const avg = Math.floor(com.harvest.sum / com.harvest.n);
  const tenths = Math.round((avg * 10) / 102);
  const grade = avg < 80 ? "poor" : avg < 95 ? "thin" : avg < 110 ? "fair" : "good";
  com.harvest = { sum: 0, n: 0 };
  const said = grade === "poor" ? "Bread will be dear before the thaw." : grade === "thin" ? "Bread will cost more by winter." : grade === "good" ? "Bread will be cheap this winter." : "There will be bread enough.";
  return { grade, text: `The barley is in, and the harvest is ${grade}: about ${tenths} in ten of a usual year. ${said}` };
}

/** How much of the usual bread the bakers can make, in percent, when barley is dear: they buy what they can afford. */
export function bakingPct(grainScarcity: number): number {
  return grainScarcity <= 1500 ? 100 : Math.max(60, Math.floor(150000 / grainScarcity));
}

/** One day of making and using, in the daily regional event. Order of goods does not matter. */
export function marketDay(r: Region, day: number): void {
  const month = Math.floor((day % 360) / 30);
  const sky = r.com?.wx.kind;
  const bake = bakingPct(scarcityIn(r, "grain"));
  for (const g of GOODS) {
    let make = Math.floor((g.make[month] * (r.mk?.[g.id] ?? 100)) / 100);
    const base = Math.floor((g.use * (r.us?.[g.id] ?? 100)) / 100);
    // The harvest is the weather's (world-simulation.md §2 step 3); bread is the barley's.
    if (g.id === "grain" && make > 0 && sky) make = Math.floor((make * HARVEST[sky]) / 100);
    if (g.id === "bread") make = Math.floor((make * bake) / 100);
    // When a good is scarce people use less of it; when it is plentiful, more.
    const m = scarcity(g, r.stock[g.id], r.us?.[g.id] ?? 100);
    // Plenty is used freely too: fed to beasts, brewed, wasted, left to spoil.
    const use = m > 2000 ? Math.floor((base * 70) / 100) : m > 1300 ? Math.floor((base * 85) / 100) : m < 600 ? Math.floor((base * 125) / 100) : m < 800 ? Math.floor((base * 110) / 100) : base;
    r.stock[g.id] = Math.max(0, r.stock[g.id] + make - use);
  }
  r.day = day;
}
