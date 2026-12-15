// Theft, witnesses and the reckoning (04-systems/law-crime-authority.md, P1 scope; DEC-0039).
// There are no courts in P1. A theft is a deed, and it is known to whoever saw it. The keeper of
// the stall, told or seeing it, confronts the thief: compensation, shaming, or a fight. Nothing
// here is scripted: who sees, whether the keeper stands or shouts, and how a fight goes are draws
// and the same combat any fight uses, so a reckoning can end in a death and an empty office.
import type { Engine } from "../../uwe/src/engine.ts";
import type { Ctx } from "../../uwe/src/engine.ts";
import { worldDraw } from "../../uwe/src/resolve.ts";
import type { Space } from "../../uwe/src/space.ts";
import { calendar, DAY, HOUR, logEvent, MINUTE } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { townBody } from "./combat.ts";
import type { FightEnd } from "./encounter.ts";
import { GOOD, money, quote, region } from "./market.ts";
import { holderOf } from "./offices.ts";
import { darkAt } from "./light.ts";
import { deed } from "./people.ts";
import { checkWords, wordsBonus } from "./voice.ts";
import type { Person } from "./people.ts";

export const STALL: [number, number] = [16, 9];

export interface Grudge {
  good: string;
  /** what the good was worth on the day it was taken, in coppers */
  owed: number;
  /** the keeper saw it with their own eyes, rather than being told */
  saw: boolean;
  /** when the keeper knows: at once if they saw it, a little later when told */
  t: number;
}

type Keeper = Person & { grudge?: Grudge | null; refuses?: number; held?: boolean; body?: unknown };
type Thief = { x: number; y: number; map: string; inv: Record<string, number>; coins: number; pending: string | null; fight: unknown; act: { k: string } | null; path: number[]; reckoning?: string | null };

const cheb = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** How likely one onlooker is to see a hand go into the stall, in percent. */
export function noticeChance(dist: number, isKeeper: boolean, inDark: boolean): number {
  const range = inDark ? 2 : 6;
  if (dist > range) return 0;
  return Math.max(5, (dist <= 2 ? 85 : 55) + (isKeeper ? 10 : 0) - (inDark ? 30 : 0));
}

export function keeperOf(w: World): Keeper | null {
  return holderOf(w, "stall") as Keeper | null;
}

/** Why the stall will not deal with the player, if it will not. */
export function refusal(w: World): string | null {
  const k = keeperOf(w);
  return k && (k.refuses ?? 0) > w.core.now ? "the-keeper-will-not-serve-you" : null;
}

