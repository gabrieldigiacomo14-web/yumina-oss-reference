/**
 * Every language of a card at once: what each language version has waiting,
 * and one submit for all of them. Each language is its own `worlds` row with
 * its own held edit; review already runs per language group, so submitting
 * them together only saves the creator the clicks, the rules per language
 * stay what /pending/submit does.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { MaterialChangeReason } from "@yumina/engine";
import { db } from "../db/index.js";
import { worldPendingEdits, worlds } from "../db/schema.js";
import { worldLive } from "./world-trash.js";
import { getWorldAccess } from "./world-collaborators.js";
import {
  queueEditReview,
  setPendingEditUpdateNote,
  submitPendingEdit,
  type EditReviewRequest,
} from "./pending-edit.js";
import type { WorldUpdateNoteInput } from "./world-update-note.js";

/** What a language version has: nothing new, changes not sent, sent, refused, or never published. */
export type GroupVariantState = "held" | "rejected" | "in_review" | "no_changes" | "not_published";

export interface GroupVariant {
  worldId: string;
  name: string;
  language: string | null;
  variantLabel: string | null;
  isPrimaryVariant: boolean;
  state: GroupVariantState;
  reasons: MaterialChangeReason[];
  /** The notice already attached to the held edit, if any. */
  note: { title: string; content: string; isMajor: boolean } | null;
}

export type GroupSubmitOutcome = "submitted" | "live" | "in_review" | "no_changes" | "not_published" | "failed";

export interface GroupSubmitResult {
  worldId: string;
  name: string | null;
  language: string | null;
  variantLabel: string | null;
  outcome: GroupSubmitOutcome;
  code?: string;
  error?: string;
}

/** At most this many cards in one request; a language group is far smaller. */
export const MAX_GROUP_SUBMIT = 24;

type VariantRow = GroupVariant & { creatorId: string };

/**
 * The language versions the caller may submit, in the order the editor lists
 * them (primary first, then oldest). Null when the caller may not submit the
 * card they asked about. A version they may not act on is left out.
 */
async function loadGroup(userId: string, worldId: string): Promise<VariantRow[] | null> {
  const access = await getWorldAccess(userId, worldId);
  if (!access) return null;
  if (!(access.role === "owner" || (access.role === "editor" && access.canPublish))) return null;

  const rows = await db
    .select({
      worldId: worlds.id,
      name: worlds.name,
      language: worlds.language,
      variantLabel: worlds.variantLabel,
      isPrimaryVariant: worlds.isPrimaryVariant,
      status: worlds.status,
      creatorId: worlds.creatorId,
    })
    .from(worlds)
    .where(and(
      access.languageGroupId ? eq(worlds.languageGroupId, access.languageGroupId) : eq(worlds.id, worldId),
      // One creator's card: a grant covers that creator's versions, nobody else's.
      eq(worlds.creatorId, access.creatorId),
      worldLive,
    ))
    .orderBy(desc(worlds.isPrimaryVariant), asc(worlds.createdAt));
  if (rows.length === 0) return null;

  const ids = rows.map((r) => r.worldId);
  const pending = await db
    .select({
      worldId: worldPendingEdits.worldId,
      status: worldPendingEdits.status,
      reasons: worldPendingEdits.reasons,
      updateTitle: worldPendingEdits.updateTitle,
      updateContent: worldPendingEdits.updateContent,
      updateIsMajor: worldPendingEdits.updateIsMajor,
    })
    .from(worldPendingEdits)
    .where(inArray(worldPendingEdits.worldId, ids));
  const byWorld = new Map(pending.map((p) => [p.worldId, p]));

  // An editor's grant reaches the creator's language versions (getWorldAccess),
  // so the access already checked covers every row here.
  return rows.map((r) => {
    const p = byWorld.get(r.worldId);
    const state: GroupVariantState = r.status !== "published"
      ? "not_published"
      : !p ? "no_changes"
        : p.status === "pending" ? "in_review"
          : p.status === "rejected" ? "rejected"
            : "held";
    return {
      worldId: r.worldId,
      name: r.name,
      language: r.language ?? null,
      variantLabel: r.variantLabel ?? null,
      isPrimaryVariant: r.isPrimaryVariant ?? true,
      creatorId: r.creatorId,
      state,
      reasons: (p?.reasons ?? []) as MaterialChangeReason[],
      note: p?.updateTitle
        ? { title: p.updateTitle, content: p.updateContent ?? "", isMajor: p.updateIsMajor === true }
        : null,
    };
  });
}

