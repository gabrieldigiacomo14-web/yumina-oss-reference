// Who the player is becoming (DEC-0068): the ten trait axes of SYS-PROG §traits, moved by what
// the player does; descriptive titles derived from the sheet by rules held as data; and the
// account given at the turn of each year. There is no morality meter: both poles of every axis
// are named without judgement, and nothing here gates an action.
import type { World } from "../../uwe/src/world.ts";

export const AXES = ["courage", "discipline", "patience", "ambition", "composure", "curiosity", "generosity", "candour", "mercy", "fidelity"] as const;
export type Axis = (typeof AXES)[number];

/** The two poles of each axis: [toward +100, toward −100]. */
export const POLES: Record<Axis, [string, string]> = {
  courage: ["bold", "cautious"],
  discipline: ["disciplined", "impulsive"],
  patience: ["patient", "restless"],
  ambition: ["ambitious", "content"],
  composure: ["composed", "volatile"],
  curiosity: ["curious", "settled"],
  generosity: ["generous", "grasping"],
  candour: ["candid", "guarded"],
  mercy: ["merciful", "hard"],
  fidelity: ["steadfast", "faithless"],
};

/** A trait is named at ±60 and keeps its name until the score falls back inside ±40. */
export const NAME_AT = 60;
export const UNNAME_AT = 40;
/** At each season's turn every score moves this far toward zero. */
export const SEASON_FADE = 2;

/**
 * What the player's deeds say of them. Keys are the deeds of people.ts (as the player's act, once
 * however many saw it), fight endings ("fight:<how>"), and commands ("cmd:<type>").
 */
export const TAGS: Record<string, Partial<Record<Axis, number>>> = {
  "worked-shift": { discipline: 2 },
  "fine-work": { patience: 4, discipline: 2 },
  "spoiled-work": { patience: -3 },
  "good-piece": { discipline: 3, ambition: 2 },
  gift: { generosity: 6 },
  "asked-much": { generosity: -3, ambition: 2 },
  taught: { curiosity: 1 },
  repaid: { fidelity: 8 },
  defaulted: { fidelity: -10 },
  stole: { generosity: -4, candour: -3 },
  "made-good": { candour: 5, fidelity: 2 },
  "dug-hall": { curiosity: 8, fidelity: -3 },
  beat: { mercy: -8, composure: -4 },
  parted: { composure: -4 },
  seized: { candour: -2 },
  "backed-at-moot": { courage: 3, generosity: 2 },
  "spoke-against": { courage: 3, candour: 2 },
  hired: { ambition: 4, generosity: 1 },
  unpaid: { fidelity: -10, generosity: -4 },
  dismissed: { fidelity: 2 },
  confided: { patience: 3, mercy: 3 },
  spared: { mercy: 8, generosity: 2 },
  "named-thief": { courage: 2, mercy: -2 },
  "caught-thief": { courage: 4, mercy: -3 },
  "talked-down": { composure: 6, mercy: 2 },
  killed: { mercy: -10, composure: -6 },
  accused: { courage: 2, candour: 2 },
  "accused-wrongly": { composure: -3, mercy: -3 },
  "cmd:fit-lock": { patience: 1 },
  "fight:foe-dead": { courage: 3 },
  "fight:foe-out": { courage: 3 },
  "fight:fled": { courage: -2 },
  "fight:yielded": { courage: -3 },
  "fight:talked": { composure: 3 },
  "cmd:halt-activity": { discipline: -2 },
  "cmd:patch": { patience: 3 },
  "cmd:leave-it": { patience: -3 },
  "cmd:read": { curiosity: 2 },
  "cmd:ask-stone": { curiosity: 2, ambition: 3 },
  "cmd:buy-shop": { ambition: 6 },
  "cmd:lease": { ambition: 3 },
  "cmd:hall": { curiosity: 3 },
};

export interface Self {
  traits?: Partial<Record<Axis, number>>;
  /** named traits: +1 for the first pole, −1 for the second */
  named?: Partial<Record<Axis, 1 | -1>>;
  /** how many times each tagged thing has been done */
  done?: Record<string, number>;
  marked?: { k: string; t: number };
  /** the kinds already counted toward traits today: a habit says something once a day, however often it is done */
  today?: { day: number; kinds: string[] };
  spirits: number;
}

const clamp = (v: number) => Math.max(-100, Math.min(100, v));

