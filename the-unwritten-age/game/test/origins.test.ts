import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { CHAPTERS, originOf, seededAnswers } from "../src/origins.ts";
import { DEFAULT_ATTRS } from "../src/character.ts";
import { TOPICS, stageOf } from "../src/knowledge.ts";
import { FORMS } from "../src/items.ts";

test("eight questions of four answers; every route spends the same budget: 60 skill and 24 attribute points", () => {
  assert.equal(CHAPTERS.length, 8);
  for (const ch of CHAPTERS) {
    assert.equal(ch.answers.length, 4);
    for (const a of ch.answers) {
      assert.equal(a.tokens.length, 3);
      for (const k of a.tokens) assert.ok(a.tokens.filter((x) => x === k).length <= 2, `at most two tokens on one pursuit: ${a.text}`);
      const g = a.gives as any;
      if (g.fact) assert.ok(TOPICS[g.fact], g.fact);
      if (g.item) assert.ok(FORMS[g.item], g.item);
    }
  }
  for (let n = 0; n < 200; n++) {
    const ans = CHAPTERS.map((_, i) => (n * 7 + i * 3 + ((n * i) % 5)) % 4);
    const o = originOf(ans);
    assert.equal(Object.values(o.skills).reduce((a, b) => a + b, 0), 60);
    assert.equal(Object.values(o.attrs).reduce((a, b) => a + b, 0), 24);
  }
});

test("the answers make the character: skills, people who remember you, things known, keepsakes", () => {
  const g = createGame();
  const w = newWorld(3);
  const p = player(w) as any;
  p.pending = "origin";
  assert.equal(g.engine.exec(w, { type: "origin", answers: [2, 1, 0] }).error, "answer-every-question");
  const items = p.items.length;
  // Hid in the smithy; the bellows; finding; the forge fire in the sickness; a striker; a blade; worked; a forge in Hollin.
  assert.equal(g.engine.exec(w, { type: "origin", answers: [2, 1, 0, 1, 0, 0, 2, 0] }).ok, true);
  assert.equal(p.pending, null);
  assert.ok(p.skills.smithing >= 20, "a smith's childhood makes a smith: " + p.skills.smithing);
  assert.ok(p.attrs.str > DEFAULT_ATTRS.str);
  assert.ok((w.ents.dorn as any).rel.fam >= 15, "Dorn remembers");
  assert.ok(stageOf(p, "mat.iron") >= 3);
  assert.equal(p.items.length, items + 1, "the knife someone gave you");
});

test("decide for me answers from the seed; the usual newcomer is unchanged", () => {
  const w1 = newWorld(9), w2 = newWorld(9);
  assert.deepEqual(seededAnswers(w1), seededAnswers(w2));
  const g = createGame();
  const w = newWorld(9);
  const p = player(w) as any;
  const before = JSON.stringify(p.skills);
  p.pending = "origin";
  assert.equal(g.engine.exec(w, { type: "origin", usual: true }).ok, true);
  assert.equal(JSON.stringify(p.skills), before);
});
