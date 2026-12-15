// The daily regional event beyond the market (04-systems/world-simulation.md §2–3):
// weather, households (level L2) with deterministic expansion into people, the rest of the
// town as counts (L3), health for all of them by one shared set of rates, and a chronicle.
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";

// ----- weather -----

export type WeatherKind = "clear" | "cloud" | "rain" | "storm" | "fog" | "snow" | "frost";
export interface Weather {
  kind: WeatherKind;
  /** degrees added to the season's air */
  temp: number;
  /** 0–100: how hard it wets the ground and anyone out in it */
  rain: number;
  wind: [number, number];
}

const KIND_TEMP: Record<WeatherKind, number> = { clear: 1, cloud: 0, rain: -2, storm: -3, fog: -1, snow: -5, frost: -6 };
const KIND_RAIN: Record<WeatherKind, number> = { clear: 0, cloud: 0, rain: 40, storm: 70, fog: 10, snow: 20, frost: 0 };
/** Weights out of 100 for winter, spring, summer, autumn. */
const SEASON_WEATHER: [WeatherKind, number][][] = [
  [["clear", 20], ["cloud", 28], ["snow", 18], ["frost", 22], ["rain", 8], ["fog", 4]],
  [["clear", 28], ["cloud", 30], ["rain", 24], ["fog", 10], ["frost", 6], ["storm", 2]],
  [["clear", 45], ["cloud", 25], ["rain", 15], ["storm", 10], ["fog", 5]],
  [["clear", 22], ["cloud", 30], ["rain", 28], ["fog", 14], ["storm", 4], ["frost", 2]],
];
const WINDS: [number, number][] = [[1, 0], [1, 0], [1, 0], [1, 1], [1, -1], [0, 1], [0, -1], [-1, 0]];

/** 0 winter (Mast's end to Icebreak), 1 spring, 2 summer, 3 autumn. */
export function weatherSeason(day: number): number {
  const month = Math.floor((((day % 360) + 360) % 360) / 30);
  return month === 0 || month >= 10 ? 0 : month <= 3 ? 1 : month <= 6 ? 2 : 3;
}

/** The weather of a day. Weather lingers: half the time today is like yesterday. */
export function weatherFor(w: World, regionId: string, day: number, prev?: WeatherKind): Weather {
  // The first morning is the one the opening describes: mist on the fen.
  if (day <= 0) return { kind: "fog", temp: -1, rain: 0, wind: [1, 0] };
  const table = SEASON_WEATHER[weatherSeason(day)];
  let kind: WeatherKind = table[0][0];
  if (prev && table.some((t) => t[0] === prev) && worldDraw(w, 100, "wx.stay", regionId, day) < 50) kind = prev;
  else {
    let r = worldDraw(w, 100, "wx", regionId, day);
    for (const [k, n] of table) {
      if (r < n) {
        kind = k;
        break;
      }
      r -= n;
    }
  }
  return { kind, temp: KIND_TEMP[kind] + worldDraw(w, 5, "wx.t", regionId, day) - 2, rain: KIND_RAIN[kind], wind: WINDS[worldDraw(w, WINDS.length, "wx.w", regionId, day)] };
}

const DAWN: Record<WeatherKind, string> = {
  clear: "The day comes up clear.",
  cloud: "A grey, even sky this morning.",
  rain: "Rain since before dawn. The road is mud and the eaves are running.",
  storm: "Wind and hard rain out of the west. Shutters are barred across the town.",
  fog: "Fog off the fen. The far side of the road is gone.",
  snow: "Snow in the night. The valley is white and very quiet.",
  frost: "A hard frost. The ruts ring underfoot and the brook is skinned with ice.",
};
/** What the sky shows the evening before, and what it means to someone who has learned to read it. */
export const SIGNS: Partial<Record<WeatherKind, { seen: string; means: string }>> = {
  storm: { seen: "The swifts are flying low and the wind has backed west.", means: "Foul weather tomorrow, by every sign." },
  snow: { seen: "There is a ring round the moon and the air smells of iron.", means: "Snow tomorrow, like as not." },
  frost: { seen: "The sky is clearing hard and the stars are very sharp.", means: "It will freeze tonight." },
};

/** The kind of weather tomorrow that today's sky gives warning of, if any. */
export function signFor(today: Weather, tomorrow: Weather): WeatherKind | null {
  return tomorrow.kind !== today.kind && SIGNS[tomorrow.kind] ? tomorrow.kind : null;
}

