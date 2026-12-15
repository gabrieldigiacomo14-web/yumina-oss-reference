// A thief at the door in the night (DEC-0063; law-crime-authority.md, P2 scope). Nothing here
// targets the player for being the player: someone in Hollin whose household cannot pay for its
// bread, or has nothing put by, may go in the small hours to the room of anyone with coin who sleeps
// alone, and the newcomer at the east end is such a one. Whether anyone goes, who, and whether the
// sleeper wakes are the world's draws. Woken, the character can talk, take hold, let them go or
// raise the street; not woken, they find the loss in the morning and never learn who.
import type { Ctx, Engine } from "../../uwe/src/engine.ts";
import { resolveCheck, worldDraw } from "../../uwe/src/resolve.ts";
import type { Space } from "../../uwe/src/space.ts";
import { DAY, logEvent } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { townBody } from "./combat.ts";
import type { FightEnd } from "./encounter.ts";
import { attrMod, learn } from "./character.ts";
import { money, region } from "./market.ts";
import { deed } from "./people.ts";
import type { Person } from "./people.ts";
import { bornOf, householdOf } from "./folk.ts";
import { checkWords, wordsBonus } from "./voice.ts";

/** The player's bed in the east-end lodging. */
export const BED: [number, number] = [7, 18];

type Sleeper = { id: string; x: number; y: number; map: string; coins: number; inv: Record<string, number>; pending: string | null; fight: unknown; act: { k: string } | null; activity: { kind: string } | null; path: number[]; skills: Record<string, number>; attrs: Record<string, number>; intruder?: { id: string; coins: number; bread: number } | null; robbed?: { coins: number; bread: number } | null };
type Thief = Person & { hh?: string; held?: boolean; intruding?: boolean; body?: unknown; serial?: number };

const cheb = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Who might come tonight, and how likely, in tenths of a percent: the hungry most, the poor a little, no one else. */
export function nightCandidates(w: World, mapId: string): { n: Thief; per1000: number }[] {
  const com = (region(w) as any).com;
  const day = Math.floor(w.core.now / DAY);
  const out: { n: Thief; per1000: number }[] = [];
  for (const id in w.ents) {
    const n = w.ents[id] as unknown as Thief;
    if (n.kind !== "npc" || n.dead || n.sick || n.held || n.map !== mapId || !n.hh) continue;
    const born = bornOf(com, n);
    if (born === undefined || day - born < 16 * 360) continue;
    const h = householdOf(com, n.hh);
    if (!h) continue;
    // Honest and kindly people go hungry rather than steal; it is the want, not the person, that is drawn.
    const scruple = Math.trunc(((n.traits.fidelity ?? 0) + (n.traits.mercy ?? 0)) / 4);
    const base = h.hu ? 30 : h.w === 0 ? 6 : 0;
    const per1000 = Math.max(0, base - Math.max(0, scruple));
    if (per1000 > 0) out.push({ n, per1000 });
  }
  return out;
}

