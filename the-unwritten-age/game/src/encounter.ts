// The encounter clock on the map (DEC-0007; 04-systems/combat-and-interaction.md §1).
// No rounds: each side acts when its own action ends; the clock stops for the player's
// choice whenever the character is ready. P1 scope: one opponent, fought at arm's length.
import { traitMod } from "./self.ts";
import type { Engine, Ctx } from "../../uwe/src/engine.ts";
import { schedule } from "../../uwe/src/engine.ts";
import type { Space, Actor } from "../../uwe/src/space.ts";
import { logEvent, MINUTE } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { bleed, canFight, fenBoarSow, fighter, greyWolf, strike, strikeOdds, testResolve } from "./combat.ts";
import type { Fighter, Weapon } from "./combat.ts";
import { attrMod, learn } from "./character.ts";
import { resolveCheck, worldDraw } from "../../uwe/src/resolve.ts";
import { burdened, FISTS, FORMS, MATERIALS, weaponOf, zoneCover } from "./items.ts";
import type { Item } from "./items.ts";
import { observe } from "./knowledge.ts";
import { checkWords, wordsBonus } from "./voice.ts";
import { money } from "./market.ts";

export const HEDGE_KNIFE: Weapon = { name: "hedge-knife", force: 8, type: "cut", ticks: 12 };
export const WOOL = { cut: 1, pierce: 0, crush: 1 };

/** The item in the hand, if any. */
export function wielded(p: { items?: Item[]; wield?: string | null }): Item | null {
  return (p.wield && p.items?.find((i) => i.id === p.wield)) || null;
}
export function wornItems(p: { items?: Item[]; worn?: string[] }): Item[] {
  return (p.items ?? []).filter((i) => p.worn?.includes(i.id));
}

export interface FightState {
  foe: string;
  /** the foe opens with a charge */
  first: boolean;
  /** tick at which the player began backing away, or −1 */
  backing: number;
}

interface Combatant extends Actor {
  body: Fighter;
  fight?: FightState | null;
  pending?: string | null;
  activity?: unknown;
  skills: Record<string, number>;
  attrs: Record<string, number>;
  name: string;
  items?: Item[];
  worn?: string[];
  wield?: string | null;
  inv?: Record<string, number>;
}

const say = (w: World, t: string) => logEvent(w, "say", t.charAt(0).toUpperCase() + t.slice(1));
const near = (a: Actor, b: Actor, r: number) => a.map === b.map && Math.abs(a.x - b.x) <= r && Math.abs(a.y - b.y) <= r;
const WOUND = ["", "a graze", "a light wound", "a serious wound", "a grave wound", "a mortal wound"];

/**
 * How hard a person is to talk down in a fight (DEC-0063): the character's persuasion against the
 * other's nerve; easier once they are hurt or wavering, or if they like the character; easier with the composed, harder with the bold.
 */
export function talkDownBase(p: { skills: Record<string, number>; attrs: Record<string, number> }, foe: { body: Fighter; rel?: { aff: number }; traits?: Record<string, number> }): number {
  const hurt = foe.body.wounds.some((x) => x.severity >= 2) ? 10 : 0;
  return (p.skills.persuasion ?? 0) + attrMod(p as any, "persuasion") - 35 + hurt + 10 * foe.body.morale + Math.trunc((foe.rel?.aff ?? 0) / 5) + Math.trunc((foe.traits?.composure ?? 0) / 10) - Math.trunc((foe.traits?.courage ?? 0) / 10);
}

/** The player's body for fighting, rebuilt from current skills each time it is used. */
export function playerBody(p: Combatant): Fighter {
  if (!p.body) p.body = fighter({ id: p.id, name: "You", attack: 0, defence: 0, weapon: HEDGE_KNIFE, cover: WOOL, resolve: 55 });
  const b = p.body;
  // A heavy load slows the hand and the feet alike.
  const load = p.items && burdened(p as any) ? 10 : 0;
  b.attack = (p.skills.blades ?? 0) + attrMod(p, "blades") - load;
  b.defence = (p.skills.evasion ?? 0) + attrMod(p, "evasion") - load;
  if (p.items) {
    const held = wielded(p);
    b.weapon = (held && weaponOf(held)) || FISTS;
    b.zones = zoneCover(wornItems(p));
  }
  b.str = p.attrs.str;
  b.agi = p.attrs.agi;
  b.wil = p.attrs.wil;
  b.vit = p.attrs.vit;
  return b;
}

