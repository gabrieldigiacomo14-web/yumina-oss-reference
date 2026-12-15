// The vale and its neighbours (P2 step 1; world-simulation.md §2, economy-and-professions.md §2; DEC-0049).
// Two neighbouring regions are simulated at market level: Sallowmouth, the Vessarine-held port 75 km
// downriver, and Ansel's Weir, the mill town 20 km upstream. Barge fleets carry goods between each
// of them and Hollin. A fleet buys where a good is cheap and sells where it last heard the good was
// dear: what it knows of prices elsewhere is as old as its last visit, so shortages are answered
// late, and news travels only as fast as the barges. Tolls at Tolbridge and the region's own event
// rules can choke the trade; nothing here is scripted beyond those rules.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";
import { GOOD, GOODS, GP, marketDay, priceIn, REGION_ID, SP } from "./market.ts";
import type { Region } from "./market.ts";
import { PORT_TEACHERS, teachersYear } from "./carriers.ts";
import { eventsDay, makeWith } from "./events.ts";
import type { PortTeacher } from "./carriers.ts";

/** Kilograms a unit weighs in a barge. Bread and ale do not travel; tinder is not worth the room. */
export const WEIGHT: Record<string, number> = { grain: 30, eel: 1, cheese: 1, charcoal: 10, iron: 5, knife: 1, store: 1, cloak: 2 };
export const TRADED = Object.keys(WEIGHT);
const SPREAD = 10;

/** What the middle vale itself makes, in percent of the base table, now that iron, stores and cloth come by river. */
export const VALE_MAKE: Record<string, number> = { grain: 105, iron: 29, store: 0, cloak: 20 };

/** What the land gives, however many work it: the fields, the fen and the pasture (DEC-0056). */
export const LAND_BOUND: Record<string, number> = { grain: 110, eel: 110, cheese: 110, tinder: 120 };

/**
 * The vale's making and using follow its people (DEC-0056): each mouth uses its share, each pair
 * of hands makes its share, but the fields and the fen give only so much however many work them.
 * `pct` is the vale's headcount in percent of what it was when the world began.
 */
export function valeEconomy(pct: number): { mk: Record<string, number>; us: Record<string, number> } {
  const mk: Record<string, number> = {}, us: Record<string, number> = {};
  for (const g of GOODS) {
    us[g.id] = pct;
    const hands = LAND_BOUND[g.id] !== undefined ? Math.min(pct, LAND_BOUND[g.id]) : pct;
    mk[g.id] = Math.floor(((VALE_MAKE[g.id] ?? 100) * hands) / 100);
  }
  return { mk, us };
}

export interface Neighbour extends Region {
  name: string;
  /** people there who teach, and copies of the Lector's primer for sale (carriers.ts) */
  teachers?: PortTeacher[];
  books?: number;
  /** percent of value taken at Tolbridge on goods crossing it (Sallowmouth only) */
  toll?: number;
  /** temporary changes to what it makes: event rules (`until` is a day) */
  fx?: { good: string; mk: number; until: number }[];
  chron: { day: number; text: string }[];
}

export interface Fleet {
  id: string;
  name: string;
  /** the far end of its route; the near end is always Hollin */
  far: string;
  /** where it is now, or where it is going if `arrive` lies ahead */
  at: string;
  arrive: number;
  cap: number;
  cash: number;
  load: Record<string, number>;
  /** prices as last seen at each end: what it trades on */
  seen: Record<string, Record<string, number>>;
  /** the last day of news taken from each end */
  heard: Record<string, number>;
  news: { from: string; day: number; text: string }[];
  /** laid up until this day (a lost barge being replaced) */
  idle?: number;
  /** the last day it put in at Hollin: a passenger can still catch it that day */
  lastIn?: number;
}

export interface Trade {
  fleets: Fleet[];
}

export const NEIGHBOURS: Record<string, { name: string; mk: Record<string, number>; us: Record<string, number>; toll?: number; days: [number, number] }> = {
  // A port of about 4,000: bakes and brews its own, buys barley and cheese, sends iron, stores and knives up.
  sallowmouth: {
    name: "Sallowmouth",
    mk: { bread: 20, ale: 20, grain: 5, eel: 10, cheese: 0, tinder: 10, charcoal: 10, iron: 160, knife: 100, store: 200, cloak: 0 },
    us: { bread: 20, ale: 20, grain: 15, eel: 15, cheese: 15, tinder: 10, charcoal: 20, iron: 43, knife: 50, store: 100, cloak: 30 },
    toll: 10,
    days: [3, 5], // down, up
  },
  // The mill town at the head of barge traffic: grain mills and the fulling mill; cloth comes down from it.
  "ansels-weir": {
    name: "Ansel's Weir",
    mk: { bread: 12, ale: 12, grain: 20, eel: 0, cheese: 20, tinder: 10, charcoal: 30, iron: 0, knife: 0, store: 0, cloak: 130 },
    us: { bread: 12, ale: 12, grain: 15, eel: 5, cheese: 12, tinder: 10, charcoal: 15, iron: 15, knife: 10, store: 0, cloak: 10 },
    days: [2, 1], // up, down
  },
};