/** What the day looks like at dawn; the sky's sign for tomorrow, read only by those who know it. */
export function weatherLine(today: Weather, tomorrow: Weather, reads: (k: WeatherKind) => boolean = () => true): string {
  const k = signFor(today, tomorrow);
  return DAWN[today.kind] + (k ? " " + SIGNS[k]!.seen + (reads(k) ? " " + SIGNS[k]!.means : "") : "");
}

// ----- people at household level -----

export interface Household {
  id: string;
  /** where: the east end of Hollin, or Withy End */
  pl: "east" | "withy";
  /** people (species) */
  pe: "human" | "oshen";
  tr: string;
  /** wealth band 0 (want) to 4 (plenty) */
  w: number;
  /** day of birth of each member */
  m: number[];
  /** each member's serial: identity is (household, serial) and never changes */
  k: number[];
  /** serials of members who are sick */
  s: number[];
  /** savings in coppers, and whether it could not pay for its bread today (households.ts) */
  $?: number;
  hu?: boolean;
  /** members who came from another household: serial → [household, serial] they were born as, which keeps their given name */
  o?: Record<number, [string, number]>;
  /** next serial */
  n: number;
}

/** Everyone in the town beyond the modelled households, as counts: children, adults, old. */
export interface Crowd {
  n: [number, number, number];
  sick: [number, number, number];
}

export interface ChronicleEntry {
  day: number;
  text: string;
}

export interface Community {
  hh: Household[];
  rest: Crowd;
  wx: Weather;
  chron: ChronicleEntry[];
  /** running totals, for the stability checks */
  births: number;
  deaths: number;
  /** the Greyfen's water and the moot (moot.ts) */
  fen?: import("./moot.ts").Fen;
  moot?: import("./moot.ts").Moot;
}

/** Ages at which adulthood and old age begin (03-world/races.md). */
export const LIFE: Record<string, { adult: number; old: number }> = { human: { adult: 15, old: 60 }, oshen: { adult: 13, old: 50 } };
const YEAR = 360;

export function bandOf(people: string, ageDays: number): 0 | 1 | 2 {
  const l = LIFE[people] ?? LIFE.human;
  return ageDays < l.adult * YEAR ? 0 : ageDays < l.old * YEAR ? 1 : 2;
}

const EAST_TRADES = ["farmer", "farmer", "farmer", "farmer", "labourer", "labourer", "carter", "weaver", "tanner", "baker", "cooper", "thatcher", "alewife", "shepherd", "miller", "wheelwright", "mason"];
const WITHY_TRADES = ["eel-fisher", "eel-fisher", "reed-cutter", "reed-cutter", "basket-maker", "fowler", "ferryman", "peat-cutter"];
const SURNAME: Record<string, string> = { farmer: "Fielder", labourer: "Hale", carter: "Carter", weaver: "Webb", tanner: "Barker", baker: "Baxter", cooper: "Cooper", thatcher: "Thacker", alewife: "Brewer", shepherd: "Herd", miller: "Miller", wheelwright: "Wright", mason: "Mason", "eel-fisher": "Eeler", "reed-cutter": "Reeder", "basket-maker": "Withy", fowler: "Fowler", ferryman: "Ferrier", "peat-cutter": "Turver" };
// Varran given names (03-world/languages-and-religions.md §1.3): short, plain, -en -el -a -in.
const GIVEN = ["Edda", "Josse", "Hale", "Tam", "Brenna", "Oswin", "Kell", "Marten", "Elsa", "Corin", "Jorel", "Senna", "Aldin", "Bera", "Tolen", "Renna", "Hob", "Lissa", "Garin", "Nel", "Odel", "Tessa", "Wat", "Ysa"];

function pickWeighted(r: number, weights: number[]): number {
  for (let i = 0; i < weights.length; i++) {
    if (r < weights[i]) return i;
    r -= weights[i];
  }
  return weights.length - 1;
}

