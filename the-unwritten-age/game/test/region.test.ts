import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { HOUR, DAY } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import type { GridMap } from "../../uwe/src/space.ts";
import { createGame, emberCost, MAP_ID, newWorld, player } from "../src/rules.ts";
import { region } from "../src/market.ts";
import { answer } from "../src/people.ts";
import { headcount, healthDay, membersOf, personDay, newCommunity, weatherFor, weatherLine, weatherSeason } from "../src/region.ts";
import type { WeatherKind } from "../src/region.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);

test("weather: the same day is the same in every load; it lingers; each season has its own", () => {
  const w = newWorld(4);
  const w2 = newWorld(4);
  assert.equal(weatherFor(w, "r", 0).kind, "fog", "the first morning is the one the opening describes");
  const year: WeatherKind[] = [];
  let prev: WeatherKind | undefined;
  let same = 0;
  for (let d = 1; d <= 360; d++) {
    const x = weatherFor(w, "r", d, prev);
    assert.deepEqual(x, weatherFor(w2, "r", d, prev));
    if (x.kind === prev) same++;
    year.push(x.kind);
    prev = x.kind;
  }
  assert.ok(same > 150 && same < 280, "weather lingers but turns: " + same);
  const count = (from: number, to: number, k: WeatherKind) => year.slice(from, to).filter((x) => x === k).length;
  assert.equal(count(120, 210, "snow") + count(120, 210, "frost"), 0, "no snow or frost in high summer");
  assert.ok(count(300, 360, "snow") + count(300, 360, "frost") > 10, "the last two months are winter");
  assert.deepEqual([weatherSeason(0), weatherSeason(45), weatherSeason(150), weatherSeason(250), weatherSeason(330)], [0, 1, 2, 3, 0]);
  // The sky warns of a turn for the worse.
  const line = weatherLine({ kind: "clear", temp: 0, rain: 0, wind: [1, 0] }, { kind: "storm", temp: 0, rain: 70, wind: [1, 0] });
  assert.ok(line.includes("Foul weather tomorrow"));
  const unread = weatherLine({ kind: "clear", temp: 0, rain: 0, wind: [1, 0] }, { kind: "storm", temp: 0, rain: 70, wind: [1, 0] }, () => false);
  assert.ok(unread.includes("swifts are flying low") && !unread.includes("tomorrow"), "the untaught see the sky but not its meaning");
  assert.ok(!weatherLine({ kind: "storm", temp: 0, rain: 70, wind: [1, 0] }, { kind: "storm", temp: 0, rain: 70, wind: [1, 0] }).includes("tomorrow"));
});

test("rain: wets the open ground and whoever is out in it, makes fire dearer, and stays off what is under a roof", () => {
  // Find a world whose second day is wet.
  let seed = 1;
  while (!["rain", "storm"].includes(weatherFor(newWorld(seed), "sallow-mid", 1, "fog").kind)) seed++;
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w);
  const m = w.maps[MAP_ID] as GridMap;
  p.x = 12;
  p.y = 11;
  const dry = emberCost(m, 12, 12);
  run(g, w, DAY + 8 * HOUR);
  const com = region(w).com!;
  assert.ok(com.wx.rain >= 40);
  assert.ok(w.log.some((e) => String(e.d).startsWith("Rain since before dawn") || String(e.d).startsWith("Wind and hard rain")), "the day's weather is told at first light");
  assert.ok(m.env!.moist[12 * m.w + 12] >= 35, "open ground is soaked");
  assert.equal(m.env!.moist[18 * m.w + 8], 0, "the floor by the cot is dry");
  assert.ok(emberCost(m, 12, 12) > dry, "the Ember Hand costs more on rain-soaked ground");
  assert.ok(p.wet! >= 35, "out in it without a cloak: " + p.wet);
  // The same morning under a cloak, and under a roof.
  const cloaked = newWorld(seed);
  const pc = player(cloaked);
  pc.x = 12;
  pc.y = 11;
  pc.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
  pc.worn.push("tc");
  const g2 = createGame();
  run(g2, cloaked, DAY + 8 * HOUR);
  assert.ok(pc.wet! <= p.wet! / 2 + 1, "a cloak sheds half: " + pc.wet);
  const indoors = newWorld(seed);
  run(createGame(), indoors, DAY + 8 * HOUR);
  assert.ok(player(indoors).wet! <= 10, "under the roof");
});

