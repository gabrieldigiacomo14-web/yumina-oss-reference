import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { HOUR, DAY } from "../../uwe/src/world.ts";
import type { World } from "../../uwe/src/world.ts";
import { createGame, makePlan, newWorld, player } from "../src/rules.ts";
import { region } from "../src/market.ts";
import { holderOf, officeOf } from "../src/offices.ts";
import { requestsFor } from "../src/people.ts";

const run = (g: ReturnType<typeof createGame>, w: World, t: number) => advanceExactly(g.engine, w, t);
const kill = (w: World, id: string) => {
  const n = w.ents[id] as any;
  n.dead = true;
  n.solid = false;
};

test("succession: when the smith dies the forge passes to a grown hand of a fitting trade, who keeps it as he did", () => {
  const g = createGame();
  const w = newWorld(4);
  const p = player(w);
  kill(w, "dorn");
  run(g, w, DAY + 4 * HOUR);
  const heir = holderOf(w, "smith") as any;
  assert.ok(heir && heir.hh !== undefined, "a townsperson holds the forge");
  assert.ok(["wheelwright", "cooper", "carter", "labourer", "farmer"].includes(heir.trade));
  assert.equal(heir.lends, true, "the office carries what it carried");
  assert.deepEqual(heir.sched.morning, [13, 3]);
  assert.ok(region(w).com!.chron.some((e) => e.text.includes("has taken up the place of the smith")));
  // The forge works again under its new keeper, once they know you.
  p.x = 14;
  p.y = 4;
  run(g, w, DAY + 9 * HOUR);
  assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "careful" }).error, "the-smith-does-not-know-you");
  heir.rel.fam = 5;
  p.coins = 50;
  assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "careful" }).error, undefined);
  assert.ok(w.log.some((e) => String(e.d).startsWith(heir.name.split(" ")[0] + " ") || String(e.d).includes(heir.name)));
  // The same world gives the same heir.
  const w2 = newWorld(4);
  kill(w2, "dorn");
  run(createGame(), w2, DAY + 4 * HOUR);
  assert.equal(officeOf(w2, "smith")!.holder, officeOf(w, "smith")!.holder);
});

test("a will: a trusted, respected hand who can do the work is left the forge, and works there for nothing", () => {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w);
  const dorn = w.ents.dorn as any;
  Object.assign(dorn.rel, { fam: 40, trust: 20, resp: 25 });
  p.skills.smithing = 30;
  kill(w, "dorn");
  run(g, w, DAY + 9 * HOUR);
  assert.equal(officeOf(w, "smith")!.holder, "player");
  assert.ok(w.log.some((e) => String(e.d).includes("named you in the will")));
  p.x = 14;
  p.y = 4;
  assert.equal(g.engine.exec(w, { type: "work" }).error, "you-are-the-master-here");
  assert.equal(makePlan(w, "knife", "careful").fee, 0);
  p.coins = 10;
  assert.equal(g.engine.exec(w, { type: "make", form: "knife", intent: "careful" }).error, undefined);
});

test("the healer's place passes too, but what she alone could show dies with her", () => {
  const g = createGame();
  const w = newWorld(6);
  const p = player(w);
  kill(w, "mira");
  run(g, w, DAY + 4 * HOUR);
  const heir = holderOf(w, "healer") as any;
  assert.ok(heir, "someone of the fen takes it up");
  assert.equal(heir.heals, true);
  assert.equal(heir.teaches, "foraging");
  assert.equal(heir.shows, undefined, "the Quenching Palm was not hers to pass on");
  assert.ok(!requestsFor(p as any, heir).includes("show"));
  assert.ok(region(w).com!.chron.some((e) => e.text.includes("went into the ground with her, untaught")));
  // The working itself is still in the world: anyone with Flow can compose it, untaught.
  p.skills.flow = 10;
  assert.equal(g.engine.exec(w, { type: "cast", verb: "wet", form: "touch", n: 2, x: p.x, y: p.y + 1 }).error, undefined);
});

test("an office with no one fit to take it stands empty, and the forge with it", () => {
  const g = createGame();
  const w = newWorld(7);
  officeOf(w, "smith")!.from = ["no-such-trade"];
  kill(w, "dorn");
  run(g, w, DAY + 9 * HOUR);
  assert.equal(officeOf(w, "smith")!.holder, null);
  const p = player(w);
  p.x = 14;
  p.y = 4;
  assert.equal(g.engine.exec(w, { type: "work" }).error, "the-forge-is-shut");
  assert.ok(region(w).com!.chron.some((e) => e.text.includes("stands empty")));
});
