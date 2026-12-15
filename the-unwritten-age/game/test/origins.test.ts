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

// ----- DEC-0067: an Oshen start -----
import { OSHEN_CHAPTERS, PEOPLE_ATTRS } from "../src/origins.ts";
import { householdOf } from "../src/folk.ts";
import { region } from "../src/market.ts";

test("an Oshen childhood spends exactly what a human one does", () => {
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++) {
      const ans = [a, b, 1, 2, 3, 0, 1, 2];
      const h = originOf(ans, "human"), o = originOf(ans, "oshen");
      const sum = (r: Record<string, number>) => Object.values(r).reduce((x, y) => x + y, 0);
      assert.equal(sum(o.skills), sum(h.skills));
      assert.equal(sum(o.attrs), sum(h.attrs), "the people's +10 and −10 balance");
      assert.equal(o.attrs.agi - (h.attrs.agi ?? 0), PEOPLE_ATTRS.oshen.agi);
    }
  assert.ok(OSHEN_CHAPTERS[0].title.includes("gilled"));
});

test("an Oshen swims the fen, feels its flow, and is met warmly by their own people and warily by the rest", () => {
  const g = createGame();
  const w = newWorld(4);
  const p = player(w) as any;
  p.pending = "origin";
  assert.equal(g.engine.exec(w, { type: "origin", usual: true, people: "elf" }).error, "no-such-people");
  const before: Record<string, any> = {};
  for (const id in w.ents) if ((w.ents[id] as any).rel) before[id] = { ...(w.ents[id] as any).rel };
  assert.equal(g.engine.exec(w, { type: "origin", answers: "seed", people: "oshen" }).ok, true);
  assert.equal(p.people, "oshen");
  assert.ok(p.swims);
  assert.ok((p.facts["principle.flow"]?.s ?? 0) >= 2);
  const com = region(w).com;
  let warmer = 0, warier = 0;
  for (const id in before) {
    const n = w.ents[id] as any;
    if (n.map !== "hollin-east") continue;
    if (n.id === "mira" || householdOf(com, n.hh)?.pe === "oshen") warmer += n.rel.aff > before[id].aff ? 1 : 0;
    else warier += n.rel.trust < before[id].trust ? 1 : 0;
  }
  assert.ok(warmer >= 1 && warier >= 1, `${warmer} ${warier}`);
  // Into the marsh water east of the forge: a human cannot, an Oshen can.
  const human = newWorld(4);
  const hp = player(human) as any;
  [p.x, p.y, hp.x, hp.y] = [27, 3, 27, 3];
  p.pending = hp.pending = null;
  assert.equal(g.engine.exec(w, { type: "go", actor: "player", x: 31, y: 3 }).result.found, true);
  assert.equal(createGame().engine.exec(human, { type: "go", actor: "player", x: 31, y: 3 }).result.found, false);
});

test("an Oshen's skin dries on land: tired the next morning, cracking by the third; a soak puts it right", () => {
  const g = createGame();
  const w = newWorld(6);
  const p = player(w) as any;
  p.pending = "origin";
  g.engine.exec(w, { type: "origin", usual: true, people: "oshen" });
  const dawn = () => g.engine.handlers["dawn"](w, "world", { engine: g.engine, halt: () => {} } as any);
  p.wet = 0;
  p.soaked = 10;
  w.core.now = 12 * 864000 + 6 * 36000;
  const f0 = p.fatigue;
  dawn();
  assert.ok(p.fatigue >= f0 + 15);
  const said = () => w.log.map((e: any) => (typeof e.d === "string" ? e.d : "")).join(" ");
  assert.ok(said().includes("skin is tight and dry"));
  w.core.now = 14 * 864000 + 6 * 36000;
  dawn();
  assert.ok(said().includes("cracking"));
  p.soaked = 14;
  const f1 = p.fatigue;
  w.core.now = 15 * 864000 + 6 * 36000;
  dawn();
  assert.equal(p.fatigue, f1, "soaked yesterday: no harm");
});
