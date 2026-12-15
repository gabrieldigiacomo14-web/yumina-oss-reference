import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorld } from "../src/rules.ts";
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
