import { randomInt } from "node:crypto";
import { and, eq, gt, gte, lt, sql } from "drizzle-orm";
import { db, flagWrite } from "../db/index.js";
import { creditWallets, questClaims, usageLogs } from "../db/schema.js";
import { getCheckInWindow } from "./check-ins.js";
import { ensureWallet } from "./credit-service.js";
import { attachBonus, bonusCompatibilityEnabled } from "./free-credit-policy.js";
import { posthog } from "./posthog.js";
import { QUEST_TURN_ENDPOINTS_SQL } from "./quest-turn-endpoints.js";
import { insertHashedTransaction, type LedgerDatabase } from "./transaction-hash.js";

/**
 * Christmas 2026: the present calendar.
 *
 * One present a day, Christmas week: Mon Dec 21 through Sun Dec 27, US
 * Eastern. Today's present opens once you've played one turn that day,
 * and opening it spins a wheel of WHEEL's ten amounts, each equally likely.
 * The server picks the slice; the page only animates to it. After a low spin
 * the next wheel comes without its low slices (wheelAfter), and the presents of
 * Dec 24 and 25 pay double (DOUBLE_DAYS). A turn is a story
 * reply or a reply a card's own game asked for (EVENT_PLAY_ENDPOINTS_SQL).
 * A missed present can be made up: once today's is open, one earlier one can be
 * opened too, one a day (Jason, Dec 19). Opened presents are rows in
 * `quest_claims` (periodKind "event", periodKey CHRISTMAS_ID, questKey
 * "day_<n>", rewardAmount = what the wheel gave), whose unique key keeps each
 * day from paying twice. No DDL.
 *
 * CHRISTMAS_STARTS_AT / CHRISTMAS_ENDS_AT move the window (to test locally,
 * set the start to the past). Days turn over every 24h from the start, which
 * is midnight Eastern for the default dates.
 */
export const CHRISTMAS_ID = "christmas-2026";
const PERIOD_KIND = "event";
/** The Wishing Tree's one reward (lib/wish-tree.ts). */
export const WISH_KEY = "wish";
/** Mushies for hanging a wish, once (lib/wish-tree.ts pays them). */
export const WISH_REWARD = 50;
const DAY_MS = 86_400_000;

/**
 * The wheel's ten slices, in mushies, all equally likely (Jason's numbers,
 * Nov 30). The whole event aims at about 1,000 for someone who plays every
 * day: about 500 from these presents, about 500 from The Golden Hearth.
 * The average spin is 70.8, so about 500 for a full week; the unluckiest week
 * is 7 x 30 = 210 and the luckiest 7 x 128 = 896.
 */
export const WHEEL = [30, 40, 50, 60, 66, 70, 77, 88, 99, 128] as const;
export const DAYS = 7;

/** Dec 24 and Dec 25: those days' presents pay double, whenever they are opened (so waiting gains nothing). */
export const DOUBLE_DAYS: readonly number[] = [3, 4];
export const timesFor = (day: number): number => (DOUBLE_DAYS.includes(day) ? 2 : 1);

/**
 * The wheel after a spin of `last` (before any doubling): a low one takes the low slices off the
 * next wheel, so nobody has two bad spins in a row. What is left is still equally likely, which is
 * what the page says. 30 leaves 77 and up; 40 or 50 leave 66 and up.
 */
export function wheelAfter(last: number | null): readonly number[] {
  if (last === null || last > 50) return WHEEL;
  const least = last <= 30 ? 77 : 66;
  return WHEEL.filter((n) => n >= least);
}

/**
 * What counts as playing for the Christmas event: the quests' turns (story
 * replies, linked apps) plus "side-completion", the replies a card's own game
 * screen asks for (games like a taxi ride play there, with no chat turn at all).
 * Only this event counts them; the site's quests are unchanged.
 */
export const EVENT_PLAY_ENDPOINTS_SQL = `${QUEST_TURN_ENDPOINTS_SQL},'side-completion'`;

/**
 * When `userId` played in [from, to): one timestamp per reply that counts (EVENT_PLAY_ENDPOINTS_SQL),
 * in no particular order; `limit` stops early (1 answers "played at all?").
 *
 * Read in two parts, not one IN list. The quests' endpoints match the partial index
 * usage_play_turns_idx (user_id, created_at), and the few 'side-completion' rows come through
 * usage_logs_endpoint_created_idx. The single five-endpoint list matched neither index, so for
 * the busiest players Postgres intersected their whole history with every turn on the site that
 * week: 65 ms warm and 2.6 s cold on production (Dec 18), against 12-40 ms this way.
 */