/** The households of the east end and of Withy End on the first day, by keyed draws. */
export function newCommunity(w: World, regionId: string): Community {
  const hh: Household[] = [];
  for (let i = 0; i < 48; i++) {
    const id = "h" + i;
    const withy = i >= 34;
    const pe = withy && i < 44 ? "oshen" : "human";
    const life = LIFE[pe];
    const trades = withy ? WITHY_TRADES : EAST_TRADES;
    const d = (n: number, ...k: (string | number)[]) => worldDraw(w, n, "hh.new", regionId, id, ...k);
    const h: Household = { id, pl: withy ? "withy" : "east", pe, tr: trades[d(trades.length, "tr")], w: pickWeighted(d(100, "w"), [10, 35, 35, 15, 5]), m: [], k: [], s: [], n: 0 };
    const add = (ageYears: number, key: string) => {
      h.m.push(-(ageYears * YEAR + d(YEAR, "day", key)));
      h.k.push(h.n++);
    };
    const adults = d(100, "ad") < 80 ? 2 : 1;
    for (let a = 0; a < adults; a++) add(life.adult + 5 + d(life.old - life.adult - 10, "aa", a), "a" + a);
    const olds = pickWeighted(d(100, "old"), [62, 28, 10]);
    for (let o = 0; o < olds; o++) add(life.old + d(8, "oa", o), "o" + o);
    const kids = adults === 2 ? pickWeighted(d(100, "kid"), [14, 22, 26, 20, 12, 6]) : pickWeighted(d(100, "kid"), [55, 30, 15]);
    for (let c = 0; c < kids; c++) add(d(life.adult, "ka", c), "c" + c);
    hh.push(h);
  }
  // The rest of Hollin: about 1,400 people in the same proportions.
  return { hh, rest: { n: [500, 760, 140], sick: [0, 0, 0] }, wx: weatherFor(w, regionId, 0), chron: [], births: 0, deaths: 0 };
}

/** Human households kept in the record on the first day: 34 at the east end and 4 at Withy End. */
export const KEPT_HUMAN = 38;

/**
 * Promotion (SYS-SIM §3, DEC-0056): when fewer human households are kept than on the first day,
 * a family of the rest of the town takes their place in the record: two grown people and such
 * children as the crowd has, of a trade drawn as on the first day. People move; none are made.
 * The Oshen have no crowd of their own in the vale and are never replenished this way.
 */
export function promoteFromCrowd(w: World, c: Community & { nextHh?: number }, day: number, regionId: string): Household | null {
  if (c.hh.filter((h) => h.pe === "human").length >= KEPT_HUMAN) return null;
  const R = c.rest;
  if (R.n[1] - R.sick[1] < 2) return null;
  if (c.nextHh === undefined) c.nextHh = 1 + Math.max(...c.hh.map((h) => Number(h.id.slice(1)) || 0), 47);
  const id = "h" + c.nextHh++;
  const d = (n: number, ...k: (string | number)[]) => worldDraw(w, n, "hh.up", regionId, id, ...k);
  const h: Household = { id, pl: "east", pe: "human", tr: EAST_TRADES[d(EAST_TRADES.length, "tr")], w: 1, m: [], k: [], s: [], n: 0, $: 60 };
  const add = (ageDays: number) => {
    h.m.push(day - ageDays);
    h.k.push(h.n++);
  };
  for (let a = 0; a < 2; a++) add((20 + d(20, "aa", a)) * YEAR + d(YEAR, "ad", a));
  R.n[1] -= 2;
  const kids = Math.min(R.n[0] - R.sick[0], pickWeighted(d(100, "kid"), [20, 25, 25, 20, 10]));
  for (let k = 0; k < kids; k++) add(d(12, "ka", k) * YEAR + d(YEAR, "kd", k));
  R.n[0] -= kids;
  c.hh.push(h);
  c.chron.push({ day, text: `A family of ${h.tr}s, the ${SURNAME[h.tr] ?? "Hale"}s, have taken a house at the east end.` });
  if (c.chron.length > 40) c.chron.splice(0, c.chron.length - 40);
  return h;
}

/**
 * Oshen kin from the lower river (DEC-0058): the Oshen are about one in eight of the vale, along
 * every reach of the Sallow, and families go where there is clean water for their children. When
 * the Standing Pool is clear and Withy End's Oshen have fallen below 60% of their first count, a
 * family may come up, at most one a year. A drowned Pool draws no one.
 */