test("households: the same in every load, sensible in size, and each member keeps one identity", () => {
  const w = newWorld(9);
  const a = newCommunity(w, "sallow-mid");
  const b = newCommunity(newWorld(9), "sallow-mid");
  assert.deepEqual(a.hh, b.hh);
  assert.notDeepEqual(a.hh, newCommunity(newWorld(10), "sallow-mid").hh);
  assert.equal(a.hh.length, 48);
  const n = headcount(a);
  assert.ok(n >= 150 && n <= 260, "people in 48 households: " + n);
  assert.ok(a.hh.filter((h) => h.pe === "oshen").length === 10);
  const bytes = JSON.stringify(a.hh).length;
  assert.ok(bytes / a.hh.length < 130, "bytes per household: " + Math.round(bytes / a.hh.length));
  // Expansion: names and ages by rule; a year later the same people, a year older.
  const h = a.hh.find((x) => x.m.length >= 4)!;
  const now = membersOf(w, h, 0);
  const later = membersOf(w, h, 360);
  assert.deepEqual(now.map((x) => x.name), later.map((x) => x.name));
  assert.deepEqual(now.map((x) => x.age + 1), later.map((x) => x.age));
  assert.deepEqual(membersOf(newWorld(9), b.hh.find((x) => x.id === h.id)!, 0), now);
  // Someone else's death does not change who the others are.
  const keep = now[2];
  h.m.splice(0, 1);
  h.k.splice(0, 1);
  assert.deepEqual(membersOf(w, h, 0)[1], keep);
});

test("health: named households and the unnamed crowd die at like rates, and the town neither empties nor doubles in ten years", () => {
  const w = newWorld(12);
  const c = newCommunity(w, "sallow-mid");
  const start = { hh: headcount(c), rest: c.rest.n[0] + c.rest.n[1] + c.rest.n[2] };
  let hhDeaths = 0;
  let restDeaths = 0;
  let hhYears = 0;
  let restYears = 0;
  let prev: WeatherKind = "fog";
  for (let day = 1; day <= 3600; day++) {
    c.wx = weatherFor(w, "sallow-mid", day, prev);
    prev = c.wx.kind;
    const before = { d: c.deaths, hh: headcount(c), rest: c.rest.n[0] + c.rest.n[1] + c.rest.n[2] };
    healthDay(w, c, day, 1000, true);
    hhYears += before.hh;
    restYears += before.rest;
    // Deaths among the households are in the chronicle one by one; the crowd's are the remainder.
    const hhDied = c.chron.filter((e) => e.day === day && e.text.includes(" died ")).length;
    hhDeaths += hhDied;
    restDeaths += c.deaths - before.d - hhDied;
  }
  const perThousandYear = (deaths: number, personDays: number) => Math.round((deaths * 360 * 1000) / personDays);
  const hhRate = perThousandYear(hhDeaths, hhYears);
  const restRate = perThousandYear(restDeaths, restYears);
  console.log("deaths per thousand a year: households", hhRate, "crowd", restRate, "| people after ten years: households", headcount(c), "of", start.hh, "crowd", c.rest.n.join("/"), "of", start.rest, "| births", c.births, "deaths", c.deaths);
  assert.ok(hhRate >= 15 && hhRate <= 45, "a pre-industrial death rate: " + hhRate);
  assert.ok(Math.abs(hhRate - restRate) <= Math.max(hhRate, restRate) * 0.4, `fidelity across levels: ${hhRate} against ${restRate}`);
  const end = headcount(c) + c.rest.n[0] + c.rest.n[1] + c.rest.n[2];
  const begin = start.hh + start.rest;
  assert.ok(end > begin * 0.7 && end < begin * 1.4, `stable population: ${begin} to ${end}`);
  assert.ok(c.chron.length <= 40, "the chronicle is bounded");
});

