// People who remember (04-systems/social-systems.md): directed relationships in several
// dimensions, deeds kept as memories, conversation as moves, requests resolved by an opposed
// check with odds, and topics composed from the world's current state (lore from state, DEC-0019).
// The engine decides everything here; narration may only phrase it (DEC-0012).
import type { Engine } from "../../uwe/src/engine.ts";
import type { Space, Actor } from "../../uwe/src/space.ts";
import { oddsPercent, resolveCheck, worldDraw } from "../../uwe/src/resolve.ts";
import { DAY, HOUR, logEvent, MINUTE } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { attrMod } from "./character.ts";
import { GOODS, money, price, scarcityIn, region } from "./market.ts";
import { recentNews } from "./region.ts";
import { learnFact, mislearn, stageOf, TOPICS } from "./knowledge.ts";
import { hopeOf } from "./folk.ts";
import { mark, titlesOf, traitMod } from "./self.ts";
import { openTheft, sawThief } from "./thefts.ts";
import { checkWords, wordsBonus } from "./voice.ts";
import { holderOf } from "./offices.ts";
import { hall } from "./sunkhall.ts";

export interface Rel {
  /** familiarity 0–100; the rest −100…100 */
  fam: number;
  aff: number;
  trust: number;
  resp: number;
  fear: number;
  /** positive: they owe the player; negative: the player owes them */
  obl: number;
}

export interface Memory {
  deed: string;
  t: number;
  weight: number;
}

export interface Person extends Actor {
  name: string;
  line: string;
  heals?: boolean;
  /** day of birth */
  born?: number;
  sick?: boolean;
  dead?: boolean;
  /** an office held (offices.ts) */
  office?: string;
  /** for people promoted from a household: which one, and which member (folk.ts) */
  hh?: string;
  serial?: number;
  trade?: string;
  traits: Record<string, number>;
  goal: string;
  rel: Rel;
  mem: Memory[];
  teaches?: string;
  teaching?: number;
  /** a technique this person can show */
  shows?: string;
  lends?: boolean;
}

export const TRAIT_AXES = ["courage", "discipline", "patience", "ambition", "composure", "curiosity", "generosity", "candour", "mercy", "fidelity"];

