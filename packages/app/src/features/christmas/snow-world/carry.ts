import { AX, BODY, CHIMNEYS, FIELD, FIRE, HOUSES, LAMP_TOP, MOON, ROOFS, SLEIGH, TALL, TREE, TREE_ART, clampToField, depthFor, depthScale, dist, inTree, roofTop, treeHalf } from "./geometry";
import { ROD_TIP, SPRITES } from "./sprites";
import type { Act, Agent, World } from "./world";

/**
 * Picking a Mushie up and putting it down somewhere (Jason, Dec 19): it dangles from your pointer by
 * the tip of its cap, legs kicking, and where you let go decides what happens: it disappears into the tree
 * and pops out to sit on a bough, sits on a roof and slides off, goes down a chimney, fishes for a star
 * from the moon, floats down under an umbrella... Each of these is a little scene with a beginning and an
 * end, and something moves the whole time (he found the first ones stiff: put somewhere, it just stood there).
 *
 * Heights: "feet" is how high on the painting its feet are (units from the bottom, see geometry.ts). The agent itself stays
 * on the ground below (x, y), so its shadow stays on the snow; lift makes up the difference.
 */
export interface Held {
  /** where your pointer is, and where the tip of its cap has got to */
  x: number; y: number; cx: number; cy: number;
  /** speed of the tip, in units a second */
  vx: number; vy: number;
  /** the swing: degrees a second */
  rv: number;
  t: number;
  /** how often it was shaken to and fro lately */
  shake: number; side: number;
  over: string;
}

type Run<T = void> = Generator<void, T, number>;
/** The tip of the cap is this many body heights above the feet (the dangling picture). */
const HANG = 1.16;
const GRAVITY = 210;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeIn = (k: number) => k * k;
const easeInOut = (k: number) => k * k * (3 - 2 * k);
/** Goes a little past its mark and comes back (something popping up). */
const easeBack = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;

const size = (a: Agent) => BODY * depthScale(a.y);
export const feetOf = (a: Agent) => a.y + a.lift * size(a);
function setFeet(a: Agent, feet: number) { a.lift = Math.max(0, (feet - a.y) / size(a)); }
/** The ground under a spot in the air: a little nearer to you than it looks, up to the back of the snow. */
const groundUnder = (x: number, feet: number) => clampToField(x, feet - 8).y;

export function grab(w: World, a: Agent, x: number, y: number): boolean {
  if (a.home || a.held || a.alpha < 0.9) return false;
  const tip = feetOf(a) + HANG * size(a);
  w.stopEverything(a);
  a.activity = "held"; a.doing = "busy"; a.aloft = true; a.face = 1;
  a.held = { x, y, cx: a.x, cy: tip, vx: 0, vy: 0, rv: 0, t: 0, shake: 0, side: 0, over: "" };
  w.emote(a, "!", 0.9);
  // the others notice: look up at it and reach
  for (const b of w.others(a)) {
    if (b.react || b.listening || b.doing !== "free" || dist(a.x, a.y, b.x, b.y) > 26) continue;
    w.interrupt(b, watch(w, b, a));
  }
  return true;
}

function* watch(w: World, b: Agent, a: Agent): Act {
  yield* w.wait(w.r(0.1, 0.5));
  w.faceTo(b, a.x);
  w.emote(b, "!", 0.9);
  yield* w.hold(b, "reach", w.r(0.9, 1.6), (k, t) => { b.lift = Math.abs(Math.sin(t * 6)) * 0.03 * (1 - k); if (a.held) w.faceTo(b, a.x); });
}

export function carry(a: Agent, x: number, y: number) {
  if (a.held) { a.held.x = x; a.held.y = y; }
}

/** One frame of hanging from your pointer. */
export function dangle(w: World, a: Agent, dt: number) {
  const h = a.held!;
  h.t += dt;
  const k = 1 - Math.exp(-dt * 24), ox = h.cx, oy = h.cy;
  h.cx += (clamp(h.x, 1, 99) - h.cx) * k;
  h.cy += (clamp(h.y, 4, TALL * 1.4) - h.cy) * k;
  const s = Math.min(1, dt * 14);
  h.vx += (((h.cx - ox) * AX) / Math.max(dt, 1e-3) - h.vx) * s;
  h.vy += ((h.cy - oy) / Math.max(dt, 1e-3) - h.vy) * s;
  a.x = h.cx;
  const feet = h.cy - HANG * size(a);
  a.y += (groundUnder(a.x, feet) - a.y) * Math.min(1, dt * 9);
  setFeet(a, h.cy - HANG * size(a));
  // a pendulum: the body trails behind the hand and swings on when it stops
  h.rv += ((clamp(h.vx * 0.5, -62, 62) - a.rot) * 75 - h.rv * 5.5) * dt;
  a.rot = clamp(a.rot + h.rv * dt, -80, 80);
  a.sy = 1 + clamp(h.vy * 0.0012, -0.08, 0.1);
  a.sx = 2 - a.sy;
  a.pose = h.t < 0.45 || Math.floor(h.t / 0.3) % 2 ? "held_a" : "held_b";
  // shaken to and fro: it gets dizzy
  const side = h.vx > 70 ? 1 : h.vx < -70 ? -1 : 0;
  if (side && side !== h.side) { if (h.side) h.shake += 1; h.side = side; }
  h.shake = Math.max(0, h.shake - dt * 0.8);
  if (!a.emote && h.t > 1) w.emote(a, h.shake > 3 ? "✶" : w.pick(["♪", "!", "♫", "❤"]), 1.1);
  // what it is held over answers: the tree twinkles, the lamp flares
  const over = inTree(a.x, feet + size(a) * 0.5) ? "tree" : LAMP_TOP && Math.hypot((a.x - LAMP_TOP.x) * AX, feet - LAMP_TOP.y) < 6 ? "lamp" : "";
  if (over !== h.over) { h.over = over; if (over === "tree") w.treeSparkle = w.t; if (over === "lamp") w.lampFlare = w.t; }
}

/** The house whose doorway this is, if nobody sleeps there. */
function doorAt(x: number, feet: number): number {
  return HOUSES.findIndex((h) => x > h.box.x0 - 1 && x < h.box.x1 + 1 && feet > h.box.y0 - 5 && feet < h.box.y1);
}

/** You let go: it lands wherever it is. */
export function release(w: World, a: Agent) {
  const h = a.held;
  if (!h) return;
  a.held = null;
  const feet = feetOf(a), mid = feet + size(a) * 0.5, dizzy = h.shake > 3;
  const vx = clamp(h.vx, -150, 150), vy = clamp(h.vy, -60, 130), slow = Math.hypot(vx, vy) < 70;
  const door = doorAt(a.x, feet);
  if (door >= 0 && slow && !w.agents.some((b) => b !== a && b.house === door)) {
    // at a door: in it goes for a nap
    const { step } = HOUSES[door]!;
    a.x = step.x; a.y = step.y; a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1; a.aloft = false; a.doing = "free"; a.pose = "look";
    w.start(a, "go home", () => w.goHome(a, door));
    return;
  }
  w.start(a, "dropped", () => drop(w, a, feet, mid, vx, vy, slow, dizzy));
  a.doing = "busy";
}

