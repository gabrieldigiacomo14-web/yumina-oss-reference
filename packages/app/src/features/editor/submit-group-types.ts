import type { MaterialChangeReason } from "@yumina/shared";
import { LANGUAGE_LABELS } from "@/lib/languages";

/** Mirrors packages/server/src/lib/pending-edit-group.ts. */
export type GroupVariantState = "held" | "rejected" | "in_review" | "no_changes" | "not_published";

export interface GroupVariant {
  worldId: string;
  name: string;
  language: string | null;
  variantLabel: string | null;
  isPrimaryVariant: boolean;
  state: GroupVariantState;
  reasons: MaterialChangeReason[];
  note: { title: string; content: string; isMajor: boolean } | null;
}

export type GroupSubmitOutcome = "submitted" | "live" | "in_review" | "no_changes" | "not_published" | "unpublished" | "not_live" | "failed";

export interface GroupSubmitResult {
  worldId: string;
  name: string | null;
  language: string | null;
  variantLabel: string | null;
  outcome: GroupSubmitOutcome;
  code?: string;
  error?: string;
}

/** Changes waiting that this submit can send. */
export const isSubmittable = (v: Pick<GroupVariant, "state">) => v.state === "held" || v.state === "rejected";

/**
 * A version named by its language ("English"); when one language has two
 * versions, their own label or title tells them apart.
 */
export function versionLabels(list: Array<Pick<GroupVariant, "worldId" | "language" | "variantLabel" | "name">>): Map<string, string> {
  const count = new Map<string, number>();
  for (const v of list) count.set(v.language ?? "", (count.get(v.language ?? "") ?? 0) + 1);
  const out = new Map<string, string>();
  for (const v of list) {
    const language = v.language ? LANGUAGE_LABELS[v.language] ?? v.language : "";
    const own = v.variantLabel?.trim() || v.name?.trim() || "";
    if (!language) out.set(v.worldId, own);
    else out.set(v.worldId, (count.get(v.language ?? "") ?? 0) > 1 && own ? `${language} · ${own}` : language);
  }
  return out;
}

/** The other versions, sorted into what the submit panel says about them. */
export function groupOthers(variants: GroupVariant[], currentId: string) {
  const others = variants.filter((v) => v.worldId !== currentId);
  return {
    others,
    submittable: others.filter(isSubmittable),
    inReview: others.filter((v) => v.state === "in_review"),
    noChanges: others.filter((v) => v.state === "no_changes"),
    notPublished: others.filter((v) => v.state === "not_published"),
  };
}

/** Mirrors GET /api/worlds/:id/publish-group: a language version as the publish and take-down dialogs offer it. */
export interface PublishGroupVariant {
  worldId: string;
  name: string;
  language: string | null;
  variantLabel: string | null;
  isPrimaryVariant: boolean;
  status: string;
  /** The first check that stops it entering review (COVER_REQUIRED, NAME_REQUIRED…); null when it passes. */
  issue: string | null;
  /** Its translation is behind the original (the language menu's "Needs update"). */
  behind: boolean;
}

/** Statuses a version can be sent to review from. */
export const canEnterReview = (v: Pick<PublishGroupVariant, "status">) =>
  v.status === "draft" || v.status === "unpublished" || v.status === "rejected";

/**
 * The card's versions in the order the publish and take-down dialogs list
 * them: the one open first, then each language's versions together, in the
 * order the server gave them.
 */
export function orderVersions<T extends Pick<PublishGroupVariant, "worldId" | "language">>(variants: T[], currentId: string): T[] {
  const current = variants.find((v) => v.worldId === currentId);
  const rest = variants.filter((v) => v.worldId !== currentId);
  const languages: string[] = [];
  for (const v of current ? [current, ...rest] : rest) if (!languages.includes(v.language ?? "")) languages.push(v.language ?? "");
  const sorted = rest
    .map((v, i) => ({ v, i }))
    .sort((a, b) => languages.indexOf(a.v.language ?? "") - languages.indexOf(b.v.language ?? "") || a.i - b.i)
    .map(({ v }) => v);
  return current ? [current, ...sorted] : sorted;
}

/**
 * The small language tag at the end of each row ("English"). A language with
 * more than one version adds the version's own label, or its number in that
 * language ("中文 · 版本 2"); the first one stays plain unless it has a label.
 * `list` in the server's order: each language's main version first.
 */
export function versionTags(
  list: Array<Pick<PublishGroupVariant, "worldId" | "language" | "variantLabel">>,
  numbered: (n: number) => string,
): Map<string, string> {
  const count = new Map<string, number>();
  for (const v of list) count.set(v.language ?? "", (count.get(v.language ?? "") ?? 0) + 1);
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const v of list) {
    const key = v.language ?? "";
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    const language = v.language ? LANGUAGE_LABELS[v.language] ?? v.language : "";
    const own = v.variantLabel?.trim() ?? "";
    const extra = (count.get(key) ?? 0) > 1 ? own || (n > 1 ? numbered(n) : "") : "";
    out.set(v.worldId, [language, extra].filter(Boolean).join(" · "));
  }
  return out;
}

/**
 * Publishing: every version, the open one first. A version can be ticked when
 * it can enter review and passes its checks (the open one's checks are the
 * dialog's own); ready ones start ticked, a translation that is behind does not.
 */
export function publishChoices(variants: PublishGroupVariant[], currentId: string) {
  const list = orderVersions(variants, currentId);
  const canPick = (v: PublishGroupVariant) => canEnterReview(v) && (v.worldId === currentId || !v.issue);
  const ticked = list.filter((v) => canPick(v) && (v.worldId === currentId || !v.behind)).map((v) => v.worldId);
  return { list, canPick, ticked };
}

/**
 * Updating a live card: its versions that were never live (or were taken down
 * or turned down) can go to review with the update. One that passes its checks
 * can be ticked; ready ones start ticked, as in the publish dialog, and a
 * translation that is behind does not.
 */
export function draftChoices(variants: PublishGroupVariant[], liveId: string) {
  const drafts = orderVersions(variants, liveId).filter((v) => v.worldId !== liveId && canEnterReview(v));
  const canPick = (v: PublishGroupVariant) => !v.issue;
  const ticked = drafts.filter((v) => canPick(v) && !v.behind).map((v) => v.worldId);
  return { drafts, canPick, ticked };
}

/** Taking down: every version, the open one first; the live ones can be ticked and start ticked. */
export function unpublishChoices(variants: PublishGroupVariant[], currentId: string) {
  const list = orderVersions(variants, currentId);
  const canPick = (v: PublishGroupVariant) => v.status === "published";
  return { list, canPick, ticked: list.filter(canPick).map((v) => v.worldId) };
}

/**
 * The request for the ticked versions: the open card when it is ticked,
 * otherwise the first ticked one, carries the rest in `worldIds`. A card left
 * alone is never sent.
 */
export function statusRequestFor(picked: string[], currentId: string): { anchorId: string; worldIds: string[] } | null {
  if (picked.length === 0) return null;
  const anchorId = picked.includes(currentId) ? currentId : picked[0]!;
  return { anchorId, worldIds: picked.filter((id) => id !== anchorId) };
}