/** What a deed does to how someone sees the player. Weights decide which memories are kept. */
export const DEEDS: Record<string, { text: string; weight: number; d: Partial<Rel> }> = {
  met: { text: "you first spoke", weight: 1, d: { fam: 4 } },
  talked: { text: "you passed the time of day", weight: 1, d: { fam: 1 } },
  "worked-shift": { text: "you worked a fair shift", weight: 2, d: { fam: 3, resp: 2, aff: 1 } },
  "fine-work": { text: "you mended the bellows better than new", weight: 6, d: { resp: 8, aff: 2 } },
  "spoiled-work": { text: "you tore the bellows seam", weight: 5, d: { resp: -6 } },
  "good-piece": { text: "you made a good piece at the second anvil", weight: 4, d: { resp: 5 } },
  gift: { text: "you gave a gift unasked", weight: 3, d: { aff: 4, obl: 2, fam: 1 } },
  "asked-much": { text: "you asked more than you had earned", weight: 3, d: { aff: -4 } },
  taught: { text: "they taught you", weight: 3, d: { fam: 3, obl: -3 } },
  lent: { text: "they lent you money", weight: 5, d: { obl: -10 } },
  repaid: { text: "you paid back what you owed, in time", weight: 7, d: { trust: 12, resp: 3, obl: 10 } },
  defaulted: { text: "you did not pay back what you owed", weight: 9, d: { trust: -30, aff: -10, resp: -8 } },
  // The law of the P1 valley is deeds with witnesses (04-systems/law-crime-authority.md, P1 scope).
  stole: { text: "you were seen stealing from the crossroads stall", weight: 8, d: { trust: -25, resp: -10, aff: -5 } },
  "made-good": { text: "you paid for what you took, when you were caught", weight: 5, d: { trust: 6, resp: 4 } },
  shamed: { text: "you were named a thief at the crossroads", weight: 7, d: { trust: -15, resp: -10 } },
  "dug-hall": { text: "you went into the drowned hall under the fen", weight: 9, d: { trust: -15, aff: -20, resp: 5 } },
  beat: { text: "you beat someone who caught you stealing", weight: 9, d: { trust: -20, aff: -25, resp: -5 } },
  parted: { text: "they had to pull you out of a brawl at the stall", weight: 5, d: { trust: -6, resp: -4 } },
  seized: { text: "they caught hold of you for a thief", weight: 7, d: { trust: -12, aff: -8 } },
  "backed-at-moot": { text: "you spoke for mending the drain at the moot", weight: 5, d: { resp: 6, aff: 6 } },
  "spoke-against": { text: "you spoke against mending the drain at the moot", weight: 5, d: { aff: -8, trust: -3 } },
  // Work at the player's workshop (DEC-0066).
  hired: { text: "you took them on at the workshop", weight: 5, d: { fam: 5, trust: 4, obl: 3, aff: 2 } },
  unpaid: { text: "you did not pay them what they had worked for", weight: 8, d: { trust: -25, aff: -12, resp: -5 } },
  dismissed: { text: "you let them go from the workshop, paid in full", weight: 3, d: { aff: -4 } },
  // A thief at the door in the night (DEC-0063): what the thief remembers of how they were met.
  confided: { text: "you heard them out when you caught them at your door in the night", weight: 6, d: { fam: 6, trust: 4, aff: 4 } },
  spared: { text: "you let them go with what they took", weight: 6, d: { aff: 8, obl: 6, fam: 3 } },
  "named-thief": { text: "you raised the street on them in the night", weight: 6, d: { aff: -15, trust: -5, fear: 5 } },
  "caught-thief": { text: "you caught them thieving and beat them off", weight: 7, d: { fear: 10, aff: -10, resp: 3 } },
  "talked-down": { text: "you talked them out of a fight", weight: 4, d: { resp: 4, aff: 2 } },
  // Saying someone robbed you (DEC-0070).
  accused: { text: "you said to their face that they robbed you", weight: 6, d: { aff: -10, trust: -5, fear: 5 } },
  "accused-wrongly": { text: "you called them a thief, and they were not", weight: 8, d: { trust: -20, aff: -20, resp: -5 } },
  killed: { text: "you killed someone in a brawl at the crossroads", weight: 10, d: { trust: -60, aff: -40, resp: -20 } },
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * What is said of the player in the valley: the weighty deeds people remember, once they are
 * two days old and have had time to be told. No hidden number is kept: it is counted from memories.
 */
export function repute(w: World): { score: number; said: string | null; kind: string | null } {
  let score = 0;
  let best: Memory | null = null;
  for (const id in w.ents) {
    const n = w.ents[id] as unknown as Person;
    if (n.kind !== "npc" || !n.mem) continue;
    for (const m of n.mem) {
      if (m.weight < 5 || w.core.now - m.t < 2 * DAY) continue;
      const d = DEEDS[m.deed].d;
      score += Math.sign((d.trust ?? 0) + (d.resp ?? 0) + (d.aff ?? 0)) * m.weight;
      if (!best || m.weight > best.weight || (m.weight === best.weight && m.t > best.t)) best = m;
    }
  }
  return { score: clamp(score, -60, 60), said: best ? DEEDS[best.deed].text : null, kind: best ? best.deed : null };
}

/** What a name of thirty or more is a name for, by the deed most remembered (DEC-0075). */
export const KNOWN_FOR: Record<string, string> = {
  "fine-work": "the east-end smith",
  "good-piece": "the east-end smith",
  repaid: "an honest hand",
  "made-good": "an honest hand",
  "backed-at-moot": "a voice on the green",
  hired: "the master at the tollhouse",
  confided: "a friend to those in want",
  spared: "a friend to those in want",
  stole: "the east-end thief",
  shamed: "the east-end thief",
  seized: "the east-end thief",
  defaulted: "a bad payer",
  unpaid: "a bad payer",
  beat: "the brawler at the crossroads",
  killed: "the killer at the crossroads",
  "dug-hall": "the one who dug at the drowned hall",
  "accused-wrongly": "a false accuser",
  "spoke-against": "the one who spoke against the drain",
};
export const RECOGNISED_AT = 30;

/**
 * A recognised title (SYS-PROG, titles): given by the town, not derived from the sheet. It needs a
 * name of thirty or more, for good or ill, and a remembered deed of the same colour to hang it on.
 */
export function recognised(w: World): string | null {
  const r = repute(w);
  if (Math.abs(r.score) < RECOGNISED_AT || !r.kind || !KNOWN_FOR[r.kind]) return null;
  const d = DEEDS[r.kind].d;
  const colour = Math.sign((d.trust ?? 0) + (d.resp ?? 0) + (d.aff ?? 0));
  return colour === Math.sign(r.score) ? KNOWN_FOR[r.kind] : null;
}

/** Record a deed: the relationship moves now and the memory stays. Returns false if it did not count. */
export function deed(w: World, n: Person, kind: string, oncePerDay: boolean = false): boolean {
  const def = DEEDS[kind];
  const day = Math.floor(w.core.now / DAY);
  if (oncePerDay && n.mem.some((m) => m.deed === kind && Math.floor(m.t / DAY) === day)) return false;
  const r = n.rel;
  // Generous people warm faster to kindness; grudging ones cool faster at a wrong.
  const warm = 100 + Math.trunc(n.traits.generosity / 4);
  const hard = 100 - Math.trunc(n.traits.mercy / 4);
  for (const k of Object.keys(def.d) as (keyof Rel)[]) {
    const v = def.d[k]!;
    // Small everyday changes are taken as they are; only the larger ones are coloured by temperament.
    const scaled = k === "fam" || k === "obl" || Math.abs(v) < 4 ? v : Math.trunc((v * (v > 0 ? warm : hard)) / 100);
    r[k] = k === "fam" ? clamp(r[k] + scaled, 0, 100) : clamp(r[k] + scaled, -100, 100);
  }
  n.mem.push({ deed: kind, t: w.core.now, weight: def.weight });
  // Twelve memories are kept: the weightiest, and among equals the most recent.
  if (n.mem.length > 12) {
    let drop = 0;
    for (let i = 1; i < n.mem.length; i++) if (n.mem[i].weight < n.mem[drop].weight || (n.mem[i].weight === n.mem[drop].weight && n.mem[i].t < n.mem[drop].t)) drop = i;
    n.mem.splice(drop, 1);
  }
  // What the deed says of the player, once however many saw it (DEC-0068).
  const p = w.ents.player as any;
  if (p) mark(w, p, kind, (t) => logEvent(w, "say", t));
  return true;
}

/** How the person stands toward the player, in words. Numbers are never shown. */
export function standing(n: Person): string {
  const r = n.rel;
  const know = r.fam < 5 ? "does not know you" : r.fam < 15 ? "knows you by sight" : r.fam < 40 ? "knows you" : "knows you well";
  const parts: string[] = [];
  if (r.aff >= 30) parts.push("is fond of you");
  else if (r.aff >= 10) parts.push("likes you");
  else if (r.aff <= -10) parts.push("does not care for you");
  if (r.resp >= 15) parts.push("respects your work");
  else if (r.resp <= -10) parts.push("thinks little of your work");
  if (r.trust >= 20) parts.push("trusts your word");
  else if (r.trust <= -15) parts.push("does not trust you");
  if (r.obl <= -8) parts.push("is owed by you");
  return `${n.name} ${know}` + (parts.length ? "; " + parts.join(", ") : "") + ".";
}

export interface Request {
  id: string;
  label: string;
  /** how much it costs or risks the person asked */
  size: number;
  term: (r: Rel) => number;
}

export const REQUESTS: Record<string, Request> = {
  teach: { id: "teach", label: "Ask to be taught", size: 22, term: (r) => Math.trunc((r.aff + r.resp) / 3) + Math.trunc(r.fam / 5) },
  show: { id: "show", label: "Ask to be shown the Quenching Palm", size: 34, term: (r) => Math.trunc((r.aff + r.trust) / 2) + Math.trunc(r.resp / 4) + Math.trunc(r.fam / 5) },
  lend: { id: "lend", label: "Ask for the loan of 25 cp", size: 42, term: (r) => Math.trunc(r.trust / 2) + Math.trunc(r.resp / 3) + Math.trunc(r.aff / 5) + Math.trunc(r.fam / 8) },
};

/**
 * Lessons (DEC-0045): what a person knows by their craft, and how far they can take you in it.
 * A lesson is an hour of their time (two from a poor teacher) and lifts what you know one stage,
 * to at least familiar, never past what they can teach; it puts a wrong belief right.
 */
export const LESSONS: Record<string, { fact: string; to: number }[]> = {
  dorn: [{ fact: "method.forging", to: 3 }, { fact: "mat.steel", to: 2 }],
  mira: [{ fact: "sp.fen-boar", to: 3 }, { fact: "place.wallow", to: 2 }, { fact: "law.exchange.price", to: 2 }, { fact: "sign.gnats", to: 2 }, { fact: "principle.light", to: 2 }, { fact: "sp.grey-wolf", to: 2 }],
};
export const LESSON_FEE = 4;

export function lessonsFor(p: { facts?: Record<string, any> }, n: Person): string[] {
  if (n.rel.fam < 10 || n.sick) return [];
  return (LESSONS[n.id] ?? []).filter((l) => stageOf(p, l.fact) < l.to).map((l) => l.fact);
}

export function lessonFee(n: Person): number {
  return n.rel.aff >= 30 ? 0 : LESSON_FEE;
}

export const LOAN = 25;
export const LOAN_DAYS = 6;

interface Talker extends Actor {
  skills: Record<string, number>;
  attrs: Record<string, number>;
  coins: number;
  inv: Record<string, number>;
  pending?: string | null;
  fight?: unknown;
  tutor?: { skill: string; bonus: number; until: number } | null;
  tech?: Record<string, boolean>;
  debts?: { to: string; amount: number; due: number }[];
  journal?: { topic: string; text: string; from: string; t: number }[];
}

export function requestBase(p: Talker, n: Person, q: Request): number {
  // What is said of the player's word counts with anyone asked (DEC-0072): steadfast +5, faithless −5.
  return (p.skills.persuasion ?? 0) + attrMod(p, "persuasion") + q.term(n.rel) - q.size + traitMod(p as any, "fidelity", 1);
}

export function requestOdds(p: Talker, n: Person, id: string): number[] {
  return oddsPercent(requestBase(p, n, REQUESTS[id]));
}

/** Which requests this person could grant at all. */
export function requestsFor(p: Talker, n: Person): string[] {
  const out: string[] = [];
  if (n.teaches && !(p.tutor && p.tutor.until > 0 && p.tutor.skill === n.teaches)) out.push("teach");
  if (n.shows && !(p.tech ?? {})[n.shows]) out.push("show");
  if (n.lends && !(p.debts ?? []).some((d) => d.to === n.id)) out.push("lend");
  return out;
}

export interface Topic {
  id: string;
  label: string;
}

/** What this person can be asked about now. */
export function topicsFor(w: World, n: Person): Topic[] {
  const t: Topic[] = [
    { id: "work", label: "Their work" },
    { id: "prices", label: "Prices" },
    { id: "hopes", label: "What they want" },
    { id: "news", label: "News" },
  ];
  if (n.heals || n.id === "wynn") t.push({ id: "holt", label: "The Holt" });
  if (n.heals) t.push({ id: "sow", label: "The fen" }, { id: "stone", label: "The Leaning Stone" }, { id: "weather", label: "Reading the sky" });
  if (n.id === "wynn") t.push({ id: "stone", label: "The Leaning Stone" }, { id: "sow", label: "The fen" }, { id: "weather", label: "Reading the sky" });
  if (holderOf(w, "reeve")?.id === n.id) t.push({ id: "charter", label: "The Charter Roll" });
  if (n.id === "mira" && n.rel.aff >= 25) t.push({ id: "song", label: "The pool-keepers' song" });
  if (n.mem.length > 1) t.push({ id: "you", label: "What they make of you" });
  const p = w.ents.player as any;
  if (p && openTheft(p, Math.floor(w.core.now / DAY))) t.push({ id: "robbed", label: "The night you were robbed" });
  return t;
}

/** The reply to a topic, composed from the world as it is at this moment. */
export function answer(w: World, n: Person, topic: string): string {
  if (topic === "charter") {
    if (!hall(w)?.roll) return `${n.name} shakes their head. "The Roll burned with the moot-hall. What it said is gone, except what people remember of it."`;
    return n.rel.trust < 10 ? `"The Roll stays in the chest," says ${n.name}. "I don't open it for anyone who asks."` : `${n.name} unlocks the chest and unrolls the Charter for you. Among the weir clauses, in old brown ink: "And no man shall dig nor delve at the drowned hall of the ledger-men in the Greyfen, on pain of outlawry."`;
  }
  if (topic === "song") return `Mira is quiet a while, then sings it low, the way the pool-keepers sing it at the eel-traps: "Thessane shut the counting door, / stopped the wheels that drank the shore; / south of the Pool where the reed grows thin, / nothing sings and none goes in." She does not sing the last verse. "That is not for the town," she says.`;
  if (topic === "work") return n.sick ? `${n.name} is grey in the face and wrapped in a blanket. "Not today. Ask me when I can stand."` : n.line;
  // A child repeats what her gran says, and her gran is not always right (DEC-0045).
  if (n.id === "wynn" && topic === "weather") return `"Gran says when the gnats dance thick at dusk it'll rain the next day," says Wynn. "Gran's always right about rain."`;
  if (n.id === "wynn" && topic === "sow") return `Wynn's eyes go wide. "There's a great pig in the south reeds. Gran says if you stand stock still and look her in the eye she won't touch you. I'd run, though."`;
  if (topic === "weather")
    return n.rel.fam < 8
      ? `${n.name} glances up. "It does what it does. Watch it a few years and you'll know as much as I."`
      : `"Three things worth knowing," says ${n.name}. "Swifts low and the wind backing west: storm tomorrow. A ring round the moon and iron in the air: snow. A sky that clears hard at dusk, stars sharp: frost by morning. The rest is guessing. And never mind the gnats; they dance whatever comes."`;
  if (topic === "news") {
    const com = region(w).com;
    const news = com ? recentNews(com, Math.floor(w.core.now / DAY)) : [];
    return news.length ? `${n.name} tells you what is being said. ${news.join(" ")}` : `"Nothing worth the telling," says ${n.name}. "And long may it stay so."`;
  }
  if (topic === "hopes") {
    const goal = n.hh !== undefined ? hopeOf(w, region(w).com, n as any, Math.floor(w.core.now / DAY)) : n.goal;
    return n.rel.fam < 8 ? `${n.name} looks you over. "That's my own affair, till I know you better."` : `${n.name} thinks. "${goal}"`;
  }
  if (topic === "prices") {
    const day = Math.floor(w.core.now / DAY);
    let dear = GOODS[0], cheap = GOODS[0];
    for (const g of GOODS) {
      if (scarcityIn(region(w), g.id) > scarcityIn(region(w), dear.id)) dear = g;
      if (scarcityIn(region(w), g.id) < scarcityIn(region(w), cheap.id)) cheap = g;
    }
    const dearM = scarcityIn(region(w), dear.id);
    const cheapM = scarcityIn(region(w), cheap.id);
    const a = dearM > 1150 ? `${cap(dear.name)} is dear just now, ${money(price(w, dear.id))} the ${dear.unit}` : "Nothing is dear just now";
    const b = cheapM < 870 ? `; ${cheap.name} is cheap, ${money(price(w, cheap.id))}` : "";
    const c = day % 6 === 4 ? " Market day is tomorrow: the dealers take a smaller cut then." : day % 6 === 5 ? " It is market day: buy today if you are buying." : "";
    return `"${a}${b}.${c}"`;
  }
  if (topic === "sow") {
    const sow = w.ents.sow as any;
    if (sow && !sow.body.dead) {
      sow.warned = true;
      return `"There's a sow farrowed in the south reeds, by the old wallow," says ${n.name}. "Leave her be till Seedfall is out. She put the miller's dog in the ground last year." And the water is a hand higher than it was at Icebreak last, she adds; it has been rising these six years.`;
    }
    return `"The south reeds are quiet now," says ${n.name}. "The water is a hand higher than last year. It has been rising these six years."`;
  }
  if (topic === "robbed") {
    const p = w.ents.player as any;
    const t = openTheft(p, Math.floor(w.core.now / DAY));
    const thief = t ? (w.ents[t.by] as any) : null;
    if (t && thief && sawThief(w, n, t)) {
      t.told = t.by;
      return `${n.name} lowers their voice. "I was up with the baby that night. I saw ${thief.name} in the lane by your door, late, going home quick."`;
    }
    if (t && n.id === t.by) return `"Robbed? That's hard," says ${n.name}, and finds something to look at over your shoulder.`;
    return `"Robbed? That's hard," says ${n.name}. "I heard nothing. I sleep like the dead."`;
  }
  if (topic === "holt") {
    if (n.id === "wynn") return `"There's a wolf up the Holt," says Wynn. "Gran says it won't come near anyone carrying iron. So I take a nail."`;
    const wolf = Object.values(w.ents).some((e: any) => e.foe === "wolf" && !e.gone && !e.body?.dead);
    return wolf
      ? `"There's a wolf in the Holt, denned under the rocks at the top end," says ${n.name}. "By day, in a good season, it keeps out of your way. Don't be in the trees at dusk, and don't go up at all between the Long Vigil and the thaw. If it comes, face it and back off. Don't run. And fire: it hates fire."`
      : `"The Holt's quiet now," says ${n.name}. "No wolf. There'll be another down from the hills one winter; there always is. Face it and back off, if one comes. Don't run."`;
  }
  if (topic === "stone")
    return n.id === "wynn"
      ? `${n.name} drops her voice. "My gran says you ask it out loud and it tells you the price before you say yes. She says never say yes the first time."`
      : `"It keeps its word," says ${n.name}, "and it expects yours. It names the whole price before you agree. It is not kind and it is not cruel. Have a witness if it is anything large."`;
  if (topic === "you") {
    const best = [...n.mem].sort((a, b) => b.weight - a.weight || b.t - a.t)[0];
    return `${standing(n)} ${n.name} remembers most that ${DEEDS[best.deed].text}.`;
  }
  return `${n.name} has nothing to say about that.`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function installPeople(engine: Engine, space: Space) {
  const P = (w: World) => w.ents.player as unknown as Talker;
  const say = (w: World, t: string) => logEvent(w, "say", t);
  const who = (w: World, id: string): Person | null => {
    const n = w.ents[id] as unknown as Person | undefined;
    return n && n.kind === "npc" && !n.dead ? n : null;
  };
  const can = (w: World, c: any): string | null => {
    const p = P(w);
    const n = who(w, c.npc);
    if (p.fight) return "not-now";
    if (p.pending) return "decide-first";
    if (p.act && p.act.k !== "move") return "busy";
    if (!n) return "no-one-there";
    return Math.abs(p.x - n.x) <= 1 && Math.abs(p.y - n.y) <= 1 ? null : "too-far";
  };
  const note = (w: World, topic: string, text: string, from: string) => {
    const p = P(w);
    p.journal = (p.journal ?? []).filter((j) => !(j.topic === topic && j.from === from));
    p.journal.push({ topic, text, from, t: w.core.now });
    if (p.journal.length > 30) p.journal.shift();
  };

  engine.command("ask", {
    validate: (w, c) => can(w, c) ?? (topicsFor(w, who(w, c.npc)!).some((t) => t.id === c.topic) ? null : "nothing-to-say"),
    apply: (w, c) => {
      const p = P(w);
      const n = who(w, c.npc)!;
      if (n.mem.length === 0) {
        // A stranger has still heard what is said of you, and meets you with it.
        const rep = repute(w);
        if (rep.score !== 0) {
          n.rel.trust = clamp(n.rel.trust + Math.trunc(rep.score / 6), -100, 100);
          n.rel.resp = clamp(n.rel.resp + Math.trunc(rep.score / 8), -100, 100);
          say(w, `${n.name} has heard of you: that ${rep.said}.`);
        }
        // A title goes before the one who earned it (DEC-0072).
        const known = recognised(w);
        const t = titlesOf(p as any)[0];
        if (known) say(w, `"You'll be ${known}," says ${n.name}.`);
        else if (t) say(w, `"You'll be the one they call ${t.name.toLowerCase()}," says ${n.name}.`);
      }
      deed(w, n, n.mem.length === 0 ? "met" : "talked", n.mem.length > 0);
      const text = answer(w, n, c.topic);
      say(w, text);
      note(w, c.topic, text, n.name);
      // What is told becomes something known, marked as told (SYS-KNOW §3).
      // The healer and the smith speak from their craft: their word outweighs a saying (DEC-0045).
      const told = (id: string, stage: number) => learnFact(w, p as any, id, stage, "told", n.name, !!(n.heals || n.lends));
      if (c.topic === "stone") {
        told("place.stone", 1);
        told("law.exchange.price", 1);
      } else if (c.topic === "charter" && hall(w)?.roll && n.rel.trust >= 10) learnFact(w, p as any, "hist.hall", 2, "read", "the Hollin Charter Roll");
      else if (c.topic === "song") {
        learnFact(w, p as any, "hist.keeper", 2, "told", n.name);
        learnFact(w, p as any, "hist.way", 1, "told", n.name);
        learnFact(w, p as any, "hist.hall", 1, "told", n.name);
      } else if (n.id === "wynn" && c.topic === "sow") mislearn(w, p as any, "sp.fen-boar", n.name);
      else if (n.id === "wynn" && c.topic === "weather") mislearn(w, p as any, "sign.gnats", n.name);
      else if (n.id === "wynn" && c.topic === "holt") mislearn(w, p as any, "sp.grey-wolf", n.name);
      else if (c.topic === "holt") {
        told("sp.grey-wolf", 2);
        if (text.includes("denned")) told("place.holt-den", 2);
      }
      else if (c.topic === "sow") {
        told("sp.fen-boar", 2);
        told("place.wallow", 2);
      } else if (c.topic === "prices" && text.includes("arket day")) told("custom.market-day", 2);
      else if (c.topic === "work" && n.lends && n.rel.fam >= 10 && !n.sick) told("method.forging", 2);
      else if (c.topic === "weather" && n.rel.fam >= 8) for (const k of ["storm", "snow", "frost", "gnats"]) told("sign." + k, 2);
      p.path = [];
      space.begin(w, p, "talk", 2 * MINUTE);
    },
  });

  engine.command("give", {
    validate: (w, c) => can(w, c) ?? ((P(w).inv[c.item] ?? 0) < 1 ? "you-have-none" : null),
    apply: (w, c) => {
      const p = P(w);
      const n = who(w, c.npc)!;
      p.inv[c.item] -= 1;
      const counted = deed(w, n, "gift", true);
      say(w, counted ? `${n.name} takes it with a nod of real thanks.` : `${n.name} takes it. "You've done enough for one day."`);
      p.path = [];
      space.begin(w, p, "talk", MINUTE);
    },
  });

  // Requests: an opposed check with the relationship on the player's side and the size of the ask against (SYS-SOCIAL §6).
  engine.command("request", {
    validate: (w, c) => can(w, c) ?? (c.words !== undefined && !checkWords(c.words) ? "bad-words" : who(w, c.npc)!.sick ? "they-are-ill" : requestsFor(P(w), who(w, c.npc)!).includes(c.what) ? null : "they-cannot-grant-that"),
    apply: (w, c) => {
      const p = P(w);
      const n = who(w, c.npc)!;
      const q = REQUESTS[c.what];
      // The same asking on the same day is the same answer: come back when something has changed.
      // The player's own words, judged for this person, move the ask (DEC-0071); a second asking the same day is still the same answer.
      const r = resolveCheck(w, { stream: "social", actor: p.id, verb: "ask-" + q.id, target: n.id + ":" + requestBase(p, n, q), base: requestBase(p, n, q) + wordsBonus(checkWords(c.words), n.traits), window: DAY, maxAttempts: 1 });
      p.path = [];
      space.begin(w, p, "talk", 3 * MINUTE);
      if (r.attempt > 1) return void say(w, `${n.name} has given an answer today. Nothing has changed since.`);
      if (r.band === 0) {
        deed(w, n, "asked-much");
        return void say(w, `${n.name}'s face closes. "You take a deal on yourself."`);
      }
      if (r.band === 1) return void say(w, `${n.name} shakes their head. "Not yet. I hardly know what you are."`);
      if (q.id === "teach") {
        const bonus = (r.band === 2 ? 10 : 20) + Math.trunc((n.teaching ?? 20) / 2);
        p.tutor = { skill: n.teaches!, bonus, until: w.core.now + (r.band === 4 ? 2 : 1) * DAY };
        deed(w, n, "taught");
        say(w, r.band === 2 ? `"Watch, then, while I work. I have no time to stand over you." (${n.teaches}: learning +${bonus}% until this time tomorrow)` : `${n.name} shows you how it is done, slowly, and makes you do it again. (${n.teaches}: learning +${bonus}% ${r.band === 4 ? "for two days" : "until this time tomorrow"})`);
      } else if (q.id === "show") {
        if (r.band === 2) return void say(w, `"Not today. Come when the reeds are cut, and bring your patience."`);
        p.tech = { ...(p.tech ?? {}), [n.shows!]: true };
        if ((p.skills.flow ?? 0) < 5) p.skills.flow = 5;
        deed(w, n, "taught");
        say(w, `${n.name} cups her wet hand and turns it over, and the air above the path darkens and drips. She makes you do it until your fingers ache. You know the Quenching Palm (Flow).`);
      } else if (q.id === "lend") {
        const amount = r.band === 2 ? LOAN / 2 : LOAN;
        p.coins += amount;
        p.debts = [...(p.debts ?? []), { to: n.id, amount, due: w.core.now + LOAN_DAYS * DAY }];
        deed(w, n, "lent");
        say(w, `${n.name} counts ${money(amount)} into your hand. "Back by the next market day but one. I will not ask twice."`);
      }
    },
  });

  engine.command("lesson", {
    validate: (w, c) => {
      const n = who(w, c.npc);
      return can(w, c) ?? (!lessonsFor(P(w) as any, n!).includes(c.fact) ? "they-cannot-teach-you-that" : P(w).coins < lessonFee(n!) ? "you-have-not-enough" : null);
    },
    apply: (w, c) => {
      const p = P(w);
      const n = who(w, c.npc)!;
      const l = LESSONS[n.id].find((x) => x.fact === c.fact)!;
      const fee = lessonFee(n);
      p.coins -= fee;
      const to = Math.min(l.to, Math.max(2, stageOf(p as any, l.fact) + 1));
      deed(w, n, "taught", true);
      const slow = (n.teaching ?? 20) < 30;
      say(w, `${n.name} ${fee ? `takes ${money(fee)} and ` : ""}sits you down and goes over it${slow ? ", slowly and twice, for they are no great teacher" : ""}: ${TOPICS[l.fact].title.toLowerCase()}.`);
      learnFact(w, p as any, l.fact, to, "taught", n.name);
      p.path = [];
      space.begin(w, p, "talk", (slow ? 2 : 1) * HOUR);
    },
  });

  engine.command("repay", {
    validate: (w, c) => {
      const p = P(w);
      const d = (p.debts ?? []).find((x) => x.to === c.npc);
      return can(w, c) ?? (!d ? "you-owe-nothing-here" : p.coins < d.amount ? "you-have-not-enough" : null);
    },
    apply: (w, c) => {
      const p = P(w);
      const n = who(w, c.npc)!;
      const d = p.debts!.find((x) => x.to === c.npc)!;
      p.coins -= d.amount;
      p.debts = p.debts!.filter((x) => x !== d);
      deed(w, n, "repaid");
      say(w, `You pay ${n.name} the ${money(d.amount)} you owed. They weigh the coins and you, and nod.`);
    },
  });

  /** Once a game day: debts fall due; a tutor's time runs out. */
  function day(w: World): void {
    const p = P(w);
    for (const d of [...(p.debts ?? [])]) {
      if (w.core.now < d.due) continue;
      const n = who(w, d.to);
      if (n) deed(w, n, "defaulted");
      p.debts = p.debts!.filter((x) => x !== d);
      say(w, `The day for paying ${n ? n.name : "your debt"} has passed. Word of it will go round the market.`);
    }
    if (p.tutor && p.tutor.until <= w.core.now) p.tutor = null;
  }

  return { day };
}

/** Bonus to learning from a tutor's recent teaching. */
export function tutorBonus(w: World, p: { tutor?: { skill: string; bonus: number; until: number } | null }, skill: string): number {
  return p.tutor && p.tutor.skill === skill && p.tutor.until > w.core.now ? p.tutor.bonus : 0;
}

/** Seeded starting traits and a blank relationship: the same person in every load of the same world. */
export function personProps(w: World, id: string): Pick<Person, "traits" | "rel" | "mem"> {
  const traits: Record<string, number> = {};
  for (const a of TRAIT_AXES) traits[a] = worldDraw(w, 121, "trait", id, a) - 60;
  return { traits, rel: { fam: 0, aff: 0, trust: 0, resp: 0, fear: 0, obl: 0 }, mem: [] };
}
