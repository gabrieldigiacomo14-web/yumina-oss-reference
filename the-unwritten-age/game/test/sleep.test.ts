import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { dayPct, learn, slept } from "../src/character.ts";

test("the learning day runs from sleep to sleep, not midnight to midnight", () => {
  const w = newWorld(2);
  const p = player(w) as any;
  for (let i = 0; i < 14; i++) learn(w, p, "foraging");
  assert.equal(dayPct(p, "foraging"), 50, "past twelve parts in one skill, half");
  w.core.now += DAY; // a night without sleep
  learn(w, p, "foraging");
  assert.equal(dayPct(p, "foraging"), 50, "a new calendar day is not a new learning day");
  // A nap is not a night's sleep.
  assert.equal(slept(w, p, 90), false);
  assert.equal(dayPct(p, "foraging"), 50);
  // Four hours of sleep begin a new one.
  assert.equal(slept(w, p, 150), true);
  assert.equal(dayPct(p, "foraging"), 100);
  // ...and the next one cannot be slept away at once: a learning day lasts twelve hours at least.
  for (let i = 0; i < 14; i++) learn(w, p, "foraging");
  w.core.now += 6 * HOUR;
  assert.equal(slept(w, p, 480), false);
  assert.equal(dayPct(p, "foraging"), 50);
});

test("sleeping in the cot resets the day; staying awake tires and ends in sleep where you stand", () => {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  for (let i = 0; i < 14; i++) learn(w, p, "foraging");
  advanceExactly(g.engine, w, w.core.now + 14 * HOUR);
  [p.x, p.y] = [7, 18];
  p.fatigue = 20; // rested within two hours, but a night's sleep is owed
  assert.equal(g.engine.exec(w, { type: "rest" }).ok, true);
  advanceExactly(g.engine, w, w.core.now + 5 * HOUR);
  assert.equal(dayPct(p, "foraging"), 100, "a night in the cot clears the head");
  // Awake from here on, doing nothing: tiredness builds at about three points an hour.
  if (p.activity) g.engine.exec(w, { type: "halt-activity" });
  advanceExactly(g.engine, w, w.core.now + 10 * 60 * 10);
  p.fatigue = 0;
  advanceExactly(g.engine, w, w.core.now + 10 * HOUR);
  assert.ok(p.fatigue >= 16 && p.fatigue <= 20, "ten waking hours: " + p.fatigue);
  p.fatigue = 99;
  const r = g.engine.advanceTo(w, w.core.now + 2 * HOUR);
  assert.equal(r.halt?.reason, "collapsed");
  assert.equal(p.activity?.kind, "rest");
});