function* drop(w: World, a: Agent, feet: number, mid: number, vx: number, vy: number, slow: boolean, dizzy: boolean): Act {
  let next: Landing | null = null;
  if (slow) {
    const sl = w.sleigh && sleighAt(w);
    const ch = CHIMNEYS.findIndex((c) => Math.hypot((a.x - c.x) * AX, feet - c.y) < 5);
    // (on a roof: its feet at the ridge or below it, its middle above the eave)
    const roof = ROOFS.findIndex((r) => roofTop(r, a.x) !== null && feet < roofTop(r, a.x)! + 1 && mid > r.eave);
    if (sl && Math.hypot((a.x - sl.x) * AX, mid - sl.y) < 14) { yield* rideSleigh(w, a); }
    // (on the moon: any of it over the moon's face, down to its feet resting on the top)
    else if (Math.hypot((a.x - MOON.x) * AX, mid - MOON.y) < MOON.r + 0.6 * size(a)) next = yield* onMoon(w, a);
    else if (LAMP_TOP && Math.hypot((a.x - LAMP_TOP.x) * AX, feet - LAMP_TOP.y) < 5.5) next = { at: "lamp" };
    else if (ch >= 0) next = { at: "chimney", i: ch };
    else if (inTree(a.x, mid)) next = { at: "tree" };
    else if (roof >= 0) next = { at: "roof", i: roof };
  }
  if (!next) next = yield* fly(w, a, vx, vy);
  // (from the chimney or the top of a roof it may land on something else in turn; never for ever)
  for (let i = 0; i < 4 && next; i++) {
    if (next.at === "tree") next = yield* inTheTree(w, a);
    else if (next.at === "roof") next = yield* sitOnRoof(w, a, next.i!);
    else if (next.at === "chimney") next = yield* intoChimney(w, a, next.i!);
    else if (next.at === "lamp") next = yield* upTheLamp(w, a);
    else { yield* land(w, a, next.speed ?? 0, dizzy); next = null; }
  }
  a.aloft = false; a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1; a.alpha = 1; a.tuck = null; a.behind = false; a.line = null;
  const c = clampToField(a.x, a.y);
  if (dist(a.x, a.y, c.x, c.y) > 0.05) yield* w.backToField(a);
  a.doing = "free";
}

interface Landing { at: "ground" | "tree" | "roof" | "chimney" | "lamp"; i?: number; speed?: number }

/** Holds a pose without coming back down at the end (World.hold is for someone standing on the snow). */
function* stay(a: Agent, pose: string, secs: number, f?: (k: number, t: number) => void): Run {
  a.pose = pose;
  // (where it starts is set together with the picture: never one frame of the new pose in the old place)
  f?.(0, 0);
  let t = 0;
  while (t < secs) { t += yield; f?.(clamp(t / secs, 0, 1), t); }
}

/** Glides from where it is to a spot in the air. */
function* hopTo(a: Agent, x: number, ground: number, feet: number, secs: number, arc = 3): Run {
  const x0 = a.x, y0 = a.y, f0 = feetOf(a), r0 = a.rot;
  let t = 0;
  while (t < secs) {
    t += yield;
    const k = clamp(t / secs, 0, 1), e = easeOut(k);
    a.x = x0 + (x - x0) * e; a.y = y0 + (ground - y0) * e;
    a.rot = r0 * (1 - e);
    setFeet(a, f0 + (feet - f0) * e + Math.sin(Math.PI * k) * arc);
  }
}

/** Through the air: thrown, dropped, or (from high up) down under its umbrella. Says what it came down on. */
function* fly(w: World, a: Agent, vx: number, vy: number): Run<Landing> {
  let feet = feetOf(a), t = 0;
  const high = feet - a.y > 30;
  let spin = clamp(vx * 2.4, -420, 420);
  const tumbling = Math.abs(vx) > 60 || vy > 50;
  a.face = vx < 0 ? -1 : 1;
  if (high && !tumbling) {
    // for a moment it runs on thin air, looks at you, and only then notices
    a.face = 1;
    yield* stay(a, "held_a", 0.32, (_k, tt) => { a.pose = Math.floor(tt / 0.08) % 2 ? "held_a" : "held_b"; a.rot *= 0.8; });
    w.emote(a, "!", 0.7);
  }
  a.pose = tumbling ? "tumble" : high ? "held_a" : "held_b";
  if (!tumbling) spin = 0;
  while (true) {
    const dt = yield;
    t += dt;
    const before = feet;
    vy -= GRAVITY * dt;
    feet += vy * dt;
    a.x += (vx * dt) / AX;
    // off the sides of the village: it bounces back in
    if (a.x < FIELD.minX && vx < 0) { a.x = FIELD.minX; vx *= -0.5; spin *= -0.6; }
    if (a.x > FIELD.maxX && vx > 0) { a.x = FIELD.maxX; vx *= -0.5; spin *= -0.6; }
    a.y += (groundUnder(a.x, feet) - a.y) * Math.min(1, dt * 8);
    a.rot += spin * dt;
    if (!tumbling) a.rot *= Math.max(0, 1 - dt * 8);
    // high enough: out comes the umbrella
    if (vy < -34 && feet - a.y > 24) return yield* umbrella(w, a);
    if (t > 0.08 && inTree(a.x, feet + size(a) * 0.5) && (Math.abs(vx) > 25 || before > TREE_ART.foot + 12)) return { at: "tree" };
    const roof = ROOFS.findIndex((r) => { const top = roofTop(r, a.x); return top !== null && before >= top && feet < top; });
    if (roof >= 0) { setFeet(a, roofTop(ROOFS[roof]!, a.x)!); return { at: "roof", i: roof }; }
    if (feet <= a.y) { a.lift = 0; a.rot = 0; return { at: "ground", speed: -vy }; }
    setFeet(a, feet);
  }
}

/** Down under a red umbrella, swaying, carried a little by the wind (and, from the moon, gently over towards toX). */
function* umbrella(w: World, a: Agent, toX?: number): Run<Landing> {
  let feet = feetOf(a), t = 0, v = 30;
  a.face = 1; a.rot = 0;
  w.puff(a.x, a.y, 0.6, feet - a.y + size(a));
  w.emote(a, "♪", 1.6);
  a.pose = "float";
  while (true) {
    const dt = yield;
    t += dt;
    const before = feet;
    v += (12.5 - v) * Math.min(1, dt * 5);
    feet -= v * dt;
    const open = Math.min(1, t / 0.25);
    a.sx = 0.7 + 0.3 * open; a.sy = 1.12 - 0.12 * open;
    if (toX !== undefined) a.x += (toX - a.x) * Math.min(1, dt * 0.55);
    // (near the snow it steers clear of whoever is standing under it)
    const g0 = groundUnder(a.x, feet);
    if (feet - g0 < 20) {
      const o = w.others(a).find((b) => dist(a.x, g0, b.x, b.y) < 9);
      if (o) a.x += ((a.x >= o.x ? 1 : -1) * 11 * dt) / AX;
    }
    a.x = clamp(a.x + (Math.cos(t * 1.7) * 2.6 + w.wind() * 7) * dt / AX * 2.36, FIELD.minX, FIELD.maxX);
    a.rot = Math.sin(t * 1.7) * 9;
    // (from the moon it is far away at first: it comes nearer, and gets bigger, as it comes down)
    const g = groundUnder(a.x, feet);
    a.y += (g - a.y) * Math.min(1, dt * (toX === undefined ? 4 : 0.8 + 5 * clamp(1 - (feet - g) / 40, 0, 1)));
    const roof = ROOFS.findIndex((r) => { const top = roofTop(r, a.x); return top !== null && before >= top && feet < top; });
    if (roof >= 0) { setFeet(a, roofTop(ROOFS[roof]!, a.x)!); return { at: "roof", i: roof }; }
    if (t > 2 && !a.emote && w.rnd() < dt * 0.5) w.emote(a, w.pick(["♪", "♫", "❤"]), 1.2);
    if (feet <= a.y) { a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1; return { at: "ground", speed: 0 }; }
    setFeet(a, feet);
  }
}