function rename(p: Self, a: Axis, say: (t: string) => void): void {
  const s = p.traits![a] ?? 0;
  const named = (p.named ??= {});
  const had = named[a];
  if (Math.abs(s) >= NAME_AT) {
    const pole: 1 | -1 = s > 0 ? 1 : -1;
    if (had !== pole) {
      named[a] = pole;
      say(`You have come to be ${POLES[a][pole === 1 ? 0 : 1]}. It is the kind of thing people say of you now, and they are not wrong.`);
    }
  } else if (had && Math.abs(s) < UNNAME_AT) {
    delete named[a];
    say(`You are not so ${POLES[a][had === 1 ? 0 : 1]} as you were.`);
  }
}

/**
 * Records a tagged act. The same kind at the same instant counts once, so a deed seen by a whole
 * green is one deed. Acting against a named trait costs 2 Spirits, and is said.
 */
export function mark(w: World, p: Self, kind: string, say: (t: string) => void = () => {}): void {
  if (p.marked && p.marked.k === kind && p.marked.t === w.core.now) return;
  p.marked = { k: kind, t: w.core.now };
  (p.done ??= {})[kind] = (p.done[kind] ?? 0) + 1;
  const tag = TAGS[kind];
  if (!tag) return;
  const day = Math.floor(w.core.now / 864000);
  if (!p.today || p.today.day !== day) p.today = { day, kinds: [] };
  if (p.today.kinds.includes(kind)) return;
  p.today.kinds.push(kind);
  const traits = (p.traits ??= {});
  let against = false;
  for (const a of Object.keys(tag) as Axis[]) {
    const d = tag[a]!;
    const pole = p.named?.[a];
    if (pole && Math.sign(d) === -pole) against = true;
    traits[a] = clamp((traits[a] ?? 0) + d);
    rename(p, a, say);
  }
  if (against) {
    p.spirits = Math.max(0, p.spirits - 2);
    say("It sits badly with you. It is not what you are.");
  }
}

/** The season's fading: every score moves toward zero. */
export function fade(p: Self, say: (t: string) => void = () => {}): void {
  if (!p.traits) return;
  for (const a of Object.keys(p.traits) as Axis[]) {
    const s = p.traits[a] ?? 0;
    p.traits[a] = s > 0 ? Math.max(0, s - SEASON_FADE) : Math.min(0, s + SEASON_FADE);
    rename(p, a, say);
  }
}

/** +5 on a check in a named trait's direction, −5 against it. */
export function traitMod(p: Self, a: Axis, dir: 1 | -1): number {
  const n = p.named?.[a];
  return !n ? 0 : n === dir ? 5 : -5;
}

// ----- descriptive titles -----

export type Cond =
  | { skill: string; min: number }
  | { trait: Axis; pole: 1 | -1 }
  | { done: string; min: number }
  | { fact: string; stage: number }
  | { owns: "shop" };

export interface Title {
  id: string;
  name: string;
  kind: "descriptive";
  /** what the title says, in a sentence */
  why: string;
  when: Cond[];
}

/** Strongest first. The sheet shows up to three that hold. */
export const TITLES: Title[] = [
  { id: "wolf-killer", name: "Wolf-killer", kind: "descriptive", why: "you killed the grey wolf of the Holt", when: [{ done: "slew:wolf", min: 1 }] },
  { id: "fen-walker", name: "Fen-walker", kind: "descriptive", why: "you went under the fen and came back knowing what the lights are", when: [{ done: "dug-hall", min: 1 }, { fact: "principle.light", stage: 3 }] },
  { id: "master", name: "Master of a workshop", kind: "descriptive", why: "you own a workshop and pay a hand", when: [{ owns: "shop" }, { done: "hired", min: 1 }] },
  { id: "smith", name: "Smith", kind: "descriptive", why: "your work is good enough to be shown and sold", when: [{ skill: "smithing", min: 40 }, { done: "good-piece", min: 2 }] },
  { id: "peacemaker", name: "Peacemaker", kind: "descriptive", why: "you talk people out of fights, again and again", when: [{ done: "talked-down", min: 3 }, { trait: "composure", pole: 1 }] },
  { id: "thief", name: "Thief", kind: "descriptive", why: "you have been seen stealing, more than once", when: [{ done: "stole", min: 2 }] },
  { id: "defaulter", name: "Bad debtor", kind: "descriptive", why: "you did not pay back what you borrowed", when: [{ done: "defaulted", min: 1 }] },
  { id: "brawler", name: "Brawler", kind: "descriptive", why: "you fight often and hot", when: [{ done: "fight:foe-out", min: 3 }, { trait: "composure", pole: -1 }] },
  { id: "hunter", name: "Boar-sticker", kind: "descriptive", why: "you killed a fen sow", when: [{ done: "slew:sow", min: 1 }] },
  { id: "true", name: "Good for their word", kind: "descriptive", why: "you pay back what you owe and keep what you promise", when: [{ done: "repaid", min: 1 }, { trait: "fidelity", pole: 1 }] },
  { id: "open-hand", name: "Open-handed", kind: "descriptive", why: "you give, unasked", when: [{ done: "gift", min: 3 }, { trait: "generosity", pole: 1 }] },
  { id: "ember", name: "Ember-hand", kind: "descriptive", why: "you work heat as well as anyone in the vale", when: [{ skill: "heat", min: 30 }] },
  { id: "forge-hand", name: "Forge hand", kind: "descriptive", why: "you have worked twenty shifts at the forge", when: [{ done: "worked-shift", min: 20 }] },
];