export function installTheft(engine: Engine, space: Space, o: { player: (w: World) => Thief; free: (w: World) => string | null; begin: (w: World, p: any, id: string, text?: string) => void }) {
  const say = (w: World, t: string) => logEvent(w, "say", t);
  const short = (n: Person) => n.name.split(" ")[0];
  const people = (w: World) => Object.values(w.ents).filter((e: any) => e.kind === "npc" && !e.dead) as unknown as Keeper[];

  function hold(n: Keeper): void {
    n.held = true;
    n.path = [];
  }
  function release(w: World, n: Keeper): void {
    const p = o.player(w);
    n.held = false;
    n.grudge = null;
    delete n.body;
    p.reckoning = null;
    if (p.pending === "reckoning") p.pending = null;
  }

  /** Named a thief before the whole crossroads: everyone on the map hears it. */
  function shame(w: World, n: Keeper): void {
    for (const x of people(w)) deed(w, x, "shamed", true);
    n.refuses = w.core.now + 10 * DAY;
    say(w, `"Thief!" ${short(n)} calls it across the crossroads, loud enough for the whole lane. Heads turn, and stay turned. "Not at my stall again. Not this side of the Wool Fair."`);
  }

  function reckon(w: World, n: Keeper, ctx: Ctx): void {
    const p = o.player(w);
    hold(n);
    p.path = [];
    p.pending = "reckoning";
    p.reckoning = n.id;
    const g = n.grudge!;
    if (!g.saw) deed(w, n, "stole", true);
    say(w, g.saw ? `${n.name} has you by the wrist. "Put it down. You pay for that ${GOOD[g.good].name}, twice over, or we settle it here."` : `${n.name} steps into your way. "You were seen at my stall. A ${GOOD[g.good].name}. You pay for it, twice over, or we settle it here."`);
    ctx.halt("reckoning", { keeper: n.id });
  }

  engine.command("steal", {
    validate: (w, c) => {
      const p = o.player(w);
      const g = GOOD[c.good];
      if (!g) return "no-such-good";
      if (g.id === "knife" || g.id === "cloak" || g.id === "store") return "too-big-to-palm"; // items, not loose goods
      return o.free(w) ?? (cheb(p, { x: STALL[0], y: STALL[1] }) > 1 ? "not-at-the-stall" : region(w).stock[g.id] < 1 ? "none-there" : null);
    },
    apply: (w, c, ctx) => {
      const p = o.player(w) as any;
      const r = region(w);
      // Darkness where the thief stands: night unless lit, or a working of shadow at any hour.
      const inDark = darkAt(w, w.maps[p.map] as any, p.x, p.y);
      const owed = quote(w, c.good, Math.floor(w.core.now / DAY)).buy;
      r.stock[c.good] -= 1;
      p.inv[c.good] = (p.inv[c.good] ?? 0) + 1;
      p.path = [];
      say(w, inDark ? `You work a shutter loose in the dark and take a ${GOOD[c.good].name}.` : `You palm a ${GOOD[c.good].name} while the stall is busy.`);
      // Every onlooker in range has their own chance to see; the thief is not told who did.
      const keeper = keeperOf(w);
      let seenByKeeper = false;
      let seen = 0;
      for (const n of people(w)) {
        if (n.sick || n.map !== p.map) continue;
        const chance = noticeChance(cheb(p, n), n === keeper, inDark);
        if (chance > 0 && worldDraw(w, 100, "notice", n.id, w.core.now) < chance) {
          deed(w, n, "stole");
          seen++;
          if (n === keeper) seenByKeeper = true;
        }
      }
      space.begin(w, p, "steal", inDark ? 10 * MINUTE : MINUTE);
      if (keeper && !keeper.grudge && (seenByKeeper || seen > 0)) {
        keeper.grudge = { good: c.good, owed, saw: seenByKeeper, t: seenByKeeper ? w.core.now : w.core.now + 2 * HOUR };
        if (seenByKeeper && cheb(p, keeper) <= 6) {
          p.act = null;
          return reckon(w, keeper, ctx);
        }
      }
      say(w, "No one shouts.");
    },
  });

  /** A keeper who has been told finds the thief when next they meet. Called once a game minute. */
  function minute(w: World, ctx: Ctx): void {
    const k = keeperOf(w);
    const p = o.player(w);
    if (!k || !k.grudge || k.held || k.sick || p.pending || p.fight || w.core.now < k.grudge.t) return;
    if (p.act && p.act.k !== "move" && p.act.k !== "idle") return;
    if (cheb(p, k) <= 2 && p.map === k.map) reckon(w, k, ctx);
  }

  /**
   * Onlookers in a brawl (DEC-0047). Before each of the keeper's blows, every grown person within
   * four tiles may step in: the keeper's own household to seize the thief, anyone else to part
   * the two. More likely once blood is drawn, and for the merciful and the bold; a friend of the
   * player is readier to pull them out of it. Nobody is obliged to: most of the time no one moves.
   */
  function intervene(w: World, id: string): { text: string; how: FightEnd } | null {
    const n = w.ents[id] as unknown as Keeper;
    const p = o.player(w) as any;
    if (!n || n.kind !== "npc") return null;
    const day = Math.floor(w.core.now / DAY);
    const blood = [...(p.body?.wounds ?? []), ...((n.body as any)?.wounds ?? [])].some((x: any) => x.severity >= 2);
    for (const x of people(w)) {
      if (x === n || x.sick || x.held || x.map !== p.map || cheb(x, p) > 4) continue;
      if (x.born !== undefined && day - x.born < 14 * 360) continue; // a child shouts, and stays back
      const kin = x.hh !== undefined && x.hh === n.hh;
      const friend = (x.rel?.aff ?? 0) >= 30;
      const chance = 3 + (blood ? 8 : 0) + Math.trunc((x.traits.mercy ?? 0) / 10) + Math.trunc((x.traits.courage ?? 0) / 15) + (kin ? 6 : 0) + (friend ? 6 : 0);
      if (chance <= 0 || worldDraw(w, 100, "step-in", x.id, w.core.now) >= chance) continue;
      deed(w, x, kin ? "seized" : "parted", true);
      if (kin) return { text: `${x.name} comes at you from the side and pins your arms. "Hold still, thief." ${short(n)} lowers the cudgel.`, how: "seized" };
      return { text: friend ? `${x.name} gets between you and hauls you back by the collar. "Enough. Walk away, you fool." ${short(n)} is held off, cursing.` : `${x.name} pushes in between you with both arms out. "Not here. Not with children about." The two of you are pulled apart.`, how: "parted" };
    }
    return null;
  }

  const holds = (p: Thief, g: Grudge) => (p.inv[g.good] ?? 0) > 0;
  /** What paying costs: the good back and its price, or twice its price if it is gone. */
  const costOf = (p: Thief, g: Grudge) => (holds(p, g) ? g.owed : 2 * g.owed);

  engine.command("reckon", {
    validate: (w, c) => {
      const p = o.player(w);
      const n = p.reckoning ? (w.ents[p.reckoning] as unknown as Keeper) : null;
      if (p.pending !== "reckoning" || !n || !n.grudge) return "nothing-to-answer";
      if (c.words !== undefined && !checkWords(c.words)) return "bad-words";
      if (c.choice === "pay") return p.coins < costOf(p, n.grudge) ? "cannot-afford" : null;
      return ["deny", "fight"].includes(c.choice) ? null : "unknown-choice";
    },
    apply: (w, c, ctx) => {
      const p = o.player(w);
      const n = w.ents[p.reckoning!] as unknown as Keeper;
      const g = n.grudge!;
      if (c.choice === "pay") {
        const cost = costOf(p, g);
        const back = holds(p, g);
        if (back) {
          p.inv[g.good] -= 1;
          region(w).stock[g.good] += 1;
        }
        p.coins -= cost;
        region(w).purse += cost;
        deed(w, n, "made-good");
        say(w, `You ${back ? "put it back and " : ""}count out ${money(cost)}. ${short(n)} takes it without a word, then: "Don't make me count my stock twice."`);
        return release(w, n);
      }
      if (c.choice === "deny") {
        // Seen with their own eyes, a keeper stands or shouts; told by someone else, they may doubt the teller.
        // What the player says in denial (DEC-0071) can sow doubt, or steady a keeper's anger, by at most fifteen either way.
        const said = wordsBonus(checkWords(c.words), n.traits);
        const brave = 50 + Math.trunc((n.traits.courage ?? 0) / 2) - said;
        if (!g.saw && worldDraw(w, 100, "doubt", n.id, w.core.now) < 40 + said) {
          say(w, `${short(n)} looks at you a long moment. "Maybe they were wrong. Maybe." It is not forgotten.`);
          return release(w, n);
        }
        if (worldDraw(w, 100, "stand", n.id, w.core.now) < brave) return fight(w, n, `"Liar." ${n.name} picks up the stall's cudgel and comes round the board at you.`);
        shame(w, n);
        return release(w, n);
      }
      fight(w, n, `You go for ${short(n)} before they can call out. They snatch up the stall's cudgel.`);
    },
  });

  function fight(w: World, n: Keeper, text: string): void {
    const p = o.player(w);
    n.body = townBody(n.id, n.name, n.traits.courage ?? 0);
    p.pending = null;
    o.begin(w, p, n.id, text);
  }

  /** A fight with a person is over: what follows depends on how it ended. */
  function fightEnded(w: World, id: string, how: FightEnd): void {
    const n = w.ents[id] as unknown as Keeper;
    if (!n || n.kind !== "npc") return;
    const p = o.player(w);
    const com = (region(w) as any).com;
    const day = Math.floor(w.core.now / DAY);
    const onlookers = people(w).filter((x) => x !== n && cheb(x, n) <= 8 && !x.sick);
    if (how === "foe-dead") {
      n.dead = true;
      n.sick = false;
      n.solid = false;
      n.path = [];
      n.held = false;
      const h = com?.hh.find((x: any) => x.id === n.hh);
      const i = h ? h.k.indexOf(n.serial) : -1;
      if (h && i >= 0) {
        h.m.splice(i, 1);
        h.k.splice(i, 1);
        h.s = h.s.filter((s: number) => s !== n.serial);
      }
      if (com) {
        com.deaths++;
        com.chron.push({ day, text: `${n.name} was killed in a brawl at the crossroads by the newcomer at the east end.` });
      }
      for (const x of onlookers) deed(w, x, "killed");
      p.reckoning = null;
      return;
    }
    if (how === "player-dead") {
      if (com) com.chron.push({ day, text: `The newcomer at the east end was killed in a brawl at the crossroads, caught thieving.` });
      return release(w, n);
    }
    if (how === "foe-out") {
      deed(w, n, "beat");
      for (const x of onlookers) deed(w, x, "beat");
      n.refuses = w.core.now + 30 * DAY;
      return release(w, n);
    }
    if (how === "parted" || how === "talked") {
      // Pulled apart, or talked down, is not settled: the keeper will come back to it once tempers cool.
      if (how === "talked") deed(w, n, "talked-down");
      n.held = false;
      delete n.body;
      p.reckoning = null;
      if (n.grudge) n.grudge.t = w.core.now + 2 * HOUR;
      return;
    }
    const g = n.grudge;
    if (g && (how === "down" || how === "yielded" || how === "seized")) {
      if (holds(p, g)) {
        p.inv[g.good] -= 1;
        region(w).stock[g.good] += 1;
      } else {
        const take = Math.min(p.coins, 2 * g.owed);
        p.coins -= take;
        region(w).purse += take;
      }
    }
    shame(w, n);
    release(w, n);
  }

  return { minute, fightEnded, intervene };
}