/** Back on the snow: on its feet, flat on its face, on a friend, in the fire... */
function* land(w: World, a: Agent, speed: number, dizzy: boolean): Run {
  a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1;
  if (dist(a.x, a.y, FIRE.x, FIRE.y) < 5.5) { yield* hot(w, a); return; }
  const s = w.snowman;
  if (s && s.stage >= 3 && !s.broken && dist(a.x, a.y, s.x, s.y) < 5) { w.hitSnowman(); speed = Math.max(speed, 80); }
  const b = w.others(a).find((o) => !o.listening && !o.host && dist(a.x, a.y, o.x, o.y) < 4.5);
  if (b) { yield* onAFriend(w, a, b); return; }
  if (speed < 70) {
    // on its feet: squash, spring back, quite pleased
    w.puff(a.x, a.y, 0.9);
    yield* stay(a, "hop", 0.3, (k) => { a.sy = 1 - Math.sin(Math.PI * k) * 0.2; a.sx = 2 - a.sy; });
    a.sx = 1; a.sy = 1;
    if (dizzy) { yield* giddy(w, a); return; }
    w.emote(a, w.pick(["♪", "❤", "✦"]), 1.2);
    yield* w.hold(a, w.pick(["cheer", "laugh"]), 0.8, (k) => { a.lift = Math.sin(Math.PI * k) * 0.07; });
    return;
  }
  // flat on its face, snow everywhere; up again, shakes it off and laughs
  w.puff(a.x, a.y, 1.9); w.puff(a.x, a.y, 1.2, 2);
  w.emote(a, "✶", 1.5);
  yield* stay(a, "fallen", 0.22, (k) => { a.sy = 0.62 + 0.38 * k; a.sx = 1.28 - 0.28 * k; });
  yield* stay(a, "fallen", w.r(0.5, 0.9), (_k, t) => { a.rot = Math.sin(t * 8) * 1.5; });
  yield* w.hold(a, "getup", 0.8, (_k, t) => { a.rot = Math.sin(t * 26) * 4; });
  w.puff(a.x, a.y, 0.8, 4);
  if (dizzy) { yield* giddy(w, a); return; }
  w.emote(a, "♪", 1.1);
  yield* w.laugh(a);
}

/** Shaken too much: it wobbles about in a little circle, then sits down. */
function* giddy(w: World, a: Agent): Run {
  w.emote(a, "✶", 2.2);
  yield* w.hold(a, "look", 2, (k, t) => {
    const r = 1 - k * 0.5;
    a.rot = Math.sin(t * 5) * 13 * r; a.pose = Math.floor(t / 0.25) % 2 ? "walk_a" : "walk_b";
    if (Math.floor(t / 0.5) % 2 !== Math.floor((t - 0.02) / 0.5) % 2) a.face = a.face === 1 ? -1 : 1;
    w.nudgeX(a, Math.cos(t * 4) * 0.035);
  });
  w.puff(a.x, a.y, 0.7);
  yield* w.hold(a, "sit", 1.4, (_k, t) => { a.rot = Math.sin(t * 4) * 4 * (1 - _k); });
  yield* w.laugh(a);
}

function* onAFriend(w: World, a: Agent, b: Agent): Run {
  const away = a.x >= b.x ? 1 : -1;
  w.puff(b.x, b.y, 1.2, size(b) * 0.7);
  w.interrupt(b, (function* (): Act {
    w.emote(b, "!", 0.9);
    yield* w.hold(b, "duck", 0.35, (k) => { b.sy = 1 - Math.sin(Math.PI * k) * 0.35; b.sx = 1 + Math.sin(Math.PI * k) * 0.25; });
    w.faceTo(b, b.x + away);
    yield* w.hold(b, "look", 0.7);
    w.emote(b, "♪", 1.2);
    yield* w.laugh(b);
  })());
  // boing: off its friend's head and down beside it
  const to = clampToField(b.x + (away * 9.5) / AX, b.y - 0.5), x0 = a.x, y0 = a.y, lift0 = 0.7;
  a.pose = "tumble"; a.lift = lift0;
  let t = 0;
  while (t < 0.55) {
    t += yield;
    const k = clamp(t / 0.55, 0, 1);
    a.x = x0 + (to.x - x0) * k; a.y = y0 + (to.y - y0) * k;
    a.lift = lift0 * (1 - k) + Math.sin(Math.PI * k) * 0.7;
    a.rot = away * 360 * k;
  }
  a.lift = 0; a.rot = 0;
  w.puff(a.x, a.y, 1.3);
  yield* stay(a, "fallen", 0.6, (k) => { a.sy = 0.75 + 0.25 * Math.min(1, k * 3); });
  a.aloft = false;
  yield* w.hold(a, "getup", 0.6, (_k, tt) => { a.rot = Math.sin(tt * 8) * 3; });
  w.faceTo(a, b.x);
  w.emote(a, "❤", 1.2);
  yield* w.laugh(a);
}

/** Onto the campfire: up it shoots, runs off and cools down in the snow. */
function* hot(w: World, a: Agent): Run {
  w.fireFlare = w.t;
  w.emote(a, "!", 1);
  const to = clampToField(FIRE.x + 19 / AX, FIRE.y + w.r(-1, 2)), x0 = a.x, y0 = a.y;
  let t = 0;
  a.face = 1;
  while (t < 0.75) {
    t += yield;
    const k = clamp(t / 0.75, 0, 1);
    a.x = x0 + (to.x - x0) * k; a.y = y0 + (to.y - y0) * k;
    a.lift = Math.sin(Math.PI * k) * 1.5;
    a.pose = Math.floor(t / 0.09) % 2 ? "held_a" : "held_b";
  }
  a.lift = 0; a.aloft = false;
  w.puff(a.x, a.y, 1.1);
  const away = clampToField(a.x + 12 / AX, a.y - 1);
  yield* w.walkTo(a, away.x, away.y, { run: true, maxTime: 2 });
  w.puff(a.x, a.y, 1.5); // sits down hard in the cold snow
  w.emote(a, "…", 1.6);
  yield* w.hold(a, "sit", 1.6, (k, tt) => { a.rot = Math.sin(tt * 9) * 3 * (1 - k); a.sy = 0.94 + 0.06 * Math.min(1, k * 4); });
  yield* w.laugh(a);
}

/** Runs f(k, t) every frame for a while: k goes from 0 to 1. */
function* over(secs: number, f: (k: number, t: number) => void): Run {
  f(0, 0);
  let t = 0;
  while (t < secs) { t += yield; f(clamp(t / secs, 0, 1), t); }
}

