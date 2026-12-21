import { and, eq, inArray, sql } from "drizzle-orm";
import { YUME_PACKS } from "@yumina/shared";
import { db, flagWrite } from "../db/index.js";
import { creditWallets, questClaims, yumePurchases } from "../db/schema.js";
import { getCheckInWindow } from "./check-ins.js";
import { CHRISTMAS_ID, christmasActive, christmasWindow } from "./christmas.js";
import { creditHoldProtectionEnabled, protectedCreditsForWallet } from "./credit-reservations.js";
import { deductCredits, ensureWallet } from "./credit-service.js";
import { edition } from "../edition/index.js";
import { bonusCompatibilityEnabled, expireWalletBonus } from "./free-credit-policy.js";
import { claim } from "./golden-hearth.js";
import { posthog } from "./posthog.js";
import { insertHashedTransaction } from "./transaction-hash.js";

/**
 * Christmas 2026: the presents under the tree (Jason, Dec 20).
 *
 * One of them is everyone's: pressing the presents gives FREE_GIFT mushies,
 * once per account while the village is open (openFree). It is a free reward
 * like the wheel's and the wish's, so it goes through the hearth's claim() and
 * ends with that month's Bonus.
 *
 * The others come with Yume packs.
 *
 * Buying a Yume pack while Christmas Village is open gives that pack's gift,
 * once per account per pack: seven packs, seven gifts. The gift is mushies and
 * never Yume, because Yume can be tipped to a creator and cashed out.
 *
 * A purchase carries a gift when it is a top-up that is paid ("done"), was
 * started inside christmasWindow() (the purchase's own created time: the shop
 * showed the gift when the player pressed the button, so a payment that lands
 * a minute after closing still has it), cost and gave exactly what one pack
 * does (a typed "Other" amount that matches no pack gets none), and its money
 * is still ours: nothing refunded or disputed, or a dispute we won.
 *
 * A given gift is a row in `quest_claims` (periodKind "event", periodKey
 * CHRISTMAS_ID, questKey "gift_<cents>"): the unique key keeps a pack from
 * paying twice, so every function here is safe to call again. No DDL.
 *
 * The mushies are kept the way bought mushies are: in the saved pile, with no
 * end date. The village's other rewards go through the hearth's claim() and
 * end with that month's Bonus; a gift that came with a payment does not run out.
 *
 * lib/yume.ts calls afterPurchase, afterReversal and catchUp once its own
 * transaction has committed, each behind a catch, so nothing here can fail a
 * payment, a refund or a dispute. Nothing here takes the Yume account lock; the
 * only lock is the mushie wallet row.
 *
 * This file stays in the open-source edition (which has no Yume code), so it
 * reads `yume_purchases` from the schema and imports nothing from lib/yume*.ts.
 */

/** Mushies that come with each pack, by the pack's price in cents. */
const GIFT_MUSHIES: Record<number, number> = {
  299: 1000,
  499: 1500,
  999: 3000,
  1999: 5000,
  4999: 10000,
  9999: 15000,
  19999: 20000,
};

export interface ChristmasGift { cents: number; yume: number; mushies: number }

/** One gift per Yume pack, read off YUME_PACKS so a pack's Yume can't drift from the shop's. */
export const CHRISTMAS_GIFTS: readonly ChristmasGift[] = YUME_PACKS
  .map((pack) => ({ cents: pack.cents, yume: pack.yume, mushies: GIFT_MUSHIES[pack.cents] ?? 0 }))
  .filter((gift) => gift.mushies > 0);

const PERIOD_KIND = "event";
export const giftKey = (cents: number) => `gift_${cents}`;
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const rowsOf = <T>(result: unknown) => (result as { rows: T[] }).rows;

type Purchase = typeof yumePurchases.$inferSelect;

/**
 * The money of a purchase is still ours. `reversed_cents` only grows, and a dispute we won leaves it as it
 * was (closeDispute gives the Yume back without lowering it), so a won dispute counts as standing.
 */
const stands = (purchase: Pick<Purchase, "reversedCents" | "disputeStatus">) =>
  purchase.reversedCents === 0 || purchase.disputeStatus === "won" || purchase.disputeStatus === "warning_closed";

