// The Unwritten Age, prototype P0: game rules on top of the UWE core.
// Every outcome is decided here. Text lines are built from the engine's own data,
// so the game is fully playable with no AI (DEC-0012).
import { Engine, recurring, schedule } from "../../uwe/src/engine.ts";
import type { Ctx } from "../../uwe/src/engine.ts";
import { Environment, BURNING, FROZEN } from "../../uwe/src/env.ts";
import { addEffect, installEffects, removeEffectsFrom, stat } from "../../uwe/src/effects.ts";
import { Contracts } from "../../uwe/src/contracts.ts";
import type { Contract } from "../../uwe/src/contracts.ts";
import { Space } from "../../uwe/src/space.ts";
import type { Actor, GridMap } from "../../uwe/src/space.ts";
import { oddsPercent, pruneAttempts, resolveCheck, worldDraw, attemptsUsed } from "../../uwe/src/resolve.ts";
import type { CheckResult } from "../../uwe/src/resolve.ts";
import { addEnt, calendar, createWorld, DAY, HOUR, logEvent, MINUTE, SECOND } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { BAND_WORDS, FUELS, MAP_ROWS, NPCS, rankOf, SKILL_NAMES, TERRAINS, THINGS } from "./data.ts";
import { canEnter, drag, handLimit, movables, shoveTiles } from "./motion.ts";
import { changerCut, FARE, installTrade, neighbour, passageDays, PORT_SPREAD, trade, tradeDay, VALE_MAKE, valeEconomy } from "./trade.ts";
import { eventsDay, makeWith } from "./events.ts";
import { BOOKS } from "./carriers.ts";
import { hall, hallYear, newHall, sideWayBar } from "./sunkhall.ts";
import { addPort, MOORING, PORT_MAP, PORT_TOWN, portDay, portHolder } from "./port.ts";
import { installNight } from "./night.ts";
import { leapSummary, leapUntil } from "./leap.ts";
import type { LeapTarget, Routine } from "./leap.ts";
import { addHolt, HOLLIN_GATE, HOLT_GATE, HOLT_MAP, holtDay, WALK_TICKS } from "./holt.ts";
import type { Holt } from "./holt.ts";
import { BUY_AFTER_KEPT, custom, FIT_COST, HAND_START_SKILL, handLearns, handQuality, FIT_HOURS, fitted, HAND_SPOT, HAND_WAGE, LEAVE, newShop, SHOP_ANVIL, SHOP_HEARTH, SHOP_PRICE, SHOP_RENT, shopWeek, wouldHire } from "./shop.ts";
import { bornOf, householdOf } from "./folk.ts";
import type { Shop } from "./shop.ts";
import { becoming, fade, mark, TAGS } from "./self.ts";
import { checkWords, wordsBonus } from "./voice.ts";
import type { Axis } from "./self.ts";
import { FAIR_HOURS, FAIR_PRIZE, festivalOn, judgesPrefer, rivalPiece } from "./festivals.ts";
import { CHAPTERS, originOf, PEOPLE_ATTRS, seededAnswers } from "./origins.ts";
import type { People } from "./origins.ts";
import { priceIn } from "./market.ts";
import type { Movable, Underfoot } from "./motion.ts";
import { GOOD, GOODS, harvestDay, isMarketDay, marketDay, money, newRegion, quote, region, REGION_ID as REGION_ID_ } from "./market.ts";
import { addSow, addWolf, installEncounters, speciesOf, wielded, wornItems } from "./encounter.ts";
import { capacityOf, describe, FORMS, INTENTS, loadOf, makeItem, makeParts, MATERIALS, metalFor, QUALITY, qualityCap, qualityFrom, valueOf, warmthOf, weightOf, GOOD_WEIGHT } from "./items.ts";
import type { Intent, Item } from "./items.ts";
import { bandOf, familyName, feverSeason, healthDay, personDay, newCommunity, promoteFromCrowd, oshenArrive, headPct, sickCourse, signFor, weatherFor, weatherLine } from "./region.ts";
import { scarcity, scarcityIn } from "./market.ts";
import { contradict, heldWrong, learnFact, observe, stageOf, startingFacts } from "./knowledge.ts";
import type { Fact } from "./knowledge.ts";
import { delivered, overdraw, planWorking, REFINE_AFTER, tendency, VERBS, WORK_FORMS } from "./magic.ts";
import type { Overdraw, WorkForm, WorkingPlan, WorkVerb } from "./magic.ts";
import { canFight, harm, testResolve } from "./combat.ts";
import { folkOf } from "./folk.ts";
import { fillOpenOffices, holderOf, newOffices, officeOf, succession } from "./offices.ts";
import { installTheft, refusal } from "./theft.ts";
import { formHouseholds, householdsDay } from "./households.ts";
import { darkAt, leak, pruneLight, setLight, STONE_FLOOR, STONE_GROUND, STORE_CAP } from "./light.ts";
import { decide, fenDay, LEVY, MARKS, newFen, newMoot, raiseMatter } from "./moot.ts";
import type { Speech } from "./moot.ts";
import type { FightState, FightView } from "./encounter.ts";
import type { Fighter } from "./combat.ts";
import { deed, installPeople, personProps, recognised, repute, tutorBonus } from "./people.ts";
import type { Person } from "./people.ts";
import type { LearnDay } from "./character.ts";
import { airOffset, attrMod, bodyPenalty, coldStep, DEFAULT_ATTRS, eat, learn, needsMinute, sleepOwed, slept } from "./character.ts";

export const START_YEAR = 812;
export const START_TICK = 6 * HOUR; // the first morning, at dawn
/** The smithing of the forge's master, for the work they can set a hand (DEC-0074): a town smith, Expert. */
export const SMITH_SKILL = 55;
export const MAP_ID = "hollin-east";

export interface Player extends Actor {
  name: string;
  attrs: Record<string, number>;
  skills: Record<string, number>;
  lu: Record<string, number>;
  learnDay?: LearnDay;
  nourish: number;
  spirits: number;
  mana: number;
  manaCap: number;
  fatigue: number;
  coins: number;
  inv: Record<string, number>;
  /** things owned one by one: form, materials, quality, condition (SYS-ITEMS) */
  items: Item[];
  worn: string[];
  wield: string | null;
  itemSeq: number;
  /** grams of bog iron left over from bars already cut */
  metal?: number;
  /** a piece left half made at the forge */
  unfinished?: Player["activity"];
  /** the workshop the player leases, if any (DEC-0059) */
  shop?: Shop | null;
  /** the day the player last had their spirits lifted by a festival, and last showed at the smiths' table */
  festDay?: number;
  shownDay?: number;
  /** days being lived plainly while the world runs fast (DEC-0064) */
  routine?: Routine | null;
  /** the Chronicler's journal lines, the latest forty */
  diary?: { t: number; text: string }[];
  /** who the player is becoming (DEC-0068, self.ts) */
  traits?: Partial<Record<Axis, number>>;
  named?: Partial<Record<Axis, 1 | -1>>;
  done?: Record<string, number>;
  marked?: { k: string; t: number };
  /** the account given at each year's turn */
  years?: { day: number; lines: string[] }[];
  /** the player's people (DEC-0067): human unless chosen otherwise at the start */
  people?: People;
  swims?: boolean;
  /** the last day an Oshen's skin was soaked */
  soaked?: number;
  cold?: number;
  wet?: number;
  exposed?: number;
  strain?: number;
  /** clean successes with each composed working not yet made a technique */
  tries?: Record<string, number>;
  /** day a healer last tended a sickness */
  tended?: number;
  sickDays?: number;
  /** the keeper who has caught the player out, while the reckoning is open (theft.ts) */
  reckoning?: string | null;
  /** what the character knows, in stages (SYS-KNOW) */
  facts?: Record<string, Fact>;
  /** a sign in the sky last noted, waiting to be borne out */
  sign?: { kind: string; day: number } | null;
  /** the last dawn's weather, for what yesterday evening was like */
  wxk?: string;
  /** a one-use advantage bought by a bargain */
  edge?: { skill: string; add: number } | null;
  /** aboard a barge or in a port downriver or up (DEC-0050) */
  away?: { to: string; since: number } | null;
  activity?: { kind: string; parts: number; done: number; form?: string; intent?: Intent; worst?: number; serial?: number } | null;
  /** a decision the player must take before going on */
  pending?: string | null;
  trialsDone?: number;
  body?: Fighter;
  /** skills held on loan from a future self: practice in them teaches nothing */
  borrowed?: Record<string, boolean>;
  borrowings?: number;
  /** days in a row with nothing eaten */
  starved?: number;
  /** techniques known beyond the Ember Hand */
  tech?: Record<string, boolean>;
  tutor?: { skill: string; bonus: number; until: number } | null;
  debts?: { to: string; amount: number; due: number }[];
  journal?: { topic: string; text: string; from: string; t: number }[];
  fight?: FightState | null;
  alertUntil?: number;
}

export interface Game {
  fightView: (w: World) => FightView | null;
  engine: Engine;
  space: Space;
  env: Environment;
  contracts: Contracts;
}

export function say(w: World, text: string): void {
  logEvent(w, "say", text);
}

export function player(w: World): Player {
  return w.ents.player as Player;
}

export function skillOf(p: Player, name: string): number {
  return stat(p, "skill." + name, p.skills[name] ?? 0);
}

export function manaCap(p: Player): number {
  return stat(p, "cap.mana", p.manaCap);
}

/** Within r tiles of a place on the Hollin map (the places of this file are Hollin's; DEC-0057). */
function near(a: { x: number; y: number; map?: string }, x: number, y: number, r: number = 1): boolean {
  if (a.map !== undefined && a.map !== MAP_ID) return false;
  return Math.abs(a.x - x) <= r && Math.abs(a.y - y) <= r;
}
/** Within r tiles of a tile on the map the actor stands on. */
function reach(a: { x: number; y: number }, x: number, y: number, r: number = 1): boolean {
  return Math.abs(a.x - x) <= r && Math.abs(a.y - y) <= r;
}
/** Next to someone or something, on whatever map both are on. */
function beside(a: { x: number; y: number; map?: string }, b: { x: number; y: number; map?: string }, r: number = 1): boolean {
  return a.map === b.map && Math.abs(a.x - b.x) <= r && Math.abs(a.y - b.y) <= r;
}

export interface CheckSpec {
  skill: string;
  difficulty: number;
  verb: string;
  target: string;
  window: number;
  /** what the player's own words add, judged and bounded (DEC-0065, DEC-0071) */
  add?: number;
}

function baseOf(p: Player, c: CheckSpec): number {
  const edge = p.edge && p.edge.skill === c.skill ? p.edge.add : 0;
  return skillOf(p, c.skill) + attrMod(p, c.skill) + edge + bodyPenalty(p) - c.difficulty + (c.add ?? 0);
}

/** The five percentages shown before the player commits. */
export function odds(w: World, c: CheckSpec): number[] {
  return oddsPercent(baseOf(player(w), c));
}

function check(w: World, p: Player, c: CheckSpec): CheckResult {
  const r = resolveCheck(w, { stream: c.skill, actor: p.id, verb: c.verb, target: c.target, base: baseOf(p, c), window: c.window });
  if (p.edge && p.edge.skill === c.skill) p.edge = null;
  return r;
}

/** Mana price multiplier of kindling heat in a cell: the Law of Tendency. */
export function unlikelihood(m: GridMap, x: number, y: number): { mult: number; why: string } {
  const i = y * m.w + x;
  const e = m.env;
  if (!e) return { mult: 1, why: "dry" };
  if (e.st[i] === FROZEN) return { mult: 6, why: "frozen" };
  if (e.moist[i] >= 35) return { mult: 4, why: "soaked" };
  if (e.moist[i] >= 10) return { mult: 2, why: "damp" };
  return { mult: 1, why: "dry" };
}

export function emberCost(m: GridMap, x: number, y: number): number {
  return 4 * unlikelihood(m, x, y).mult;
}

// ----- composed workings (magic.md): any verb the character's principles reach, in any form -----

/** Whether a combination of parts is a technique the character has, taught or self-made. */
export function knowsWorking(p: Player, key: string): boolean {
  return key === "heat.touch.2" || (key === "wet.touch.2" && !!p.tech?.quench) || !!p.tech?.[key];
}

export interface CastPlan extends WorkingPlan {
  mult: number;
  why: string;
  known: boolean;
  odds: number[];
  over: Overdraw;
  dist: number;
}

/** Everything about a working before it is begun: cost, the ground's part in it, odds, and what overdrawing would take. */
export function castPlan(w: World, verb: WorkVerb, form: WorkForm, n: number, x: number, y: number, storeMana: number = 0): CastPlan {
  const p = player(w);
  const m = w.maps[player(w).map] as GridMap;
  const i = y * m.w + x;
  const e = m.env;
  let water = false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < m.w && yy < m.h && TERRAINS[m.tiles[yy * m.w + xx]].liquid) water = true;
  }
  const com = region(w).com as any;
  const sky = com?.wx.kind;
  const thin = Math.max(Math.abs(x - 27), Math.abs(y - 6)) <= 3 && (com?.ground?.stone ?? STONE_GROUND) < 50;
  const t = tendency(verb, { temp: e ? e.temp[i] : m.ambient, moist: e ? e.moist[i] : 0, frozen: !!e && e.st[i] === FROZEN, rain: com?.wx.rain ?? 0, water, dark: darkAt(w, m, x, y), dull: ["cloud", "fog", "rain", "snow", "storm"].includes(sky), thin });
  const dist = Math.max(Math.abs(p.x - x), Math.abs(p.y - y));
  const skill = skillOf(p, VERBS[verb].principle);
  const plan = planWorking(verb, form, n, dist, skill, knowsWorking(p, `${verb}.${form}.${n}`), t.mult);
  const spec: CheckSpec = { skill: VERBS[verb].principle, difficulty: plan.difficulty, verb: "cast", target: `${plan.key}@${i}`, window: 0 };
  return { ...plan, mult: t.mult, why: t.why, known: knowsWorking(p, plan.key), odds: odds(w, spec), over: overdraw(p.mana + storeMana, plan.cost, p.strain ?? 0), dist };
}

/** Put the housed households' people on the map (SYS-SIM §3, promotion). */
function addFolk(w: World): void {
  const com = (w.regions[REGION_ID_] as any).com;
  folkOf(w, com, Math.floor(w.core.now / DAY)).forEach((f, i) => {
    const id = "f" + f.hh.slice(1) + "_" + f.serial;
    addEnt(w, "npc", { map: MAP_ID, ...f, goal: "", ...personProps(w, id) }, id);
    schedule(w, w.core.now + 10 + i, "npc.start", id);
  });
}

/**
 * Once a year the town's faces change (DEC-0056): children old enough to be out, and people of
 * households newly in a house, come onto the map; the long dead leave it. Without this the folk
 * placed at the start would be the only folk the map ever had, and when the last of them died no
 * one would be left to take up an office.
 */
function refreshFolk(w: World, day: number): void {
  const com = (w.regions[REGION_ID_] as any).com;
  if (!com) return;
  const keep = new Set<string>();
  folkOf(w, com, day).forEach((f, i) => {
    const id = "f" + f.hh.slice(1) + "_" + f.serial;
    keep.add(id);
    const e = w.ents[id] as any;
    if (!e) {
      addEnt(w, "npc", { map: MAP_ID, ...f, goal: "", ...personProps(w, id) }, id);
      schedule(w, w.core.now + 10 + i, "npc.start", id);
    } else if (!e.dead && !e.office) e.sched = f.sched; // a household that moved house goes home to the new one
  });
  // The dead are forgotten by the map a year on, unless they meant something to the player.
  for (const id of Object.keys(w.ents)) {
    const e = w.ents[id] as any;
    if (e.kind === "npc" && e.dead && e.hh !== undefined && !keep.has(id) && !(e.rel?.fam > 0)) delete w.ents[id];
  }
}

/** Bring a world saved by an earlier build up to this one. Changes nothing in a current save. */
function addThing(w: World, t: (typeof THINGS)[number]): void {
  const extra = t.mass ? { mass: t.mass, ...(t.rolls ? { rolls: true } : {}), ...(t.floats ? { floats: true } : {}) } : {};
  addEnt(w, "thing", { map: MAP_ID, x: t.x, y: t.y, name: t.name, type: t.kind, glyph: t.glyph, solid: t.solid ?? false, ...extra }, t.id);
}

/** What a movable thing would rest on at this tile (DEC-0048). */
export function underfoot(w: World, x: number, y: number): Underfoot {
  const m = w.maps[MAP_ID] as GridMap;
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return { name: "edge", liquid: false, wall: true, frozen: false };
  const i = y * m.w + x;
  const t = TERRAINS[m.tiles[i]];
  return { name: t.name, liquid: !!t.liquid, wall: t.cost === 0 && !t.liquid, frozen: !!m.env && m.env.st[i] === FROZEN };
}

