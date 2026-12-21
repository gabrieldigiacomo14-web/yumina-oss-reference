import assert from "node:assert/strict";
import test, { before, beforeEach } from "node:test";
import { and, eq, like } from "drizzle-orm";
import { db } from "../db/index.js";
import { creditTransactions, creditWallets, questClaims, usageLogs, user } from "../db/schema.js";
import { BOOK_BONUS, DAILY_CAP, FINDS_PER_DAY, PLAY_STEPS, GOAL_REWARD, HEARTH_ID, OWN_GOALS, OWN_REWARD, RECIPE_IDS, TREAT_REWARD, bake, bakeAll, findsFor, claimGlow, hearthState, pickUp, resetSiteTreatsCache, type RecipeId } from "./golden-hearth.js";

/**
 * The Golden Hearth against a real schema in PGlite (scripts/test-local-schema.mjs):
 * real wallet, real ledger, real claim rows. The Christmas window is moved
 * around "now" so the code's own clock is inside (or outside) the week.
 */
const DAY = 86_400_000;

function weekAroundNow(daysIn = 3) {
  const start = new Date(Date.now() - daysIn * DAY - 60_000);
  process.env.CHRISTMAS_STARTS_AT = start.toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(start.getTime() + 7 * DAY).toISOString();
  return start;
}

before(async () => {
  assert.equal(process.env.YUMINA_LOCAL_TEST, "1");
  assert.equal(process.env.DATABASE_URL, "");
  await import(new URL("../../scripts/test-local-schema.mjs", import.meta.url).href);
  process.env.WALLET_BONUS_COMPAT_ENABLED = "true";
});

beforeEach(() => {
  weekAroundNow();
  delete process.env.CHRISTMAS_HEARTH_GOALS;
  resetSiteTreatsCache();
});

async function player() {
  const userId = crypto.randomUUID();
  await db.insert(user).values({ id: userId, name: "Hearth test", email: `${userId}@test.invalid` });
  await db.insert(creditWallets).values({
    userId, plan: "free", planVersion: 2, balance: 100, addonBalance: 0, monthlyCredits: 700,
    periodStart: new Date(Date.now() - 10 * DAY), periodEnd: new Date(Date.now() + 20 * DAY),
  });
  return userId;
}

/** Play on day `day` (0 = first day) long enough for `n` ingredients: a reply every minute. */
async function turns(userId: string, day: number, n: number) {
  const start = new Date(process.env.CHRISTMAS_STARTS_AT!).getTime();
  const minutes = n <= 0 ? 0 : PLAY_STEPS[Math.min(n, PLAY_STEPS.length) - 1]!;
  for (let i = 0; i < minutes; i++) {
    await db.insert(usageLogs).values({
      id: crypto.randomUUID(), userId, model: "test/model", endpoint: "send",
      promptTokens: 10, completionTokens: 5, totalTokens: 15,
      createdAt: new Date(start + day * DAY + (i + 1) * 60_000),
    });
  }
}

const walletOf = async (userId: string) => (await db.select().from(creditWallets).where(eq(creditWallets.userId, userId)))[0]!;
const ledger = async (userId: string) => {
  const w = await walletOf(userId);
  return db.select().from(creditTransactions).where(and(eq(creditTransactions.walletId, w.id), like(creditTransactions.referenceId, `event:${HEARTH_ID}:%`)));
};

test("three minutes of play make hot cocoa: it pays once, through the wallet and the ledger", async () => {
  const u = await player();
  await turns(u, 3, 2);
  const s = await hearthState(u);
  assert.equal(s.phase, "open");
  assert.equal(s.pantry!.milk, 1);
  assert.equal(s.pantry!.cocoa, 1);
  assert.deepEqual(s.today, { gathered: 2, minutes: 3, nextIn: 2, found: 0 });

  const r = await bake(u, "cocoa");
  assert.equal(r.kind, "baked");
  assert.equal((await bake(u, "cocoa")).kind, "missing");
  const w = await walletOf(u);
  assert.equal(Math.round(w.balance), 100 + TREAT_REWARD);
  assert.equal(Math.round(w.addonBalance), TREAT_REWARD);
  const rows = await ledger(u);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.amount, TREAT_REWARD);
  const after = await hearthState(u);
  assert.equal(after.baked!.cocoa, 1);
  assert.equal(after.pantry!.milk, 0);
  assert.equal(after.earned, TREAT_REWARD);
});