/**
 * Sitting with its legs over an edge, and never still (Jason, Dec 19: "put somewhere, it just stands there"):
 * the legs swing (three pictures), it breathes, sways, hums, and now and then looks the other way.
 * `also` runs each frame after that, for whatever else is going on (the bough under it springing, a lean).
 */
function* sitSwing(w: World, a: Agent, secs: number, o: { lean?: number; turn?: boolean; also?: (k: number, t: number) => void } = {}): Run {
  const lean = o.lean ?? 0, legs = ["perch_b", "perch", "perch_c", "perch"];
  let t = 0, turnAt = o.turn === false ? Infinity : w.r(0.9, 1.5), hum = w.r(0.3, 0.8), last = -1;
  while (t < secs) {
    t += yield;
    const i = Math.floor(t / 0.27);
    a.pose = legs[i % 4]!;
    // (it turns its head as the legs change over, so the turn does not pop)
    if (i !== last && t > turnAt) { a.face = a.face === 1 ? -1 : 1; turnAt = t + w.r(1.2, 1.9); }
    last = i;
    a.rot = lean + Math.sin(t * 2.3) * 3.5;
    a.sy = 1 + Math.sin(t * 4.6) * 0.018; a.sx = 2 - a.sy;
    if (t > hum) { hum = t + w.r(1.3, 2); if (!a.emote) w.emote(a, w.pick(["♪", "♫"]), 1); }
    o.also?.(clamp(t / secs, 0, 1), t);
  }
}

/** Looking out of something, it bobs down as it turns its head (twice in the time): how far down, 0..1. */
const dipAt = (k: number) => { const n = Math.round(k * 3); return n === 1 || n === 2 ? Math.max(0, 1 - Math.abs(k * 3 - n) * 7) : 0; };

/** Puts a standing picture so that the middle of its body is at (x, y) however it is turned (a slow somersault). */
function centre(a: Agent, x: number, y: number) {
  const q = (a.rot * Math.PI) / 180, half = size(a) * 0.5;
  a.x = x - (Math.sin(q) * half) / AX;
  setFeet(a, y - Math.cos(q) * half);
}

/** The others on the snow notice it up there: they turn to it, point, and wave or cheer. */
function audience(w: World, a: Agent, x: number, chance: number) {
  for (const b of w.others(a)) {
    if (b.react || b.listening || b.host || b.doing !== "free" || w.rnd() > chance) continue;
    w.interrupt(b, (function* (): Act {
      yield* w.wait(w.r(0.1, 0.9));
      w.faceTo(b, x);
      w.emote(b, "!", 0.8);
      yield* w.hold(b, "reach", w.r(0.7, 1.1), (k) => { b.lift = Math.sin(Math.PI * Math.min(1, k * 2)) * 0.04; });
      w.emote(b, "❤", 1.2);
      yield* w.hold(b, w.pick(["wave", "cheer"]), w.r(0.9, 1.3), (k, t) => { b.rot = Math.sin(t * 8) * 2.5 * (1 - k); b.lift = Math.abs(Math.sin(t * 5)) * 0.04 * (1 - k); });
    })());
  }
}

/** A spot on the snow by (x, y) with nobody standing on it: it looks before it jumps. */
function clearSpot(w: World, a: Agent, x: number, y: number, away: number): { x: number; y: number } {
  for (const step of [0, 1, 2, 3, -1.5]) {
    const p = clampToField(x + (away * step * 5) / AX, y);
    if (!w.others(a).some((o) => dist(p.x, p.y, o.x, o.y) < 8)) return p;
  }
  return clampToField(x, y);
}

/** A jump from up there down to a spot on the snow, in one easy arc. */
function* jumpDown(a: Agent, to: { x: number; y: number }, turn: number): Run<Landing> {
  const x0 = a.x, y0 = a.y, f0 = feetOf(a), up = size(a) * 0.22, secs = 0.44 + Math.max(0, f0 - to.y) * 0.014;
  // (the top of the arc comes early: a short rise, a long fall)
  const rise = (k: number) => (k < 0.3 ? up * Math.sin((Math.PI / 2) * (k / 0.3)) : up * (1 - ((k - 0.3) / 0.7) ** 2));
  yield* over(secs, (k) => {
    a.pose = "hop";
    a.x = x0 + (to.x - x0) * (1 - (1 - k) ** 1.6);
    a.y = y0 + (to.y - y0) * easeInOut(k);
    a.rot = turn * 9 * Math.sin(Math.PI * k);
    a.sy = 1 + 0.07 * Math.sin(Math.PI * k); a.sx = 2 - a.sy;
    setFeet(a, a.y + (f0 - y0) * (1 - k * k) + rise(k));
  });
  a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1;
  return { at: "ground", speed: 0 };
}

/**
 * In the Christmas tree (Jason, Dec 19: hugging it like a sticker and sliding down did not look natural).
 * It drops into the boughs and is gone: snow sifts down, the lights twinkle. Its head pops out with a cap of snow,
 * it looks about, climbs out and sits on the bough, which dips and springs back; it swings its legs among the
 * lights for a while and jumps down (from high up: under its umbrella).
 * Put at the very top it sits behind the star first, king of the village, then climbs down the back of the tree.
 */