export function woundsText(b: Fighter): string {
  if (!b.wounds.length) return "unhurt";
  const worst = b.wounds.reduce((m, x) => Math.max(m, x.severity), 0);
  return `${b.wounds.length} wound${b.wounds.length > 1 ? "s" : ""}, the worst ${WOUND[worst]}` + (b.bleeding > 0 ? "; bleeding" : "");
}

/** What the character can see of an opponent: never numbers. */
export function foeLooks(b: Fighter): string {
  const worst = b.wounds.reduce((m, x) => Math.max(m, x.severity), 0);
  return (worst >= 3 ? "badly hurt" : worst >= 2 ? "bleeding" : worst >= 1 ? "scratched" : "unhurt") + (b.morale >= 1 ? ", wavering" : "");
}

export interface FightView {
  foeName: string;
  foeLooks: string;
  you: string;
  /** her odds against you if you guard; your odds if you strike */
  guardOdds: number[];
  strikeOdds: number[];
  options: string[];
}

/** What is said when a fight with this kind of opponent turns. Beasts break and run; people yield. */
export interface FoeText {
  charge: string;
  provoked: string;
  dead: string;
  broke: string;
  fled: string;
  down: string;
  /** the fact a fight with it teaches */
  fact?: string;
}

/** A kind of beast: how its signs read, when it comes, and whether it can be slipped past (DEC-0062). */
export interface Species {
  fact: string;
  /** what the character sees first, and what it teaches */
  sign: string;
  signFacts: [string, number][];
  signRange: number;
  chargeRange: number;
  /** whether it will come at all, now: the sow always defends her young; a wolf comes at dusk and in the hungry months */
  bold: (w: World) => boolean;
  /** what is said when it will not come */
  shy: string;
  /** a beast that can be got past unseen: the difficulty for evasion, or null */
  slip: number | null;
  slipText: string;
  /** the last thing the character sees if it kills them */
  death: string;
  burnt: [string, string, string];
  text: Omit<FoeText, "fact">;
}

const hourOf = (w: World) => Math.floor((w.core.now % (1440 * MINUTE)) / (60 * MINUTE));
const doyOf = (w: World) => Math.floor(w.core.now / (1440 * MINUTE)) % 360;

