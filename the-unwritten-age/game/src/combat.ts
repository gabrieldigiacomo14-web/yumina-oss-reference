// Personal combat (04-systems/combat-and-interaction.md): opposed five-band strikes,
// force of a type through coverings to a body zone, wounds as records, stamina and morale.
// Pure rules on fighter records; the encounter clock on the map calls these.
import { resolveCheck, worldDraw, oddsPercent } from "../../uwe/src/resolve.ts";
import type { World } from "../../uwe/src/world.ts";

export type DamageType = "cut" | "pierce" | "crush" | "heat" | "chill" | "charge";
export const ZONES = ["head", "chest", "abdomen", "right arm", "left arm", "right leg", "left leg"] as const;
/** Chance of each zone being struck, in hundredths. Body plans may supply their own. */
const ZONE_WEIGHT = [8, 24, 16, 12, 12, 14, 14];
const VITAL = [true, true, true, false, false, false, false];

export interface Weapon {
  name: string;
  force: number;
  type: DamageType;
  ticks: number;
  /** multiplies force after a run-up of three tiles or more, in percent */
  charge?: number;
}

export interface Wound {
  zone: string;
  type: DamageType;
  severity: number;
  t: number;
}

export interface Fighter {
  id: string;
  name: string;
  attack: number;
  /** best available defence value (evade, parry or block), before situation */
  defence: number;
  str: number;
  agi: number;
  wil: number;
  vit: number;
  /** body mass relative to a human, in percent: scales how much force a wound needs */
  size: number;
  weapon: Weapon;
  /** protection of every zone against each type (clothing, armour or hide) */
  cover: Partial<Record<DamageType, number>>;
  /** protection zone by zone, from what is worn; when present it replaces `cover` */
  zones?: Record<string, Partial<Record<DamageType, number>>>;
  /** 0–100; breaks off the fight when it fails */
  resolve: number;
  /** steady 0, shaken 1, breaking 2 */
  morale: number;
  stamina: number;
  blood: number;
  bleeding: number;
  pain: number;
  wounds: Wound[];
  down?: boolean;
  dead?: boolean;
  guarding?: boolean;
  /** defences made since this fighter last acted */
  defended: number;
}

export function fighter(f: Partial<Fighter> & Pick<Fighter, "id" | "name" | "attack" | "defence" | "weapon">): Fighter {
  return { str: 50, agi: 50, wil: 50, vit: 50, size: 100, cover: {}, resolve: 50, morale: 0, stamina: 100, blood: 100, bleeding: 0, pain: 0, wounds: [], defended: 0, ...f };
}

export interface Situation {
  /** added to the attacker's side: flank, height, surprise */
  attack?: number;
  /** added to the defender's side */
  defence?: number;
  /** both stand in mud, water or rubble: −10 to attack and to defence */
  poorFooting?: boolean;
  /** the attacker arrives at a run */
  charging?: boolean;
  /** quick −10 and three-quarter force; heavy +25% force */
  style?: "quick" | "strike" | "heavy";
}

function penalty(f: Fighter): number {
  return Math.trunc(Math.max(0, f.pain - Math.trunc(f.wil / 5)) / 5) + (f.stamina < 30 ? 10 : 0) + (f.blood < 60 ? 10 : 0);
}

/** The attacker's base margin before the draw: everything the odds panel needs. */
export function strikeBase(a: Fighter, d: Fighter, s: Situation = {}): number {
  const foot = s.poorFooting ? 10 : 0;
  const att = a.attack + (s.attack ?? 0) - foot - penalty(a) - (s.style === "quick" ? 10 : 0);
  const def = d.down ? 0 : d.defence + (s.defence ?? 0) + (d.guarding ? 15 : 0) - foot - penalty(d) - 15 * d.defended;
  return att - Math.max(0, def);
}

export function strikeOdds(a: Fighter, d: Fighter, s: Situation = {}): number[] {
  return oddsPercent(strikeBase(a, d, s));
}