function* inTheTree(w: World, a: Agent): Run<Landing | null> {
  const { top, foot, x: mid } = TREE_ART, ground = TREE.y;
  const from = feetOf(a);
  a.y = ground;
  const s = size(a);
  setFeet(a, from);
  // how far to the side it can be at a height and still be in the boughs (%)
  const room = (y: number) => Math.max(0, treeHalf(y) - (0.36 * s) / AX);
  const rustle = (x: number, y: number, n = 4) => { w.sift(x, y, y - ground - 1, n); w.glint(x, y + s * 0.3, 2, s * 0.5); };
  let nest: number, side: 1 | -1 = a.x < mid ? -1 : 1, look = w.r(1.1, 1.4), sit = w.r(2.2, 3), inside = 0.24;

  if (from > top - 1.12 * s) {
    // ── by the star: it lands behind the tip, the star in its lap
    const seat = top - 0.09 * s, x0 = a.x, r0 = a.rot;
    yield* over(0.36, (k) => {
      a.pose = "hop";
      a.x = x0 + (mid - x0) * easeOut(k); a.rot = r0 * (1 - k);
      setFeet(a, from + (seat - from) * easeOut(k) + Math.sin(Math.PI * k) * s * 0.28);
      if (k > 0.55) a.behind = true;
    });
    a.behind = true; a.x = mid; a.rot = 0; a.face = 1;
    w.treeSparkle = w.t;
    w.glint(mid, top + s * 0.14, 5, s * 0.3);
    w.sift(mid, top - s * 0.4, top - ground, 4);
    w.emote(a, "✦", 1.5);
    audience(w, a, mid, 0.6);
    // (the tip of the tree gives under it, and sways back)
    const tip = (t: number) => { setFeet(a, seat - s * 0.1 * Math.sin(11 * t) * Math.exp(-3.4 * t)); a.sy *= 1 - 0.15 * Math.sin(13 * t) * Math.exp(-5 * t); a.sx = 2 - a.sy; };
    let twinkle = 0.7;
    yield* sitSwing(w, a, 2.3, { also: (_k, t) => { tip(t); if (t > twinkle) { twinkle = t + 0.6; w.glint(mid, top + s * 0.14, 1, s * 0.35); } } });
    // waves down at everybody
    w.emote(a, "❤", 1.2);
    yield* stay(a, "wave", 1, (k, t) => { a.rot = Math.sin(t * 9) * 3.5 * (1 - k * 0.5); setFeet(a, seat - s * 0.1 + Math.abs(Math.sin(t * 6)) * s * 0.035); a.sx = 1; a.sy = 1; });
    // and climbs down the back of the tree, hand under hand, until the boughs hide it
    a.face = side === 1 ? -1 : 1;
    let at = seat - s * 0.1;
    for (let i = 0; i < 4; i++) {
      const y0 = at, y1 = at - s * 0.42;
      if (i % 2 === 0) rustle(mid, y1 + s * 0.5, 3);
      // (by the last step the tree is wider than it is: gone among the boughs)
      yield* stay(a, "cling", 0.26, (k) => { a.rot = (i % 2 ? 4 : -4) * Math.sin(Math.PI * k); setFeet(a, y0 + (y1 - y0) * easeInOut(k)); if (i === 3) a.alpha = 1 - k * k; });
      at = y1;
      if (i < 3) yield* stay(a, "cling", 0.06, () => setFeet(a, at));
    }
    a.behind = false; a.alpha = 0; a.rot = 0;
    nest = top - 1.8 * s; look = 0.8; sit = w.r(1.3, 1.7); inside = 0.08;
  } else {
    // ── in the middle of the tree: it falls into the boughs feet first and is gone
    nest = clamp(from + 0.1 * s, foot + 0.15 * s, top - 1.35 * s);
    // (the boughs begin just under its feet; held below the lowest ones, it hops up into them first)
    const edge = Math.max(from - 0.05 * s, foot + 0.05 * s), r0 = a.rot, start = Math.max(from, edge + 0.05 * s);
    if (start > from) yield* over(0.14, (k) => { a.pose = "held_b"; setFeet(a, from + (start - from) * easeOut(k)); });
    a.tuck = { y: edge, jag: true };
    let shook = false;
    yield* over(0.3, (k) => {
      a.pose = k < 0.5 ? "held_b" : "held_a";
      a.rot = r0 * (1 - k);
      a.sy = 1 + 0.08 * Math.sin(Math.PI * k); a.sx = 2 - a.sy;
      setFeet(a, start - 1.3 * s * easeIn(k));
      if (k > 0.35 && !shook) { shook = true; w.treeSparkle = w.t; rustle(a.x, edge, 5); }
    });
    a.alpha = 0; a.rot = 0; a.sx = 1; a.sy = 1;
  }

  // ── inside: the boughs shake where it is going, and its head pops out there with a cap of snow
  side = side === 1 ? -1 : 1;
  const x1 = mid + side * Math.min(room(nest + 0.3 * s), w.r(0.3, 0.7) * treeHalf(nest));
  yield* w.wait(inside);
  rustle(x1, nest + s * 0.3, 3);
  yield* w.wait(inside);
  a.x = x1; a.alpha = 1; a.face = side === 1 ? -1 : 1;
  a.tuck = { y: nest + 0.07 * s, jag: true };
  w.sift(x1, nest + s * 0.2, nest - ground, 4);
  w.emote(a, "!", 0.7);
  yield* stay(a, "peek_tree", 0.34, (k) => { setFeet(a, nest - 0.8 * s * (1 - easeBack(k))); a.sy = 1 + 0.1 * Math.sin(Math.PI * k) * (1 - k); a.sx = 2 - a.sy; });
  // looks about: one way, the other (it bobs down as it turns), the lights near it twinkling
  let turned = 0, twinkle = 0.2;
  yield* stay(a, "peek_tree", look, (k, t) => {
    const turn = Math.floor(k * 2.999);
    if (turn !== turned) { turned = turn; a.face = a.face === 1 ? -1 : 1; if (turn === 1) w.emote(a, "♪", 1); }
    setFeet(a, nest + s * (Math.sin(t * 5) * 0.012 - 0.06 * dipAt(k)));
    a.sy = 1 + Math.sin(t * 5) * 0.015; a.sx = 2 - a.sy;
    if (t > twinkle) { twinkle = t + 0.4; w.glint(x1, nest + s * 0.3, 1, s * 0.75); }
  });
  // climbs out onto the bough: down a little, up and out, and sits
  const seat = nest + 0.3 * s;
  yield* stay(a, "peek_tree", 0.13, (k) => { setFeet(a, nest - 0.1 * s * k); a.sy = 1 - 0.08 * k; a.sx = 2 - a.sy; });
  w.sift(x1, nest + s * 0.5, nest - ground, 3);
  // (all of it comes up from where its hidden feet were)
  yield* stay(a, "hop", 0.26, (k) => { setFeet(a, nest - 0.4 * s + (seat + 0.24 * s - nest + 0.4 * s) * easeOut(k)); a.sy = 0.92 + 0.16 * easeOut(k); a.sx = 2 - a.sy; });
  a.tuck = null;
  yield* stay(a, "hop", 0.14, (k) => { setFeet(a, seat + 0.24 * s * (1 - easeIn(k))); a.sy = 1.08 - 0.08 * k; a.sx = 2 - a.sy; });
  a.face = side;
  rustle(x1, seat - s * 0.1, 5);
  // (the bough dips under it and springs back)
  const bough = (t: number) => { setFeet(a, seat - s * 0.16 * Math.sin(11 * t) * Math.exp(-3.2 * t)); a.sy *= 1 - 0.15 * Math.sin(13 * t) * Math.exp(-5 * t); a.sx = 2 - a.sy; };
  twinkle = 0.5;
  yield* sitSwing(w, a, sit, { also: (_k, t) => { bough(t); if (t > twinkle) { twinkle = t + 0.55; w.glint(x1, seat + s * 0.3, 1, s * 0.8); } } });
  // off it goes: a little crouch, and it jumps down (the bough springs back, shedding snow)
  yield* stay(a, "perch", 0.16, (k) => { a.rot = side * 7 * k; a.sy = 1 - 0.13 * k; a.sx = 2 - a.sy; setFeet(a, seat - s * 0.03 * k); });
  w.emote(a, "!", 0.6);
  rustle(x1, seat, 4);
  if (seat - ground > 22) {
    // too high to jump: out and up a little, and the umbrella opens
    const x0 = a.x;
    yield* stay(a, "hop", 0.3, (k) => { a.x = x0 + (side * s * 0.5 * easeOut(k)) / AX; a.rot = side * 7 * (1 - k); a.sy = 1 + 0.08 * Math.sin(Math.PI * k); a.sx = 2 - a.sy; setFeet(a, seat + s * 0.3 * Math.sin((Math.PI / 2) * k)); });
    return yield* umbrella(w, a);
  }
  return yield* jumpDown(a, clearSpot(w, a, x1 + (side * (s * 0.95 + (seat - ground) * 0.3)) / AX, ground - 2, side), side);
}

