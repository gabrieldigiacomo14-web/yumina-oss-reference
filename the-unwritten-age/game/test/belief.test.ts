import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { DAY, HOUR } from "../../uwe/src/world.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { contradict, heldWrong, journalOf, learnFact, mislearn, observe, stageOf } from "../src/knowledge.ts";
import { lessonsFor, LESSON_FEE } from "../src/people.ts";

function setup(seed: number) {
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w) as any;
  p.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
  p.worn.push("tc");
  g.engine.advanceTo(w, w.core.now + 10);
  const stand = (id: string) => {
    const n = w.ents[id] as any;
    n.path = [];
    p.x = n.x + 1;
    p.y = n.y;
    p.path = [];
    return n;
  };
  const wait = () => {
    advanceExactly(g.engine, w, w.core.now + 3 * HOUR);
    p.pending = null;
    p.act = null;
  };
  return { g, w, p, stand, wait };
}

test("a wrong saying is held like a true one, shows like one, and is no use in judging", () => {
  const { g, w, p, stand } = setup(3);
  stand("wynn");
  assert.equal(g.engine.exec(w, { type: "ask", npc: "wynn", topic: "weather" }).ok, true);
  assert.ok(heldWrong(p, "sign.gnats"));
  const line = journalOf(p).find((j) => j.id === "sign.gnats")!;
  assert.ok(line.text.includes("mean rain"), line.text);
  assert.equal(line.how, "told");
  assert.equal(line.from, "Wynn, the miller's girl");
  assert.equal(stageOf(p, "sign.gnats"), 0);
  // Hearing it again, or from more gossip, changes nothing; a mere sighting does not undo it.
  assert.equal(mislearn(w, p, "sign.gnats", "someone"), false);
  assert.equal(learnFact(w, p, "sign.gnats", 2, "told", "a stranger"), false);
  assert.ok(heldWrong(p, "sign.gnats"));
});

test("experience undoes a wrong belief: three dry mornings after dancing gnats, and it is gone", () => {
  const { w, p } = setup(3);
  mislearn(w, p, "sign.gnats", "Wynn");
  assert.equal(contradict(w, p, "sign.gnats", "d1"), false);
  assert.equal(contradict(w, p, "sign.gnats", "d1"), false, "the same morning twice proves nothing new");
  assert.equal(contradict(w, p, "sign.gnats", "d2"), false);
  assert.equal(contradict(w, p, "sign.gnats", "d3"), true);
  assert.equal(heldWrong(p, "sign.gnats"), false);
  assert.equal(stageOf(p, "sign.gnats"), 1);
  assert.equal(p.facts["sign.gnats"].how, "seen");
  assert.ok(w.log.some((e: any) => String(e.text ?? e.msg ?? JSON.stringify(e)).includes("told by Wynn")), "the correction names who told it");
});

test("in play the dawn brings the gnats to the test, and in time the saying goes", () => {
  const { g, w, p } = setup(5);
  mislearn(w, p, "sign.gnats", "Wynn");
  for (let d = 0; d < 120 && heldWrong(p, "sign.gnats"); d++) {
    advanceExactly(g.engine, w, w.core.now + DAY);
    p.pending = null;
    p.act = null;
    p.needs && (p.needs.fatigue = 0);
  }
  assert.equal(heldWrong(p, "sign.gnats"), false, "within a season the sky has disagreed three times");
});

test("the sow's real charge outweighs a child's saying; seeing her signs does not", () => {
  const { w, p } = setup(3);
  mislearn(w, p, "sp.fen-boar", "Wynn");
  observe(w, p, "sp.fen-boar", "sign", 3);
  assert.ok(heldWrong(p, "sp.fen-boar"), "the mud by the wallow says nothing about standing still");
  observe(w, p, "sp.fen-boar", "fight1", 3, "tested");
  assert.equal(heldWrong(p, "sp.fen-boar"), false);
  assert.ok(stageOf(p, "sp.fen-boar") >= 1);
});

test("the healer's word puts a saying right; so does a lesson, which costs an hour and a fee", () => {
  const { g, w, p, stand, wait } = setup(3);
  mislearn(w, p, "sp.fen-boar", "Wynn");
  const mira = stand("mira");
  assert.deepEqual(lessonsFor(p, mira), [], "a stranger is not taught");
  mira.rel.fam = 12;
  assert.ok(lessonsFor(p, mira).includes("sp.fen-boar"));
  p.coins = 10;
  const t0 = w.core.now;
  assert.equal(g.engine.exec(w, { type: "lesson", npc: "mira", fact: "sp.fen-boar" }).ok, true);
  assert.equal(p.coins, 10 - LESSON_FEE);
  assert.equal(heldWrong(p, "sp.fen-boar"), false);
  assert.equal(stageOf(p, "sp.fen-boar"), 2);
  assert.equal(p.facts["sp.fen-boar"].how, "taught");
  wait();
  assert.ok(w.core.now - t0 >= HOUR);
  stand("mira");
  assert.equal(g.engine.exec(w, { type: "lesson", npc: "mira", fact: "sp.fen-boar" }).ok, true);
  assert.equal(stageOf(p, "sp.fen-boar"), 3);
  assert.ok(!lessonsFor(p, mira).includes("sp.fen-boar"), "she has taught you all she can of it");
  // Weather talk from the healer, who knows the sky by her craft, corrects the gnats too.
  wait();
  mislearn(w, p, "sign.gnats", "Wynn");
  stand("mira");
  assert.equal(g.engine.exec(w, { type: "ask", npc: "mira", topic: "weather" }).ok, true);
  assert.equal(heldWrong(p, "sign.gnats"), false);
  // Asking for a lesson with no money is refused.
  p.coins = 0;
  mira.rel.aff = 0;
  assert.equal(g.engine.exec(w, { type: "lesson", npc: "dorn", fact: "method.forging" }).ok, false);
});