/** Severity 0–5 from the force that got through, scaled by the target's size and Vitality. */
export function severityOf(penetrating: number, d: Fighter): number {
  if (penetrating <= 0) return 0;
  const p = Math.floor((penetrating * 100 * 100) / (d.size * (75 + Math.trunc(d.vit / 2))));
  return p >= 25 ? 5 : p >= 16 ? 4 : p >= 9 ? 3 : p >= 4 ? 2 : 1;
}

const BLEED: Record<DamageType, number[]> = { cut: [0, 0, 1, 3, 5, 8], pierce: [0, 0, 1, 2, 4, 8], crush: [0, 0, 0, 1, 2, 5], heat: [0, 0, 0, 0, 1, 2], chill: [0, 0, 0, 0, 0, 1], charge: [0, 0, 0, 0, 0, 1] };
const PAIN = [0, 5, 15, 30, 50, 70];

export interface StrikeResult {
  band: number;
  zone?: string;
  force?: number;
  penetrating?: number;
  severity: number;
  text: string;
}

/** One strike. Changes both fighters. Draws are keyed by attacker, target and attempt (DEC-0011). */
export function strike(w: World, a: Fighter, d: Fighter, s: Situation = {}): StrikeResult {
  const r = resolveCheck(w, { stream: "combat", actor: a.id, verb: "strike", target: d.id, base: strikeBase(a, d, s), window: 0 });
  a.stamina = Math.max(0, a.stamina - (s.style === "heavy" ? 5 : 3));
  a.guarding = false;
  a.defended = 0;
  if (!d.down) {
    d.defended++;
    d.stamina = Math.max(0, d.stamina - 1);
  }
  d.guarding = false;
  if (r.band === 0) return { band: 0, severity: 0, text: `${a.name} overreaches and stumbles.` };
  if (r.band === 1) return { band: 1, severity: 0, text: `${a.name} misses.` };
  const zi = pick(worldDraw(w, 100, "zone", a.id, d.id, r.attempt));
  let force = Math.floor((a.weapon.force * (75 + Math.trunc(a.str / 2))) / 100);
  if (s.charging && a.weapon.charge) force = Math.floor((force * a.weapon.charge) / 100);
  if (s.style === "quick") force = Math.floor((force * 75) / 100);
  if (s.style === "heavy") force = Math.floor((force * 125) / 100);
  if (r.band === 2) force = Math.floor(force / 2);
  if (r.band === 4) force = Math.floor((force * 125) / 100);
  const cover = d.zones ? (d.zones[ZONES[zi]]?.[a.weapon.type] ?? 0) : (d.cover[a.weapon.type] ?? 0);
  let through = Math.max(0, force - cover);
  // Stopped crushing force still bruises through anything flexible.
  if (a.weapon.type === "crush") through += Math.floor(Math.min(force, cover) / 2);
  const sev = severityOf(through, d);
  const zone = ZONES[zi];
  if (sev > 0) {
    d.wounds.push({ zone, type: a.weapon.type, severity: sev, t: w.core.now });
    d.bleeding += BLEED[a.weapon.type][sev];
    d.pain = Math.min(100, d.pain + PAIN[sev]);
    if (sev >= 5 && VITAL[zi]) d.dead = true;
    else if (sev >= 5) d.down = true; // a maimed limb
    else if (sev === 4 || (sev === 3 && zone === "head" && a.weapon.type === "crush")) {
      // Shock: a grave wound, or a hard blow to the head, may end a fighter's part in the fight without killing them.
      const shock = resolveCheck(w, { stream: "shock", actor: d.id, verb: "shock", target: "w" + d.wounds.length, base: Math.trunc((d.wil + d.vit) / 2) - 45, window: 0 });
      if (shock.band <= 1) d.down = true;
    }
    // Enough hurt, all at once, and the body stops answering: down, though nothing single was grave.
    if (d.pain >= 90) d.down = true;
  }
  const words = ["", "a graze", "a light wound", "a serious wound", "a grave wound", "a mortal wound"];
  const text = sev === 0 ? `${a.name} hits ${d.name}'s ${zone}; it does not get through.` : `${a.name} hits ${d.name}'s ${zone}: ${words[sev]}.`;
  return { band: r.band, zone, force, penetrating: through, severity: sev, text };
}