/** Sits on the roof swinging its legs; the snow under it gives way and it slides off the eave on its bottom. */
function* sitOnRoof(w: World, a: Agent, i: number): Run<Landing | null> {
  const r = ROOFS[i]!;
  const top = roofTop(r, clamp(a.x, r.x0, r.x1))!;
  const from = feetOf(a), y0 = a.y, r0 = a.rot;
  let feet = Math.max(r.eave + 2, Math.min(from, top));
  const onRidge = feet > top - 1.5;
  a.face = w.rnd() < 0.5 ? 1 : -1;
  // plop: down into the snow of the roof, and a soft bounce
  w.puff(a.x, r.ground, 1, feet - r.ground);
  yield* stay(a, "perch", 0.34, (k, t) => {
    a.y = y0 + (r.ground - y0) * easeOut(k); a.rot = r0 * (1 - k);
    setFeet(a, from + (feet - from) * easeOut(Math.min(1, k * 2)));
    a.sy = 1 - 0.2 * Math.sin(13 * t) * Math.exp(-5 * t); a.sx = 2 - a.sy;
  });
  a.y = r.ground; a.rot = 0;
  if (r.lights !== undefined) w.glow[r.lights] = 1;
  audience(w, a, a.x, 0.25);
  yield* sitSwing(w, a, onRidge ? w.r(2, 2.8) : w.r(0.9, 1.4), { also: () => setFeet(a, feet) });
  // the snow under it starts to go: it leans back, slips a little, stops, and then there is no stopping
  w.emote(a, "!", 0.9);
  const lean = Math.sign(r.slide.x) || 1, len = Math.hypot(r.slide.x * AX, r.slide.y);
  const move = (step: number) => { feet += (r.slide.y / len) * step; a.x += (r.slide.x / len) * step; setFeet(a, feet); };
  let went = 0;
  yield* stay(a, "perch", 0.5, (k) => {
    a.rot = lean * 15 * easeOut(k) + Math.sin(k * 40) * 1.5 * (1 - k);
    a.sx = 1; a.sy = 1;
    // (two little slips)
    const to = 0.5 * easeInOut(clamp(k * 3, 0, 1)) + 0.7 * easeInOut(clamp(k * 3 - 1.4, 0, 1));
    move(to - went); went = to;
    a.pose = k > 0.4 && k < 0.62 ? "perch_c" : "perch";
  });
  w.puff(a.x, a.y, 0.8, feet - a.y);
  let v = 5, puffAt = 0, t = 0;
  while (feet > r.eave) {
    const dt = yield;
    t += dt;
    v += 62 * dt;
    move(v * dt);
    // its legs in the air, snow flying up behind it
    a.pose = Math.floor(t / 0.13) % 2 ? "perch_b" : "perch_c";
    a.rot = lean * 16 + Math.sin(t * 30) * 2;
    puffAt -= dt;
    if (puffAt < 0) { puffAt = 0.11; w.puff(a.x - lean * 0.6, a.y, 0.6, feet - a.y); }
  }
  w.emote(a, "!", 0.6);
  // off the eave with the snow it pushed along, arms out
  w.sift(a.x, feet, feet - a.y, 6);
  w.puff(a.x, a.y, 1.2, feet - a.y);
  let vy = -v * 0.35;
  const vx = lean * 16;
  while (feet > a.y) {
    const dt = yield;
    vy -= GRAVITY * dt;
    feet += vy * dt;
    a.x += (vx * dt) / AX;
    a.pose = "held_b"; a.rot += (lean * 40 - a.rot) * Math.min(1, dt * 6);
    setFeet(a, Math.max(a.y, feet));
  }
  return { at: "ground", speed: 90 };
}

/**
 * Down the chimney like Santa: it lands on the rim, looks in, jumps up and goes in feet first with its arms in
 * the air, squeezed thin; its cap sticks for a moment and pops through. Soot. A moment later a sooty face comes up,
 * looks both ways, and it shoots back out like a cork.
 */
function* intoChimney(w: World, a: Agent, i: number): Run<Landing | null> {
  const c = CHIMNEYS[i]!;
  yield* hopTo(a, c.x, c.ground, c.y, 0.3, 4);
  const s = size(a);
  a.face = 1; a.rot = 0;
  w.emote(a, "?", 0.9);
  yield* stay(a, "look", 0.5, (k, t) => { setFeet(a, c.y); a.sy = 1 - 0.16 * Math.sin(13 * t) * Math.exp(-6 * t); a.sx = 2 - a.sy; a.rot = 6 * Math.sin(Math.PI * k) * Math.sin(t * 7); });
  a.rot = 0;
  a.tuck = { y: c.y, jag: false };
  yield* stay(a, "look", 0.13, (k) => { a.sy = 1 - 0.16 * k; a.sx = 1 + 0.12 * k; });
  yield* stay(a, "cheer", 0.24, (k) => { const e = easeOut(k); setFeet(a, c.y + 0.3 * s * e); a.sy = 0.84 + 0.36 * e; a.sx = 1.12 - 0.3 * e; });
  w.emote(a, "!", 0.6);
  const stuck = c.y - 0.5 * s;
  yield* stay(a, "cheer", 0.2, (k) => { setFeet(a, c.y + 0.3 * s + (stuck - c.y - 0.3 * s) * easeIn(k)); a.sx = 0.82 - 0.26 * k; a.sy = 1.2 + 0.06 * k; });
  w.puff(a.x, a.y, 0.9, c.y - a.y);
  // (stuck by its cap: it wriggles, slips a little, wriggles)
  yield* stay(a, "cheer", 0.42, (k, t) => { a.rot = Math.sin(t * 34) * 5 * (1 - k * 0.3); setFeet(a, stuck - 0.08 * s * Math.floor(k * 3)); a.sx = 0.56; a.sy = 1.26 - 0.1 * Math.abs(Math.sin(t * 17)); });
  yield* stay(a, "cheer", 0.12, (k) => { a.rot *= 0.7; setFeet(a, stuck - 0.16 * s - 0.7 * s * easeIn(k)); a.sx = 0.5; a.sy = 1.3; });
  a.alpha = 0; a.rot = 0; a.sx = 1; a.sy = 1;
  w.soot = { i, t: w.t };
  w.puff(a.x, a.y, 1.5, c.y - a.y);
  yield* w.wait(w.r(0.6, 0.9));
  // up it comes again, black with soot
  a.alpha = 1;
  w.soot = { i, t: w.t };
  w.puff(a.x, a.y, 1.6, c.y - a.y);
  const rim = c.y - 0.04 * s;
  yield* stay(a, "peek", 0.32, (k) => { setFeet(a, rim - 0.75 * s * (1 - easeBack(k))); a.sy = 1 + 0.12 * Math.sin(Math.PI * k) * (1 - k); a.sx = 2 - a.sy; });
  w.emote(a, "?", 1);
  let turned = 0;
  yield* stay(a, "peek", 1.25, (k, t) => {
    const turn = Math.floor(k * 2.999);
    if (turn !== turned) { turned = turn; a.face = a.face === 1 ? -1 : 1; if (turn === 2) w.emote(a, "♪", 1); }
    setFeet(a, rim + s * (Math.sin(t * 5) * 0.012 - 0.06 * dipAt(k)));
    a.sy = 1 + Math.sin(t * 5) * 0.015; a.sx = 2 - a.sy;
  });
  a.face = 1;
  // down a little, and out like a cork
  yield* stay(a, "peek", 0.24, (k) => { setFeet(a, rim - 0.2 * s * easeOut(k)); a.sy = 1 - 0.12 * k; a.sx = 2 - a.sy; });
  w.soot = { i, t: w.t };
  yield* stay(a, "hop", 0.1, (k) => { setFeet(a, rim - 0.2 * s + 0.5 * s * k); a.sy = 0.9 + 0.3 * k; a.sx = 2 - a.sy; });
  a.tuck = null; a.sx = 1; a.sy = 1;
  return yield* fly(w, a, 30, 70);
}