export async function playMoments(
  userId: string, from: Date, to: Date, database: LedgerDatabase = db, limit?: number,
): Promise<Date[]> {
  const read = async (endpoints: string, max?: number) => {
    const q = database.select({ at: usageLogs.createdAt }).from(usageLogs)
      .where(and(
        eq(usageLogs.userId, userId),
        gte(usageLogs.createdAt, from), lt(usageLogs.createdAt, to),
        sql`${usageLogs.endpoint} IN (${sql.raw(endpoints)})`,
        gt(usageLogs.completionTokens, 0),
      ));
    return (max === undefined ? await q : await q.limit(max)).map((r) => r.at);
  };
  const turns = await read(QUEST_TURN_ENDPOINTS_SQL, limit);
  if (limit !== undefined && turns.length >= limit) return turns;
  const side = await read("'side-completion'", limit === undefined ? undefined : limit - turns.length);
  return [...turns, ...side];
}

export function christmasWindow(): { startsAt: Date; endsAt: Date } {
  const parse = (value: string | undefined, fallback: string) => {
    const d = new Date(value || fallback);
    return Number.isFinite(d.getTime()) ? d : new Date(fallback);
  };
  return {
    startsAt: parse(process.env.CHRISTMAS_STARTS_AT, "2026-12-21T05:00:00Z"),
    endsAt: parse(process.env.CHRISTMAS_ENDS_AT, "2026-12-28T05:00:00Z"),
  };
}

export function christmasActive(now: Date = new Date()): boolean {
  const { startsAt, endsAt } = christmasWindow();
  return now >= startsAt && now < endsAt;
}

/** The present number `at` falls on (0 = first day), or null outside the calendar. */
export function christmasDay(at: Date = new Date()): number | null {
  if (!christmasActive(at)) return null;
  const day = Math.floor((at.getTime() - christmasWindow().startsAt.getTime()) / DAY_MS);
  return day >= 0 && day < DAYS ? day : null;
}

export type PresentStatus = "opened" | "today" | "missed" | "later";

export interface ChristmasState {
  active: boolean;
  startsAt: string;
  endsAt: string;
  /** Today's present number, or null outside the calendar. */
  today: number | null;
  /** The wheel's slices, in order round the wheel. */
  wheel: readonly number[];
  /** won: what the wheel gave, once opened. */
  presents: { day: number; won: number | null; status: PresentStatus; opensAt: string; double: boolean }[];
  /** The next wheel this person spins: its slices (doubled if that present is), and whether the low ones are off it. */
  spin?: { day: number; slices: number[]; lucky: boolean; double: boolean; makeup: boolean } | null;
  /** How many missed presents can still be made up: one a day, for the days left. */
  makeupsLeft?: number;
  /** Hung a wish on the Wishing Tree (its reward was paid). */
  wished?: boolean;
  /** What hanging a wish gives. */
  wishReward: number;
  guest?: true;
  /** Played at least one turn today (needed to open today's present). */
  played?: boolean;
}

const dayKey = (day: number) => `day_${day}`;

/** Played at least one turn on calendar day `day` (each present needs a turn played that same day). */
async function playedOnDay(userId: string, day: number, database: LedgerDatabase = db): Promise<boolean> {
  const startsAt = new Date(christmasWindow().startsAt.getTime() + day * DAY_MS);
  const endsAt = new Date(startsAt.getTime() + DAY_MS);
  return (await playMoments(userId, startsAt, endsAt, database, 1)).length > 0;
}

interface Opened { day: number; amount: number; at: Date }

/** Everything this person was paid by the calendar and the Wishing Tree (lib/wish-tree.ts). */
async function calendarClaims(userId: string, database: LedgerDatabase = db) {
  return database.select({ questKey: questClaims.questKey, amount: questClaims.rewardAmount, at: questClaims.claimedAt }).from(questClaims)
    .where(and(eq(questClaims.userId, userId), eq(questClaims.periodKind, PERIOD_KIND), eq(questClaims.periodKey, CHRISTMAS_ID)));
}

