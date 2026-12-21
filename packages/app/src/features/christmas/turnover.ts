/**
 * A new day of presents and ingredients starts at the same instant for everyone, and every open
 * tab reloads then. A random 0-60 s on top keeps ~1,000 tabs from asking in the same second
 * (production at midnight Eastern, Dec 18: ~450 players online).
 */
export const TURNOVER_SPREAD_MS = 60_000;

export function turnoverSpread(): number {
  return Math.floor(Math.random() * TURNOVER_SPREAD_MS);
}
