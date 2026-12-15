// The event-scheduled clock and the command pipeline (DEC-0005, DIR-29).
// Advancing time runs scheduled events in (time, sequence) order. Nothing
// depends on how often or in what slices time is advanced.
import type { Ev, World } from "./world.ts";

export interface Ctx {
  engine: Engine;
  /** Ask the clock to stop after the current event (a decision is needed). */
  halt(reason: string, data?: unknown): void;
}

export type Handler = (w: World, data: any, ctx: Ctx) => void;

export interface Command {
  type: string;
  [k: string]: unknown;
}

export interface CommandDef {
  /** Returns a reason when the command is not allowed, else null. Must not change state. */
  validate(w: World, cmd: any): string | null;
  /** Applies the command. Runs only after validate passed. */
  apply(w: World, cmd: any, ctx: Ctx): unknown;
}

export interface Receipt {
  ok: boolean;
  t: number;
  error?: string;
  result?: unknown;
}

export interface AdvanceResult {
  now: number;
  events: number;
  halt?: { reason: string; data?: unknown };
}

function less(a: Ev, b: Ev): boolean {
  return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
}

export function schedule(w: World, t: number, kind: string, data?: unknown): void {
  const c = w.core;
  if (t < c.now) t = c.now;
  const ev: Ev = [t, c.seq++, kind, data === undefined ? null : data];
  const q = c.q;
  let i = q.length;
  q.push(ev);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (!less(ev, q[p])) break;
    q[i] = q[p];
    i = p;
  }
  q[i] = ev;
}

function pop(q: Ev[]): Ev {
  const top = q[0];
  const last = q.pop() as Ev;
  const n = q.length;
  if (n > 0) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && less(q[c + 1], q[c])) c++;
      if (!less(q[c], last)) break;
      q[i] = q[c];
      i = c;
    }
    q[i] = last;
  }
  return top;
}

export class Engine {
  handlers: Record<string, Handler> = {};
  commands: Record<string, CommandDef> = {};
  private pendingHalt: { reason: string; data?: unknown } | undefined;
  private ctx: Ctx;

  constructor() {
    this.ctx = {
      engine: this,
      halt: (reason, data) => {
        if (!this.pendingHalt) this.pendingHalt = { reason, data };
      },
    };
  }

  on(kind: string, h: Handler): this {
    this.handlers[kind] = h;
    return this;
  }

  command(type: string, def: CommandDef): this {
    this.commands[type] = def;
    return this;
  }

  /** Time of the next scheduled event, or Infinity. */
  nextTime(w: World): number {
    return w.core.q.length ? w.core.q[0][0] : Infinity;
  }

  /**
   * Run events up to and including time `t`. Stops early when a handler asks
   * for a halt, or after `maxEvents` (to bound work per frame). The clock ends
   * at `t`, or at the time of the event that halted or exhausted the budget.
   */
  advanceTo(w: World, t: number, maxEvents: number = Infinity): AdvanceResult {
    const c = w.core;
    let n = 0;
    this.pendingHalt = undefined;
    while (c.q.length && c.q[0][0] <= t) {
      if (n >= maxEvents) return { now: c.now, events: n };
      const ev = pop(c.q);
      c.now = ev[0];
      const h = this.handlers[ev[2]];
      if (!h) throw new Error("No handler for event kind: " + ev[2]);
      h(w, ev[3], this.ctx);
      c.done++;
      n++;
      if (this.pendingHalt) {
        const halt = this.pendingHalt;
        this.pendingHalt = undefined;
        return { now: c.now, events: n, halt };
      }
    }
    if (t > c.now) c.now = t;
    return { now: c.now, events: n };
  }

  /** Act -> Resolve -> Commit. Narration, if any, happens after this returns. */
  exec(w: World, cmd: Command): Receipt {
    const def = this.commands[cmd.type];
    if (!def) return { ok: false, t: w.core.now, error: "unknown-command" };
    const err = def.validate(w, cmd);
    if (err) return { ok: false, t: w.core.now, error: err };
    this.pendingHalt = undefined;
    const result = def.apply(w, cmd, this.ctx);
    this.pendingHalt = undefined;
    return { ok: true, t: w.core.now, result };
  }
}

/** A recorded input: game time, number of events executed before it, and the command. */
export type Recorded = [number, number, Command];

export function record(w: World, cmd: Command): Recorded {
  return [w.core.now, w.core.done, cmd];
}

/** Runs to time `t`, but no further than `done` executed events. Halts are passed through. */
export function advanceExactly(engine: Engine, w: World, t: number, done: number = Infinity): void {
  for (;;) {
    const budget = done - w.core.done;
    if (budget <= 0) break;
    const r = engine.advanceTo(w, t, budget);
    if (r.halt) continue;
    if (w.core.q.length === 0 || w.core.q[0][0] > t) break;
  }
  if (w.core.now < t) w.core.now = t;
}

/** Replays recorded commands onto a world, then runs to `endTime`. */
export function replay(engine: Engine, w: World, script: Recorded[], endTime: number): void {
  for (const [t, done, cmd] of script) {
    advanceExactly(engine, w, t, done);
    engine.exec(w, cmd);
  }
  advanceExactly(engine, w, endTime);
}

/**
 * A recurring event: runs `fn` and schedules itself again one `period` later.
 * Used for the regional (daily) and global (monthly) tiers (DEC-0009).
 * Start it with schedule(w, firstTime, kind, id).
 */
export function recurring(engine: Engine, kind: string, period: number, fn: (w: World, id: any, index: number, ctx: Ctx) => void): void {
  engine.on(kind, (w, id, ctx) => {
    fn(w, id, Math.floor(w.core.now / period), ctx);
    schedule(w, w.core.now + period, kind, id);
  });
}
