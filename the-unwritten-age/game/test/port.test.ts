import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player, MAP_ID } from "../src/rules.ts";
import { MOORING, PORT_FOLK, PORT_MAP, portDay, portHolder } from "../src/port.ts";
import { neighbour } from "../src/trade.ts";
import { personProps } from "../src/people.ts";
import { addEnt } from "../../uwe/src/world.ts";

const DAY = 864000, HOUR = 36000;

/** A traveller standing on the Sallowmouth quay at a given hour, with coin. */
function onQuay(hour = 9) {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  w.core.now = 3 * DAY + hour * HOUR;
  w.core.q = [];
  Object.assign(p, { map: PORT_MAP, x: MOORING[0], y: MOORING[1], away: { to: "sallowmouth", since: 0 }, pending: null, act: null, activity: null, path: [], coins: 2000 });
  return { g, w, p };
}

test("the quay is a place: its map, its things and seven people who keep its work", () => {
  const w = newWorld(1);
  assert.ok(w.maps[PORT_MAP]);
  const folk = Object.values(w.ents).filter((e: any) => e.map === PORT_MAP && e.kind === "npc") as any[];
  assert.equal(folk.length, PORT_FOLK.length);
  for (const role of ["teacher", "copyist", "changer", "dealer", "innkeeper"] as const) assert.ok(portHolder(w, role), role);
  assert.ok(folk.every((f) => f.rel && f.traits && f.born !== undefined), "they are people like any other");
});

test("dealing on the quay is done where it is done: at the market, at the desk, beside the teacher, at the mooring", () => {
  const { g, w, p } = onQuay();
  assert.equal(g.engine.exec(w, { type: "port", choice: "buy", good: "eel" }).ok, false, "not from the mooring");
  [p.x, p.y] = [14, 13];
  const before = p.coins;
  assert.equal(g.engine.exec(w, { type: "port", choice: "buy", good: "eel" }).ok, true);
  assert.ok(p.coins < before);
  const fact = neighbour(w, "sallowmouth").teachers!.find((t) => !t.dead)!.fact;
  assert.equal(g.engine.exec(w, { type: "port", choice: "learn", fact }).ok, false, "not across the square");
  const callan = portHolder(w, "teacher");
  [p.x, p.y] = [callan.x, callan.y - 1];
  assert.equal(g.engine.exec(w, { type: "port", choice: "learn", fact }).ok, true);
  p.act = null;
  [p.x, p.y] = [21, 14];
  assert.equal(g.engine.exec(w, { type: "port", choice: "book" }).ok, true);
  assert.equal(g.engine.exec(w, { type: "port", choice: "home" }).ok, false, "the barge is at the mooring, not the copyist's");
  [p.x, p.y] = MOORING;
  w.core.now = 4 * DAY + 15 * HOUR;
  assert.equal(g.engine.exec(w, { type: "port", choice: "home" }).ok, false, "no barge goes up in the late afternoon");
  w.core.now = 5 * DAY + 8 * HOUR;
  assert.equal(g.engine.exec(w, { type: "port", choice: "home" }).ok, true);
});

test("Hollin's places are not on the quay: standing where the forge would be is not standing at the forge", () => {
  const { g, w, p } = onQuay(10);
  [p.x, p.y] = [13, 3];
  assert.equal(g.engine.exec(w, { type: "work" }).ok, false);
  [p.x, p.y] = [16, 8];
  assert.equal(g.engine.exec(w, { type: "buy", good: "bread" }).ok, false);
  assert.equal(p.map, PORT_MAP);
  assert.notEqual(PORT_MAP, MAP_ID);
});

test("the quay's people die as others do; their work is taken up after a month, and the teacher is whoever the table names", () => {
  const w = newWorld(2);
  const chron: string[] = [];
  const add = addEnt as any;
  const props = (id: string) => personProps(w, id);
  const changer = portHolder(w, "changer");
  changer.dead = true;
  changer.diedDay = 10;
  portDay(w, add, 20, props, (t) => chron.push(t));
  assert.equal(portHolder(w, "changer"), null, "nobody at the bench for a while");
  const started = portDay(w, add, 41, props, (t) => chron.push(t));
  const next = portHolder(w, "changer");
  assert.ok(next && next.name !== changer.name && started.includes(next.id), "another changer, another person");
  const n = neighbour(w, "sallowmouth");
  for (const t of n.teachers!) t.dead = true;
  portDay(w, add, 42, props, () => {});
  assert.equal(portHolder(w, "teacher"), null, "when no one is left who knows, no one teaches");
});
