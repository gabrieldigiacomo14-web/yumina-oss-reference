import {
  AX, BODY, BUNNY, FIELD, FIRE, FIRE_SEATS, HOMES, HOUSES, MOON, PLAZA, SLEIGH, STARS, TREE, TREE_ART, WHEEL_HOST, beforePlaza, clampToField, depthScale, dist, distToSegment, maxY, offPlaza, onPlaza, treeHalf, type House,
} from "./geometry";
import { carry, dangle, grab, release, type Held } from "./carry";

/**
 * The Mushies' snowy village, as a little game: each Mushie is an NPC with a personality and
 * a brain that keeps choosing what to do next from what is going on around it (who is near,
 * whether a snowman stands, whether someone is asleep at home, whether a snowball fight is on).
 * Everything here is plain numbers, so it can be simulated fast in tests; snow-world.tsx draws it.
 *
 * Each activity is a generator: it runs a little every frame (`const dt = yield`) and can
 * hand over to smaller steps (`yield* walkTo(...)`). Something that happens TO a Mushie
 * (hit by a snowball, tagged, caught in a gust) runs as a reaction on top and then the
 * activity carries on.
 */

export interface Persona {
  name: string;
  /** how often running ends in a trip */
  clumsy: number;
  /** likes running, chasing, jumping */
  lively: number;
  /** joins what others are doing */
  social: number;
  /** knocks snowmen over, starts snowball fights */
  prank: number;
  build: number;
  sleepy: number;
  fight: number;
  /** carries presents, hangs ornaments */
  helper: number;
  dance: number;
}

export const PERSONAS: Persona[] = [
  { name: "Pip", clumsy: 1.6, lively: 1.8, social: 1, prank: 0.6, build: 0.4, sleepy: 0.3, fight: 1, helper: 0.4, dance: 1 },
  { name: "Bramble", clumsy: 0.6, lively: 0.7, social: 0.8, prank: 0.1, build: 2.4, sleepy: 0.6, fight: 0.4, helper: 1, dance: 0.6 },
  { name: "Sprout", clumsy: 0.9, lively: 1.3, social: 0.9, prank: 2.2, build: 0.3, sleepy: 0.4, fight: 1.8, helper: 0.2, dance: 0.7 },
  { name: "Dozy", clumsy: 1, lively: 0.4, social: 0.6, prank: 0.1, build: 0.5, sleepy: 2.4, fight: 0.3, helper: 0.6, dance: 0.4 },
  { name: "Holly", clumsy: 0.5, lively: 0.8, social: 1.2, prank: 0.1, build: 0.8, sleepy: 0.6, fight: 0.4, helper: 2.4, dance: 1.2 },
  { name: "Juniper", clumsy: 0.8, lively: 1.2, social: 2.2, prank: 0.3, build: 0.6, sleepy: 0.5, fight: 0.8, helper: 0.8, dance: 2.2 },
  { name: "Pepper", clumsy: 1, lively: 1.5, social: 1.2, prank: 0.8, build: 0.3, sleepy: 0.3, fight: 2.4, helper: 0.3, dance: 0.6 },
  { name: "Maple", clumsy: 1.2, lively: 1.3, social: 0.8, prank: 0.3, build: 0.5, sleepy: 0.5, fight: 0.6, helper: 0.4, dance: 0.6 },
  { name: "Clove", clumsy: 0.7, lively: 0.5, social: 1.1, prank: 0.2, build: 0.9, sleepy: 1, fight: 0.4, helper: 1.2, dance: 1 },
  // looks after the prize wheel: always there, never off playing (see *host)
  { name: "Jingle", clumsy: 0, lively: 0, social: 0, prank: 0, build: 0, sleepy: 0, fight: 0, helper: 0, dance: 0 },
];

/**
 * Each Mushie has a job it keeps at most of the time, alone or with the one or two who share it
 * (Jack, Dec 4: "assign each of them a job ... they only move around once in a while").
 * The number is how much it likes each part of its job. Every minute or two it takes a break
 * (one or two other things), each on its own clock so they never all get up at once.
 */
export const JOBS: Record<string, Record<string, number>> = {
  Maple: { snowflakes: 3, catch: 3, "snow angel": 1.5, draw: 1 }, // out in the snow, with Pip
  Pip: { catch: 3, "snow angel": 2, toss: 1.2, hop: 0.6 },
  Clove: { campfire: 5 }, // marshmallows at the fire, with Dozy (friends nearby on a break come and sit too)
  Dozy: { campfire: 5, stargaze: 0.5 }, // dozes by the fire with Clove (a real nap in a cottage only on a break)
  Pepper: { fight: 3, "join fight": 4, pile: 1.2, catch: 1.5, toss: 0.6, "throw at you": 0.15 }, // snowballs, with Sprout
  Sprout: { fight: 2, "join fight": 4, catch: 1.5, prank: 3, pile: 0.6, toss: 0.6, "throw at you": 0.15 },
  Bramble: { build: 5, admire: 0.8, draw: 0.8, pile: 0.5, knock: 2.4 }, // snowmen (and waking Dozy next door)
  Holly: { ornament: 3, present: 1.2, cocoa: 1, dance: 1 }, // the tree (and a little dance by it)
  Juniper: { dance: 4, sing: 2, wave: 0.4 }, // (phone village only) dancing and carols
};
/** what a Mushie does in place when its job has nothing to do right now (never just walking about) */
const STAY = ["look", "sit", "snowflakes", "draw", "toss", "laugh", "wave at you"];

/** What you can ask a Mushie to do when you click it, and the activity each one starts. */
export const ORDERS = ["campfire", "build", "snowballs", "catch", "tag", "follow", "tree", "dance", "sing", "sleep", "angel", "cocoa", "stars"] as const;
export type Order = (typeof ORDERS)[number];
const ORDER_ACT: Record<Order, string> = {
  campfire: "campfire", build: "build", snowballs: "fight", tree: "ornament", dance: "dance",
  sing: "sing", sleep: "go home", angel: "snow angel", cocoa: "cocoa", stars: "stargaze", catch: "catch", tag: "chase", follow: "follow you",
};
/**
 * How each Mushie greets you when you click it, in its own way (Jack, Dec 4: "they look towards you with
 * different attitudes"): a few poses (pose, seconds, how high it bobs), the pose it listens in, its little signs.
 */
const GREET: Record<string, { intro: [string, number, number][]; idle: string; emote: string[] }> = {
  Maple: { intro: [["hop", 0.45, 0.1], ["cheer", 0.7, 0.08]], idle: "look", emote: ["!", "♪"] }, // cheerful
  Pip: { intro: [["hop", 0.35, 0.12], ["trip", 0.35, 0], ["getup", 0.5, 0], ["laugh", 0.6, 0.03]], idle: "look", emote: ["!", "…", "♪"] }, // clumsy
  Clove: { intro: [["wave", 1.1, 0]], idle: "look", emote: ["❤"] }, // calm
  Dozy: { intro: [["stretch", 1.2, 0.02]], idle: "look", emote: ["z", "…"] }, // sleepy
  Pepper: { intro: [["windup", 0.6, 0], ["laugh", 0.7, 0.03]], idle: "look", emote: ["!", "♪"] }, // playful (pretends to throw)
  Sprout: { intro: [["sneak", 0.6, 0], ["laugh", 0.6, 0.03]], idle: "look", emote: ["?", "♪"] }, // cheeky
  Bramble: { intro: [["pat", 0.6, 0.02], ["look", 0.3, 0]], idle: "look", emote: ["…", "❤"] }, // shy and hard-working
  Holly: { intro: [["wave", 0.8, 0], ["cheer", 0.5, 0.06]], idle: "look", emote: ["❤", "✦"] }, // kind
  Juniper: { intro: [["dance_a", 0.4, 0.04], ["dance_b", 0.4, 0.04], ["dance_a", 0.4, 0.04]], idle: "look", emote: ["♪", "♫"] }, // musical
};

export type Act = Generator<void, void, number>;
type Step<T = void> = Generator<void, T, number>;

export interface Agent {
  id: number;
  p: Persona;
  /** where it likes to be: it mostly wanders and plays around here */
  spot: { x: number; y: number };
  x: number;
  y: number;
  /** 1 = facing right */
  face: 1 | -1;
  pose: string;
  /** visual offsets: lift is in body heights (up), rot in degrees, sx/sy squash */
  lift: number;
  rot: number;
  sx: number;
  sy: number;
  alpha: number;
  emote: string | null;
  emoteUntil: number;
  energy: number;
  activity: string;
  /** inside a house (HOUSES[house]) */
  home: boolean;
  house: number;
  knocked: boolean;
  /** the stride, for walking frames and footprints */
  stride: number;
  step: 0 | 1;
  gen: Act | null;
  react: Act | null;
  /** what the Mushie is doing right now that others may notice */
  doing: "free" | "sleep" | "build" | "dance" | "fight" | "chase" | "flee" | "busy";
  busySince: number;
  /** may not turn around again before this time (stops left-right flicker in a crowd) */
  faceLock: number;
  /** when it last left the campfire (comes back after a while, not straight away) */
  fireAt: number;
  /** keeps at its job (see JOBS) until this time, then takes a short break */
  jobUntil: number;
  /** things left to do on its break before it goes back to its job */
  breakLeft: number;
  /** roasting a marshmallow by the fire: -1 = no stick, else how toasted it is (0 white, 1 burnt) */
  stick: number;
  /** 0 = the stick held out to the fire, 1 = brought up to its mouth (eating the marshmallow) */
  stickUp: number;
  /** someone it may stand close to for a moment (helping them up): personal space leaves these two be until buddyUntil */
  buddy: number;
  buddyUntil: number;
  /** playing a game for two with this one (leapfrog, a race) until playUntil: they may cross and stand side by side */
  playmate: number;
  playUntil: number;
  /** what it was doing when a reaction began, given back when the reaction ends (so the paused activity carries on as it was) */
  doingBefore: Agent["doing"];
  /** runs the prize wheel */
  host: boolean;
  /** which way round the plaza it is walking (1 or -1), while it is going round it; 0 otherwise */
  round: number;
  /** hanging from your pointer (carry.ts) */
  held: Held | null;
  /** off the ground because you picked it up: hanging, falling, on a roof... (nobody plays with it or steps aside for it) */
  aloft: boolean;
  /** someone clicked it: it stands facing you while its card is open */
  listening: boolean;
  /** when the pointer last made it look up at you */
  noticedAt?: number;
  /** off to do what you asked it: friends do not pull it into their games until then */
  orderedUntil?: number;
  /** when your recent snowballs hit it (three in a short while and it starts a snowball fight) */
  yourHits?: number[];
  /** inside something you put it in (carry.ts): nothing of it shows below this height on the painting.
   *  jag: the edge is ragged, like fir boughs in front of it (in the tree); else straight (the rim of a chimney) */
  tuck?: { y: number; jag: boolean } | null;
  /** drawn behind the Christmas tree's own picture (it sits behind the tip and the star) */
  behind?: boolean;
  /** fishing from the moon: the line from the tip of its rod (how long, in body heights; how far it swings, in
   *  degrees) and the little star on its hook (0 = none yet, 1 = caught and shining) */
  line?: { len: number; sway: number; star: number } | null;
}

/** Something a Mushie made on the snow that stays a while: a drawing, or a little pile of snowballs. */
export interface Mark { x: number; y: number; t: number; kind: "heart" | "star" | "smile" | "pile"; /** drawing: how finished (0..1); pile: how many balls */ n: number; face: number }
export interface Print { x: number; y: number; t: number; kind: "foot"; side: number; face: number }
export interface Ball { /** one you threw at the snowman */ snowman?: boolean; x0: number; y0: number; h0: number; x1: number; y1: number; h1: number; t0: number; dur: number; x: number; y: number; h: number; done: boolean; /** a lob straight up for fun */ high?: boolean }
export interface Puff { x: number; y: number; h: number; t: number; size: number; /** moon dust: pale gold, and slow (little gravity up there) */ moon?: boolean }
/** A twinkle of gold light up on the painting (x %, y in units from the bottom): the tree's lights near a Mushie sitting in it, a star on a hook. */
export interface Glint { x: number; y: number; size: number; delay: number }
/** Loose snow shaken off a bough: a few clumps that fall this far (units) and fade. */
export interface Sift { x: number; y: number; fall: number; n: number }
export interface Snowman {
  x: number;
  y: number;
  owner: number;
  /** 0 = being started, 1 = one ball, 2 = two balls, 3 = finished */
  stage: 0 | 1 | 2 | 3;
  /** snowballs you threw at it: the third knocks it over */
  hits?: number;
  broken: boolean;
  brokenAt: number;
  /** the ball being rolled, if any: where it is and its radius (in % of the painting's height) */
  rolling: { x: number; y: number; r: number } | null;
  touched: number;
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How close two Mushies may stand (screen units; about one Mushie's width). */
/** how close two Mushies may stand (screen units; a Mushie is about 9 wide) */
const SPACE = 11.5;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

export class World {
  t = 0;
  agents: Agent[];
  prints: Print[] = [];
  marks: Mark[] = [];
  balls: Ball[] = [];
  puffs: Puff[] = [];
  glints: Glint[] = [];
  sifts: Sift[] = [];
  snowman: Snowman | null = null;
  /** a little choir singing carols somewhere on the snow (one at a time) */
  choir: { x: number; y: number; until: number; lead: number } | null = null;
  /** the Mushie currently choosing a spot (so it does not count itself as a crowd) */
  self: Agent | null = null;
  /** per house: how bright its doorway is (a knock lights it) */
  glow: number[] = HOUSES.map(() => 0);
  /** a shooting star now and then: where it starts and ends in the sky (% of the painting), and when */
  star: { x0: number; y0: number; x1: number; y1: number; t0: number } | null = null;
  nextStar = 12;
  /** a breeze now and then (Jack, Dec 4): it blows from one side for a few seconds; dir 1 = towards the right */
  gust: { t0: number; dur: number; dir: 1 | -1 } | null = null;
  nextGust = 30;
  /** a white snow bunny that hops through now and then: where it is, which way it faces, mid-hop or sitting */
  bunny: { x: number; y: number; dir: 1 | -1; hop: boolean; lift: number; alpha: number; scared: boolean } | null = null;
  bunnyGen: Generator<void, void, number> | null = null;
  nextBunny = 60;
  /** snowballs you threw (clicking the snow): each lands with a puff */
  yourBalls: Ball[] = [];
  lastThrow = -9;
  /** when a Mushie last threw one at you (not too often) */
  thrownAtYou = -99;
  /** when you last clicked the fire, the snowman or the tree (the picture flares, wobbles or sparkles) */
  fireFlare = -99;
  /** where your pointer last was over the open snow (the page sets it), for a Mushie following you */
  pointerAt: { x: number; y: number; t: number } | null = null;
  /** Santa's sleigh crossing the sky past the moon now and then (a silhouette): when it started, or null */
  sleigh: { t0: number; dur: number } | null = null;
  /** a present Santa dropped (click the sleigh): it floats down on a little parachute, then a Mushie runs to open it */
  gift: { x: number; y: number; h: number; h0: number; t0: number; color: number; landed: boolean; opened: number } | null = null;
  nextSleigh = 90;
  /** baubles the Mushies have hung on the tree (the newest twelve stay) */
  baubles: { x: number; y: number; c: number; t: number }[] = [];
  /** when you last clicked the lamp (its light flares and the wreath swings) */
  lampFlare = -99;
  snowmanWobble = -99;
  treeSparkle = -99;
  /** a push to the Christmas tree (someone landed in it): the renderer takes it and swings the tree */
  shakeTree = 0;
  /** someone went down (or came up) this chimney: a burst of soot */
  soot: { i: number; t: number } | null = null;
  /** the prize wheel's Mushie: calling you over (a spin is waiting), or just minding the wheel */
  hostCalls = false;
  /** who sits at each seat round the campfire (-1 = free) */
  seats: number[] = FIRE_SEATS.map(() => -1);
  fightUntil = 0;
  /** every activity start, for tests and debugging */
  log: string[] = [];
  rnd: () => number;

  constructor(seed = Date.now()) {
    this.rnd = mulberry32(seed);
    this.agents = PERSONAS.filter((p) => HOMES[p.name]).map((p, i) => {
      const spot = HOMES[p.name]!, { x, y } = p.name === "Jingle" ? spot : clampToField(spot.x, spot.y);
      return {
        id: i, p, spot, x, y, face: this.rnd() < 0.5 ? 1 : -1, pose: "look", lift: 0, rot: 0, sx: 1, sy: 1, alpha: 1,
        emote: null, emoteUntil: 0, energy: 0.5 + this.rnd() * 0.5, activity: "start", home: false, house: -1, knocked: false,
        stride: 0, step: 0, gen: null, react: null, doing: "free", busySince: 0, faceLock: 0, fireAt: -999, jobUntil: 20 + this.rnd() * 110, breakLeft: 0, stick: -1, stickUp: 0, buddy: -1, buddyUntil: 0, playmate: -1, playUntil: 0, doingBefore: "free", round: 0, listening: false, host: p.name === "Jingle", held: null, aloft: false,
      };
    });
  }

  r(a: number, b: number) { return a + this.rnd() * (b - a); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rnd() * list.length)]!; }

  emote(a: Agent, e: string, secs = 1.4) { a.emote = e; a.emoteUntil = this.t + secs; }
  puff(x: number, y: number, size = 1, h = 0, moon = false) { this.puffs.push({ x, y, h, t: this.t, size, moon }); if (this.puffs.length > 24) this.puffs.shift(); }
  /** A few gold twinkles round a spot up on the painting (x %, y units), within `spread` units of it. */
  glint(x: number, y: number, n = 3, spread = 4) {
    for (let i = 0; i < n; i++) this.glints.push({ x: x + this.r(-spread, spread) / AX, y: y + this.r(-spread, spread) * 0.7, size: this.r(0.6, 1.15), delay: i * 0.1 + this.r(0, 0.08) });
    if (this.glints.length > 40) this.glints.splice(0, this.glints.length - 40);
  }
  /** Snow shaken loose up there falls `fall` units. */
  sift(x: number, y: number, fall: number, n = 5) { this.sifts.push({ x, y, fall: Math.max(2, fall), n }); if (this.sifts.length > 12) this.sifts.shift(); }
  print(x: number, y: number, kind: Print["kind"], side: number, face: number) {
    this.prints.push({ x, y, t: this.t, kind, side, face });
    if (this.prints.length > 90) this.prints.shift();
  }

