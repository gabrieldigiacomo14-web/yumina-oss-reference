import { createHash } from "node:crypto";
import { and, eq, like, sql } from "drizzle-orm";
import { db, flagWrite, readPublic } from "../db/index.js";
import { creditWallets, questClaims } from "../db/schema.js";
import { getCheckInWindow } from "./check-ins.js";
import { christmasActive, christmasWindow, playMoments } from "./christmas.js";
import { ensureWallet } from "./credit-service.js";
import { attachBonus, bonusCompatibilityEnabled } from "./free-credit-policy.js";
import { posthog } from "./posthog.js";
import { insertHashedTransaction, type LedgerDatabase } from "./transaction-hash.js";

/**
 * Christmas 2026, the second event: The Golden Hearth. Built from the
 * Thanksgiving canteen's rules (lib/thanksgiving.ts), made simpler.
 *
 * Time spent playing during Christmas week gathers ingredients: one at each of
 * PLAY_STEPS (1, 3, 5, 10, 15 minutes played that day), so DAILY_CAP a day.
 * Play time is read from what is already logged: every story reply, and every
 * reply a card's own game asks for, is a moment of play. A day's moments split
 * into stretches wherever more than PLAY_GAP_MS passes with nothing; a stretch
 * counts from its first moment to its last, plus a minute (so one reply is a
 * minute). A tab left open earns nothing. FINDS_PER_DAY more ingredients hide
 * on pages around the site each day; clicking one picks it up. Ingredients keep. By the hearth they bake into six
 * Christmas treats, each paying TREAT_REWARD; baking each of the six at least
 * once pays BOOK_BONUS once. Three goals of your own (OWN_GOALS treats baked)
 * pay OWN_REWARD each, right as the treat that reaches them comes out. Every
 * treat anyone bakes also feeds one fire the whole site shares; when it reaches
 * a goal, everyone who baked at least one treat gets that goal's reward.
 *
 * Nothing new is stored. Baked treats, the book bonus and collected goals are
 * rows in `quest_claims` (periodKind "event", periodKey HEARTH_ID), whose
 * unique key keeps each from happening twice:
 *   bake_<recipe>_<n>  a treat, the n-th of that recipe this person baked
 *   book               every recipe baked at least once
 *   own_<i>            your own goal i (1-based)
 *   glow_<i>           the shared fire's goal i (1-based)
 *   find_d<day>_<spot> a hidden ingredient picked up (reward 0)
 * The pantry is derived: what play gathered, minus what the baked treats used.
 *
 * Same week as the present calendar (lib/christmas.ts): CHRISTMAS_STARTS_AT /
 * _ENDS_AT move both. CHRISTMAS_HEARTH_GOALS ("1000,5000,10000") resizes the
 * fire's goals, for testing sites with little traffic.
 *
 * Amounts (Jason, Nov 30): the whole event aims at about 1,000 mushies for
 * someone who plays every day, about 500 of it here. A week at the daily cap
 * gathers 56 ingredients, about 20 treats: 20 x 15 + 100 (book) + 3 x 25
 * (own goals) + 3 x 30 (fire goals) = 565. Jack (Dec 1) added the own goals so a
 * quiet site can't hold back someone who bakes; their reward is a little below
 * the fire's.
 */
export const HEARTH_ID = "christmas-2026-hearth";
const PERIOD_KIND = "event";
const DAY_MS = 86_400_000;

export const INGREDIENTS = ["flour", "sugar", "butter", "egg", "milk", "cocoa", "ginger", "cranberry"] as const;
export type Ingredient = (typeof INGREDIENTS)[number];

/** Six treats, two or three ingredients each. */
export const RECIPES = {
  cocoa: { milk: 1, cocoa: 1 },
  gingerbread: { flour: 1, ginger: 1, sugar: 1 },
  cookies: { flour: 1, butter: 1, sugar: 1 },
  eggnog: { egg: 1, milk: 1 },
  yule: { egg: 1, cocoa: 1, flour: 1 },
  tart: { cranberry: 2, butter: 1 },
} as const satisfies Record<string, Partial<Record<Ingredient, number>>>;
export type RecipeId = keyof typeof RECIPES;
export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];

