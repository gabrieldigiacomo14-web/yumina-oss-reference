import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_CAP, DECK_SIZE, FINDS_PER_DAY, FIND_SLOTS, FIND_SPOTS, INGREDIENTS, RECIPES, RECIPE_IDS,
  bakedFrom, bakedTotal, canBake, dealt, findsFor, gatheredCount, glowGoals, glowOpen, glowStates, hearthDay, hearthOpen, ingredientsFor, isRecipe, minutesToNext, playMinutes, PLAY_STEPS, pantry,
} from "./golden-hearth.js";

/** Play per day, given as the ingredients it should gather (n over the cap plays past the last step). */
const turns = (...perDay: number[]) => new Map(perDay.map((n, d) => [d, n <= 0 ? 0 : n <= PLAY_STEPS.length ? PLAY_STEPS[n - 1]! : 30 * n] as const));

describe("golden hearth window", () => {
  beforeEach(() => { delete process.env.CHRISTMAS_STARTS_AT; delete process.env.CHRISTMAS_ENDS_AT; });

  it("bakes during Christmas week, goals stay collectable three more days", () => {
    assert.equal(hearthOpen(new Date("2026-12-21T04:59:59Z")), false);
    assert.equal(hearthOpen(new Date("2026-12-21T05:00:00Z")), true);
    assert.equal(hearthOpen(new Date("2026-12-28T04:59:59Z")), true);
    assert.equal(hearthOpen(new Date("2026-12-28T05:00:00Z")), false);
    assert.equal(glowOpen(new Date("2026-12-28T05:00:00Z")), true);
    assert.equal(glowOpen(new Date("2026-12-31T04:59:59Z")), true);
    assert.equal(glowOpen(new Date("2026-12-31T05:00:00Z")), false);
    assert.equal(glowOpen(new Date("2026-12-20T12:00:00Z")), false);
  });

  it("days turn over at midnight US Eastern", () => {
    assert.equal(hearthDay(new Date("2026-12-21T05:00:00Z")), 0);
    assert.equal(hearthDay(new Date("2026-12-22T04:59:59Z")), 0);
    assert.equal(hearthDay(new Date("2026-12-22T05:00:00Z")), 1);
    assert.equal(hearthDay(new Date("2026-12-27T20:00:00Z")), 6);
  });
});

