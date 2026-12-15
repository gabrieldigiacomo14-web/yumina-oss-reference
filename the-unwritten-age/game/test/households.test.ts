import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld } from "../src/rules.ts";
import { bakingPct, GOOD, HARVEST, marketDay, region } from "../src/market.ts";
import { BAND_AT, bandFor, DEBT_LIMIT, householdDay } from "../src/households.ts";
import type { Household } from "../src/region.ts";

const DAY0 = 100;
const fam = (tr: string, births: number[], save: number): Household => ({ id: "hx", pl: "east", pe: "human", tr, w: bandFor(save), m: births, k: births.map((_, i) => i), s: [], n: births.length, $: save });
const adult = DAY0 - 30 * 360, child = DAY0 - 5 * 360;

test("wealth is savings: bands follow what is put by", () => {
  assert.deepEqual([bandFor(-50), bandFor(0), bandFor(59), bandFor(60), bandFor(BAND_AT[3]), bandFor(99999)], [0, 0, 0, 1, 3, 4]);
});

test("two earners keep three children; a widow with five runs into debt and goes hungry", () => {
  const w = newWorld(1);
  const r = region(w);
  const pair = fam("labourer", [adult, adult, child, child, child], 200);
  const widow = fam("labourer", [adult, child, child, child, child, child], 30);
  for (let d = 0; d < 60; d++) {
    householdDay(w, r, pair, DAY0 + d);
    householdDay(w, r, widow, DAY0 + d);
  }
  assert.equal(pair.hu, false);
  assert.ok(pair.$! >= 200, "a working pair puts a little by: " + pair.$);
  assert.ok(widow.$! < 0 && widow.hu, "one wage does not feed six: " + widow.$);
  assert.ok(widow.$! >= DEBT_LIMIT);
  assert.equal(widow.w, 0);
});

test("a sick earner earns nothing; dear bread empties a poor house", () => {
  const w = newWorld(1);
  const r = region(w);
  const a = fam("weaver", [adult, adult, child], 100);
  const well = householdDay(w, r, { ...a, $: 100 }, DAY0);
  const ill = householdDay(w, r, { ...a, s: [0], $: 100 }, DAY0);
  assert.ok(ill.income < well.income && ill.income > 0);
  r.stock.bread = Math.floor(GOOD.bread.stock / 3); // a third of the usual loaves in the valley
  const dear = householdDay(w, r, { ...a, $: 100 }, DAY0);
  assert.ok(dear.food > 3 * well.food, `bread dear: ${dear.food} against ${well.food}`);
});

test("the harvest is the weather's, and bread follows the barley", () => {
  const w = newWorld(1);
  const r = region(w);
  const harvestDay = 5 * 30 + 3;
  const after = (kind: string) => {
    const s = { ...r, stock: { ...r.stock }, com: { ...r.com!, wx: { ...r.com!.wx, kind: kind as any } } };
    marketDay(s, harvestDay);
    return s.stock.grain;
  };
  assert.ok(after("clear") > after("rain") && after("rain") > after("storm"));
  assert.equal(HARVEST.clear > 100 && HARVEST.storm < 50, true);
  assert.equal(bakingPct(1000), 100);
  assert.ok(bakingPct(3000) < 100 && bakingPct(9000) >= 60);
});

test("grown children found households and keep their names; whoever is on the map follows them", async () => {
  const { formHouseholds } = await import("../src/households.ts");
  const { memberName } = await import("../src/region.ts");
  const g = createGame();
  const w = newWorld(3);
  const com = region(w).com!;
  const day = 2000;
  const before = new Map<string, string>();
  const shown = Object.values(w.ents).filter((e: any) => e.kind === "npc" && e.hh !== undefined) as any[];
  for (const h of com.hh) for (const s of h.k) before.set(memberName(w, h, s) + "|" + h.m[h.k.indexOf(s)], h.id);
  let formed = 0;
  for (let d = day; d < day + 3 * 360 && formed < 6; d++) {
    const n = com.hh.length;
    formHouseholds(w, com, d, (from, to) => {
      for (const f of shown) if (f.hh === from[0] && f.serial === from[1]) [f.hh, f.serial] = to;
    });
    formed += com.hh.length - n;
  }
  assert.ok(formed > 0, "in three years some young people set up house");
  assert.ok(com.chron.some((e) => /married|set up house/.test(e.text)));
  // Everyone still alive is someone they were: the same given name and the same birth day.
  const givens = new Set([...before.keys()].map((k) => k.split(" ")[0] + "|" + k.split("|")[1]));
  for (const h of com.hh) for (const s of h.k) assert.ok(givens.has(memberName(w, h, s).split(" ")[0] + "|" + h.m[h.k.indexOf(s)]), "a name kept: " + memberName(w, h, s));
  for (const f of shown) {
    const h = com.hh.find((x) => x.id === f.hh);
    assert.ok(h && h.k.includes(f.serial), "the map person is still a member of some household: " + f.name);
  }
  void g;
});

test("fifty years with nobody playing: the town neither dies out nor runs away, and bread stays bread", async () => {
  const { formHouseholds, householdsDay } = await import("../src/households.ts");
  const { healthDay, weatherFor } = await import("../src/region.ts");
  const { price, scarcity } = await import("../src/market.ts");
  const { tradeDay } = await import("../src/trade.ts");
  for (const seed of [1, 2]) {
    const w = newWorld(seed);
    const r = region(w);
    const c = r.com!;
    const people0 = c.hh.reduce((a, h) => a + h.m.length, 0);
    let hungry = 0, days = 0, grainMax = 0, breadMax = 0;
    for (let day = 1; day <= 50 * 360; day++) {
      c.wx = weatherFor(w, r.id, day, c.wx.kind);
      marketDay(r, day);
      tradeDay(w, day, () => {}); // the barges take the vale's surplus barley down to Sallowmouth (DEC-0049)
      householdsDay(w, r, c, day);
      healthDay(w, c, day, scarcity(GOOD.bread, r.stock.bread), true);
      formHouseholds(w, c, day);
      if (day > 40 * 360) {
        for (const h of c.hh) hungry += h.hu ? 1 : 0;
        days += c.hh.length;
        grainMax = Math.max(grainMax, price(w, "grain"));
        breadMax = Math.max(breadMax, price(w, "bread"));
      }
    }
    const people = c.hh.reduce((a, h) => a + h.m.length, 0);
    const crowd = c.rest.n[0] + c.rest.n[1] + c.rest.n[2];
    assert.ok(people > people0 * 0.75 && people < people0 * 1.5, `households: ${people0} → ${people}`);
    assert.ok(crowd > 1000 && crowd < 2600, "the rest of the town: " + crowd);
    assert.ok(hungry * 100 < days * 10, `hungry household-days in the last decade under 10%: ${Math.round((hungry * 100) / days)}%`);
    assert.ok(grainMax <= 3 * GOOD.grain.base && breadMax <= 3 * GOOD.bread.base, `prices bounded: barley ${grainMax}, bread ${breadMax}`);
    assert.ok(JSON.stringify(c).length < 40000, "state stays small");
  }
});
