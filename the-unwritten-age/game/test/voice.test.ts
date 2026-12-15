import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { APPROACHES, checkWords, describe, wordsBonus } from "../src/voice.ts";
import { AI_WORLDBOOKS } from "../src/ai-cards.ts";
import { BED } from "../src/night.ts";
import { region } from "../src/market.ts";

const DAY = 864000, HOUR = 36000;

test("only well-formed words count; anything else is no words at all", () => {
  assert.deepEqual(checkWords({ approach: "plea", fit: 12, gist: "x" }), { approach: "plea", fit: 12 });
  for (const bad of [null, "plea", { approach: "bribe", fit: 5 }, { approach: "plea", fit: 21 }, { approach: "plea", fit: -1 }, { approach: "plea", fit: 2.5 }, { approach: "plea" }]) assert.equal(checkWords(bad), null, JSON.stringify(bad));
});

test("the words move a check a little, never decide it: −15 to +15 whatever the person", () => {
  const extremes = [-60, 0, 60];
  for (const a of APPROACHES)
    for (let fit = 0; fit <= 20; fit++)
      for (const v of extremes) {
        const traits: Record<string, number> = { mercy: v, patience: v, ambition: v, courage: v, fidelity: v, generosity: v };
        const b = wordsBonus({ approach: a, fit }, traits);
        assert.ok(b >= -15 && b <= 15, `${a} ${fit} ${v}: ${b}`);
      }
  assert.equal(wordsBonus(null, {}), 0);
  assert.equal(wordsBonus({ approach: "nonsense", fit: 20 }, {}), -10, "nonsense never helps");
  // A plea lands better on the soft-hearted; a threat on the timid.
  assert.ok(wordsBonus({ approach: "plea", fit: 10 }, { mercy: 60 }) > wordsBonus({ approach: "plea", fit: 10 }, { mercy: -60 }));
  assert.ok(wordsBonus({ approach: "threat", fit: 10 }, { courage: -60 }) > wordsBonus({ approach: "threat", fit: 10 }, { courage: 60 }));
});

test("the judge is told about a person in words, never numbers", () => {
  const d = describe({ name: "Hanne Corr", trade: "cooper", traits: { courage: -45, mercy: 50, patience: 3 }, rel: { aff: 0 } });
  assert.ok(d.includes("timid") && d.includes("soft-hearted"));
  assert.ok(!/\d/.test(d), d);
});

test("the card declares its two AIs as UI-called workers with checked fields and fallbacks", () => {
  assert.equal(AI_WORLDBOOKS.length, 2);
  for (const b of AI_WORLDBOOKS) {
    assert.equal(b.host, "card");
    assert.equal(b.station.kind, "worker");
    assert.deepEqual(b.station.trigger, { on: "ui" });
    assert.ok(b.station.task.length <= 4000);
    assert.ok(b.station.onError.fallback.length >= 1);
    assert.ok(!JSON.stringify(b).includes("{{"), "no macros");
  }
  const judge = AI_WORLDBOOKS[0].station as any;
  const fit = judge.output.find((f: any) => f.name === "fit");
  assert.deepEqual([fit.min, fit.max], [0, 20]);
  assert.deepEqual(judge.output.find((f: any) => f.name === "approach").options, [...APPROACHES]);
});

/** Woken to a thief, in a world where it happens. */
function woken(from: number) {
  for (let seed = from; seed < from + 400; seed++) {
    const g = createGame();
    const w = newWorld(seed);
    const p = player(w) as any;
    for (const h of (region(w).com as any).hh) h.hu = true;
    w.core.now = 20 * DAY + 3 * HOUR;
    w.core.q = [];
    Object.assign(p, { x: BED[0], y: BED[1], coins: 100, pending: null, act: null, path: [], activity: { kind: "rest", parts: 16, done: 0 } });
    p.skills.evasion = 60;
    g.engine.handlers["region.day"](w, "world", { engine: g.engine, halt: () => {} } as any);
    if (p.pending === "intruder") return { g, w, p };
  }
  throw new Error("no one woke");
}

test("well-chosen words help talk a thief round; nonsense hurts; bad fields are refused", () => {
  const a = woken(1);
  assert.equal(a.g.engine.exec(a.w, { type: "intruder", choice: "talk", words: { approach: "bribe", fit: 30 } }).error, "bad-words");
  const back = (words: any) => {
    let n = 0;
    for (let s = 1; s <= 40; s++) {
      const x = woken(s * 5);
      x.p.skills.persuasion = 25;
      x.g.engine.exec(x.w, { type: "intruder", choice: "talk", ...(words ? { words } : {}) });
      if (x.p.coins === 100) n++;
    }
    return n;
  };
  const none = back(null), good = back({ approach: "kindness", fit: 20 }), nonsense = back({ approach: "nonsense", fit: 0 });
  assert.ok(good > none && none >= nonsense, `good ${good}, none ${none}, nonsense ${nonsense}`);
});

test("a journal line from the Chronicler is kept and changes nothing else", () => {
  const g = createGame();
  const w = newWorld(2);
  const p = player(w) as any;
  const coins = p.coins;
  assert.equal(g.engine.exec(w, { type: "diary", text: "" }).ok, false);
  assert.equal(g.engine.exec(w, { type: "diary", text: "x".repeat(801) }).ok, false);
  assert.equal(g.engine.exec(w, { type: "diary", text: "A week at Dorn's bellows. My arms ache." }).ok, true);
  assert.equal(p.diary.length, 1);
  assert.equal(p.coins, coins);
});

test("words at the moot, in requests and in a denial: malformed words are refused (DEC-0071)", () => {
  const g = createGame();
  const w = newWorld(8);
  const p = player(w) as any;
  const bad = { approach: "bribe", fit: 30 };
  p.pending = "moot";
  assert.equal(g.engine.exec(w, { type: "moot", choice: "for", words: bad }).error, "bad-words");
  p.pending = "reckoning";
  p.reckoning = "wynn";
  (w.ents.wynn as any).grudge = { good: "bread", owed: 3, saw: true };
  assert.equal(g.engine.exec(w, { type: "reckon", choice: "deny", words: bad }).error, "bad-words");
  p.pending = null;
  const n = w.ents.wynn as any;
  Object.assign(p, { x: n.x + 1, y: n.y, path: [] });
  n.path = [];
  assert.equal(g.engine.exec(w, { type: "request", npc: "wynn", what: "lend", words: bad }).error, "bad-words");
});

test("well-judged words win more requests than nonsense, over many worlds", () => {
  const wins = { good: 0, nonsense: 0 };
  for (const kind of ["good", "nonsense"] as const)
    for (let seed = 1; seed <= 40; seed++) {
      const g = createGame();
      const w = newWorld(seed);
      const p = player(w) as any;
      g.engine.advanceTo(w, w.core.now + 10);
      const n = w.ents.dorn as any;
      n.rel.fam = 30; n.rel.trust = 20; n.rel.aff = 20;
      Object.assign(p, { x: n.x + 1, y: n.y, path: [] });
      n.path = [];
      const coins = p.coins;
      const words = kind === "good" ? { approach: "reason", fit: 20 } : { approach: "nonsense", fit: 0 };
      const r = g.engine.exec(w, { type: "request", npc: "dorn", what: "lend", words });
      assert.ok(r.ok, String(r.error));
      g.engine.advanceTo(w, w.core.now + 5 * 600);
      if (p.coins > coins) wins[kind]++;
    }
  assert.ok(wins.good > wins.nonsense, JSON.stringify(wins));
});
