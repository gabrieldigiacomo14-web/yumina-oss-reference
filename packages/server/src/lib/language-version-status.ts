/**
 * What Studio's language menu shows beside each version of a card: where its publishing stands, and whether
 * its translation is behind the original. Only for people who can open the card in Studio; read from the
 * primary, since it is the creator's own work in progress.
 */
import { inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { worldPendingEdits } from "../db/schema.js";
import { versionsBehindOriginal } from "./card-translate-job.js";
import type { WorldAccess } from "./world-collaborators.js";

export interface VersionStudioState {
  /** A published version's held update: not sent yet ("draft"), in review ("pending") or refused ("rejected"). Null: it has none. */
  pendingEdit: "draft" | "pending" | "rejected" | null;
  /** Set when the version's translation is behind the original: the original's id, which the update runs from. */
  updateFrom: string | null;
}

export async function versionStudioStates(
  access: WorldAccess,
  rows: Array<{ id: string; creatorId: string; status: string | null }>,
): Promise<Map<string, VersionStudioState>> {
  // One creator's card: a grant covers that creator's versions, nobody else's.
  const mine = rows.filter((r) => r.creatorId === access.creatorId);
  const published = mine.filter((r) => r.status === "published").map((r) => r.id);
  const [pending, translation] = await Promise.all([
    published.length
      ? db.select({ worldId: worldPendingEdits.worldId, status: worldPendingEdits.status }).from(worldPendingEdits).where(inArray(worldPendingEdits.worldId, published))
      : [],
    // Updating a translation is the creator's to do (it spends their mushies), so only they are told.
    access.role === "owner" && access.languageGroupId && mine.length > 1
      ? versionsBehindOriginal(access.creatorId, access.languageGroupId).catch((e) => {
        // The menu still lists the versions when this fails; it only loses the marker.
        console.warn("[language-version-status] behind check failed:", (e as Error).message);
        return null;
      })
      : null,
  ]);
  const held = new Map(pending.map((p) => [p.worldId, p.status]));
  return new Map(mine.map((r) => {
    const status = held.get(r.id);
    return [r.id, {
      pendingEdit: status === "pending" || status === "rejected" ? status : status ? "draft" : null,
      updateFrom: translation?.originalId && translation.behind.has(r.id) ? translation.originalId : null,
    }];
  }));
}
