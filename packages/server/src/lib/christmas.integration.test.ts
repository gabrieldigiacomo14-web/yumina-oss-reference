import assert from "node:assert/strict";
import test, { before, beforeEach } from "node:test";
import { and, eq, like } from "drizzle-orm";
import { db } from "../db/index.js";
import { creditTransactions, creditWallets, questClaims, usageLogs, user } from "../db/schema.js";
import { CHRISTMAS_ID, DOUBLE_DAYS, WHEEL, christmasState, openPresent, timesFor, wheelAfter } from "./christmas.js";

/**
 * The present calendar against a real schema in PGlite (scripts/test-local-schema.mjs).
 * The week is moved so "now" falls on its fourth day (day 3).
 */
const DAY = 86_400_000;

before(async () => {
  assert.equal(process.env.YUMINA_LOCAL_TEST, "1");
  assert.equal(process.env.DATABASE_URL, "");
  await import(new URL("../../scripts/test-local-schema.mjs", import.meta.url).href);
  process.env.WALLET_BONUS_COMPAT_ENABLED = "true";
});

beforeEach(() => {
  const start = new Date(Date.now() - 3 * DAY - 60_000);
  process.env.CHRISTMAS_STARTS_AT = start.toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(start.getTime() + 7 * DAY).toISOString();
});

async function player() {
  const userId = crypto.randomUUID();
  await db.insert(user).values({ id: userId, name: "Christmas test", email: `${userId}@test.invalid` });
  await db.insert(creditWallets).values({
    userId, plan: "free", planVersion: 2, balance: 100, addonBalance: 0, monthlyCredits: 700,
    periodStart: new Date(Date.now() - 10 * DAY), periodEnd: new Date(Date.now() + 20 * DAY),
  });
  return userId;
}

/** One reply logged on day `day` of the week, through `endpoint`. */
async function played(userId: string, day: number, endpoint = "send", completionTokens = 5) {
  const start = new Date(process.env.CHRISTMAS_STARTS_AT!).getTime();
  await db.insert(usageLogs).values({
    id: crypto.randomUUID(), userId, model: "test/model", endpoint,
    promptTokens: 10, completionTokens, totalTokens: 10 + completionTokens,
    createdAt: new Date(start + day * DAY + 30_000),
  });
}

const balance = async (userId: string) => Math.round((await db.select().from(creditWallets).where(eq(creditWallets.userId, userId)))[0]!.balance);
const ledger = async (userId: string) => {
  const [w] = await db.select().from(creditWallets).where(eq(creditWallets.userId, userId));
  return db.select().from(creditTransactions).where(and(eq(creditTransactions.walletId, w!.id), like(creditTransactions.referenceId, `event:${CHRISTMAS_ID}:%`)));
};

test("today's present needs a turn today, pays once, and lands on a wheel slice", async () => {
  const u = await player();
  await played(u, 2); // yesterday's turn doesn't open today's present
  assert.equal((await openPresent(u)).kind, "play_first");
  await played(u, 3);
  const r = await openPresent(u);
  assert.equal(r.kind, "opened");
  if (r.kind !== "opened") return;
  assert.equal(r.day, 3);
  // Day 3 is Dec 24: the same ten amounts, doubled.
  assert.deepEqual(r.slices, WHEEL.map((n) => n * 2));
  assert.equal(r.slices[r.slice], r.amount);
  assert.equal((await openPresent(u)).kind, "already");
  assert.equal(await balance(u), 100 + r.amount);
  assert.equal((await ledger(u)).length, 1);
});

test("a reply from a card's own game counts as playing; an empty one doesn't", async () => {
  const u = await player();
  await played(u, 3, "side-completion", 0);
  assert.equal((await christmasState(u)).played, false);
  await played(u, 3, "side-completion");
  assert.equal((await christmasState(u)).played, true);
  assert.equal((await openPresent(u)).kind, "opened");
});

/** A present opened earlier in the week: `day`'s, on day `on`, landing on `amount`. */
async function openedOn(userId: string, day: number, on: number, amount: number) {
  const start = new Date(process.env.CHRISTMAS_STARTS_AT!).getTime();
  await db.insert(questClaims).values({
    userId, dayKey: "x", periodKind: "event", periodKey: CHRISTMAS_ID, questKey: `day_${day}`, rewardAmount: amount,
    claimedAt: new Date(start + on * DAY + 60_000),
  });
}

