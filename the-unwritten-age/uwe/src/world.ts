// The world store: all state is plain JSON. No classes or functions in state.

/** [time, sequence, kind, data] */
export type Ev = [number, number, string, unknown];

export interface Core {
  /** state schema version */
  v: number;
  seed: number;
  /** current time in ticks (1 tick = 0.1 game second) */
  now: number;
  /** next event sequence number */
  seq: number;
  /** min-heap of scheduled events ordered by (time, sequence) */
  q: Ev[];
  /** number of events executed so far (used to place recorded commands exactly) */
  done: number;
  nextId: number;
  /** attempt counters for keyed draws: key -> [window index, attempts] */
  attempts: Record<string, [number, number]>;
}

export interface Ent {
  id: string;
  kind: string;
  [k: string]: unknown;
}

export interface LogEntry {
  t: number;
  k: string;
  d?: unknown;
}

/** Top-level keys are save domains: each is stored as its own variable. */
export interface World {
  core: Core;
  ents: Record<string, Ent>;
  maps: Record<string, unknown>;
  regions: Record<string, unknown>;
  contracts: Record<string, unknown>;
  log: LogEntry[];
  [domain: string]: unknown;
}

export const TICKS_PER_SECOND = 10;
export const SECOND = 10;
export const MINUTE = 600;
export const HOUR = 36000;
export const DAY = 864000;
export const MONTH = 30 * DAY;
export const YEAR = 360 * DAY;

export const SCHEMA_VERSION = 1;

export function createWorld(seed: number): World {
  return {
    core: { v: SCHEMA_VERSION, seed: seed >>> 0, now: 0, seq: 0, q: [], done: 0, nextId: 1, attempts: {} },
    ents: {},
    maps: {},
    regions: {},
    contracts: {},
    log: [],
  };
}

export function newId(w: World, prefix: string): string {
  return prefix + (w.core.nextId++).toString(36);
}

export function addEnt(w: World, kind: string, props: Record<string, unknown>, id?: string): Ent {
  const e: Ent = { ...props, id: id ?? newId(w, kind[0]), kind };
  w.ents[e.id] = e;
  return e;
}

const LOG_LIMIT = 200;
export function logEvent(w: World, k: string, d?: unknown): void {
  w.log.push(d === undefined ? { t: w.core.now, k } : { t: w.core.now, k, d });
  if (w.log.length > LOG_LIMIT) w.log.splice(0, w.log.length - LOG_LIMIT);
}

export interface Calendar {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  season: number;
  slot: string;
}

const SLOTS = ["night", "night", "night", "night", "night", "dawn", "dawn", "morning", "morning", "morning", "morning", "midday", "midday", "afternoon", "afternoon", "afternoon", "afternoon", "evening", "evening", "evening", "evening", "night", "night", "night"];

/** Placeholder calendar: 12 months of 30 days. The game supplies names and the start year. */
export function calendar(t: number, startYear: number = 1): Calendar {
  const dayIndex = Math.floor(t / DAY);
  const inDay = t - dayIndex * DAY;
  const doy = dayIndex % 360;
  const hour = Math.floor(inDay / HOUR);
  return {
    year: startYear + Math.floor(dayIndex / 360),
    month: Math.floor(doy / 30) + 1,
    day: (doy % 30) + 1,
    hour,
    minute: Math.floor((inDay % HOUR) / MINUTE),
    season: Math.floor(doy / 90),
    slot: SLOTS[hour],
  };
}