export function oshenArrive(w: World, c: Community & { nextHh?: number; p0s?: Record<string, number> }, day: number, regionId: string): Household | null {
  if (!c.fen || c.fen.pool !== "clear" || peoplePct(c, "oshen") >= 60) return null;
  if (worldDraw(w, 100, "oshen.come", regionId, day) >= 50) return null;
  if (c.nextHh === undefined) c.nextHh = 1 + Math.max(...c.hh.map((h) => Number(h.id.slice(1)) || 0), 47);
  const id = "h" + c.nextHh++;
  const d = (n: number, ...k: (string | number)[]) => worldDraw(w, n, "hh.osh", regionId, id, ...k);
  const h: Household = { id, pl: "withy", pe: "oshen", tr: WITHY_TRADES[d(WITHY_TRADES.length, "tr")], w: 1, m: [], k: [], s: [], n: 0, $: 60 };
  for (let a = 0; a < 2; a++) {
    h.m.push(day - (16 + d(16, "aa", a)) * YEAR - d(YEAR, "ad", a));
    h.k.push(h.n++);
  }
  for (let k = pickWeighted(d(100, "kid"), [30, 30, 25, 15]); k > 0; k--) {
    h.m.push(day - d(10, "ka", k) * YEAR - d(YEAR, "kd", k));
    h.k.push(h.n++);
  }
  c.hh.push(h);
  c.chron.push({ day, text: "An Oshen family from the lower Sallow has come to live at Withy End, for the sake of the clean Pool." });
  if (c.chron.length > 40) c.chron.splice(0, c.chron.length - 40);
  return h;
}

export interface Member {
  serial: number;
  name: string;
  /** whole years */
  age: number;
  band: 0 | 1 | 2;
  sick: boolean;
}

/** A member's name: the same for the same household and serial in every load (SYS-SIM §3). */
export function memberName(w: World, h: Household, serial: number): string {
  const [hid, hs] = h.o?.[serial] ?? [h.id, serial];
  const given = GIVEN[worldDraw(w, GIVEN.length, "hh.name", hid, hs)];
  return h.pl === "withy" && h.pe === "oshen" ? `${given} of Withy End` : `${given} ${SURNAME[h.tr] ?? "Hale"}`;
}

/** Expand a household into its people as they are on a given day. */
export function membersOf(w: World, h: Household, day: number): Member[] {
  return h.m.map((born, i) => ({ serial: h.k[i], name: memberName(w, h, h.k[i]), age: Math.floor((day - born) / YEAR), band: bandOf(h.pe, day - born), sick: h.s.includes(h.k[i]) }));
}

export function familyName(h: Household): string {
  return h.pl === "withy" && h.pe === "oshen" ? "a Withy End household" : `the ${SURNAME[h.tr] ?? "Hale"}s`;
}

// ----- health: one set of rates for named people, households and the crowd -----

export interface Conditions {
  /** the fen's fever season, at the fen's edge */
  fever?: boolean;
  /** too poor for fuel in freezing weather */
  cold?: boolean;
  /** too poor for bread at this price */
  hungry?: boolean;
  /** someone who knows wound-herbs and fevers lives near */
  healer?: boolean;
}

/** Chances per 100,000 person-days of a well person falling sick, or dying of age or mishap. */
export function dayRisk(band: 0 | 1 | 2, c: Conditions): { sicken: number; die: number } {
  return { sicken: 80 * (c.fever ? 3 : 1) * (c.cold ? 2 : 1) * (c.hungry ? 2 : 1), die: [4, 1, 22][band] };
}

/** Chances per 100,000 sick-days of recovering or dying. */
export function sickCourse(band: 0 | 1 | 2, c: Conditions): { recover: number; die: number } {
  const die = Math.floor((600 * [150, 100, 250][band] * (c.healer ? 50 : 100) * (c.hungry ? 150 : 100)) / 1000000);
  return { recover: 12000, die };
}

/**
 * One day of health for one named individual (a named person or the player): the same rates
 * as the households and the crowd. Returns what happened.
 */
export function personDay(w: World, key: string, sick: boolean, band: 0 | 1 | 2, c: Conditions, day: number): "fell-sick" | "recovered" | "died" | null {
  const roll = worldDraw(w, 100000, key, day);
  if (sick) {
    const sc = sickCourse(band, c);
    return roll < sc.die ? "died" : roll < sc.die + sc.recover ? "recovered" : null;
  }
  const dr = dayRisk(band, c);
  return roll < dr.die ? "died" : roll < dr.die + dr.sicken ? "fell-sick" : null;
}

/** Chance per 100,000 household-days of a birth, for a household with two adults able to have one. */
export const BIRTH_RATE = 62;