test("a missed present can be made up: after today's, one a day, the earliest first", async () => {
  const u = await player();
  await played(u, 3);
  let s = await christmasState(u);
  assert.deepEqual(s.presents.map((p) => p.status), ["missed", "missed", "missed", "today", "later", "later", "later"]);
  assert.equal(s.spin!.day, 3);
  assert.equal(s.spin!.makeup, false);
  assert.equal((await openPresent(u, new Date(), true)).kind, "no_makeup", "today's comes first");
  assert.equal((await openPresent(u)).kind, "opened");
  s = await christmasState(u);
  assert.equal(s.spin!.day, 0);
  assert.equal(s.spin!.makeup, true);
  assert.equal(s.makeupsLeft, 4);
  const r = await openPresent(u, new Date(), true);
  assert.equal(r.kind, "opened");
  if (r.kind !== "opened") return;
  assert.equal(r.day, 0);
  assert.equal((await openPresent(u, new Date(), true)).kind, "no_makeup", "one a day");
  s = await christmasState(u);
  assert.deepEqual(s.presents.map((p) => p.status), ["opened", "missed", "missed", "opened", "later", "later", "later"]);
  assert.equal(s.spin, null);
  assert.equal(s.makeupsLeft, 3);
  assert.equal((await ledger(u)).length, 2);
});

test("four make-ups at once open one", async () => {
  const u = await player();
  await played(u, 3);
  await openPresent(u);
  const results = await Promise.all([1, 2, 3, 4].map(() => openPresent(u, new Date(), true)));
  assert.equal(results.filter((r) => r.kind === "opened").length, 1, JSON.stringify(results));
  assert.equal((await ledger(u)).length, 2);
});

test("nothing missed: no make-up, and yesterday's make-up doesn't use up today's", async () => {
  const none = await player();
  for (const d of [0, 1, 2]) await openedOn(none, d, d, 70);
  await played(none, 3);
  await openPresent(none);
  assert.equal((await openPresent(none, new Date(), true)).kind, "no_makeup");
  assert.equal((await christmasState(none)).spin, null);

  const u = await player();
  await openedOn(u, 2, 2, 70);
  await openedOn(u, 0, 2, 70); // made up yesterday
  await played(u, 3);
  await openPresent(u);
  const r = await openPresent(u, new Date(), true);
  assert.equal(r.kind === "opened" && r.day, 1);
});

test("a missed Dec 24 present still pays double when made up, and goes first", async () => {
  const start = new Date(Date.now() - 5 * DAY - 60_000);
  process.env.CHRISTMAS_STARTS_AT = start.toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(start.getTime() + 7 * DAY).toISOString();
  const u = await player();
  await played(u, 5);
  const first = await openPresent(u);
  assert.ok(first.kind === "opened" && first.slices.every((n) => (WHEEL as readonly number[]).includes(n)), "Dec 26 is not doubled");
  const r = await openPresent(u, new Date(), true);
  assert.equal(r.kind, "opened");
  if (r.kind !== "opened") return;
  assert.equal(r.day, DOUBLE_DAYS[0]);
  assert.equal(r.amount % 2, 0);
  assert.ok((WHEEL as readonly number[]).includes(r.amount / 2));
});

test("after a low spin the low slices are off the next wheel, doubled or not", async () => {
  assert.deepEqual(wheelAfter(null), WHEEL);
  assert.deepEqual(wheelAfter(60), WHEEL);
  assert.deepEqual(wheelAfter(50), [66, 70, 77, 88, 99, 128]);
  assert.deepEqual(wheelAfter(40), [66, 70, 77, 88, 99, 128]);
  assert.deepEqual(wheelAfter(30), [77, 88, 99, 128]);
  for (let i = 0; i < 12; i++) {
    const u = await player();
    await openedOn(u, 2, 2, 30);
    await played(u, 3);
    const s = await christmasState(u);
    assert.deepEqual(s.spin, { day: 3, slices: [154, 176, 198, 256], lucky: true, double: true, makeup: false });
    const r = await openPresent(u);
    assert.ok(r.kind === "opened" && r.amount >= 154);
  }
  // A doubled low spin (2 x 40) counts as the 40 it landed on, not as 80.
  const start = new Date(Date.now() - 4 * DAY - 60_000);
  process.env.CHRISTMAS_STARTS_AT = start.toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(start.getTime() + 7 * DAY).toISOString();
  const u = await player();
  await openedOn(u, 3, 3, 40 * timesFor(3));
  assert.equal((await christmasState(u)).spin!.slices[0], 66 * 2);
});

test("four opens at once pay exactly one", async () => {
  const u = await player();
  await played(u, 3);
  const results = await Promise.all([openPresent(u), openPresent(u), openPresent(u), openPresent(u)]);
  const opened = results.filter((r) => r.kind === "opened");
  assert.equal(opened.length, 1, JSON.stringify(results));
  assert.equal((await ledger(u)).length, 1);
  assert.equal(await balance(u), 100 + (opened[0] as { amount: number }).amount);
});

test("the wheel averages about 71, so about 500 for seven plain spins", () => {
  const avg = WHEEL.reduce((a, n) => a + n, 0) / WHEEL.length;
  assert.ok(Math.abs(avg * 7 - 500) < 10, String(avg * 7));
});

test("outside the week nothing opens", async () => {
  const u = await player();
  process.env.CHRISTMAS_STARTS_AT = new Date(Date.now() + DAY).toISOString();
  process.env.CHRISTMAS_ENDS_AT = new Date(Date.now() + 8 * DAY).toISOString();
  assert.equal((await openPresent(u)).kind, "closed");
});