export async function listGroupPendingState(userId: string, worldId: string): Promise<GroupVariant[] | null> {
  const rows = await loadGroup(userId, worldId);
  return rows ? rows.map(({ creatorId: _creatorId, ...variant }) => variant) : null;
}

/**
 * Submit the waiting changes of several language versions in one go. Each
 * version goes through submitPendingEdit exactly as if submitted alone; the
 * AI review is queued once at the end so it sees the group whole.
 *
 * `notes`: a notice per world id. A note replaces the held one, null takes it
 * off, a missing key leaves it as it is.
 */
export async function submitPendingEditGroup(args: {
  userId: string;
  worldId: string;
  worldIds?: string[];
  notes?: Record<string, WorldUpdateNoteInput | null>;
}): Promise<{ ok: true; results: GroupSubmitResult[] } | { ok: false; code: "NOT_FOUND" }> {
  const group = await loadGroup(args.userId, args.worldId);
  if (!group) return { ok: false, code: "NOT_FOUND" };

  const wanted = args.worldIds ? [...new Set(args.worldIds)] : group.map((v) => v.worldId);
  const byId = new Map(group.map((v) => [v.worldId, v]));
  const results: GroupSubmitResult[] = [];
  const reviews: EditReviewRequest[] = [];

  for (const id of wanted) {
    const v = byId.get(id);
    if (!v) {
      results.push({ worldId: id, name: null, language: null, variantLabel: null, outcome: "failed", code: "NOT_FOUND", error: "Not a language version of this card" });
      continue;
    }
    const base = { worldId: v.worldId, name: v.name, language: v.language, variantLabel: v.variantLabel };
    if (v.state === "not_published") { results.push({ ...base, outcome: "not_published" }); continue; }
    if (v.state === "no_changes") { results.push({ ...base, outcome: "no_changes" }); continue; }
    if (v.state === "in_review") { results.push({ ...base, outcome: "in_review" }); continue; }

    try {
      if (args.notes && Object.prototype.hasOwnProperty.call(args.notes, id)) {
        const note = args.notes[id];
        const set = await setPendingEditUpdateNote({
          worldId: id,
          creatorId: v.creatorId,
          title: note?.title ?? null,
          content: note?.content ?? null,
          isMajor: note?.isMajor ?? false,
        });
        if (!set.ok) {
          results.push({ ...base, outcome: set.code === "IN_REVIEW" ? "in_review" : "no_changes" });
          continue;
        }
      }
      const res = await submitPendingEdit({ worldId: id, creatorId: v.creatorId, actorId: args.userId, deferReview: true });
      if (res.ok) {
        if (res.review) reviews.push(res.review);
        results.push({ ...base, outcome: res.autoApproved ? "live" : "submitted" });
      } else if (res.code === "ALREADY_SUBMITTED") {
        results.push({ ...base, outcome: "in_review" });
      } else if (res.code === "NO_PENDING_EDIT") {
        results.push({ ...base, outcome: "no_changes" });
      } else if (res.code === "NOT_FOUND") {
        results.push({ ...base, outcome: "not_published" });
      } else {
        results.push({ ...base, outcome: "failed", code: res.code, error: res.error });
      }
    } catch (err) {
      console.error("[pending-edit-group] submit failed:", id, (err as Error)?.message);
      results.push({ ...base, outcome: "failed", code: "SUBMIT_FAILED", error: "Couldn't submit" });
    }
  }

  // One review per group, after every language is in the queue.
  const queued = new Set<string>();
  for (const review of reviews) {
    if (queued.has(review.groupKey)) continue;
    queued.add(review.groupKey);
    await queueEditReview(review).catch((err) => {
      console.error("[pending-edit-group] queue review failed:", (err as Error)?.message);
    });
  }

  return { ok: true, results };
}