/** The vale's headcount, households and crowd, in percent of what it was when first counted (p0). */
export function headPct(c: Community & { p0?: number }): number {
  const now = c.hh.reduce((a, h) => a + h.m.length, 0) + c.rest.n[0] + c.rest.n[1] + c.rest.n[2];
  c.p0 ??= now;
  return Math.max(10, Math.min(500, Math.floor((now * 100) / Math.max(1, c.p0))));
}

/**
 * Room (DEC-0056): where houses stand empty and land goes begging, people marry younger and have
 * children sooner; where the town is crowded, later. Births in percent of the usual rate, the same
 * for households and the crowd (the fidelity rule).
 */
export function roomFactor(pct: number): number {
  return Math.max(60, Math.min(140, 100 + (100 - pct)));
}

/** One people's headcount in the vale, in percent of their first count: room is felt by each people on its own ground. */
export function peoplePct(c: Community & { p0s?: Record<string, number> }, pe: string): number {
  const now = c.hh.reduce((a, h) => a + (h.pe === pe ? h.m.length : 0), 0) + (pe === "human" ? c.rest.n[0] + c.rest.n[1] + c.rest.n[2] : 0);
  c.p0s ??= {};
  c.p0s[pe] ??= now;
  return Math.max(10, Math.min(500, Math.floor((now * 100) / Math.max(1, c.p0s[pe]))));
}
/** Months (0-based) in which the fen breeds fever: Greening's end to first frosts. */
export function feverSeason(day: number): boolean {
  const month = Math.floor((((day % 360) + 360) % 360) / 30);
  return month >= 4 && month <= 8;
}

export function conditionsFor(wealth: number, day: number, wx: Weather, breadScarcity: number, healer: boolean, couldNotEat?: boolean): Conditions {
  // A household that keeps a ledger is hungry when it could not pay for its bread; the crowd, when bread is dear and it is poor.
  return { fever: feverSeason(day), cold: wealth === 0 && (wx.kind === "frost" || wx.kind === "snow"), hungry: couldNotEat ?? (wealth <= 1 && breadScarcity >= 2000), healer };
}

/** Expected count out of n at a rate per 100,000, with the fraction settled by one keyed draw. */
function countOf(w: World, n: number, rate: number, ...key: (string | number)[]): number {
  const x = n * rate;
  return Math.floor(x / 100000) + (worldDraw(w, 100000, ...key) < x % 100000 ? 1 : 0);
}

function note(c: Community, day: number, text: string): void {
  c.chron.push({ day, text });
  if (c.chron.length > 40) c.chron.splice(0, c.chron.length - 40);
}