  visible(a: Agent) { return !a.home; }
  others(a: Agent) { return this.agents.filter((b) => b !== a && !b.home && !b.aloft); }

  /** Something happens to a Mushie: run it on top of what it was doing. */
  interrupt(a: Agent, act: Act) {
    if (a.home || a.aloft) return;
    if (!a.react) a.doingBefore = a.doing;
    a.react = act;
    a.stickUp = 0;
    a.stick = -1; // the marshmallow is put away (roasting starts again with a fresh one)
  }

  tick(dt: number) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    for (const a of this.agents) {
      if (a.emote && this.t > a.emoteUntil) a.emote = null;
      if (a.held) dangle(this, a, dt);
      else if (a.react) {
        if (a.react.next(dt).done) { a.react = null; a.doing = a.doingBefore; }
      } else {
        // a safety net: nothing goes on for minutes (a turn by the fire or a nap aside); it gets on with its day
        if (a.gen && !a.home && !a.listening && a.activity !== "campfire" && a.activity !== "go home" && !a.host && this.t - a.busySince > 120) { a.gen.return(undefined); a.gen = null; a.doing = "free"; }
        if (!a.gen) this.choose(a);
        if (a.gen && a.gen.next(dt).done) a.gen = null;
      }
      a.energy = Math.max(0, Math.min(1, a.energy - dt * 0.006));
    }
    // personal space: Mushies standing about drift gently apart instead of standing inside each other
    for (const a of this.agents) {
      if (a.home || a.aloft || (a.host && a.activity === "host" && a.doing === "busy") || a.pose === "tumble" || a.doing === "chase" || a.doing === "flee") continue;
      if (a.activity === "campfire" && a.doing === "busy") continue; // sitting on its seat
      if (a.activity === "go home" && a.doing === "busy") continue; // on its way through the door
      if (a.listening) continue; // standing still for you while its card is open
      if (a.activity === "sing" && a.doing === "busy") continue; // standing in its place in the choir
      if (a.activity === "catch" && a.doing === "busy" && !MOVING.has(a.pose)) continue; // standing in its place for catch
      let pushed = 0;
      for (const b of this.agents) {
        if (b === a || b.home || b.aloft) continue;
        // a helper and the friend it helps may stand a step apart (never inside each other)
        const buddies = (this.t < a.buddyUntil && a.buddy === b.id) || (this.t < b.buddyUntil && b.buddy === a.id);
        if (buddies && Math.abs(a.x - b.x) * AX > 6) continue;
        if ((this.t < a.playUntil && a.playmate === b.id) || (this.t < b.playUntil && b.playmate === a.id)) continue;
        // carol singers stand side by side in their little row
        if (a.activity === "sing" && b.activity === "sing") continue;
        // round the fire everyone has a seat of their own: those sitting down there may sit close
        // (one standing still on its way, say laughing off a snowball, steps aside from the sitters like anyone else)
        if (a.activity === "campfire" && b.activity === "campfire" && dist(a.x, a.y, FIRE.x, FIRE.y) < 12 && dist(b.x, b.y, FIRE.x, FIRE.y) < 12 && (a.doing === "busy" || MOVING.has(a.pose))) continue;
        // on screen, one standing only a little further back is still drawn over the other, so depth counts about as much as sideways
        const dx = (a.x - b.x) * AX, dy = (a.y - b.y) * 1.15;
        const d = Math.hypot(dx, dy);
        if (d < SPACE) {
          // a gentle drift when merely close, a firm step aside when actually overlapping
          // (at most a quick shuffle per frame, never a shove)
          // (all its neighbours together move it at most a quick shuffle per frame: three sitters round the fire
          // each pushing used to slide one standing beside them along at a run)
          const push = Math.min((SPACE - d) * (d < 7 ? 4.5 : 2.4) * dt, 20 * dt - pushed);
          if (push <= 0) break;
          pushed += push;
          const ux = d > 0.01 ? dx / d : a.id < b.id ? -1 : 1, uy = d > 0.01 ? dy / d : 0;
          const nx = a.x + (ux * push) / AX, ny = a.y + (uy * push) / 1.15;
          const here = clampToField(a.x, a.y);
          if (dist(a.x, a.y, here.x, here.y) < 0.05) { const p = clampToField(nx, ny); a.x = p.x; a.y = p.y; }
          // on a doorstep: only shuffle sideways, never further out, and never snapped back onto the field in one go
          else if (a.house < 0) a.x = Math.min(Math.max(a.x, FIELD.maxX), Math.max(Math.min(a.x, FIELD.minX), nx));
        }
      }
    }
    // only its own Mushie stands on the plaza: anyone else (set down there by you, say) hops off it
    for (const a of this.agents) {
      if (a.home || a.aloft || a.host || a.listening || onPlaza(a.x, a.y) >= 1) continue;
      const to = offPlaza(a.x, a.y), d = dist(a.x, a.y, to.x, to.y), f = d < 1e-6 ? 0 : Math.min(1, (7 * dt) / d);
      a.x += (to.x - a.x) * f; a.y += (to.y - a.y) * f;
    }
    // nor is anyone left standing where the snow ends (pushed there, or stopped on its way out of the door): it shuffles back
    for (const a of this.agents) {
      if (a.home || a.aloft || a.house >= 0 || MOVING.has(a.pose)) continue;
      const to = clampToField(a.x, a.y), d = dist(a.x, a.y, to.x, to.y);
      if (d > 0.05) a.y += (to.y - a.y) * Math.min(1, (6 * dt) / d);
    }
    if (this.choir && (this.agents[this.choir.lead]!.activity !== "sing" || this.t > this.choir.until + 5)) this.choir = null;
    for (const a of this.agents) if (a.activity !== "campfire") { a.stick = -1; a.stickUp = 0; }
    // a house booked by someone who stopped going home (pulled into a game, say) is free again
    for (const a of this.agents) if (a.house >= 0 && !a.home && a.activity !== "go home") a.house = -1;
    // a seat by the fire is free again once its sitter is doing something else
    this.seats = this.seats.map((id) => (id >= 0 && this.agents[id]!.activity !== "campfire" ? -1 : id));
    // the snowman: a broken one melts away; one left half-built for long is finished by its owner later
    const s = this.snowman;
    if (s && s.broken && this.t - s.brokenAt > 18) this.snowman = null;
    // drawings and piles melt away after a while (the newest few stay)
    this.marks = this.marks.filter((m) => this.t - m.t < 70).slice(-6);
    for (const b of this.balls) this.flyBall(b);
    for (const b of this.yourBalls) if (b.done) { if (b.snowman) this.hitSnowman(); else this.puff(b.x1, b.y1, 0.8); }
    this.yourBalls = this.yourBalls.filter((b) => !b.done);
    this.balls = this.balls.filter((b) => !b.done);
    this.glow = this.glow.map((g) => Math.max(0, g - dt * 0.25));
    // a shooting star every minute or so; whoever is looking up notices
    if (this.star && this.t - this.star.t0 > 1.6) this.star = null;
    if (this.t > this.nextStar) {
      this.nextStar = this.t + this.r(50, 95);
      const x0 = this.r(STARS.x0, STARS.x1), y0 = STARS.y - this.r(0, 5);
      this.star = { x0, y0, x1: x0 + this.r(24, 36) / AX, y1: y0 - this.r(5, 9), t0: this.t };
      for (const a of this.agents) {
        if (a.home || a.react || a.doing === "busy") continue;
        const lookingUp = a.activity === "stargaze" || a.activity === "snowflakes" || a.activity === "campfire";
        if (lookingUp || (a.doing === "free" && this.rnd() < 0.3)) this.interrupt(a, this.seeStar(a, lookingUp));
      }
    }
    // Santa's sleigh crosses the sky every few minutes; whoever is looking up (or about) points and cheers
    if (this.sleigh && this.t - this.sleigh.t0 > this.sleigh.dur) { this.sleigh = null; this.nextSleigh = this.t + this.r(150, 260); }
    if (!this.sleigh && this.t > this.nextSleigh) {
      this.sleigh = { t0: this.t, dur: 8 };
      for (const a of this.agents) {
        if (a.home || a.react || a.listening) continue;
        const up = a.activity === "stargaze" || a.activity === "snowflakes" || a.activity === "campfire";
        if (up || (a.doing === "free" && this.rnd() < 0.5)) this.interrupt(a, this.seeSleigh(a, up));
      }
    }
    // Santa's present floating down; once it lands the nearest Mushie standing about runs over to open it
    const g = this.gift;
    if (g) {
      if (!g.landed) {
        g.h = Math.max(0, g.h0 * (1 - (this.t - g.t0) / 5));
        if (g.h <= 0) {
          g.landed = true;
          this.puff(g.x, g.y, 0.8);
          const opener = this.agents
            .filter((a) => !a.home && !a.react && !a.listening)
            .sort((p, q) => dist(p.x, p.y, g.x, g.y) - dist(q.x, q.y, g.x, g.y))[0];
          if (opener) {
            if (opener.gen) { opener.gen.return(undefined); opener.gen = null; }
            opener.orderedUntil = this.t + 15; // (nobody pulls it into a game on the way)
            this.start(opener, "open present", () => this.openGift(opener, g));
          } else g.opened = this.t;
        }
      }
      // (never left lying about: unopened after a while, it goes with a puff)
      if (g.landed && g.opened < 0 && this.t - g.t0 > 22 && !this.agents.some((a) => a.activity === "open present")) { g.opened = this.t; this.puff(g.x, g.y, 1); }
      if (g.opened >= 0 && this.t - g.opened > 2) this.gift = null;
    }
    // the bunny: every couple of minutes it hops in from the right, sits and looks about, and hops off into the forest
    if (!this.bunnyGen && this.t > this.nextBunny) this.bunnyGen = this.runBunny();
    if (this.bunnyGen && this.bunnyGen.next(dt).done) { this.bunnyGen = null; this.bunny = null; this.nextBunny = this.t + this.r(80, 150); }
    // a gust of wind every minute or so: the trees bend, snow blows, and Mushies out in it hold on
    if (this.gust && this.t > this.gust.t0 + this.gust.dur) { this.gust = null; this.nextGust = this.t + this.r(35, 75); }
    if (!this.gust && this.t > this.nextGust) {
      const dir = this.rnd() < 0.5 ? 1 : -1;
      this.gust = { t0: this.t, dur: this.r(4.5, 7), dir };
      for (const a of this.agents) {
        if (a.home || a.react || a.listening) continue;
        if (this.rnd() < 0.7) this.interrupt(a, this.brace(a, dir));
      }
    }
  }

  /**
   * The bunny's visit. It keeps to its own stretch of snow, away from the fire:
   * in from beyond the right edge of the picture, a few hops at a time with a sit and a look about in between,
   * then back out past the right edge. It never fades in or out: it is always seen hopping on or off
   * (Jack, Dec 5: it vanished too randomly). Mushies close by spot it and point; clicked, it bolts off the same way.
   */
  *runBunny(): Generator<void, void, number> {
    const OUT = 106; // past the right edge of the painting (and of a phone's narrower view)
    const b: NonNullable<World["bunny"]> = { x: OUT, y: this.r(BUNNY.y0, BUNNY.y1), dir: -1, hop: false, lift: 0, alpha: 1, scared: false };
    this.bunny = b;
    const stopX = this.r(BUNNY.x0, BUNNY.x1);
    let noticed = false;
    const hop = function* (w: World, tx: number, ty: number, secs: number): Generator<void, void, number> {
      const x0 = b.x, y0 = b.y;
      b.dir = tx >= x0 ? 1 : -1;
      b.hop = true;
      let t = 0;
      while (t < secs) {
        t += yield;
        const k = Math.min(1, t / secs);
        b.x = x0 + (tx - x0) * k; b.y = y0 + (ty - y0) * k;
        b.lift = Math.sin(Math.PI * k) * (secs < 0.35 ? 0.6 : 0.9);
      }
      b.hop = false; b.lift = 0;
      if (b.x < FIELD.maxX + 2) w.print(b.x, b.y, "foot", 0, b.dir);
    };
    const sit = function* (secs: number): Generator<void, void, number> {
      let t = 0;
      while (t < secs) { t += yield; b.lift = t % 1.2 < 0.12 ? 0.05 : 0; } // an ear twitch is a little lift
      b.lift = 0;
    };
    const ly = (y: number) => Math.min(BUNNY.y1, Math.max(BUNNY.y0, y));
    // in: hops towards its spot, now and then sitting up to look about
    while (!b.scared && Math.abs(b.x - stopX) > 1) {
      const n = 2 + Math.floor(this.rnd() * 3);
      for (let i = 0; i < n && !b.scared && Math.abs(b.x - stopX) > 1; i++) {
        const step = Math.min(Math.abs(stopX - b.x), 7.5 / AX);
        yield* hop(this, b.x - step, ly(b.y + this.r(-0.8, 0.8)), 0.42);
      }
      if (!b.scared) yield* sit(this.r(0.8, 2.4));
      if (!noticed && b.x < FIELD.maxX) {
        noticed = true;
        for (const a of this.agents) {
          if (a.home || a.react || a.listening || a.doing === "busy" || dist(a.x, a.y, b.x, b.y) > 24) continue;
          this.interrupt(a, this.seeBunny(a));
        }
      }
    }
    // a little while at its spot: a sniff about, a hop or two this way and that
    for (let i = 0, n = 1 + Math.floor(this.rnd() * 3); i < n && !b.scared; i++) {
      yield* sit(this.r(1, 2.6));
      if (!b.scared && this.rnd() < 0.6) yield* hop(this, b.x + this.r(-1.5, 1.5), ly(b.y + this.r(-1, 1)), 0.4);
    }
    // out: turns round and hops back off past the right edge (a scared one runs, in quick long bounds)
    if (!b.scared) yield* sit(0.4);
    while (b.x < OUT) {
      const fast = b.scared;
      yield* hop(this, Math.min(OUT, b.x + (fast ? 10.4 : 8) / AX), ly(b.y + this.r(-0.5, 0.5)), fast ? 0.3 : 0.42);
      if (!fast && this.rnd() < 0.2 && b.x < FIELD.maxX - 4) yield* sit(this.r(0.5, 1.2));
    }
  }

  /** Runs to Santa's present, opens it (a burst of sparkles) and cheers; friends nearby cheer too. */
  *openGift(a: Agent, g: NonNullable<World["gift"]>): Act {
    this.emote(a, "!", 1);
    const side = a.x < g.x ? -1 : 1;
    // (blocked on the way but close enough: it opens it from there)
    if (!(yield* this.walkTo(a, g.x + (side * 3) / AX, g.y, { run: true })) && dist(a.x, a.y, g.x, g.y) > 5) { g.opened = this.t; return; }
    this.faceTo(a, g.x);
    yield* this.hold(a, "pat", 0.8, (_k, t) => { a.rot = Math.sin(t * 9) * 3; }); // unties the bow
    a.rot = 0;
    g.opened = this.t;
    this.puff(g.x, g.y, 1.2, 2);
    this.emote(a, "✦", 1.4);
    yield* this.hold(a, "cheer", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.1; });
    a.lift = 0;
    for (const b of this.others(a)) {
      if (b.home || b.react || b.listening || dist(b.x, b.y, g.x, g.y) > 20) continue;
      this.interrupt(b, (function* (w: World): Act {
        yield* w.wait(w.r(0.1, 0.5));
        w.faceTo(b, g.x);
        w.emote(b, "❤", 1.2);
        yield* w.hold(b, "cheer", 0.6, (k) => { b.lift = Math.sin(Math.PI * k) * 0.07; });
      })(this));
    }
    yield* this.laugh(a);
  }

  /** Santa! Looks up at the sky, points, and cheers (sitters by the fire just wave from their seats). */
  *seeSleigh(a: Agent, lookingUp: boolean): Act {
    yield* this.wait(this.r(0.5, 2));
    a.face = 1; // it flies left to right
    this.emote(a, "!", 1.2);
    if (a.activity === "campfire" && a.doing === "busy") { yield* this.hold(a, "warm", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.02; }); this.emote(a, "❤", 1.2); return; }
    yield* this.hold(a, "reach", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.03; });
    this.emote(a, lookingUp ? "✦" : "❤", 1.3);
    yield* this.hold(a, "cheer", 0.7, (k) => { a.lift = Math.sin(Math.PI * k) * 0.09; });
    if (this.rnd() < 0.5) yield* this.hold(a, "wave", 0.9, (_k, t) => { a.rot = Math.sin(t * 7) * 2; });
    a.rot = 0;
  }

  /** A bunny! Turns to it, points, and (some of them) is delighted. */
  *seeBunny(a: Agent): Act {
    yield* this.wait(this.r(0.1, 0.7));
    const b = this.bunny;
    if (b) a.face = b.x > a.x ? 1 : -1;
    this.emote(a, "!", 1.2);
    yield* this.hold(a, "reach", 0.9, (k) => { a.lift = Math.sin(Math.PI * k) * 0.03; });
    if (this.rnd() < 0.5) { this.emote(a, "❤", 1.2); yield* this.hold(a, "cheer", 0.6, (k) => { a.lift = Math.sin(Math.PI * k) * 0.07; }); }
  }

  /** How hard the wind blows right now: 0 when still, up to 1, with its sign the way it blows (it rises, gusts, and dies down). */
  wind(): number {
    const g = this.gust;
    if (!g) return 0;
    const k = (this.t - g.t0) / g.dur;
    if (k < 0 || k > 1) return 0;
    const env = k < 0.25 ? ease(k / 0.25) : k > 0.65 ? ease((1 - k) / 0.35) : 1;
    return g.dir * env * (0.82 + 0.18 * Math.sin((this.t - g.t0) * 5.3));
  }

  /** Caught in the wind: it hunches and leans into it (sitting by the fire it just huddles), maybe pushed a little step. */
  *brace(a: Agent, dir: 1 | -1): Act {
    yield* this.wait(this.r(0.1, 0.6));
    const sitting = (a.activity === "campfire" || a.activity === "sit" || a.activity === "cocoa") && a.doing === "busy";
    this.emote(a, this.pick(["!", "❄", "…"]), 1.2);
    if (!sitting) a.face = (-dir) as 1 | -1; // faces into the wind
    const pose = sitting ? a.pose : this.pick(["duck", "look", "duck"]);
    let last = 0;
    const push = sitting ? 0 : this.r(0.3, 0.9);
    yield* this.hold(a, pose, this.r(1.8, 2.8), (k) => {
      a.rot = dir * (sitting ? 3 : 8) * Math.sin(Math.PI * k);
      // a little step backwards with the wind (a relative move, never a jump)
      const e = ease(k) * push;
      const p = clampToField(a.x + dir * (e - last), a.y);
      if (dist(p.x, p.y, a.x, a.y) < 0.2) { a.x = p.x; a.y = p.y; }
      last = e;
    });
    a.rot = 0;
    if (!sitting && this.rnd() < 0.4) { this.emote(a, "♪", 1); yield* this.hold(a, "laugh", 0.6, (k) => { a.lift = Math.sin(Math.PI * k) * 0.02; }); }
  }

  flyBall(b: Ball) {
    const k = clamp01((this.t - b.t0) / b.dur);
    b.x = b.x0 + (b.x1 - b.x0) * k;
    b.y = b.y0 + (b.y1 - b.y0) * k;
    b.h = b.h0 + (b.h1 - b.h0) * k + Math.sin(Math.PI * k) * (b.high ? 16 : 6);
    if (k >= 1) b.done = true;
  }

  // ── choosing what to do ────────────────────────────────────────────────────

  /** Picks what to do next; with force, starts that activity (an order from you) and says whether it could. */
  choose(a: Agent, force?: string): boolean {
    if (a.host && !force) { this.start(a, "host", () => this.host(a)); return true; }
    const p = a.p;
    const s = this.snowman;
    const others = this.others(a);
    const near = (r: number) => others.filter((b) => dist(a.x, a.y, b.x, b.y) < r);
    const dancers = others.filter((b) => b.doing === "dance" || b.activity === "dance").length;
    const fighters = others.filter((b) => b.doing === "fight" || b.activity === "join fight").length;
    // the tree has room for two at a time
    const atTree = others.filter((b) => ["dance", "cocoa", "ornament", "present"].includes(b.activity) || dist(b.x, b.y, TREE.x, TREE.y) < 14).length;
    const treeOk = atTree < 2 ? 1 : 0;
    const farFromHome = dist(a.x, a.y, a.spot.x, a.spot.y) > 42;
    // crowded here: things done on the spot (look, hop, laugh, sit, wave) give way to walking back to its own area
    const crowded = near(16).length >= 2 || others.filter((b) => Math.abs(b.x - a.x) * AX < 13).length >= 3;
    const here = crowded ? 0.15 : 1;
    // lying, sitting or playing on the spot right beside the fire looks like falling into it
    const byFire = dist(a.x, a.y, FIRE.x, FIRE.y) < 11 ? 0 : 1;
    // one knocker per sleeper: nobody already on the way to wake them
    const someoneHome = this.agents.find((b) => b.home && this.t - b.busySince > 7 && !b.knocked && !this.agents.some((c) => c.activity === "knock"));
    const tired = 1 - a.energy;
    // at its job, or on a short break from it?
    const job = JOBS[p.name];
    let onJob = !!job;
    if (job && this.t >= a.jobUntil) {
      if (a.breakLeft <= 0) a.breakLeft = this.rnd() < 0.6 ? 1 : 2;
      a.breakLeft--;
      onJob = false;
      if (a.breakLeft === 0) a.jobUntil = this.t + this.r(70, 160);
    }
    // no more than four about the fire (Jack: groups of 2, 3 or 4)
    const nearFire = (r: number) => dist(a.x, a.y, FIRE.x, FIRE.y) < r;
    const fireFull = others.filter((b) => dist(b.x, b.y, FIRE.x, FIRE.y) < 30).length >= 4;
    const options: [string, number, () => Act][] = [
      // (walking about is what it does least: Jack, Dec 4, "a lot of them running around")
      ["wander", crowded ? 5 : farFromHome ? 0.6 : 0, () => this.wander(a)],
      // calm jobs that leave something behind on the snow
      ["draw", 0.8 * here * byFire * (this.marks.length < 5 ? 1 : 0) * (HOUSES.some((h) => dist(a.x, a.y, h.step.x, h.step.y) < 7) ? 0 : 1), () => this.drawInSnow(a)], // (never on a doorstep: a friend bringing a present could not get by, bug hunt Dec 6)
      // carols: one starts singing somewhere open and waves a friend or two over
      ["sing", !this.choir && !crowded ? 0.45 * p.social * byFire : 0, () => this.carols(a)],
      ["pile", 0.5 * (0.5 + p.fight) * here * byFire * (this.marks.filter((m) => m.kind === "pile").length < 2 ? 1 : 0), () => this.snowballPile(a)],
      // little things done alone, in its own area
      ["snowflakes", 1.1 * here, () => this.catchSnowflakes(a)],
      ["snow angel", 0.6 * p.lively * here * byFire, () => this.snowAngel(a)],
      ["toss", 0.7 * here * byFire, () => this.tossSnowball(a)],
      ["stargaze", 0.6 * here * byFire, () => this.stargaze(a)],
      // the campfire draws a little crowd: friends already sitting there make it more inviting
      // (up to three round the fire: a little marshmallow party; on a break, a friend already sitting there is the best reason to go)
      ["campfire", this.seats.filter((id) => id >= 0).length < 3 && (onJob || !fireFull) && this.t - a.fireAt > (onJob ? 2 : 30) ? (!onJob && this.seats.some((id) => id >= 0) && nearFire(70) ? 2.5 : 0) + (0.3 + 0.9 * tired) * (nearFire(60) ? 1.3 : 0.4) + (nearFire(70) ? 0.9 * p.social * this.seats.filter((id) => id >= 0).length : 0) : 0, () => this.campfire(a)],
      ["look", 1.3 * here, () => this.lookAround(a)],
      ["hop", 0.9 * p.lively * here, () => this.hop(a)],
      ["wave", near(26).length ? 0.7 * p.social : 0, () => this.waveAtFriend(a)],
      // near the front of the snow, now and then it turns and waves at you, its own way
      // (only when you ask it to: follows your pointer about the snow)
      ["follow you", 0, () => this.followYou(a)],
      ["wave at you", a.y < FIELD.minY + 12 && !crowded ? 1.2 * p.social : 0, () => this.waveAtYou(a)],
      // the snowball pair now and then throws one at you (right at the screen) and laughs
      // (one in the whole village at most every 45 s or so)
      ["throw at you", a.y < FIELD.minY + 14 && !crowded && this.t - this.thrownAtYou > 45 ? 0.05 * p.fight : 0, () => { this.thrownAtYou = this.t; return this.throwAtYou(a); }],
      ["laugh", 0.4 * here, () => this.laugh(a)],
      ["sit", (0.5 + 0.8 * tired) * here * byFire, () => this.sitDown(a)],
      ["cocoa", (1.1 * tired + 0.2) * treeOk, () => this.cocoa(a)],
      ["build", (!s || (s.owner === a.id && s.stage < 3 && !s.broken)) ? 2.2 * p.build : 0, () => this.buildSnowman(a)],
      ["admire", s && s.stage === 3 && !s.broken && s.owner !== a.id && !others.some((b) => b.activity === "admire") ? 1.2 * p.social : 0, () => this.admire(a)],
      ["prank", s && s.stage === 3 && !s.broken && s.owner !== a.id && !this.agents.some((b) => b.activity === "prank") ? 3.5 * p.prank : 0, () => this.prank(a)],
      // a snowball fight now and then (a minute's rest between fights)
      // (a pile of snowballs close by is hard to resist)
      ["fight", near(40).length && this.t > this.fightUntil + (onJob ? 15 : 60) ? 0.5 * p.fight * (0.5 + a.energy) * (this.marks.some((m) => m.kind === "pile" && m.n > 0 && dist(m.x, m.y, a.x, a.y) < 20) ? 2.5 : 1) : 0, () => this.snowballFight(a, true)],
      ["join fight", fighters && fighters < 4 && this.t < this.fightUntil ? 1.2 * p.social + 1.2 * p.fight : 0, () => this.snowballFight(a, false)],
      ["chase", near(40).length && !others.some((b) => b.doing === "chase") ? 0.45 * p.lively * p.social * a.energy : 0, () => this.chase(a, 0)],
      // games for two, now and then: leapfrog and a race
      ["leapfrog", near(30).filter((b) => b.doing === "free" && !b.react).length && !others.some((b) => b.activity === "leapfrog") ? 0.25 * p.lively * p.social : 0, () => this.leapfrog(a)],
      // playing catch: two friends toss a snowball back and forth in high arcs (calm: they hardly move)
      ["catch", near(30).filter((b) => b.doing === "free" && !b.react).length && !others.some((b) => b.activity === "catch") && dist(a.x, a.y, TREE.x, TREE.y) >= 14 ? 0.35 * p.social * byFire : 0, () => this.playCatch(a)],
      ["race", near(30).filter((b) => b.doing === "free" && !b.react).length && !others.some((b) => b.activity === "race") ? 0.2 * p.lively * p.social * a.energy : 0, () => this.race(a)],
      ["dance", dancers < 3 ? (0.7 * p.dance + dancers * 0.8 * p.social) * treeOk : 0, () => this.dance(a)],
      ["ornament", 0.7 * p.helper * treeOk, () => this.ornament(a)],
      ["present", 0.7 * p.helper * treeOk, () => this.carryPresent(a)],
      // sleep is in a house (never on the snow); tired ones with no free house sit or have cocoa
      ["go home", this.freeHouse() >= 0 ? 2.2 * p.sleepy * tired * tired + 0.15 * p.sleepy : 0, () => this.goHome(a)],
      ["knock", someoneHome && dist(HOUSES[someoneHome.house]!.step.x, HOUSES[someoneHome.house]!.step.y, a.x, a.y) < 140 ? 2.8 * p.social : 0, () => this.knock(a, someoneHome!)],
    ];
    if (force) {
      const o = options.find((o) => o[0] === force);
      if (!o) return false;
      this.start(a, o[0], o[2]);
      return true;
    }
    // something that gave up straight away (no friend near, no room) is not tried again at once:
    // otherwise a job with one choice left would start and stop every frame
    const gaveUp = this.t - a.busySince < 0.1 ? a.activity : "";
    for (const o of options) if (o[0] === gaveUp) o[1] = 0;
    if (onJob) {
      // only the parts of its job that can be done right now; failing that, something calm on the spot
      const jobW = options.map((o) => (o[1] > 0 ? job![o[0]] ?? 0 : 0));
      const any = jobW.some((v) => v > 0);
      for (let i = 0; i < options.length; i++) {
        const o = options[i]!;
        o[1] = any ? jobW[i]! : o[0] === "wander" || STAY.includes(o[0]) ? o[1] : 0;
      }
    }
    let total = 0;
    for (const o of options) total += o[1];
    let roll = this.rnd() * total;
    for (const [name, w, make] of options) {
      roll -= w;
      if (roll <= 0 && w > 0) { this.start(a, name, make); return true; }
    }
    a.activity = "look";
    a.gen = this.lookAround(a);
    return true;
  }

  start(a: Agent, name: string, make: () => Act) {
    a.activity = name;
    a.doing = "free";
    a.busySince = this.t;
    this.log.push(name);
    if (this.log.length > 6000) this.log.splice(0, 1000); // a tab left open all day must not grow forever
    a.gen = make();
  }

  // ── you and the Mushies: click one, it greets you; ask it to do something ──

  /** Someone clicked this Mushie: it stops, turns to you and greets you in its own way, then waits while its card is open. */
  listen(a: Agent): boolean {
    if (a.home || a.aloft || a.pose === "tumble" || a.alpha < 0.9) return false;
    a.listening = true;
    this.interrupt(a, this.greet(a));
    return true;
  }

  /**
   * You clicked something in the village: the fire flares up (those round it jump, then laugh), the snowman
   * wobbles, the tree sparkles (those near it cheer), or a door gets a knock (whoever naps inside wakes up).
   */
  poke(thing: string) {
    const startle = (near: (b: Agent) => boolean, first: string, then: string) => {
      for (const b of this.agents) {
        if (b.home || b.react || b.listening || !near(b)) continue;
        this.interrupt(b, (function* (w: World): Act {
          yield* w.wait(w.r(0.05, 0.35));
          w.emote(b, first, 1);
          yield* w.hold(b, b.activity === "campfire" && b.doing === "busy" ? b.pose : "look", 0.45, (k) => { b.lift = Math.sin(Math.PI * k) * 0.06; });
          w.emote(b, then, 1.2);
          if (!(b.activity === "campfire" && b.doing === "busy")) yield* w.hold(b, then === "✦" ? "cheer" : "laugh", 0.6, (k) => { b.lift = Math.sin(Math.PI * k) * 0.05; });
        })(this));
      }
    };
    if (thing === "fire") {
      if (this.t - this.fireFlare < 1) return;
      this.fireFlare = this.t;
      startle((b) => dist(b.x, b.y, FIRE.x, FIRE.y) < 14, "!", "♪");
    } else if (thing === "lamp") {
      this.lampFlare = this.t;
    } else if (thing === "sleigh") {
      // Santa drops a present: it floats down somewhere on the open snow
      if (this.gift || !this.sleigh) return;
      const at = this.randomSpot(), h0 = SLEIGH.from.y - at.y;
      this.gift = { x: at.x, y: at.y, h: h0, h0, t0: this.t, color: Math.floor(this.rnd() * 5), landed: false, opened: -1 };
    } else if (thing === "moon") {
      // a shooting star right now, past the moon; whoever looks up cheers
      if (this.star) return;
      const x0 = MOON.x - 16 / AX, y0 = MOON.y + this.r(4, 7);
      this.star = { x0, y0, x1: x0 + this.r(34, 42) / AX, y1: y0 - this.r(12, 16), t0: this.t };
      this.nextStar = Math.max(this.nextStar, this.t + 30);
      for (const a of this.agents) {
        if (a.home || a.react || a.listening) continue;
        const up = a.activity === "stargaze" || a.activity === "snowflakes" || a.activity === "campfire";
        if (up || (a.doing === "free" && this.rnd() < 0.4)) this.interrupt(a, this.seeStar(a, up));
      }
    } else if (thing === "bunny") {
      if (this.bunny) this.bunny.scared = true; // off it bolts into the trees
    } else if (thing === "snowman") {
      // (a click on the snowman throws a snowball at it: it wobbles, and the third knocks it over)
      if (!this.snowman || this.snowman.broken || this.snowman.stage < 3) return;
      this.throwAt(this.snowman.x, this.snowman.y);
    } else if (thing === "tree") {
      if (this.t - this.treeSparkle < 1.5) return;
      this.treeSparkle = this.t;
      startle((b) => dist(b.x, b.y, TREE.x, TREE.y) < 18 && b.doing === "free", "✦", "✦");
    } else if (thing === "gifts") {
      // (the present under the tree has just been taken: whoever is by the tree looks over, then cheers)
      startle((b) => dist(b.x, b.y, TREE.x, TREE.y) < 20 && b.doing === "free", "!", "✦");
    } else if (thing.startsWith("door")) {
      const h = Number(thing.slice(4));
      const sleeper = this.agents.find((b) => b.home && b.house === h);
      if (sleeper && this.t - sleeper.busySince > 3) sleeper.knocked = true;
      this.glow[h] = 1; // the window lights up either way
    }
  }

  /** Asked to follow you: it trots after your pointer over the snow for a little while, then cheers. */
  *followYou(a: Agent): Act {
    this.emote(a, "♪", 1.2);
    let t = 0;
    while (t < 15) {
      const p = this.pointerAt;
      if (!p) break;
      const to = clampToField(p.x, p.y);
      if (dist(a.x, a.y, to.x, to.y) > 2.5) {
        const t0 = this.t;
        yield* this.walkTo(a, to.x, to.y, { speed: 7, maxTime: 1, through: true });
        t += this.t === t0 ? yield : this.t - t0; // (never a loop that takes no time)
      } else {
        // caught up: a little hop, looking up at you
        a.face = a.x < 50 ? 1 : -1;
        yield* this.hold(a, "look", 0.4, (k) => { a.lift = Math.sin(Math.PI * k) * 0.04; });
        t += 0.4;
      }
    }
    yield* this.settle(a);
    this.emote(a, "❤", 1.2);
    yield* this.hold(a, "cheer", 0.6, (k) => { a.lift = Math.sin(Math.PI * k) * 0.06; });
    a.lift = 0;
  }

  *throwAtYou(a: Agent): Act {
    a.face = a.x < 50 ? 1 : -1;
    yield* this.hold(a, "pat", 0.6, (_k, t) => { a.rot = Math.sin(t * 8) * 2; }); // packs a snowball
    this.emote(a, "♪", 1);
    yield* this.hold(a, "windup", 0.45, (k) => { a.rot = -6 * a.face * k; });
    this.balls.push({ x0: a.x, y0: a.y, h0: BODY * depthScale(a.y) * 0.75, x1: a.x + this.r(-3, 3), y1: FIELD.minY - 9, h1: 6, t0: this.t, dur: 0.6, x: a.x, y: a.y, h: 0, done: false });
    yield* this.hold(a, "throw", 0.5, (k) => { a.rot = 5 * a.face * (1 - k); });
    a.rot = 0;
    yield* this.hold(a, "laugh", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.05; });
    a.lift = 0;
  }

  /** Turns to the front and waves at you (the one who is watching), with its little sign. */
  *waveAtYou(a: Agent): Act {
    const g = GREET[a.p.name] ?? GREET.Holly!;
    a.face = a.x < 50 ? 1 : -1;
    yield* this.hold(a, "look", 0.4);
    this.emote(a, g.emote[0]!, 1.4);
    yield* this.hold(a, "wave", 1.3, (k, t) => { a.rot = Math.sin(t * 7) * 2; a.lift = Math.sin(Math.PI * k) * 0.02; });
    yield* this.settle(a);
  }

  /**
   * You clicked the snow: a snowball flies in from your side of the screen and lands there. A Mushie right
   * there is hit (or ducks) and laughs; a playful one may throw one back at you.
   */
  throwAt(x: number, y: number) {
    if (this.t - this.lastThrow < 0.35) return;
    this.lastThrow = this.t;
    const p = clampToField(x, y);
    const ball: Ball = { x0: p.x + this.r(-4, 4), y0: FIELD.minY - 7, h0: 14, x1: p.x, y1: p.y, h1: 0, t0: this.t, dur: 0.75, x: p.x, y: FIELD.minY - 7, h: 14, done: false };
    this.balls.push(ball);
    // at the snowman: it wobbles, and the third one knocks it over (its builder is sad, then builds another later)
    const s = this.snowman;
    if (s && s.stage >= 3 && !s.broken && Math.abs(p.x - s.x) < 2.5 && Math.abs(p.y - s.y) < 4) {
      ball.x1 = s.x; ball.y1 = s.y; ball.h1 = BODY * depthScale(s.y) * 0.55; ball.snowman = true;
      this.yourBalls.push(ball);
      return;
    }
    const target = this.agents
      // (one just looking up at your pointer, or in the middle of any little reaction, still gets it)
      .filter((b) => !b.home && !b.listening && dist(b.x, b.y, p.x, p.y) < 3)
      .sort((m, n) => dist(m.x, m.y, p.x, p.y) - dist(n.x, n.y, p.x, p.y))[0];
    if (target) { ball.x1 = target.x; ball.y1 = target.y; ball.h1 = BODY * depthScale(target.y) * 0.6; this.interrupt(target, this.fromYou(target, ball)); }
    else this.yourBalls.push(ball);
  }

  hitSnowman() {
    const s = this.snowman;
    if (!s || s.broken || s.stage < 3) return;
    this.puff(s.x, s.y, 0.9, BODY * depthScale(s.y) * 0.55);
    this.snowmanWobble = this.t;
    s.hits = (s.hits ?? 0) + 1;
    if (s.hits < 3) return;
    s.broken = true;
    s.brokenAt = this.t;
    this.puff(s.x, s.y, 2, 2);
    this.puff(s.x, s.y, 1.4, 6);
    const owner = this.agents[s.owner];
    if (owner && !owner.home && !owner.listening && dist(owner.x, owner.y, s.x, s.y) < 30) this.interrupt(owner, (function* (w: World): Act {
      w.faceTo(owner, s.x);
      w.emote(owner, "!", 1);
      yield* w.wait(0.5);
      w.emote(owner, "…", 2.4);
      yield* w.hold(owner, "sad", w.r(2, 3), (_k, t) => { owner.sy = 1 - Math.abs(Math.sin(t * 2)) * 0.02; });
      owner.sy = 1;
      // then it shrugs it off: a snowball fight is fair
      w.emote(owner, "♪", 1);
      yield* w.laugh(owner);
    })(this));
  }

  *fromYou(b: Agent, ball: Ball): Act {
    b.face = b.x < 50 ? 1 : -1; // towards you
    if (this.rnd() < 0.3) {
      yield* this.wait(Math.max(0, ball.dur - 0.35));
      this.emote(b, "!", 0.6);
      ball.y1 = b.y - 1.5; ball.h1 = 0; // it ducks: the ball sails just past
      yield* this.hold(b, "duck", 0.75, (k) => { b.sy = 1 - Math.sin(Math.PI * k) * 0.06; });
      this.puff(ball.x1, ball.y1, 0.7);
    } else {
      while (!ball.done) yield;
      this.puff(b.x, b.y, 0.9, BODY * depthScale(b.y) * 0.6);
      this.emote(b, "!", 0.8);
      yield* this.hold(b, "hit", 0.6, (k) => { b.rot = -8 * b.face * Math.sin(Math.PI * k); });
      b.rot = 0;
    }
    yield* this.laugh(b);
    // three of yours in a short while: that means a snowball fight! (friends nearby may join in)
    b.yourHits = [...(b.yourHits ?? []).filter((t) => this.t - t < 15), this.t];
    if (b.yourHits.length >= 3) {
      b.yourHits = [];
      this.emote(b, "!", 1.2);
      yield* this.hold(b, "cheer", 0.5, (k) => { b.lift = Math.sin(Math.PI * k) * 0.06; });
      b.lift = 0;
      if (b.gen) { b.gen.return(undefined); b.gen = null; }
      this.fightUntil = Math.min(this.fightUntil, this.t - 1);
      this.choose(b, "fight");
      return;
    }
    // a playful one throws one back, right at you (it grows as it comes and flies off the bottom of the screen)
    if (b.p.fight > 1.5 && this.rnd() < 0.7) {
      this.emote(b, "♪", 1);
      yield* this.hold(b, "windup", 0.45, (k) => { b.rot = -6 * b.face * k; });
      const back: Ball = { x0: b.x, y0: b.y, h0: BODY * depthScale(b.y) * 0.75, x1: b.x + this.r(-3, 3), y1: FIELD.minY - 9, h1: 6, t0: this.t, dur: 0.6, x: b.x, y: b.y, h: 0, done: false };
      this.balls.push(back);
      yield* this.hold(b, "throw", 0.5, (k) => { b.rot = 5 * b.face * (1 - k); });
      b.rot = 0;
      yield* this.hold(b, "laugh", 0.6, (k) => { b.lift = Math.sin(Math.PI * k) * 0.04; });
    }
  }

  /**
   * The pointer came over it (at most every few seconds). One standing about turns to you and does something
   * small: a little hop on the spot, or a wave. One busy with something only shows its little sign and carries on.
   * (This is how people find out the Mushies answer them: nothing on the page tells them to: Jason, Dec 19.)
   */
  notice(a: Agent) {
    if (a.home || a.react || a.listening || a.held || a.aloft || a.doing === "sleep" || this.t - (a.noticedAt ?? -99) < 4) return;
    a.noticedAt = this.t;
    const g = GREET[a.p.name] ?? GREET.Holly!;
    if (a.doing !== "free" || MOVING.has(a.pose)) { if (!a.emote) this.emote(a, g.emote[0]!, 1.1); return; }
    const hop = this.rnd() < 0.6;
    this.interrupt(a, (function* (w: World): Act {
      a.face = a.x < 50 ? 1 : -1;
      w.emote(a, g.emote[0]!, 1.2);
      if (hop) {
        // down a little, up, and a soft landing
        yield* w.hold(a, "look", 0.11, (k) => { a.sy = 1 - 0.1 * k; a.sx = 1 + 0.07 * k; });
        yield* w.hold(a, "hop", 0.38, (k) => { a.lift = Math.sin(Math.PI * k) * 0.17; a.sy = 1 + 0.06 * Math.sin(Math.PI * k); a.sx = 2 - a.sy; });
        yield* w.hold(a, "look", 0.2, (k) => { a.sy = 1 - 0.12 * Math.sin(Math.PI * k); a.sx = 2 - a.sy; });
        yield* w.hold(a, "look", 0.45, (_k, t) => { a.sy = 1 + Math.sin(t * 7) * 0.012; });
      } else {
        yield* w.hold(a, "wave", 1.05, (k, t) => { a.rot = Math.sin(t * 9) * 3 * (1 - k); a.lift = Math.abs(Math.sin(t * 6)) * 0.03 * (1 - k); });
      }
    })(this));
  }

  /** Its card closed without an order: a little wave, and back to what it was doing. */
  letGo(a: Agent) { a.listening = false; }

  *greet(a: Agent): Act {
    const g = GREET[a.p.name] ?? GREET.Holly!;
    a.doing = "busy";
    a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1;
    a.face = a.x < 50 ? 1 : -1; // turns towards the middle of the screen, where you are
    this.emote(a, g.emote[0]!, 1.6);
    for (const [pose, secs, lift] of g.intro) {
      if (!a.listening) break;
      yield* this.hold(a, pose, secs, (k) => { a.lift = Math.sin(Math.PI * k) * lift; });
    }
    let t = 0, next = 3;
    // (a card left open for long: after a minute and a half it gets on with its day)
    while (a.listening && t < 90) {
      const dt = yield;
      t += dt;
      a.pose = g.idle;
      a.sy = 1 + Math.sin(t * 2.4) * 0.015;
      if (t > next) { next = t + this.r(3, 5); this.emote(a, this.pick(g.emote), 1.3); }
    }
    a.sy = 1;
    a.listening = false;
    yield* this.hold(a, "wave", 0.5);
  }

  /** Can it do this right now? (a free seat by the fire, a free house to nap in, room at the tree...) */
  canOrder(a: Agent, o: Order): boolean {
    if (a.home || a.aloft) return false;
    const atTree = this.others(a).filter((b) => ["dance", "cocoa", "ornament", "present"].includes(b.activity) || dist(b.x, b.y, TREE.x, TREE.y) < 14).length;
    switch (o) {
      case "campfire": return this.seats.includes(-1) || this.seats.includes(a.id);
      case "build": return !this.snowman || this.snowman.broken || this.snowman.stage < 3;
      case "snowballs": return this.others(a).some((b) => dist(a.x, a.y, b.x, b.y) < 45);
      case "tree": case "dance": return atTree < 2;
      case "sing": return !this.choir;
      // follows your pointer over the snow: only where there is a pointer that has been over the snow lately (not on phones)
      case "follow": return !!this.pointerAt && this.t - this.pointerAt.t < 60;
      // games for two: a friend standing about nearby, and nobody else already at it
      case "catch": return dist(a.x, a.y, TREE.x, TREE.y) >= 14 && !this.others(a).some((b) => b.activity === "catch") && this.others(a).some((b) => b.doing === "free" && !b.react && this.t > (b.orderedUntil ?? -1) && dist(a.x, a.y, b.x, b.y) < 30);
      case "tag": return !this.others(a).some((b) => b.doing === "chase") && this.others(a).some((b) => !b.home && dist(a.x, a.y, b.x, b.y) < 40);
      case "sleep": return this.freeHouse(a) >= 0;
      default: return true;
    }
  }

  /** Drops whatever it was doing, tidily (a seat by the fire is freed). */
  stopEverything(a: Agent) {
    a.listening = false;
    if (a.react) { a.react.return(undefined); a.react = null; }
    if (a.gen) { a.gen.return(undefined); a.gen = null; } // (runs its tidying up: a seat by the fire is freed)
    a.doing = "free"; a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1; a.stick = -1; a.stickUp = 0;
    a.tuck = null; a.behind = false; a.line = null;
    this.seats = this.seats.map((id) => (id === a.id ? -1 : id));
  }

  /** You pick a Mushie up (painting % of your pointer), carry it about, and let go of it: see carry.ts. */
  grab(a: Agent, x: number, y: number): boolean { return grab(this, a, x, y); }
  carry(a: Agent, x: number, y: number) { carry(a, x, y); }
  release(a: Agent) { release(this, a); }

  /** Minds the prize wheel: its hands on the rim, a little push now and then, and a hop when a spin is waiting for you. */
  *host(a: Agent): Act {
    while (true) {
      if (dist(a.x, a.y, WHEEL_HOST.x, WHEEL_HOST.y) > 1.5) {
        a.doing = "free";
        yield* this.walkTo(a, WHEEL_HOST.x, WHEEL_HOST.y, { maxTime: 12 });
        if (dist(a.x, a.y, WHEEL_HOST.x, WHEEL_HOST.y) > 1.5) yield* this.wait(1);
      }
      a.doing = "busy";
      a.face = -1; // (it stands to the right of the wheel, facing it)
      yield* this.hold(a, "host", this.r(2, 3.4), (_k, t) => { a.sy = 1 + Math.sin(t * 2.4) * 0.012; });
      if (this.hostCalls) {
        this.emote(a, this.pick(["!", "♪"]), 1.2);
        for (let i = 0; i < 2; i++) yield* this.hold(a, "host", 0.36, (k) => { a.lift = Math.sin(Math.PI * k) * 0.13; a.sy = 1 + Math.sin(Math.PI * k) * 0.05; });
      } else if (this.rnd() < 0.4) {
        // one long push or two short ones: it leans into the wheel and back
        const n = this.pick([1, 2]);
        for (let i = 0; i < n; i++) yield* this.hold(a, "host", 1.4 / n, (k) => { a.rot = -Math.sin(Math.PI * k) * 5; });
      }
    }
  }

  /** An order from you: it drops what it was doing (a little "!") and goes to do it. */
  order(a: Agent, o: Order): boolean {
    if (!this.canOrder(a, o)) return false;
    this.stopEverything(a);
    this.emote(a, "!", 1.2);
    a.orderedUntil = this.t + 30;
    return this.choose(a, ORDER_ACT[o]);
  }

  // ── small building blocks ──────────────────────────────────────────────────

  *wait(secs: number): Step {
    let t = 0;
    while (t < secs) t += yield;
  }

  /** Plays a pose for a while with a motion: f(k) gets 0..1 and may set lift/rot/squash. */
  *hold(a: Agent, pose: string, secs: number, f?: (k: number, t: number) => void): Step {
    a.pose = pose;
    let t = 0;
    while (t < secs) {
      t += yield;
      if (f) f(clamp01(t / secs), t);
    }
    a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1;
  }

  /** Settle back to standing: any tilt or squash eases out instead of snapping. */
  *settle(a: Agent, pose = "look"): Step {
    const r0 = a.rot, l0 = a.lift, sx0 = a.sx, sy0 = a.sy;
    a.pose = pose;
    let t = 0;
    while (t < 0.18) {
      t += yield;
      const k = ease(clamp01(t / 0.18));
      a.rot = r0 * (1 - k); a.lift = l0 * (1 - k); a.sx = sx0 + (1 - sx0) * k; a.sy = sy0 + (1 - sy0) * k;
    }
  }

  /** Shifts a Mushie sideways a little: kept on the open snow, but one standing off it (a doorstep) is never snapped back. */
  nudgeX(a: Agent, dx: number) {
    const here = clampToField(a.x, a.y);
    if (a.house >= 0) return;
    a.x = dist(a.x, a.y, here.x, here.y) < 0.05 ? clampToField(a.x + dx, a.y).x : Math.min(Math.max(a.x, FIELD.maxX), Math.max(Math.min(a.x, FIELD.minX), a.x + dx));
  }

  faceTo(a: Agent, x: number) { if (Math.abs(x - a.x) > 0.3) a.face = x > a.x ? 1 : -1; }

  /**
   * Walk or run to a point, steering around the others
   * (and the plaza, the fire and the snowman), leaving footprints, bobbing in step. Running Mushies
   * sometimes trip. Returns false if it could not get there.
   */
  *walkTo(a: Agent, tx: number, ty: number, o: { run?: boolean; sneak?: boolean; speed?: number; free?: boolean; ignore?: number; poses?: [string, string]; maxTime?: number; /** keep going afterwards (a point along a path, a leg of a chase): no slowing down, no stopping pose */ through?: boolean } = {}): Step<boolean> {
    // on a doorstep and sent somewhere on the open snow: walk off it first, so nobody is snapped onto the field in one frame
    if (!o.free) { const c0 = clampToField(a.x, a.y); if (dist(a.x, a.y, c0.x, c0.y) > 0.05) yield* this.backToField(a); }
    let target = o.free ? { x: tx, y: ty } : clampToField(tx, ty);
    if (!o.free && !a.host) target = offPlaza(target.x, target.y);
    // the snow left of the campfire is a dead end (the edge, the fire and the sitters on its back seats):
    // only someone going to sit by the fire goes in there; anyone else stops on the open side
    if (!o.free && a.activity !== "campfire" && target.x < FIRE.x - 0.8 && Math.abs(target.y - FIRE.y) < 6.5) { const p = clampToField(FIRE.x + 6, target.y); target.x = p.x; target.y = p.y; }
    const speed = o.speed ?? (o.run ? 13 : o.sneak ? 4 : 5.5);
    const strideLen = o.run ? 3.4 : o.sneak ? 1.6 : 2.4;
    const poses = o.poses ?? (o.run ? ["run_a", "run_b"] : o.sneak ? ["sneak", "sneak"] : ["walk_a", "walk_b"]);
    let t = 0, lastProgress = 0, best = Infinity;
    a.pose = poses[a.step]!;
    while (true) {
      const dt = yield;
      t += dt;
      const d = dist(a.x, a.y, target.x, target.y);
      if (d < (o.through ? 1.4 : 0.8)) break;
      if (d < best - 0.3) { best = d; lastProgress = t; }
      if (t - lastProgress > 2.5 || t > (o.maxTime ?? 25)) { if (!o.through) yield* this.settle(a); return false; }
      // steering, in screen units
      let vx = ((target.x - a.x) * AX) / d, vy = (target.y - a.y) / d;
      // held up for a moment: it squeezes past anyone sitting still (by the fire, say) instead of walking on the spot
      const squeeze = t - lastProgress > 1.2;
      for (const b of this.agents) {
        if (b === a || b.home || b.aloft || b.id === o.ignore) continue;
        if (squeeze && b.doing === "busy" && !MOVING.has(b.pose)) continue;
        // (carol singers stand closer together than walkers keep apart: one going to its place in the row walks right up)
        if (a.activity === "sing" && b.activity === "sing") continue;
        // the last steps to a seat by the fire pass close behind whoever already sits there
        if (b.activity === "campfire" && b.doing === "busy" && d < 9 && dist(target.x, target.y, FIRE.x, FIRE.y) < 10) continue;
        const bx = (a.x - b.x) * AX, by = (a.y - b.y) * 1.15;
        const bd = Math.hypot(bx, by);
        const room = b.pose === "fallen" || b.pose === "sleep" ? 11 : 10;
        if (bd < room && bd > 0.01) { const k = ((room - bd) / room) * 2.2; vx += (bx / bd) * k; vy += (by / bd) * k * 0.6; }
      }
      const s = this.snowman;
      // walk round the campfire, never through it
      {
        // the flames rise tall, so keep well clear behind the fire as well as beside it
        const fx = (a.x - FIRE.x) * AX, fy = (a.y - FIRE.y) * (a.y > FIRE.y ? 0.8 : 1.6);
        const fd = Math.hypot(fx, fy);
        // (the last few steps to a seat by the fire go straight to it, or the seats behind it could never be reached)
        if (fd < 9 && fd > 0.01 && dist(target.x, target.y, FIRE.x, FIRE.y) > 3 && !(d < 6 && dist(target.x, target.y, FIRE.x, FIRE.y) < 10)) {
          // round it, on the side that leads towards where it is going (straight away would trap it in a corner)
          let tx2 = -fy / fd, ty2 = fx / fd;
          if (tx2 * ((target.x - a.x) * AX) + ty2 * (target.y - a.y) < 0) { tx2 = -tx2; ty2 = -ty2; }
          const k = (9 - fd) / 9;
          vx += (tx2 * 1.3 + (fx / fd) * 0.7) * (0.5 + k); vy += (ty2 * 1.3 + (fy / fd) * 0.7) * (0.5 + k);
        }
      }
      if (s && !o.free && !(s.owner === a.id && a.doing === "build")) {
        const sx = (a.x - s.x) * AX, sy = (a.y - s.y) * 2;
        const sd = Math.hypot(sx, sy);
        if (sd < 5 && sd > 0.01 && dist(target.x, target.y, s.x, s.y) > 2) { vx += (sx / sd) * 1.2; vy += (sy / sd) * 0.8; }
      }
      // round the plaza, on the side that leads towards where it is going
      if (!o.free && !a.host) {
        const wd = onPlaza(a.x, a.y);
        // (only if the way there leads across it)
        const ahead = wd < 1.3 && [0.25, 0.5, 0.75].some((k) => onPlaza(a.x + (target.x - a.x) * k, a.y + (target.y - a.y) * k) < 1.05);
        if (ahead || wd < 1.04) {
          const low = beforePlaza(a.y);
          const px = ((a.x - PLAZA.x) / PLAZA.rx / wd) || 1, py = low ? 0 : (a.y - PLAZA.y) / PLAZA.ry / wd, rx = PLAZA.rx * AX, long = Math.hypot(py * rx, px * PLAZA.ry);
          let tx2 = (-py * rx) / long, ty2 = (px * PLAZA.ry) / long;
          const towards = tx2 * ((target.x - a.x) * AX) + ty2 * (target.y - a.y) < 0 ? -1 : 1;
          // Which way round is decided once and kept (a.round): where the two ways are as long, it would otherwise
          // turn back and forth on the spot. In front of a plaza that reaches the front edge, the way is up and behind.
          const turn = !ahead ? towards : low ? (ty2 < 0 ? -1 : 1) : a.round || towards;
          a.round = ahead ? turn : 0;
          tx2 *= turn; ty2 *= turn;
          const out = Math.max(0, 1.14 - wd) * 8;
          vx = vx * 0.25 + tx2 * 1.5 + px * out; vy = vy * 0.25 + ty2 * 1.5 + py * out;
        } else a.round = 0;
      }
      const vl = Math.hypot(vx, vy) || 1;
      const sp = (o.through ? speed : Math.min(speed, d * 3 + 1.5)) * dt;
      const depth = depthScale(a.y);
      const nx = a.x + ((vx / vl) * sp * depth) / AX;
      const ny = a.y + (vy / vl) * sp * depth * 0.7;
      // still off the open snow (the way back was blocked): step onto it gradually, never snapped
      const hereC = o.free ? null : clampToField(a.x, a.y);
      const off = hereC !== null && dist(a.x, a.y, hereC.x, hereC.y) > 0.05;
      // (off it, a step may only bring it nearer the snow, never further up or out)
      const c = o.free ? { x: Math.max(Math.min(a.x, FIELD.minX), nx), y: Math.max(FIELD.minY, ny) }
        : off ? { x: Math.min(Math.max(a.x, FIELD.maxX), Math.max(Math.min(a.x, FIELD.minX), nx)), y: a.y > maxY(a.x) ? Math.min(a.y, ny) : ny }
        : clampToField(nx, ny);
      // (nor sideways to where the snow ends lower down)
      if (off && a.y > maxY(a.x)) c.y = Math.min(c.y, maxY(c.x) + a.y - maxY(a.x));
      const moved = dist(a.x, a.y, c.x, c.y);
      // face where it is going (not the little sideways nudges from neighbours), and hold a turn for a moment
      const want = target.x > a.x ? 1 : -1;
      if (want !== a.face && Math.abs(target.x - a.x) * AX > 3 && this.t >= a.faceLock) { a.face = want; a.faceLock = this.t + 0.5; }
      a.x = c.x; a.y = c.y;
      // stride: walking frames, a bob, a lean, footprints
      a.stride += moved;
      if (a.stride > strideLen) {
        a.stride -= strideLen;
        a.step = a.step === 0 ? 1 : 0;
        a.pose = poses[a.step]!;
        this.print(a.x, a.y, "foot", a.step, a.face);
      }
      const ph = a.stride / strideLen;
      a.lift = Math.abs(Math.sin(ph * Math.PI)) * (o.run ? 0.06 : o.sneak ? 0.01 : 0.03);
      a.rot = (o.run ? 5 : o.sneak ? 2 : 0) * a.face + Math.sin(ph * Math.PI * 2) * (o.run ? 1.5 : 2);
      a.sy = 1 + Math.sin(ph * Math.PI * 2) * 0.015;
      a.sx = 2 - a.sy;
      // running is risky
      if (o.run && this.rnd() < 0.06 * a.p.clumsy * dt) yield* this.trip(a);
    }
    if (!o.through) yield* this.settle(a);
    return true;
  }

  /** Trips while running: surprised, falls flat with a puff, lies dazed, sits up rubbing its head, gets up. */
  *trip(a: Agent, backward = false): Step {
    this.emote(a, "!", 0.8);
    const dir = backward ? -a.face : a.face;
    // stumble: pitch forward (or back) in an arc
    let t = 0;
    a.pose = backward ? "hit" : "trip";
    let kp = 0;
    while (t < 0.32) {
      t += yield;
      const k = clamp01(t / 0.32);
      a.rot = dir * (8 + 30 * k * k) * (backward ? -1 : 1);
      a.lift = Math.sin(Math.PI * k) * 0.12;
      this.nudgeX(a, (dir * 2.2 * (k - kp)) / AX); kp = k;
    }
    // land flat, squash, slide a little, snow flies
    a.pose = "fallen";
    if (backward) a.face = a.face === 1 ? -1 : 1;
    a.rot = 0; a.lift = 0;
    this.puff(a.x + (dir * 1.2) / AX, a.y, 1.2);
    t = 0;
    let sp = 0;
    while (t < 0.3) {
      t += yield;
      const k = clamp01(t / 0.3);
      a.sy = 0.82 + 0.18 * ease(k); a.sx = 1.12 - 0.12 * ease(k);
      const s = Math.sin((k * Math.PI) / 2);
      this.nudgeX(a, (dir * 0.9 * (s - sp)) / AX); sp = s;
    }
    a.sx = 1; a.sy = 1;
    this.emote(a, "✶", 1.4);
    // sometimes a friend nearby (helpers most of all) hurries over to help them up
    const friend = this.others(a).find((b) => b.doing === "free" && !b.react && !b.home && dist(a.x, a.y, b.x, b.y) < 30 && this.rnd() < 0.12 * b.p.helper + 0.02);
    let helped = false;
    if (friend) { this.interrupt(friend, this.helpUp(friend, a, () => { helped = true; })); }
    let lie = 0;
    const lieFor = this.r(0.9, 1.6);
    while (lie < (friend ? 5 : lieFor) && !(friend && helped)) {
      lie += yield;
      a.pose = "fallen";
      a.rot = Math.sin(lie * 9) * 1.5;
      if (friend && (friend.react === null || friend.home)) break; // the friend got pulled away
    }
    a.rot = 0;
    if (helped) this.emote(a, "❤", 1.2);
    // sit up, rub the head, brush off the snow
    yield* this.hold(a, "getup", this.r(0.8, 1.3), (_k, tt) => { a.rot = Math.sin(tt * 7) * 3; a.sy = 1 + Math.sin(tt * 14) * 0.015; });
    // pop up with a little bounce
    yield* this.hold(a, "look", 0.25, (k) => { a.sy = 0.92 + 0.08 * k; a.sx = 1.06 - 0.06 * k; });
    if (this.rnd() < 0.5) this.emote(a, "♪", 1);
  }

  /** Runs to a friend lying in the snow, reaches down to help them up, then they are both happy. */
  *helpUp(b: Agent, fallen: Agent, done: () => void): Act {
    this.emote(b, "!", 0.8);
    // (it expires on its own, so an interrupted helper does not keep the right to stand inside someone)
    b.buddy = fallen.id;
    b.buddyUntil = this.t + 7;
    // stand a step to one side of them, on a side that has room (not squeezed against the edge of the snow)
    let side = b.x < fallen.x ? -1 : 1;
    const spotX = (s: number) => fallen.x + (s * 7.6) / AX;
    if (spotX(side) < FIELD.minX || spotX(side) > FIELD.maxX) side = -side;
    yield* this.walkTo(b, spotX(side), fallen.y, { run: true, ignore: fallen.id, maxTime: 6 });
    this.faceTo(b, fallen.x);
    yield* this.hold(b, "reach", 0.7, (k) => { b.rot = -6 * b.face * Math.sin(Math.PI * k); });
    done();
    yield* this.hold(b, "look", 1.5);
    this.emote(b, "♪", 1);
    yield* this.hold(b, "cheer", 0.6, (k) => { b.lift = Math.sin(Math.PI * k) * 0.06; });
    b.buddyUntil = 0;
  }

  // ── activities ─────────────────────────────────────────────────────────────

  spotFor(a: Agent, min?: number, max?: number, from?: { x: number; y: number }, near?: { x: number; y: number }) {
    this.self = a;
    const p = this.randomSpot(min, max, from, near);
    this.self = null;
    return p;
  }
  randomSpot(min = 8, max = 30, from?: { x: number; y: number }, near?: { x: number; y: number }): { x: number; y: number } {
    // try a few spots and keep the best: the right distance away, and as far
    // as possible from everyone else (so the village stays spread out)
    let best: { x: number; y: number } | null = null, bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      // around a favourite area most of the time, anywhere sometimes
      const at = near && this.rnd() < 0.85 ? { x: near.x + this.r(-28, 28) / AX, y: near.y + this.r(-9, 9) } : { x: this.r(FIELD.minX, FIELD.maxX), y: this.r(FIELD.minY, TREE.y) };
      const p = clampToField(at.x, at.y);
      if (onPlaza(p.x, p.y) < 1.25 || dist(p.x, p.y, FIRE.x, FIRE.y) < 10) continue; // leave room round the fire and its sitters
      const d = from ? dist(from.x, from.y, p.x, p.y) : min + 1;
      let room = 40;
      for (const o of this.agents) if (!o.home && o !== this.self) room = Math.min(room, dist(o.x, o.y, p.x, p.y));
      // the doorstep and the space right by the tree are for passing through
      const thoroughfare = HOUSES.some((h) => dist(p.x, p.y, h.step.x, h.step.y) < 10) || dist(p.x, p.y, TREE.x, TREE.y) < 9 ? 10 : 0;
      const score = Math.min(room, 16) * 2 - thoroughfare - (d < min ? (min - d) * 3 : 0) - (d > max ? (d - max) * 2 : 0) - (near ? dist(near.x, near.y, p.x, p.y) * 0.25 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best ?? offPlaza(near?.x ?? this.r(FIELD.minX, FIELD.maxX), near?.y ?? this.r(FIELD.minY, 12), 1.25);
  }


  *wander(a: Agent): Act {
    const legs = this.rnd() < 0.75 ? 1 : 2;
    for (let i = 0; i < legs; i++) {
      // a short stroll (far from home, or crowded, it goes further)
      const far = dist(a.x, a.y, a.spot.x, a.spot.y) > 42 || this.others(a).filter((b) => dist(a.x, a.y, b.x, b.y) < 16).length >= 2;
      const p = this.spotFor(a, 5, far ? 40 : 22, a, a.spot);
      yield* this.walkTo(a, p.x, p.y);
      yield* this.lookAround(a, this.r(2.5, 5));
    }
  }

  *lookAround(a: Agent, secs = this.r(3, 6)): Act {
    a.pose = "look";
    let t = 0, next = this.r(0.6, 1.4);
    while (t < secs) {
      t += yield;
      a.sy = 1 + Math.sin(t * 2.4) * 0.012; // breathing
      if (t > next) { a.face = a.face === 1 ? -1 : 1; next += this.r(0.7, 1.6); if (this.rnd() < 0.15) this.emote(a, "?", 1); }
    }
    a.sy = 1;
  }

  /** Happy jumps: crouch, spring up, land with a squash. */
  *hop(a: Agent, n = 1 + Math.floor(this.rnd() * 3)): Act {
    this.emote(a, "♪", 1.6);
    for (let i = 0; i < n; i++) {
      yield* this.hold(a, "cheer", 0.12, (k) => { a.sy = 1 - 0.1 * k; a.sx = 1 + 0.06 * k; });
      yield* this.hold(a, "cheer", 0.5, (k) => { a.lift = Math.sin(Math.PI * k) * 0.35; a.sy = 1.06 - 0.06 * k; a.sx = 0.96 + 0.04 * k; });
      yield* this.hold(a, "cheer", 0.12, (k) => { a.sy = 0.9 + 0.1 * k; a.sx = 1.07 - 0.07 * k; });
      if (i === n - 1) this.puff(a.x, a.y, 0.5);
    }
    a.pose = "look";
  }

  *laugh(a: Agent): Act {
    this.emote(a, "♪", 1.5);
    yield* this.hold(a, "laugh", this.r(1.2, 2.2), (_k, t) => { a.rot = Math.sin(t * 16) * 3; a.sy = 1 + Math.abs(Math.sin(t * 16)) * 0.03; });
  }

  *waveAtFriend(a: Agent): Act {
    const friend = this.others(a).sort((p, q) => dist(a.x, a.y, p.x, p.y) - dist(a.x, a.y, q.x, q.y))[0];
    if (!friend) return;
    this.faceTo(a, friend.x);
    this.emote(a, "❤", 1.4);
    yield* this.hold(a, "wave", this.r(1, 1.8), (_k, t) => { a.rot = Math.sin(t * 9) * 4; });
    // the friend waves back if it is just standing about
    if (friend.activity === "look" && !friend.react) {
      friend.react = (function* (w: World) {
        w.faceTo(friend, a.x);
        yield* w.hold(friend, "wave", 1.1, (_k, t) => { friend.rot = Math.sin(t * 9) * 4; });
      })(this);
    }
  }

  /** Looks up at the falling snow, reaches and hops to catch a flake, happy when it does. */
  *catchSnowflakes(a: Agent): Act {
    const tries = 3 + Math.floor(this.rnd() * 4);
    for (let i = 0; i < tries; i++) {
      yield* this.hold(a, "look", this.r(0.9, 1.8), (_k, t) => { a.rot = Math.sin(t * 2) * 3 - 4 * a.face; });
      yield* this.hold(a, "reach", 0.35, (k) => { a.lift = Math.sin(Math.PI * k) * 0.05; });
      if (this.rnd() < 0.55) { this.emote(a, "❄", 1.2); yield* this.hold(a, "cheer", 0.5, (k) => { a.lift = Math.sin(Math.PI * k) * 0.06; }); }
      else if (this.rnd() < 0.3) { this.emote(a, "?", 0.8); yield* this.hold(a, "look", 0.5); }
      if (this.rnd() < 0.5) a.face = a.face === 1 ? -1 : 1;
    }
  }

  /** Flops back into the snow, wiggles arms and legs, gets up proud of the shape. */
  *snowAngel(a: Agent): Act {
    this.emote(a, "♪", 0.8);
    yield* this.hold(a, "look", 0.3, (k) => { a.sy = 1 - 0.08 * k; });
    yield* this.hold(a, "fallen", 0.35, (k) => { a.rot = -20 * a.face * (1 - k); });
    this.puff(a.x, a.y, 0.6);
    a.doing = "busy";
    yield* this.hold(a, "fallen", this.r(2, 3.5), (_k, t) => { a.sx = 1 + Math.sin(t * 9) * 0.05; a.rot = Math.sin(t * 9) * 3; });
    for (let i = 0; i < 6; i++) this.print(a.x + this.r(-2, 2) / AX, a.y + this.r(-0.6, 0.6), "foot", i % 2, a.face);
    yield* this.hold(a, "getup", 0.6, (k) => { a.lift = Math.sin(Math.PI * k) * 0.03; });
    a.doing = "free";
    this.emote(a, "✦", 1.2);
    yield* this.hold(a, "laugh", 1);
  }

  /** Crouches and draws in the snow with a mitten (a heart, a star or a smiley), then steps back to look at it. */
  *drawInSnow(a: Agent): Act {
    const kind = this.pick(["heart", "heart", "star", "smile"] as const);
    // the drawing goes just in front of it, where it can reach
    const at = clampToField(a.x + (a.face * 3.2) / AX, a.y - 0.4);
    if (this.others(a).some((b) => dist(b.x, b.y, at.x, at.y) < 5)) return;
    const m: Mark = { x: at.x, y: at.y, t: this.t, kind, n: 0, face: a.face };
    this.marks.push(m);
    a.doing = "busy";
    const dur = this.r(3, 4.5);
    yield* this.hold(a, "pat", dur, (k, tt) => { m.n = k; m.t = this.t; a.rot = Math.sin(tt * 6) * 4; a.sy = 0.96 + Math.sin(tt * 6) * 0.02; });
    m.n = 1;
    a.doing = "free";
    a.rot = 0;
    // a step back to admire it
    yield* this.hold(a, "look", 0.4, (k) => { a.sy = 1 - 0.04 * Math.sin(Math.PI * k); });
    this.emote(a, kind === "heart" ? "❤" : "✦", 1.3);
    yield* this.hold(a, this.rnd() < 0.5 ? "cheer" : "laugh", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.04; });
    yield* this.lookAround(a, this.r(1.5, 3));
  }

  /** Pats together a little pile of snowballs, one by one (ready for the next fight), and is pleased with it. */
  *snowballPile(a: Agent): Act {
    const at = clampToField(a.x + (a.face * 3) / AX, a.y - 0.3);
    if (this.others(a).some((b) => dist(b.x, b.y, at.x, at.y) < 5)) return;
    const m: Mark = { x: at.x, y: at.y, t: this.t, kind: "pile", n: 0, face: a.face };
    this.marks.push(m);
    a.doing = "busy";
    const balls = 3 + Math.floor(this.rnd() * 4);
    for (let i = 0; i < balls; i++) {
      yield* this.hold(a, "pat", this.r(0.9, 1.4), (_k, tt) => { a.rot = Math.sin(tt * 9) * 3; });
      m.n = i + 1;
      m.t = this.t;
      this.puff(m.x, m.y, 0.25);
    }
    a.doing = "free";
    a.rot = 0;
    this.emote(a, "✦", 1.2);
    yield* this.hold(a, "cheer", 0.7, (k) => { a.lift = Math.sin(Math.PI * k) * 0.05; });
    yield* this.lookAround(a, this.r(1.5, 3));
  }

  /**
   * Carol singing: it finds an open bit of snow, waves an idle friend or two over, and they stand in a
   * row swaying together in time, singing (♪), and cheer at the end.
   */
  *carols(a: Agent): Act {
    let spot = this.spotFor(a, 0, 30, a, a.spot);
    const open = (p: { x: number; y: number }) => [-1, 0, 1].every((k) => { const x = p.x + (k * 9) / AX; return x > FIELD.minX && x < FIELD.maxX && p.y <= maxY(x) && onPlaza(x, p.y) > 1.15; }) && dist(p.x, p.y, FIRE.x, FIRE.y) > 18 && dist(p.x, p.y, TREE.x, TREE.y) > 10 && !this.others(a).some((b) => !b.home && dist(b.x, b.y, p.x, p.y) < 14);
    for (let i = 0; i < 10 && !open(spot); i++) spot = this.spotFor(a, 0, 50, a);
    if (!open(spot) || this.choir) return;
    const g = { x: spot.x, y: spot.y, until: this.t + 60, lead: a.id };
    this.choir = g;
    if (!(yield* this.walkTo(a, g.x, g.y))) { if (this.choir === g) this.choir = null; return; }
    a.doing = "busy";
    this.emote(a, "♪", 1.2);
    // friends who are only pottering about come and stand beside it
    const idle = ["wander", "look", "hop", "laugh", "snowflakes", "stargaze", "toss", "sit"];
    let slot = 0, firstSide = 1;
    for (const b of this.others(a)) {
      if (slot >= 2) break;
      if (b.doing !== "free" || b.react || b.home || this.t < (b.orderedUntil ?? -1) || !idle.includes(b.activity) || dist(a.x, a.y, b.x, b.y) > 45 || this.rnd() > 0.7) continue;
      // the first takes the side it comes from, the second the other side
      const side = slot === 0 ? (firstSide = b.x < g.x ? -1 : 1) : -firstSide;
      slot++;
      this.emote(b, "!", 0.8);
      b.activity = "sing";
      b.busySince = this.t;
      this.log.push("sing");
      b.gen = this.joinCarols(b, g, side);
    }
    // wait for them to arrive (a few seconds at most), then sing
    let t = 0;
    while (t < 8 && this.others(a).some((b) => b.activity === "sing" && dist(b.x, b.y, g.x, g.y) > 9)) { t += yield; a.pose = "wave"; a.rot = Math.sin(t * 4) * 3; }
    g.until = this.t + this.r(12, 18);
    yield* this.sing(a, g);
    a.doing = "free";
    if (this.choir === g) this.choir = null;
  }

  /** Comes over to the little choir and takes a place in the row, on one side of the one who started it. */
  *joinCarols(b: Agent, g: { x: number; y: number; until: number }, side: number): Act {
    let at = clampToField(g.x + (side * 8) / AX, g.y + 0.4);
    // (at the edge of the snow that place is squeezed onto the one who started it: a place further out on the other side)
    if (dist(at.x, at.y, g.x, g.y) < 7) at = clampToField(g.x - (side * 16) / AX, g.y + 0.4);
    if (!(yield* this.walkTo(b, at.x, at.y))) return;
    b.doing = "busy";
    yield* this.sing(b, g, at);
    b.doing = "free";
  }

  /** Swaying in time with the others (the beat comes from the world's clock, so a choir sways together). */
  /** at: its place in the row; knocked out of it (a snowball, a fall), it shuffles back while it sings */
  *sing(a: Agent, g: { x: number; y: number; until: number }, at: { x: number; y: number } = g): Step {
    a.face = g.x < 52 ? 1 : -1; // the whole row faces the same way, towards the middle of the village
    let next = this.r(0.5, 2);
    while (this.t < g.until) {
      const dt = yield;
      const beat = this.t * 2.2;
      a.pose = Math.floor(this.t / 1.6) % 3 === 2 ? "wave" : "look";
      a.rot = Math.sin(beat) * 4;
      a.lift = Math.max(0, Math.sin(beat * 2)) * 0.01;
      a.sy = 1 + Math.sin(beat * 2) * 0.015;
      next -= dt;
      if (next <= 0) { next = this.r(1.6, 3); this.emote(a, this.rnd() < 0.8 ? "♪" : "♫", 1.1); }
      const d = dist(a.x, a.y, at.x, at.y);
      if (d > 0.3) { const f = Math.min(1, (2.5 * dt) / d); a.x += (at.x - a.x) * f; a.y += (at.y - a.y) * f; }
    }
    a.rot = 0; a.lift = 0; a.sy = 1;
    yield* this.hold(a, "cheer", 0.7, (k) => { a.lift = Math.sin(Math.PI * k) * 0.05; });
    if (this.rnd() < 0.5) this.emote(a, "❤", 1);
  }

  /** Throws a snowball high up on its own and watches it land. */
  *tossSnowball(a: Agent): Act {
    const n = 1 + Math.floor(this.rnd() * 3);
    for (let i = 0; i < n; i++) {
      yield* this.hold(a, "pat", 0.6, (_k, t) => { a.rot = Math.sin(t * 8) * 2; });
      yield* this.hold(a, "windup", 0.4, (k) => { a.rot = -6 * a.face * k; });
      const land = clampToField(a.x + (a.face * this.r(6, 12)) / AX, a.y + this.r(-1, 1));
      const h0 = BODY * depthScale(a.y) * 0.75;
      const ball: Ball = { x0: a.x, y0: a.y, h0, x1: land.x, y1: land.y, h1: 0, t0: this.t, dur: 0.9, x: a.x, y: a.y, h: h0, done: false, high: true };
      this.balls.push(ball);
      yield* this.hold(a, "throw", 0.9, (k) => { a.rot = 5 * a.face * (1 - k); });
      this.puff(land.x, land.y, 0.4);
      if (this.rnd() < 0.5) this.emote(a, "♪", 0.9);
      yield* this.hold(a, this.rnd() < 0.5 ? "laugh" : "look", 0.6);
    }
  }

  /** Walks to a free seat by the campfire, sits warming its hands, chats with whoever else is there. */
  *campfire(a: Agent): Act {
    // the nearest free seat
    let seat = -1;
    FIRE_SEATS.forEach((s, i) => { if (this.seats[i] === -1 && (seat < 0 || dist(a.x, a.y, s.x, s.y) < dist(a.x, a.y, FIRE_SEATS[seat]!.x, FIRE_SEATS[seat]!.y))) seat = i; });
    if (seat < 0) return;
    this.seats[seat] = a.id;
    try {
      const s = FIRE_SEATS[seat]!;
      // a seat across the fire: go round behind it rather than through it or the sitters
      // (a front seat across the fire: walk past in front of it; a back seat: just behind it, between the back seats)
      // (behind the fire there is only a narrow strip, right behind whoever sits on the other back seat: crossed briskly)
      if (Math.sign(s.x - FIRE.x) !== Math.sign(a.x - FIRE.x) && Math.abs(s.x - FIRE.x) > 1) {
        if (s.y > FIRE.y) yield* this.walkTo(a, FIRE.x, Math.min(maxY(FIRE.x), FIRE.y + 5.6), { through: true, speed: 8 });
        else yield* this.walkTo(a, FIRE.x, Math.max(FIELD.minY, FIRE.y - 6), { through: true });
      }
      // a seat behind the fire is always come to from behind (round the front it ends up beside the sitters there)
      if (s.y > FIRE.y) yield* this.walkTo(a, s.x + (Math.sign(s.x - FIRE.x) * 1.5) / AX, Math.min(maxY(s.x), s.y + 1.4), { through: true, speed: 8 });
      // friends already sitting there: hurry over (a brisk walk, never a run), so the gathering happens while they are still there
      const hurry = this.seats.some((id) => id >= 0 && id !== a.id) && dist(a.x, a.y, s.x, s.y) > 25;
      if (!(yield* this.walkTo(a, s.x, s.y, hurry ? { speed: 7 } : {}))) return;
      // the last little bit onto the seat, settling in (not a jump)
      // (each frame a share of what is left, from wherever it is: a fright halfway can never snap it back)
      // (and never more than a small step per frame: nudged aside meanwhile, it walks back first)
      for (let tries = 0; tries < 3 && dist(a.x, a.y, s.x, s.y) > 0.05; tries++) {
        if (dist(a.x, a.y, s.x, s.y) > 1.2 && !(yield* this.walkTo(a, s.x, s.y))) return;
        let le = 0;
        yield* this.hold(a, "look", 0.25, (k) => {
          const e = ease(k), f = le < 1 ? (e - le) / (1 - le) : 1, d = dist(a.x, a.y, s.x, s.y);
          const mv = Math.min(d * f, 0.15);
          if (d > 1e-6) { a.x += ((s.x - a.x) * mv) / d; a.y += ((s.y - a.y) * mv) / d; }
          le = e;
        });
      }
      a.face = s.face as 1 | -1;
      a.doing = "busy";
      // now and then it waves a friend over who is only pottering about (a little gathering, never a crowd)
      const idle = ["wander", "look", "hop", "laugh", "snowflakes", "stargaze", "toss", "sit"];
      for (let n = 0; n < 2 && this.seats.filter((id) => id >= 0).length < 4 && this.rnd() < 0.5; n++) {
        const friend = this.others(a).find((b) => b.doing === "free" && !b.react && !b.home && this.t > (b.orderedUntil ?? -1) && idle.includes(b.activity) && dist(a.x, a.y, b.x, b.y) < 50 && this.t - b.fireAt > 30);
        if (friend) {
          this.emote(a, "♪", 1.2);
          this.emote(friend, "!", 0.8);
          friend.activity = "campfire";
          friend.busySince = this.t;
          friend.gen = this.campfire(friend);
          this.log.push("campfire");
        }
      }
      yield* this.hold(a, "look", 0.3, (k) => { a.sy = 1 - 0.06 * Math.sin(Math.PI * k); });
      // the one whose job is the fire sits on and on; a visitor stays a little while
      const stay = JOBS[a.p.name]?.campfire && this.t < a.jobUntil ? this.r(25, 45) : this.r(10, 18);
      let t = 0, next = this.r(2, 4);
      // most sitters roast a marshmallow (or two) on a stick
      let roastAt = this.rnd() < 0.75 ? this.r(1, 3.5) : Infinity;
      // it stays on while friends are sitting here or on their way (a little gathering), up to about half a minute
      const company = () => this.others(a).some((b) => b.activity === "campfire");
      while (t < stay || (company() && t < 45)) {
        const dt = yield;
        t += dt;
        if (dist(a.x, a.y, s.x, s.y) > 2) break; // a reaction carried it off its seat
        if (t > roastAt) {
          roastAt = this.rnd() < 0.35 ? t + this.r(2, 4) : Infinity;
          const t0 = this.t;
          if (!(yield* this.roastMarshmallow(a, s))) break;
          t += this.t - t0; // roasting counts as time by the fire
          continue;
        }
        a.pose = "warm";
        a.face = a.x < FIRE.x ? 1 : -1;
        a.sy = 1 + Math.sin(t * 1.7) * 0.012;
        if (t > next) {
          next = t + this.r(2.5, 5);
          const friends = this.seats.filter((id) => id >= 0 && id !== a.id).length;
          this.emote(a, friends && this.rnd() < 0.5 ? this.pick(["♪", "❤", "…"]) : "❤", 1.1);
        }
      }
      a.energy = Math.min(1, a.energy + 0.35);
      a.doing = "free";
      yield* this.hold(a, "stretch", 0.9, (k) => { a.sy = 1 + Math.sin(Math.PI * k) * 0.05; });
    } finally {
      if (this.seats[seat] === a.id) this.seats[seat] = -1;
      a.fireAt = this.t;
      if (a.doing === "busy") a.doing = "free";
    }
  }

  /**
   * Holds a marshmallow over the fire on a stick until it is golden (now and then it catches fire:
   * a surprised wave of the stick, then it gets eaten anyway), then pops it in its mouth.
   * Returns false if something carried it off its seat.
   */
  *roastMarshmallow(a: Agent, seat: { x: number; y: number }): Step<boolean> {
    a.stick = 0;
    a.stickUp = 0;
    this.emote(a, "♪", 0.9);
    const burns = this.rnd() < 0.18;
    const done = burns ? 1 : this.r(0.6, 0.75);
    let t = 0;
    while (a.stick < done) {
      const dt = yield;
      t += dt;
      if (dist(a.x, a.y, seat.x, seat.y) > 2) { a.stick = -1; return false; }
      if (a.stick < 0) a.stick = 0; // put away during a fright: a fresh one
      a.stick = Math.min(1, a.stick + dt * (burns ? 0.17 : 0.12));
      a.pose = "warm";
      a.face = a.x < FIRE.x ? 1 : -1; // (held out over the fire, whatever turned it about: the sleigh, a wave)
      a.rot = Math.sin(t * 1.3) * 1.5; // turning it slowly
      a.sy = 1 + Math.sin(t * 1.7) * 0.012;
    }
    a.rot = 0;
    if (burns) {
      // it caught fire: a startled wave of the stick to blow it out
      this.emote(a, "!", 0.9);
      yield* this.hold(a, "warm", 0.8, (_k, tt) => { a.rot = Math.sin(tt * 18) * 6; });
      a.rot = 0;
      this.emote(a, "…", 1);
      yield* this.wait(0.5);
    }
    // brings the stick up to its mouth and eats it (burnt too: crunchy), then the empty stick goes down
    a.stick = Math.min(a.stick, 1);
    yield* this.hold(a, "warm", 0.5, (k) => { a.stickUp = ease(k); });
    yield* this.hold(a, "warm", 0.45, (k) => { a.sy = 1 - Math.sin(Math.PI * k * 2) * 0.03; });
    a.stick = -1;
    a.stickUp = 0;
    yield* this.hold(a, "laugh", 0.8, (k) => { a.sy = 1 - Math.sin(Math.PI * k) * 0.05; });
    this.emote(a, burns ? "♪" : "❤", 1.2);
    return dist(a.x, a.y, seat.x, seat.y) <= 2;
  }

  /** Someone baked a treat on the page: a few Mushies who are free stop and cheer. */
  cheer() {
    const free = this.agents.filter((a) => !a.home && !a.react && a.doing === "free");
    for (let i = 0; i < Math.min(3, free.length); i++) {
      const a = free.splice(Math.floor(this.rnd() * free.length), 1)[0]!;
      this.interrupt(a, (function* (w: World): Act {
        yield* w.wait(w.r(0, 0.5));
        w.emote(a, w.pick(["♪", "❤", "✦"]), 1.2);
        yield* w.hold(a, "cheer", 0.7, (k) => { a.lift = Math.sin(Math.PI * k) * 0.09; });
      })(this));
    }
  }

  /** A shooting star! Looks up, points, and is delighted (stargazers jump for joy). */
  *seeStar(a: Agent, lookingUp: boolean): Act {
    yield* this.wait(this.r(0.15, 0.5));
    if (this.star) a.face = this.star.x1 > a.x ? 1 : -1;
    this.emote(a, lookingUp ? "✦" : "!", 1.4);
    if (a.activity === "campfire" && a.doing === "busy") { yield* this.hold(a, "warm", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.02; }); return; }
    yield* this.hold(a, "reach", 0.7, (k) => { a.lift = Math.sin(Math.PI * k) * 0.03; });
    if (lookingUp) yield* this.hold(a, "cheer", 0.6, (k) => { a.lift = Math.sin(Math.PI * k) * 0.08; });
    else yield* this.hold(a, "look", 0.4);
  }

  /** Picks a free friend nearby for a game for two, and tells them (they stop what they were doing). */
  friendFor(a: Agent, range = 30): Agent | null {
    // only someone out on the open snow (not up the forest path or on a doorstep), and only from there
    const onField = (m: Agent) => { const c = clampToField(m.x, m.y); return dist(m.x, m.y, c.x, c.y) < 0.05; };
    if (!onField(a)) return null;
    const pool = this.others(a).filter((b) => b.doing === "free" && !b.react && !b.home && this.t > (b.orderedUntil ?? -1) && onField(b) && dist(a.x, a.y, b.x, b.y) < range);
    return pool.length ? this.pick(pool) : null;
  }

  /** Leapfrog: one crouches, the other runs and jumps right over, then they swap, hopping along the snow. */
  /** Catch: a friend comes and stands a few steps away, and they lob a snowball back and forth; a miss makes them both laugh. */
  *playCatch(a: Agent): Act {
    // asked to play by you: first out onto open snow (left or right of the tree, clear of the fire, the slide and the doors)
    if (this.t < (a.orderedUntil ?? -1)) {
      const open = this.spotFor(a, 0, 24, a);
      if (dist(a.x, a.y, open.x, open.y) > 6) yield* this.walkTo(a, open.x, open.y);
    }
    const b = this.friendFor(a, 30);
    if (!b) return;
    // room for the friend a few steps to one side, clear of the fire, the slide and the snowman
    const clear = (p: { x: number; y: number }) => dist(p.x, p.y, FIRE.x, FIRE.y) > 13 && !(this.snowman && dist(p.x, p.y, this.snowman.x, this.snowman.y) < 7) && this.others(a).every((o) => o === b || dist(o.x, o.y, p.x, p.y) > 7);
    // not by the tree (busy with presents, ornaments and dancing, and the snowball is lost among the lights)
    if (dist(a.x, a.y, TREE.x, TREE.y) < 14) return;
    // nor at a cottage door (presents are fetched from there)
    const offStep = (p: { x: number; y: number }) => HOUSES.every((h) => dist(p.x, p.y, h.step.x, h.step.y) > 10);
    if (!offStep(a)) return;
    const awayFromTree = (p: { x: number; y: number }) => dist(p.x, p.y, TREE.x, TREE.y) > 14 && offStep(p);
    let side = b.x < a.x ? -1 : 1;
    let spot = clampToField(a.x + (side * 13) / AX, a.y);
    if (!clear(spot) || !awayFromTree(spot) || Math.abs(spot.x - a.x) * AX < 10) { side = -side; spot = clampToField(a.x + (side * 13) / AX, a.y); }
    if (!clear(spot) || !awayFromTree(spot) || Math.abs(spot.x - a.x) * AX < 10) return;
    this.emote(a, "♪", 1);
    let done = false, ready = false;
    a.playmate = b.id; b.playmate = a.id; a.playUntil = b.playUntil = this.t + 40;
    b.gen = (function* (w: World): Act {
      if (yield* w.walkTo(b, spot.x, spot.y, { maxTime: 10 })) ready = true; else return;
      let wt = 0;
      while (!done && a.activity === "catch" && wt < 40) wt += yield; // the game sets its poses (and never waits for good)
    })(this);
    b.activity = "catch";
    b.doing = "busy";
    a.doing = "busy";
    try {
      let t = 0;
      while (!ready && t < 10 && b.activity === "catch") { t += yield; a.pose = "wave"; this.faceTo(a, b.x); }
      if (!ready || b.activity !== "catch") return;
      this.faceTo(a, b.x); this.faceTo(b, a.x);
      let thrower = a, catcher = b;
      const rounds = 4 + Math.floor(this.rnd() * 5);
      for (let r = 0; r < rounds; r++) {
        if (a.react || b.react || a.home || b.home || b.activity !== "catch") break;
        if (Math.abs(a.x - b.x) * AX < 9) break; // they ended up too close to play
        catcher.pose = "look";
        yield* this.hold(thrower, "windup", 0.4, (k) => { thrower.rot = -6 * thrower.face * k; });
        const miss = this.rnd() < 0.18;
        const h0 = BODY * depthScale(thrower.y) * 0.75;
        const land = miss ? clampToField(catcher.x + (catcher.face * -this.r(3, 5)) / AX, catcher.y + this.r(-0.8, 0.8)) : { x: catcher.x, y: catcher.y };
        const ball: Ball = { x0: thrower.x + (thrower.face * 2) / AX, y0: thrower.y, h0, x1: land.x, y1: land.y, h1: miss ? 0 : BODY * depthScale(catcher.y) * 0.7, t0: this.t, dur: this.r(0.9, 1.2), x: thrower.x, y: thrower.y, h: h0, done: false, high: true };
        this.balls.push(ball);
        thrower.pose = "throw";
        // the catcher watches it come and reaches up for it
        let ft = 0;
        while (!ball.done) {
          const dt = yield;
          ft += dt;
          thrower.rot = 5 * thrower.face * Math.max(0, 1 - ft * 3);
          if (ft > 0.35) thrower.pose = "look";
          catcher.pose = ft > ball.dur - 0.4 ? "reach" : "look";
          catcher.lift = ft > ball.dur - 0.4 ? 0.03 : 0;
          if (a.react || b.react) break;
        }
        thrower.rot = 0; catcher.lift = 0;
        if (a.react || b.react) break;
        if (miss) {
          this.puff(land.x, land.y, 0.5);
          this.emote(catcher, "!", 0.8);
          yield* this.hold(catcher, "look", 0.4);
          this.emote(thrower, "♪", 0.9);
          thrower.pose = "laugh";
          yield* this.hold(catcher, "laugh", 0.8, (k) => { catcher.sy = 1 - Math.sin(Math.PI * k) * 0.04; });
          // picks it back up
          yield* this.hold(catcher, "pat", 0.5);
          thrower.pose = "look";
        } else {
          if (this.rnd() < 0.4) this.emote(catcher, "✦", 0.9);
          yield* this.hold(catcher, "cheer", 0.35, (k) => { catcher.lift = Math.sin(Math.PI * k) * 0.03; });
        }
        [thrower, catcher] = [catcher, thrower];
      }
      if (!a.react && !b.react) {
        this.emote(a, "❤", 1); this.emote(b, "♪", 1);
        a.pose = "cheer"; yield* this.hold(b, "cheer", 0.6, (k) => { a.lift = b.lift = Math.sin(Math.PI * k) * 0.05; });
        a.lift = b.lift = 0;
      }
    } finally {
      done = true;
      a.doing = "free";
      if (b.activity === "catch") b.doing = "free";
      a.playUntil = b.playUntil = 0;
    }
  }

  *leapfrog(a: Agent): Act {
    const b = this.friendFor(a);
    if (!b) return;
    this.emote(a, "♪", 1);
    let done = false;
    a.playmate = b.id; b.playmate = a.id; a.playUntil = b.playUntil = this.t + 14;
    let started = false;
    // the friend turns to watch them come over, then plays along (the game moves them)
    b.gen = (function* (w: World): Act { while (!done && w.t < b.playUntil + 4 && a.activity === "leapfrog") { if (!started) { b.pose = "look"; b.lift = 0; b.rot = 0; w.faceTo(b, a.x); } yield; } })(this);
    b.activity = "leapfrog";
    b.doing = "busy";
    a.doing = "busy";
    try {
      // hop along away from the fire (never towards it)
      let dir = a.x < b.x ? 1 : -1;
      if (Math.sign(FIRE.x - b.x) === dir && Math.abs(FIRE.x - b.x) * AX < 40) dir = -dir;
      // nowhere near the fire, the slide or a snowman (they move straight, without steering)
      const clear = (p: { x: number; y: number }) => dist(p.x, p.y, FIRE.x, FIRE.y) > 13 && !(this.snowman && dist(p.x, p.y, this.snowman.x, this.snowman.y) < 7);
      if (!clear(b)) return;
      // a stands just behind b, both facing the same way
      if (!(yield* this.walkTo(a, b.x - (dir * 8) / AX, b.y, { ignore: b.id, maxTime: 8 }))) return;
      let jumper = a, base = b;
      started = true;
      for (let round = 0; round < 4; round++) {
        // the friend is still right here and still playing (not pulled away by something else)
        if (base.home || jumper.home || base.react || jumper.react || b.activity !== "leapfrog" || dist(jumper.x, jumper.y, base.x, base.y) > 12) break;
        const to = clampToField(base.x + (dir * 8) / AX, base.y);
        if (Math.abs(to.x - base.x) * AX < 6 || !clear(to)) break; // the edge of the snow, or something in the way
        jumper.face = dir > 0 ? 1 : -1; base.face = jumper.face;
        // the base crouches, the jumper takes a run-up and goes over
        base.pose = "duck";
        yield* this.hold(jumper, "look", 0.3, (k) => { jumper.sy = 1 - 0.08 * Math.sin(Math.PI * k); });
        const x0 = jumper.x;
        let t = 0;
        while (t < 0.7) {
          t += yield;
          if (jumper.react || base.react) break; // something happened to one of them
          const k = clamp01(t / 0.7);
          jumper.x = x0 + (to.x - x0) * k;
          jumper.lift = Math.sin(Math.PI * k) * 0.55;
          jumper.pose = k < 0.85 ? "hop" : "look";
          jumper.rot = (k - 0.5) * 14 * jumper.face;
          base.pose = "duck";
        }
        jumper.lift = 0; jumper.rot = 0;
        this.puff(jumper.x, jumper.y, 0.5);
        this.emote(jumper, round % 2 ? "✦" : "♪", 0.9);
        yield* this.hold(base, "look", 0.25, (k) => { base.sy = 0.92 + 0.08 * k; });
        [jumper, base] = [base, jumper];
      }
      yield* this.hold(a, "laugh", 0.9);
    } finally {
      done = true;
      a.playUntil = b.playUntil = 0;
      a.doing = "free"; a.lift = 0; a.rot = 0;
      if (b.doing === "busy") b.doing = "free";
      b.lift = 0; b.rot = 0;
    }
  }

  /** A race: side by side, "3, 2, 1", both dash to a spot; the winner cheers, the other laughs. */
  *race(a: Agent): Act {
    const b = this.friendFor(a);
    if (!b) return;
    let done = false;
    a.playmate = b.id; b.playmate = a.id; a.playUntil = b.playUntil = this.t + 16;
    let moving = false;
    b.gen = (function* (w: World): Act { while (!done && w.t < b.playUntil + 4 && a.activity === "race") { if (!moving) { b.pose = "look"; b.lift = 0; b.rot = 0; w.faceTo(b, a.x); } yield; } })(this);
    b.activity = "race";
    b.doing = "busy";
    a.doing = "busy";
    try {
      // a straight track for both lanes, clear of the fire, the slide and any snowman; else the other way, else no race
      const start = clampToField(a.x, a.y);
      const trackClear = (d: number) => {
        const f = clampToField(start.x + (d * 28) / AX, start.y);
        if (Math.abs(f.x - start.x) * AX < 20) return null;
        for (const dy of [0, 6]) {
          const s0 = { x: start.x, y: start.y + dy }, s1 = { x: f.x, y: start.y + dy };
          if (distToSegment(FIRE.x, FIRE.y, s0, s1) < 13) return null;
          if (this.snowman && distToSegment(this.snowman.x, this.snowman.y, s0, s1) < 8) return null;
          // (straight on: never across the plaza)
          if ([0, 0.25, 0.5, 0.75, 1].some((k) => onPlaza(s0.x + (s1.x - s0.x) * k, s0.y) < 1.15) || clampToField(s1.x, s1.y).y < s1.y || clampToField(s0.x, s0.y).y < s0.y) return null;
        }
        return f;
      };
      let dir = a.x < 50 ? 1 : -1;
      let finish = trackClear(dir);
      if (!finish) { dir = -dir; finish = trackClear(dir); }
      if (!finish) return;
      // line up: a in front, b a little further back, both facing the finish
      if (!(yield* this.walkTo(a, start.x, start.y, { ignore: b.id, maxTime: 8 }))) return;
      moving = true;
      const laneB = clampToField(start.x, start.y + 6);
      if (!(yield* this.walkTo(b, laneB.x, laneB.y, { ignore: a.id, maxTime: 8 })) || b.activity !== "race" || b.react) return;
      a.face = dir > 0 ? 1 : -1; b.face = a.face;
      for (const n of ["3", "2", "1"]) { this.emote(a, n, 0.7); yield* this.hold(a, "look", 0.6); }
      this.emote(a, "!", 0.6); this.emote(b, "!", 0.6);
      const sa = this.r(11, 15), sb = this.r(11, 15);
      const fb = clampToField(finish.x, laneB.y);
      const ra = this.walkTo(a, finish.x, finish.y, { run: true, speed: sa, ignore: b.id, maxTime: 6 });
      const rb = this.walkTo(b, fb.x, fb.y, { run: true, speed: sb, ignore: a.id, maxTime: 6 });
      let da = ra.next(0).done ?? false, db = rb.next(0).done ?? false;
      let first: Agent | null = null;
      while (!da || !db) {
        const dt = yield;
        if (!da) { da = ra.next(dt).done ?? false; if (da && !first) first = a; }
        if (!db) { if (b.react) db = true; else { db = rb.next(dt).done ?? false; if (db && !first) first = b; } }
        if (!da && a.react) da = true;
      }
      const winner = first ?? a, other = winner === a ? b : a;
      this.emote(winner, "✦", 1.4);
      this.emote(other, "♪", 1.2);
      const w1 = this.hold(winner, "cheer", 0.9, (k) => { winner.lift = Math.sin(Math.PI * k) * 0.1; });
      const w2 = this.hold(other, "laugh", 0.9);
      let r1 = w1.next(0), r2 = w2.next(0);
      while (!r1.done || !r2.done) { const dt = yield; if (!r1.done) r1 = w1.next(dt); if (!r2.done) r2 = w2.next(dt); }
    } finally {
      done = true;
      a.playUntil = b.playUntil = 0;
      a.doing = "free";
      if (b.doing === "busy") b.doing = "free";
    }
  }

  /** Sits and looks up at the stars for a while. */
  *stargaze(a: Agent): Act {
    yield* this.hold(a, "sit", this.r(6, 12), (_k, t) => { a.sy = 1 + Math.sin(t * 1.8) * 0.012; a.rot = -3 * a.face; if (Math.sin(t * 0.9) > 0.995) this.emote(a, "✦", 1); });
    a.energy += 0.1;
  }

  *sitDown(a: Agent): Act {
    yield* this.hold(a, "sit", this.r(5, 10), (_k, t) => { a.sy = 1 + Math.sin(t * 2) * 0.012; });
    a.energy += 0.15;
  }

  *cocoa(a: Agent): Act {
    const spot = clampToField(TREE.x + (this.rnd() < 0.5 ? -1 : 1) * TREE.side * this.r(1.1, 1.5), TREE.y - this.r(1, 4));
    if (!(yield* this.walkTo(a, spot.x, spot.y))) return;
    this.faceTo(a, TREE.x);
    yield* this.hold(a, "cocoa", this.r(5, 10), (_k, t) => { a.lift = 0; a.sy = 1 + Math.max(0, Math.sin(t * 1.3)) * 0.025; if (Math.sin(t * 1.3) > 0.99) this.emote(a, "❤", 0.8); });
    a.energy += 0.25;
  }

  /** Rolls a big ball, a smaller one, stacks them, adds the face and hat. */
  *buildSnowman(a: Agent): Act {
    a.doing = "build";
    let s = this.snowman;
    if (!s || s.broken) {
      // near its own area, with room on both sides to roll the balls (not at the edges, not at the tree)
      let spot = this.spotFor(a, 0, 60, a, a.spot);
      // somewhere quiet: not by the tree, the fire or the doorstep
      const busy = (p: { x: number; y: number }) => dist(p.x, p.y, TREE.x, TREE.y) < 12 || dist(p.x, p.y, FIRE.x, FIRE.y) < 20 || HOUSES.some((h) => dist(p.x, p.y, h.step.x, h.step.y) < 14);
      for (let i = 0; i < 16 && busy(spot); i++) spot = this.spotFor(a, 0, 60, a, a.spot);
      // its own area is all taken up (by the fire, say): look anywhere, and skip it if nowhere is quiet
      for (let i = 0; i < 16 && busy(spot); i++) spot = this.spotFor(a, 0, 90, a);
      if (busy(spot)) { a.doing = "free"; return; }
      spot.x = Math.min(FIELD.maxX - 16 / AX, Math.max(FIELD.minX + 16 / AX, spot.x));
      s = this.snowman = { x: spot.x, y: Math.min(spot.y, clampToField(spot.x, spot.y).y), owner: a.id, stage: 0, broken: false, brokenAt: 0, rolling: null, touched: this.t };
    }
    s.owner = a.id;
    // false: it could not get to the ball (the fire or a crowd in the way), so it leaves the snowman for now
    const roll = function* (w: World, r1: number): Step<boolean> {
      const side = w.rnd() < 0.5 ? -1 : 1;
      const start = clampToField(s!.x + (side * 9) / AX, s!.y + w.r(-1.5, 1.5));
      if (!(yield* w.walkTo(a, start.x, start.y))) return false;
      w.faceTo(a, s!.x);
      // the ball starts just in front of the builder, wherever it got to (a blocked walk stops short)
      start.x = a.x + (a.face * (0.6 * 1.1 + 2)) / AX; start.y = a.y;
      // it pushes from this side the whole way (a snowball in between turns its head, not where it stands)
      const pushFace = a.face;
      s!.rolling = { x: start.x, y: start.y, r: 0.6 };
      // push it along, the ball growing as it rolls
      let t = 0;
      const dur = w.r(3, 4.5);
      while (t < dur) {
        const dt = yield;
        t += dt;
        const k = clamp01(t / dur);
        const bx = start.x + (s!.x - start.x) * k, by = start.y + (s!.y - start.y) * k;
        s!.rolling = { x: bx, y: by, r: 0.6 + (r1 - 0.6) * k };
        // knocked away from the ball (a snowball, a trip): back behind it first, never a jump
        const behind = { x: bx - (pushFace * (s!.rolling.r * 1.1 + 2)) / AX, y: by };
        if (dist(a.x, a.y, behind.x, behind.y) > 1 && !(yield* w.walkTo(a, behind.x, behind.y, { free: true }))) { s!.rolling = null; a.rot = 0; return false; }
        a.face = pushFace;
        // keeps up with the ball (at most a quick step per frame)
        const d2 = dist(a.x, a.y, behind.x, behind.y), f = d2 < 1e-6 ? 1 : Math.min(1, (8 * dt) / d2);
        a.x += (behind.x - a.x) * f; a.y += (behind.y - a.y) * f;
        a.pose = "roll";
        a.lift = Math.abs(Math.sin(t * 6)) * 0.015;
        a.rot = 6 * a.face;
        if (Math.sin(t * 6) > 0.98) w.print(a.x, a.y, "foot", 0, a.face);
      }
      s!.rolling = null;
      a.rot = 0;
      s!.touched = w.t;
      return true;
    };
    if (s.stage < 1) { if (!(yield* roll(this, 2.6))) { a.doing = "free"; return; } s.stage = 1; this.puff(s.x, s.y, 0.6); }
    if (s.stage < 2) { if (!(yield* roll(this, 1.8))) { a.doing = "free"; return; } this.faceTo(a, s.x); yield* this.hold(a, "pat", 0.9, (k) => { a.lift = Math.sin(Math.PI * k) * 0.06; }); s.stage = 2; this.puff(s.x, s.y, 0.5, 5); }
    if (s.stage < 3) {
      yield* this.walkTo(a, s.x - 3.2 / AX, s.y);
      a.face = 1;
      yield* this.hold(a, "pat", 1.6, (_k, t) => { a.lift = Math.abs(Math.sin(t * 5)) * 0.05; a.rot = Math.sin(t * 5) * 3; });
      s.stage = 3;
      s.touched = this.t;
      this.emote(a, "✦", 1.5);
    }
    a.doing = "free";
    yield* this.hop(a, 2);
    yield* this.hold(a, "look", 1.5);
  }

  *admire(a: Agent): Act {
    const s = this.snowman;
    if (!s) return;
    const side = this.rnd() < 0.5 ? -1 : 1;
    if (!(yield* this.walkTo(a, s.x + (side * 6) / AX, s.y + this.r(-1.5, 1.5)))) return;
    this.faceTo(a, s.x);
    this.emote(a, "❤", 1.6);
    yield* this.hold(a, "cheer", 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.08; });
    yield* this.hold(a, "look", this.r(1, 2));
  }

  /** Sneaks up on the finished snowman, shoves it over, laughs, and runs for it. */
  *prank(a: Agent): Act {
    const s = this.snowman;
    if (!s || s.stage < 3 || s.broken) return;
    a.doing = "busy";
    const side = a.x < s.x ? -1 : 1;
    yield* this.walkTo(a, s.x + (side * 10) / AX, s.y + 1);
    this.emote(a, "♪", 1);
    yield* this.walkTo(a, s.x + (side * 3) / AX, s.y, { sneak: true });
    if (!this.snowman || this.snowman !== s || s.broken) return;
    this.faceTo(a, s.x);
    yield* this.hold(a, "shove", 0.45, (k) => { a.rot = 10 * a.face * k; });
    s.broken = true;
    s.brokenAt = this.t;
    this.puff(s.x, s.y, 2, 2);
    this.puff(s.x, s.y, 1.4, 6);
    // the builder sees it
    const owner = this.agents[s.owner]!;
    if (!owner.home && owner !== a) this.interrupt(owner, this.heartbroken(owner, a, s.x));
    yield* this.laugh(a);
    const away = this.spotFor(a, 18, 50, a);
    a.doing = "flee";
    yield* this.walkTo(a, away.x, away.y, { run: true });
  }

  *heartbroken(a: Agent, prankster: Agent, sx: number): Act {
    this.faceTo(a, sx);
    this.emote(a, "!", 1);
    yield* this.wait(0.5);
    this.emote(a, "…", 2.6);
    yield* this.hold(a, "sad", this.r(2.2, 3.5), (_k, t) => { a.sy = 1 - Math.abs(Math.sin(t * 2)) * 0.02; });
    if (this.rnd() < 0.6 && !prankster.home) {
      this.emote(a, "!", 1);
      yield* this.chase(a, 0, prankster);
    }
  }

  /** A snowball fight: wind up, throw in an arc; the target ducks or gets hit (and may fall). */
  *snowballFight(a: Agent, start: boolean): Act {
    a.doing = "fight";
    if (start) this.fightUntil = this.t + this.r(16, 26);
    let alone = 0;
    while (this.t < this.fightUntil) {
      const targets = this.others(a).filter((b) => (b.doing === "fight" || (start && b.doing === "free" && b.activity !== "nap")) && dist(a.x, a.y, b.x, b.y) < 45);
      const b = targets.length ? this.pick(targets) : null;
      if (!b) { yield* this.lookAround(a, 1); if (!start || ++alone > 3) break; continue; }
      // get into range, not too close
      const d = dist(a.x, a.y, b.x, b.y);
      if (d > 22 || d < 9) {
        const side = a.x < b.x ? -1 : 1;
        yield* this.walkTo(a, b.x + (side * this.r(11, 18)) / AX, b.y + this.r(-2, 2), { run: true, ignore: b.id, maxTime: 6 });
      }
      if (b.home) continue;
      // standing by a pile of snowballs: takes one from it (the pile goes down ball by ball)
      const pile = this.marks.find((m) => m.kind === "pile" && m.n > 0 && dist(m.x, m.y, a.x, a.y) < 8);
      if (pile) { this.faceTo(a, pile.x); yield* this.hold(a, "pat", 0.3); pile.n--; pile.t = this.t; if (pile.n <= 0) this.marks = this.marks.filter((m) => m !== pile); }
      this.faceTo(a, b.x);
      yield* this.hold(a, "windup", 0.45, (k) => { a.rot = -8 * a.face * k; });
      const h0 = BODY * depthScale(a.y) * 0.75;
      const ball: Ball = { x0: a.x + (a.face * 2) / AX, y0: a.y, h0, x1: b.x, y1: b.y, h1: BODY * depthScale(b.y) * 0.6, t0: this.t, dur: this.r(0.5, 0.75), x: a.x, y: a.y, h: h0, done: false };
      this.balls.push(ball);
      const ducks = this.rnd() < 0.35;
      if (!b.home) this.interrupt(b, this.incoming(b, a, ball, ducks));
      yield* this.hold(a, "throw", 0.35, (k) => { a.rot = 6 * a.face * (1 - k); });
      if (start && b.doing === "free" && this.rnd() < 0.7) b.doing = "fight";
      yield* this.hold(a, this.rnd() < 0.5 ? "laugh" : "look", this.r(0.5, 1.2));
    }
    a.doing = "free";
    if (this.rnd() < 0.5) yield* this.laugh(a);
  }

  *incoming(b: Agent, from: Agent, ball: Ball, ducks: boolean): Act {
    this.faceTo(b, from.x);
    if (ducks) {
      yield* this.wait(Math.max(0, ball.dur - 0.35));
      this.emote(b, "!", 0.6);
      yield* this.hold(b, "duck", 0.75, (k) => { b.sy = 1 - Math.sin(Math.PI * k) * 0.06; });
      this.puff(b.x - (b.face * 3) / AX, b.y, 0.7);
      if (this.rnd() < 0.6) yield* this.laugh(b);
    } else {
      while (!ball.done) yield;
      this.puff(b.x, b.y, 0.9, BODY * depthScale(b.y) * 0.6);
      if (this.rnd() < 0.18 + 0.08 * b.p.clumsy) { yield* this.trip(b, true); return; }
      this.emote(b, "!", 0.8);
      let hp = 0;
      yield* this.hold(b, "hit", 0.6, (k) => { b.rot = -10 * b.face * Math.sin(Math.PI * k); const s = Math.sin(Math.PI * k * 0.5); this.nudgeX(b, -(b.face * 1.2 * (s - hp)) / AX); hp = s; });
      yield* this.laugh(b);
      if (b.doing === "free" && this.t < this.fightUntil && this.rnd() < 0.6 * b.p.fight) b.doing = "fight";
    }
  }

  /** Tag: chase someone; when caught they become "it" and chase back (a few rounds). */
  *chase(a: Agent, round: number, who?: Agent): Act {
    const pool = this.others(a).filter((b) => b.doing === "free" || b.doing === "fight");
    const b = who ?? (pool.length ? this.pick(pool) : null);
    if (!b || b.home || b.doing === "sleep") return;
    a.doing = "chase";
    this.emote(a, "!", 1);
    let fleeing = true;
    b.react = this.flee(b, a, () => fleeing);
    let t = 0;
    while (t < 9) {
      // chase where they are now
      const step = this.walkTo(a, b.x, b.y, { run: true, ignore: b.id, maxTime: 0.25, through: true });
      let r = step.next(0);
      while (!r.done) { const dt = yield; t += dt; r = step.next(dt); if (dist(a.x, a.y, b.x, b.y) < 3) break; }
      if (dist(a.x, a.y, b.x, b.y) < 3) {
        fleeing = false;
        this.emote(a, "♪", 1.2);
        this.emote(b, "!", 1);
        yield* this.settle(a, "laugh");
        if (round < 3 && this.rnd() < 0.75 && !b.home) {
          b.react = null;
          b.gen = this.chase(b, round + 1, a);
          b.activity = "chase";
          // run off before being caught back
          const away = this.spotFor(a, 12, 30, a);
          yield* this.walkTo(a, away.x, away.y, { run: true });
        } else {
          yield* this.laugh(a);
        }
        a.doing = "free";
        return;
      }
    }
    fleeing = false;
    a.doing = "free";
    yield* this.hold(a, "look", 0.8, (k) => { a.sy = 1 - Math.sin(Math.PI * k) * 0.04; });
  }

  *flee(b: Agent, from: Agent, still: () => boolean): Act {
    b.doing = "flee";
    this.emote(b, "!", 0.8);
    let t = 0;
    // runs until caught, or the chaser gives up (or got pulled into something else), 12 s at most
    while (still() && from.doing === "chase" && t < 12) {
      let dir = Math.sign(b.x - from.x || 1);
      // cornered at the edge of the snow: dodge round the chaser and run the other way
      if ((dir < 0 && b.x < FIELD.minX + 4) || (dir > 0 && b.x > FIELD.maxX - 4)) dir = -dir;
      const away = clampToField(b.x + dir * this.r(8, 16), b.y + (b.y > from.y ? 1 : -1) * this.r(2, 5));
      const step = this.walkTo(b, away.x, away.y, { run: true, ignore: from.id, maxTime: 1.2, through: true });
      let r = step.next(0);
      while (!r.done && still()) { const dt = yield; t += dt; r = step.next(dt); }
    }
    b.doing = "free";
    yield* this.settle(b);
  }

  *dance(a: Agent): Act {
    const angle = this.r(-1, 1);
    const spot = clampToField(TREE.x + angle * TREE.side * 1.6, TREE.y - this.r(0.5, 6));
    if (!(yield* this.walkTo(a, spot.x, spot.y))) return;
    a.doing = "dance";
    let t = 0, beat = 0;
    const dur = this.r(6, 14);
    while (t < dur) {
      const dt = yield;
      t += dt;
      const b = Math.floor(t / 0.42);
      // a step on every beat; it turns round only every eight beats (no left-right flicker)
      if (b !== beat) { beat = b; if (b % 8 === 0) a.face = a.face === 1 ? -1 : 1; if (b % 4 === 0) this.emote(a, "♪", 0.9); }
      a.pose = beat % 2 ? "dance_a" : "dance_b";
      const ph = (t % 0.42) / 0.42;
      a.lift = Math.sin(Math.PI * ph) * 0.07;
      a.rot = Math.sin(t * Math.PI / 0.42) * 6;
      a.sy = 1 - Math.sin(Math.PI * ph) * 0.03;
    }
    a.doing = "free";
    yield* this.settle(a);
  }

  *ornament(a: Agent): Act {
    const side = this.rnd() < 0.5 ? -1 : 1;
    const spot = clampToField(TREE.x + side * TREE.side, TREE.y);
    if (!(yield* this.walkTo(a, spot.x, spot.y))) return;
    this.faceTo(a, TREE.x);
    yield* this.hold(a, "reach", this.r(1.6, 2.6), (_k, t) => { a.lift = 0.03 + Math.abs(Math.sin(t * 4)) * 0.02; });
    // a new bauble on the lower branches on its side, where it could reach: the tree fills up as the day goes on
    const by = TREE_ART.foot + this.r(2, 12), hw = treeHalf(by);
    this.baubles.push({ x: TREE_ART.x + side * hw * this.r(0.35, 0.8), y: by, c: Math.floor(this.rnd() * 4), t: this.t });
    if (this.baubles.length > 12) this.baubles.shift();
    this.emote(a, "✦", 1.4);
    yield* this.hop(a, 1);
  }

  /** A house nobody is sleeping in (and nobody is on the way to), or -1. */
  /** a house nobody has booked; given a Mushie, the nearest one to it (no long walk across the village to bed) */
  freeHouse(a?: Agent): number {
    const taken = new Set(this.agents.filter((b) => b.house >= 0).map((b) => b.house));
    const free = HOUSES.map((_h, i) => i).filter((i) => !taken.has(i));
    if (a) free.sort((i, j) => dist(a.x, a.y, HOUSES[i]!.step.x, HOUSES[i]!.step.y) - dist(a.x, a.y, HOUSES[j]!.step.x, HOUSES[j]!.step.y));
    return free.length ? (a ? free[0]! : this.pick(free)) : -1;
  }

  /** Walk to a house's step; waits its turn if someone is on it. */
  *toHouse(a: Agent, h: House): Step<boolean> {
    const near = () => this.agents.some((b) => b !== a && !b.home && dist(b.x, b.y, h.step.x, h.step.y) < 5);
    if (near()) {
      // each waits in its own spot, a few steps back from the door
      yield* this.walkTo(a, h.step.x - (7 + (a.id % 3) * 4) / AX, h.step.y - 1.5 - (a.id % 2) * 2.5);
      let t = 0;
      while (near() && t < 8) { t += yield; a.pose = "look"; a.sy = 1 + Math.sin(t * 2.4) * 0.012; }
    }
    // over the open snow first, then straight up to the step
    yield* this.walkTo(a, h.step.x, h.step.y);
    // someone in the way: one more try, and the caller is told if it still did not get there
    for (let i = 0; i < 2 && dist(a.x, a.y, h.step.x, h.step.y) > 1.5; i++) yield* this.walkTo(a, h.step.x, h.step.y, { free: true });
    return dist(a.x, a.y, h.step.x, h.step.y) <= 1.5;
  }

  /** From wherever it stands off the open snow (on a doorstep) back onto it. */
  *backToField(a: Agent): Step {
    const c = clampToField(a.x, a.y);
    if (dist(a.x, a.y, c.x, c.y) > 0.3) yield* this.walkTo(a, c.x, c.y, { free: true, through: true });
  }

  *carryPresent(a: Agent): Act {
    a.doing = "busy";
    const h = HOUSES[0]!;
    yield* this.toHouse(a, h);
    a.face = 1;
    yield* this.hold(a, "look", 0.6);
    const spot = clampToField(TREE.x + this.r(-0.7, 0.7) * TREE.side, TREE.y);
    yield* this.walkTo(a, spot.x, spot.y, { poses: ["carry", "carry"], speed: 6 });
    this.faceTo(a, TREE.x);
    yield* this.hold(a, "present", 0.9, (k) => { a.lift = -0.02 * Math.sin(Math.PI * k); });
    this.emote(a, "❤", 1.4);
    a.doing = "free";
    yield* this.hop(a, 1);
  }

  /** Walks to a free house and goes in to sleep; comes out on its own later, or when someone knocks. */
  *goHome(a: Agent, at = -1): Act {
    // (at: you put it down right on this doorstep)
    const hi = at >= 0 ? at : this.freeHouse(a);
    if (hi < 0) return;
    const h = HOUSES[hi]!;
    a.house = hi;
    // could not reach the step (someone in the way): no gliding in from across the snow, it does something else
    if (at < 0 && !(yield* this.toHouse(a, h))) { a.house = -1; return; }
    a.doing = "busy";
    // step in (getting smaller as it goes)
    this.faceTo(a, h.door.x);
    yield* this.hold(a, "reach", 0.35);
    let t = 0;
    const inT = 1.1, d0 = Math.max(0.5, dist(a.x, a.y, h.door.x, h.door.y));
    while (t < inT || dist(a.x, a.y, h.door.x, h.door.y) > 0.05) {
      const dt = yield;
      t += dt;
      // the rest of the way to the doorway at a walking pace, from wherever it is now
      const d = dist(a.x, a.y, h.door.x, h.door.y);
      const f = d < 1e-6 ? 1 : Math.min(1, Math.min(d * (dt / Math.max(dt, inT - t)), 4 * dt) / d);
      a.x += (h.door.x - a.x) * f; a.y += (h.door.y - a.y) * f;
      const k = clamp01(1 - dist(a.x, a.y, h.door.x, h.door.y) / d0);
      // fades only as it passes through the doorway
      a.alpha = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      a.pose = Math.floor(t / 0.22) % 2 ? "walk_a" : "walk_b";
      a.lift = Math.abs(Math.sin((t / 0.22) * Math.PI)) * 0.02;
    }
    a.lift = 0;
    a.home = true;
    a.knocked = false;
    a.busySince = this.t;
    t = 0;
    // napping is the sleepy one's job: a long nap; anyone else just a short one
    const nap = JOBS[a.p.name]?.["go home"] ? this.r(25, 50) : this.r(14, 32);
    while (t < nap && !a.knocked) t += yield;
    a.energy = 1;
    if (a.knocked) yield* this.wait(1.1);
    // the door opens and out it comes, sleepy
    a.home = false;
    a.x = h.door.x; a.y = h.door.y;
    a.face = h.step.x < h.door.x ? -1 : 1;
    t = 0;
    while (t < 0.5) { t += yield; a.alpha = clamp01(t / 0.5); a.pose = "look"; }
    // one step out, turn round and push the door shut, then off
    const mid = { x: h.door.x + (h.step.x - h.door.x) * 0.5, y: h.door.y + (h.step.y - h.door.y) * 0.5 };
    yield* this.walkTo(a, mid.x, mid.y, { free: true, speed: 4 });
    this.faceTo(a, h.door.x);
    yield* this.hold(a, "reach", 0.25);
    this.faceTo(a, h.step.x);
    yield* this.walkTo(a, h.step.x - 1, h.step.y - 0.6, { free: true, speed: 5 });
    this.emote(a, "…", 1.2);
    yield* this.hold(a, "stretch", 1.3, (k) => { a.sy = 1 + Math.sin(Math.PI * k) * 0.05; });
    a.house = -1;
    a.doing = "free";
    const woken = a.knocked;
    a.knocked = false;
    if (woken) { this.emote(a, "!", 1); yield* this.hop(a, 1); }
  }

  /** Walks to the house where someone went to sleep and knocks to wake them, then they play. */
  *knock(a: Agent, sleeper: Agent): Act {
    const h = HOUSES[sleeper.house];
    if (!h) return;
    a.doing = "busy";
    yield* this.toHouse(a, h);
    // could not get to the door (or they already came out): never knock from across the snow
    if (!sleeper.home || dist(a.x, a.y, h.step.x, h.step.y) > 3) { a.doing = "free"; return; }
    this.faceTo(a, h.door.x);
    for (let i = 0; i < 3; i++) {
      yield* this.hold(a, "knock", 0.32, (k) => { a.rot = -5 * a.face * Math.sin(Math.PI * k); a.lift = 0.01 * Math.sin(Math.PI * k); });
      yield* this.wait(0.12);
    }
    this.emote(a, "♪", 1.2);
    sleeper.knocked = true;
    this.glow[sleeper.house] = 1;
    yield* this.hold(a, "look", 0.6);
    // wait for them to come out, then step back and wave
    let t = 0;
    while (sleeper.home && t < 6) t += yield;
    yield* this.walkTo(a, h.step.x - 5 / AX * 2, h.step.y - 1.5);
    this.faceTo(a, h.door.x);
    yield* this.hold(a, "wave", 1.2, (_k, tt) => { a.rot = Math.sin(tt * 9) * 4; });
    a.doing = "free";
    if (!sleeper.home && sleeper.house < 0 && this.rnd() < 0.7) yield* this.chase(a, 0, sleeper);
  }
}

/** Poses of someone on the move (not standing in the way). */
const MOVING = new Set(["walk_a", "walk_b", "run_a", "run_b", "sneak", "carry"]);

/** Every pose the world uses (snow-world.tsx has a picture for each). */
export const WORLD_POSES = [
  "look", "walk_a", "walk_b", "run_a", "run_b", "trip", "fallen", "getup", "tumble", "sneak", "shove",
  "windup", "throw", "hit", "duck", "sleep", "stretch", "knock", "dance_a", "dance_b", "cheer", "laugh", "sit", "reach",
  "sad", "pat", "carry", "roll", "cocoa", "wave", "present", "warm", "hop",
  "held_a", "held_b", "cling", "perch", "perch_b", "perch_c", "fish", "float", "peek", "peek_tree", "host",
] as const;