/** Days aboard each way: [from Hollin, back to Hollin]. */
export function passageDays(far: string): [number, number] {
  const d = NEIGHBOURS[far].days;
  return [d[0] + 1, d[1] + 1];
}
/** A passenger's fare, keep aboard included, in coppers. */
export const FARE: Record<string, number> = { sallowmouth: 30, "ansels-weir": 10 };
export const PORT_SPREAD = SPREAD;

/**
 * Sallowmouth deals in Vessarine coin. A Compact purse goes through a changer, who takes 5 in the
 * hundred each way (as in the director's Eldoria), and a point more for every ten of the Tolbridge toll:
 * when Vessary and the Compact are at odds, Compact silver is trusted less (DEC-0053).
 */
export function changerCut(w: World, town: string): number {
  if (town !== "sallowmouth") return 0;
  return 5 + Math.floor((neighbour(w, town).toll ?? 0) / 10);
}

export function neighbour(w: World, id: string): Neighbour {
  return w.regions[id] as Neighbour;
}

export function trade(w: World): Trade {
  return w.regions.trade as Trade;
}

function newNeighbour(id: string, day: number): Neighbour {
  const d = NEIGHBOURS[id];
  const stock = Object.fromEntries(GOODS.map((g) => [g.id, Math.floor((g.stock * (d.us[g.id] ?? 0)) / 100)]));
  const n: Neighbour = { id, day, name: d.name, stock, purse: 2000 * SP, mk: { ...d.mk }, us: { ...d.us }, chron: [], fx: [] };
  if (d.toll !== undefined) n.toll = d.toll;
  return n;
}

/** Carriers of knowledge in the towns: added to new games and old saves alike. */
function installCarriers(n: Neighbour): void {
  if (!n.teachers) n.teachers = (PORT_TEACHERS[n.id] ?? []).map((t) => ({ ...t }));
  if (n.id === "sallowmouth" && n.books === undefined) n.books = 2;
}

function newFleet(id: string, name: string, far: string, cap: number, now: number): Fleet {
  return { id, name, far, at: REGION_ID, arrive: now, cap, cash: 10 * GP, load: {}, seen: {}, heard: {}, news: [] };
}

/** Put the neighbours and their fleets into a world that has none (new games and old saves alike). */
export function installTrade(w: World, day: number): void {
  const r = w.regions[REGION_ID] as Region;
  if (!r.mk) r.mk = { ...VALE_MAKE };
  for (const id in NEIGHBOURS) if (!w.regions[id]) w.regions[id] = newNeighbour(id, day);
  for (const id in NEIGHBOURS) installCarriers(neighbour(w, id));
  if (!w.regions.trade) {
    const t: Trade = { fleets: [newFleet("down-barges", "the Sallowmouth barges", "sallowmouth", 80000, day), newFleet("weir-barges", "the Weir barges", "ansels-weir", 40000, day + 1)] };
    // They start knowing both ends' prices as they are today.
    for (const f of t.fleets) for (const end of [REGION_ID, f.far]) f.seen[end] = pricesAt(w.regions[end] as Region);
    w.regions.trade = t;
  }
}

export function pricesAt(r: Region): Record<string, number> {
  return Object.fromEntries(TRADED.map((g) => [g, priceIn(r, g)]));
}

const buyAt = (r: Region, g: string) => Math.ceil((priceIn(r, g) * (100 + SPREAD)) / 100);
const sellAt = (r: Region, g: string) => Math.floor((priceIn(r, g) * (100 - SPREAD)) / 100);
const tollOf = (w: World, f: Fleet) => neighbour(w, f.far).toll ?? 0;

/** The day's trade: neighbours' markets and event rules, fleets arriving, selling, buying and setting off. */
export function tradeDay(w: World, day: number, hollinNews: (text: string) => void): void {
  for (const id in NEIGHBOURS) {
    const n = neighbour(w, id);
    n.fx = (n.fx ?? []).filter((e) => e.until > day);
    eventsDay(w, n, day, (text) => n.chron.push({ day, text }));
    n.mk = makeWith(NEIGHBOURS[id].mk, n);
    marketDay(n, day);
    n.purse += Math.trunc((2000 * SP - n.purse) / 50);
    rules(w, n, day);
    // Carriers: teachers age and die; a Sallowmouth copyist makes a primer every season or so.
    if (day % 360 === 180) teachersYear(w, id, n.teachers ?? [], day, n.chron);
    if (id === "sallowmouth" && (n.books ?? 0) < 3 && worldDraw(w, 90, "copyist", day) === 0) n.books = (n.books ?? 0) + 1;
    if (n.chron.length > 40) n.chron.splice(0, n.chron.length - 40);
  }
  const hollin = w.regions[REGION_ID] as Region;
  hollin.purse += Math.trunc((384 * SP - hollin.purse) / 50);
  for (const f of trade(w).fleets) {
    if (f.idle && f.idle > day) continue;
    if (f.arrive > day) continue;
    arrive(w, f, day, hollinNews);
    depart(w, f, day, hollinNews);
  }
}