/** On top of the street lamp: it wobbles, sits and swings its legs in the light, then goes down the post like a fireman. */
function* upTheLamp(w: World, a: Agent): Run<Landing | null> {
  const lamp = LAMP_TOP!;
  yield* hopTo(a, lamp.x, lamp.ground, lamp.y, 0.28, 2.5);
  const s = size(a);
  w.lampFlare = w.t;
  a.face = 1;
  w.emote(a, "!", 0.8);
  // lands on its feet on that small top and finds its balance, arms out
  yield* stay(a, "hop", 0.8, (_k, t) => { setFeet(a, lamp.y); a.rot = 14 * Math.sin(10 * t) * Math.exp(-2.8 * t); a.sy = 1 - 0.16 * Math.sin(13 * t) * Math.exp(-6 * t); a.sx = 2 - a.sy; });
  a.rot = 0;
  yield* stay(a, "perch", 0.24, (_k, t) => { setFeet(a, lamp.y); a.sy = 1 - 0.14 * Math.sin(13 * t); a.sx = 2 - a.sy; });
  w.lampFlare = w.t;
  w.emote(a, "✦", 1.3);
  audience(w, a, lamp.x, 0.25);
  yield* sitSwing(w, a, w.r(1.9, 2.5), { also: () => setFeet(a, lamp.y) });
  // round to the side of the post, arms about it, and down: fast, then a soft stop at the bottom
  const side = (0.24 * s) / AX, hang = lamp.y - 0.8 * s, x0 = a.x;
  a.face = 1;
  yield* stay(a, "cling", 0.24, (k) => { a.x = x0 - side * easeOut(k); a.rot = -10 * Math.sin(Math.PI * k); a.sx = 1; a.sy = 1; setFeet(a, lamp.y + (hang - lamp.y) * easeInOut(k) + Math.sin(Math.PI * k) * s * 0.12); });
  const far = hang - lamp.ground;
  yield* stay(a, "cling", 0.5 + far * 0.03, (k, t) => {
    a.rot = Math.sin(t * 10) * 2.5 * (1 - k);
    a.sy = 1 + 0.05 * Math.sin(Math.PI * k); a.sx = 2 - a.sy;
    setFeet(a, Math.max(lamp.ground, hang - far * k * k * (2.4 - 1.4 * k)));
  });
  a.y = lamp.ground; a.lift = 0; a.rot = 0; a.sx = 1; a.sy = 1;
  return { at: "ground", speed: 0 };
}

/**
 * On the moon (Jason, Dec 19: "put on the moon it should be something special"). It is far away up there, so it
 * gets small as it floats over, and there is hardly any gravity: "down" is the middle of the moon. It lands on the
 * side it was let go on and goes round the edge in two slow bounces, the first head over heels, ending up sideways
 * on the moon's flank and back again. Then it sits on the shoulder, legs over the side, and fishes: the line goes
 * down into the night, a star bites, up it comes, shining. It lets the star go (a shooting star for everybody
 * below, who were waving), waves, and comes home under its umbrella, growing as it nears.
 * (All of it stays off the very top of the moon: the painting ends just above it.)
 */
