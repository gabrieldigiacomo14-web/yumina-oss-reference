// The headless stability run (world-simulation.md §6): the game's own daily regional event,
// day after day, with nobody playing and nothing on the map moving. Everything that happens to
// the vale and its neighbours happens here exactly as it would in play; only the minute-by-minute
// life on the map (walking, talking, the player) is left out.
import { createGame, newWorld, player } from "./rules.ts";
import { DAY, HOUR, type World } from "../../uwe/src/world.ts";
import { region } from "./market.ts";
import { holderOf } from "./offices.ts";
import { openKinds, ROUTES } from "./carriers.ts";
import { NEIGHBOURS, pricesAt } from "./trade.ts";

export interface YearRow {
  year: number;
  people: number;
  byPeople: Record<string, number>;
  households: number;
  housed: number;
  crowd: number;
  reeve: boolean;
  /** share of all household savings held by the richest tenth and by the richest household, in percent */
  top10: number;
  top1: number;
  chronicle: number;
  /** household-days hungry in the year, per thousand */
  hungry: number;
  /** births and deaths in the year */
  births: number;
  deaths: number;
  fen: number;
  bread: number;
  grain: number;
  /** each route table entry: how many kinds of carrier remain */
  routes: Record<string, number>;
  neighbourPrices: Record<string, Record<string, number>>;
}

export interface StabilityResult {
  seed: number;
  years: YearRow[];
  start: { people: number; byPeople: Record<string, number> };
  texts: string[];
  bytes: number;
  ms: number;
}

function census(w: World) {
  const com = region(w).com!;
  const byPeople: Record<string, number> = {};
  for (const h of com.hh) byPeople[h.pe] = (byPeople[h.pe] ?? 0) + h.m.length;
  const crowd = com.rest.n[0] + com.rest.n[1] + com.rest.n[2];
  byPeople.human = (byPeople.human ?? 0) + crowd;
  const people = Object.values(byPeople).reduce((a, b) => a + b, 0);
  return { people, byPeople, households: com.hh.length, housed: people - crowd, crowd };
}

function wealthShares(w: World): { top10: number; top1: number } {
  const purses = region(w).com!.hh.map((h) => Math.max(0, h.$ ?? 0)).sort((a, b) => b - a);
  const total = purses.reduce((a, b) => a + b, 0);
  if (!total) return { top10: 0, top1: 0 };
  const tenth = Math.max(1, Math.round(purses.length / 10));
  const sum = (n: number) => purses.slice(0, n).reduce((a, b) => a + b, 0);
  return { top10: Math.round((sum(tenth) * 100) / total), top1: Math.round((sum(1) * 100) / total) };
}

/** Run one world for `years` years of regional days. Deterministic in the seed. */
export function runStability(seed: number, years: number, keepTexts = false): StabilityResult {
  const t0 = Date.now();
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w);
  p.pending = "dead"; // nobody is playing: the player takes no part in the vale's life
  const regionDay = g.engine.handlers["region.day"];
  const mootSit = g.engine.handlers["moot.sit"];
  const ctx = { engine: g.engine, halt: () => {} } as any;
  const com = region(w).com!;
  let chronicle = 0, hungry = 0, hhDays = 0, b0 = com.births, d0 = com.deaths;
  const texts: string[] = [];
  const push = com.chron.push;
  com.chron.push = function (...items: any[]) {
    chronicle += items.length;
    if (keepTexts) for (const it of items) texts.push(`${Math.floor(it.day / 360)}: ${it.text}`);
    return push.apply(this, items);
  };
  const start = census(w);
  const rows: YearRow[] = [];
  const first = Math.floor(w.core.now / DAY) + 1;
  for (let day = first; day < first + years * 360; day++) {
    w.core.q = [];
    w.core.now = day * DAY + 3 * HOUR;
    regionDay(w, "world", ctx);
    // A moot called today sits at midday; nobody on the green speaks, and it votes.
    if (w.core.q.some((e: any) => e[2] === "moot.sit")) {
      w.core.now = day * DAY + 12 * HOUR;
      mootSit(w, "world", ctx);
    }
    w.log.length = 0;
    for (const h of com.hh) hungry += h.hu ? 1 : 0;
    hhDays += com.hh.length;
    if ((day - first + 1) % 360 === 0) {
      const c = census(w);
      const neighbourPrices: Record<string, Record<string, number>> = {};
      for (const id of Object.keys(NEIGHBOURS)) if (w.regions[id]) neighbourPrices[id] = pricesAt(w.regions[id] as any);
      rows.push({
        year: (day - first + 1) / 360,
        ...c,
        reeve: !!holderOf(w, "reeve"),
        ...wealthShares(w),
        chronicle,
        hungry: Math.floor((hungry * 1000) / Math.max(1, hhDays)),
        births: com.births - b0,
        deaths: com.deaths - d0,
        fen: com.fen?.level ?? 0,
        bread: region(w).stock.bread,
        grain: region(w).stock.grain,
        routes: Object.fromEntries(Object.keys(ROUTES).map((k) => [k, openKinds(w, k).length])),
        neighbourPrices,
      });
      chronicle = hungry = hhDays = 0;
      b0 = com.births;
      d0 = com.deaths;
    }
  }
  w.core.q = [];
  return { seed, years: rows, start, texts, bytes: JSON.stringify(w).length, ms: Date.now() - t0 };
}