test("five clicks at once with ingredients for one treat bake exactly one", async () => {
  const u = await player();
  await turns(u, 3, 2);
  const results = await Promise.all(Array.from({ length: 5 }, () => bake(u, "cocoa")));
  assert.equal(results.filter((r) => r.kind === "baked").length, 1);
  assert.equal(results.filter((r) => r.kind === "missing").length, 4);
  assert.equal((await ledger(u)).length, 1);
  assert.equal(Math.round((await walletOf(u)).balance), 100 + TREAT_REWARD);
});

test("nothing to bake with an empty pantry, and unknown recipes are refused", async () => {
  const u = await player();
  assert.equal((await bake(u, "cocoa")).kind, "missing");
  for (const bad of ["toString", "__proto__", "", null, 4, { a: 1 }]) assert.equal((await bake(u, bad)).kind, "unknown");
  assert.equal((await db.select().from(questClaims).where(eq(questClaims.userId, u))).length, 0);
});

test("play past the last step gathers nothing more, and play outside the week doesn't count", async () => {
  const u = await player();
  await turns(u, 1, 5);
  await turns(u, 1, 5); // the same minutes again: still one day's five
  await turns(u, -1, 5);
  const s = await hearthState(u);
  assert.equal(Object.values(s.pantry!).reduce((a, b) => a + b, 0), DAILY_CAP);
});

test("a card's own game is play time too; empty replies don't count", async () => {
  const u = await player();
  const start = new Date(process.env.CHRISTMAS_STARTS_AT!).getTime() + 2 * DAY; // yesterday, so every reply is in the past
  const game = (minute: number, second: number, completionTokens = 5) => db.insert(usageLogs).values({
    id: crypto.randomUUID(), userId: u, model: "test/model", endpoint: "side-completion",
    promptTokens: 10, completionTokens, totalTokens: 10 + completionTokens,
    createdAt: new Date(start + minute * 60_000 + second * 1000),
  });
  // A game move asking for four replies at once, then play every minute or so until minute 14.
  for (const s of [1, 2, 3, 4]) await game(5, s);
  for (const minute of [6, 8, 10, 12, 14]) await game(minute, 1);
  // An empty reply much later: not play.
  await game(40, 0, 0);
  const s = await hearthState(u);
  // 5:01 to 14:01 is 9 minutes, plus one: 10 minutes, four ingredients.
  assert.equal(Object.values(s.pantry!).reduce((a, b) => a + b, 0), 4);
});

test("baking all six treats pays the recipe book once", async () => {
  const u = await player();
  // At least 32 ingredients, one full deck: every recipe's ingredients come twice in it, whoever the player is.
  weekAroundNow(6);
  for (const day of [0, 1, 2, 3, 4, 5, 6]) await turns(u, day, DAILY_CAP);
  let bonuses = 0;
  for (let guard = 0; guard < 40; guard++) {
    const s = await hearthState(u);
    // bake what has been baked least, like a player chasing the book
    const next = [...RECIPE_IDS].sort((a, b) => s.baked![a] - s.baked![b]).find((id: RecipeId) => {
      const needs = s.recipes.find((r) => r.id === id)!.needs;
      return Object.entries(needs).every(([k, n]) => s.pantry![k as keyof typeof s.pantry] >= (n ?? 0));
    });
    if (!next) break;
    const r = await bake(u, next);
    assert.equal(r.kind, "baked");
    if (r.kind === "baked") bonuses += r.bonus + r.goal;
  }
  const s = await hearthState(u);
  for (const id of RECIPE_IDS) assert.ok(s.baked![id] >= 1, `never baked ${id}`);
  const treats = Object.values(s.baked!).reduce((a, b) => a + b, 0);
  const own = OWN_GOALS.filter((n) => treats >= n).length * OWN_REWARD;
  assert.equal(bonuses, BOOK_BONUS + own);
  assert.equal(s.book.claimed, true);
  for (const v of Object.values(s.pantry!)) assert.ok(v >= 0);
  assert.equal(s.earned, treats * TREAT_REWARD + BOOK_BONUS + own);
  assert.equal(Math.round((await walletOf(u)).balance), 100 + treats * TREAT_REWARD + BOOK_BONUS + own);
});