export function upgrade(w: World): World {
  const p = w.ents.player as Player | undefined;
  for (const t of THINGS) if (t.mass && !w.ents[t.id]) addThing(w, t);
  if (p && !p.items) {
    p.items = [makeItem("i1", "hedge-knife", 2, undefined, 80), makeItem("i2", "shirt", 2, undefined, 70), makeItem("i3", "hose", 2, undefined, 70), makeItem("i4", "shoes", 2, undefined, 70)];
    p.worn = ["i2", "i3", "i4"];
    p.wield = "i1";
    p.itemSeq = 4;
    for (const k of Object.keys(ITEM_GOODS)) {
      for (let n = p.inv[k] ?? 0; n > 0; n--) p.items.push(makeItem("i" + ++p.itemSeq, ITEM_GOODS[k]));
      delete p.inv[k];
    }
  }
  if (p && !p.facts) p.facts = startingFacts(w.core.now);
  if (p && p.learnDay && p.learnDay.since === undefined) p.learnDay = { day: Math.floor(w.core.now / DAY), total: 0, by: {}, since: w.core.now, slept: 0 };
  const r = w.regions[REGION_ID_] as any;
  if (r && r.com && !r.com.offices) r.com.offices = newOffices();
  if (r && r.com && r.com.offices && (!r.com.offices.stall || !r.com.offices.reeve)) {
    r.com.offices.stall = r.com.offices.stall ?? newOffices().stall;
    r.com.offices.reeve = r.com.offices.reeve ?? newOffices().reeve;
    fillOpenOffices(w, Math.floor(w.core.now / DAY));
  }
  if (r && r.com && !r.com.fen) {
    r.com.fen = newFen();
    r.com.moot = newMoot();
  }
  if (r && !r.com) {
    r.com = newCommunity(w, REGION_ID_);
    r.com.offices = newOffices();
    schedule(w, (Math.floor(w.core.now / DAY) + 1) * DAY + 6 * HOUR, "dawn", "world");
    for (const n of NPCS) if (w.ents[n.id] && (w.ents[n.id] as any).born === undefined) (w.ents[n.id] as any).born = -(n.age * 360 + worldDraw(w, 360, "born", n.id));
  }
  if (r) installTrade(w, Math.floor(w.core.now / DAY));
  if (r?.com && !r.com.hall) r.com.hall = newHall(w);
  // The Sallowmouth quay (DEC-0057): a traveller who was in port in an older save stands on it.
  if (p && !w.maps[PORT_MAP]) {
    const ids = addPort(w, addEnt as any, Math.floor(w.core.now / DAY), (id) => personProps(w, id), TERRAINS);
    ids.forEach((id, i) => schedule(w, w.core.now + 20 + i, "npc.start", id));
    if (p.pending === "port" && p.away?.to === PORT_TOWN) {
      p.pending = null;
      p.map = PORT_MAP;
      [p.x, p.y] = MOORING;
    }
  }
  // The Holt (DEC-0062): an older world gains the wood and its wolf.
  if (p && !w.maps[HOLT_MAP] && r) (r as any).holt = addHolt(w, addEnt as any, addWolf as any, TERRAINS);
  return w;
}

/** An item of this form that is neither worn nor in the hand: the one a dealer would be offered. */
export function spareItem(p: Player, form: string): Item | undefined {
  return p.items.find((i) => i.form === form && i.id !== p.wield && !p.worn.includes(i.id) && i.cond > 0);
}

/** What the dealers give: the day's price, scaled for an item by its quality and wear. */
export function sellPrice(w: World, good: string): number {
  const q = quote(w, good, Math.floor(w.core.now / DAY)).sell;
  if (!ITEM_GOODS[good]) return q;
  const it = spareItem(player(w), ITEM_GOODS[good]);
  return it ? Math.floor((q * valueOf(it)) / valueOf(makeItem("x", it.form))) : q;
}

/** Market goods that are items rather than counted stock. */
export const ITEM_GOODS: Record<string, string> = { knife: "knife", cloak: "cloak", store: "phial" };
/** What the forge costs a journeyman to use: two coppers the hour, for the fire, the charcoal and the tools. */
export function forgeFee(parts: number): number {
  return Math.ceil(parts / 3);
}
export const BAR_GRAMS = 2000;

export function makeSpec(form: string, intent: Intent, serial: number, op: number): CheckSpec {
  const mk = FORMS[form].make!;
  return { skill: mk.skill, difficulty: mk.difficulty + INTENTS[intent].difficulty, verb: "make", target: `${form}#${serial}.${op}`, window: 0 };
}

/** What a piece will take before work begins: time, money, and the best it can come out. */
export function makePlan(w: World, form: string, intent: Intent): { parts: number; fee: number; metal: number; metalCost: number; usesBar: boolean; cap: number; odds: number[] } {
  const p = player(w);
  const parts = makeParts(form, intent);
  const need = Math.max(0, metalFor(form) - (p.metal ?? 0));
  const usesBar = need > 0 && (p.inv.iron ?? 0) > 0;
  const metalCost = need > 0 && !usesBar ? Math.ceil((need * quote(w, "iron", Math.floor(w.core.now / DAY)).buy) / BAR_GRAMS) : 0;
  const own = (w.regions[REGION_ID_] as any)?.com?.offices?.smith?.holder === "player" || atOwnShop(p);
  return { parts, fee: own ? 0 : forgeFee(parts), metal: metalFor(form), metalCost, usesBar, cap: qualityCap(skillOf(p, FORMS[form].make!.skill), intent), odds: odds(w, makeSpec(form, intent, p.itemSeq, 1)) };
}

/** Standing at the anvil of a fitted workshop of one's own (DEC-0059). */
export function atOwnShop(p: Player): boolean {
  return fitted(p.shop) && p.map === MAP_ID && Math.abs(p.x - SHOP_ANVIL[0]) <= 1 && Math.abs(p.y - SHOP_ANVIL[1]) <= 1;
}

/** Forms the player can make at a forge. */
export const FORGE_FORMS = ["knife", "hedge-knife", "hammer", "sickle", "spear", "hatchet", "short-sword"];