/**
 * Harm that is not a blow: fire, cold, a fall. The same body, coverings and thresholds as a
 * strike, so nothing is a special case. Returns the severity.
 */
export function harm(w: World, d: Fighter, type: DamageType, force: number, cause: string): number {
  const zi = pick(worldDraw(w, 100, "zone", cause, d.id, w.core.now));
  const cover = d.zones ? (d.zones[ZONES[zi]]?.[type] ?? 0) : (d.cover[type] ?? 0);
  const sev = severityOf(Math.max(0, force - cover), d);
  if (sev > 0) {
    d.wounds.push({ zone: ZONES[zi], type, severity: sev, t: w.core.now });
    d.bleeding += BLEED[type][sev];
    d.pain = Math.min(100, d.pain + PAIN[sev]);
    if (sev >= 5 && VITAL[zi]) d.dead = true;
    else if (sev >= 5) d.down = true;
  }
  return sev;
}

function pick(roll: number): number {
  let acc = 0;
  for (let i = 0; i < ZONE_WEIGHT.length; i++) {
    acc += ZONE_WEIGHT[i];
    if (roll < acc) return i;
  }
  return 1;
}

/** Blood lost over a stretch of time. One point of bleeding is one point of blood a minute. */
export function bleed(f: Fighter, ticks: number): void {
  if (f.bleeding <= 0 || f.dead) return;
  f.blood = Math.max(0, f.blood - Math.floor((f.bleeding * ticks) / 600 + (ticks >= 600 ? 0 : (f.bleeding * ticks) % 600 >= 300 ? 1 : 0)));
  if (f.blood <= 0) f.dead = true;
  else if (f.blood < 40) f.down = true;
}

/** A Resolve test after something frightening. Returns the new morale: 0 steady, 1 shaken, 2 breaking. */
export function testResolve(w: World, f: Fighter, pressure: number, cause: string): number {
  const r = resolveCheck(w, { stream: "morale", actor: f.id, verb: "resolve", target: cause, base: f.resolve - 50 - pressure, window: 0 });
  if (r.band <= 1) f.morale = Math.min(2, f.morale + (r.band === 0 ? 2 : 1));
  return f.morale;
}

export function canFight(f: Fighter): boolean {
  return !f.dead && !f.down && f.morale < 2;
}

function speed(f: Fighter, ticks: number): number {
  return Math.max(1, Math.floor((ticks * 100) / (75 + Math.trunc(f.agi / 2))));
}

export interface DuelOptions {
  /** the second fighter opens with a charge */
  charge?: boolean;
  poorFooting?: boolean;
  /** the first fighter tries to get away once hurt this badly (severity), 0 = never */
  fleeAt?: number;
  /** ticks of retreat needed to get clear; the other keeps striking meanwhile */
  fleeTicks?: number;
  /** the second fighter does not follow beyond its ground (an animal with young) */
  noPursuit?: boolean;
  maxTicks?: number;
}

export type DuelOutcome = "a-dead" | "a-down" | "a-fled" | "b-dead" | "b-down" | "b-fled" | "time";

/**
 * Plays a whole fight with a simple policy for both sides. Used for calibration tests and,
 * later, for fights between people the player is not watching. `a` guards the opening.
 */