/** The presents this person opened, in the order they opened them. */
function openedPresents(rows: Awaited<ReturnType<typeof calendarClaims>>): Opened[] {
  return rows.filter((r) => /^day_\d+$/.test(r.questKey))
    .map((r) => ({ day: Number(r.questKey.slice(4)), amount: r.amount, at: r.at }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** What the last spin landed on, before doubling. */
function lastSpin(opened: Opened[]): number | null {
  const last = opened[opened.length - 1];
  return last ? last.amount / timesFor(last.day) : null;
}

/** Already made up a missed present today. */
function madeUpToday(opened: Opened[], today: number): boolean {
  return opened.some((o) => o.day < today && christmasDay(o.at) === today);
}

/** The missed present to open next: a doubled one first, then the earliest. */
function nextMissed(opened: Opened[], today: number): number | null {
  const missed = Array.from({ length: today }, (_, d) => d).filter((d) => !opened.some((o) => o.day === d));
  return missed.find((d) => timesFor(d) > 1) ?? missed[0] ?? null;
}

export async function christmasState(userId: string | null, now = new Date()): Promise<ChristmasState> {
  const { startsAt, endsAt } = christmasWindow();
  const today = christmasDay(now);
  const claims = userId ? await calendarClaims(userId) : [];
  const history = openedPresents(claims);
  const opened = new Map(history.map((o) => [o.day, o.amount] as const));
  const presents = Array.from({ length: DAYS }, (_, day) => {
    const opensAt = new Date(startsAt.getTime() + day * DAY_MS);
    const status: PresentStatus = opened.has(day) ? "opened"
      : day === today ? "today"
        : now >= opensAt ? "missed" : "later";
    return { day, won: opened.get(day) ?? null, status, opensAt: opensAt.toISOString(), double: timesFor(day) > 1 };
  });
  const base: ChristmasState = { active: christmasActive(now), startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), today, wheel: WHEEL, presents, wishReward: WISH_REWARD };
  if (!userId) return { ...base, guest: true };
  base.wished = claims.some((r) => r.questKey === WISH_KEY);
  if (today === null) return { ...base, played: false, spin: null, makeupsLeft: 0 };
  const makeup = opened.has(today);
  const usedToday = madeUpToday(history, today);
  const next = !makeup ? today : usedToday ? null : nextMissed(history, today);
  const slices = wheelAfter(lastSpin(history));
  return {
    ...base,
    played: await playedOnDay(userId, today),
    spin: next === null ? null : {
      day: next, slices: slices.map((n) => n * timesFor(next)), lucky: slices.length < WHEEL.length, double: timesFor(next) > 1, makeup,
    },
    makeupsLeft: DAYS - 1 - today + (usedToday ? 0 : 1),
  };
}

export type OpenOutcome =
  /** slices: the wheel that was spun, so a page loaded earlier still points at the right one. */
  | { kind: "opened"; day: number; slice: number; slices: number[]; amount: number; balance: number }
  | { kind: "already" }
  | { kind: "no_makeup" }
  | { kind: "play_first" }
  | { kind: "closed" };

/**
 * Open today's present: spin the wheel (the server picks the slice) and pay
 * what it lands on. Needs a turn played today. With `makeup`, open a missed
 * present instead: after today's, one a day.
 */
export async function openPresent(userId: string, now = new Date(), makeup = false): Promise<OpenOutcome> {
  const today = christmasDay(now);
  if (today === null) return { kind: "closed" };
  if (!(await playedOnDay(userId, today))) return { kind: "play_first" };
  const wallet = await ensureWallet(userId);
  const result = await db.transaction(async (tx): Promise<OpenOutcome> => {
    const [current] = await tx.select().from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!current) throw new Error("CHRISTMAS_WALLET_MISSING");
    // Read under the wallet lock: two clicks at once can't both use today's make-up, and each wheel
    // follows from the spin before it.
    const history = openedPresents(await calendarClaims(userId, tx));
    let day = today;
    if (makeup) {
      const missed = history.some((o) => o.day === today) && !madeUpToday(history, today) ? nextMissed(history, today) : null;
      if (missed === null) return { kind: "no_makeup" };
      day = missed;
    }
    const slices = wheelAfter(lastSpin(history)).map((n) => n * timesFor(day));
    const slice = randomInt(slices.length);
    const amount = slices[slice]!;
    const inserted = await tx.insert(questClaims).values({
      userId,
      dayKey: getCheckInWindow(now).dayKey,
      periodKind: PERIOD_KIND,
      periodKey: CHRISTMAS_ID,
      questKey: dayKey(day),
      rewardAmount: amount,
      claimedAt: now,
    }).onConflictDoNothing().returning();
    if (inserted.length === 0) return { kind: "already" };

    // Bonus mushies, like quest rewards: they survive the monthly refresh.
    const [updated] = await tx.update(creditWallets)
      .set({
        balance: sql`${creditWallets.balance} + ${amount}`,
        addonBalance: sql`${creditWallets.addonBalance} + ${amount}`,
        updatedAt: new Date(),
      })
      .where(eq(creditWallets.userId, userId))
      .returning();
    if (!updated) throw new Error("CHRISTMAS_WALLET_UPDATE_FAILED");
    const reference = `event:${CHRISTMAS_ID}:${userId}:${dayKey(day)}`;
    if (bonusCompatibilityEnabled()) await attachBonus(tx, wallet.id, amount, reference, "check_in");
    await insertHashedTransaction({
      walletId: wallet.id, amount, type: "check_in", referenceId: reference, balanceAfter: updated.balance,
      description: `Christmas present · day ${day + 1}`,
    }, tx);
    return { kind: "opened", day, slice, slices, amount, balance: Math.floor(updated.balance) };
  });
  if (result.kind === "opened") {
    await flagWrite(userId).catch(() => {});
    try { posthog.capture({ distinctId: userId, event: "christmas_present_opened", properties: { day: result.day, amount: result.amount, makeup } }); } catch { /* diagnostics only */ }
  }
  return result;
}
