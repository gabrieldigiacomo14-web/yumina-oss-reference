/**
 * Who the creator plays their card as in 试玩, per card: null for everything (the author's own view), "none" for a
 * non-member, or a club rank id (features/creator/club-locks.tsx ClubPlayAsPicker). Chosen beside 试玩 or on the
 * playtest's bar; the server gives that session what such a player gets (POST /api/sessions `clubPlayAs`). Kept for
 * the page's life only: opening Studio again plays as the author.
 */
import { useSyncExternalStore } from "react";

const tiers = new Map<string, string | null>();
const listeners = new Set<() => void>();

export function playtestTier(worldId: string | null | undefined): string | null {
  return worldId ? tiers.get(worldId) ?? null : null;
}

export function setPlaytestTier(worldId: string | null | undefined, tier: string | null): void {
  if (!worldId || playtestTier(worldId) === tier) return;
  tiers.set(worldId, tier);
  for (const listen of listeners) listen();
}

export function usePlaytestTier(worldId: string | null | undefined): string | null {
  return useSyncExternalStore(
    (listen) => { listeners.add(listen); return () => { listeners.delete(listen); }; },
    () => playtestTier(worldId),
    () => null,
  );
}