/** One day of births, sickness, recovery and death for every household and for the crowd. */
export function healthDay(w: World, c: Community, day: number, breadScarcity: number, healer: boolean): void {
  const rooms: Record<string, number> = {};
  for (const pe of Object.keys(LIFE)) rooms[pe] = roomFactor(peoplePct(c, pe));
  const room = rooms.human;
  for (const h of c.hh) {
    const cond = conditionsFor(h.w, day, c.wx, breadScarcity, healer, h.hu);
    // Withy End sleeps in the damp once the fen is over its platforms (moot.ts MARKS.platforms).
    if (h.pl === "withy" && c.fen && c.fen.level >= 9000) cond.cold = true;
    for (let i = h.m.length - 1; i >= 0; i--) {
      const serial = h.k[i];
      const band = bandOf(h.pe, day - h.m[i]);
      const sickAt = h.s.indexOf(serial);
      const r = worldDraw(w, 100000, "hh.day", h.id, serial, day);
      let dead: string | null = null;
      if (sickAt >= 0) {
        const sc = sickCourse(band, cond);
        if (r < sc.die) dead = cond.fever ? "of the fen fever" : cond.hungry ? "of sickness and want" : "of a sickness";
        else if (r < sc.die + sc.recover) h.s.splice(sickAt, 1);
      } else {
        const dr = dayRisk(band, cond);
        if (r < dr.die) dead = band === 2 ? "of old age" : "by mischance";
        else if (r < dr.die + dr.sicken) h.s.push(serial);
      }
      if (dead) {
        const age = Math.floor((day - h.m[i]) / YEAR);
        note(c, day, `${memberName(w, h, serial)}${h.pl === "withy" && h.pe !== "oshen" ? " of Withy End" : ""}, ${band === 0 ? `a child of ${age}` : `${age} years old`}, died ${dead}.`);
        h.m.splice(i, 1);
        h.k.splice(i, 1);
        if (sickAt >= 0) h.s.splice(h.s.indexOf(serial), 1);
        c.deaths++;
      }
    }
    // A birth needs two adults young enough, and room at the hearth.
    const life = LIFE[h.pe];
    const parents = h.m.filter((b) => day - b >= life.adult * YEAR && day - b < 45 * YEAR).length;
    const kids = h.m.filter((b) => day - b < life.adult * YEAR).length;
    // Oshen children are quickened only in clean still water: in the vale, the Standing Pool (races.md).
    const nursery = h.pe !== "oshen" || !c.fen || c.fen.pool === "clear";
    if (nursery && parents >= 2 && kids < 6 && worldDraw(w, 100000, "hh.birth", h.id, day) < Math.floor((BIRTH_RATE * rooms[h.pe]) / (cond.hungry ? 200 : 100))) {
      h.m.push(day);
      h.k.push(h.n++);
      c.births++;
      note(c, day, `A child was born to ${familyName(h)}${h.pl === "east" ? " at the east end" : ""}.`);
    }
  }
  // Households that have died out are gone; their name is in the chronicle.
  c.hh = c.hh.filter((h) => h.m.length > 0);

  // The crowd: the same rates, applied to counts (the fidelity rule of SYS-SIM §3). Where the
  // households keep books, the crowd goes hungry in the same share as they did today.
  const booked = c.hh.filter((h) => h.hu !== undefined);
  const hungryPm = booked.length ? Math.floor((booked.filter((h) => h.hu).length * 1000) / booked.length) : 0;
  const fed = conditionsFor(2, day, c.wx, breadScarcity, healer);
  const cond = hungryPm > 0 ? { ...fed, hungry: false } : fed;
  const starved = { ...fed, hungry: true };
  const mix = (a: number, b: number) => Math.floor((a * (1000 - hungryPm) + b * hungryPm) / 1000);
  const R = c.rest;
  for (const b of [0, 1, 2] as const) {
    const s0 = sickCourse(b, cond), s1 = sickCourse(b, starved);
    const d0 = dayRisk(b, cond), d1 = dayRisk(b, starved);
    const sc = hungryPm > 0 ? { die: mix(s0.die, s1.die), recover: mix(s0.recover, s1.recover) } : s0;
    const dr = hungryPm > 0 ? { die: mix(d0.die, d1.die), sicken: mix(d0.sicken, d1.sicken) } : d0;
    const sickDie = countOf(w, R.sick[b], sc.die, "crowd.sd", b, day);
    const recover = Math.min(R.sick[b] - sickDie, countOf(w, R.sick[b], sc.recover, "crowd.r", b, day));
    const well = R.n[b] - R.sick[b];
    const die = countOf(w, well, dr.die, "crowd.d", b, day);
    const sicken = Math.min(well - die, countOf(w, well, dr.sicken, "crowd.s", b, day));
    R.sick[b] += sicken - recover - sickDie;
    R.n[b] -= die + sickDie;
    c.deaths += die + sickDie;
  }
  // Aging between bands, and births, at the rates the households show.
  const grow = Math.min(R.n[0] - R.sick[0], countOf(w, R.n[0], Math.floor(100000 / (LIFE.human.adult * YEAR)), "crowd.g", day));
  const age = Math.min(R.n[1] - R.sick[1], countOf(w, R.n[1], Math.floor(100000 / ((LIFE.human.old - LIFE.human.adult) * YEAR)), "crowd.a", day));
  R.n[0] -= grow;
  R.n[1] += grow - age;
  R.n[2] += age;
  // About two adults in three are of an age and a household to have children.
  const born = countOf(w, Math.floor(R.n[1] / 3), Math.floor((BIRTH_RATE * room * (2000 - hungryPm)) / 200000), "crowd.b", day);
  R.n[0] += born;
  c.births += born;
}

export function headcount(c: Community): number {
  return c.hh.reduce((n, h) => n + h.m.length, 0);
}

/** What people are saying: the chronicle of the last twelve days, newest first. */
export function recentNews(c: Community, day: number, max: number = 3): string[] {
  return c.chron.filter((e) => day - e.day <= 12).slice(-max).reverse().map((e) => e.text);
}