test("the named are mortal too: sickness keeps them abed and shuts the forge; death ends their part and is told as news", () => {
  const g = createGame();
  const w = newWorld(6);
  const p = player(w);
  const dorn = w.ents.dorn as any;
  const mira = w.ents.mira as any;
  p.x = 14;
  p.y = 4;
  run(g, w, 9 * HOUR);
  dorn.sick = true;
  assert.equal(g.engine.exec(w, { type: "work" }).error, "the-smith-is-ill-and-the-forge-is-cold");
  p.x = 16; // out of the doorway, so he can pass
  p.y = 2;
  run(g, w, 12 * HOUR);
  assert.deepEqual([dorn.x, dorn.y], [8, 18], "he has gone home to bed");
  assert.equal(g.engine.exec(w, { type: "request", npc: "dorn", what: "lend" }).error !== undefined, true);
  p.x = 14;
  p.y = 4;
  dorn.sick = false;
  dorn.dead = true;
  dorn.solid = false;
  assert.equal(g.engine.exec(w, { type: "work" }).error, "the-forge-is-shut");
  assert.equal(g.engine.exec(w, { type: "ask", npc: "dorn", topic: "work" }).ok, false);
  const at = [dorn.x, dorn.y];
  run(g, w, w.core.now + 6 * HOUR);
  assert.deepEqual([dorn.x, dorn.y], at, "the dead keep no schedule");
  // News is made from the chronicle.
  region(w).com!.chron.push({ day: Math.floor(w.core.now / DAY), text: "Dorn the smith died of a sickness." });
  assert.ok(answer(w, mira, "news").includes("Dorn the smith died"));
  // And over a long run the daily draw does reach the named: somebody takes a fever within a year or three.
  let fevers = 0;
  for (let seed = 1; seed <= 3 && fevers === 0; seed++) {
    const w2 = newWorld(seed);
    player(w2).pending = "dead"; // nobody playing: the valley on its own
    run(createGame(), w2, 360 * DAY);
    for (const id of ["dorn", "mira", "wynn"]) if ((w2.ents[id] as any).sick || (w2.ents[id] as any).dead) fevers++;
    fevers += region(w2).com!.chron.filter((e) => /taken to bed|up and about/.test(e.text)).length;
  }
  assert.ok(fevers > 0, "a named person fell sick within the run");
});

test("the player is as mortal as anyone: the same daily chances of sickness, and a healer's care helps", () => {
  // The shared daily step, run for 2,000 people over a fever season, fed and warm.
  const w = newWorld(1);
  let sick = 0, died = 0, ill = 0, illTended = 0, diedTended = 0, diedUntended = 0;
  for (let who = 0; who < 2000; who++) {
    let s = false;
    let caught = false;
    for (let d = 151; d <= 240; d++) {
      const r = personDay(w, "t" + who, s, 1, { fever: true }, d);
      if (r === "fell-sick") (s = true), (caught = true);
      else if (r === "recovered") s = false;
      else if (r === "died") {
        died++;
        break;
      }
    }
    if (caught) sick++;
    // The course of one illness, with and without a healer.
    for (const healer of [false, true]) {
      let d = 0, r: string | null = null;
      while (r === null && d < 200) r = personDay(w, `c${who}${healer}`, true, 1, { fever: true, healer }, ++d);
      if (healer) (illTended += d), (diedTended += r === "died" ? 1 : 0);
      else (ill += d), (diedUntended += r === "died" ? 1 : 0);
    }
  }
  console.log(`2,000 people over a fever season: fell sick ${sick}, died ${died}; one illness: ${Math.round(ill / 2000)} days, ${diedUntended} of 2,000 die untended, ${diedTended} tended`);
  assert.ok(sick > 200 && sick < 800, "about one in four takes the fever in a season: " + sick);
  assert.ok(died < 60, "few die of it when fed and warm: " + died);
  assert.ok(diedUntended >= 60 && diedUntended <= 140, "about one illness in twenty kills untended: " + diedUntended);
  assert.ok(diedTended < diedUntended * 0.7, "a healer roughly halves the danger: " + diedTended);
  // A healer tends a sickness, not only wounds.
  const g = createGame();
  const w2 = newWorld(3);
  const p = player(w2);
  const mira = w2.ents.mira as any;
  mira.path = [];
  p.x = mira.x + 1;
  p.y = mira.y;
  assert.equal(g.engine.exec(w2, { type: "treat", npc: "mira" }).error, "nothing-to-treat");
  p.sick = true;
  assert.equal(g.engine.exec(w2, { type: "treat", npc: "mira" }).error, undefined);
  assert.equal(p.tended, 0);
  assert.equal(g.engine.exec(w2, { type: "treat", npc: "mira" }).error, "nothing-to-treat", "once a day");
  void illTended;
});