/**
 * Minutes played in a day at which each ingredient comes in. Was 1, 5, 10, 20, 30 (Jack, Dec 1);
 * on production only 54% of player-days reach 30 minutes, 68% reach 15 (Jason, Dec 19).
 */
export const PLAY_STEPS = [1, 3, 5, 10, 15] as const;
export const DAILY_CAP = PLAY_STEPS.length;
/** A pause longer than this ends a stretch of play: the gap doesn't count. */
export const PLAY_GAP_MS = 5 * 60_000;
/**
 * Each day FINDS_PER_DAY more ingredients hide on pages around the site, a
 * different set of pages and spots for each player. Clicking one picks it up.
 * With the turns that is 8 a day, the same as before the finds were added
 * (Jack and Jason, Nov 30), so the event's mushie totals don't move.
 */
export const FINDS_PER_DAY = 3;
/** Pages an ingredient can hide on (the app maps each to its addresses): only ones people visit anyway. */
export const FIND_SPOTS = ["discover", "library", "community", "profile"] as const;
export type FindSpot = (typeof FIND_SPOTS)[number];
/** Places on a page an ingredient can sit in; the app owns where each one is. */
export const FIND_SLOTS = 6;
/** Mushies for each treat baked. */
export const TREAT_REWARD = 15;
/** Once, for baking every one of the six treats at least once. */
export const BOOK_BONUS = 100;
const BOOK_KEY = "book";

/** Goals stay collectable this long after the week ends (the last one may land in the final hours). */
export const GLOW_GRACE_MS = 3 * DAY_MS;

export function hearthOpen(now: Date = new Date()): boolean {
  return christmasActive(now);
}

export function glowOpen(now: Date = new Date()): boolean {
  const { startsAt, endsAt } = christmasWindow();
  return now >= startsAt && now.getTime() < endsAt.getTime() + GLOW_GRACE_MS;
}

/** Day of the week `at` falls on, counted from the start (0 = first day). */
export function hearthDay(at: Date, startsAt = christmasWindow().startsAt): number {
  return Math.floor((at.getTime() - startsAt.getTime()) / DAY_MS);
}

/** Ingredients for a day's play time, in minutes. */
export function ingredientsFor(minutes: number): number {
  return PLAY_STEPS.filter((m) => minutes >= m).length;
}

/** Minutes until the next ingredient, or null when the day's are all in. */
export function minutesToNext(minutes: number): number | null {
  const next = PLAY_STEPS.find((m) => minutes < m);
  return next === undefined ? null : Math.max(1, Math.ceil(next - minutes));
}

/**
 * Minutes played, from the moments of play (ms timestamps, any order) of one
 * day: stretches split at gaps over PLAY_GAP_MS, each worth its length plus one
 * minute.
 */
export function playMinutes(moments: number[]): number {
  if (moments.length === 0) return 0;
  const sorted = [...moments].sort((a, b) => a - b);
  let total = 0;
  let first = sorted[0]!;
  let last = first;
  for (const at of sorted.slice(1)) {
    if (at - last > PLAY_GAP_MS) { total += last - first + 60_000; first = at; }
    last = at;
  }
  total += last - first + 60_000;
  return total / 60_000;
}

// ── Dealing ─────────────────────────────────────────────────────────────────

/** A stable number in [0, 1) for these parts. */
function roll(...parts: (string | number)[]): number {
  const h = createHash("sha256").update([HEARTH_ID, ...parts].join(":")).digest();
  return h.readUInt32BE(0) / 2 ** 32;
}

