// Resolving uncertain actions (DEC-0010) with keyed draws (DEC-0011).
import { drawInt, keyHash, sub } from "./hash.ts";
import type { World } from "./world.ts";

export const BANDS = ["critical-failure", "failure", "partial", "success", "great-success"] as const;
export type Band = 0 | 1 | 2 | 3 | 4;

/** Band limits on the margin: below -40, -40..-11, -10..9, 10..39, 40 and above. */
export function bandOf(margin: number): Band {
  if (margin < -40) return 0;
  if (margin < -10) return 1;
  if (margin < 10) return 2;
  if (margin < 40) return 3;
  return 4;
}

/** Spread from one key: two fair draws of 0..50, minus 50. Range -50..+50. */
export function spread(h: number): number {
  return drawInt(sub(h, 0), 51) + drawInt(sub(h, 1), 51) - 50;
}

/** Exact odds of each band for a base margin (skill + modifiers - difficulty), in parts per 2601. */
export function oddsCounts(base: number): [number, number, number, number, number] {
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (let s = 0; s <= 100; s++) out[bandOf(base + s - 50)] += 51 - Math.abs(s - 50);
  return out;
}

/** Odds as whole percentages that sum to 100 (largest remainders). */
export function oddsPercent(base: number): number[] {
  const c = oddsCounts(base);
  const raw = c.map((x) => (x * 100) / 2601);
  const out = raw.map(Math.floor);
  let rest = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0; rest > 0; i++, rest--) out[order[i % 5][1]]++;
  return out;
}

export interface Check {
  /** Random stream name, e.g. "craft", "combat", "social". */
  stream: string;
  actor: string;
  verb: string;
  target: string;
  /** skill + modifiers - difficulty. Circumstances change this, never the key. */
  base: number;
  /** Length of the time window in ticks. 0 = every attempt is its own draw. */
  window: number;
  /** Most attempts allowed inside one window (default: unlimited). */
  maxAttempts?: number;
}

export interface CheckResult {
  band: Band;
  margin: number;
  attempt: number;
  /** True when no further attempt is allowed in this window. */
  exhausted: boolean;
}

function windowIndex(w: World, window: number): number {
  return window > 0 ? Math.floor(w.core.now / window) : 0;
}

/** How many attempts have been used in the current window. Does not change state. */
export function attemptsUsed(w: World, c: Pick<Check, "actor" | "verb" | "target" | "window">): number {
  const rec = w.core.attempts[c.actor + "|" + c.verb + "|" + c.target];
  if (!rec) return 0;
  return c.window > 0 && rec[0] !== windowIndex(w, c.window) ? 0 : rec[1];
}

/** Resolve one attempt. Records the attempt in state so that a retry is a new draw. */
export function resolveCheck(w: World, c: Check): CheckResult {
  const k = c.actor + "|" + c.verb + "|" + c.target;
  const wi = windowIndex(w, c.window);
  const used = attemptsUsed(w, c);
  const attempt = used + 1;
  w.core.attempts[k] = [wi, attempt];
  const h = keyHash(w.core.seed, c.stream, c.actor, c.verb, c.target, wi, attempt);
  const margin = c.base + spread(h);
  return { band: bandOf(margin), margin, attempt, exhausted: c.maxAttempts !== undefined && attempt >= c.maxAttempts };
}

/** Drop attempt records whose window has passed. Call from a recurring event. */
export function pruneAttempts(w: World, windowOf: (key: string) => number): void {
  for (const k of Object.keys(w.core.attempts)) {
    const win = windowOf(k);
    if (win > 0 && w.core.attempts[k][0] < Math.floor(w.core.now / win)) delete w.core.attempts[k];
  }
}

/** A keyed whole number in [0, n) for the world's own randomness (weather, NPC choices). */
export function worldDraw(w: World, n: number, ...key: (string | number)[]): number {
  return drawInt(keyHash(w.core.seed, ...key), n);
}