/** The gift a purchase is for: a paid top-up of exactly one pack, started while the village was open. Null otherwise. */
export function giftFor(purchase: Pick<Purchase, "kind" | "status" | "paidAt" | "createdAt" | "chargeCents" | "chargeYume">): ChristmasGift | null {
  if (purchase.kind !== "top_up" || purchase.status !== "done" || !purchase.paidAt) return null;
  const { startsAt, endsAt } = christmasWindow();
  if (purchase.createdAt < startsAt || purchase.createdAt >= endsAt) return null;
  return CHRISTMAS_GIFTS.find((gift) => gift.cents === purchase.chargeCents && gift.yume === purchase.chargeYume) ?? null;
}

function capture(userId: string, event: string, properties: Record<string, unknown>): void {
  try { posthog.capture({ distinctId: userId, event, properties }); } catch { /* diagnostics never change the outcome */ }
}

/** Give one purchase's gift, if it has one and that pack's was not given yet. Returns the mushies given. */
async function give(userId: string, purchaseId: string): Promise<number> {
  const wallet = await ensureWallet(userId);
  const given = await db.transaction(async (tx) => {
    const [locked] = await tx.select({ id: creditWallets.id }).from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!locked) throw new Error("CHRISTMAS_GIFT_WALLET_MISSING");
    // Read under the wallet lock: a refund can land between the payment and here, and the take-back holds this lock too.
    const [purchase] = await tx.select().from(yumePurchases).where(eq(yumePurchases.id, purchaseId));
    const gift = purchase && purchase.userId === userId && stands(purchase) ? giftFor(purchase) : null;
    if (!gift) return null;
    const [claimed] = await tx.insert(questClaims).values({
      userId, dayKey: getCheckInWindow(new Date()).dayKey, periodKind: PERIOD_KIND, periodKey: CHRISTMAS_ID, questKey: giftKey(gift.cents), rewardAmount: gift.mushies,
    }).onConflictDoNothing().returning();
    if (!claimed) return null;
    // Into the saved pile, like mushies that were bought, and with no Bonus lot: nothing ends it.
    const [updated] = await tx.update(creditWallets).set({
      balance: sql`${creditWallets.balance} + ${gift.mushies}`,
      addonBalance: sql`${creditWallets.addonBalance} + ${gift.mushies}`,
      updatedAt: new Date(),
    }).where(eq(creditWallets.id, wallet.id)).returning();
    if (!updated) throw new Error("CHRISTMAS_GIFT_WALLET_UPDATE_FAILED");
    // (a reward's type, not "addon": the reports count "addon" as mushies that were paid for)
    await insertHashedTransaction({
      walletId: wallet.id, amount: gift.mushies, type: "check_in", referenceId: `event:${CHRISTMAS_ID}:${userId}:${giftKey(gift.cents)}`,
      balanceAfter: updated.balance, description: `Christmas gift · ${dollars(gift.cents)} Yume pack`,
    }, tx);
    return gift;
  });
  if (!given) return 0;
  await flagWrite(userId).catch(() => {});
  capture(userId, "christmas_gift", { cents: given.cents, mushies: given.mushies });
  return given.mushies;
}

/** A purchase was just paid: give its gift. Most purchases have none, and those cost no query. */
export async function afterPurchase(purchase: Purchase): Promise<number> {
  if (!purchase.userId || !stands(purchase) || !giftFor(purchase)) return 0;
  return give(purchase.userId, purchase.id);
}

/**
 * Give every gift this account has paid for and not been given: a payment whose gift failed at the time, or a
 * dispute that was just won. One query, which finds nothing for nearly everyone. Returns the mushies given.
 */
