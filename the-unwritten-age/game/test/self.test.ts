import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { deed } from "../src/people.ts";
import { becoming, fade, mark, NAME_AT, titlesOf, traitMod, traitWords } from "../src/self.ts";
import { rankOf, SKILL_NAMES } from "../src/data.ts";

const DAY = 864000, HOUR = 36000;

test("a deed seen by many counts once toward who the player is", () => {
  createGame();
  const w = newWorld(3);
  const p = player(w) as any;
  const npcs = Object.values(w.ents).filter((e: any) => e.kind === "npc" && e.mem) as any[];
  assert.ok(npcs.length >= 3);
  for (const n of npcs.slice(0, 3)) deed(w, n, "spared");
  assert.equal(p.done.spared, 1);
  assert.equal(p.traits.mercy, 8);
  w.core.now += 1;
  deed(w, npcs[0], "spared");
  assert.equal(p.traits.mercy, 16);
});

test("a trait is named at sixty, kept above forty, and acting against it costs spirits", () => {
  const w = newWorld(4);
  const p: any = { spirits: 50, skills: {} };
  for (let i = 0; i < 8; i++) {
    w.core.now += 1;
    mark(w, p, "spared");
  }
  assert.ok(p.traits.mercy >= NAME_AT);
  assert.equal(p.named.mercy, 1);
  assert.equal(traitMod(p, "mercy", 1), 5);
  assert.equal(traitMod(p, "mercy", -1), -5);
  w.core.now += 1;
  mark(w, p, "beat");
  assert.equal(p.spirits, 48);
  assert.equal(p.named.mercy, 1, "still named above forty");
  p.traits.mercy = 41;
  fade(p);
  assert.equal(p.traits.mercy, 39);
  assert.equal(p.named.mercy, undefined);
});

test("titles come from the sheet, strongest first, at most three", () => {
  const p: any = { spirits: 50, skills: { smithing: 45, heat: 35 }, done: { "good-piece": 2, "worked-shift": 25, "slew:wolf": 1, "slew:sow": 1 }, shop: null };
  const t = titlesOf(p).map((x) => x.id);
  assert.deepEqual(t, ["wolf-killer", "smith", "hunter"]);
  p.done = {};
  assert.deepEqual(titlesOf(p).map((x) => x.id), ["ember"]);
});

test("the year's turn gives an account counted from the sheet, and halts", () => {
  const g = createGame();
  const w = newWorld(5);
  const p = player(w) as any;
  Object.assign(p, { traits: { courage: 70, curiosity: 35 }, named: { courage: 1 }, done: { "slew:wolf": 1 } });
  w.core.now = 360 * DAY + 6 * HOUR;
  const halts: string[] = [];
  g.engine.handlers["dawn"](w, "world", { engine: g.engine, halt: (r: string) => halts.push(r) } as any);
  assert.deepEqual(halts, ["year-turned"]);
  assert.equal(p.years.length, 1);
  const text = p.years[0].lines.join(" ");
  assert.match(text, /wolf-killer/);
  assert.match(text, /You are bold\./);
  assert.match(text, /lean toward being curious/);
  assert.deepEqual(traitWords(p).map((x) => x.word), ["bold", "curious"]);
});

test("a fresh character is not yet anyone in particular", () => {
  const lines = becoming({ spirits: 50, skills: { smithing: 12 } } as any, SKILL_NAMES, rankOf, null);
  assert.match(lines.join(" "), /Nothing you have done yet/);
});

test("fights and commands are tagged", () => {
  const g = createGame();
  const w = newWorld(6);
  const p = player(w) as any;
  w.core.now = 2 * DAY + 10 * HOUR;
  Object.assign(p, { activity: { kind: "rest", parts: 4, done: 0 }, act: null, pending: null });
  assert.ok(g.engine.exec(w, { type: "halt-activity" }).ok);
  assert.equal(p.done?.["cmd:halt-activity"], undefined, "breaking off a rest says nothing");
  Object.assign(p, { activity: { kind: "work", parts: 4, done: 0 }, act: null, pending: null });
  const r = g.engine.exec(w, { type: "halt-activity" });
  assert.ok(r.ok, String(r.error));
  assert.equal(p.done["cmd:halt-activity"], 1);
  assert.equal(p.traits.discipline, -2);
});