function shuffled<T>(items: T[], ...seed: (string | number)[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(roll(...seed, i) * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

const bundle = (recipe: RecipeId): Ingredient[] =>
  (Object.entries(RECIPES[recipe]) as [Ingredient, number][]).flatMap(([k, n]) => Array<Ingredient>(n).fill(k));

/** Each deck holds every recipe's ingredients this many times. */
const PER_DECK = 2;
export const DECK_SIZE = RECIPE_IDS.reduce((a, id) => a + bundle(id).length * PER_DECK, 0);

/**
 * Ingredients come from a deck, not a dice roll: every DECK_SIZE ingredients
 * cover every recipe twice, so nobody plays all week without the ginger. The
 * order is shuffled per person; the first deck opens with hot cocoa's milk and
 * cocoa, so the first treat is two turns away.
 */
function deck(userId: string, n: number): Ingredient[] {
  const bundles = RECIPE_IDS.flatMap((id) => Array.from({ length: PER_DECK }, () => id));
  const lead: RecipeId[] = [];
  if (n === 0) lead.push(bundles.splice(bundles.indexOf("cocoa"), 1)[0]!);
  const order = [...lead, ...shuffled(bundles, userId, "deck", n)];
  const cards = order.flatMap(bundle);
  // Loosen the bundles a little so a treat's ingredients don't always come in a row; the first treat's stay put.
  const from = lead.length ? bundle(lead[0]!).length : 0;
  for (let i = from; i < cards.length - 1; i++) {
    const j = Math.min(cards.length - 1, i + Math.floor(roll(userId, "loose", n, i) * 3));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  return cards;
}

/**
 * Where today's hidden ingredients are for this person: FINDS_PER_DAY of the
 * pages, each with a place on the page. Fixed for the day, different per person.
 */
export function findsFor(userId: string, day: number): { spot: FindSpot; slot: number }[] {
  return [...FIND_SPOTS]
    .map((spot) => ({ spot, r: roll(userId, "find", day, spot) }))
    .sort((a, b) => a.r - b.r)
    .slice(0, FINDS_PER_DAY)
    .map(({ spot }) => ({ spot, slot: Math.floor(roll(userId, "slot", day, spot) * FIND_SLOTS) }));
}

export function isFindSpot(value: unknown): value is FindSpot {
  return typeof value === "string" && (FIND_SPOTS as readonly string[]).includes(value);
}

/** The first `count` ingredients this person gathers. A longer deal starts with the shorter one. */
export function dealt(userId: string, count: number): Ingredient[] {
  const out: Ingredient[] = [];
  for (let n = 0; out.length < count; n++) out.push(...deck(userId, n).slice(0, count - out.length));
  return out;
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** Minutes this person played during Christmas week, per day (see playMinutes). */
export async function playByDay(userId: string, database: LedgerDatabase = db): Promise<Map<number, number>> {
  const { startsAt, endsAt } = christmasWindow();
  const moments = await playMoments(userId, startsAt, endsAt, database);
  const days = new Map<number, number[]>();
  for (const at of moments) {
    const d = hearthDay(at, startsAt);
    const list = days.get(d);
    if (list) list.push(at.getTime()); else days.set(d, [at.getTime()]);
  }
  return new Map([...days].map(([d, moments]) => [d, playMinutes(moments)]));
}

async function claimsFor(userId: string, database: LedgerDatabase): Promise<Map<string, number>> {
  const rows = await database.select({ questKey: questClaims.questKey, rewardAmount: questClaims.rewardAmount })
    .from(questClaims)
    .where(and(eq(questClaims.userId, userId), eq(questClaims.periodKind, PERIOD_KIND), eq(questClaims.periodKey, HEARTH_ID)));
  return new Map(rows.map((r) => [r.questKey, r.rewardAmount]));
}

const bakeKey = (recipe: RecipeId, n: number) => `bake_${recipe}_${n}`;
const glowKey = (index: number) => `glow_${index + 1}`;
const findKey = (day: number, spot: FindSpot) => `find_d${day}_${spot}`;
const isFindKey = (key: string) => key.startsWith("find_");

/** Ingredients gathered so far: from turns (capped per day) plus the hidden ones picked up. */
export function gatheredCount(turns: Map<number, number>, claims: Map<string, number>): number {
  const fromTurns = [...turns.values()].reduce((a, n) => a + ingredientsFor(n), 0);
  return fromTurns + [...claims.keys()].filter(isFindKey).length;
}

/** How many of each treat this person baked, read back from their claim rows. */
export function bakedFrom(claims: Map<string, number>): Record<RecipeId, number> {
  const out = Object.fromEntries(RECIPE_IDS.map((id) => [id, 0])) as Record<RecipeId, number>;
  for (const key of claims.keys()) {
    const m = /^bake_([a-z]+)_(\d+)$/.exec(key);
    if (m && m[1]! in RECIPES) out[m[1] as RecipeId] += 1;
  }
  return out;
}

export function bakedTotal(baked: Record<RecipeId, number>): number {
  return RECIPE_IDS.reduce((a, id) => a + baked[id], 0);
}

/** The pantry: gathered by playing, minus what the baked treats used. */
export function pantry(userId: string, turns: Map<number, number>, claims: Map<string, number>): Record<Ingredient, number> {
  const inv = Object.fromEntries(INGREDIENTS.map((k) => [k, 0])) as Record<Ingredient, number>;
  for (const k of dealt(userId, gatheredCount(turns, claims))) inv[k] += 1;
  const baked = bakedFrom(claims);
  for (const id of RECIPE_IDS) {
    for (const [k, n] of Object.entries(RECIPES[id]) as [Ingredient, number][]) inv[k] -= n * baked[id];
  }
  // Never below zero on screen. A negative count is only possible if what was gathered shrinks after
  // baking (play rows removed, or CHRISTMAS_STARTS_AT moved on a testing site, which regroups the days);
  // the floor then hides that shortfall, so on such a site a later gain can be spent twice. Never in
  // production: play rows and the window don't change once the week starts.
  for (const k of INGREDIENTS) inv[k] = Math.max(0, inv[k]);
  return inv;
}

export function canBake(inv: Record<Ingredient, number>, recipe: RecipeId): boolean {
  return (Object.entries(RECIPES[recipe]) as [Ingredient, number][]).every(([k, n]) => inv[k] >= n);
}

// ── The shared fire ─────────────────────────────────────────────────────────

export interface GlowGoal {
  /** Treats the whole site has to bake. */
  goal: number;
  /** Treats this person has to have baked to collect it. */
  need: number;
  reward: number;
}
// Replaying production's real play (Dec 11-18: ~2,550 players a day, 6,804 a week, how many
// days and minutes each played) through this deal puts the week at ~9k treats if 45% join,
// ~15k at 60%, ~22k at 75%. With these goals, at 60% they land on days 1, 3 and 6
// (Jason, Dec 18; 1,000 / 10,000 / 25,000 left the last one out of reach in every case).
const DEFAULT_GOALS = [1_000, 5_000, 10_000];
/** One treat of your own is enough for every goal (was 1, 3, 5; Jason, Dec 19). */
const GOAL_NEEDS = [1, 1, 1];
export const GOAL_REWARD = 30;

/** Your own goals: treats you baked yourself. Paid by bake(), no button. */
export const OWN_GOALS = [4, 10, 16] as const;
export const OWN_REWARD = 25;
const ownKey = (index: number) => `own_${index + 1}`;

export interface OwnGoal { need: number; reward: number; claimed: boolean }
export function ownStates(claims: Map<string, number>): OwnGoal[] {
  return OWN_GOALS.map((need, i) => ({ need, reward: OWN_REWARD, claimed: claims.has(ownKey(i)) }));
}

export function glowGoals(): GlowGoal[] {
  const raw = (process.env.CHRISTMAS_HEARTH_GOALS ?? "").split(",").map((s) => Number(s.trim()));
  const custom = raw.length === DEFAULT_GOALS.length && raw.every((n) => Number.isInteger(n) && n > 0)
    && raw.every((n, i) => i === 0 || n > (raw[i - 1] ?? 0));
  const goals = custom ? raw : DEFAULT_GOALS;
  return goals.map((goal, i) => ({ goal, need: GOAL_NEEDS[i] ?? 1, reward: GOAL_REWARD }));
}

let siteCache: { treats: number; at: number } | null = null;
let siteInFlight: Promise<number> | null = null;
let freshInFlight: Promise<number> | null = null;
let freshAt = 0;
/** Treats baked on this instance since its last count. Only shown on the page, never used to pay a goal. */
let localBakes = 0;
const SITE_TTL_MS = 30_000;
/** A forced primary read (collecting near a goal) runs at most once per this gap per instance. */
const FRESH_GAP_MS = 5_000;

/**
 * Treats the whole site has baked: one COUNT, replica first, primary if the
 * replica refuses, the last answer if both fail. Cached half a minute per
 * instance with one read in flight; nothing is read before the week starts (after
 * it, the page keeps showing the final count). `fresh` skips the cache.
 */
export async function siteTreats(now = Date.now(), fresh = false): Promise<number> {
  if (now < christmasWindow().startsAt.getTime()) return 0;
  if (!fresh && siteCache && now - siteCache.at < SITE_TTL_MS) return siteCache.treats;
  if (!fresh && siteInFlight) return siteInFlight;
  if (fresh) {
    if (freshInFlight) return freshInFlight;
    if (siteCache && now - freshAt < FRESH_GAP_MS) return siteCache.treats;
    freshAt = now;
    freshInFlight = readSiteTreats(now, true).finally(() => { freshInFlight = null; });
    return freshInFlight;
  }
  siteInFlight = readSiteTreats(now, false).finally(() => { siteInFlight = null; });
  return siteInFlight;
}

async function readSiteTreats(now: number, primary: boolean): Promise<number> {
  const read = async (database: LedgerDatabase) => {
    const [c] = await database.select({ n: sql<number>`COUNT(*)` }).from(questClaims)
      .where(and(eq(questClaims.periodKind, PERIOD_KIND), eq(questClaims.periodKey, HEARTH_ID), like(questClaims.questKey, "bake\\_%")));
    return Number(c?.n ?? 0);
  };
  try {
    const treats = primary ? await read(db) : await read(readPublic()).catch(() => read(db));
    // The count only grows: a slower replica answer that lands after a newer one is dropped,
    // so the fire and its goals don't flicker back.
    if (siteCache && treats < siteCache.treats) return siteCache.treats;
    siteCache = { treats, at: now };
    localBakes = 0;
    return treats;
  } catch {
    return siteCache?.treats ?? 0;
  }
}

export function resetSiteTreatsCache(): void { siteCache = null; siteInFlight = null; freshInFlight = null; freshAt = 0; localBakes = 0; }

export interface GlowState extends GlowGoal { reached: boolean; claimed: boolean; claimable: boolean }

export function glowStates(site: number, baked: number | null, claims: Map<string, number>, open = true): GlowState[] {
  return glowGoals().map((g, i) => {
    const reached = site >= g.goal;
    const claimed = claims.has(glowKey(i));
    return { ...g, reached, claimed, claimable: open && reached && !claimed && baked !== null && baked >= g.need };
  });
}

// ── State ───────────────────────────────────────────────────────────────────

export interface HearthState {
  /** Baking is open (Christmas week). */
  active: boolean;
  /** Before the week, during it, or after it. */
  phase: "before" | "open" | "after";
  /** Reached goals can still be collected. */
  glowOpen: boolean;
  startsAt: string;
  endsAt: string;
  /** Until when reached goals can still be collected. */
  glowOpenUntil: string;
  siteTreats: number;
  goals: GlowState[];
  /** Your own goals (treats you baked), paid as you reach them. */
  ownGoals: OwnGoal[];
  recipes: { id: RecipeId; needs: Partial<Record<Ingredient, number>> }[];
  treatReward: number;
  book: { reward: number; claimed?: boolean };
  dailyCap: number;
  /** Ingredients hidden around the site each day. */
  findsPerDay: number;
  guest?: true;
  /** The rest is only for a signed-in person. */
  pantry?: Record<Ingredient, number>;
  baked?: Record<RecipeId, number>;
  /** Ingredients gathered today, and when the count starts again. */
  today?: { gathered: number; minutes: number; nextIn: number | null; found: number };
  /** Today's hidden ingredients still waiting to be picked up: which page, which place on it. */
  finds?: { spot: FindSpot; slot: number }[];
  nextDayAt?: string | null;
  /** Every mushie the hearth has paid this account. */
  earned?: number;
}

export async function hearthState(userId: string | null, now = new Date()): Promise<HearthState> {
  const { startsAt, endsAt } = christmasWindow();
  // The page shows this instance's own new treats right away; the next count includes them.
  const site = (await siteTreats(now.getTime())) + localBakes;
  const base: HearthState = {
    active: hearthOpen(now),
    phase: now < startsAt ? "before" : now < endsAt ? "open" : "after",
    glowOpen: glowOpen(now),
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    glowOpenUntil: new Date(endsAt.getTime() + GLOW_GRACE_MS).toISOString(),
    siteTreats: site,
    goals: glowStates(site, null, new Map(), false),
    ownGoals: ownStates(new Map()),
    recipes: RECIPE_IDS.map((id) => ({ id, needs: Object.fromEntries(Object.entries(RECIPES[id]).filter(([, n]) => n > 0)) })),
    treatReward: TREAT_REWARD,
    book: { reward: BOOK_BONUS },
    dailyCap: DAILY_CAP,
    findsPerDay: FINDS_PER_DAY,
  };
  if (!userId) return { ...base, guest: true };
  const [claims, turns] = await Promise.all([claimsFor(userId, db), playByDay(userId)]);
  const baked = bakedFrom(claims);
  const day = hearthDay(now, startsAt);
  const todayMinutes = Math.floor(turns.get(day) ?? 0);
  const next = new Date(startsAt.getTime() + (day + 1) * DAY_MS);
  const todayFinds = base.active ? findsFor(userId, day) : [];
  const waiting = todayFinds.filter((f) => !claims.has(findKey(day, f.spot)));
  return {
    ...base,
    goals: glowStates(site, bakedTotal(baked), claims, glowOpen(now)),
    ownGoals: ownStates(claims),
    book: { reward: BOOK_BONUS, claimed: claims.has(BOOK_KEY) },
    pantry: pantry(userId, turns, claims),
    baked,
    today: { gathered: ingredientsFor(todayMinutes), minutes: todayMinutes, nextIn: minutesToNext(todayMinutes), found: todayFinds.length - waiting.length },
    finds: waiting,
    nextDayAt: base.active && next < endsAt ? next.toISOString() : null,
    earned: [...claims.values()].reduce((a, b) => a + b, 0),
  };
}

// ── Writing ─────────────────────────────────────────────────────────────────

/**
 * Insert one claim row and credit the wallet with its amount. Returns the new
 * balance, or null when this key already exists (the unique key refused it).
 * The caller holds the wallet lock. `eventId`: whose claim it is (the Wishing Tree pays through here too).
 */
export async function claim(
  tx: LedgerDatabase, userId: string, walletId: string, key: string, amount: number, description: string, eventId = HEARTH_ID,
): Promise<number | null> {
  const inserted = await tx.insert(questClaims).values({
    userId,
    dayKey: getCheckInWindow(new Date()).dayKey,
    periodKind: PERIOD_KIND,
    periodKey: eventId,
    questKey: key,
    rewardAmount: amount,
  }).onConflictDoNothing().returning();
  if (inserted.length === 0) return null;

  // Bonus mushies, like quest rewards: they survive the monthly refresh.
  const [updated] = await tx.update(creditWallets)
    .set({
      balance: sql`${creditWallets.balance} + ${amount}`,
      addonBalance: sql`${creditWallets.addonBalance} + ${amount}`,
      updatedAt: new Date(),
    })
    .where(eq(creditWallets.userId, userId))
    .returning();
  if (!updated) throw new Error("HEARTH_WALLET_UPDATE_FAILED");

  const reference = `event:${eventId}:${userId}:${key}`;
  if (bonusCompatibilityEnabled()) await attachBonus(tx, walletId, amount, reference, "check_in");
  await insertHashedTransaction({
    walletId, amount, type: "check_in", referenceId: reference, balanceAfter: updated.balance, description,
  }, tx);
  return Math.floor(updated.balance);
}

function capture(userId: string, event: string, properties: Record<string, unknown>): void {
  try { posthog.capture({ distinctId: userId, event, properties }); } catch { /* diagnostics never change the outcome */ }
}

export function isRecipe(value: unknown): value is RecipeId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(RECIPES, value);
}

export type BakeOutcome =
  /** amount: the treat; bonus: the recipe book (first time all six are baked); goal: own goals this treat reached. */
  | { kind: "baked"; recipe: RecipeId; count: number; amount: number; bonus: number; goal: number; balance: number }
  | { kind: "missing" }
  | { kind: "closed" }
  | { kind: "unknown" };

/**
 * Bake one treat from the pantry and pay for it, plus the book bonus the first
 * time all six are baked, and any own goal this treat reaches.
 */
export async function bake(userId: string, recipe: unknown): Promise<BakeOutcome> {
  if (!hearthOpen()) return { kind: "closed" };
  if (!isRecipe(recipe)) return { kind: "unknown" };
  return bakeWhile(userId, (_inv, _baked, count) => (count === 0 ? recipe : null));
}

/** Bake everything the pantry allows, always the treat baked least so far (which also fills the recipe book). */
export async function bakeAll(userId: string): Promise<BakeOutcome> {
  if (!hearthOpen()) return { kind: "closed" };
  return bakeWhile(userId, (inv, baked) =>
    RECIPE_IDS.filter((id) => canBake(inv, id)).sort((a, b) => baked[a] - baked[b])[0] ?? null);
}

/** Bake what `pick` names, one treat after another, until it names none or the pantry can't make it. One transaction. */
async function bakeWhile(
  userId: string,
  pick: (inv: Record<Ingredient, number>, baked: Record<RecipeId, number>, count: number) => RecipeId | null,
): Promise<BakeOutcome> {
  const turns = await playByDay(userId);
  const wallet = await ensureWallet(userId);
  const result = await db.transaction(async (tx): Promise<BakeOutcome> => {
    // The wallet lock serializes one person's baking, so two quick clicks can't spend the same egg.
    const [current] = await tx.select().from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!current) throw new Error("HEARTH_WALLET_MISSING");
    const claims = await claimsFor(userId, tx);
    let out = null as Extract<BakeOutcome, { kind: "baked" }> | null;
    for (;;) {
      const inv = pantry(userId, turns, claims);
      const recipe = pick(inv, bakedFrom(claims), out?.count ?? 0);
      if (!recipe || !canBake(inv, recipe)) break;
      const key = bakeKey(recipe, bakedFrom(claims)[recipe] + 1);
      const paidTreat = await claim(tx, userId, wallet.id, key, TREAT_REWARD, `The Golden Hearth · ${recipe}`);
      if (paidTreat === null) break;
      claims.set(key, TREAT_REWARD);
      out = { kind: "baked", recipe, count: (out?.count ?? 0) + 1, amount: (out?.amount ?? 0) + TREAT_REWARD, bonus: out?.bonus ?? 0, goal: out?.goal ?? 0, balance: paidTreat };
      const baked = bakedFrom(claims);
      if (RECIPE_IDS.every((id) => baked[id] > 0) && !claims.has(BOOK_KEY)) {
        const paid = await claim(tx, userId, wallet.id, BOOK_KEY, BOOK_BONUS, "The Golden Hearth · all six treats baked");
        if (paid !== null) { claims.set(BOOK_KEY, BOOK_BONUS); out.balance = paid; out.bonus += BOOK_BONUS; }
      }
      const total = bakedTotal(baked);
      for (let i = 0; i < OWN_GOALS.length; i++) {
        if (total < OWN_GOALS[i]! || claims.has(ownKey(i))) continue;
        const paid = await claim(tx, userId, wallet.id, ownKey(i), OWN_REWARD, `The Golden Hearth · ${OWN_GOALS[i]} treats baked`);
        if (paid !== null) { claims.set(ownKey(i), OWN_REWARD); out.balance = paid; out.goal += OWN_REWARD; }
      }
    }
    return out ?? { kind: "missing" };
  });
  if (result.kind === "baked") {
    // Shown right away on this instance (others catch up within half a minute). Kept out of the
    // cached count, so a count that already includes these treats can't count them twice for a goal.
    localBakes += result.count;
    await flagWrite(userId).catch(() => {});
    capture(userId, "christmas_hearth_baked", { recipe: result.recipe, count: result.count, bonus: result.bonus, goal: result.goal });
  }
  return result;
}

export type GlowOutcome =
  | { kind: "claimed"; amount: number; balance: number }
  | { kind: "already" }
  | { kind: "not_reached" }
  | { kind: "bake_first" }
  | { kind: "closed" }
  | { kind: "unknown" };

/** Collect goal `index` of the shared fire, once it is reached and this person baked enough. */
export async function claimGlow(userId: string, index: unknown): Promise<GlowOutcome> {
  if (!glowOpen()) return { kind: "closed" };
  const goal = typeof index === "number" && Number.isInteger(index) ? glowGoals()[index] : undefined;
  if (!goal) return { kind: "unknown" };
  const i = index as number;
  // The cached count can trail another instance's; check the source before saying no.
  let site = await siteTreats();
  if (site < goal.goal) site = await siteTreats(Date.now(), true);
  if (site < goal.goal) return { kind: "not_reached" };
  const wallet = await ensureWallet(userId);
  const result = await db.transaction(async (tx): Promise<GlowOutcome> => {
    const [current] = await tx.select().from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!current) throw new Error("HEARTH_WALLET_MISSING");
    const claims = await claimsFor(userId, tx);
    if (bakedTotal(bakedFrom(claims)) < goal.need) return { kind: "bake_first" };
    const balance = await claim(tx, userId, wallet.id, glowKey(i), goal.reward,
      `The Golden Hearth · goal ${i + 1} (${goal.goal.toLocaleString("en-US")} treats)`);
    return balance === null ? { kind: "already" } : { kind: "claimed", amount: goal.reward, balance };
  });
  if (result.kind === "claimed") {
    await flagWrite(userId).catch(() => {});
    capture(userId, "christmas_hearth_goal", { goal: i + 1 });
  }
  return result;
}

// ── Hidden ingredients ──────────────────────────────────────────────────────

export type FindOutcome =
  | { kind: "found"; ingredient: Ingredient; foundToday: number; findsPerDay: number }
  | { kind: "already" }
  | { kind: "none" }
  | { kind: "unknown" }
  | { kind: "closed" };

/**
 * Pick up today's hidden ingredient on page `spot`, if this person has one
 * there. It pays no mushies: it goes into the pantry (a row `find_d<day>_<spot>`,
 * reward 0, whose unique key keeps it from counting twice), and the answer
 * names the ingredient it turned out to be (the next card of this person's deal).
 */
export async function pickUp(userId: string, spot: unknown, now = new Date()): Promise<FindOutcome> {
  if (!hearthOpen(now)) return { kind: "closed" };
  if (!isFindSpot(spot)) return { kind: "unknown" };
  const day = hearthDay(now);
  const today = findsFor(userId, day);
  if (!today.some((f) => f.spot === spot)) return { kind: "none" };
  await ensureWallet(userId);
  // Under the same wallet lock as baking: two pick-ups at once (two tabs) are taken one after
  // the other, so each is counted after the other and names its own ingredient.
  const result = await db.transaction(async (tx): Promise<FindOutcome> => {
    const [current] = await tx.select().from(creditWallets).where(eq(creditWallets.userId, userId)).for("update");
    if (!current) throw new Error("HEARTH_WALLET_MISSING");
    const inserted = await tx.insert(questClaims).values({
      userId,
      dayKey: getCheckInWindow(now).dayKey,
      periodKind: PERIOD_KIND,
      periodKey: HEARTH_ID,
      questKey: findKey(day, spot),
      rewardAmount: 0,
    }).onConflictDoNothing().returning();
    if (inserted.length === 0) return { kind: "already" };
    const [claims, turns] = await Promise.all([claimsFor(userId, tx), playByDay(userId, tx)]);
    // This find is the newest card of the deal: it was the last thing added to the count.
    const count = gatheredCount(turns, claims);
    const ingredient = dealt(userId, count)[count - 1]!;
    const foundToday = today.filter((f) => claims.has(findKey(day, f.spot))).length;
    return { kind: "found", ingredient, foundToday, findsPerDay: FINDS_PER_DAY };
  });
  if (result.kind === "found") {
    await flagWrite(userId).catch(() => {});
    capture(userId, "christmas_hearth_found", { spot, ingredient: result.ingredient, day });
  }
  return result;
}