export async function catchUp(userId: string, now: Date = new Date()): Promise<number> {
  const { startsAt, endsAt } = christmasWindow();
  if (now < startsAt) return 0;
  const waiting = rowsOf<{ id: string; charge_cents: number | null; charge_yume: number }>(await db.execute(sql`
    SELECT p.id, p.charge_cents, p.charge_yume FROM yume_purchases p
     WHERE p.user_id = ${userId} AND p.kind = 'top_up' AND p.status = 'done'
       AND p.created_at >= ${startsAt.toISOString()}::timestamptz AND p.created_at < ${endsAt.toISOString()}::timestamptz
       AND (p.reversed_cents = 0 OR p.dispute_status IN ('won', 'warning_closed'))
       AND NOT EXISTS (
         SELECT 1 FROM quest_claims q
          WHERE q.user_id = p.user_id AND q.period_kind = ${PERIOD_KIND} AND q.period_key = ${CHRISTMAS_ID} AND q.quest_key = 'gift_' || p.charge_cents)
     ORDER BY p.created_at, p.id`));
  let given = 0;
  const tried = new Set<number>();
  for (const row of waiting) {
    const cents = Number(row.charge_cents);
    // A typed amount matches no pack, and a second purchase of a pack has nothing more to give.
    if (tried.has(cents) || !CHRISTMAS_GIFTS.some((gift) => gift.cents === cents && gift.yume === Number(row.charge_yume))) continue;
    tried.add(cents);
    given += await give(userId, row.id);
  }
  return given;
}

/**
 * A refund or a dispute took a purchase's money back. When all of it went back, the purchase was a pack bought
 * while the village was open, and no other purchase of that pack still stands, its gift is taken back: as many
 * mushies as the wallet still holds, never below zero. A part refund keeps the gift. Returns the mushies taken.
 *
 * When the whole gift came back, the claim row goes too, so buying the pack again earns the gift again. When the
 * wallet held less than the gift (it was spent), the claim row stays, with nothing left on it: this account has
 * had that pack's gift. Otherwise buying, spending the gift and refunding could be repeated for a new gift each time.
 *
 * It reads the purchase itself, after the reversal committed, and is safe to call again: a claim row that is gone
 * or has nothing left on it has nothing more to give back.
 */
export async function afterReversal(purchaseId: string): Promise<number> {
  /** All of the money went back, and no dispute gave it to us again. */
  const gone = (row: Purchase) => !stands(row) && row.reversedCents >= row.chargeYume;
  const [purchase] = await db.select().from(yumePurchases).where(eq(yumePurchases.id, purchaseId));
  if (!purchase?.userId || !gone(purchase)) return 0;
  const gift = giftFor(purchase);
  if (!gift) return 0;
  const userId = purchase.userId;
  const { startsAt, endsAt } = christmasWindow();
  const taken = await db.transaction(async (tx): Promise<number | null> => {
    // A Bonus lot past its date is written off first, so what is counted below is really there.
    if (bonusCompatibilityEnabled()) await expireWalletBonus(userId, tx);
    const [wallet] = await tx.select().from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!wallet) return null;
    // Once more under the lock: a dispute won since the read above has already had its turn at giving the gift back.
    const [current] = await tx.select().from(yumePurchases).where(eq(yumePurchases.id, purchaseId));
    if (!current || !gone(current)) return null;
    // Another paid purchase of the same pack still stands: the gift is that one's now. Read under the wallet lock,
    // which give() holds too, so a purchase paid at this very moment is either seen here or given afterwards.
    const others = rowsOf<{ id: string }>(await tx.execute(sql`
      SELECT p.id FROM yume_purchases p
       WHERE p.user_id = ${userId} AND p.id <> ${purchaseId} AND p.kind = 'top_up' AND p.status = 'done'
         AND p.charge_cents = ${gift.cents} AND p.charge_yume = ${gift.yume}
         AND p.created_at >= ${startsAt.toISOString()}::timestamptz AND p.created_at < ${endsAt.toISOString()}::timestamptz
         AND (p.reversed_cents = 0 OR p.dispute_status IN ('won', 'warning_closed'))
       LIMIT 1`));
    if (others.length > 0) return null;
    const [claimed] = await tx.select().from(questClaims).where(and(
      eq(questClaims.userId, userId), eq(questClaims.periodKind, PERIOD_KIND), eq(questClaims.periodKey, CHRISTMAS_ID), eq(questClaims.questKey, giftKey(gift.cents)),
    )).for("update");
    // Never given, or already settled by an earlier refund.
    if (!claimed || claimed.rewardAmount <= 0) return null;

    // Whole mushies, as many as are there, and never the ones a running Studio job or call has on hold. They come
    // out the way any spending does, so the wallet's piles stay in step with each other.
    const held = creditHoldProtectionEnabled() ? await protectedCreditsForWallet(wallet.id, tx) : 0;
    const back = Math.min(claimed.rewardAmount, Math.max(0, Math.floor(wallet.balance - held)));
    if (back >= claimed.rewardAmount) await tx.delete(questClaims).where(eq(questClaims.id, claimed.id));
    else await tx.update(questClaims).set({ rewardAmount: 0 }).where(eq(questClaims.id, claimed.id));
    if (back > 0) await deductCredits(userId, back, `christmas-gift-back:${purchaseId}`, `Christmas gift returned · ${dollars(gift.cents)} Yume pack refunded`, tx, "admin");
    return back;
  });
  if (taken === null) return 0;
  await flagWrite(userId).catch(() => {});
  // (short: part of the gift was already spent. If this dispute is later won, staff give that part back by hand.)
  capture(userId, "christmas_gift_returned", { cents: gift.cents, mushies: taken, short: taken < gift.mushies });
  return taken;
}