function* onMoon(w: World, a: Agent): Run<Landing | null> {
  const R = MOON.r, far = depthFor(0.5), y0 = a.y, from = feetOf(a), x0 = a.x, r0 = a.rot;
  // which side of the moon: -1 = its left (everything below is written for the right side and turned over)
  const side = x0 < MOON.x ? -1 : 1;
  /** a spot on the moon's edge, so many degrees round from its top, and so far above the edge */
  const at = (deg: number, up = 0) => { const q = (side * deg * Math.PI) / 180; return { x: MOON.x + ((R + up) * Math.sin(q)) / AX, y: MOON.y + (R + up) * Math.cos(q) }; };
  const dust = (deg: number, n = 1) => { for (const d of [-9, 9]) { const p = at(deg + d); w.puff(p.x, far, n, p.y - far, true); } };
  const stand = (deg: number, up = 0) => { const p = at(deg, up); a.x = p.x; a.rot = side * deg; setFeet(a, p.y); };
  const s = BODY * 0.5;
  let deg = clamp(Math.abs((Math.atan2((x0 - MOON.x) * AX, from + size(a) * 0.5 - MOON.y) * 180) / Math.PI), 38, 100);
  const first = at(deg);
  // floats over to it, paddling the air, getting smaller
  a.face = side;
  yield* over(0.95, (k, t) => {
    const e = easeInOut(k);
    a.pose = Math.floor(t / 0.22) % 2 ? "held_a" : "held_b";
    a.y = y0 + (far - y0) * e;
    a.x = x0 + (first.x - x0) * e; a.rot = r0 * (1 - e) + side * deg * e * e + Math.sin(t * 3) * 4 * (1 - k);
    setFeet(a, from + (first.y - from) * e + Math.sin(Math.PI * k) * s * 0.2);
  });
  a.y = far;
  dust(deg, 1.1);
  w.emote(a, "?", 0.9);
  yield* stay(a, "look", 0.5, (_k, t) => { stand(deg); a.sy = 1 - 0.2 * Math.sin(7 * t) * Math.exp(-3 * t); a.sx = 2 - a.sy; });
  audience(w, a, MOON.x, 0.7);
  // two slow bounces round the edge to the shoulder; the first one head over heels
  const seatAt = 52, round = deg < 76 ? 104 : 40;
  for (const [to, flip] of [[round, true], [seatAt, false]] as const) {
    const d0 = deg, dir = to > d0 ? 1 : -1, high = s * (flip ? 0.7 : 0.5);
    // down it goes first (the slower the crouch, the lighter it looks when it lets go)
    yield* stay(a, "look", 0.24, (k) => { stand(d0); a.sy = 1 - 0.2 * easeOut(k); a.sx = 2 - a.sy; });
    dust(d0, 0.8);
    w.emote(a, flip ? "♪" : "✦", 1.2);
    yield* stay(a, flip ? "hop" : "cheer", flip ? 1.3 : 1.1, (k) => {
      const e = easeInOut(k), q = d0 + (to - d0) * e, up = 4 * high * k * (1 - k);
      a.sy = 1 + 0.1 * Math.sin(Math.PI * k) * (1 - k); a.sx = 2 - a.sy;
      if (flip) { a.rot = side * (q + dir * 360 * easeInOut(clamp((k - 0.08) / 0.84, 0, 1))); const p = at(q, up + s * 0.5); centre(a, p.x, p.y); }
      else stand(q, up);
    });
    deg = to;
    dust(deg, 1);
    if (flip) yield* stay(a, "look", 0.3, (_k, t) => { stand(deg); a.sy = 1 - 0.2 * Math.sin(8 * t) * Math.exp(-3 * t); a.sx = 2 - a.sy; });
  }
  // sits down on the shoulder, its legs over the side
  const lean = side * seatAt * 0.32, seat = at(seatAt, -s * 0.02);
  const sitHere = () => { a.x = seat.x; setFeet(a, seat.y); };
  a.face = side;
  yield* stay(a, "perch", 0.34, (k, t) => { sitHere(); a.rot = side * seatAt + (lean - side * seatAt) * easeOut(Math.min(1, k * 1.6)); a.sy = 1 - 0.18 * Math.sin(9 * t) * Math.exp(-3 * t); a.sx = 2 - a.sy; });
  yield* sitSwing(w, a, 1.1, { lean, turn: false, also: sitHere });
  // out comes a little rod: the line drops into the night beside the moon
  const line = { len: 0, sway: 0, star: 0 }, short = 0.34;
  a.pose = "fish"; a.rot = lean; sitHere();
  const reach = (rodTip(a).y - (MOON.y - 0.4 * R)) / s;
  a.line = line;
  const breathe = (t: number, more = 0) => { sitHere(); a.rot = lean + side * more + Math.sin(t * 2.1) * 1.5; a.sy = 1 + Math.sin(t * 4.2) * 0.015; a.sx = 2 - a.sy; };
  yield* stay(a, "fish", 0.6, (k, t) => { breathe(t, 7 * Math.sin(Math.PI * Math.min(1, k * 2))); line.len = reach * easeOut(k); line.sway = -side * 20 * Math.exp(-3 * t) * Math.cos(7 * t); });
  w.emote(a, "…", 1.1);
  let twinkled = false;
  yield* stay(a, "fish", 1.15, (k, t) => {
    breathe(t); line.len = reach + 0.03 * Math.sin(t * 3); line.sway = 2.5 * Math.sin(t * 1.7);
    if (k > 0.55 && !twinkled) { twinkled = true; const h = hookAt(a); w.glint(h.x, h.y, 3, s * 0.3); }
  });
  // a bite: the line jerks, the rod dips
  w.emote(a, "!", 0.8);
  yield* stay(a, "fish", 0.5, (k, t) => { breathe(t, 6 * Math.sin(Math.PI * k)); line.star = Math.min(1, k * 4); line.len = reach + 0.1 * Math.abs(Math.sin(t * 19)) * (1 - k); line.sway = 3 * Math.sin(t * 23) * (1 - k); a.sy *= 1 - 0.05 * Math.sin(Math.PI * k); });
  // up it comes: a star, shining
  let trail = 0;
  yield* stay(a, "fish", 0.95, (k, t) => {
    breathe(t, -6 * Math.sin(Math.PI * k) + Math.sin(t * 16) * 1.2); line.len = reach + (short - reach) * easeInOut(k); line.sway = 8 * Math.sin(t * 6) * (1 - k);
    if (t > trail) { trail = t + 0.22; const h = hookAt(a); w.glint(h.x, h.y, 1, s * 0.2); }
  });
  w.emote(a, "✦", 1.4);
  trail = 0.3;
  yield* stay(a, "fish", 0.95, (k, t) => {
    breathe(t); line.len = short; line.sway = 13 * Math.exp(-2 * t) * Math.cos(8 * t);
    setFeet(a, seat.y + Math.abs(Math.sin(t * 7)) * s * 0.04 * (1 - k));
    if (t > trail) { trail = t + 0.4; const h = hookAt(a); w.glint(h.x, h.y, 2, s * 0.4); }
  });
  // and lets it go: a flick of the rod, and it is a shooting star
  let gone = false;
  yield* stay(a, "fish", 0.4, (k, t) => {
    breathe(t, 9 * Math.sin(Math.PI * Math.min(1, k * 1.6))); line.sway = -side * 34 * easeOut(Math.min(1, k * 2.4));
    if (k > 0.4 && !gone) {
      gone = true;
      const h = hookAt(a);
      line.star = 0;
      w.star = { x0: h.x, y0: h.y, x1: h.x + (side * w.r(34, 42)) / AX, y1: h.y + w.r(3, 8), t0: w.t };
      w.nextStar = Math.max(w.nextStar, w.t + 30);
      w.glint(h.x, h.y, 4, s * 0.5);
      for (const b of w.agents) {
        if (b === a || b.home || b.aloft || b.react || b.listening || b.host) continue;
        const up = b.activity === "stargaze" || b.activity === "snowflakes" || b.activity === "campfire";
        if (up || (b.doing === "free" && w.rnd() < 0.7)) w.interrupt(b, w.seeStar(b, true));
      }
    }
  });
  a.line = null;
  // watches it go, waves down at the village, and comes home under its umbrella
  a.face = -side as 1 | -1;
  w.emote(a, "❤", 1.3);
  yield* stay(a, "perch_b", 0.75, (_k, t) => { sitHere(); a.rot = lean + Math.sin(t * 2.1) * 2; a.sy = 1 + Math.sin(t * 4.2) * 0.015; a.sx = 2 - a.sy; });
  a.face = side;
  yield* stay(a, "wave", 0.85, (k, t) => { stand(seatAt, -s * 0.05); a.rot = side * seatAt * 0.6 + Math.sin(t * 9) * 3; a.sx = 1; a.sy = 1 - 0.1 * Math.max(0, (k - 0.8) / 0.2); });
  const off = at(seatAt + 16, s * 0.55), ax = a.x, af = feetOf(a), ar = a.rot;
  yield* stay(a, "hop", 0.45, (k) => { const e = easeOut(k); a.x = ax + (off.x - ax) * e; a.rot = ar * (1 - e); a.sy = 0.9 + 0.2 * Math.sin((Math.PI / 2) * e); a.sx = 2 - a.sy; setFeet(a, af + (off.y - af) * e); });
  // (down to the left of the moon, clear of the roof under it)
  return yield* umbrella(w, a, MOON.x - (2.6 * R) / AX);
}

/** Where the tip of its fishing rod is on the painting (x %, y units), and where the hook hangs from it. */
function rodTip(a: Agent): { x: number; y: number } {
  const sp = SPRITES.fish!, k = size(a) / SPRITES.walk_a!.h, q = (a.rot * Math.PI) / 180;
  const dx = a.face * a.sx * ROD_TIP.x * sp.w * k, dy = a.sy * ROD_TIP.y * sp.h * k;
  return { x: a.x + (dx * Math.cos(q) + dy * Math.sin(q)) / AX, y: feetOf(a) + dy * Math.cos(q) - dx * Math.sin(q) };
}
function hookAt(a: Agent): { x: number; y: number } {
  const tip = rodTip(a), l = a.line;
  if (!l) return tip;
  const q = (l.sway * Math.PI) / 180, len = l.len * size(a);
  return { x: tip.x - (Math.sin(q) * len) / AX, y: tip.y - Math.cos(q) * len };
}

/** Where Santa's sleigh is now. */
export function sleighAt(w: World): { x: number; y: number } {
  const k = (w.t - w.sleigh!.t0) / w.sleigh!.dur, { from, to } = SLEIGH;
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * 2 };
}

/** Hitches a ride on Santa's sleigh, and jumps off before it is gone. */
function* rideSleigh(w: World, a: Agent): Run {
  a.face = 1; a.pose = "cheer";
  w.emote(a, "❤", 1.6);
  while (w.sleigh) {
    yield;
    if (!w.sleigh) break;
    const s = sleighAt(w);
    if (s.x > 90) break;
    a.x += (s.x - 13 / AX - a.x) * 0.3;
    a.y = groundUnder(a.x, 40);
    a.rot = Math.sin(w.t * 6) * 4;
    setFeet(a, s.y + 1);
  }
  a.rot = 0;
}
