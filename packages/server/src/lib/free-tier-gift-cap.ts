/**
 * Sender-side mushie-gift cap for accounts that have never paid.
 *
 * The 2026-08-18 farming audit found every farm sender was a free-tier
 * account funnelling free credits (signup grants, daily check-ins, referral
 * bonuses) to a main account. Gifting is zero-sum since the printing fix,
 * but free credits regenerate, so unrestricted free-tier gifting is still an
 * extraction pump: N alts × free credits per month, laundered into one
 * wallet as addon balance that never expires.
 *
 * The rule: a wallet on a paid tier, or one that has ever bought a mushie
 * pack or paid us at all, gifts freely — it can only give away what someone paid for. A
 * never-paid free wallet may gift at most FREE_TIER_MONTHLY_GIFT_CAP per
 * calendar month (UTC): enough for a couple of goodwill gifts (the minimum
 * gift is 50), worthless to farm. It covers every mushie they hold, Saved too.
 *
 * An amount per account alone only means opening more accounts, so since
 * 2026-12-20 a never-paid sender can also only give a creator a share of what
 * they spent playing that creator's cards. Moving 100 to a main account burns
 * 500 on the way, however many accounts do it; a fan earns it just by playing.
 */

export const FREE_TIER_MONTHLY_GIFT_CAP = 200;

/** Of what a never-paid player spends on a creator's cards, the share they can gift that creator. */
export const FREE_GIFT_PLAY_SHARE = 0.2;
/** Gifts before the rule do not use the share up: a fan who gave early is not locked out for it. */
export const FREE_GIFT_PLAY_SINCE = new Date("2026-12-20T00:00:00Z");

/** Mushies a never-paid sender may still give one creator: the share of `spent`, less what they gave since the rule. */
export function remainingPlayGiftAllowance(spent: number, giftedSince: number): number {
  // Spend is kept in fractions; the nudge keeps an exact 250 from reading as 49.
  return Math.max(0, Math.floor(nonNegative(spent) * FREE_GIFT_PLAY_SHARE + 1e-6) - nonNegative(giftedSince));
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** A sender is capped unless they hold a paid plan or ever bought a pack. */
export function isCappedGifter(
  isFreePlan: boolean,
  hasPurchasedPack: boolean
): boolean {
  return isFreePlan && !hasPurchasedPack;
}

/**
 * Mushies a capped sender may still gift this month. `sentThisMonth` is the
 * sum of their gifts since the start of the current UTC month.
 */
export function remainingFreeTierGiftAllowance(sentThisMonth: number): number {
  return Math.max(0, FREE_TIER_MONTHLY_GIFT_CAP - nonNegative(sentThisMonth));
}