export const SPECIES: Record<string, Species> = {
  sow: {
    fact: "sp.fen-boar",
    sign: "The mud here is torn up in long furrows, and a wallow lies wet under the reeds. A sow has young close by. She will not bear anyone nearer.",
    signFacts: [["sp.fen-boar", 3], ["place.wallow", 1]],
    signRange: 7,
    chargeRange: 3,
    bold: () => true,
    shy: "",
    slip: null,
    slipText: "",
    death: "The world narrows to reeds and grey sky, and then to nothing.",
    burnt: ["The sow goes down in the smoking reeds and does not rise.", "The sow screams and plunges away from the heat, crashing off through the reeds.", "The sow flinches from it and stands her ground."],
    text: {
      charge: "The reeds burst apart. The sow comes at you, low and very fast.",
      provoked: "The sow wheels on you and comes, screaming, straight through the reeds.",
      dead: "The sow staggers and falls.",
      broke: "The sow breaks off and crashes away through the reeds, her young squealing after her.",
      fled: "You are clear of her ground. She stands over her wallow, watching you go.",
      down: "You go down in the mud. The sow stands over you a long moment, then turns back to her young. You lie there until the sky stops turning.",
    },
  },
  wolf: {
    fact: "sp.grey-wolf",
    sign: "A deer's leg lies on the path, gnawed clean, and the prints round it are as wide as your palm. A wolf hunts this wood.",
    signFacts: [["sp.grey-wolf", 1], ["place.holt-den", 1]],
    signRange: 8,
    chargeRange: 3,
    // Dusk to dawn, or in the lean months from the Long Vigil to the thaw.
    bold: (w) => hourOf(w) >= 19 || hourOf(w) < 6 || doyOf(w) >= 314 || doyOf(w) < 30,
    shy: "Grey moves between the trunks: a wolf, watching you. When you look straight at it, it is gone.",
    slip: 30,
    slipText: "The wolf lifts its head. You keep the trunks between you and go on, slow and quiet, and it does not come.",
    death: "The world narrows to bracken and a grey shape, and then to nothing.",
    burnt: ["The wolf goes down in the smoking bracken and does not rise.", "The wolf yelps and bolts from the heat, away through the trees.", "The wolf shies from it, and circles."],
    text: {
      charge: "It comes out of the bracken without a sound, low and grey, straight at your legs.",
      provoked: "The wolf turns, and comes at you.",
      dead: "The wolf goes down, kicks once, and is still.",
      broke: "The wolf breaks off and lopes away into the trees, looking back once.",
      fled: "You keep your face to it and give ground. It follows a few strides, then sits, and lets you go.",
      down: "You go down among the roots. Teeth close on your arm, worry it, and let go. When you can lift your head the wood is empty.",
    },
  },
};

export function speciesOf(e: { foe?: string }): Species {
  return SPECIES[e.foe ?? "sow"] ?? SPECIES.sow;
}

export function foeText(e: { name: string; kind: string; foe?: string }): FoeText {
  if (e.kind === "beast") {
    const sp = speciesOf(e);
    return { ...sp.text, fact: sp.fact };
  }
  const n = e.name.split(" ")[0];
  if ((e as any).intruding)
    return {
      charge: `${e.name} comes at you in the dark.`,
      provoked: `${e.name} comes at you.`,
      dead: `${n} goes down and does not get up. Somewhere a door opens and someone calls out.`,
      broke: `${n} tears free, drops what they took, and is gone through the door into the dark.`,
      fled: `You back off. ${n} is out of the door and away with what they came for.`,
      down: `You go down against the bedframe. By the time you are up, ${n} is gone, and what they took with them.`,
    };
  return {
    charge: `${e.name} comes at you.`,
    provoked: `${e.name} comes at you, shouting.`,
    dead: `${n} goes down and does not get up. People are running toward you.`,
    broke: `${n} backs off with both hands up. "Enough. Enough! Take it and be damned."`,
    fled: `You are out of reach. ${n} does not follow, but shouts after you, and people turn to look.`,
    down: `You go down hard. When the ground stops tilting, ${n} is standing over you, breathing hard, with what you owed in their fist.`,
  };
}

/** How a fight ended, for whoever needs to know beyond the fight itself. */
export type FightEnd = "foe-dead" | "foe-out" | "fled" | "down" | "yielded" | "player-dead" | "parted" | "seized" | "talked";

/** Someone else's part in a fight with a person (DEC-0047): checked before each of the foe's blows. */
export type Intervene = (w: World, foe: string) => { text: string; how: FightEnd } | null;