function arrive(w: World, f: Fleet, day: number, hollinNews: (text: string) => void): void {
  const here = w.regions[f.at] as Region;
  // Sell the whole load at what this market will pay, as far as its dealers' coin goes.
  for (const g in f.load) {
    let q = f.load[g];
    const each = sellAt(here, g);
    if (each > 0) q = Math.min(q, Math.floor(here.purse / each));
    else q = 0;
    here.stock[g] += q;
    here.purse -= q * each;
    f.cash += q * each;
    f.load[g] -= q;
    if (!f.load[g]) delete f.load[g];
  }
  f.seen[f.at] = pricesAt(here);
  if (f.at === REGION_ID) f.lastIn = day;
  // Unsold goods stay aboard. News comes ashore at Hollin; the far end's news goes aboard.
  if (f.at === REGION_ID) {
    for (const n of f.news) hollinNews(`Word from ${n.from} (${day - n.day} days old): ${n.text}`);
    f.news = [];
  } else {
    const n = neighbour(w, f.at);
    const since = f.heard[f.at] ?? -1;
    for (const e of n.chron) if (e.day > since) f.news.push({ from: n.name, day: e.day, text: e.text });
    f.heard[f.at] = day;
  }
  if (f.cash > 20 * GP) f.cash = 20 * GP; // the owners take the rest home
}

function depart(w: World, f: Fleet, day: number, hollinNews: (text: string) => void): void {
  const fromId = f.at;
  const toId = fromId === REGION_ID ? f.far : REGION_ID;
  const here = w.regions[fromId] as Region;
  const toll = tollOf(w, f);
  let room = f.cap - Object.entries(f.load).reduce((a, [g, q]) => a + q * WEIGHT[g], 0);
  // What each kilogram would earn, on what it last heard of prices at the other end.
  const there = f.seen[toId] ?? {};
  const margin = (g: string) => Math.floor(((Math.floor(((there[g] ?? 0) * (100 - SPREAD) * (100 - toll)) / 10000) - buyAt(here, g)) * 1000) / WEIGHT[g]);
  for (const g of [...TRADED].sort((a, b) => margin(b) - margin(a) || (a < b ? -1 : 1))) {
    if (margin(g) <= 0 || room <= 0) break;
    const each = buyAt(here, g);
    const q = Math.max(0, Math.min(Math.floor(room / WEIGHT[g]), Math.floor(here.stock[g] / 5), Math.floor(f.cash / each)));
    if (q <= 0) continue;
    here.stock[g] -= q;
    here.purse += q * each;
    f.cash -= q * each;
    f.load[g] = (f.load[g] ?? 0) + q;
    room -= q * WEIGHT[g];
  }
  // Tolbridge takes its share of what crosses it, in coin.
  if (toll > 0) {
    const value = Object.entries(f.load).reduce((a, [g, q]) => a + q * priceIn(here, g), 0);
    f.cash = Math.max(0, f.cash - Math.floor((value * toll) / 100));
  }
  const days = NEIGHBOURS[f.far].days;
  const out = fromId === REGION_ID;
  f.at = toId;
  f.arrive = day + (out ? days[0] : days[1]) + 1; // a day in port loading
  // The river is not safe: about one passage in 150 loses a barge and its cargo.
  if (worldDraw(w, 150, "barge", f.id, day) === 0 && Object.keys(f.load).length) {
    const what = Object.keys(f.load).map((g) => GOOD[g].name).join(", ");
    f.load = {};
    f.idle = day + 20;
    f.arrive = day + 20;
    const text = `One of ${f.name} went down ${out ? "below Hollin" : "above Tolbridge"} with its cargo (${what}).`;
    if (out) hollinNews(text); // the crew walk back with the news
    else neighbour(w, f.far).chron.push({ day, text });
  }
}

/** Event rules for the neighbours: few, each with a cause, a chance and an end (world-simulation.md §5). */
function rules(w: World, n: Neighbour, day: number): void {
  const roll = (rule: string) => worldDraw(w, 10000, "rule", n.id, rule, day);
  if (n.id === "sallowmouth") {
    const toll = n.toll ?? 0;
    if (toll < 40 && roll("toll-up") < 30) {
      n.toll = toll + 10;
      n.chron.push({ day, text: `The Vessarine customs at Tolbridge have raised the toll to ${n.toll} in the hundred.` });
    } else if (toll > 0 && roll("toll-down") < 20) {
      n.toll = toll - 10;
      n.chron.push({ day, text: `The toll at Tolbridge is down to ${n.toll} in the hundred.` });
    }
    if (!n.fx!.some((e) => e.good === "iron") && roll("iron-late") < 12) {
      n.fx!.push({ good: "iron", mk: 0, until: day + 45 });
      n.chron.push({ day, text: "The iron ships are late into Sallowmouth this year; no bar iron is coming ashore." });
    }
  }
  if (n.id === "ansels-weir" && !n.fx!.some((e) => e.good === "cloak") && roll("mill-fire") < 25) {
    n.fx!.push({ good: "cloak", mk: 0, until: day + 60 });
    n.chron.push({ day, text: "The fulling mill at Ansel's Weir has burned. There will be little new cloth this season." });
  }
}