export function duel(w: World, a: Fighter, b: Fighter, o: DuelOptions = {}): { outcome: DuelOutcome; ticks: number; log: string[] } {
  const log: string[] = [];
  const t0 = w.core.now;
  let ta = t0 + (o.charge ? speed(a, a.weapon.ticks) + 20 : speed(a, a.weapon.ticks));
  let tb = t0 + (o.charge ? 20 : speed(b, b.weapon.ticks));
  let last = t0;
  let fleeingSince = -1;
  let first = true;
  if (o.charge) a.guarding = true;
  const end = t0 + (o.maxTicks ?? 1200);
  while (w.core.now < end) {
    const aTurn = ta <= tb;
    w.core.now = aTurn ? ta : tb;
    bleed(a, w.core.now - last);
    bleed(b, w.core.now - last);
    last = w.core.now;
    if (a.dead) return done("a-dead");
    if (b.dead) return done("b-dead");
    if (a.down) return done("a-down");
    if (b.down) return done("b-down");
    if (b.morale >= 2) return done("b-fled");
    if (fleeingSince >= 0 && w.core.now - fleeingSince >= (o.fleeTicks ?? 30)) return done("a-fled");
    if (aTurn) {
      const worst = a.wounds.reduce((m, x) => Math.max(m, x.severity), 0);
      if (fleeingSince < 0 && ((o.fleeAt && worst >= o.fleeAt) || a.morale >= 2 || a.stamina < 15)) {
        fleeingSince = w.core.now;
        log.push(`${a.name} backs away.`);
      }
      if (fleeingSince >= 0) {
        a.defended = 0; // each moment of retreat is a fresh chance to keep out of reach
        ta = w.core.now + 10;
        if (o.noPursuit && w.core.now - fleeingSince >= 20) return done("a-fled");
        continue;
      }
      const r = strike(w, a, b, { poorFooting: o.poorFooting });
      log.push(r.text);
      if (r.severity >= 2 && !b.dead && !b.down) testResolve(w, b, 10 * r.severity + (b.blood < 70 ? 15 : 0), "wound" + b.wounds.length);
      ta = w.core.now + speed(a, a.weapon.ticks) * (r.band === 0 ? 3 : 2) / 2;
    } else {
      const r = strike(w, b, a, { poorFooting: o.poorFooting, charging: first && o.charge, attack: fleeingSince >= 0 ? 8 : 0 });
      first = false;
      log.push(r.text);
      if (r.severity >= 2 && !a.dead && !a.down) testResolve(w, a, 10 * r.severity, "wound" + a.wounds.length);
      tb = w.core.now + speed(b, b.weapon.ticks) + 5;
    }
  }
  return done("time");

  function done(outcome: DuelOutcome) {
    return { outcome, ticks: w.core.now - t0, log };
  }
}

// ----- reference data for P1 -----
export const SHORT_SWORD: Weapon = { name: "short sword", force: 13, type: "cut", ticks: 15 };
export const SPEAR: Weapon = { name: "spear", force: 14, type: "pierce", ticks: 15 };
export const TUSKS: Weapon = { name: "tusks", force: 14, type: "pierce", ticks: 15, charge: 140 };
export const PADDED_JACK = { cut: 5, pierce: 3, crush: 5 };
export const BOAR_HIDE = { cut: 6, pierce: 5, crush: 6 };

export const CUDGEL: Weapon = { name: "cudgel", force: 9, type: "crush", ticks: 14 };
export const EVERYDAY_CLOTHES = { cut: 1, pierce: 1, crush: 2 };

/**
 * An ordinary grown person in a brawl: a stick or bare hands, working clothes, and no training.
 * Courage (a trait, -100..100) sets how long they stand; nobody ordinary fights to the death.
 */
export function townBody(id: string, name: string, courage: number, armed: boolean = true): Fighter {
  return fighter({ id, name, attack: 28, defence: 22, str: 55, agi: 50, vit: 55, size: 100, weapon: armed ? CUDGEL : { name: "fists", force: 4, type: "crush", ticks: 10 }, cover: EVERYDAY_CLOTHES, resolve: 50 + Math.trunc(courage / 4) });
}

export function fenBoarSow(id: string = "sow"): Fighter {
  return fighter({ id, name: "the sow", attack: 30, defence: 20, str: 70, agi: 55, vit: 65, size: 150, weapon: TUSKS, cover: BOAR_HIDE, resolve: 80 });
}

export const FANGS: Weapon = { name: "fangs", force: 9, type: "pierce", ticks: 10, charge: 120 };
export const WOLF_PELT = { cut: 2, pierce: 1, crush: 2 };
/** A grey wolf (DEC-0062): quicker than a man and lighter, quick to break off when hurt. */
export function greyWolf(id: string = "wolf"): Fighter {
  return fighter({ id, name: "the wolf", attack: 32, defence: 30, str: 45, agi: 80, vit: 50, size: 70, weapon: FANGS, cover: WOLF_PELT, resolve: 45 });
}