test("bake all: everything the pantry allows in one go, paid like one at a time", async () => {
  const u = await player();
  weekAroundNow(6);
  for (const day of [0, 1, 2, 3, 4, 5, 6]) await turns(u, day, DAILY_CAP);
  const [a, b] = await Promise.all([bakeAll(u), bakeAll(u)]); // a double click
  assert.deepEqual([a.kind, b.kind].sort(), ["baked", "missing"]);
  const r = a.kind === "baked" ? a : b;
  if (r.kind !== "baked") return;
  const s = await hearthState(u);
  assert.equal(Object.values(s.baked!).reduce((x, y) => x + y, 0), r.count);
  assert.ok(r.count >= 10, `baked ${r.count}`);
  for (const id of RECIPE_IDS) assert.ok(s.baked![id] >= 1, `never baked ${id}`);
  assert.equal(r.amount, r.count * TREAT_REWARD);
  assert.equal(r.bonus, BOOK_BONUS);
  assert.equal(r.goal, OWN_GOALS.filter((n) => r.count >= n).length * OWN_REWARD);
  assert.equal(s.earned, r.amount + r.bonus + r.goal);
  assert.equal(Math.round((await walletOf(u)).balance), 100 + s.earned!);
  assert.equal((await ledger(u)).length, (await db.select().from(questClaims).where(eq(questClaims.userId, u))).length);
  assert.ok(s.recipes.every((x) => !Object.entries(x.needs).every(([k, n]) => s.pantry![k as keyof typeof s.pantry] >= (n ?? 0))), "nothing left to bake");
  assert.equal((await bakeAll(await player())).kind, "missing");
});

test("own goals pay once each, on the treat that reaches them, whatever the site does", async () => {
  const u = await player();
  weekAroundNow(6);
  for (const day of [0, 1, 2, 3, 4, 5, 6]) {
    await turns(u, day, DAILY_CAP);
    // and every hidden sack of the week: a player who does everything
    for (const f of findsFor(u, day)) {
      await db.insert(questClaims).values({ userId: u, dayKey: "x", periodKind: "event", periodKey: HEARTH_ID, questKey: `find_d${day}_${f.spot}`, rewardAmount: 0 });
    }
  }
  process.env.CHRISTMAS_HEARTH_GOALS = "900000,900001,900002"; // the fire stays far off
  resetSiteTreatsCache();
  assert.deepEqual((await hearthState(u)).ownGoals.map((g) => g.claimed), [false, false, false]);
  let baked = 0;
  for (let guard = 0; guard < 40 && baked < OWN_GOALS[OWN_GOALS.length - 1]!; guard++) {
    const s = await hearthState(u);
    const next = RECIPE_IDS.find((id) => Object.entries(s.recipes.find((r) => r.id === id)!.needs)
      .every(([k, n]) => s.pantry![k as keyof typeof s.pantry] >= (n ?? 0)));
    if (!next) break;
    const r = await bake(u, next);
    assert.equal(r.kind, "baked");
    baked++;
    if (r.kind !== "baked") continue;
    const own = (OWN_GOALS as readonly number[]).includes(baked) ? OWN_REWARD : 0;
    assert.equal(r.goal, own, `treat ${baked}`);
    assert.ok(r.bonus === 0 || r.bonus === BOOK_BONUS, "bonus is the recipe book only");
    const after = await hearthState(u);
    assert.deepEqual(after.ownGoals.map((g) => g.claimed), OWN_GOALS.map((n) => baked >= n));
  }
  assert.ok(baked >= OWN_GOALS[OWN_GOALS.length - 1]!, `only baked ${baked}`);
  const rows = (await ledger(u)).filter((x) => /:own_[0-9]$/.test(x.referenceId ?? ""));
  assert.equal(rows.length, OWN_GOALS.length);
  assert.ok(rows.every((x) => Math.round(Number(x.amount)) === OWN_REWARD));
  assert.equal((await hearthState(null)).ownGoals.every((g) => !g.claimed), true);
});