export function installNight(engine: Engine, space: Space, o: { player: (w: World) => Sleeper; mapId: string; begin: (w: World, p: any, id: string, text?: string) => void }) {
  const say = (w: World, t: string) => logEvent(w, "say", t);
  const short = (n: Person) => n.name.split(" ")[0];
  const asleep = (p: Sleeper) => p.map === o.mapId && cheb(p, { x: BED[0], y: BED[1] }) <= 1 && !!p.activity && p.activity.kind === "rest" && !p.pending && !p.fight;

  /** Once a night, in the small hours. Returns true if the clock must stop for the player. */
  function night(w: World, ctx: Ctx): void {
    const p = o.player(w);
    if (!asleep(p) || (p.coins < 5 && !(p.inv.bread > 0))) return;
    const day = Math.floor(w.core.now / DAY);
    const who = nightCandidates(w, o.mapId);
    // Each candidate draws for themself; the first to go is the one who comes.
    const n = who.find((c) => worldDraw(w, 1000, "night.go", c.n.id, day) < c.per1000)?.n;
    if (!n) return;
    const coins = Math.min(40, Math.floor(p.coins / 2));
    const bread = Math.min(2, p.inv.bread ?? 0);
    // A light sleeper, or one who keeps watch by habit, hears the latch.
    const r = resolveCheck(w, { stream: "wake", actor: p.id, verb: "wake", target: "night" + day, base: Math.trunc((p.skills.evasion ?? 0) / 2) + attrMod(p as any, "evasion") - 15, window: 0 });
    p.coins -= coins;
    p.inv.bread = (p.inv.bread ?? 0) - bread;
    if (r.band < 3) {
      // The loss goes where the want was: the household eats.
      const h = householdOf((region(w) as any).com, n.hh!);
      if (h) h.$ = (h.$ ?? 0) + coins;
      p.robbed = { coins, bread };
      return;
    }
    n.held = true;
    n.intruding = true;
    n.path = [];
    n.map = p.map;
    [n.x, n.y] = [BED[0] - 1, BED[1]];
    space.begin(w, n as any, "idle", 60 * 10); // whatever they were doing is replaced; held, they wait
    p.activity = null;
    p.act = null;
    p.path = [];
    p.pending = "intruder";
    p.intruder = { id: n.id, coins, bread };
    say(w, `You wake. Someone is in the room, a shape bent over your things, your purse in their hand. The shape straightens: it is ${n.name}.`);
    ctx.halt("intruder", { who: n.id });
  }

  /** In the morning, a sleeper who did not wake finds what is gone. */
  function morning(w: World): void {
    const p = o.player(w);
    if (!p.robbed) return;
    const { coins, bread } = p.robbed;
    p.robbed = null;
    say(w, `Your purse is lighter than you left it${coins ? ` by ${money(coins)}` : ""}${bread ? `, and the bread is gone` : ""}. The latch is up. Someone was in the room while you slept.`);
  }

  function letGo(w: World, n: Thief): void {
    const p = o.player(w);
    n.held = false;
    n.intruding = false;
    delete n.body;
    p.intruder = null;
    if (p.pending === "intruder") p.pending = null;
  }
  /** What was taken goes back to the sleeper. */
  function putBack(w: World): void {
    const p = o.player(w);
    if (!p.intruder) return;
    p.coins += p.intruder.coins;
    p.inv.bread = (p.inv.bread ?? 0) + p.intruder.bread;
  }
  /** What was taken goes home with the thief. */
  function carryOff(w: World, n: Thief): void {
    const p = o.player(w);
    const h = householdOf((region(w) as any).com, n.hh!);
    if (h && p.intruder) h.$ = (h.$ ?? 0) + p.intruder.coins;
  }

  engine.command("intruder", {
    validate: (w, c) => {
      const p = o.player(w);
      if (p.pending !== "intruder" || !p.intruder || !w.ents[p.intruder.id]) return "no-one-there";
      if (c.words !== undefined && !checkWords(c.words)) return "bad-words";
      return ["talk", "seize", "let-go", "shout"].includes(c.choice) ? null : "unknown-choice";
    },
    apply: (w, c, ctx) => {
      const p = o.player(w);
      const n = w.ents[p.intruder!.id] as unknown as Thief;
      const com = (region(w) as any).com;
      const day = Math.floor(w.core.now / DAY);
      const h = householdOf(com, n.hh!);
      if (c.choice === "talk") {
        const r = resolveCheck(w, { stream: "talk", actor: p.id, verb: "talk-night", target: n.id, base: (p.skills.persuasion ?? 0) + attrMod(p as any, "persuasion") - 20 + Math.trunc(n.rel.aff / 5) + Math.trunc((n.traits.candour ?? 0) / 10) + wordsBonus(checkWords(c.words), n.traits), window: 0 });
        learn(w, p as any, "persuasion", { difficulty: 20, parts100: 40, band: r.band });
        if (r.band >= 3) {
          putBack(w);
          deed(w, n, "confided");
          say(w, `You keep your voice down. ${short(n)} stands there a long moment, then puts it all back on the stool. "${h?.hu ? "There's been no bread in the house since market day. The little ones." : "I'm sorry. I don't know what I was thinking."}" Then they are gone, and you are awake till dawn.`);
        } else {
          carryOff(w, n);
          say(w, r.band === 2 ? `You start to speak. ${short(n)} hesitates, then bolts, with what they took.` : `You start to speak, and ${short(n)} is out of the door and away with what they took before you have said three words.`);
        }
        return letGo(w, n);
      }
      if (c.choice === "let-go") {
        carryOff(w, n);
        deed(w, n, "spared");
        say(w, `You say nothing, and turn your face to the wall. After a while the latch clicks.`);
        return letGo(w, n);
      }
      if (c.choice === "shout") {
        // The street wakes: what they took may be dropped in the run, and the name goes round in the morning.
        const drops = worldDraw(w, 100, "night.drop", n.id, day) < 60;
        if (drops) putBack(w);
        else carryOff(w, n);
        deed(w, n, "named-thief");
        com?.chron.push({ day, text: `${n.name} was seen running from the newcomer's door at the east end in the night. ${drops ? "What was taken was dropped in the lane." : "What was taken has not been found."}` });
        say(w, `You shout. Doors bang along the lane. ${short(n)} runs${drops ? ", and drops it all in the mud by your door" : ", and is gone with it"}. In the morning everyone will know who.`);
        return letGo(w, n);
      }
      // Take hold of them: a fight, with a person who wants only to get away.
      const b = townBody(n.id, n.name, n.traits.courage ?? 0, false);
      b.resolve = Math.max(20, b.resolve - 20);
      n.body = b;
      p.pending = null;
      o.begin(w, p, n.id, `You go for ${short(n)}. They twist, and swing at you.`);
    },
  });

  /** A fight with a thief in the night is over. Returns true if it was one. */
  function fightEnded(w: World, id: string, how: FightEnd): boolean {
    const p = o.player(w);
    if (!p.intruder || p.intruder.id !== id) return false;
    const n = w.ents[id] as unknown as Thief;
    const com = (region(w) as any).com;
    const day = Math.floor(w.core.now / DAY);
    if (how === "foe-dead") {
      putBack(w);
      n.dead = true;
      n.solid = false;
      n.path = [];
      n.held = false;
      n.intruding = false;
      const h = householdOf(com, n.hh!);
      const i = h && n.serial !== undefined ? h.k.indexOf(n.serial) : -1;
      if (h && i >= 0) {
        h.m.splice(i, 1);
        h.k.splice(i, 1);
        h.s = h.s.filter((s: number) => s !== n.serial);
      }
      if (com) {
        com.deaths++;
        com.chron.push({ day, text: `${n.name} was killed in the night at the newcomer's lodging, caught thieving.` });
      }
      p.intruder = null;
      return true;
    }
    if (how === "foe-out" || how === "seized") {
      putBack(w);
      deed(w, n, "caught-thief");
    } else if (how === "talked") {
      putBack(w);
      deed(w, n, "confided");
    } else if (how !== "player-dead") carryOff(w, n);
    letGo(w, n);
    return true;
  }

  return { night, morning, fightEnded };
}
