// Obligations and contracts: deferred consequences with disclosed terms.
// One mechanism for exchanges, bargains, trials, loans, oaths and jobs.
import { schedule } from "./engine.ts";
import type { Ctx, Engine } from "./engine.ts";
import type { World } from "./world.ts";
import { logEvent, newId } from "./world.ts";

export type ContractState = "offered" | "active" | "due" | "settled" | "failed" | "declined";

/** A term is data; the game registers how each kind of term is applied and described. */
export interface Term {
  kind: string;
  [k: string]: unknown;
}

export interface Contract {
  id: string;
  form: string;
  /** who is bound; parties[0] is the one who accepts */
  parties: string[];
  /** what fixed the terms: a rite, a place, an object, an entity */
  binding: string;
  /** applied on acceptance */
  grant: Term[];
  /** applied on acceptance when `priceAt` is "accept", else when the contract falls due or completes */
  price: Term[];
  priceAt: "accept" | "end";
  /** applied when a trial is completed */
  reward?: Term[];
  /** ticks from acceptance until the grant ends; 0 = no time limit */
  duration: number;
  /** for trials: how many qualifying events are needed, and how many are done */
  need?: number;
  done?: number;
  /** tag that qualifying events must carry */
  qualifies?: string;
  state: ContractState;
  t0?: number;
  title: string;
}

export interface TermKind {
  apply(w: World, c: Contract, t: Term, ctx: Ctx): void;
  /** Undo a grant when the contract ends (e.g. remove a borrowed skill). */
  revoke?(w: World, c: Contract, t: Term, ctx: Ctx): void;
  describe(t: Term): string;
}

export class Contracts {
  kinds: Record<string, TermKind> = {};
  onChange: (w: World, c: Contract, ctx: Ctx) => void = () => {};

  constructor(engine: Engine) {
    engine.on("contract.end", (w, id: string, ctx) => {
      const c = w.contracts[id] as Contract | undefined;
      if (c && c.state === "active") this.end(w, c, ctx, c.need === undefined);
    });
    engine.command("contract.accept", {
      validate: (w, cmd) => {
        const c = w.contracts[cmd.id] as Contract | undefined;
        return !c ? "no-contract" : c.state !== "offered" ? "not-offered" : null;
      },
      apply: (w, cmd, ctx) => this.accept(w, w.contracts[cmd.id] as Contract, ctx),
    });
    engine.command("contract.decline", {
      validate: (w, cmd) => {
        const c = w.contracts[cmd.id] as Contract | undefined;
        return !c ? "no-contract" : c.state !== "offered" ? "not-offered" : null;
      },
      apply: (w, cmd, ctx) => {
        const c = w.contracts[cmd.id] as Contract;
        c.state = "declined";
        this.onChange(w, c, ctx);
      },
    });
  }

  kind(name: string, k: TermKind): this {
    this.kinds[name] = k;
    return this;
  }

  offer(w: World, c: Omit<Contract, "id" | "state">): Contract {
    const full: Contract = { ...c, id: newId(w, "k"), state: "offered" };
    w.contracts[full.id] = full;
    return full;
  }

  /** The disclosure shown before acceptance, built from the same data that is enforced. */
  disclose(c: Contract): { title: string; binding: string; grant: string[]; price: string[]; reward: string[]; conditions: string[] } {
    const d = (ts: Term[] | undefined) => (ts ?? []).map((t) => this.kinds[t.kind].describe(t));
    const conditions: string[] = [];
    if (c.duration > 0) conditions.push("Lasts " + describeTicks(c.duration) + ".");
    if (c.need !== undefined) conditions.push("Complete " + c.need + " qualifying " + (c.qualifies ?? "events") + (c.duration > 0 ? " within that time." : "."));
    conditions.push(c.priceAt === "accept" ? "The price is paid on acceptance, whatever happens next." : "The price falls due when this ends.");
    return { title: c.title, binding: c.binding, grant: d(c.grant), price: d(c.price), reward: d(c.reward), conditions };
  }

  accept(w: World, c: Contract, ctx: Ctx): void {
    c.state = "active";
    c.t0 = w.core.now;
    if (c.need !== undefined) c.done = 0;
    for (const t of c.grant) this.kinds[t.kind].apply(w, c, t, ctx);
    if (c.priceAt === "accept") for (const t of c.price) this.kinds[t.kind].apply(w, c, t, ctx);
    if (c.duration > 0) schedule(w, w.core.now + c.duration, "contract.end", c.id);
    logEvent(w, "contract.accepted", { id: c.id, title: c.title });
    this.onChange(w, c, ctx);
    // Nothing left to wait for: the grant stands, the price is paid, the matter is closed.
    if (c.duration === 0 && c.need === undefined && c.priceAt === "accept") {
      c.state = "settled";
      logEvent(w, "contract.settled", { id: c.id, title: c.title });
    }
  }

  /** Report a qualifying event (for trials). Completes the trial when enough are done. */
  progress(w: World, tag: string, party: string, ctx: Ctx): void {
    for (const id in w.contracts) {
      const c = w.contracts[id] as Contract;
      if (c.state !== "active" || c.need === undefined || c.qualifies !== tag || c.parties[0] !== party) continue;
      c.done = (c.done ?? 0) + 1;
      if (c.done >= c.need) this.end(w, c, ctx, true);
      else this.onChange(w, c, ctx);
    }
  }

  end(w: World, c: Contract, ctx: Ctx, success: boolean): void {
    for (const t of c.grant) this.kinds[t.kind].revoke?.(w, c, t, ctx);
    if (c.priceAt === "end") for (const t of c.price) this.kinds[t.kind].apply(w, c, t, ctx);
    if (success && c.reward) for (const t of c.reward) this.kinds[t.kind].apply(w, c, t, ctx);
    c.state = success ? "settled" : "failed";
    logEvent(w, success ? "contract.settled" : "contract.failed", { id: c.id, title: c.title });
    this.onChange(w, c, ctx);
  }
}

export function describeTicks(t: number): string {
  const s = Math.round(t / 10);
  if (s < 120) return s + " seconds";
  if (s < 7200) return Math.round(s / 60) + " minutes";
  if (s < 172800) return Math.round(s / 3600) + " hours";
  return Math.round(s / 86400) + " days";
}
