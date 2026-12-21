/**
 * Discover's card size filter: two measures, each with an optional upper and
 * lower bound (a range when both are set), and one card can meet both (a big
 * lorebook that is mostly keyword-triggered):
 *
 * - maxTurnTokens: what every turn sends is at most N (worlds.turn_tokens:
 *   every-turn entries, the pinned note, variable rules and state; see the
 *   server's lib/world-turn-tokens.ts). For free plans (less sent, fewer
 *   mushies) and local models (it has to fit their context).
 * - minTotalTokens: at least N tokens of content stored (worlds.total_tokens:
 *   all lorebook entries, estimateWorldCopyTokens). For players after rich,
 *   detailed worlds.
 * - minTurnTokens / maxTotalTokens: the other end of each, so a player can ask
 *   for "at least" or "at most" of either measure.
 *
 * Players pick one of the choices below in one tap, or type their own number.
 * 0 in turn_tokens means it was never worked out, so such a card never meets
 * a per-turn bound.
 *
 * Published public cards on 2026-12-13 (3,990 with a per-turn size): per turn
 * p10 1,500, p25 2,630, p50 4,572, p75 8,206, p90 18,381; content p75 17,516,
 * p90 31,460.
 *
 * Links from before the bounds carry `size=light|detailed`; the server still
 * reads them as 3,000 per turn / 20,000 content.
 */
export const WORLD_SIZES = ["light", "detailed"] as const;
export type WorldSize = (typeof WORLD_SIZES)[number];

/** The Light preset: maxTurnTokens. */
export const WORLD_SIZE_LIGHT_MAX_TURN_TOKENS = 3_000;
/** The Detailed preset: minTotalTokens. */
export const WORLD_SIZE_DETAILED_MIN_TOKENS = 20_000;
/**
 * The per-turn choices, each named by the smallest local-model context it fits:
 * the card's every-turn send takes at most about 40% of the window, leaving the
 * rest for the platform's instructions, the chat so far and the reply (3,000 of
 * 8K leaves 5,000). About 31%, 64% and 85% of cards.
 */
export const WORLD_TURN_CHOICES: readonly { maxTurnTokens: number; contextK: number }[] = [
  { maxTurnTokens: 3_000, contextK: 8 },
  { maxTurnTokens: 6_000, contextK: 16 },
  { maxTurnTokens: 12_000, contextK: 32 },
];
/** The content choices (at least this much written): roughly a third, a tenth and the few largest. */
export const WORLD_CONTENT_CHOICES: readonly number[] = [10_000, 30_000, 100_000];
/** Largest bound either field takes; anything above is clamped to it. */
export const WORLD_SIZE_BOUND_MAX = 10_000_000;

export interface WorldSizeBounds {
  /** Cards whose every-turn send is known and at most this. */
  maxTurnTokens?: number;
  /** Cards whose every-turn send is known and at least this. */
  minTurnTokens?: number;
  /** Cards with at least this much content. */
  minTotalTokens?: number;
  /** Cards with at most this much content. */
  maxTotalTokens?: number;
}

export function parseWorldSize(value: unknown): WorldSize | undefined {
  return typeof value === "string" && (WORLD_SIZES as readonly string[]).includes(value) ? (value as WorldSize) : undefined;
}

/**
 * One bound from a query value: a whole number, clamped to 0..WORLD_SIZE_BOUND_MAX.
 * Anything else (empty, decimals, words, "1e5") is no bound.
 */
export function parseWorldSizeBound(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isInteger(value) ? Math.min(Math.max(value, 0), WORLD_SIZE_BOUND_MAX) : undefined;
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!/^-?\d{1,20}$/.test(text)) return undefined;
  return Math.min(Math.max(Number(text), 0), WORLD_SIZE_BOUND_MAX);
}

/** The bounds a preset fills in. */
export function worldSizePresetBounds(size: WorldSize): WorldSizeBounds {
  return size === "light" ? { maxTurnTokens: WORLD_SIZE_LIGHT_MAX_TURN_TOKENS } : { minTotalTokens: WORLD_SIZE_DETAILED_MIN_TOKENS };
}

/**
 * The hub query's size bounds. maxTurnTokens / minTotalTokens win; an old
 * `size=` link fills only the bound it stands for. minTotalTokens 0 narrows
 * nothing, so it is dropped.
 */
export function parseWorldSizeQuery(query: { size?: unknown; maxTurnTokens?: unknown; minTurnTokens?: unknown; minTotalTokens?: unknown; maxTotalTokens?: unknown }): WorldSizeBounds {
  const legacySize = parseWorldSize(query.size);
  const legacy = legacySize ? worldSizePresetBounds(legacySize) : {};
  const maxTurnTokens = parseWorldSizeBound(query.maxTurnTokens) ?? legacy.maxTurnTokens;
  const minTurnTokens = parseWorldSizeBound(query.minTurnTokens);
  const minTotalTokens = parseWorldSizeBound(query.minTotalTokens) ?? legacy.minTotalTokens;
  const maxTotalTokens = parseWorldSizeBound(query.maxTotalTokens);
  // A lower bound of 0 narrows nothing, so it is dropped; an upper bound of 0 is kept.
  return {
    ...(maxTurnTokens !== undefined ? { maxTurnTokens } : {}),
    ...(minTurnTokens ? { minTurnTokens } : {}),
    ...(minTotalTokens ? { minTotalTokens } : {}),
    ...(maxTotalTokens !== undefined ? { maxTotalTokens } : {}),
  };
}

export function hasWorldSizeBounds(bounds: WorldSizeBounds): boolean {
  return bounds.maxTurnTokens !== undefined || bounds.minTurnTokens !== undefined
    || bounds.minTotalTokens !== undefined || bounds.maxTotalTokens !== undefined;
}

const CACHEABLE_TURN = new Set([...WORLD_TURN_CHOICES.map((c) => c.maxTurnTokens), WORLD_SIZE_LIGHT_MAX_TURN_TOKENS]);
const CACHEABLE_CONTENT = new Set([...WORLD_CONTENT_CHOICES, WORLD_SIZE_DETAILED_MIN_TOKENS]);

/** No bounds, or only the one-tap choices' values: the bounded feeds worth caching (typed values are open-ended). */
export function isCacheableWorldSize(bounds: WorldSizeBounds): boolean {
  return (bounds.maxTurnTokens === undefined || CACHEABLE_TURN.has(bounds.maxTurnTokens))
    && (bounds.minTurnTokens === undefined || CACHEABLE_TURN.has(bounds.minTurnTokens))
    && (bounds.minTotalTokens === undefined || CACHEABLE_CONTENT.has(bounds.minTotalTokens))
    && (bounds.maxTotalTokens === undefined || CACHEABLE_CONTENT.has(bounds.maxTotalTokens));
}