test("shared fire goals: reached, baked enough, collected once", async () => {
  const a = await player();
  const b = await player();
  await turns(a, 3, 2);
  assert.equal((await bake(a, "cocoa")).kind, "baked");
  const site = (await hearthState(null)).siteTreats;
  process.env.CHRISTMAS_HEARTH_GOALS = `${site},${site + 1000},${site + 2000}`;
  resetSiteTreatsCache();

  const sa = await hearthState(a);
  assert.deepEqual(sa.goals.map((g) => g.claimable), [true, false, false]);
  assert.equal((await claimGlow(a, 0)).kind, "claimed");
  assert.equal((await claimGlow(a, 0)).kind, "already");
  assert.equal((await claimGlow(b, 0)).kind, "bake_first");
  assert.equal((await claimGlow(a, 1)).kind, "not_reached");
  for (const bad of [-1, 3, 1.5, "0", null]) assert.equal((await claimGlow(a, bad)).kind, "unknown");
  assert.equal((await hearthState(a)).goals[0]!.claimed, true);
  assert.equal(Math.round((await walletOf(a)).balance), 100 + TREAT_REWARD + GOAL_REWARD);
});

test("a new treat shows on the page at once but is never counted twice toward a goal", async () => {
  const a = await player();
  await turns(a, 3, 2);
  const counted = (await hearthState(null)).siteTreats;
  // The goal sits one treat above what the site will really have after this bake.
  process.env.CHRISTMAS_HEARTH_GOALS = `${counted + 2},${counted + 1000},${counted + 2000}`;
  // A count that runs while the bake commits (here: a cached count, then the bake) ...
  resetSiteTreatsCache();
  assert.equal((await hearthState(null)).siteTreats, counted);
  assert.equal((await bake(a, "cocoa")).kind, "baked");
  // ... shows the new treat right away,
  assert.equal((await hearthState(null)).siteTreats, counted + 1);
  // and a count that already includes it doesn't add it again.
  resetSiteTreatsCache();
  assert.equal((await hearthState(null)).siteTreats, counted + 1);
  assert.equal((await claimGlow(a, 0)).kind, "not_reached");
});

test("a guest sees the recipes and the fire, nothing of anyone's pantry", async () => {
  const s = await hearthState(null);
  assert.equal(s.guest, true);
  assert.equal(s.pantry, undefined);
  assert.equal(s.recipes.length, 6);
});

test("before the week: nothing to bake or collect", async () => {
  const u = await player();
  process.env.CHRISTMAS_STARTS_AT = new Date(Date.now() + 2 * DAY).toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(Date.now() + 9 * DAY).toISOString();
  const s = await hearthState(u);
  assert.equal(s.phase, "before");
  assert.equal(s.active, false);
  assert.equal((await bake(u, "cocoa")).kind, "closed");
  assert.equal((await claimGlow(u, 0)).kind, "closed");
});

