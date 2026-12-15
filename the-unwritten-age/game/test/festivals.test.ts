import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { FAIR_PRIZE, FESTIVALS, festivalOn } from "../src/festivals.ts";
import { makeItem } from "../src/items.ts";
import { region } from "../src/market.ts";

const WOOL = FESTIVALS.find((f) => f.id === "wool-fair")!.doy;

test("six festivals on fixed days of the year, the same every year", () => {
  assert.equal(FESTIVALS.length, 6);
  assert.equal(festivalOn(WOOL)?.name, "the Wool Fair");
  assert.equal(festivalOn(WOOL + 360)?.name, "the Wool Fair");
  assert.equal(festivalOn(0)?.id, "thaw-oath");
  assert.equal(festivalOn(WOOL + 1), null);
});

test("a fair brings traders: the market fills, and the town goes to the green", () => {
  const g = createGame();
  const w = newWorld(8);
  const p = player(w) as any;
  p.pending = "dead"; // nobody playing; only the town
  advanceExactly(g.engine, w, (WOOL - 1) * DAY + 12 * HOUR);
  const green = () => Object.values(w.ents).filter((e: any) => e.kind === "npc" && !e.dead && e.map === "hollin-east" && Math.abs(e.x - 9) <= 4 && Math.abs(e.y - 13) <= 4).length;
  const before = { green: green(), cloak: region(w).stock.cloak };
  advanceExactly(g.engine, w, WOOL * DAY + 12 * HOUR);
  assert.ok(region(w).stock.cloak >= before.cloak + 30, `cloaks come with the wool dealers: ${before.cloak} → ${region(w).stock.cloak}`);
  assert.ok(green() > before.green + 5, `the green fills: ${before.green} → ${green()}`);
  assert.ok(region(w).com!.chron.some((e) => e.text.includes("Wool Fair was kept")));
});

test("the smiths' table: a piece of one's own work against the smith's, once, on the day, at the green", () => {
  const g = createGame();
  const w = newWorld(8);
  const p = player(w) as any;
  advanceExactly(g.engine, w, WOOL * DAY + 11 * HOUR);
  Object.assign(p, { pending: null, act: null, activity: null, path: [], nourish: 80, cold: 0, x: 9, y: 14 });
  p.items.push(makeItem("bought", "knife", 5));
  assert.equal(g.engine.exec(w, { type: "show-piece", item: "bought" }).error, "not-your-own-work");
  p.items.push(makeItem("mine", "knife", 5, undefined, 100, "you"));
  const coins = p.coins;
  assert.equal(g.engine.exec(w, { type: "show-piece", item: "mine" }).ok, true);
  assert.equal(p.coins - coins, FAIR_PRIZE, "superb work takes the ribbon");
  assert.equal(g.engine.exec(w, { type: "show-piece", item: "mine" }).error, "you-have-shown-a-piece");
  w.core.now += DAY;
  assert.equal(g.engine.exec(w, { type: "show-piece", item: "mine" }).error, "no-smiths-table-today");
});
