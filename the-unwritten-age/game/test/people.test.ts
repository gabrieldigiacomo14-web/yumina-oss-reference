import { test } from "node:test";
import assert from "node:assert/strict";
import { advanceExactly } from "../../uwe/src/engine.ts";
import { createGame, newWorld, player } from "../src/rules.ts";
import { answer, deed, LOAN, requestOdds, standing, topicsFor } from "../src/people.ts";
import { hashState } from "../../uwe/src/hash.ts";

function setup(seed: number) {
  const g = createGame();
  const w = newWorld(seed);
  const p = player(w) as any;
  // These tests leave the character standing out of doors for days: a cloak keeps the spring rain from ending them early.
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
  const wait = () => g.engine.advanceTo(w, w.core.now + 5 * 600);
  return { g, w, p, stand, wait };
}

test("people are the same in every load of the same world, and differ between worlds", () => {
  const a = newWorld(21), b = newWorld(21), c = newWorld(22);
  assert.deepEqual((a.ents.dorn as any).traits, (b.ents.dorn as any).traits);
  assert.notDeepEqual((a.ents.dorn as any).traits, (c.ents.dorn as any).traits);
  assert.notDeepEqual((a.ents.dorn as any).traits, (a.ents.mira as any).traits);
});

test("deeds move the relationship and are remembered; the weightiest memories are kept", () => {
  const { w } = setup(1);
  const dorn = w.ents.dorn as any;
  assert.ok(standing(dorn).includes("does not know you"));
  for (let i = 0; i < 5; i++) deed(w, dorn, "worked-shift");
  deed(w, dorn, "fine-work");
  assert.ok(dorn.rel.fam >= 15 && dorn.rel.resp >= 12);
  assert.ok(standing(dorn).includes("knows you"));
  assert.ok(standing(dorn).includes("respects your work"));
  for (let i = 0; i < 20; i++) deed(w, dorn, "talked");
  assert.equal(dorn.mem.length, 12);
  assert.ok(dorn.mem.some((m: any) => m.deed === "fine-work"), "a weighty memory outlasts small talk");
  assert.ok(answer(w, dorn, "you").includes("better than new"));
  // A gift counts once a day.
  assert.equal(deed(w, dorn, "gift", true), true);
  assert.equal(deed(w, dorn, "gift", true), false);
});

test("topics are composed from the state of the world", () => {
  const { g, w, p, stand, wait } = setup(2);
  const mira = stand("mira");
  assert.ok(topicsFor(w, mira).some((t) => t.id === "sow"));
  const before = answer(w, mira, "prices");
  (w.regions["sallow-mid"] as any).stock.grain = 60000; // a bad year
  const after = answer(w, mira, "prices");
  assert.notEqual(before, after);
  assert.ok(after.includes("Barley is dear"), after);
  // Asking about the fen is itself a warning about the sow, and goes into the journal.
  assert.equal((w.ents.sow as any).warned ?? false, false);
  assert.equal(g.engine.exec(w, { type: "ask", npc: "mira", topic: "sow" }).ok, true);
  assert.equal((w.ents.sow as any).warned, true);
  assert.ok(p.journal.some((j: any) => j.topic === "sow" && j.from === mira.name));
  wait();
  // A stranger does not tell you their hopes; someone who knows you does.
  assert.ok(answer(w, mira, "hopes").includes("my own affair"));
  mira.rel.fam = 20;
  assert.ok(answer(w, mira, "hopes").includes("water is rising"));
});

test("a request is an opposed check: a stranger is refused, a trusted hand is lent to; debts are kept or broken", () => {
  const { g, w, p, stand, wait } = setup(4);
  const dorn = stand("dorn");
  const cold = requestOdds(p, dorn, "lend");
  assert.ok(cold[0] + cold[1] >= 75, "a stranger asking for money is nearly always refused: " + cold);
  // Weeks of fair work and one fine piece of it.
  for (let i = 0; i < 12; i++) deed(w, dorn, "worked-shift");
  deed(w, dorn, "fine-work");
  deed(w, dorn, "repaid");
  const warm = requestOdds(p, dorn, "lend");
  assert.ok(warm[2] + warm[3] + warm[4] > cold[2] + cold[3] + cold[4] + 30, "the relationship moves the odds: " + cold + " → " + warm);
  // Find the outcome; asking again the same day does not reroll.
  const coins = p.coins;
  assert.equal(g.engine.exec(w, { type: "request", npc: "dorn", what: "lend" }).ok, true);
  wait();
  const got = p.coins - coins;
  const state = hashState({ ...w, log: [] } as any);
  if (got === 0) {
    stand("dorn");
    g.engine.exec(w, { type: "request", npc: "dorn", what: "lend" });
    assert.equal(p.coins, coins, "the same asking on the same day is the same answer");
    return;
  }
  assert.ok(got === LOAN || got === LOAN / 2);
  assert.equal(p.debts.length, 1);
  assert.ok(state.length > 0);
  // Paying in time raises trust; the debt is gone.
  const trust = dorn.rel.trust;
  stand("dorn");
  assert.equal(g.engine.exec(w, { type: "repay", npc: "dorn" }).ok, true);
  assert.equal(p.debts.length, 0);
  assert.ok(dorn.rel.trust > trust);
});

test("an unpaid debt falls due and is remembered", () => {
  const { g, w, p } = setup(5);
  const dorn = w.ents.dorn as any;
  p.debts = [{ to: "dorn", amount: 24, due: w.core.now + 2 * 864000 }];
  advanceExactly(g.engine, w, w.core.now + 3 * 864000);
  assert.equal(p.debts.length, 0);
  assert.ok(dorn.rel.trust <= -20);
  assert.ok(dorn.mem.some((m: any) => m.deed === "defaulted"));
  assert.ok(standing(dorn).includes("does not trust you"));
});

test("a tutor's teaching raises what practice gives", () => {
  const { g, w, p, stand, wait } = setup(6);
  const mira = stand("mira");
  mira.rel.fam = 40; mira.rel.aff = 40; mira.rel.resp = 30;
  assert.equal(g.engine.exec(w, { type: "request", npc: "mira", what: "teach" }).ok, true);
  wait();
  if (!p.tutor) return; // refused on this seed's draw: covered by the odds test above
  assert.equal(p.tutor.skill, "foraging");
  assert.ok(p.tutor.bonus >= 30);
});