export function createGame(): Game {
  const engine = new Engine();
  const space = new Space(engine, TERRAINS);
  const env = new Environment(engine, space, FUELS);
  const contracts = new Contracts(engine);
  installEffects(engine);
  const map = (w: World) => w.maps[MAP_ID] as GridMap;
  /** The map the player is on. */
  const here = (w: World) => w.maps[player(w).map] as GridMap;
  let theft: ReturnType<typeof installTheft> | null = null;
  let night: ReturnType<typeof installNight> | null = null;
  const enc = installEncounters(engine, space, MAP_ID, (w, id, how) => {
    // What the fight says of the player (DEC-0068), then who else it concerns.
    const foe = w.ents[id] as any;
    mark(w, player(w) as any, "fight:" + how, (t) => say(w, t));
    if (how === "foe-dead" && foe?.kind === "beast" && foe.foe) mark(w, player(w) as any, "slew:" + foe.foe);
    void (night?.fightEnded(w, id, how) || theft?.fightEnded(w, id, how));
  }, (w, id) => ((w.ents[id] as any)?.intruding ? null : theft?.intervene(w, id) ?? null));
  const folk = installPeople(engine, space);
  /** Whoever keeps the forge now, if not the player. */
  const smith = (w: World) => holderOf(w, "smith");
  const ownForge = (w: World) => officeOf(w, "smith")?.holder === "player";
  /** Why the forge cannot be used, if it cannot. */
  const forgeShut = (w: World): string | null => {
    if (ownForge(w)) return null;
    const s = smith(w);
    return !s ? "the-forge-is-shut" : s.sick ? "the-smith-is-ill-and-the-forge-is-cold" : null;
  };
  /** The smith's short name, for the forge's lines. */
  const sn = (w: World) => (smith(w)?.name ?? "The smith").split(" ")[0];
  const credit = (w: World, kind: string) => {
    const s = smith(w);
    if (s) deed(w, s, kind);
  };
  space.onEnter = (w, a, ctx) => {
    if (a.kind === "player") enc.onPlayerMoved(w, a as any, ctx);
  };

  // ----- people -----
  space.onReady = (w, a, ctx) => {
    if (a.kind === "player") return playerReady(w, a as Player, ctx);
    if (a.kind !== "npc") return;
    if (a.dead) return; // the dead keep no schedule
    if (a.held) return space.begin(w, a, "idle", MINUTE); // in the middle of a reckoning or a fight
    const def = NPCS.find((n) => n.id === a.id);
    const n = ((a.n as number) ?? 0) + 1;
    a.n = n;
    const sched = (a.sched as Record<string, [number, number]> | undefined) ?? def?.schedule;
    const jitter = (span: number) => worldDraw(w, span, "idle", a.id, n);
    // Once where they mean to be, people have nothing to decide until the part of the day changes.
    const settle = () => {
      let h = Math.floor((w.core.now % DAY) / HOUR);
      const slot = calendar(w.core.now).slot;
      let hours = 0;
      do {
        h = (h + 1) % 24;
        hours++;
      } while (calendar(h * HOUR).slot === slot && hours < 24);
      space.begin(w, a, "idle", hours * HOUR - (w.core.now % HOUR) + jitter(20 * MINUTE));
    };
    if (!sched) return settle();
    let [tx, ty] = sched[a.sick ? "night" : calendar(w.core.now).slot]; // the sick keep to their beds
    // Grown folk go to the green for the moot, from an hour before it sits until it rises (DEC-0047).
    const sits = region(w).com?.moot?.sits;
    // On a fair day the town is at the green and the market through the fair's hours (DEC-0060).
    const fest = festivalOn(Math.floor(w.core.now / DAY));
    const hour = Math.floor((w.core.now % DAY) / HOUR);
    // Age from the person's own record, or their household's (DEC-0066); unknown counts as grown.
    const born0 = bornOf(region(w).com, a as any);
    const ageDays = born0 === undefined ? 99 * 360 : Math.floor(w.core.now / DAY) - born0;
    if (fest && a.map === MAP_ID && !a.sick && !(a as any).office && (fest.brings ? hour >= FAIR_HOURS[0] && hour < FAIR_HOURS[1] : hour >= 11 && hour < 13) && ageDays >= 6 * 360) [tx, ty] = greenSpot(w, a.id as string);
    // A hand hired at the workshop works there through the day (DEC-0066).
    const slotNow = calendar(w.core.now).slot;
    if ((a as any).hired && a.map === MAP_ID && !a.sick && (slotNow === "morning" || slotNow === "midday" || slotNow === "afternoon")) [tx, ty] = HAND_SPOT;
    if (sits && a.map === MAP_ID && !a.sick && w.core.now >= sits - HOUR && w.core.now < sits + HOUR && ageDays >= 14 * 360) [tx, ty] = greenSpot(w, a.id as string);
    a.waiting = false;
    if (a.x === tx && a.y === ty) {
      a.waits = 0;
      return settle();
    }
    const path = space.findPath(w, a.map, a.x, a.y, tx, ty);
    if (path && path.length) {
      const c = path[0];
      const m = w.maps[a.map] as GridMap;
      const dx = (c % m.w) - a.x, dy = Math.floor(c / m.w) - a.y;
      // Two people waiting on each other in a doorway squeeze past: they change places.
      const o = space.occupant(w, a.map, a.x + dx, a.y + dy) as any;
      if (o && o.kind === "npc" && o.waiting && !o.dead) {
        [o.x, o.y, a.x, a.y] = [a.x, a.y, o.x, o.y];
        o.waiting = false;
        a.waiting = false;
        a.path = path.slice(1);
        return space.next(w, a, ctx);
      }
      if (space.canStep(w, a, dx, dy) === null) {
        a.waiting = false;
        a.path = path;
        return space.next(w, a, ctx);
      }
      // Someone is standing on the very spot: beside it will do.
      if (path.length === 1) return settle();
    }
    // The way is shut or crowded for now: wait a little and look again.
    a.path = [];
    // Twice turned back and the place is full: stay where you are until the day moves on.
    a.waits = ((a.waits as number) ?? 0) + 1;
    if ((a.waits as number) > 2) {
      a.waits = 0;
      a.waiting = false;
      return settle();
    }
    a.waiting = true;
    space.begin(w, a, "idle", 3 * MINUTE + jitter(3 * MINUTE));
  };
  engine.on("npc.start", (w, id: string, ctx) => space.next(w, w.ents[id] as Actor, ctx));

  // ----- activities: work and rest are sequences of timed parts (DEC-0008) -----
  function playerReady(w: World, p: Player, ctx: Ctx): void {
    const act = p.activity;
    if (!act) return;
    act.done++;
    if (act.kind === "work") {
      p.coins += 1;
      p.fatigue = Math.min(100, p.fatigue + 3);
      // Three ten-minute parts set by the master to suit the hand, under his eye (teacher +35); a master
      // can set work no harder than their own, so past them the shifts teach less and less (DEC-0074).
      const master = (smith(w) as any)?.smithing ?? SMITH_SKILL;
      for (let i = 0; i < 3; i++) learn(w, p, "smithing", { difficulty: Math.min((p.skills.smithing ?? 0) + 5, master), bonus: 35, certain: !!p.borrowed?.smithing });
      say(w, `Half an hour at the bellows and the anvil. ${sn(w)} drops a copper in your palm. (${act.done}/${act.parts})`);
      const day = Math.floor(w.core.now / DAY);
      // A seam once sewn holds for weeks; until it is, the old leather goes on most days (DEC-0064).
      if (act.done === 2 && day >= ((region(w).com as any)?.bellowsSound ?? 0) && worldDraw(w, 100, "bellows", day) < 60 && attemptsUsed(w, { actor: p.id, verb: "patch", target: "bellows", window: DAY }) === 0) {
        p.pending = "bellows";
        say(w, "The bellows wheeze and go slack: the old leather has split along the seam.");
        return ctx.halt("choice", { kind: "bellows" });
      }
      if (p.fatigue >= 90) {
        p.activity = null;
        say(w, `Your arms are shaking. ${sn(w)} sends you off before you spoil the work.`);
        return ctx.halt("activity-ended");
      }
    } else if (act.kind === "make") {
      const form = FORMS[act.form!];
      const spec = makeSpec(act.form!, act.intent!, act.serial!, 0);
      p.fatigue = Math.min(100, p.fatigue + 1);
      learn(w, p, form.make!.skill, { difficulty: spec.difficulty, certain: !!p.borrowed?.[form.make!.skill] });
      // Two operations decide the piece: the forging at the half, the quench and finish at the end.
      const op = act.done === Math.ceil(act.parts / 2) ? 1 : act.done >= act.parts ? 2 : 0;
      if (op) {
        const s2 = makeSpec(act.form!, act.intent!, act.serial!, op);
        if (op === 2 && p.tech?.quench && p.mana >= 3) {
          p.mana -= 3;
          s2.difficulty -= 5;
          say(w, "You draw the heat out of the piece evenly with the Quenching Palm.");
        }
        const r = check(w, p, s2);
        const what = op === 1 ? "The forging" : "The quench and the finish";
        if (r.band === 0) {
          p.activity = null;
          p.metal = (p.metal ?? 0) + Math.floor(metalFor(act.form!) / 2);
          p.fatigue = Math.min(100, p.fatigue + 5);
          say(w, `${what}: disaster. ${op === 1 ? "The iron burns in the fire and crumbles under the hammer" : "The piece cracks in the water"}. Half the metal can be used again.`);
          return ctx.halt("activity-ended");
        }
        act.worst = Math.min(act.worst ?? 4, r.band);
        say(w, `${what}: ${BAND_WORDS[r.band].toLowerCase()}.`);
      }
      if (act.done >= act.parts) {
        p.activity = null;
        const q = qualityFrom(act.worst ?? 2, qualityCap(skillOf(p, form.make!.skill), act.intent!));
        const it = makeItem("i" + ++p.itemSeq, act.form!, q, undefined, 100, "you");
        p.items.push(it);
        say(w, `It is done: a ${QUALITY[q]} ${form.name}, your own work.`);
        observe(w, p, "method.forging", "piece" + p.itemSeq, 3, "tested");
        observe(w, p, "mat." + it.mats[0], "piece" + p.itemSeq, 3, "tested");
        if (q >= 3) credit(w, "good-piece");
        return ctx.halt("activity-ended");
      }
      // Long pieces are the work of days: when the arms or the daylight give out, the piece waits on the anvil.
      const night = calendar(w.core.now).slot === "night";
      if (p.fatigue >= 90 || night) {
        p.unfinished = act;
        p.activity = null;
        say(w, `${night ? `${ownForge(w) ? "You bank" : sn(w) + " banks"} the fire for the night` : "Your arms give out"}. You set the half-made ${form.name} aside (${act.done} of ${act.parts} parts done).`);
        return ctx.halt("activity-ended");
      }
      return void space.begin(w, p, "make", 10 * MINUTE);
    } else if (act.kind === "rest") {
      const bed = near(p, 7, 18, 1);
      p.fatigue = Math.max(0, p.fatigue - (bed ? 6 : 3));
      // Sleep, not the calendar, ends the character's learning day.
      if (slept(w, p, 30)) say(w, "You have slept properly. Your head is clear for new work.");
      if (!((p.strain ?? 0) > 0)) p.mana = Math.min(manaCap(p), p.mana + 3);
      if (p.fatigue === 0 && p.mana >= manaCap(p) && !sleepOwed(w, p)) {
        p.activity = null;
        say(w, "You are rested.");
        return ctx.halt("activity-ended");
      }
    }
    if (act.done >= act.parts) {
      p.activity = null;
      if (act.kind === "work") credit(w, "worked-shift");
      say(w, act.kind === "work" ? "The shift is done." : "You get up.");
      return ctx.halt("activity-ended");
    }
    space.begin(w, p, act.kind, 30 * MINUTE);
  }

  const free = (w: World): string | null => {
    const p = player(w);
    return p.pending ? "decide-first" : p.act && p.act.k !== "move" ? "busy" : null;
  };
  theft = installTheft(engine, space, { player: (w) => player(w) as any, free, begin: enc.begin });
  night = installNight(engine, space, { player: (w) => player(w) as any, mapId: MAP_ID, begin: enc.begin });

  engine.command("work", {
    validate: (w) => free(w) ?? (!near(player(w), 14, 3, 1) ? "not-at-forge" : ownForge(w) ? "you-are-the-master-here" : forgeShut(w) ?? (calendar(w.core.now).slot === "night" ? "forge-is-cold" : player(w).fatigue >= 90 ? "too-tired" : null)),
    apply: (w) => {
      const p = player(w);
      p.path = [];
      p.activity = { kind: "work", parts: 4, done: 0 };
      say(w, "You tie on the leather apron and take the bellows.");
      space.begin(w, p, "work", 30 * MINUTE);
    },
  });
  // ----- the leap (DEC-0064): days lived plainly, stopping for anything that matters -----
  engine.command("leap", {
    validate: (w, c) => {
      const p = player(w);
      if (c.stop) return p.routine ? null : "not-leaping";
      if (!["week", "market", "festival", "season"].includes(c.to)) return "no-such-span";
      if (c.work !== undefined && !["forge", "forage", "shop"].includes(c.work)) return "no-such-work";
      if (c.work === "shop" && !fitted(p.shop)) return "no-workshop";
      if (p.map !== MAP_ID || p.away) return "only-at-home";
      if (p.fight || (p.body && p.body.bleeding > 0)) return "not-now";
      return free(w);
    },
    apply: (w, c) => {
      const p = player(w);
      if (c.stop) {
        say(w, `You stop living by the day's habit. ${leapSummary(p.routine!, w.core.now, p, region(w).com?.chron ?? [])}`);
        p.routine = null;
        return;
      }
      const u = leapUntil(w.core.now, c.to as LeapTarget);
      p.path = [];
      const work = (c.work ?? "forge") as "forge" | "forage" | "shop";
      p.routine = { from: w.core.now, until: u.t, label: u.label, next: w.core.now + 1, coins: p.coins, skills: { ...p.skills }, chron: region(w).com?.chron.length ?? 0, work };
      const what = work === "forage" ? "the reeds by day" : work === "shop" ? "your own anvil by day" : "the forge if there is work";
      say(w, `You settle into the plain round of days until ${u.label}: ${what}, bread when it runs low, the cot at night.`);
      schedule(w, w.core.now + 1, "routine.step", "player");
    },
  });
  /** The nearest tile of a terrain on the home map, by straight-line steps; null if none. */
  const nearestTerrain = (w: World, x: number, y: number, name: string): [number, number] | null => {
    const m = w.maps[MAP_ID] as any;
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let ty = 0; ty < m.h; ty++)
      for (let tx = 0; tx < m.w; tx++) {
        if (TERRAINS[m.tiles[ty * m.w + tx]].name !== name) continue;
        const d = Math.max(Math.abs(tx - x), Math.abs(ty - y));
        if (d < bd) [bd, best] = [d, [tx, ty]];
      }
    return best;
  };
  engine.on("routine.step", (w, _id, ctx) => {
    const p = player(w);
    const r = p.routine;
    if (!r || r.next !== w.core.now) return;
    const again = (dt: number) => {
      r.next = w.core.now + dt;
      schedule(w, r.next, "routine.step", "player");
    };
    // Anything that needs the player ends it at once; the interface stops on the halt that came with it.
    if (p.pending || p.fight || p.map !== MAP_ID) return void (p.routine = null);
    if (p.act && p.act.k !== "move") return again(5 * MINUTE);
    if (p.act || p.path?.length) return again(MINUTE);
    if (w.core.now >= r.until) {
      p.routine = null;
      say(w, `It is ${r.label}. ${leapSummary(r, w.core.now, p, region(w).com?.chron ?? [])}`);
      return void ctx.halt("leap-done");
    }
    const hour = Math.floor((w.core.now % DAY) / HOUR);
    const day = Math.floor(w.core.now / DAY);
    const food = GOODS.find((g) => g.food && (p.inv[g.id] ?? 0) > 0);
    const go = (x: number, y: number) => {
      engine.exec(w, { type: "go", actor: "player", x, y });
      again(MINUTE);
    };
    if (p.nourish < 35 && food) {
      engine.exec(w, { type: "eat", what: food.id });
      return again(MINUTE);
    }
    // Ill, the plain round is bed, warmth and food: no work, by day or night (DEC-0074).
    if (hour >= 21 || hour < 6 || p.sick) {
      if (!near(p, 7, 18, 1)) return go(7, 18);
      // Rested already: lie awake till the light, without getting up and down all night.
      if (p.fatigue === 0 && p.mana >= manaCap(p) && !sleepOwed(w, p)) space.begin(w, p, "wait", 30 * MINUTE);
      else engine.exec(w, { type: "rest" });
      return again(30 * MINUTE);
    }
    // Bread for the days ahead, bought at the stall while it is open.
    if ((p.inv.bread ?? 0) < 2 && hour >= 8 && hour < 16 && p.coins >= quote(w, "bread", day).buy && !refusal(w)) {
      if (!near(p, 16, 9, 1)) return go(16, 10);
      engine.exec(w, { type: "buy", good: "bread" });
      return again(MINUTE);
    }
    const daylight = hour >= 7 && hour < 17 && p.fatigue < 70;
    // Your own anvil (DEC-0073): finish what is half made, else make a careful knife from a bar of your own iron, and hang it by the door.
    if (daylight && r.work === "shop" && fitted(p.shop)) {
      const spare = p.items.find((i) => i.maker === "you" && i.id !== p.wield && !p.worn.includes(i.id) && !(p.shop!.forSale ?? []).includes(i.id));
      if (!atOwnShop(p)) return go(8, 18);
      if (spare && engine.exec(w, { type: "offer", item: spare.id }).ok) return again(MINUTE);
      if (p.unfinished && engine.exec(w, { type: "resume-make" }).ok) return again(30 * MINUTE);
      if ((p.inv.iron ?? 0) >= 1 && engine.exec(w, { type: "make", form: "knife", intent: "careful" }).ok) return again(30 * MINUTE);
    }
    // The reeds (DEC-0073): the nearest reed bed to the lodging, gathered a little at a time.
    if (daylight && r.work === "forage") {
      if (r.spot === undefined) r.spot = nearestTerrain(w, p.x, p.y, "reeds");
      if (r.spot) {
        if (!reach(p, r.spot[0], r.spot[1])) return go(r.spot[0], r.spot[1]);
        if (engine.exec(w, { type: "forage", x: r.spot[0], y: r.spot[1] }).ok) return again(10 * MINUTE);
      }
    }
    if (daylight && (r.work ?? "forge") === "forge" && !ownForge(w) && !forgeShut(w)) {
      if (!near(p, 14, 3, 1)) return go(14, 4);
      if (engine.exec(w, { type: "work" }).ok) return again(30 * MINUTE);
    }
    // Nothing to do just now: the hours pass in small jobs about the lodging.
    space.begin(w, p, "wait", 30 * MINUTE);
    again(30 * MINUTE);
  });

  engine.command("rest", {
    validate: (w) => free(w),
    apply: (w) => {
      const p = player(w);
      p.path = [];
      p.activity = { kind: "rest", parts: 16, done: 0 };
      say(w, near(p, 7, 18, 1) ? "You lie down on your cot." : "You sit down to rest.");
      space.begin(w, p, "rest", 30 * MINUTE);
    },
  });
  // ----- gear (SYS-ITEMS): what is in the hand and on the back -----
  const itemOf = (w: World, id: string) => player(w).items.find((i) => i.id === id);
  engine.command("wield", {
    validate: (w, c) => free(w) ?? (c.item && !itemOf(w, c.item) ? "no-such-item" : c.item && !FORMS[itemOf(w, c.item)!.form].weapon ? "not-for-the-hand" : null),
    apply: (w, c) => {
      const p = player(w);
      p.wield = c.item ?? null;
      const it = wielded(p);
      say(w, it ? `You take your ${FORMS[it.form].name} in hand.` : "You put it away. Your hands are empty.");
    },
  });
  engine.command("wear", {
    validate: (w, c) => free(w) ?? (!itemOf(w, c.item) ? "no-such-item" : !FORMS[itemOf(w, c.item)!.form].wear ? "cannot-be-worn" : null),
    apply: (w, c) => {
      const p = player(w);
      const it = itemOf(w, c.item)!;
      p.path = [];
      if (p.worn.includes(it.id)) {
        p.worn = p.worn.filter((x) => x !== it.id);
        say(w, `You take off your ${FORMS[it.form].name}.`);
      } else {
        const slot = FORMS[it.form].wear!.slot;
        p.worn = p.worn.filter((x) => FORMS[itemOf(w, x)!.form].wear!.slot !== slot);
        p.worn.push(it.id);
        // Kept in the order they are put on only by slot, so the outermost layer is last.
        const order = ["body", "legs", "feet", "over", "armour", "head", "helm", "cloak"];
        p.worn.sort((a, b) => order.indexOf(FORMS[itemOf(w, a)!.form].wear!.slot) - order.indexOf(FORMS[itemOf(w, b)!.form].wear!.slot));
        say(w, `You put on your ${FORMS[it.form].name}.`);
      }
      space.begin(w, p, "dress", MINUTE);
    },
  });

  // ----- making at the forge (SYS-ITEMS §5): a plan, certain preconditions, two uncertain operations -----
  const atForge = (w: World): string | null =>
    atOwnShop(player(w)) ? (calendar(w.core.now).slot === "night" ? "forge-is-cold" : player(w).fatigue >= 90 ? "too-tired" : null) :
    !near(player(w), 14, 3, 1) ? "not-at-forge" : forgeShut(w) ?? (calendar(w.core.now).slot === "night" ? "forge-is-cold" : !ownForge(w) && smith(w)!.rel.fam < 3 ? "the-smith-does-not-know-you" : player(w).fatigue >= 90 ? "too-tired" : null);
  engine.command("make", {
    validate: (w, c) => {
      if (!FORGE_FORMS.includes(c.form) || !INTENTS[c.intent as Intent]) return "no-such-recipe";
      const plan = makePlan(w, c.form, c.intent);
      return free(w) ?? atForge(w) ?? (player(w).unfinished ? "a-half-made-piece-is-on-the-anvil" : player(w).coins < plan.fee + plan.metalCost ? "cannot-afford" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const plan = makePlan(w, c.form, c.intent);
      p.coins -= plan.fee + plan.metalCost;
      region(w).purse += plan.fee + plan.metalCost;
      if (plan.usesBar) {
        p.inv.iron -= 1;
        p.metal = (p.metal ?? 0) + BAR_GRAMS;
      }
      p.metal = Math.max(0, (p.metal ?? 0) - plan.metal);
      p.path = [];
      p.activity = { kind: "make", parts: plan.parts, done: 0, form: c.form, intent: c.intent, worst: 4, serial: p.itemSeq };
      say(w, `${ownForge(w) ? "You stoke your own fire" : `${smith(w)!.name} takes ${money(plan.fee + plan.metalCost)} for the fire${plan.metalCost ? " and the iron" : ""} and leaves you the second anvil`}. You begin a ${FORMS[c.form].name}, ${INTENTS[c.intent as Intent].name} work.`);
      space.begin(w, p, "make", 10 * MINUTE);
    },
  });
  // ----- a workshop of one's own (DEC-0059) -----
  const reeveBeside = (w: World) => { const r = holderOf(w, "reeve"); return r && beside(player(w), r as any) ? r : null; };
  engine.command("lease", {
    validate: (w) => {
      const p = player(w);
      const r = reeveBeside(w);
      if (!r) return "the-reeve-is-not-here";
      if (p.shop) return "you-hold-the-lease";
      if (r.rel.trust < LEAVE.trust && repute(w).score < LEAVE.repute) return "the-reeve-will-not-give-leave-yet";
      return p.coins < SHOP_RENT ? "cannot-afford" : null;
    },
    apply: (w) => {
      const p = player(w);
      const r = reeveBeside(w)!;
      p.coins -= SHOP_RENT;
      p.shop = newShop(Math.floor(w.core.now / DAY));
      region(w).purse += SHOP_RENT;
      say(w, `${r.name} takes the first week's ${money(SHOP_RENT)}. "The back room of the tollhouse is yours to work in, then. Rent on market day. Build your own hearth; the walls will stand it."`);
    },
  });
  // ----- owning, a hand, and pieces for sale (DEC-0066) -----
  /** The workshop's market day after the rent: the hand's wage and week's work, and what sold from the nail. */
  function shopMarket(w: World, wage: number, quit: string | null, day: number): void {
    const p = player(w);
    const s = p.shop!;
    const com = region(w).com!;
    if (wage) {
      const n = w.ents[s.hand?.id ?? quit ?? ""] as any;
      p.coins -= wage;
      const hh = n ? householdOf(com, n.hh) : undefined;
      if (hh) hh.$ = (hh.$ ?? 0) + wage;
      say(w, `You pay ${n?.name ?? "your hand"} the week's ${money(wage)}.`);
    }
    if (quit) {
      const n = w.ents[quit] as any;
      if (n) {
        n.hired = false;
        deed(w, n, "unpaid");
        say(w, `${n.name} has not been paid in two weeks, and does not come to the tollhouse any more.`);
      }
    }
    const n = s.hand ? (w.ents[s.hand.id] as any) : null;
    if (s.hand && (!n || n.dead)) {
      say(w, "Your hand is dead. The tollhouse is quiet in the mornings.");
      s.hand = null;
    } else if (s.hand && n && !n.sick && fitted(s)) {
      // A week's work: up to two plain or poor pieces, each from the player's own iron bars.
      for (let k = 0; k < 2; k++) {
        const form = s.orders[k]?.form ?? "knife";
        const bars = Math.max(1, Math.ceil(metalFor(form) / BAR_GRAMS));
        if ((p.inv.iron ?? 0) < bars) {
          if (k === 0) say(w, `${n.name} had no iron to work this week.`);
          break;
        }
        p.inv.iron -= bars;
        // The hand learns the trade at your anvil, and their work shows it (DEC-0069).
        const skill = s.hand.skill ?? HAND_START_SKILL;
        const q = handQuality(skill, n.traits.discipline ?? 0, worldDraw(w, 100, "hand.q", n.id, day, k));
        s.hand.skill = handLearns(skill, p.skills.smithing ?? 0);
        if (skill < 20 && s.hand.skill >= 20) say(w, `${n.name} has the feel of the hammer now. The pieces come off the anvil straighter.`);
        if (skill < 35 && s.hand.skill >= 35) say(w, `${n.name} works the iron almost as you would. Some of what they make is good.`);
        p.itemSeq++;
        p.items.push(makeItem("i" + p.itemSeq, form, q, undefined, 100, "hand"));
        s.hand.made++;
        say(w, `${n.name} has made a ${QUALITY[q]} ${FORMS[form].name} this week.`);
      }
    }
    // Pieces on the nail: a household with the coin and the need may buy one at its worth.
    for (const id of [...(s.forSale ?? [])]) {
      const it = p.items.find((i) => i.id === id);
      if (!it || it.id === p.wield || p.worn.includes(it.id)) {
        s.forSale = (s.forSale ?? []).filter((x) => x !== id);
        continue;
      }
      const price = valueOf(it);
      const can = com.hh.filter((h) => h.m.length > 0 && (h.$ ?? 0) >= price * 4);
      if (!can.length || worldDraw(w, 100, "shop.sell", id, day) >= Math.floor(custom(s) / 2)) continue;
      const h = can[worldDraw(w, can.length, "shop.buyer", id, day)];
      h.$ = (h.$ ?? 0) - price;
      p.coins += price;
      p.items = p.items.filter((i) => i.id !== id);
      s.forSale = (s.forSale ?? []).filter((x) => x !== id);
      say(w, `${familyName(h).replace(/^the /, "One of the ").replace(/^a /, "Someone from a ")} bought the ${QUALITY[it.q]} ${FORMS[it.form].name} off the nail for ${money(price)}.`);
    }
  }
  engine.command("buy-shop", {
    validate: (w) => {
      const p = player(w);
      if (!reeveBeside(w)) return "the-reeve-is-not-here";
      if (!p.shop) return "no-workshop";
      if (p.shop.owned) return "it-is-yours";
      if (p.shop.owed > 0) return "pay-the-rent-first";
      if (p.shop.kept < BUY_AFTER_KEPT) return "the-moot-wants-to-see-you-keep-your-word-first";
      return p.coins < SHOP_PRICE ? "cannot-afford" : null;
    },
    apply: (w) => {
      const p = player(w);
      const r = reeveBeside(w)!;
      p.coins -= SHOP_PRICE;
      region(w).purse += SHOP_PRICE;
      p.shop!.owned = true;
      say(w, `You count out ${money(SHOP_PRICE)}. ${r.name} writes it in the moot's book and has you make your mark. The back room of the old tollhouse is yours.`);
      region(w).com?.chron.push({ day: Math.floor(w.core.now / DAY), text: "The newcomer at the east end has bought the old tollhouse back room from the moot." });
    },
  });
  const handOf = (w: World) => {
    const h = player(w).shop?.hand;
    return h ? ((w.ents[h.id] as any) ?? null) : null;
  };
  engine.command("hire", {
    validate: (w, c) => {
      const p = player(w);
      const n = w.ents[c.npc] as any;
      if (!n || n.kind !== "npc") return "no-one-there";
      if (!beside(p, n)) return "too-far";
      if (!fitted(p.shop)) return "no-workshop-to-work-in";
      if (p.shop!.hand) return "you-have-a-hand";
      const h = householdOf(region(w).com, n.hh);
      return wouldHire({ ...n, born: bornOf(region(w).com, n) }, Math.floor(w.core.now / DAY), h?.w);
    },
    apply: (w, c) => {
      const p = player(w);
      const n = w.ents[c.npc] as any;
      p.shop!.hand = { id: n.id, since: Math.floor(w.core.now / DAY), owed: 0, made: 0, skill: HAND_START_SKILL };
      n.hired = true;
      deed(w, n, "hired");
      say(w, `${n.name} thinks it over, then nods. "${money(HAND_WAGE)} a week, paid on market day. I'll be at the tollhouse from first light." They will work plain pieces when there is iron to work.`);
    },
  });
  engine.command("dismiss", {
    validate: (w) => (handOf(w) ? null : "no-hand"),
    apply: (w) => {
      const p = player(w);
      const n = handOf(w);
      const owed = p.shop!.hand!.owed;
      const pay = Math.min(p.coins, owed);
      p.coins -= pay;
      p.shop!.hand = null;
      n.hired = false;
      if (pay < owed) deed(w, n, "unpaid");
      else deed(w, n, "dismissed");
      say(w, `You tell ${n.name} there is no more work for them.${owed ? ` You pay ${money(pay)} of the ${money(owed)} owed.` : ""}`);
    },
  });
  engine.command("offer", {
    validate: (w, c) => {
      const p = player(w);
      const it = p.items.find((i) => i.id === c.item);
      if (!p.shop) return "no-workshop";
      if (!it || it.id === p.wield || p.worn.includes(it.id)) return "not-a-spare-piece";
      if (!it.maker) return "only-made-pieces";
      return null;
    },
    apply: (w, c) => {
      const p = player(w);
      const s = p.shop!;
      s.forSale = (s.forSale ?? []).includes(c.item) ? s.forSale!.filter((x) => x !== c.item) : [...(s.forSale ?? []), c.item];
      const it = p.items.find((i) => i.id === c.item)!;
      say(w, s.forSale!.includes(c.item) ? `You hang the ${FORMS[it.form].name} on the nail by the tollhouse door, for whoever comes on market day.` : `You take the ${FORMS[it.form].name} down from the nail.`);
    },
  });
  engine.command("fit", {
    validate: (w, c) => {
      const p = player(w);
      if (c.part !== "hearth" && c.part !== "anvil") return "unknown-part";
      if (!p.shop) return "no-workshop";
      if (!near(p, SHOP_ANVIL[0], SHOP_ANVIL[1], 2)) return "not-at-the-workshop";
      if (p.shop[c.part as "hearth" | "anvil"]) return "already-there";
      return free(w) ?? (p.coins < FIT_COST[c.part as "hearth" | "anvil"] ? "cannot-afford" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const part = c.part as "hearth" | "anvil";
      p.coins -= FIT_COST[part];
      region(w).purse += FIT_COST[part];
      p.path = [];
      say(w, part === "hearth" ? `You pay ${money(FIT_COST[part])} for stone, clay and a mason's afternoon, and set to building a forge hearth against the back wall.` : `You pay ${money(FIT_COST[part])} for an anvil off the barges; two carters bring it in on rollers.`);
      space.begin(w, p, "fit", FIT_HOURS[part] * HOUR, { part });
    },
  });
  engine.command("deliver", {
    validate: (w, c) => {
      const p = player(w);
      const o = p.shop?.orders.find((x) => x.id === c.order);
      if (!o) return "no-such-order";
      if (!near(p, SHOP_ANVIL[0], SHOP_ANVIL[1], 2)) return "not-at-the-workshop";
      const spare = p.items.filter((i) => i.form === o.form && i.id !== p.wield && !p.worn.includes(i.id) && i.cond > 0);
      return !spare.length ? "you-have-none-to-give" : !spare.some((i) => i.q >= 2) ? "they-want-plain-work-or-better" : null;
    },
    apply: (w, c) => {
      const p = player(w);
      const o = p.shop!.orders.find((x) => x.id === c.order)!;
      // The plainest piece that will do: a good one is worth keeping for a better price.
      const it = p.items.filter((i) => i.form === o.form && i.id !== p.wield && !p.worn.includes(i.id) && i.cond > 0 && i.q >= 2).sort((a, b) => a.q - b.q)[0];
      p.items = p.items.filter((i) => i !== it);
      p.coins += o.price;
      p.shop!.orders = p.shop!.orders.filter((x) => x !== o);
      p.shop!.kept++;
      say(w, `${o.who} turns the ${o.form} over in the light, nods, and counts out ${money(o.price)}.`);
    },
  });

  engine.command("resume-make", {
    validate: (w) => free(w) ?? atForge(w) ?? (!player(w).unfinished ? "nothing-half-made" : null),
    apply: (w) => {
      const p = player(w);
      p.activity = p.unfinished!;
      p.unfinished = null;
      p.path = [];
      say(w, `You take up the half-made ${FORMS[p.activity!.form!].name} again.`);
      space.begin(w, p, "make", 10 * MINUTE);
    },
  });
  engine.command("scrap", {
    validate: (w) => free(w) ?? (!player(w).unfinished ? "nothing-half-made" : null),
    apply: (w) => {
      const p = player(w);
      p.metal = (p.metal ?? 0) + Math.floor(metalFor(p.unfinished!.form!) / 2);
      say(w, `You knock the half-made ${FORMS[p.unfinished!.form!].name} apart for scrap. Half the metal can be used again.`);
      p.unfinished = null;
    },
  });
  const mendParts = (it: Item) => Math.max(1, Math.ceil((FORMS[it.form].make?.parts ?? 5) / 5));
  engine.command("mend", {
    validate: (w, c) => {
      const it = itemOf(w, c.item);
      if (!it) return "no-such-item";
      if (!MATERIALS[it.mats[0]].metal) return "not-forge-work";
      if (it.cond >= it.max) return "nothing-to-mend";
      return free(w) ?? atForge(w) ?? (player(w).coins < forgeFee(mendParts(it)) ? "cannot-afford" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const it = itemOf(w, c.item)!;
      const fee = ownForge(w) ? 0 : forgeFee(mendParts(it));
      p.coins -= fee;
      region(w).purse += fee;
      p.path = [];
      space.begin(w, p, "mend", mendParts(it) * 10 * MINUTE, { item: it.id });
    },
  });

  engine.command("eat", {
    validate: (w, c) => free(w) ?? (!GOOD[c.what ?? "bread"]?.food ? "not-food" : (player(w).inv[c.what ?? "bread"] ?? 0) < 1 ? "nothing-to-eat" : null),
    apply: (w, c) => {
      const p = player(w);
      const g = GOOD[c.what ?? "bread"];
      p.inv[g.id] -= 1;
      eat(p, g.food![0], g.food![1]);
      p.path = [];
      say(w, `You eat a ${g.name}.`);
      space.begin(w, p, "eat", 5 * MINUTE);
    },
  });
  // ----- the market stall: prices come from the region's stock (SYS-ECON §2) -----
  const atStall = (w: World): string | null => {
    const slot = calendar(w.core.now).slot;
    return !near(player(w), 16, 9, 1) ? "not-at-the-stall" : slot === "night" || slot === "evening" ? "the-stall-is-shut" : refusal(w);
  };
  const spare = (w: World, form: string) => spareItem(player(w), form);
  engine.command("buy", {
    validate: (w, c) => {
      const g = GOOD[c.good];
      if (!g) return "no-such-good";
      const q = quote(w, g.id, Math.floor(w.core.now / DAY));
      const grams = ITEM_GOODS[g.id] ? weightOf(makeItem("x", ITEM_GOODS[g.id])) : (GOOD_WEIGHT[g.id] ?? 0);
      return free(w) ?? atStall(w) ?? (region(w).stock[g.id] < 1 ? "none-for-sale" : player(w).coins < q.buy ? "cannot-afford" : loadOf(player(w)) + grams > 2 * capacityOf(player(w)) ? "too-heavy-to-carry" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const r = region(w);
      const q = quote(w, c.good, Math.floor(w.core.now / DAY)).buy;
      p.coins -= q;
      r.purse += q;
      r.stock[c.good] -= 1;
      if (ITEM_GOODS[c.good]) {
        const it = makeItem("i" + ++p.itemSeq, ITEM_GOODS[c.good]);
        if (it.form === "phial") it.mana = STORE_CAP; // filled downriver, sealed
        p.items.push(it);
      }
      else p.inv[c.good] = (p.inv[c.good] ?? 0) + 1;
      say(w, `You buy a ${GOOD[c.good].name} for ${money(q)}.`);
    },
  });
  engine.command("sell", {
    validate: (w, c) => {
      const g = GOOD[c.good];
      if (!g) return "no-such-good";
      const q = { sell: sellPrice(w, g.id) };
      const have = ITEM_GOODS[g.id] ? (spare(w, ITEM_GOODS[g.id]) ? 1 : 0) : (player(w).inv[g.id] ?? 0);
      return free(w) ?? atStall(w) ?? (have < 1 ? "nothing-to-sell" : q.sell < 1 ? "worth-nothing-here" : region(w).purse < q.sell ? "dealers-have-no-coin" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const r = region(w);
      const q = sellPrice(w, c.good);
      p.coins += q;
      r.purse -= q;
      r.stock[c.good] += 1;
      if (ITEM_GOODS[c.good]) p.items = p.items.filter((i) => i !== spare(w, ITEM_GOODS[c.good]));
      else p.inv[c.good] -= 1;
      say(w, `You sell a ${GOOD[c.good].name} for ${money(q)}.`);
    },
  });
  // Weather, the ground, and the health of everyone in the community (SYS-SIM §2, steps 1 and 6).
  function regionDay(w: World, day: number, ctx?: Ctx): void {
    const r = region(w);
    const com = r.com;
    if (!com) return;
    com.wx = weatherFor(w, r.id, day, com.wx.kind);
    // The Leaning Stone's ground comes back slowly after drawing; stores leak; spent lights are forgotten.
    const ground = ((com as any).ground ??= { stone: STONE_GROUND });
    if (ground.stone < STONE_GROUND && day % 3 === 0) ground.stone++;
    for (const it of player(w).items) if (it.form === "phial" && leak(it) && it.mana === 0) say(w, "The phial in your pack has leaked itself empty.");
    pruneLight(w, map(w));
    if (w.maps[PORT_MAP]) pruneLight(w, w.maps[PORT_MAP] as GridMap);
    if (w.maps[HOLT_MAP]) pruneLight(w, w.maps[HOLT_MAP] as GridMap);
    // The Greyfen fills with what the broken drain cannot carry off.
    if (day % 360 === 0) hallYear(w, day, (text) => com.chron.push({ day, text }));
    const fenNews = fenDay(com, com.wx.kind, day);
    if (fenNews) {
      com.chron.push({ day, text: fenNews });
      say(w, fenNews);
    }
    // Someone with a stake asks the reeve to put the drain before the moot.
    const mira = w.ents.mira as unknown as Person | undefined;
    const withy = Object.values(w.ents).find((e: any) => e.kind === "npc" && !e.dead && !e.sick && e.hh !== undefined && com.hh.find((h) => h.id === e.hh)?.pl === "withy" && (com.fen?.level ?? 0) >= MARKS.platforms) as Person | undefined;
    const speaker = mira && !mira.dead && !mira.sick ? mira.name : withy ? withy.name : null;
    if (holderOf(w, "reeve") && raiseMatter(com, day, speaker)) com.chron.push({ day, text: `${speaker} has asked the reeve to put the Sevrin Drain before the moot.` });
    const m = map(w);
    m.wind = com.wx.wind;
    // Rain damps open ground and beats down fires; dry days let the ground dry out.
    const e = env.env(m);
    const live = new Set(m.active);
    for (let i = 0; i < e.moist.length; i++) {
      const t = space.terrains[m.tiles[i]];
      if (t.liquid || t.name === "plank floor" || t.cost === 0) continue; // water, floors under a roof, walls
      if (live.has(i)) {
        if (com.wx.rain > 0) env.apply(w, m, i % m.w, Math.floor(i / m.w), "wet", Math.floor(com.wx.rain / 2));
      } else if (com.wx.rain > 0) e.moist[i] = Math.max(e.moist[i], Math.min(45, com.wx.rain));
      else if (e.moist[i] > 0) e.moist[i] = Math.max(0, e.moist[i] - 15);
    }
    const wise = holderOf(w, "healer");
    const healer = !!wise && !wise.sick;
    householdsDay(w, r, com, day);
    healthDay(w, com, day, scarcityIn(r, "bread"), healer);
    // Families of the wider town are taken into the record when the kept households thin (DEC-0056).
    if (day % 360 === 180) for (let i = 0; i < 3 && promoteFromCrowd(w, com, day, r.id); i++);
    if (day % 360 === 200) oshenArrive(w, com, day, r.id);
    // Grown children found households; anyone shown on the map follows themself to the new one.
    formHouseholds(w, com, day, (from, to) => {
      for (const id in w.ents) {
        const f = w.ents[id] as any;
        if (f.kind === "npc" && f.hh === from[0] && f.serial === from[1]) [f.hh, f.serial] = to;
      }
    });
    // The player is as mortal as anyone (DEC-0019 rule 1): the same rates, the same conditions.
    const p = player(w);
    if (p.pending !== "dead") {
      const cond = { fever: feverSeason(day), cold: (p.cold ?? 0) >= 70, hungry: p.nourish < 30, healer: p.tended !== undefined && day - p.tended <= 1 };
      const what = personDay(w, "player.day", !!p.sick, 1, cond, day);
      if (p.sick) {
        p.sickDays = (p.sickDays ?? 0) + 1;
        if (what === "died") {
          p.pending = "dead";
          p.activity = null;
          com.chron.push({ day, text: "A newcomer at the east end died of a fever." });
          say(w, "The fever does not break. In the small hours it stops mattering.");
        } else if (what === "recovered") {
          p.sick = false;
          say(w, `The fever breaks in the night. You wake weak and wrung out, and hungry for the first time in ${p.sickDays} days.`);
          p.sickDays = 0;
          ctx?.halt("recovered");
        } else if (p.sickDays === 3) say(w, "Still the fever. You need a healer's care, warmth and food, or luck.");
      } else if (what === "fell-sick") {
        p.sick = true;
        p.sickDays = 0;
        say(w, cond.fever ? "You wake shivering with your head splitting: the fen fever. Rest, keep warm, eat; someone who knows herbs would help." : "You wake hot and aching with a sickness. Rest, keep warm, eat; someone who knows herbs would help.");
        // Being ill is the player's to answer (DEC-0074): the clock stops, and with it any leap.
        ctx?.halt("fell-sick");
      } else if (what === "died") {
        // Death by mischance: the same small daily chance a stranger of the same age has.
        p.pending = "dead";
        p.activity = null;
        say(w, "A cart on the Ledger Road, a slip on the bridge stones: a stupid, ordinary death. It happens to someone every year.");
      }
    }
    // People on the map who belong to a household are that household's members: its sickness and its deaths are theirs.
    for (const id in w.ents) {
      const f = w.ents[id] as unknown as Person;
      if (f.kind !== "npc" || f.hh === undefined || f.dead) continue;
      const h = com.hh.find((x) => x.id === f.hh);
      if (!h || !h.k.includes(f.serial!)) {
        f.dead = true;
        f.sick = false;
        f.solid = false;
        f.path = [];
        if (f.rel.fam > 0) say(w, `Word goes round at first light: ${f.name}, whom you knew, has died.`);
      } else f.sick = h.s.includes(f.serial!);
    }
    // The named are exactly as mortal as the unnamed (DEC-0019 rule 1): the same rates, the same kind of draw.
    for (const def of NPCS) {
      const n = w.ents[def.id] as unknown as Person | undefined;
      if (!n || n.dead) continue;
      const band = bandOf(def.pe ?? "human", day - (n.born ?? -40 * 360));
      const cond = { fever: day % 360 >= 120 && day % 360 < 270, healer: healer && def.id !== wise?.id };
      const what = personDay(w, "npc.day." + def.id, !!n.sick, band, cond, day);
      let dead: string | null = null;
      if (what === "died") dead = n.sick ? (cond.fever ? "of the fen fever" : "of a sickness") : band === 2 ? "of old age, in the night" : "by mischance";
      else if (what === "recovered") {
        n.sick = false;
        com.chron.push({ day, text: `${n.name} is up and about again.` });
      } else if (what === "fell-sick") {
        n.sick = true;
        com.chron.push({ day, text: `${n.name} has taken to bed with a fever.` });
      }
      if (dead) {
        n.dead = true;
        n.sick = false;
        n.solid = false;
        n.path = [];
        com.deaths++;
        com.chron.push({ day, text: `${n.name} died ${dead}.` });
        say(w, `Word goes round at first light: ${n.name} died ${dead}.`);
      }
    }
  }
  // (succession runs at the end of each daily event: see region.day below)
  // ----- filling a store at a Threshold (items-materials-crafting.md §7): the land pays -----
  // ----- moving things: by hand, or by Motion (DEC-0048) -----
  const thingAt = (w: World, x: number, y: number) => movables(w).find((t) => t.map === MAP_ID && t.x === x && t.y === y) ?? null;
  /** Move a thing up to n tiles in a direction; it stops at a wall, at someone in the way, or where it cannot go. */
  function slide(w: World, t: Movable, dx: number, dy: number, n: number): number {
    let moved = 0;
    while (moved < n) {
      const x = t.x + dx, y = t.y + dy;
      if (!canEnter(t, underfoot(w, x, y)) || space.occupant(w, MAP_ID, x, y)) break;
      t.x = x;
      t.y = y;
      moved++;
    }
    if (moved && t.id === "log" && TERRAINS[map(w).tiles[t.y * map(w).w + t.x]].name !== "plank floor") (t as any).name = "a drift log";
    return moved;
  }
  const dirTo = (a: { x: number; y: number }, x: number, y: number): [number, number] => [Math.sign(x - a.x), Math.sign(y - a.y)];

  function shove(w: World, a: Player, x: number, y: number, force: number, mishap: boolean): void {
    if (mishap) {
      a.fatigue = Math.min(100, a.fatigue + 4);
      return void say(w, "The push comes back on you, and you sit down hard in the dirt.");
    }
    const t = thingAt(w, x, y);
    if (!t) return void say(w, "The air leans on nothing there, and lets go.");
    const [dx, dy] = dirTo(a, x, y);
    if (dx === 0 && dy === 0) return void say(w, `${cap(t.name)} rocks where it stands; a push needs a direction.`);
    const n = slide(w, t, dx, dy, shoveTiles(force, drag(t, underfoot(w, t.x, t.y))));
    say(w, n ? `${cap(t.name)} lurches away from you, ${n === 1 ? "a stride" : n + " strides"}.` : `${cap(t.name)} groans and settles back. Not enough, or something is in the way.`);
  }
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  engine.command("push", {
    validate: (w, c) => {
      const p = player(w);
      const t = movables(w).find((x) => x.id === c.thing);
      return free(w) ?? (!t ? "nothing-to-push" : Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) !== 1 ? "not-beside-it" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const t = movables(w).find((x) => x.id === c.thing)!;
      const [dx, dy] = dirTo(p, t.x, t.y);
      const need = drag(t, underfoot(w, t.x, t.y));
      const can = handLimit(p.attrs.str ?? 50);
      p.path = [];
      space.begin(w, p, "push", 30 * 10);
      if (need > can) {
        p.fatigue = Math.min(100, p.fatigue + 1);
        say(w, `You set your shoulder to ${t.name} and heave. It does not shift.`);
        // Someone who already steers one law, straining against a weight too great, can feel how it might be leaned on.
        const day = Math.floor(w.core.now / DAY);
        const steers = ["heat", "flow", "light"].some((k) => (p.skills[k] ?? 0) >= 1);
        if (steers && !p.skills.motion && observe(w, p, "principle.motion", "d" + day, 3, "tested")) {
          if (stageOf(p, "principle.motion") >= 3) {
            p.skills.motion = 1;
            say(w, "Straining against it again, you feel for the third time what you felt before: the weight is not only in the wood. It is in how the thing means to stay. That can be leaned on, as warmth can be gathered. You think you could push without your hands, a little.");
          }
        }
        return;
      }
      if (need * 2 > can) p.fatigue = Math.min(100, p.fatigue + 1);
      const n = slide(w, t, dx, dy, 1);
      say(w, n ? `You shove ${t.name} a stride along.` : `${cap(t.name)} will go no further that way.`);
    },
  });

  // ----- passage by barge, and a day's dealing in another town (DEC-0050) -----
  const LANDING: [number, number] = [1, 8];
  const BOOK_PRICE = 2 * 100;
  const today = (w: World) => Math.floor(w.core.now / DAY);
  /** The fleet for that town that put in at Hollin today and leaves in the early afternoon. */
  const boatFor = (w: World, to: string) => trade(w)?.fleets.find((f) => f.far === to && f.lastIn === today(w) && !(f.idle && f.idle > today(w))) ?? null;
  engine.command("passage", {
    validate: (w, c) => {
      const p = player(w);
      if (!FARE[c.to]) return "no-such-place";
      if (!near(p, LANDING[0], LANDING[1], 2)) return "not-at-the-landing";
      if (!boatFor(w, c.to) || (w.core.now % DAY) >= 14 * HOUR) return "no-barge-today";
      return free(w) ?? (p.coins < FARE[c.to] ? "cannot-afford" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const f = boatFor(w, c.to)!;
      p.coins -= FARE[c.to];
      p.path = [];
      p.away = { to: c.to, since: w.core.now };
      const until = f.arrive * DAY + 10 * HOUR;
      say(w, `You pay ${money(FARE[c.to])} and step down into ${f.name}. Your keep is in the fare. The barge noses out into the Sallow.`);
      space.begin(w, p, "journey", until - w.core.now);
    },
  });
  /** The end of a passage: into port, or home to the landing. */
  function landed(w: World, p: Player, ctx: Ctx): void {
    const to = p.away?.to;
    if (!to || to === REGION_ID_) {
      p.away = null;
      p.map = MAP_ID;
      [p.x, p.y] = LANDING;
      say(w, "The barge bumps against the Hollin landing. You climb up onto the Ledger Road with river-legs.");
      return void ctx.halt("home");
    }
    const n = neighbour(w, to);
    // Sallowmouth's quay is a place to walk (DEC-0057); Ansel's Weir is still dealt with from the landing stage.
    if (to === PORT_TOWN) {
      p.map = PORT_MAP;
      [p.x, p.y] = MOORING;
      p.path = [];
    } else p.pending = "port";
    const heard = n.chron.filter((e) => today(w) - e.day <= 30).slice(-3).map((e) => e.text);
    say(w, `${n.name}. ${to === "sallowmouth" ? "Salt wind, gulls, the Vessarine flag over the customs house, and more people on one quay than in all of Hollin." : "The roar of the weir and the mill-wheels, and wool hanging to dry along every fence."}${heard.length ? " On the quay they are saying: " + heard.join(" ") : ""}`);
    ctx.halt("port", { at: to });
  }
  /** Where the traveller is dealing: the Weir's landing stage, or somewhere on the Sallowmouth quay. */
  const inPort = (w: World, p: Player) => (p.pending === "port" && !!p.away) || (p.map === PORT_MAP && !!p.away);
  const besideThing = (p: Player, id: string, w: World, r = 1) => !!w.ents[id] && beside(p, w.ents[id] as any, r);
  const portPrice = (w: World, to: string, g: string, buy: boolean) => {
    const pr = priceIn(neighbour(w, to) as any, g);
    const cut = changerCut(w, to);
    return buy ? Math.ceil((pr * (100 + PORT_SPREAD) * (100 + cut)) / 10000) : Math.floor((pr * (100 - PORT_SPREAD) * (100 - cut)) / 10000);
  };
  engine.command("port", {
    validate: (w, c) => {
      const p = player(w);
      if (!inPort(w, p)) return "not-in-port";
      if (p.act) return "busy";
      const n = neighbour(w, p.away!.to);
      const quay = p.map === PORT_MAP;
      if (c.choice === "home") return !quay ? null : !besideThing(p, "p-mooring", w, 2) ? "not-at-the-mooring" : w.core.now % DAY >= 14 * HOUR || w.core.now % DAY < 6 * HOUR ? "no-barge-till-morning" : null;
      if (c.choice === "learn") {
        const t = (n.teachers ?? []).find((x) => x.fact === c.fact && !x.dead);
        const teacher = portHolder(w, "teacher");
        if (quay && (!teacher || !beside(p, teacher))) return "not-with-the-teacher";
        return !t ? "no-one-teaches-that-here" : stageOf(p, c.fact) >= t.to ? "you-know-as-much" : p.coins < t.fee ? "cannot-afford" : null;
      }
      if (c.choice === "book" && quay && !(portHolder(w, "copyist") && besideThing(p, "p-copyist", w, 1))) return "not-at-the-copyist";
      if ((c.choice === "buy" || c.choice === "sell") && quay && !(portHolder(w, "dealer") && besideThing(p, "p-market", w, 2))) return "not-at-the-market";
      if (c.choice === "book") return (n.books ?? 0) < 1 ? "none-for-sale" : p.coins < BOOK_PRICE ? "cannot-afford" : null;
      const g = GOOD[c.good];
      if (!g || (c.choice !== "buy" && c.choice !== "sell")) return "unknown-choice";
      if (c.choice === "buy") {
        const grams = ITEM_GOODS[g.id] ? weightOf(makeItem("x", ITEM_GOODS[g.id])) : (GOOD_WEIGHT[g.id] ?? 0);
        return n.stock[g.id] < 1 ? "none-for-sale" : p.coins < portPrice(w, p.away.to, g.id, true) ? "cannot-afford" : loadOf(p) + grams > 2 * capacityOf(p) ? "too-heavy-to-carry" : null;
      }
      const have = ITEM_GOODS[g.id] ? (spare(w, ITEM_GOODS[g.id]) ? 1 : 0) : (p.inv[g.id] ?? 0);
      const q = portPrice(w, p.away.to, g.id, false);
      return have < 1 ? "nothing-to-sell" : q < 1 ? "worth-nothing-here" : n.purse < q ? "dealers-have-no-coin" : null;
    },
    apply: (w, c) => {
      const p = player(w);
      const to = p.away!.to;
      const n = neighbour(w, to);
      if (c.choice !== "home" && p.map === PORT_MAP) p.path = [];
      if (c.choice === "learn") {
        const t = n.teachers!.find((x) => x.fact === c.fact && !x.dead)!;
        p.coins -= t.fee;
        say(w, `You pay ${t.name.split(",")[0]} ${money(t.fee)} and spend the day being shown.`);
        learnFact(w, p, t.fact, t.to, "taught", t.name.split(",")[0]);
        return void space.begin(w, p, "study", DAY);
      }
      if (c.choice === "book") {
        p.coins -= BOOK_PRICE;
        n.books = (n.books ?? 1) - 1;
        p.items.push(makeItem("i" + ++p.itemSeq, "primer"));
        return void say(w, `You buy a copy of the Lector's primer of the four laws for ${money(BOOK_PRICE)}, the ink barely dry. Keep it out of the wet.`);
      }
      if (c.choice === "home") {
        p.pending = null;
        p.away = { to: REGION_ID_, since: w.core.now };
        say(w, `You find a place on a barge going back up to Hollin.`);
        return void space.begin(w, p, "journey", passageDays(to)[1] * DAY);
      }
      const q = portPrice(w, to, c.good, c.choice === "buy");
      if (c.choice === "buy") {
        p.coins -= q;
        n.purse += q;
        n.stock[c.good] -= 1;
        if (ITEM_GOODS[c.good]) {
          const it = makeItem("i" + ++p.itemSeq, ITEM_GOODS[c.good]);
          if (it.form === "phial") it.mana = STORE_CAP;
          p.items.push(it);
        } else p.inv[c.good] = (p.inv[c.good] ?? 0) + 1;
        say(w, `In ${n.name} you buy a ${GOOD[c.good].name} for ${money(q)}.`);
      } else {
        p.coins += q;
        n.purse -= q;
        n.stock[c.good] += 1;
        if (ITEM_GOODS[c.good]) p.items = p.items.filter((i) => i !== spare(w, ITEM_GOODS[c.good]));
        else p.inv[c.good] -= 1;
        say(w, `In ${n.name} you sell a ${GOOD[c.good].name} for ${money(q)}.`);
      }
    },
  });

  // ----- the drowned hall (DEC-0054) -----
  const FEN_EDGE: [number, number] = [28, 32];
  engine.command("hall", {
    validate: (w, c) => {
      const p = player(w);
      const h = hall(w);
      if (!h) return "no-hall";
      if (!near(p, FEN_EDGE[0], FEN_EDGE[1], 3)) return "not-at-the-fen-edge";
      if (calendar(w.core.now).slot === "night") return "not-in-the-dark";
      if (stageOf(p, "hist.way") < 1) return "you-do-not-know-where";
      if (c.way === "door") {
        if (stageOf(p, "hist.terms") < 2) return "you-do-not-know-the-terms";
        if (!p.items.some((i) => i.form === "phial" && (i.mana ?? 0) >= STORE_CAP)) return "you-have-no-full-store";
      } else if (c.way === "side") {
        const bar = sideWayBar(w, p.skills, (region(w).com as any)?.fen?.level ?? 6000);
        if (bar) return bar;
      } else return "unknown-way";
      return free(w);
    },
    apply: (w, c) => {
      const p = player(w);
      p.path = [];
      say(w, "You go out along the eel-paths toward the Standing Pool, south of it to where the reed grows thin.");
      // Whoever is near enough to see which way you go is a witness under the Charter (DEC-0055).
      const seen = (Object.values(w.ents) as any[]).filter((e) => e.kind === "npc" && !e.dead && !e.sick && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 6).map((e) => e.id);
      space.begin(w, p, "expedition", 4 * HOUR, { way: c.way, seen });
    },
  });
  function hallDone(w: World, p: Player, way: string, ctx: Ctx, seen: string[] = []): void {
    const h = hall(w)!;
    const day = Math.floor(w.core.now / DAY);
    p.wet = 100;
    p.fatigue = Math.min(100, p.fatigue + 15);
    // Half-remembered landmarks find it one day in two; the Trace's are sure.
    if (stageOf(p, "hist.way") < 2 && worldDraw(w, 2, "hall-find", day) === 0) {
      say(w, "You find thin reed and silent water, and wade it for hours, but no door. The song's landmarks are not quite right.");
      return void ctx.halt("hall", { found: false });
    }
    if (way === "door") {
      const st = p.items.find((i) => i.form === "phial" && (i.mana ?? 0) >= STORE_CAP)!;
      st.mana = 0;
      say(w, "Under a skin of peat your hands find stone, and a door-face of it, lettered. You break the phial's seal against the threshold and pour. The mana goes into the stone like water into sand, and the door unlatches.");
    } else say(w, h.side === "culvert" ? "You lean on the culvert's grate with all the Motion you have, and it grinds aside." : h.side === "drain" ? "You hold the water back from the drain's mouth long enough to crawl through." : "Where the fen has fallen, a rib of the old roof shows through the peat, and there is a gap.");
    const first = h.opened === undefined;
    if (first) h.opened = day;
    learnFact(w, p, "hist.hall", 2, "seen");
    learnFact(w, p, "hist.closing", 2, "read", "a book in the Ledger-house of Sevrin");
    const take = Math.min(2, h.stores);
    h.stores -= take;
    for (let i = 0; i < take; i++) {
      const it = makeItem("i" + ++p.itemSeq, "phial");
      it.mana = STORE_CAP;
      p.items.push(it);
    }
    say(w, `Inside: dry air, shelves of ledgers, a reading-desk with one book left open, and racks of sealed stores, row on row, still full. You take ${take}. You read what you can of the open book before the light fails.`);
    const com = region(w).com as any;
    if (first) com.chron.push({ day, text: "Someone has been out to the thin reed south of the Standing Pool. The fen families say the hall has been opened." });
    // The fen families know soon enough who it was if anyone saw; the Charter makes it the reeve's matter.
    const witnesses = seen.map((id) => w.ents[id] as any).filter((e) => e && !e.dead);
    if (witnesses.length) {
      for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc" && !e.dead && (e.id === "mira" || e.pe === "oshen" || witnesses.includes(e))) deed(w, e, "dug-hall", true);
      const reeve = holderOf(w, "reeve");
      if (reeve) {
        for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc" && !e.dead) deed(w, e, "shamed", true);
        const keeper = holderOf(w, "stall") as any;
        if (keeper) keeper.refuses = Math.max(keeper.refuses ?? 0, w.core.now + 30 * DAY);
        com.chron.push({ day, text: `${witnesses[0].name} saw the newcomer go out to the drowned hall. ${reeve.name} has read the Charter's ban aloud at the crossroads and named them under it.` });
        say(w, `When you come back to Withy End, people are waiting. ${witnesses[0].name} saw which way you went. By evening ${reeve.name} has read the Charter's ban at the crossroads, with your name after it.`);
      }
    } else if (first) for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc" && !e.dead && e.id === "mira") deed(w, e, "dug-hall", true); // she can tell
    ctx.halt("hall", { found: true });
  }

  engine.command("read", {
    validate: (w, c) => {
      const p = player(w);
      const it = p.items.find((i) => i.id === c.item);
      return free(w) ?? (!it || !BOOKS[it.form] ? "nothing-to-read" : it.cond <= 0 ? "it-is-ruined" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const it = p.items.find((i) => i.id === c.item)!;
      p.path = [];
      say(w, `You sit down with ${BOOKS[it.form].title}.`);
      space.begin(w, p, "read", BOOKS[it.form].hours * HOUR, { book: it.form });
    },
  });

  engine.command("draw-store", {
    validate: (w, c) => {
      const p = player(w);
      const it = p.items.find((i) => i.id === c.item && i.form === "phial");
      const g = ((region(w).com as any)?.ground?.stone ?? STONE_GROUND) as number;
      return free(w) ?? (!near(p, 27, 6, 1) ? "not-at-the-stone" : !it ? "no-phial" : (it.mana ?? 0) >= STORE_CAP ? "the-phial-is-full" : (skillOf(p, "heat") < 20 && skillOf(p, "flow") < 20 && skillOf(p, "light") < 20) ? "you-cannot-feel-the-ground-well-enough" : g <= STONE_FLOOR ? "the-ground-here-is-drawn-thin" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const it = p.items.find((i) => i.id === c.item)!;
      const com = region(w).com as any;
      com.ground ??= { stone: STONE_GROUND };
      const take = Math.min(STORE_CAP - (it.mana ?? 0), com.ground.stone - STONE_FLOOR);
      it.mana = (it.mana ?? 0) + take;
      com.ground.stone -= take;
      p.path = [];
      say(w, `You kneel at the Leaning Stone with the phial unstoppered and draw. ${take} mana goes into the glass. The grass round the stone looks greyer when you stand up.`);
      if (com.ground.stone < 50) com.chron.push({ day: Math.floor(w.core.now / DAY), text: "The grass round the Leaning Stone has gone grey. Someone has been drawing there." });
      space.begin(w, p, "draw", HOUR);
    },
  });

  // ----- the Hollin moot: on the green at midday on market days, when there is a matter (DEC-0043) -----
  const GREEN_AT: [number, number] = [9, 13];
  /** Where on the green each person stands for the moot: the reeve at the stone, the rest round about. */
  function greenSpot(w: World, id: string): [number, number] {
    if (holderOf(w, "reeve")?.id === id) return GREEN_AT;
    return [GREEN_AT[0] - 3 + worldDraw(w, 7, "green", id), GREEN_AT[1] - 3 + worldDraw(w, 6, "green-y", id)];
  }
  // The quick start (DEC-0061): a childhood down the river, told in eight answers, before the first free day.
  /**
   * An Oshen start (DEC-0067; races.md §4.2): a swimmer who feels the flow of water, whose skin must
   * be soaked each day. The town receives them as it receives Oshen: their own people warmly, the rest
   * with a little reserve, which the character's deeds can change like any other.
   */
  function becomeOshen(w: World, p: Player): void {
    p.people = "oshen";
    p.swims = true;
    p.soaked = Math.floor(w.core.now / DAY);
    learnFact(w, p, "principle.flow", 2, "seen", "your own skin");
    const com = region(w).com;
    for (const id in w.ents) {
      const n = w.ents[id] as any;
      if (n.kind !== "npc" || !n.rel || n.map !== MAP_ID) continue;
      const kin = n.id === "mira" || householdOf(com, n.hh)?.pe === "oshen";
      if (kin) {
        n.rel.fam = Math.max(n.rel.fam, 6);
        n.rel.aff += 5;
      } else n.rel.trust -= 3;
    }
  }
  engine.command("origin", {
    validate: (w, c) => {
      if (player(w).pending !== "origin") return "not-at-the-start";
      if (c.people !== undefined && c.people !== "human" && c.people !== "oshen") return "no-such-people";
      if (c.usual) return null;
      const a = c.answers === "seed" ? seededAnswers(w) : c.answers;
      return Array.isArray(a) && a.length === CHAPTERS.length && a.every((x: number) => Number.isInteger(x) && x >= 0 && x < 4) ? null : "answer-every-question";
    },
    apply: (w, c) => {
      const p = player(w);
      p.pending = null;
      const people: People = c.people ?? "human";
      if (people === "oshen") becomeOshen(w, p);
      if (c.usual) {
        if (people === "oshen") for (const [k, v] of Object.entries(PEOPLE_ATTRS.oshen)) p.attrs[k] += v;
        return void say(w, people === "oshen" ? "You are an Oshen newcomer to Hollin, come up the river from the lower fens." : "You are a newcomer to Hollin, as you have been since you stepped off the road.");
      }
      const o = originOf(c.answers === "seed" ? seededAnswers(w) : c.answers, people);
      p.skills = { ...o.skills };
      p.attrs = { ...DEFAULT_ATTRS };
      for (const [k, v] of Object.entries(o.attrs)) p.attrs[k] += v;
      for (const r of o.results) {
        if ("rel" in r) {
          const n = w.ents[r.rel] as unknown as Person | undefined;
          if (n && !n.dead) {
            n.rel.fam = Math.max(n.rel.fam, 15);
            n.rel.aff += 8;
            say(w, `${r.text[0].toUpperCase()}${r.text.slice(1)}.`);
          }
        } else if ("fact" in r) learnFact(w, p, r.fact, r.stage, "told", "your childhood");
        else p.items.push(makeItem("i" + ++p.itemSeq, r.item, r.q));
      }
      p.mana = Math.min(p.mana, manaCap(p));
      say(w, "That was the life before. This is Hollin, and the first free morning of the rest of it.");
    },
  });
  // The smiths' table at the Wool Fair (DEC-0060): a piece of one's own work against the smith's.
  engine.command("show-piece", {
    validate: (w, c) => {
      const p = player(w);
      const day = Math.floor(w.core.now / DAY);
      const hour = Math.floor((w.core.now % DAY) / HOUR);
      if (festivalOn(day)?.id !== "wool-fair" || hour < FAIR_HOURS[0] || hour >= FAIR_HOURS[1]) return "no-smiths-table-today";
      if (!near(p, GREEN_AT[0], GREEN_AT[1], 4)) return "not-at-the-green";
      if (p.shownDay === day) return "you-have-shown-a-piece";
      const it = p.items.find((i) => i.id === c.item);
      return !it || it.maker !== "you" ? "not-your-own-work" : free(w);
    },
    apply: (w, c) => {
      const p = player(w);
      const day = Math.floor(w.core.now / DAY);
      const it = p.items.find((i) => i.id === c.item)!;
      const s = smith(w);
      const rival = rivalPiece(w, day, !!s && !s.sick);
      p.shownDay = day;
      const by = s && !s.sick ? s.name : "a dealer from over the Kelders";
      const won = it.q > rival || (it.q === rival && judgesPrefer(w, day));
      say(w, `You set your ${QUALITY[it.q]} ${FORMS[it.form].name} on the smiths' table beside ${by}'s ${QUALITY[rival]} piece.`);
      if (won) {
        p.coins += FAIR_PRIZE;
        say(w, `The judges turn both over, and give you the ribbon and ${money(FAIR_PRIZE)}. People who had not looked at you before look now.`);
        for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc" && !e.dead && e.mem && near(e, GREEN_AT[0], GREEN_AT[1], 5)) deed(w, e, "good-piece", true);
        region(w).com?.chron.push({ day, text: "A newcomer took the ribbon at the smiths' table at the Wool Fair." });
      } else say(w, `The judges give the ribbon to ${by}. Someone tells you yours was not bad, for a beginner.`);
    },
  });
  /** Everyone idling is made to think again: the moot is gathering, or rising. */
  const rouse = (w: World) => {
    for (const e of Object.values(w.ents) as any[]) if (e.kind === "npc" && !e.dead && (!e.act || e.act.k === "idle")) space.begin(w, e, "idle", 1 + worldDraw(w, 10 * MINUTE, "rouse", e.id, w.core.now));
  };
  const onGreen = (w: World) => (Object.values(w.ents) as any[]).filter((e) => e.kind === "npc" && !e.dead && near(e, GREEN_AT[0], GREEN_AT[1], 3)).length;
  engine.on("moot.gather", (w) => rouse(w));
  engine.on("moot.rise", (w) => {
    const com = region(w).com;
    if (com?.moot) com.moot.sits = null;
    rouse(w);
  });
  const announce = (w: World, day: number, res: { passed: boolean; for: number; against: number }, by: string) => {
    const com = region(w).com!;
    const text = res.passed ? `The moot voted ${res.for} to ${res.against} for a levy of ${money(LEVY)} a household to mend the Sevrin Drain, as ${by} asked.` : `The moot heard ${by} on the Sevrin Drain and voted ${res.against} to ${res.for} to do nothing yet.`;
    com.chron.push({ day, text });
    say(w, text);
  };
  engine.on("moot.sit", (w, _id, ctx) => {
    const com = region(w).com;
    const p = player(w);
    const day = Math.floor(w.core.now / DAY);
    if (!com?.moot?.matter || !holderOf(w, "reeve")) return;
    const by = com.moot.matter.by;
    if (p.pending !== "dead" && !p.pending && !p.fight && near(p, GREEN_AT[0], GREEN_AT[1], 3)) {
      p.pending = "moot";
      p.path = [];
      say(w, `${holderOf(w, "reeve")!.name} calls the moot to order on the green, ${onGreen(w)} of the town about the stones and more at the back. ${by} stands up: "The fen is a hand higher every year since the drain broke. Mend it now, while it is a levy, or pay for it later in houses."`);
      return void ctx.halt("moot");
    }
    announce(w, day, decide(w, com, day, []), by);
  });
  engine.command("moot", {
    validate: (w, c) => (player(w).pending !== "moot" ? "no-moot-sitting" : c.words !== undefined && !checkWords(c.words) ? "bad-words" : ["for", "against", "silent"].includes(c.choice) ? null : "unknown-choice"),
    apply: (w, c) => {
      const p = player(w);
      const com = region(w).com!;
      const day = Math.floor(w.core.now / DAY);
      const by = com.moot!.matter!.by;
      const speeches: Speech[] = [];
      if (c.choice !== "silent") {
        // The green has no one temper: words are judged for their fit alone (DEC-0071).
        const r = check(w, p, { skill: "persuasion", difficulty: 30, verb: "moot", target: "drain" + day, window: 0, add: wordsBonus(checkWords(c.words), undefined) });
        learn(w, p, "persuasion", { difficulty: 30, band: r.band });
        speeches.push({ side: c.choice, band: r.band, half: repute(w).score < 10 }); // a newcomer, or one of poor name, is heard by half
        say(w, r.band >= 3 ? `You speak ${c.choice === "for" ? "for the levy" : "against it"}, and people listen.` : r.band === 0 ? "You stumble over your words and someone laughs. It does your side no good." : `You say your piece ${c.choice === "for" ? "for the levy" : "against it"}. Some nod.`);
        const m = w.ents.mira as unknown as Person | undefined;
        if (m && !m.dead) deed(w, m, c.choice === "for" ? "backed-at-moot" : "spoke-against");
      }
      p.pending = null;
      announce(w, day, decide(w, com, day, speeches), by);
    },
  });
  // First light: what the day is like, and what the sky says of tomorrow (DEC-0019 rule 7).
  recurring(engine, "dawn", DAY, (w, _id, _index, ctx) => {
    const r = region(w);
    if (!r.com || player(w).pending === "dead") return;
    const day = Math.floor(w.core.now / DAY);
    const p = player(w);
    night?.morning(w);
    // Each season's turn lets old habits fade a little; each year's turn gives an account (DEC-0068).
    if (day > 0 && day % 90 === 0) fade(p as any, (t) => say(w, t));
    if (day > 0 && day % 360 === 0) {
      const years = day / 360;
      const lines = becoming(p as any, SKILL_NAMES, rankOf, repute(w).said, recognised(w));
      p.years = [...(p.years ?? []), { day, lines }];
      say(w, `${years === 1 ? "A year" : years + " years"} in the vale. ` + lines.join(" "));
      ctx.halt("year-turned", { years, lines });
    }
    // An Oshen's skin dries out on land: a day without soaking tires them; three begin to crack it.
    if (p.people === "oshen" && p.soaked !== undefined) {
      const dry = day - 1 - p.soaked;
      if (dry >= 1) {
        p.fatigue = Math.min(100, p.fatigue + 15);
        p.spirits = Math.max(0, p.spirits - 5);
        say(w, dry >= 3 ? "Your skin is cracking at the joints of your fingers and behind your knees. You need water, a pool or the fen, today." : "Your skin is tight and dry this morning, and you are tired before you start. You need to be in the water.");
        if (dry >= 3 && p.body) p.body.wounds.push({ zone: "right arm", type: "cut", severity: 1, t: w.core.now } as any);
      }
    }
    const tomorrow = weatherFor(w, r.id, day + 1, r.com.wx.kind);
    say(w, weatherLine(r.com.wx, tomorrow, (k) => stageOf(p, "sign." + k) >= 2));
    const fest = festivalOn(day);
    if (fest) say(w, fest.dawn);
    const heard = (r.com as any).heard;
    if (heard && heard.day === day) say(w, heard.text);
    if (day % 360 >= 150 && day % 360 < 210 && (r.com.wx.kind === "rain" || r.com.wx.kind === "storm")) say(w, r.com.wx.kind === "storm" ? "The storm is flattening the standing barley. Every reaper in the vale is watching the sky." : "Rain on the standing barley. The reapers wait, and the sheaves in the fields go dark with wet.");
    // Yesterday's sky, borne out by today's weather, is evidence. Twice seen, it is known.
    if (p.sign && p.sign.day === day - 1 && p.sign.kind === r.com.wx.kind) observe(w, p, "sign." + p.sign.kind, "d" + day, 2, "seen");
    const k = signFor(r.com.wx, tomorrow);
    p.sign = k ? { kind: k, day } : null;
    // Gnats dance at dusk after a mild dry day, and mean nothing; those who were told otherwise
    // learn it the slow way (DEC-0045).
    const prev = p.wxk;
    p.wxk = r.com.wx.kind;
    if ((prev === "clear" || prev === "cloud") && r.com.wx.kind !== "snow" && r.com.wx.kind !== "frost" && worldDraw(w, 100, "gnats", r.id, day) < 40) {
      if (!heldWrong(p, "sign.gnats")) say(w, "The gnats were thick over the ditches at dusk last night.");
      else {
        const wet = r.com.wx.kind === "rain" || r.com.wx.kind === "storm";
        say(w, "The gnats were thick at dusk last night: rain today, by the old saying." + (wet ? " And so it is." : " The sky does not agree."));
        if (!wet) contradict(w, p, "sign.gnats", "d" + day);
      }
    }
  });

  // The daily regional event, at three in the morning (SYS-SIM §2).
  recurring(engine, "region.day", DAY, (w, _id, _index, ctx) => {
    const day = Math.floor(w.core.now / DAY);
    // The vale's own event rules, then its market (DEC-0052).
    eventsDay(w, region(w) as any, day, (text) => region(w).com?.chron.push({ day, text }));
    // The vale makes and uses in step with its people; the land caps what the fields give (DEC-0056).
    const com0 = region(w).com as any;
    const econ = valeEconomy(com0 ? headPct(com0) : 100);
    region(w).us = econ.us;
    region(w).mk = makeWith(econ.mk, region(w) as any);
    const fest = festivalOn(day);
    if (fest?.brings) {
      for (const [good, n] of Object.entries(fest.brings)) region(w).stock[good] = (region(w).stock[good] ?? 0) + n;
      region(w).purse += fest.purse ?? 0;
    }
    if (fest) region(w).com?.chron.push({ day, text: `${fest.name[0].toUpperCase()}${fest.name.slice(1)} was kept in Hollin.` });
    marketDay(region(w), day);
    // The barley harvest, called when the last of it is in (DEC-0064).
    const hv = region(w).com ? harvestDay(region(w).com as any, day, region(w).com!.wx.kind) : null;
    if (hv) {
      region(w).com!.chron.push({ day, text: hv.text });
      (region(w).com as any).heard = { day, text: hv.text };
    }
    // The neighbours, the barges and the news they bring (DEC-0049).
    tradeDay(w, day, (text) => region(w).com?.chron.push({ day, text }));
    // The quay at Sallowmouth: its people's health, and the work of the dead taken up (DEC-0057).
    if (w.maps[PORT_MAP]) {
      const n = w.regions[PORT_TOWN] as any;
      portDay(w, addEnt as any, day, (id) => personProps(w, id), (text) => n?.chron.push({ day, text })).forEach((id, i) => schedule(w, w.core.now + 20 + i, "npc.start", id));
    }
    const holt = (region(w) as any).holt as Holt | undefined;
    if (holt) {
      const news = holtDay(w, holt, day, addEnt as any, addWolf as any);
      if (news) region(w).com?.chron.push({ day, text: news });
    }
    enc.day(w);
    // In the small hours, someone in want may come to the door of a sleeper with coin (DEC-0063).
    night?.night(w, ctx);
    folk.day(w);
    regionDay(w, day, ctx);
    if (region(w).com && day % 360 === 0) refreshFolk(w, day);
    if (region(w).com) succession(w, day, (k) => skillOf(player(w), k));
    // Wasting: weeks without food end a life (SYS-PROG §7). Signs come long before the end.
    const p = player(w);
    if (p.pending !== "dead") {
      if (p.nourish === 0) {
        p.starved = (p.starved ?? 0) + 1;
        if (p.starved === 3) say(w, "You have not eaten in days. Your hands shake and the cold goes straight through you.");
        if (p.starved === 12) say(w, "You are wasting. Your clothes hang on you. If you do not eat soon you will not be able to get up to look for food.");
        if (p.starved >= 21) {
          p.pending = "dead";
          p.activity = null;
          say(w, "Hunger finishes what it began. You do not wake.");
          ctx.halt("death");
        }
      } else if (p.nourish > 10) p.starved = 0;
    }
    if (isMarketDay(day)) {
      say(w, "It is the sixth day: market day in Hollin.");
      if (p.shop && p.pending !== "dead" && region(w).com) {
        const res = shopWeek(w, p.shop, region(w).com!, day, p.coins, (form) => valueOf(makeItem("x", form, 2)), (h) => familyName(h).replace(/^the /, "One of the ").replace(/^a /, "Someone from a "));
        p.coins -= res.paid;
        region(w).purse += res.paid;
        for (const l of res.lines) say(w, l);
        if (!res.lapsed) shopMarket(w, res.wage, res.quit, day);
        if (res.lapsed) {
          p.shop = null;
          delete w.ents["shop-anvil"];
          const r = holderOf(w, "reeve");
          if (r) deed(w, r, "defaulted");
          region(w).com!.chron.push({ day, text: "The reeve has taken back the tollhouse workshop for rent unpaid." });
        }
      }
      const com = region(w).com;
      if (com?.moot?.matter && holderOf(w, "reeve")) {
        say(w, `The moot sits on the green at midday: ${com.moot.matter.by} has the drain put before it.`);
        schedule(w, day * DAY + 12 * HOUR, "moot.sit", "world");
        com.moot.sits = day * DAY + 12 * HOUR;
        schedule(w, day * DAY + 11 * HOUR, "moot.gather", "world");
        schedule(w, day * DAY + 13 * HOUR, "moot.rise", "world");
      }
    }
  });

  // A journal line written by the declared Chronicler (DEC-0065): words only, kept, with no effect on the world.
  engine.command("diary", {
    validate: (w, c) => (typeof c.text !== "string" || !c.text.trim() ? "nothing-to-write" : c.text.length > 800 ? "too-long" : null),
    apply: (w, c) => {
      const p = player(w);
      p.diary = [...(p.diary ?? []), { t: w.core.now, text: c.text.trim() }].slice(-40);
      logEvent(w, "diary", c.text.trim());
    },
  });
  engine.command("halt-activity", {
    validate: (w) => (player(w).activity ? null : "no-activity"),
    apply: (w) => {
      const p = player(w);
      // A piece half made waits on the anvil and can be taken up again (DEC-0008).
      if (p.activity!.kind === "make") p.unfinished = p.activity;
      p.activity = null;
      p.act = null; // the pending act.done finds no matching action and does nothing
      say(w, "You stop what you were doing.");
    },
  });

  // The bellows incident: an uncertain task with shown odds (DEC-0010).
  engine.command("patch", {
    validate: (w) => (player(w).pending === "bellows" ? null : "nothing-to-patch"),
    apply: (w, _c, ctx) => {
      const p = player(w);
      const r = check(w, p, BELLOWS);
      p.pending = null;
      learn(w, p, "smithing", { difficulty: BELLOWS.difficulty, band: r.band, certain: !!p.borrowed?.smithing });
      const head = `${BAND_WORDS[r.band]}. `;
      if (r.band === 4) credit(w, "fine-work");
      if (r.band === 0) credit(w, "spoiled-work");
      const day = Math.floor(w.core.now / DAY);
      // A good seam lasts; a poor one, or the smith's own hurried mend after a failure, less long.
      const com = region(w).com as any;
      if (com) com.bellowsSound = day + (r.band >= 3 ? 40 : 12) + worldDraw(w, r.band >= 3 ? 40 : 12, "bellows.hold", day);
      if (r.band === 4) {
        p.coins += 4;
        say(w, head + `Your stitches are tighter than the old seam. ${sn(w)} turns it over twice and pays four coppers more.`);
      } else if (r.band === 3) say(w, head + "The patch holds. The fire roars up again.");
      else if (r.band === 2) {
        p.fatigue = Math.min(100, p.fatigue + 6);
        say(w, head + "It holds, after two tries and a pricked thumb.");
      } else {
        p.activity = null;
        if (r.band === 0) p.coins = Math.max(0, p.coins - 8);
        say(w, head + (r.band === 0 ? `The awl tears the seam wide open. ${sn(w)} takes eight coppers for the leather and ends the shift.` : `The patch leaks air. ${sn(w)} waves you off; the shift is over.`));
        return r;
      }
      if (p.activity) space.begin(w, p, "work", 30 * MINUTE);
      return r;
    },
  });
  engine.command("leave-it", {
    validate: (w) => (player(w).pending === "bellows" ? null : "nothing-pending"),
    apply: (w) => {
      const p = player(w);
      p.pending = null;
      p.activity = null;
      say(w, `You tell ${sn(w)}, who grunts, fetches an awl, and ends the shift early.`);
      const com = region(w).com as any;
      const day = Math.floor(w.core.now / DAY);
      if (com) com.bellowsSound = day + 20 + worldDraw(w, 20, "bellows.hold", day);
    },
  });

  engine.command("talk", {
    validate: (w, c) => {
      const n = w.ents[c.npc] as Actor | undefined;
      return free(w) ?? (!n || n.kind !== "npc" ? "no-one-there" : !beside(player(w), n) ? "too-far" : null);
    },
    apply: (w, c) => {
      const n = w.ents[c.npc] as unknown as Person;
      deed(w, n, n.mem.length === 0 ? "met" : "talked", n.mem.length > 0);
      say(w, n.line);
    },
  });

  // The path between the common and the Holt (DEC-0062): an hour on foot each way.
  engine.command("walk", {
    validate: (w, c) => {
      const p = player(w);
      if (c.to !== "holt" && c.to !== "hollin") return "no-such-path";
      const [gx, gy] = c.to === "holt" ? HOLLIN_GATE : HOLT_GATE;
      const on = c.to === "holt" ? MAP_ID : HOLT_MAP;
      if (p.map !== on || Math.abs(p.x - gx) > 1 || Math.abs(p.y - gy) > 1) return "not-at-the-path";
      return free(w);
    },
    apply: (w, c) => {
      const p = player(w);
      p.path = [];
      say(w, c.to === "holt" ? "You take the path up past the last field-walls, north-west, toward the dark line of the Holt." : "You take the path out of the trees and down toward Hollin's smoke.");
      space.begin(w, p, "walk", WALK_TICKS, { to: c.to });
    },
  });

  engine.command("forage", {
    validate: (w, c) => free(w) ?? (!reach(player(w), c.x, c.y) ? "too-far" : !["reeds", "bracken"].includes(TERRAINS[here(w).tiles[c.y * here(w).w + c.x]].name) ? "nothing-to-gather" : null),
    apply: (w, c) => {
      const p = player(w);
      p.path = [];
      space.begin(w, p, "forage", 5 * MINUTE, { cx: c.x, cy: c.y });
    },
  });

  engine.command("lay-tinder", {
    validate: (w, c) => free(w) ?? (!reach(player(w), c.x, c.y) ? "too-far" : (player(w).inv.tinder ?? 0) < 1 ? "no-tinder" : space.cost(here(w), c.x, c.y) === 0 ? "cannot-reach" : null),
    apply: (w, c) => {
      const p = player(w);
      const m = here(w);
      p.inv.tinder -= 1;
      const e = env.env(m);
      e.fuel[c.y * m.w + c.x] = Math.min(100, e.fuel[c.y * m.w + c.x] + 30);
      say(w, "You lay a nest of dry reed-down.");
    },
  });

  // Ember Hand: the Heat principle, by gesture, at touch (SYS-MAGIC). Mana is spent at the start.
  engine.command("cast-ember", {
    validate: (w, c) => {
      const p = player(w);
      const m = here(w);
      if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return "out-of-map";
      return free(w) ?? (!reach(p, c.x, c.y) ? "too-far" : p.mana < emberCost(m, c.x, c.y) ? "not-enough-mana" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const m = here(w);
      const u = unlikelihood(m, c.x, c.y);
      p.path = [];
      p.mana -= 4 * u.mult;
      space.begin(w, p, "cast", 2 * SECOND, { cx: c.x, cy: c.y, mult: u.mult });
    },
  });

  // Quenching Palm: the Flow principle, by gesture, at touch. Taught, not known from the start.
  engine.command("cast-quench", {
    validate: (w, c) => {
      const p = player(w);
      const m = here(w);
      if (!p.tech?.quench) return "you-do-not-know-how";
      if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return "out-of-map";
      return free(w) ?? (!reach(p, c.x, c.y) ? "too-far" : p.mana < 5 ? "not-enough-mana" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      p.path = [];
      p.mana -= 5;
      space.begin(w, p, "quench", 2 * SECOND, { cx: c.x, cy: c.y });
    },
  });

  // A composed working. Spending past the reserve is allowed only when asked for, and is disclosed first.
  engine.command("cast", {
    validate: (w, c) => {
      const p = player(w);
      const m = here(w);
      if (!VERBS[c.verb as WorkVerb] || !WORK_FORMS[c.form as WorkForm] || ![1, 2, 3].includes(c.n)) return "no-such-working";
      if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return "out-of-map";
      if ((p.skills[VERBS[c.verb as WorkVerb].principle] ?? 0) < 1) return "you-do-not-know-the-principle";
      const st = c.store ? p.items.find((i) => i.id === c.store && i.form === "phial") : undefined;
      if (c.store && (!st || !st.mana)) return "the-store-is-empty";
      const plan = castPlan(w, c.verb, c.form, c.n, c.x, c.y, st?.mana ?? 0);
      return free(w) ?? (plan.dist > WORK_FORMS[c.form as WorkForm].range ? "too-far" : plan.over.short > 0 && !c.overdraw ? "not-enough-mana" : null);
    },
    apply: (w, c, ctx) => {
      const p = player(w);
      const st = c.store ? p.items.find((i) => i.id === c.store) : undefined;
      const plan = castPlan(w, c.verb, c.form, c.n, c.x, c.y, st?.mana ?? 0);
      p.path = [];
      // A store is spent first; the reserve makes up the rest.
      let need = plan.cost;
      if (st && st.mana) {
        const take = Math.min(st.mana, need);
        st.mana -= take;
        need -= take;
        say(w, `You break the seal and draw ${take} mana out of the phial${st.mana ? "" : ", emptying it"}.`);
      }
      if (plan.over.short > 0) {
        p.mana = 0;
        p.strain = plan.over.strain;
        say(w, `You reach past the end of your reserve and take the rest out of yourself (${plan.over.short} mana overdrawn).`);
        if (plan.over.capLoss > 0) {
          p.manaCap = Math.max(1, p.manaCap - plan.over.capLoss);
          say(w, `Something that was yours to spend is gone for good: your reserve will never again hold more than ${p.manaCap}.`);
        }
        if (plan.over.fatal) {
          p.pending = "dead";
          p.activity = null;
          say(w, "You spend the last of what you might have been. The working takes all of it, and there is no one left to finish it.");
          return void ctx.halt("death");
        }
      } else p.mana -= need;
      space.begin(w, p, "working", plan.ticks, { cx: c.x, cy: c.y, verb: c.verb, form: c.form, n: c.n, key: plan.key, diff: plan.difficulty, str: plan.strength, mult: plan.mult });
    },
  });
  function workingDone(w: World, a: Player, act: any, ctx: Ctx): void {
    const m = here(w);
    const verb = act.verb as WorkVerb;
    const v = VERBS[verb];
    const cx = act.cx as number, cy = act.cy as number;
    const r = check(w, a, { skill: v.principle, difficulty: act.diff, verb: "cast", target: `${act.key}@${cy * m.w + cx}`, window: 0 });
    learn(w, a, v.principle, { difficulty: act.diff, band: r.band });
    if (verb === "heat") {
      const ground = act.mult >= 6 ? "frozen" : act.mult >= 4 ? "soaked" : act.mult >= 2 ? "damp" : "dry";
      if (ground !== "dry" || a.facts?.["law.tendency.wet"]) observe(w, a, "law.tendency.wet", ground, 3, "tested");
    }
    if (r.band === 1) return void say(w, "Failure. The working comes apart before it takes. The mana is spent.");
    // A mishap is the same verb, weaker, in the wrong place: on yourself.
    const cells: [number, number][] = [];
    if (r.band === 0) cells.push([a.x, a.y]);
    else if (act.form === "field") for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cells.push([cx + dx, cy + dy]);
    else cells.push([cx, cy]);
    const s = r.band === 0 ? Math.floor(act.str / 2) : delivered(act.str, r.band);
    for (const [x, y] of cells) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      // Motion moves what is there, away from the caster; it does not touch heat or water.
      if (verb === "shove") {
        shove(w, a, x, y, s, r.band === 0);
        continue;
      }
      // Light is held in a place for a while; the environment's other laws are not involved.
      if (verb === "light" || verb === "dim") {
        setLight(m, y * m.w + x, verb, w.core.now + s * MINUTE);
        continue;
      }
      env.apply(w, m, x, y, verb, s);
      // Whoever stands there is in it too.
      if (a.x === x && a.y === y) {
        if (verb === "dry") a.wet = Math.max(0, (a.wet ?? 0) - s);
        if (verb === "wet") a.wet = Math.min(100, (a.wet ?? 0) + s);
      }
      if (verb === "heat" || verb === "chill") {
        for (const id in w.ents) {
          const b = w.ents[id] as any;
          if (b.kind !== "beast" || b.x !== x || b.y !== y || b.body.dead) continue;
          const temp = m.env!.temp[y * m.w + x];
          const sev = verb === "heat" && temp >= 150 ? harm(w, b.body, "heat", Math.floor(temp / 40), "working") : 0;
          // Beasts fear fire more than steel.
          testResolve(w, b.body, 30 + 10 * sev, "fire" + w.core.now);
          const burnt = speciesOf(b).burnt;
          if (b.body.dead) say(w, burnt[0]);
          else if (!canFight(b.body)) {
            b.calmUntil = w.core.now + 2 * HOUR;
            say(w, burnt[1]);
          } else if (sev > 0) enc.provoke(w, id, ctx);
          else say(w, burnt[2]);
        }
      }
    }
    if (r.band === 0) {
      a.fatigue = Math.min(100, a.fatigue + 8);
      return void say(w, `Disaster. The working turns in your hands: ${v.does} around you, not where you meant it.`);
    }
    say(w, `${BAND_WORDS[r.band]}. ${v.does.charAt(0).toUpperCase() + v.does.slice(1)}${r.band === 2 ? ", weakly" : ""}.`);
    // A composition done cleanly often enough becomes a technique of one's own (magic.md §1).
    if (r.band >= 3 && !knowsWorking(a, act.key)) {
      const tries = (a.tries ??= {});
      tries[act.key] = (tries[act.key] ?? 0) + 1;
      if (tries[act.key] >= REFINE_AFTER) {
        (a.tech ??= {})[act.key] = true;
        delete tries[act.key];
        say(w, "You have done this the same way often enough that it is no longer an attempt. It is a technique of your own now: surer, and cheaper.");
      }
    }
  }

  // Timed actions that resolve when they finish.
  const baseDone = engine.handlers["act.done"];
  engine.on("act.done", (w, id: string, ctx) => {
    const a = w.ents[id] as Player | undefined;
    const act = a && a.act && a.act.t1 === w.core.now ? a.act : null;
    if (a && act && a.kind === "player" && act.k === "fight") {
      a.act = null;
      return enc.onActDone(w, a as any, act as any, ctx);
    }
    if (a && act && a.kind === "player" && act.k === "working") workingDone(w, a, act, ctx);
    else if (a && act && a.kind === "player" && act.k === "walk") {
      a.act = null;
      const into = act.to === "holt";
      a.map = into ? HOLT_MAP : MAP_ID;
      [a.x, a.y] = into ? HOLT_GATE : HOLLIN_GATE;
      say(w, into ? "The Holt. Old oaks and birch, bracken to the knee, and a quiet that is not empty." : "The north corner of the common, and Hollin below you.");
      return void ctx.halt("arrived", { at: act.to });
    } else if (a && act && a.kind === "player" && act.k === "journey") {
      a.act = null;
      return landed(w, a, ctx);
    } else if (a && act && a.kind === "player" && act.k === "expedition") {
      a.act = null;
      return hallDone(w, a, act.way as string, ctx, (act.seen as string[]) ?? []);
    } else if (a && act && a.kind === "player" && act.k === "fit") {
      a.act = null;
      const part = act.part as "hearth" | "anvil";
      if (a.shop) {
        a.shop[part] = true;
        const at = part === "hearth" ? SHOP_HEARTH : SHOP_ANVIL;
        if (!w.ents["shop-" + part]) addEnt(w, "thing", { map: MAP_ID, x: at[0], y: at[1], name: part === "hearth" ? "your forge hearth" : "your anvil", type: "shop-" + part, glyph: part[0], solid: false }, "shop-" + part);
        say(w, part === "hearth" ? `The hearth is built and drawing.${a.shop.anvil ? "" : " It wants an anvil beside it."}` : `The anvil is set on its block.${a.shop.hearth ? "" : " It wants a hearth beside it."}`);
        if (fitted(a.shop)) say(w, "The back room is a workshop now: your own fire, your own anvil, no fee to anyone.");
      }
      return void ctx.halt("activity-ended");
    } else if (a && act && a.kind === "player" && act.k === "read") {
      a.act = null;
      const b = BOOKS[act.book as string];
      for (const [fact, stage] of Object.entries(b.topics)) learnFact(w, a, fact, stage, "read", b.title);
      say(w, `You close ${b.title}. Some of it you understood.`);
      return void ctx.halt("read");
    } else
    if (a && act && a.kind === "player") {
      const m = here(w);
      const cx = act.cx as number;
      const cy = act.cy as number;
      if (act.k === "cast") {
        const mult = act.mult as number;
        const r = check(w, a, { skill: "heat", difficulty: 15 + 5 * (mult - 1), verb: "ember", target: "c" + (cy * m.w + cx), window: 0 });
        learn(w, a, "heat", { difficulty: 15 + 5 * (mult - 1), band: r.band });
        // An experiment whether meant or not: the same working on different ground (SYS-KNOW §5).
        const ground = mult >= 6 ? "frozen" : mult >= 4 ? "soaked" : mult >= 2 ? "damp" : "dry";
        if (ground !== "dry" || a.facts?.["law.tendency.wet"]) observe(w, a, "law.tendency.wet", ground, 3, "tested");
        if (r.band >= 2) {
          env.apply(w, m, cx, cy, "heat", r.band === 4 ? 650 : r.band === 3 ? 520 : 320);
          say(w, `${BAND_WORDS[r.band]}. Heat gathers under your palm${r.band === 2 ? ", thin and wavering" : ""}.`);
          if (mult >= 2) contracts.progress(w, "hard workings", a.id, ctx);
        } else if (r.band === 1) say(w, "Failure. The warmth slips away before it gathers. The mana is spent.");
        else {
          env.apply(w, m, a.x, a.y, "heat", 120);
          a.fatigue = Math.min(100, a.fatigue + 10);
          say(w, "Disaster. The heat blooms in your own hand. You snatch it back, scorched.");
        }
      } else if (act.k === "quench") {
        const r = check(w, a, { skill: "flow", difficulty: 15, verb: "quench", target: "c" + (cy * m.w + cx), window: 0 });
        learn(w, a, "flow", { difficulty: 15, band: r.band });
        if (r.band >= 2) {
          const s = r.band === 4 ? 80 : r.band === 3 ? 60 : 35;
          env.apply(w, m, cx, cy, "wet", s);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (cx + dx >= 0 && cy + dy >= 0 && cx + dx < m.w && cy + dy < m.h) env.apply(w, m, cx + dx, cy + dy, "wet", Math.floor(s / 2));
          say(w, `${BAND_WORDS[r.band]}. Water beads out of the air and sheets down over the ground${r.band === 2 ? ", thinly" : ""}.`);
        } else if (r.band === 1) say(w, "Failure. The damp gathers and is gone again. The mana is spent.");
        else {
          env.apply(w, m, a.x, a.y, "wet", 40);
          a.fatigue = Math.min(100, a.fatigue + 5);
          a.wet = Math.max(a.wet ?? 0, 80);
          say(w, "Disaster. The water comes down on your own head, cold as the fen.");
        }
      } else if (act.k === "mend") {
        const it = a.items.find((i) => i.id === act.item);
        if (it) {
          const mk = FORMS[it.form].make;
          const diff = (mk?.difficulty ?? 25) - 10;
          const r = check(w, a, { skill: "smithing", difficulty: diff, verb: "mend", target: `${it.id}:${it.cond}`, window: 0 });
          learn(w, a, "smithing", { difficulty: diff, band: r.band });
          if (r.band === 0) {
            it.max = Math.max(0, it.max - 10);
            it.cond = Math.min(it.cond, it.max);
            say(w, `Disaster. You overheat the ${FORMS[it.form].name} and it will never be quite what it was.`);
          } else if (r.band === 1) say(w, "Failure. The work does not take. Nothing is worse, and nothing is better.");
          else {
            it.max = Math.max(it.cond, it.max - 3);
            it.cond = r.band === 2 ? Math.min(it.max, it.cond + Math.ceil((it.max - it.cond) / 2)) : it.max;
            say(w, `${BAND_WORDS[r.band]}. Your ${FORMS[it.form].name} is ${r.band === 2 ? "better than it was" : "as sound as it can be made"}.`);
          }
        }
      } else if (act.k === "forage") {
        const r = check(w, a, { skill: "foraging", difficulty: 20, verb: "forage", target: "c" + (cy * m.w + cx), window: HOUR });
        learn(w, a, "foraging", { difficulty: 20, parts100: 50, band: r.band, bonus: tutorBonus(w, a, "foraging") });
        if (r.band >= 2) {
          const n = r.band === 4 ? 2 : 1;
          a.inv.tinder = (a.inv.tinder ?? 0) + n;
          if (r.band === 2) a.fatigue = Math.min(100, a.fatigue + 3);
          say(w, `${BAND_WORDS[r.band]}. You gather ${n === 2 ? "two handfuls" : "a handful"} of ${TERRAINS[m.tiles[cy * m.w + cx]].name === "bracken" ? "dead bracken and dry twigs" : "dry reed-down"} for tinder.`);
        } else say(w, `${BAND_WORDS[r.band]}. Nothing here is dry enough. Try another stand, or come back later.`);
      }
    }
    baseDone(w, id, ctx);
  });

  // ----- the Leaning Stone: a Threshold that binds exchanges (SYS-EXCHANGE) -----
  contracts
    .kind("edge", {
      apply: (w, c, t) => void (player(w).edge = { skill: t.skill as string, add: t.add as number }),
      describe: (t) => `+${t.add} to your next ${t.skill} attempt`,
    })
    .kind("fatigue", {
      apply: (w, c, t) => void (player(w).fatigue = Math.min(100, player(w).fatigue + (t.add as number))),
      describe: (t) => `Fatigue +${t.add}, at once`,
    })
    .kind("effect", {
      apply: (w, c, t) => {
        addEffect(w, c.parties[0], { src: c.id, stat: t.stat as string, pct: t.pct as number, until: -1, label: c.title });
        const p = player(w);
        p.mana = Math.min(p.mana, manaCap(p));
      },
      revoke: (w, c) => removeEffectsFrom(w, c.parties[0], c.id),
      describe: (t) => `${t.label}: ${t.pct}% of normal while the trial lasts`,
    })
    .kind("borrow", {
      apply: (w, c, t) => {
        const p = player(w);
        addEffect(w, p.id, { src: c.id, stat: "skill." + t.skill, add: t.add as number, until: -1, label: "Borrowed" });
        p.borrowed = { ...(p.borrowed ?? {}), [t.skill as string]: true };
        p.borrowings = (p.borrowings ?? 0) + 1;
      },
      revoke: (w, c, t) => {
        const p = player(w);
        removeEffectsFrom(w, p.id, c.id);
        if (p.borrowed) delete p.borrowed[t.skill as string];
      },
      describe: (t) => `${t.skill} +${t.add}, lent by the smith you may yet become. While it is borrowed, practice teaches you nothing`,
    })
    .kind("dull", {
      apply: (w, c, t) => void addEffect(w, player(w).id, { src: c.id + ":price", stat: "skill." + t.skill, add: -(t.add as number), until: w.core.now + (t.days as number) * DAY, label: "Dulled" }),
      describe: (t) => `${t.skill} −${t.add} for ${t.days} days: the hand remembers a skill it has not earned and fumbles its own`,
    })
    .kind("manacap", {
      apply: (w, c, t) => {
        const p = player(w);
        p.manaCap += t.add as number;
        p.trialsDone = (p.trialsDone ?? 0) + 1;
      },
      describe: (t) => `Mana capacity +${t.add}, for good`,
    });

  engine.command("ask-stone", {
    validate: (w, c) => {
      const p = player(w);
      if (!near(p, 27, 6, 1)) return "too-far";
      const open = Object.values(w.contracts).some((k) => (k as Contract).form === c.form && ((k as Contract).state === "offered" || (k as Contract).state === "active"));
      if (open) return "already-bound";
      if (c.form === "trial" && (p.trialsDone ?? 0) >= 1) return "the-stone-is-silent";
      if (c.form === "bargain" && p.edge) return "already-holding-an-edge";
      return c.form === "bargain" || c.form === "trial" || c.form === "borrowing" ? free(w) : "unknown-form";
    },
    apply: (w, c) => {
      // A second borrowing from the same future costs more: the Law prices repetition (FND-META §5).
      const again = player(w).borrowings ?? 0;
      const k =
        c.form === "borrowing"
          ? contracts.offer(w, { form: "borrowing", parties: ["player"], binding: "the Leaning Stone (a Threshold)", title: "The Smith You May Become", grant: [{ kind: "borrow", skill: "smithing", add: 30 }], price: [{ kind: "dull", skill: "smithing", add: 8 + 4 * again, days: 3 + again }, { kind: "fatigue", add: 20 }], priceAt: "end", duration: DAY })
          : c.form === "bargain"
          ? contracts.offer(w, { form: "bargain", parties: ["player"], binding: "the Leaning Stone (a Threshold)", title: "The Sure Hand", grant: [{ kind: "edge", skill: "smithing", add: 25 }], price: [{ kind: "fatigue", add: 30 }], priceAt: "accept", duration: 0 })
          : contracts.offer(w, { form: "trial", parties: ["player"], binding: "the Leaning Stone (a Threshold)", title: "The Lean Season", grant: [{ kind: "effect", stat: "cap.mana", pct: 50, label: "Mana capacity" }], price: [], priceAt: "end", reward: [{ kind: "manacap", add: 4 }], duration: 0, need: 3, qualifies: "hard workings" });
      say(w, "You lay your hand on the Leaning Stone. Terms settle in your mind, exact as a ledger.");
      learnFact(w, player(w), "place.stone", 2, "seen");
      learnFact(w, player(w), "law.exchange.price", 2, "seen");
      learnFact(w, player(w), "law.exchange." + c.form, 2, "seen");
      return k.id;
    },
  });
  contracts.onChange = (w, c) => {
    if (c.state === "active") say(w, `Bound: ${c.title}.`);
    else if (c.state === "settled") say(w, `${c.title} is complete.`);
    if (c.parties[0] === "player" && (c.state === "settled" || (c.state === "active" && c.form === "bargain"))) {
      learnFact(w, player(w), "law.exchange." + c.form, 3, "tested");
      learnFact(w, player(w), "law.exchange.price", 3, "tested");
    }
    else if (c.state === "declined") say(w, "You take your hand away. Nothing is owed.");
  };

  // ----- environment meets people -----
  env.onEvent = (w, m, cell, event, ctx) => {
    const p = player(w);
    if (event === "ignited" && p.map === m.id && reach(p, cell % m.w, Math.floor(cell / m.w), 5) && (p.alertUntil ?? 0) <= w.core.now) {
      p.alertUntil = w.core.now + 2 * MINUTE;
      say(w, "Fire catches nearby.");
      ctx.halt("danger", { kind: "fire", cell });
    }
  };
  env.onStep = (w, m, ctx) => {
    const p = player(w);
    const e = m.env;
    if (e && e.st[p.y * m.w + p.x] === BURNING) {
      p.fatigue = Math.min(100, p.fatigue + 12);
      say(w, "You are standing in fire. It hurts.");
      ctx.halt("danger", { kind: "burning" });
    }
  };

  // ----- slow recovery, once a game minute -----
  recurring(engine, "regen", MINUTE, (w, _id, index, ctx) => {
    const p = player(w);
    enc.minute(w, ctx);
    theft?.minute(w, ctx);
    // An Oshen in open water, or soaked by rain, has wetted their skin for the day (DEC-0067).
    if (p.swims) {
      const m = here(w);
      if (TERRAINS[m.tiles[p.y * m.w + p.x]]?.liquid) p.wet = 100;
      if ((p.wet ?? 0) >= 30) p.soaked = Math.floor(w.core.now / DAY);
    }
    // Aboard, there is nothing to do but sleep, eat what the bargemen eat and watch the banks go by.
    const aboard = !!p.act && p.act.k === "journey";
    if (aboard && index % 60 === 0 && p.nourish < 50) p.nourish = 50;
    const resting = (!!p.activity && p.activity.kind === "rest") || aboard;
    // Strain mends slowly, faster at rest; nothing comes back into the reserve until it has.
    if ((p.strain ?? 0) > 0) {
      if (index % (resting ? 5 : 20) === 0) p.strain!--;
      if (p.strain === 0) say(w, "The hollow ache behind your breastbone is gone. Your reserve begins to fill again.");
    } else if (index % 5 === 0 && p.mana < manaCap(p) && !(p.act && (p.act.k === "cast" || p.act.k === "working"))) p.mana++;
    // Still nights at the fen's edge: the lights over the Greyfen are held light, and can be learned from (DEC-0044).
    const seekingTrace = stageOf(p, "hist.keeper") >= 2 && stageOf(p, "hist.terms") < 2;
    if (index % 30 === 0 && !resting && (!p.skills.light || seekingTrace) && calendar(w.core.now).slot === "night" && !["rain", "storm"].includes(region(w).com?.wx.kind ?? "")) {
      const m = here(w);
      let fen = false;
      for (let dy = -3; dy <= 3 && !fen; dy++) for (let dx = -3; dx <= 3; dx++) {
        const x = p.x + dx, y = p.y + dy;
        if (x >= 0 && y >= 0 && x < m.w && y < m.h && TERRAINS[m.tiles[y * m.w + x]].name === "marsh water") fen = true;
      }
      // One who knows her name and calls it over the water on a still night may see Thessane's Trace (DEC-0054).
      if (fen && stageOf(p, "hist.keeper") >= 2 && stageOf(p, "hist.terms") < 2) {
        say(w, "You say her name over the water, as the song does. Out by the Pool one of the lights stands up into the shape of a woman, and for a while you see what she saw: the last ledger-men gone east, the recall order on the desk, her hand on the sluice. Then the door, and what she set on it.");
        learnFact(w, p, "hist.terms", 2, "seen", "Thessane's Trace");
        learnFact(w, p, "hist.way", 2, "seen", "Thessane's Trace");
      }
      if (fen && !p.skills.light && observe(w, p, "principle.light", "n" + Math.floor(w.core.now / DAY), 2, "seen")) {
        if (stageOf(p, "principle.light") >= 2) {
          p.skills.light = 1;
          say(w, "You watch the lights over the fen until you are sure: nothing is burning out there. The light is being held. You think you could hold some yourself, a little.");
        } else say(w, "Out over the Greyfen, low over the water, lights. Not lanterns. They do not flicker.");
      }
    }
    // Rain turned aside over open water at the fen's edge: the route to Flow by observation (DEC-0051).
    if (index % 30 === 0 && !aboard && !p.skills.flow && ["rain", "storm"].includes(region(w).com?.wx.kind ?? "")) {
      const m = here(w);
      let fen = false;
      for (let dy = -2; dy <= 2 && !fen; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = p.x + dx, y = p.y + dy;
        if (x >= 0 && y >= 0 && x < m.w && y < m.h && TERRAINS[m.tiles[y * m.w + x]].name === "marsh water") fen = true;
      }
      if (fen) observe(w, p, "principle.flow", "d" + Math.floor(w.core.now / DAY), 2, "seen");
    }
    // A principle understood well enough, by whatever route, can be begun (DEC-0051).
    if (index % 10 === 0)
      for (const [k, word] of [["flow", "steer water"], ["light", "hold a little light"], ["motion", "push without your hands"]] as const)
        if (!p.skills[k] && stageOf(p, "principle." + k) >= 2) {
          p.skills[k] = 1;
          say(w, `You think you could ${word} yourself now, a little.`);
        }
    const began = needsMinute(w, p, index, resting && near(p, 7, 18, 1), resting);
    // Past all endurance the body takes its sleep where it stands (character-progression.md §4).
    if (p.fatigue >= 100 && !resting && !p.fight && !p.pending && (!p.act || p.act.k === "move" || p.act.k === "idle")) {
      p.path = [];
      p.activity = { kind: "rest", parts: 16, done: 0 };
      say(w, "You cannot keep your eyes open. You go down where you stand and sleep like the dead.");
      space.begin(w, p, "rest", 30 * MINUTE);
      return void ctx.halt("collapsed");
    }
    // Warmth, every ten minutes: the air where you stand, what you wear, and how wet it is.
    if (index % 10 === 0 && p.pending !== "dead") {
      const m = here(w);
      const i = p.y * m.w + p.x;
      const ground = m.env ? m.env.temp[i] : m.ambient;
      const moist = m.env ? m.env.moist[i] : 0;
      const cal = calendar(w.core.now);
      const abed = !!p.activity && p.activity.kind === "rest" && near(p, 7, 18, 1);
      const wx = region(w).com?.wx;
      // Rain soaks whoever is out in it; a cloak sheds half. Standing water soaks through at once.
      // A roof keeps the rain off and the wind out; a working forge warms its whole shop.
      const roofed = space.terrains[m.tiles[i]].name === "plank floor" || aboard; // under the barge's awning
      // A book carried in the wet rots: ink runs, leaves stick (DEC-0051).
      if ((p.wet ?? 0) >= 60)
        for (const b of p.items.filter((x) => BOOKS[x.form])) {
          b.cond = Math.max(0, b.cond - 1);
          if (b.cond === 0) {
            p.items = p.items.filter((x) => x !== b);
            say(w, `${BOOKS[b.form].title.charAt(0).toUpperCase() + BOOKS[b.form].title.slice(1)} has soaked through; the leaves have run to grey pulp.`);
          }
        }
      const forgeLit = roofed && near(p, 14, 3, 3) && cal.slot !== "night" && !forgeShut(w);
      const rain = !wx || roofed ? 0 : wornItems(p).some((i) => i.form === "cloak") ? Math.floor(wx.rain / 2) : wx.rain;
      if (moist >= 50) p.wet = Math.max(p.wet ?? 0, moist - 20);
      if ((p.wet ?? 0) < rain) p.wet = Math.min(rain, (p.wet ?? 0) + 5);
      else if ((p.wet ?? 0) > rain && moist < 50) p.wet = Math.max(rain, p.wet! - (ground >= 30 ? 8 : 2));
      const felt = ground + airOffset(cal.month, cal.slot) + (wx?.temp ?? 0) + warmthOf(wornItems(p), p.wet ?? 0) - Math.floor((p.wet ?? 0) / 10) + (roofed ? 5 : 0) + (forgeLit ? 12 : 0) + (abed ? 8 : 0);
      if ((p.wet ?? 0) >= 30 && felt < 18 && wornItems(p).some((i) => i.mats[0] === "wool")) learnFact(w, p, "method.wet-wool", 2, "seen");
      const c = coldStep(p, felt);
      if (c === "cold") say(w, "You are cold.");
      if (c === "chilled") say(w, "You are shivering hard. Your fingers are clumsy with it.");
      if (c === "freezing") say(w, "You can no longer feel your hands or your feet, and you have stopped shivering. Find fire or shelter now.");
      if (c === "dead") {
        p.pending = "dead";
        p.activity = null;
        p.fight = null;
        say(w, "The cold has had you too long. You sit down to rest a moment, and the moment does not end.");
        return void ctx.halt("death");
      }
    }
    if (began === "hungry") say(w, "You are hungry.");
    if (began === "starving") say(w, "You are weak with hunger. You must eat.");
    // Being among the town on a festival day lifts the spirits, once (DEC-0060).
    if (index % 60 === 0 && p.pending !== "dead") {
      const day = Math.floor(w.core.now / DAY);
      const fest = festivalOn(day);
      const hour = Math.floor((w.core.now % DAY) / HOUR);
      if (fest && p.festDay !== day && hour >= 10 && hour < 20 && near(p, GREEN_AT[0], GREEN_AT[1], 5)) {
        p.festDay = day;
        p.spirits = Math.min(100, p.spirits + 10);
        say(w, `You spend a while in the crowd for ${fest.name}. It does you good.`);
      }
    }
    if (index % 1440 === 0) pruneAttempts(w, (k) => (k.includes("|forage|") ? HOUR : k.includes("|patch|") ? DAY : 0));
  });

  // Commands that say something of the player (DEC-0068): tagged once each, after they apply.
  for (const k of Object.keys(TAGS)) {
    if (!k.startsWith("cmd:")) continue;
    const def = engine.commands[k.slice(4)];
    if (!def) continue;
    const apply = def.apply;
    def.apply = (w, c, ctx) => {
      // Breaking off a rest says nothing; abandoning work does.
      const counts = k !== "cmd:halt-activity" || ["work", "make"].includes((player(w) as any).activity?.kind);
      const r = apply(w, c, ctx);
      if (counts) mark(w, player(w) as any, k, (t) => say(w, t));
      return r;
    };
  }

  return { engine, space, env, contracts, fightView: enc.view };
}

export const BELLOWS: CheckSpec = { skill: "smithing", difficulty: 30, verb: "patch", target: "bellows", window: DAY };

export function newWorld(seed: number): World {
  const w = createWorld(seed);
  w.core.now = START_TICK;
  const W = MAP_ROWS[0].length;
  const tiles: number[] = [];
  for (const row of MAP_ROWS) for (const ch of row) tiles.push(Math.max(0, TERRAINS.findIndex((t) => t.ch === ch)));
  const m: GridMap = { id: MAP_ID, w: W, h: MAP_ROWS.length, tiles, ambient: 12, wind: [1, 0], active: [] };
  w.maps[MAP_ID] = m;
  const p: Omit<Player, "id" | "kind"> = { map: MAP_ID, x: 8, y: 18, name: "You", attrs: { ...DEFAULT_ATTRS }, skills: { smithing: 12, foraging: 8, heat: 14, blades: 10, evasion: 15, persuasion: 12 }, lu: {}, nourish: 60, spirits: 50, mana: 20, manaCap: 20, fatigue: 10, coins: 20, inv: { tinder: 1, bread: 2 }, items: [makeItem("i1", "hedge-knife", 2, undefined, 80), makeItem("i2", "shirt", 2, undefined, 70), makeItem("i3", "hose", 2, undefined, 70), makeItem("i4", "shoes", 2, undefined, 70)], worn: ["i2", "i3", "i4"], wield: "i1", itemSeq: 4, cold: 0, wet: 0, facts: startingFacts(START_TICK) };
  addEnt(w, "player", p as any, "player");
  for (const t of THINGS) addThing(w, t);
  NPCS.forEach((n, i) => {
    addEnt(w, "npc", { map: MAP_ID, x: n.x, y: n.y, name: n.name, born: -(n.age * 360 + worldDraw(w, 360, "born", n.id)), line: n.line, heals: n.id === "mira", goal: n.goal, teaches: n.teaches, teaching: n.teaching, shows: n.shows, lends: n.lends, ...personProps(w, n.id) }, n.id);
    schedule(w, START_TICK + 1 + i, "npc.start", n.id);
  });
  addSow(w, addEnt as any, MAP_ID, 33, 14);
  schedule(w, START_TICK + MINUTE, "regen", "world");
  w.regions[REGION_ID_] = newRegion(0);
  (w.regions[REGION_ID_] as any).com = newCommunity(w, REGION_ID_);
  (w.regions[REGION_ID_] as any).com.offices = newOffices();
  (w.regions[REGION_ID_] as any).com.fen = newFen();
  (w.regions[REGION_ID_] as any).com.moot = newMoot();
  schedule(w, DAY + 6 * HOUR, "dawn", "world");
  addFolk(w);
  fillOpenOffices(w, 0);
  installTrade(w, 0);
  (w.regions[REGION_ID_] as any).com.hall = newHall(w);
  addPort(w, addEnt as any, 0, (id) => personProps(w, id), TERRAINS).forEach((id, i) => schedule(w, START_TICK + 20 + i, "npc.start", id));
  (w.regions[REGION_ID_] as any).holt = addHolt(w, addEnt as any, addWolf as any, TERRAINS);
  schedule(w, 3 * HOUR + DAY, "region.day", "world");
  say(w, "Dawn over Hollin, the 1st of Icebreak, 812 UA. Mist stands on the Greyfen. You have twenty coppers, two small loaves, a hedge-knife, a pinch of tinder, and a little skill with warmth.");
  return w;
}