export interface GiftState extends ChristmasGift {
  /** This account has been given this pack's gift. */
  opened: boolean;
  /** When it was given. */
  openedAt: string | null;
}
export interface GiftsState {
  active: boolean;
  endsAt: string | null;
  /** The present that is everyone's: its mushies, and whether this account has had it. */
  free: { mushies: number; opened: boolean };
  /** One per Yume pack. Empty in an edition with no shop. */
  gifts: GiftState[];
}

/** The present under the tree that is everyone's. */
export const FREE_GIFT = 100;
const FREE_KEY = "tree_present";

export type FreeOutcome =
  | { kind: "opened"; amount: number; balance: number }
  | { kind: "already" }
  | { kind: "closed" };

/** Press the presents: FREE_GIFT mushies, once per account while the village is open. */
export async function openFree(userId: string, now: Date = new Date()): Promise<FreeOutcome> {
  if (!christmasActive(now)) return { kind: "closed" };
  const wallet = await ensureWallet(userId);
  const balance = await db.transaction(async (tx) => {
    // (the wallet row is the lock, as for every other Christmas reward)
    const [current] = await tx.select().from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!current) throw new Error("CHRISTMAS_GIFT_WALLET_MISSING");
    return claim(tx, userId, wallet.id, FREE_KEY, FREE_GIFT, "Christmas · the present under the tree", CHRISTMAS_ID);
  });
  if (balance === null) return { kind: "already" };
  await flagWrite(userId).catch(() => {});
  capture(userId, "christmas_gift_free", { mushies: FREE_GIFT });
  return { kind: "opened", amount: FREE_GIFT, balance };
}

/** The gifts on offer and, signed in, which ones this account has. Empty once the village has closed. */
export async function giftsState(viewer: { id: string } | null, now: Date = new Date()): Promise<GiftsState> {
  if (!christmasActive(now)) return { active: false, endsAt: null, free: { mushies: FREE_GIFT, opened: false }, gifts: [] };
  // (an edition with no shop has no packs to buy: only the free present is under its tree)
  const packs = edition.info().features.billing ? CHRISTMAS_GIFTS : [];
  const openedAt = new Map<string, Date>();
  if (viewer) {
    // A gift that failed when its payment landed is given on the next look at the page.
    await catchUp(viewer.id, now).catch((error) => console.error("[christmas] gift catch-up failed:", error));
    const claims = await db.select({ key: questClaims.questKey, at: questClaims.claimedAt }).from(questClaims).where(and(
      eq(questClaims.userId, viewer.id), eq(questClaims.periodKind, PERIOD_KIND), eq(questClaims.periodKey, CHRISTMAS_ID),
      inArray(questClaims.questKey, [FREE_KEY, ...CHRISTMAS_GIFTS.map((gift) => giftKey(gift.cents))]),
    ));
    for (const claimed of claims) openedAt.set(claimed.key, claimed.at);
  }
  return {
    active: true,
    endsAt: christmasWindow().endsAt.toISOString(),
    free: { mushies: FREE_GIFT, opened: openedAt.has(FREE_KEY) },
    gifts: packs.map((gift) => {
      const at = openedAt.get(giftKey(gift.cents));
      return { ...gift, opened: at !== undefined, openedAt: at ? at.toISOString() : null };
    }),
  };
}
