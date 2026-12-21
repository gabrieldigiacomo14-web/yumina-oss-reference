/**
 * Member-only parts on the board (features/creator/club-locks.tsx, hosted): a part the creator keeps for their club
 * wears its lock and rank on its row, frame or head; one for everyone shows the lock only under the pointer, and the
 * same menu as the list view's lock sets it. Nothing at all on a read-only board or without an open club.
 */
import { lazy, Suspense } from "react";
import type { ClubLockKind } from "@yumina/shared";
import { useEditorStore } from "@/stores/editor";

// Loaded only when a saved card's board draws one: the board's own modules (and their tests) stay off the edition seam.
const ClubLockButton = lazy(() => import("@/edition/slots").then((m) => ({ default: m.ClubLockButton })));

const KIND_OF_PREFIX: Record<string, ClubLockKind> = {
  module: "worldbooks", folder: "folders", entry: "entries", greeting: "entries", var: "variables", reaction: "behaviors", rule: "behaviors",
};

/** The mark a board object's id (`entry:<id>`, `module:<id>`…) is kept under, or null for one that cannot be kept. */
export function clubLockTargetOf(objectId: string): { kind: ClubLockKind; id: string } | null {
  const at = objectId.indexOf(":");
  if (at <= 0) return null;
  const kind = KIND_OF_PREFIX[objectId.slice(0, at)];
  const id = objectId.slice(at + 1);
  return kind && id ? { kind, id } : null;
}

export function BoardClubLock({ objectId, place }: { objectId: string; place: "row" | "frame" | "head" | "airow" | "writing" | "folder" }) {
  const worldId = useEditorStore((s) => s.serverWorldId);
  const readOnly = useEditorStore((s) => s.readOnlyInspect || s.guestMode);
  const target = clubLockTargetOf(objectId);
  if (readOnly || !target || !worldId) return null;
  return <Suspense fallback={null}><ClubLockButton worldId={worldId} kind={target.kind} id={target.id} place={place} /></Suspense>;
}