export interface Sheet extends Self {
  skills: Record<string, number>;
  shop?: { owned?: boolean } | null;
  facts?: Record<string, { s: number; x?: unknown }>;
}

function holds(p: Sheet, c: Cond): boolean {
  if ("skill" in c) return (p.skills[c.skill] ?? 0) >= c.min;
  if ("trait" in c) return p.named?.[c.trait] === c.pole;
  if ("done" in c) return (p.done?.[c.done] ?? 0) >= c.min;
  if ("fact" in c) {
    const f = p.facts?.[c.fact];
    return !!f && !f.x && f.s >= c.stage;
  }
  return !!p.shop?.owned;
}

export function titlesOf(p: Sheet, max = 3): Title[] {
  return TITLES.filter((t) => t.when.every((c) => holds(p, c))).slice(0, max);
}

/** The traits worth saying, strongest first: named ones, then leanings of 30 or more. */
export function traitWords(p: Self): { word: string; named: boolean }[] {
  const out: { word: string; named: boolean; s: number }[] = [];
  for (const a of AXES) {
    const s = p.traits?.[a] ?? 0;
    const n = p.named?.[a];
    if (n) out.push({ word: POLES[a][n === 1 ? 0 : 1], named: true, s: Math.abs(s) + 100 });
    else if (Math.abs(s) >= 30) out.push({ word: POLES[a][s > 0 ? 0 : 1], named: false, s: Math.abs(s) });
  }
  return out.sort((x, y) => y.s - x.s).map(({ word, named }) => ({ word, named }));
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);

/**
 * Who the player has become, in a few sentences: the account given at the year's turn and kept
 * on the sheet. Every clause is counted from the sheet; nothing is invented.
 */
export function becoming(p: Sheet, skillNames: Record<string, string>, rank: (v: number) => string, said: string | null, known: string | null = null): string[] {
  const lines: string[] = [];
  if (known) lines.push(`Hollin knows you as ${known}.`);
  const t = titlesOf(p);
  if (t.length) lines.push(`They call you ${list(t.map((x) => x.name.toLowerCase()))}: ${list(t.map((x) => x.why))}.`);
  const tw = traitWords(p);
  const named = tw.filter((x) => x.named).map((x) => x.word);
  const lean = tw.filter((x) => !x.named).map((x) => x.word);
  if (named.length) lines.push(`You are ${list(named)}.`);
  if (lean.length) lines.push(`You lean toward being ${list(lean.slice(0, 3))}.`);
  if (!named.length && !lean.length) lines.push("Nothing you have done yet has settled what kind of person you are.");
  const best = Object.keys(skillNames)
    .filter((k) => (p.skills[k] ?? 0) > 0)
    .sort((a, b) => (p.skills[b] ?? 0) - (p.skills[a] ?? 0))
    .slice(0, 2);
  if (best.length) lines.push(`Your hands know ${list(best.map((k) => `${skillNames[k].replace(/ \(.*\)$/, "").toLowerCase()} (${rank(p.skills[k] ?? 0)})`))}.`);
  if (said) lines.push(`In the vale they say ${said}.`);
  return lines;
}
