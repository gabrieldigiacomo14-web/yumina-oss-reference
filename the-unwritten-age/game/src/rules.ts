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
import { BAND_WORDS, FUELS, MAP_ROWS, NPCS, TERRAINS, THINGS } from "./data.ts";
import { GOOD, isMarketDay, marketDay, money, newRegion, PENNY, quote, region, REGION_ID as REGION_ID_ } from "./market.ts";
import { addSow, installEncounters } from "./encounter.ts";
import type { FightState, FightView } from "./encounter.ts";
import type { Fighter } from "./combat.ts";
import { deed, installPeople, personProps, tutorBonus } from "./people.ts";
import type { Person } from "./people.ts";
import { attrMod, bodyPenalty, DEFAULT_ATTRS, eat, learn, needsMinute } from "./character.ts";

export const START_YEAR = 812;
export const START_TICK = 6 * HOUR; // the first morning, at dawn
export const MAP_ID = "hollin-east";

export interface Player extends Actor {
  name: string;
  attrs: Record<string, number>;
  skills: Record<string, number>;
  lu: Record<string, number>;
  learnDay?: { day: number; total: number; by: Record<string, number> };
  nourish: number;
  spirits: number;
  mana: number;
  manaCap: number;
  fatigue: number;
  coins: number;
  inv: Record<string, number>;
  /** a one-use advantage bought by a bargain */
  edge?: { skill: string; add: number } | null;
  activity?: { kind: string; parts: number; done: number } | null;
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

function near(a: { x: number; y: number }, x: number, y: number, r: number = 1): boolean {
  return Math.abs(a.x - x) <= r && Math.abs(a.y - y) <= r;
}

export interface CheckSpec {
  skill: string;
  difficulty: number;
  verb: string;
  target: string;
  window: number;
}

function baseOf(p: Player, c: CheckSpec): number {
  const edge = p.edge && p.edge.skill === c.skill ? p.edge.add : 0;
  return skillOf(p, c.skill) + attrMod(p, c.skill) + edge + bodyPenalty(p) - c.difficulty;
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

export function createGame(): Game {
  const engine = new Engine();
  const space = new Space(engine, TERRAINS);
  const env = new Environment(engine, space, FUELS);
  const contracts = new Contracts(engine);
  installEffects(engine);
  const map = (w: World) => w.maps[MAP_ID] as GridMap;
  const enc = installEncounters(engine, space, MAP_ID);
  const folk = installPeople(engine, space);
  const dorn = (w: World) => w.ents.dorn as unknown as Person;
  space.onEnter = (w, a, ctx) => {
    if (a.kind === "player") enc.onPlayerMoved(w, a as any, ctx);
  };

  // ----- people -----
  space.onReady = (w, a, ctx) => {
    if (a.kind === "player") return playerReady(w, a as Player, ctx);
    if (a.kind !== "npc") return;
    const def = NPCS.find((n) => n.id === a.id);
    const n = ((a.n as number) ?? 0) + 1;
    a.n = n;
    if (def) {
      const [tx, ty] = def.schedule[calendar(w.core.now).slot];
      if (!near(a, tx, ty, 0)) {
        const path = space.findPath(w, a.map, a.x, a.y, tx, ty);
        if (path && path.length) {
          a.path = path.slice(0, 12);
          const c = a.path[0];
          const m = map(w);
          if (space.canStep(w, a, (c % m.w) - a.x, Math.floor(c / m.w) - a.y) === null) return space.next(w, a, ctx);
          a.path = [];
        }
      }
    }
    space.begin(w, a, "idle", 30 * SECOND + worldDraw(w, 60 * SECOND, "idle", a.id, n));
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
      // Three ten-minute parts set by the master to suit the hand, under his eye (teacher +35).
      for (let i = 0; i < 3; i++) learn(w, p, "smithing", { difficulty: (p.skills.smithing ?? 0) + 5, bonus: 35, certain: !!p.borrowed?.smithing });
      say(w, `Half an hour at the bellows and the anvil. Dorn drops a farthing in your palm. (${act.done}/${act.parts})`);
      const day = Math.floor(w.core.now / DAY);
      if (act.done === 2 && worldDraw(w, 100, "bellows", day) < 60 && attemptsUsed(w, { actor: p.id, verb: "patch", target: "bellows", window: DAY }) === 0) {
        p.pending = "bellows";
        say(w, "The bellows wheeze and go slack: the old leather has split along the seam.");
        return ctx.halt("choice", { kind: "bellows" });
      }
      if (p.fatigue >= 90) {
        p.activity = null;
        say(w, "Your arms are shaking. Dorn sends you off before you spoil the work.");
        return ctx.halt("activity-ended");
      }
    } else if (act.kind === "rest") {
      const bed = near(p, 7, 18, 1);
      p.fatigue = Math.max(0, p.fatigue - (bed ? 6 : 3));
      p.mana = Math.min(manaCap(p), p.mana + 3);
      if (p.fatigue === 0 && p.mana >= manaCap(p)) {
        p.activity = null;
        say(w, "You are rested.");
        return ctx.halt("activity-ended");
      }
    }
    if (act.done >= act.parts) {
      p.activity = null;
      if (act.kind === "work") deed(w, dorn(w), "worked-shift");
      say(w, act.kind === "work" ? "The shift is done." : "You get up.");
      return ctx.halt("activity-ended");
    }
    space.begin(w, p, act.kind, 30 * MINUTE);
  }

  const free = (w: World): string | null => {
    const p = player(w);
    return p.pending ? "decide-first" : p.act && p.act.k !== "move" ? "busy" : null;
  };

  engine.command("work", {
    validate: (w) => free(w) ?? (!near(player(w), 14, 3, 1) ? "not-at-forge" : calendar(w.core.now).slot === "night" ? "forge-is-cold" : player(w).fatigue >= 90 ? "too-tired" : null),
    apply: (w) => {
      const p = player(w);
      p.path = [];
      p.activity = { kind: "work", parts: 4, done: 0 };
      say(w, "You tie on the leather apron and take the bellows.");
      space.begin(w, p, "work", 30 * MINUTE);
    },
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
    return !near(player(w), 16, 9, 1) ? "not-at-the-stall" : slot === "night" || slot === "evening" ? "the-stall-is-shut" : null;
  };
  engine.command("buy", {
    validate: (w, c) => {
      const g = GOOD[c.good];
      if (!g) return "no-such-good";
      const q = quote(w, g.id, Math.floor(w.core.now / DAY));
      return free(w) ?? atStall(w) ?? (region(w).stock[g.id] < 1 ? "none-for-sale" : player(w).coins < q.buy ? "cannot-afford" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const r = region(w);
      const q = quote(w, c.good, Math.floor(w.core.now / DAY)).buy;
      p.coins -= q;
      r.purse += q;
      r.stock[c.good] -= 1;
      p.inv[c.good] = (p.inv[c.good] ?? 0) + 1;
      say(w, `You buy a ${GOOD[c.good].name} for ${money(q)}.`);
    },
  });
  engine.command("sell", {
    validate: (w, c) => {
      const g = GOOD[c.good];
      if (!g) return "no-such-good";
      const q = quote(w, g.id, Math.floor(w.core.now / DAY));
      return free(w) ?? atStall(w) ?? ((player(w).inv[g.id] ?? 0) < 1 ? "nothing-to-sell" : q.sell < 1 ? "worth-nothing-here" : region(w).purse < q.sell ? "dealers-have-no-coin" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const r = region(w);
      const q = quote(w, c.good, Math.floor(w.core.now / DAY)).sell;
      p.coins += q;
      r.purse -= q;
      r.stock[c.good] += 1;
      p.inv[c.good] -= 1;
      say(w, `You sell a ${GOOD[c.good].name} for ${money(q)}.`);
    },
  });
  // The daily regional event, at three in the morning (SYS-SIM §2).
  recurring(engine, "region.day", DAY, (w, _id, _index, ctx) => {
    const day = Math.floor(w.core.now / DAY);
    marketDay(region(w), day);
    enc.day(w);
    folk.day(w);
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
    if (isMarketDay(day)) say(w, "It is the sixth day: market day in Hollin.");
  });

  engine.command("halt-activity", {
    validate: (w) => (player(w).activity ? null : "no-activity"),
    apply: (w) => {
      const p = player(w);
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
      if (r.band === 4) deed(w, dorn(w), "fine-work");
      if (r.band === 0) deed(w, dorn(w), "spoiled-work");
      if (r.band === 4) {
        p.coins += PENNY;
        say(w, head + "Your stitches are tighter than the old seam. Dorn turns it over twice and pays a copper more.");
      } else if (r.band === 3) say(w, head + "The patch holds. The fire roars up again.");
      else if (r.band === 2) {
        p.fatigue = Math.min(100, p.fatigue + 6);
        say(w, head + "It holds, after two tries and a pricked thumb.");
      } else {
        p.activity = null;
        if (r.band === 0) p.coins = Math.max(0, p.coins - 2 * PENNY);
        say(w, head + (r.band === 0 ? "The awl tears the seam wide open. Dorn takes two coppers for the leather and ends the shift." : "The patch leaks air. Dorn waves you off; the shift is over."));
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
      say(w, "You tell Dorn. He grunts, fetches his own awl, and the shift ends early.");
    },
  });

  engine.command("talk", {
    validate: (w, c) => {
      const n = w.ents[c.npc] as Actor | undefined;
      return free(w) ?? (!n || n.kind !== "npc" ? "no-one-there" : !near(player(w), n.x, n.y) ? "too-far" : null);
    },
    apply: (w, c) => {
      const n = w.ents[c.npc] as unknown as Person;
      deed(w, n, n.mem.length === 0 ? "met" : "talked", n.mem.length > 0);
      say(w, n.line);
    },
  });

  engine.command("forage", {
    validate: (w, c) => free(w) ?? (!near(player(w), c.x, c.y) ? "too-far" : TERRAINS[map(w).tiles[c.y * map(w).w + c.x]].name !== "reeds" ? "nothing-to-gather" : null),
    apply: (w, c) => {
      const p = player(w);
      p.path = [];
      space.begin(w, p, "forage", 5 * MINUTE, { cx: c.x, cy: c.y });
    },
  });

  engine.command("lay-tinder", {
    validate: (w, c) => free(w) ?? (!near(player(w), c.x, c.y) ? "too-far" : (player(w).inv.tinder ?? 0) < 1 ? "no-tinder" : space.cost(map(w), c.x, c.y) === 0 ? "cannot-reach" : null),
    apply: (w, c) => {
      const p = player(w);
      const m = map(w);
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
      const m = map(w);
      if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return "out-of-map";
      return free(w) ?? (!near(p, c.x, c.y) ? "too-far" : p.mana < emberCost(m, c.x, c.y) ? "not-enough-mana" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      const m = map(w);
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
      const m = map(w);
      if (!p.tech?.quench) return "you-do-not-know-how";
      if (c.x < 0 || c.y < 0 || c.x >= m.w || c.y >= m.h) return "out-of-map";
      return free(w) ?? (!near(p, c.x, c.y) ? "too-far" : p.mana < 5 ? "not-enough-mana" : null);
    },
    apply: (w, c) => {
      const p = player(w);
      p.path = [];
      p.mana -= 5;
      space.begin(w, p, "quench", 2 * SECOND, { cx: c.x, cy: c.y });
    },
  });

  // Timed actions that resolve when they finish.
  const baseDone = engine.handlers["act.done"];
  engine.on("act.done", (w, id: string, ctx) => {
    const a = w.ents[id] as Player | undefined;
    const act = a && a.act && a.act.t1 === w.core.now ? a.act : null;
    if (a && act && a.kind === "player" && act.k === "fight") {
      a.act = null;
      return enc.onActDone(w, a as any, act as any, ctx);
    }
    if (a && act && a.kind === "player") {
      const m = map(w);
      const cx = act.cx as number;
      const cy = act.cy as number;
      if (act.k === "cast") {
        const mult = act.mult as number;
        const r = check(w, a, { skill: "heat", difficulty: 15 + 5 * (mult - 1), verb: "ember", target: "c" + (cy * m.w + cx), window: 0 });
        learn(w, a, "heat", { difficulty: 15 + 5 * (mult - 1), band: r.band });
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
          say(w, "Disaster. The water comes down on your own head, cold as the fen.");
        }
      } else if (act.k === "forage") {
        const r = check(w, a, { skill: "foraging", difficulty: 20, verb: "forage", target: "c" + (cy * m.w + cx), window: HOUR });
        learn(w, a, "foraging", { difficulty: 20, parts100: 50, band: r.band, bonus: tutorBonus(w, a, "foraging") });
        if (r.band >= 2) {
          const n = r.band === 4 ? 2 : 1;
          a.inv.tinder = (a.inv.tinder ?? 0) + n;
          if (r.band === 2) a.fatigue = Math.min(100, a.fatigue + 3);
          say(w, `${BAND_WORDS[r.band]}. You gather ${n === 2 ? "two handfuls" : "a handful"} of dry reed-down for tinder.`);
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
      return k.id;
    },
  });
  contracts.onChange = (w, c) => {
    if (c.state === "active") say(w, `Bound: ${c.title}.`);
    else if (c.state === "settled") say(w, `${c.title} is complete.`);
    else if (c.state === "declined") say(w, "You take your hand away. Nothing is owed.");
  };

  // ----- environment meets people -----
  env.onEvent = (w, m, cell, event, ctx) => {
    const p = player(w);
    if (event === "ignited" && near(p, cell % m.w, Math.floor(cell / m.w), 5) && (p.alertUntil ?? 0) <= w.core.now) {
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
    if (index % 5 === 0 && p.mana < manaCap(p) && !(p.act && p.act.k === "cast")) p.mana++;
    const began = needsMinute(w, p, index, !!p.activity && p.activity.kind === "rest" && near(p, 7, 18, 1));
    if (began === "hungry") say(w, "You are hungry.");
    if (began === "starving") say(w, "You are weak with hunger. You must eat.");
    if (index % 1440 === 0) pruneAttempts(w, (k) => (k.includes("|forage|") ? HOUR : k.includes("|patch|") ? DAY : 0));
  });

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
  const p: Omit<Player, "id" | "kind"> = { map: MAP_ID, x: 8, y: 18, name: "You", attrs: { ...DEFAULT_ATTRS }, skills: { smithing: 12, foraging: 8, heat: 14, blades: 10, evasion: 15, persuasion: 12 }, lu: {}, nourish: 60, spirits: 50, mana: 20, manaCap: 20, fatigue: 10, coins: 5 * PENNY, inv: { tinder: 1, bread: 2 } };
  addEnt(w, "player", p as any, "player");
  for (const t of THINGS) addEnt(w, "thing", { map: MAP_ID, x: t.x, y: t.y, name: t.name, type: t.kind, glyph: t.glyph, solid: t.solid ?? false }, t.id);
  NPCS.forEach((n, i) => {
    addEnt(w, "npc", { map: MAP_ID, x: n.x, y: n.y, name: n.name, line: n.line, heals: n.id === "mira", goal: n.goal, teaches: n.teaches, teaching: n.teaching, shows: n.shows, lends: n.lends, ...personProps(w, n.id) }, n.id);
    schedule(w, START_TICK + 1 + i, "npc.start", n.id);
  });
  addSow(w, addEnt as any, MAP_ID, 33, 14);
  schedule(w, START_TICK + MINUTE, "regen", "world");
  w.regions[REGION_ID_] = newRegion(0);
  schedule(w, 3 * HOUR + DAY, "region.day", "world");
  say(w, "Dawn over Hollin, the 1st of Icebreak, 812 UA. Mist stands on the Greyfen. You have five coppers, two small loaves, a hedge-knife, a pinch of tinder, and a little skill with warmth.");
  return w;
}
