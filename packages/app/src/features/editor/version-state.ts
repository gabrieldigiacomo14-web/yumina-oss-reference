/**
 * A language version's publish state as the Studio's version list shows it.
 *
 * The same states, words and colours as the top bar's publish control
 * (review-state-control.tsx), so a row can never say something the control
 * does not. "live" is the one state the control has no chip for: there it is
 * the green button.
 */
export type VersionState = "live" | "heldDraft" | "inReview" | "rejected" | "notLive";

/** A published version's held changes: saved, sent to review, or sent back. */
export type HeldEditStatus = "draft" | "pending" | "rejected";

/** Null while the version's status is not known (the list has not loaded it). */
export function versionState(status: string | null | undefined, held: HeldEditStatus | null | undefined): VersionState | null {
  if (!status) return null;
  if (status === "pending_review") return "inReview";
  if (status === "rejected") return "rejected";
  if (status === "published") {
    if (held === "pending") return "inReview";
    if (held === "rejected") return "rejected";
    return held ? "heldDraft" : "live";
  }
  return "notLive";
}

/** The dot colour and the label (editor namespace) of each state. */
export const VERSION_STATE = {
  live: { dot: "bg-emerald-400", label: "review.stateControl.chipLive" },
  heldDraft: { dot: "bg-amber-400", label: "review.stateControl.chipHeldDraft" },
  inReview: { dot: "bg-blue-400", label: "review.stateControl.chipInReview" },
  rejected: { dot: "bg-red-400", label: "review.stateControl.chipRejected" },
  notLive: { dot: "bg-muted-foreground/60", label: "review.stateControl.chipNotLive" },
} as const satisfies Record<VersionState, { dot: string; label: string }>;