describe("golden hearth ingredients", () => {
  it("one at 1, 3, 5, 10 and 15 minutes played, then no more", () => {
    assert.deepEqual([0, 0.5, 1, 2.9, 3, 4.9, 5, 9, 10, 14.9, 15, 500].map(ingredientsFor), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    assert.equal(ingredientsFor(500), DAILY_CAP);
    assert.deepEqual([0, 1, 3, 9.5, 14.2, 15].map(minutesToNext), [1, 2, 2, 1, 1, null]);
  });

  it("play time: stretches of replies, a long pause doesn't count", () => {
    const m = 60_000;
    assert.equal(playMinutes([]), 0);
    assert.equal(playMinutes([0]), 1, "one reply is a minute");
    assert.equal(playMinutes([0, 4 * m, 8 * m]), 9, "replies 4 minutes apart: all of it");
    assert.equal(playMinutes([8 * m, 0, 4 * m]), 9, "order doesn't matter");
    assert.equal(playMinutes([0, 2 * m, 60 * m, 61 * m]), 3 + 2, "an hour away isn't play");
    assert.equal(playMinutes([0, 5 * m + 1]), 2, "just over the gap: two stretches of a minute");
  });

  it("a longer deal starts with the shorter one, and people get different orders", () => {
    assert.deepEqual(dealt("u1", 10), dealt("u1", 40).slice(0, 10));
    assert.notDeepEqual(dealt("u1", DECK_SIZE), dealt("u2", DECK_SIZE));
  });

  it("the first two ingredients make hot cocoa; every deck covers each recipe twice", () => {
    const need: Record<string, number> = {};
    for (const r of Object.values(RECIPES)) for (const [k, n] of Object.entries(r)) need[k] = (need[k] ?? 0) + n * 2;
    for (const u of ["a", "b", "c", "d", "e"]) {
      assert.deepEqual([...dealt(u, 2)].sort(), ["cocoa", "milk"]);
      for (const deckNo of [0, 1, 2]) {
        const counts: Record<string, number> = {};
        for (const k of dealt(u, DECK_SIZE * (deckNo + 1)).slice(DECK_SIZE * deckNo)) counts[k] = (counts[k] ?? 0) + 1;
        assert.deepEqual(counts, need, `${u} deck ${deckNo}`);
      }
    }
    assert.equal(DECK_SIZE, 32);
  });

  it("only known ingredients are ever dealt", () => {
    for (const k of dealt("x", 200)) assert.ok((INGREDIENTS as readonly string[]).includes(k));
  });
});

describe("golden hearth pantry and baking", () => {
  it("the pantry is what play gathered minus what was baked", () => {
    const t = turns(2);
    const before = pantry("p", t, new Map());
    assert.equal(before.milk, 1);
    assert.equal(before.cocoa, 1);
    assert.ok(canBake(before, "cocoa"));
    const after = pantry("p", t, new Map([["bake_cocoa_1", 10]]));
    assert.equal(after.milk, 0);
    assert.equal(after.cocoa, 0);
    assert.equal(canBake(after, "cocoa"), false);
  });

  it("hidden ingredients: FINDS_PER_DAY different pages a day, fixed for the day, each adds one to the pantry", () => {
    const sum = (inv: Record<string, number>) => Object.values(inv).reduce((a, b) => a + b, 0);
    for (let u = 0; u < 50; u++) {
      const f = findsFor(`u${u}`, 2);
      assert.equal(f.length, FINDS_PER_DAY);
      assert.equal(new Set(f.map((x) => x.spot)).size, FINDS_PER_DAY);
      for (const x of f) { assert.ok(FIND_SPOTS.includes(x.spot)); assert.ok(x.slot >= 0 && x.slot < FIND_SLOTS); }
      assert.deepEqual(findsFor(`u${u}`, 2), f);
    }
    // a full day: 15 minutes of play plus every find is 8, as before the finds
    assert.equal(DAILY_CAP + FINDS_PER_DAY, 8);
    const claims = new Map([["find_d0_library", 0], ["find_d0_profile", 0]]);
    assert.equal(gatheredCount(turns(3), claims), 5);
    assert.equal(sum(pantry("p", turns(3), claims)), 5);
    assert.deepEqual(Object.entries(pantry("p", turns(3), claims)).filter(([, n]) => n).sort(), Object.entries(
      dealt("p", 5).reduce((a, k) => ({ ...a, [k]: (a[k] ?? 0) + 1 }), {} as Record<string, number>)).sort());
  });

  it("a day's play past the cap gathers nothing more", () => {
    const sum = (inv: Record<string, number>) => Object.values(inv).reduce((a, b) => a + b, 0);
    assert.equal(sum(pantry("p", turns(DAILY_CAP), new Map())), DAILY_CAP);
    assert.equal(sum(pantry("p", turns(DAILY_CAP * 5), new Map())), DAILY_CAP);
    assert.equal(sum(pantry("p", turns(3, 0, 50), new Map())), 3 + DAILY_CAP);
  });

  /** Every hidden ingredient of the week picked up: FINDS_PER_DAY a day for `days` days. */
  const allFinds = (id: string, days = 7) => new Map(Array.from({ length: days }, (_, d) => findsFor(id, d).map((f) => [`find_d${d}_${f.spot}`, 0] as const)).flat());

  /** Bake until nothing more can be baked. `smart` bakes the treat it has baked least first (what someone chasing the recipe book does). */
  function bakeAll(id: string, t: Map<number, number>, smart: boolean, finds = new Map<string, number>()): Map<string, number> {
    const claims = new Map<string, number>(finds);
    for (let guard = 0; guard < 100; guard++) {
      const inv = pantry(id, t, claims);
      const order = smart ? [...RECIPE_IDS].sort((a, b) => bakedFrom(claims)[a] - bakedFrom(claims)[b]) : RECIPE_IDS;
      const r = order.find((x) => canBake(inv, x));
      if (!r) break;
      claims.set(`bake_${r}_${bakedFrom(claims)[r] + 1}`, 10);
    }
    return claims;
  }

  it("baking never leaves the pantry below zero when every bake was allowed", () => {
    for (let u = 0; u < 200; u++) {
      for (const smart of [false, true]) {
        const id = `bake${u}`;
        const t = turns(...Array(7).fill(DAILY_CAP));
        const claims = bakeAll(id, t, smart, allFinds(id));
        const inv = pantry(id, t, claims);
        for (const k of INGREDIENTS) assert.ok(inv[k] >= 0, `${id} ${k} ${inv[k]}`);
        assert.ok(bakedTotal(bakedFrom(claims)) >= 16, `${id} baked ${bakedTotal(bakedFrom(claims))}`);
      }
    }
  });

  it("a full week of play bakes about 20 treats and the whole recipe book", () => {
    for (let u = 0; u < 200; u++) {
      const baked = bakedFrom(bakeAll(`full${u}`, turns(...Array(7).fill(DAILY_CAP)), true, allFinds(`full${u}`)));
      assert.ok(bakedTotal(baked) >= 18, `full${u} baked ${bakedTotal(baked)}`);
      for (const r of RECIPE_IDS) assert.ok(baked[r] >= 1, `full${u} never baked ${r}`);
    }
  });

  it("a light player (10 minutes a day, 3 days) still bakes a couple of treats", () => {
    for (let u = 0; u < 200; u++) {
      const n = bakedTotal(bakedFrom(bakeAll(`light${u}`, turns(4, 4, 4), true)));
      assert.ok(n >= 2, `light${u} baked only ${n}`);
    }
  });

  it("reads baked treats back from claim keys and ignores others", () => {
    const b = bakedFrom(new Map([["bake_tart_1", 10], ["bake_tart_2", 10], ["bake_yule_1", 10], ["book", 100], ["glow_1", 50], ["bake_nope_1", 10]]));
    assert.equal(b.tart, 2);
    assert.equal(b.yule, 1);
    assert.equal(bakedTotal(b), 3);
  });

  it("only real recipe names are accepted", () => {
    assert.ok(isRecipe("cocoa"));
    assert.equal(isRecipe("toString"), false);
    assert.equal(isRecipe("__proto__"), false);
    assert.equal(isRecipe(""), false);
    assert.equal(isRecipe(3), false);
  });
});

describe("golden hearth shared fire", () => {
  afterEach(() => { delete process.env.CHRISTMAS_HEARTH_GOALS; });

  it("three rising goals, resizable for testing", () => {
    assert.deepEqual(glowGoals().map((g) => g.goal), [1_000, 5_000, 10_000]);
    process.env.CHRISTMAS_HEARTH_GOALS = "2,5,9";
    assert.deepEqual(glowGoals().map((g) => g.goal), [2, 5, 9]);
    process.env.CHRISTMAS_HEARTH_GOALS = "9,5,2";
    assert.deepEqual(glowGoals().map((g) => g.goal), [1_000, 5_000, 10_000]);
    process.env.CHRISTMAS_HEARTH_GOALS = "abc";
    assert.deepEqual(glowGoals().map((g) => g.goal), [1_000, 5_000, 10_000]);
  });

  it("a goal is collectable once reached, by someone who baked enough, once", () => {
    process.env.CHRISTMAS_HEARTH_GOALS = "2,5,9";
    const s = glowStates(6, 3, new Map([["glow_1", 50]]));
    assert.deepEqual(s.map((g) => [g.reached, g.claimed, g.claimable]), [[true, true, false], [true, false, true], [false, false, false]]);
    // One treat of your own is enough for every goal; none isn't.
    assert.equal(glowStates(6, 1, new Map())[1]!.claimable, true);
    assert.equal(glowStates(6, 0, new Map())[1]!.claimable, false);
    // Guests (baked unknown) and a closed window never see a claim button.
    assert.equal(glowStates(6, null, new Map())[0]!.claimable, false);
    assert.equal(glowStates(6, 9, new Map(), false)[0]!.claimable, false);
  });
});
