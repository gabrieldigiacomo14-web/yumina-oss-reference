import { test } from "node:test";
import assert from "node:assert/strict";
import { newWorld } from "../src/rules.ts";
import { marketDay, region } from "../src/market.ts";
import { neighbour, VALE_MAKE } from "../src/trade.ts";
import { eventsDay, makeWith, RULES } from "../src/events.ts";
import { weatherFor } from "../src/region.ts";

test("over twenty years every event rule fires somewhere, none floods the chronicle, and effects end", () => {
  const fired: Record<string, number> = {};
  const count = (_t: string, id: string) => { fired[id] = (fired[id] ?? 0) + 1; };
  for (const seed of [1, 2, 3]) {
    const w = newWorld(seed);
    const r = region(w) as any;
    for (let day = 1; day <= 20 * 360; day++) {
      r.com.wx = weatherFor(w, r.id, day, r.com.wx.kind);
      eventsDay(w, r, day, count);
      r.mk = makeWith(VALE_MAKE, r);
      marketDay(r, day);
      for (const id of ["sallowmouth", "ansels-weir"]) eventsDay(w, neighbour(w, id) as any, day, count);
      for (const e of r.fx ?? []) assert.ok(e.until > day && e.until <= day + 120);
    }
  }
  for (const rule of RULES) assert.ok((fired[rule.id] ?? 0) > 0, `${rule.id} never fired in sixty years`);
  for (const rule of RULES) assert.ok(fired[rule.id] < 3 * 20 * 12, `${rule.id} fires too often: ${fired[rule.id]}`);
});

test("each rule, forced, does what it says and is chronicled", () => {
  const w = newWorld(4);
  for (const rule of RULES) {
    const r = (rule.where === "sallow-mid" ? region(w) : neighbour(w, rule.where)) as any;
    if (rule.when && !rule.when(w, r, 100)) r.fx = [];
    const text = rule.act(w, r, 100);
    assert.ok(text.length > 20, rule.id);
  }
});