test("after the week: baking stops, reached goals stay collectable for three days", async () => {
  const u = await player();
  await turns(u, 3, 2);
  assert.equal((await bake(u, "cocoa")).kind, "baked");
  const start = new Date(Date.now() - 8 * DAY);
  // Move the week into the past, keeping the treat's turns inside it.
  process.env.CHRISTMAS_STARTS_AT = start.toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(start.getTime() + 7 * DAY).toISOString();
  process.env.CHRISTMAS_HEARTH_GOALS = "1,2000000,3000000";
  resetSiteTreatsCache();
  const s = await hearthState(u);
  assert.equal(s.phase, "after");
  assert.equal(s.glowOpen, true);
  assert.equal(s.nextDayAt, null);
  assert.equal((await bake(u, "eggnog")).kind, "closed");
  assert.equal((await claimGlow(u, 0)).kind, "claimed");

  // Four days after: the grace is over too.
  const old = new Date(Date.now() - 11 * DAY);
  process.env.CHRISTMAS_STARTS_AT = old.toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(old.getTime() + 7 * DAY).toISOString();
  assert.equal((await claimGlow(u, 1)).kind, "closed");
  resetSiteTreatsCache();
  const over = await hearthState(u);
  assert.equal(over.glowOpen, false);
  // The final count stays on the page.
  assert.ok(over.siteTreats >= 1);
  assert.equal(over.goals[0]!.claimed, true);
});

test("a hidden ingredient: picked up once, goes in the pantry, pays nothing", async () => {
  const u = await player();
  await turns(u, 3, 2);
  let s = await hearthState(u);
  assert.equal(s.finds!.length, FINDS_PER_DAY);
  assert.equal(s.findsPerDay, FINDS_PER_DAY);
  const spot = s.finds![0]!.spot;
  const r = await pickUp(u, spot);
  assert.equal(r.kind, "found");
  if (r.kind !== "found") return;
  assert.equal(r.foundToday, 1);
  assert.equal((await pickUp(u, spot)).kind, "already");
  s = await hearthState(u);
  assert.equal(s.finds!.length, FINDS_PER_DAY - 1);
  assert.equal(s.today!.found, 1);
  assert.equal(Object.values(s.pantry!).reduce((a, b) => a + b, 0), 3);
  assert.ok(s.pantry![r.ingredient] >= 1);
  assert.equal(Math.round((await walletOf(u)).balance), 100);
  assert.equal(s.earned, 0);
  // a page with nothing today, and nonsense
  const empty = ["discover", "library", "community", "profile"].find((p) => !s.finds!.some((f) => f.spot === p) && p !== spot)!;
  assert.equal((await pickUp(u, empty)).kind, "none");
  for (const bad of ["kitchen", "settings", "", null, 3, { a: 1 }]) assert.equal((await pickUp(u, bad)).kind, "unknown");
});

test("picking up the same ingredient twice at once counts it once", async () => {
  const u = await player();
  const spot = (await hearthState(u)).finds![0]!.spot;
  const results = await Promise.all([pickUp(u, spot), pickUp(u, spot), pickUp(u, spot)]);
  assert.equal(results.filter((r) => r.kind === "found").length, 1);
  assert.equal(Object.values((await hearthState(u)).pantry!).reduce((a, b) => a + b, 0), 1);
});

test("nothing to pick up outside the week", async () => {
  const u = await player();
  process.env.CHRISTMAS_STARTS_AT = new Date(Date.now() + DAY).toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(Date.now() + 8 * DAY).toISOString();
  assert.equal((await pickUp(u, "library")).kind, "closed");
  assert.deepEqual((await hearthState(u)).finds, []);
});

test("two pick-ups at the same moment name the two ingredients the pantry actually got", async () => {
  for (let tries = 0; tries < 6; tries++) {
    const u = await player();
    await turns(u, 3, 1);
    const s = await hearthState(u);
    const before = { ...s.pantry! };
    const [a, b] = s.finds!;
    const results = await Promise.all([pickUp(u, a!.spot), pickUp(u, b!.spot)]);
    assert.deepEqual(results.map((r) => r.kind), ["found", "found"]);
    const named = results.map((r) => (r.kind === "found" ? r.ingredient : "")).sort();
    const after = (await hearthState(u)).pantry!;
    const got = Object.keys(after).flatMap((k) => Array(after[k as keyof typeof after] - before[k as keyof typeof before]).fill(k)).sort();
    assert.deepEqual(named, got);
    assert.deepEqual(results.map((r) => (r.kind === "found" ? r.foundToday : 0)).sort(), [1, 2]);
  }
});