export function installEncounters(engine: Engine, space: Space, mapId: string, onEnd: (w: World, foe: string, how: FightEnd) => void = () => {}, intervene: Intervene = () => null) {
  const P = (w: World) => w.ents.player as unknown as Combatant;
  const foeOf = (w: World): Combatant | null => {
    const p = P(w);
    return p.fight ? ((w.ents[p.fight.foe] as unknown as Combatant) ?? null) : null;
  };
  const muddy = (w: World, a: Actor) => {
    const m = (w.maps[a.map] ?? w.maps[mapId]) as any;
    const name = space.terrains[m.tiles[a.y * m.w + a.x]].name;
    return name === "mud" || name === "reeds" || name === "marsh water" || name === "bracken";
  };
  const speed = (f: Fighter, ticks: number) => Math.max(1, Math.floor((ticks * 100) / (75 + Math.trunc(f.agi / 2))));

  function end(w: World, text: string, ctx: Ctx, reason: string, how: FightEnd = reason as FightEnd): void {
    const p = P(w);
    const foe = foeOf(w);
    const id = p.fight?.foe;
    p.fight = null;
    p.pending = null;
    if (foe) (foe as any).calmUntil = w.core.now + 30 * MINUTE;
    say(w, text);
    const fact = foe && foeText(foe as any).fact;
    if (fact) observe(w, p as any, fact, "fight" + w.core.now, 3, "tested");
    if (id) onEnd(w, id, how);
    ctx.halt("fight-ended", { reason });
  }
  const foeOut = (w: World, ctx: Ctx, foe: Combatant) => end(w, foe.body.dead ? foeText(foe as any).dead : foeText(foe as any).broke, ctx, "foe-out", foe.body.dead ? "foe-dead" : "foe-out");

  function begin(w: World, p: Combatant, id: string, text?: string): void {
    const e = w.ents[id] as any;
    p.path = [];
    p.activity = null;
    p.fight = { foe: id, first: true, backing: -1 };
    p.pending = "fight";
    playerBody(p);
    e.body.morale = 0;
    e.warned = true;
    say(w, text ?? foeText(e).charge);
    schedule(w, w.core.now + 20, "fight.foe", id);
  }

  /** A beast hurt from a distance that does not run comes for whoever hurt it. */
  function provoke(w: World, id: string, ctx: Ctx): boolean {
    const p = P(w);
    const e = w.ents[id] as any;
    if (p.fight || !e || e.kind !== "beast" || !canFight(e.body) || !near(p, e, 6)) return false;
    begin(w, p, id, foeText(e).provoked);
    ctx.halt("fight", { foe: id });
    return true;
  }

  /** Signs first (DEC-0019 rule 7), then the charge. Called when the player enters a tile. */
  function onPlayerMoved(w: World, p: Combatant, ctx: Ctx): void {
    if (p.fight) return;
    for (const id in w.ents) {
      const e = w.ents[id] as any;
      if (e.kind !== "beast" || e.gone || e.body.dead) continue;
      const sp = speciesOf(e);
      if (!e.warned && near(p, e, sp.signRange)) {
        e.warned = true;
        say(w, sp.sign);
        for (const [f, st] of sp.signFacts) observe(w, p as any, f, "sign", st);
        p.path = [];
        return void ctx.halt("sign", { kind: e.foe ?? "sow" });
      }
      if (near(p, e, sp.chargeRange) && (e.calmUntil ?? 0) <= w.core.now && canFight(e.body)) {
        // A beast that is not bold now watches and goes (DEC-0062).
        if (!sp.bold(w)) {
          e.calmUntil = w.core.now + 2 * 60 * MINUTE;
          say(w, sp.shy);
          return;
        }
        // One that can be slipped past is tested against the character's quiet going, once a passing.
        if (sp.slip !== null) {
          const quiet = (p.skills.evasion ?? 0) + attrMod(p as any, "evasion") - (p.items && burdened(p as any) ? 15 : 0);
          const r = resolveCheck(w, { stream: "slip", actor: p.id, verb: "slip", target: id, base: quiet - sp.slip, window: 30 * MINUTE });
          learn(w, p as any, "evasion", { difficulty: sp.slip, parts100: 40, band: r.band });
          if (r.band >= 3) {
            e.calmUntil = w.core.now + 30 * MINUTE;
            say(w, sp.slipText);
            return;
          }
        }
        begin(w, p, id);
        return void ctx.halt("fight", { foe: id });
      }
    }
  }

  // The opponent acts when her own action ends, whatever the player is doing.
  engine.on("fight.foe", (w, id: string, ctx) => {
    const p = P(w);
    const foe = w.ents[id] as unknown as Combatant | undefined;
    if (!foe || !p.fight || p.fight.foe !== id) return;
    const me = playerBody(p);
    const her = foe.body;
    bleed(her, 20);
    if (!canFight(her)) return foeOut(w, ctx, foe);
    if (p.fight.backing >= 0 && w.core.now - p.fight.backing >= 20) return end(w, foeText(foe as any).fled, ctx, "fled");
    if (foe.kind !== "beast") {
      const step = intervene(w, id);
      if (step) return end(w, step.text, ctx, step.how);
    }
    const r = strike(w, her, me, { poorFooting: muddy(w, p), charging: p.fight.first, attack: p.fight.backing >= 0 ? 8 : 0 });
    // What is worn over the place struck takes the blow too.
    if (r.zone && p.items) {
      const outer = wornItems(p).filter((i) => i.cond > 0 && FORMS[i.form].wear!.zones.includes(r.zone!)).pop();
      if (outer) {
        outer.cond = Math.max(0, outer.cond - (r.severity >= 3 ? 4 : 2));
        if (outer.cond === 0) say(w, `your ${FORMS[outer.form].name} is torn past use.`);
      }
    }
    p.fight.first = false;
    say(w, r.text.replace("You's", "your"));
    if (me.dead) {
      p.pending = "dead";
      p.fight = null;
      onEnd(w, id, "player-dead");
      say(w, foe.kind === "beast" ? speciesOf(foe as any).death : "The world narrows to a ring of faces, and then to nothing.");
      return void ctx.halt("death");
    }
    if (me.down) {
      me.down = false;
      p.fight = null;
      p.pending = null;
      (foe as any).calmUntil = w.core.now + 30 * MINUTE;
      const t = foeText(foe as any);
      say(w, t.down);
      if (t.fact) observe(w, p as any, t.fact, "fight" + w.core.now, 3, "tested");
      onEnd(w, id, "down");
      space.begin(w, p, "stunned", 10 * MINUTE);
      return void ctx.halt("fight-ended", { reason: "down" });
    }
    if (r.severity >= 2) testResolve(w, me, 0, "hurt" + me.wounds.length); // shown as shaking hands, never as lost control
    schedule(w, w.core.now + speed(her, her.weapon.ticks) + 5, "fight.foe", id);
  });

  engine.command("fight", {
    validate: (w, c) => {
      const p = P(w);
      if (!p.fight || p.pending !== "fight") return "no-fight";
      if (p.act) return "busy";
      if (c.words !== undefined && !checkWords(c.words)) return "bad-words";
      if (c.choice === "yield" || c.choice === "talk") return foeOf(w)?.kind === "beast" ? (c.choice === "talk" ? "a-beast-does-not-listen" : "a-beast-takes-no-surrender") : null;
      return ["guard", "strike", "back"].includes(c.choice) ? null : "unknown-choice";
    },
    apply: (w, c, ctx) => {
      const p = P(w);
      const me = playerBody(p);
      if (c.choice === "yield") {
        const foe = foeOf(w)!;
        return end(w, (foe as any).intruding ? `You drop your hands. ${foe.name.split(" ")[0]} backs to the door and is gone, with what they took.` : `You drop your hands and give it up. ${foe.name.split(" ")[0]} stops, chest heaving, and takes what is owed.`, ctx, "yielded");
      }
      // Talking a person down (DEC-0063): words take longer than a blow, and the other side keeps swinging meanwhile.
      if (c.choice === "talk") {
        me.defended = 0;
        return space.begin(w, p, "fight", 25, { choice: "talk", words: checkWords(c.words) });
      }
      if (c.choice === "guard") {
        me.guarding = true;
        space.begin(w, p, "fight", 12, { choice: "guard" });
      } else if (c.choice === "strike") space.begin(w, p, "fight", speed(me, me.weapon.ticks), { choice: "strike" });
      else {
        if (p.fight!.backing < 0) {
          p.fight!.backing = w.core.now;
          say(w, "You give ground, a step at a time, knife out.");
        }
        me.defended = 0;
        space.begin(w, p, "fight", 10, { choice: "back" });
      }
    },
  });

  /** Called from the act.done handler when a fight action finishes. */
  function onActDone(w: World, p: Combatant, act: { choice?: string }, ctx: Ctx): void {
    const foe = foeOf(w);
    if (!p.fight || !foe) return;
    const me = playerBody(p);
    const her = foe.body;
    if (act.choice === "strike") {
      const r = strike(w, me, her, { poorFooting: muddy(w, p) });
      learn(w, p as any, "blades", { difficulty: her.defence, parts100: 34, band: r.band });
      // Edges turn and hafts crack with use: soft materials sooner than hard ones.
      const held = wielded(p);
      if (held && r.band !== 1 && worldDraw(w, 100, "wear", held.id, w.core.now) < 100 - MATERIALS[held.mats[0]].hard) {
        held.cond = Math.max(0, held.cond - (r.band === 0 ? 5 : 1));
        if (held.cond === 0) say(w, `your ${FORMS[held.form].name} breaks.`);
      }
      say(w, r.text.replace("You hits", "You hit").replace("You misses", "You miss").replace("You overreaches and stumbles", "You overreach and stumble"));
      if (r.severity >= 2 && !her.dead && !her.down) testResolve(w, her, 10 * r.severity + (her.blood < 70 ? 15 : 0), "wound" + her.wounds.length);
      if (!canFight(her)) return foeOut(w, ctx, foe);
    } else if (act.choice === "talk") {
      const r = resolveCheck(w, { stream: "talk", actor: p.id, verb: "talk-down", target: foe.id, base: talkDownBase(p, foe as any) + traitMod(p as any, "composure", 1) + wordsBonus((act as any).words ?? null, (foe as any).traits), window: 0 });
      learn(w, p as any, "persuasion", { difficulty: 30, parts100: 40, band: r.band });
      const n = foe.name.split(" ")[0];
      if (r.band >= 3) return end(w, `"Enough," you say, low and steady, and keep saying it. ${n} hears it at last. The hands come down.`, ctx, "talked");
      say(w, r.band === 0 ? `You try to talk. ${n} takes it for fear, and comes on harder.` : `You try to talk. ${n} is not listening yet.`);
      if (r.band === 0) her.morale = Math.max(0, her.morale - 1);
    } else if (act.choice === "back" && w.core.now - p.fight.backing >= 20) {
      return end(w, foeText(foe as any).fled, ctx, "fled");
    }
    ctx.halt("your-move");
  }

  /** Bleeding continues after a fight until it is bound. Called once a game minute. */
  function minute(w: World, ctx: Ctx): void {
    const p = P(w);
    if (!p.body || p.body.dead) return;
    bleed(p.body, MINUTE);
    if (p.body.dead) {
      p.pending = "dead";
      p.fight = null;
      say(w, "You have lost too much blood. The cold comes up from the ground and you do not get up again.");
      return void ctx.halt("death");
    }
    if (p.body.down) p.body.down = false; // faintness passes if the bleeding is stopped in time
    if (p.body.pain > 0 && Math.floor(w.core.now / MINUTE) % 30 === 0) p.body.pain--;
    if (p.body.stamina < 100) p.body.stamina = Math.min(100, p.body.stamina + 5);
  }

  engine.command("bandage", {
    validate: (w) => {
      const p = P(w);
      return p.fight ? "not-now" : p.pending ? "decide-first" : p.act && p.act.k !== "move" ? "busy" : !p.body || p.body.bleeding <= 0 ? "nothing-to-bind" : null;
    },
    apply: (w) => {
      const p = P(w);
      p.path = [];
      const grave = p.body.wounds.some((x) => x.severity >= 4);
      p.body.bleeding = grave ? 1 : 0;
      say(w, grave ? "You bind what you can with strips of your shirt. The worst wound still seeps: it needs better hands than yours, and soon." : "You bind the wounds with strips of your shirt. The bleeding stops.");
      space.begin(w, p, "bandage", 5 * MINUTE);
    },
  });

  // Someone who knows wound-herbs can do what the character cannot: clean, pack and bind a grave wound.
  engine.command("treat", {
    validate: (w, c) => {
      const p = P(w);
      const h = w.ents[c.npc] as any;
      if (p.fight) return "not-now";
      if (p.pending) return "decide-first";
      if (!h || !h.heals || h.dead) return "they-cannot-help";
      if (h.sick) return "they-are-ill";
      if (!near(p, h, 1)) return "too-far";
      const wounded = !!p.body && (p.body.bleeding > 0 || p.body.wounds.some((x) => x.severity >= 3 && !(x as any).tended));
      const fevered = !!(p as any).sick && (p as any).tended !== Math.floor(w.core.now / (1440 * MINUTE));
      return !wounded && !fevered ? "nothing-to-treat" : null;
    },
    apply: (w, c) => {
      const p = P(w) as any;
      const h = w.ents[c.npc] as any;
      p.path = [];
      if (p.sick) {
        // A healer's care for a sickness lasts the day: the daily course is run as if a healer lived near.
        p.tended = Math.floor(w.core.now / (1440 * MINUTE));
        say(w, `${h.name} feels your forehead, looks at your tongue, and makes you drink something bitter. "Keep warm. Eat if you can. Come back tomorrow."`);
      }
      if (p.body) {
        p.body.bleeding = 0;
        for (const x of p.body.wounds) if (x.severity >= 3) x.tended = true;
      }
      const fee = Math.min(p.coins, 4);
      p.coins -= fee;
      say(w, `${h.name} washes the wounds with boiled water, packs them with woundwort and binds them tight. ` + (fee >= 4 ? `You pay ${money(fee)}.` : "\"You can cut reeds for me when you can stand,\" she says."));
      space.begin(w, p, "treated", 20 * MINUTE);
    },
  });

  /** Wounds close with time: called once a game day. Each severity has its own span of days. */
  function day(w: World): void {
    const p = P(w);
    if (!p.body) return;
    const span = [0, 2, 10, 40, 120, 0];
    const kept = [];
    for (const x of p.body.wounds) {
      const age = Math.floor((w.core.now - x.t) / (1440 * MINUTE));
      if (age < ((x as any).tended ? Math.floor((span[x.severity] * 2) / 3) : span[x.severity])) kept.push(x);
      else if (x.severity >= 3) kept.push({ ...x, severity: x.severity - 2, t: w.core.now }); // a deep wound closes into a lesser one first
    }
    p.body.wounds = kept;
    p.body.blood = Math.min(100, p.body.blood + 6);
  }

  function view(w: World): FightView | null {
    const p = P(w);
    const foe = foeOf(w);
    if (!p.fight || !foe) return null;
    const me = playerBody(p);
    const foot = muddy(w, p);
    const wasGuarding = me.guarding;
    me.guarding = true;
    const guardOdds = strikeOdds(foe.body, me, { poorFooting: foot });
    me.guarding = wasGuarding;
    return { foeName: foe.name, foeLooks: foeLooks(foe.body), you: woundsText(me) + (me.morale >= 1 ? "; your hands are shaking" : ""), guardOdds, strikeOdds: strikeOdds(me, foe.body, { poorFooting: foot }), options: foe.kind === "beast" ? ["guard", "strike", "back"] : ["guard", "strike", "back", "talk", "yield"] };
  }

  return { begin, provoke, onPlayerMoved, onActDone, minute, day, view };
}

export function addSow(w: World, addEnt: (w: World, kind: string, props: Record<string, unknown>, id?: string) => unknown, mapId: string, x: number, y: number): void {
  addEnt(w, "beast", { map: mapId, x, y, name: "the sow", glyph: "S", body: fenBoarSow("sow") }, "sow");
}

export function addWolf(w: World, addEnt: (w: World, kind: string, props: Record<string, unknown>, id?: string) => unknown, mapId: string, x: number, y: number, id = "wolf"): void {
  addEnt(w, "beast", { map: mapId, x, y, name: "the wolf", glyph: "W", foe: "wolf", body: greyWolf(id) }, id);
}
