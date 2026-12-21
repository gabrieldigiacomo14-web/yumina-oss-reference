import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle2, Clock, EyeOff, Languages, Loader2, MinusCircle, RefreshCw } from "lucide-react";
import { MAX_WORLD_UPDATE_CONTENT, MAX_WORLD_UPDATE_TITLE } from "@yumina/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { LANGUAGE_LABELS } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor";
import {
  draftChoices,
  groupOthers,
  publishChoices,
  statusRequestFor,
  unpublishChoices,
  versionLabels,
  versionTags,
  type GroupSubmitOutcome,
  type GroupSubmitResult,
  type GroupVariant,
  type PublishGroupVariant,
} from "./submit-group-types";
import type { HeldNote } from "./world-update-note";

const apiBase = import.meta.env.VITE_API_URL || "";

/**
 * The card's language versions and what each has waiting. In the editor it is
 * only asked for when the card has more than one version; reloads after a
 * submit changes things. `forWorldId`: a card picked outside the editor (the
 * publish settings), asked for whatever the editor has open.
 */
export function useLanguageGroup(enabled: boolean, forWorldId?: string | null): GroupVariant[] | null {
  const editorWorldId = useEditorStore((s) => s.serverWorldId);
  const editorHasSiblings = useEditorStore((s) => s.variants.length > 1);
  const worldId = forWorldId !== undefined ? forWorldId : editorWorldId;
  const hasSiblings = forWorldId !== undefined ? true : editorHasSiblings;
  const pendingKey = useEditorStore((s) => `${s.pendingEdit?.status ?? ""}:${s.pendingEdit?.updatedAt ?? ""}`);
  const [variants, setVariants] = useState<GroupVariant[] | null>(null);

  useEffect(() => {
    if (!enabled || !worldId || !hasSiblings) {
      setVariants(null);
      return;
    }
    const controller = new AbortController();
    fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}/pending/group`, { credentials: "include", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { variants?: GroupVariant[] } } | null) => {
        if (!controller.signal.aborted) setVariants(body?.data?.variants ?? null);
      })
      .catch(() => { if (!controller.signal.aborted) setVariants(null); });
    return () => controller.abort();
  }, [enabled, worldId, hasSiblings, pendingKey]);

  return variants;
}

/**
 * The language versions whose translation is behind this card (it changed since they were translated, or they
 * have no record of it), from the translator's own count. Empty when this card is not the one they are
 * translated from.
 */
function useTranslationsBehind(worldId: string, enabled: boolean): string[] {
  const [languages, setLanguages] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) { setLanguages([]); return; }
    const controller = new AbortController();
    fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}/translate/quote-all`, { credentials: "include", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { items?: Array<{ targetLang: string; updatable?: boolean; mode?: string; changes?: { total: number } | null }> } } | null) => {
        if (controller.signal.aborted) return;
        setLanguages((body?.data?.items ?? []).filter((q) => q.updatable && (q.mode !== "changes" || (q.changes?.total ?? 0) > 0)).map((q) => q.targetLang));
      })
      .catch(() => { if (!controller.signal.aborted) setLanguages([]); });
    return () => controller.abort();
  }, [worldId, enabled]);
  return languages;
}

/**
 * Every language version of the card, for publishing or taking them down
 * together: status, the check that would stop each, and whether its
 * translation is behind. Null until loaded; "failed" when it can't be read.
 */
export function usePublishGroup(worldId: string | null | undefined, enabled: boolean, reloadKey = 0): PublishGroupVariant[] | "failed" | null {
  const [variants, setVariants] = useState<PublishGroupVariant[] | "failed" | null>(null);
  useEffect(() => {
    setVariants(null);
    if (!enabled || !worldId) return;
    const controller = new AbortController();
    fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}/publish-group`, { credentials: "include", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { variants?: PublishGroupVariant[] } } | null) => {
        if (!controller.signal.aborted) setVariants(body?.data?.variants ?? "failed");
      })
      .catch(() => { if (!controller.signal.aborted) setVariants("failed"); });
    return () => controller.abort();
  }, [worldId, enabled, reloadKey]);
  return variants;
}

/** Why a version can't be published, in a few words; codes from POST /:id/status. */
export function useIssueLabel() {
  const { t } = useTranslation("editor");
  return (code: string | null | undefined) => code
    ? t(`submitGroup.issue.${code}`, { defaultValue: t("submitGroup.issue.other", { defaultValue: "Can't be published yet" }) })
    : "";
}

/** Each version's language tag, from the whole group so numbers stay put. */
export function useVersionTags(variants: Array<Pick<PublishGroupVariant, "worldId" | "language" | "variantLabel">> | null) {
  const { t } = useTranslation("editor");
  return versionTags(variants ?? [], (n) => t("submitGroup.versionNumber", { n, defaultValue: "Version {{n}}" }));
}

function LanguageTag({ children }: { children: string }) {
  if (!children) return null;
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground ring-1 ring-white/[0.08]">
      {children}
    </span>
  );
}

/**
 * Every version of the card, the open one first, each ticked or not. Rows that
 * can't be ticked are greyed and say why; the last ticked row stays ticked.
 */
export function VersionPickList({
  variants,
  list,
  picked,
  onPicked,
  canPick,
  noteFor,
  disabled,
  className,
}: {
  /** The whole group in the server's order, for the language tags. */
  variants: PublishGroupVariant[];
  /** The rows, in the order shown. */
  list: PublishGroupVariant[];
  picked: string[];
  onPicked: (ids: string[]) => void;
  canPick: (v: PublishGroupVariant) => boolean;
  noteFor: (v: PublishGroupVariant) => { text: string; warn?: boolean } | null;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("editor");
  const tags = useVersionTags(variants);
  if (list.length < 2) return null;
  return (
    <ul
      aria-label={t("variantBar.languageVersions", { defaultValue: "Language versions" })}
      className={cn("rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs leading-relaxed", className)}
    >
      {list.map((v) => {
        const pickable = canPick(v);
        const ticked = pickable && picked.includes(v.worldId);
        const last = ticked && picked.length === 1;
        const tag = tags.get(v.worldId) ?? "";
        const note = noteFor(v);
        return (
          <li key={v.worldId}>
            <label className={cn("flex min-h-9 items-center gap-2.5", pickable && !last ? "cursor-pointer" : "cursor-default")}>
              <Checkbox
                checked={ticked}
                onCheckedChange={(next) => onPicked(next === true ? [...picked, v.worldId] : picked.filter((id) => id !== v.worldId))}
                disabled={disabled || !pickable || last}
                // studio-dlg-keep-line: the Studio dialog skin would otherwise blank its box.
                className="studio-dlg-keep-line"
                aria-label={[v.name, tag].filter(Boolean).join(" · ")}
              />
              <span className={cn("min-w-0 flex-1 truncate font-medium", pickable ? "text-foreground" : "text-muted-foreground")} title={v.name}>{v.name || "?"}</span>
              {note && <span className={cn("shrink-0 text-[11px]", note.warn ? "text-amber-200/80" : "text-muted-foreground")}>{note.text}</span>}
              <LanguageTag>{tag}</LanguageTag>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** Publishing: every version of the card, the ready ones ticked. */
export function GroupPublishChoice({
  variants,
  currentId,
  picked,
  onPicked,
  disabled,
  className,
}: {
  variants: PublishGroupVariant[];
  currentId: string;
  picked: string[];
  onPicked: (ids: string[]) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("editor");
  const issueLabel = useIssueLabel();
  const { list, canPick } = publishChoices(variants, currentId);
  return (
    <VersionPickList
      variants={variants}
      list={list}
      picked={picked}
      onPicked={onPicked}
      canPick={canPick}
      noteFor={(v) => v.status === "published" ? { text: t("submitGroup.outcome.live", { defaultValue: "Live now" }) }
        : v.status === "pending_review" ? { text: t("submitGroup.outcome.in_review", { defaultValue: "Already in review" }) }
          : v.issue && v.worldId !== currentId ? { text: issueLabel(v.issue), warn: true }
            : v.behind ? { text: t("variantBar.needsUpdate", { defaultValue: "Needs update" }) }
              : null}
      disabled={disabled}
      className={className}
    />
  );
}

/** Taking down: every version of the card, the live ones ticked. */
export function GroupUnpublishChoice({
  variants,
  currentId,
  picked,
  onPicked,
  disabled,
  className,
}: {
  variants: PublishGroupVariant[];
  currentId: string;
  picked: string[];
  onPicked: (ids: string[]) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation("editor");
  const { list, canPick } = unpublishChoices(variants, currentId);
  return (
    <VersionPickList
      variants={variants}
      list={list}
      picked={picked}
      onPicked={onPicked}
      canPick={canPick}
      noteFor={(v) => v.status === "published" ? null
        : { text: v.status === "pending_review"
          ? t("submitGroup.outcome.in_review", { defaultValue: "Already in review" })
          : t("submitGroup.outcome.not_live", { defaultValue: "Not live" }) }}
      disabled={disabled}
      className={className}
    />
  );
}

export interface DraftVersions {
  /** The whole group, for the language tags. */
  variants: PublishGroupVariant[];
  /** Versions not live, in the order shown. */
  drafts: PublishGroupVariant[];
  canPick: (v: PublishGroupVariant) => boolean;
  picked: string[];
  setPicked: (ids: string[]) => void;
  /** Sends the ticked ones to review with the live card's settings; nothing ticked, nothing sent. */
  send: () => Promise<GroupSubmitResult[]>;
}

/**
 * Updating a live card (`liveId`): its other versions not live yet, offered to
 * go to review along with the update, with the live card's settings.
 */
export function useDraftVersions(liveId: string | null | undefined, enabled: boolean): DraftVersions | null {
  const [reload, setReload] = useState(0);
  const state = usePublishGroup(liveId, enabled && !!liveId, reload);
  const [picks, setPicks] = useState<string[] | null>(null);
  useEffect(() => { setPicks(null); }, [liveId]);
  if (!liveId || !Array.isArray(state)) return null;
  const { drafts, canPick, ticked } = draftChoices(state, liveId);
  if (drafts.length === 0) return null;
  const picked = (picks ?? ticked).filter((id) => drafts.some((v) => v.worldId === id && canPick(v)));
  const send = async (): Promise<GroupSubmitResult[]> => {
    const request = statusRequestFor(picked, "");
    if (!request) return [];
    const failed = (): GroupSubmitResult[] => drafts.filter((v) => picked.includes(v.worldId)).map((v) => ({
      worldId: v.worldId, name: v.name, language: v.language, variantLabel: v.variantLabel, outcome: "failed",
    }));
    try {
      const res = await fetch(`${apiBase}/api/worlds/${encodeURIComponent(request.anchorId)}/status`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "pending_review", settingsFrom: liveId, worldIds: request.worldIds }),
      });
      const body = await res.json().catch(() => ({})) as { results?: GroupSubmitResult[] };
      if (!res.ok || !body.results) return failed();
      const sent = new Set(body.results.filter((r) => r.outcome === "submitted").map((r) => r.worldId));
      if (sent.size > 0) {
        useEditorStore.setState((editor) => ({
          variants: editor.variants.map((variant) => sent.has(variant.id) ? { ...variant, status: "pending_review" } : variant),
        }));
      }
      setPicks(null);
      setReload((n) => n + 1);
      return body.results;
    } catch {
      return failed();
    }
  };
  return { variants: state, drafts, canPick, picked, setPicked: setPicks, send };
}

/** The versions not live yet, each with its tick, under 「一起发布还没上线的语言」. */
export function DraftVersionsChoice({ drafts, disabled, className }: { drafts: DraftVersions; disabled?: boolean; className?: string }) {
  const { t } = useTranslation("editor");
  const issueLabel = useIssueLabel();
  const tags = useVersionTags(drafts.variants);
  return (
    <div className={className}>
      <p className="mb-1 font-medium text-foreground">{t("submitGroup.draftsTitle", { defaultValue: "Also publish the languages not live yet" })}</p>
      <ul aria-label={t("submitGroup.draftsTitle", { defaultValue: "Also publish the languages not live yet" })}>
        {drafts.drafts.map((v) => {
          const pickable = drafts.canPick(v);
          const ticked = pickable && drafts.picked.includes(v.worldId);
          const tag = tags.get(v.worldId) ?? "";
          const note = v.issue ? { text: issueLabel(v.issue), warn: true }
            : v.behind ? { text: t("variantBar.needsUpdate", { defaultValue: "Needs update" }), warn: false } : null;
          return (
            <li key={v.worldId}>
              <label className={cn("flex min-h-8 items-center gap-2.5", pickable ? "cursor-pointer" : "cursor-default")}>
                <Checkbox
                  checked={ticked}
                  onCheckedChange={(next) => drafts.setPicked(next === true ? [...drafts.picked, v.worldId] : drafts.picked.filter((id) => id !== v.worldId))}
                  disabled={disabled || !pickable}
                  // studio-dlg-keep-line: the Studio dialog skin would otherwise blank its box.
                  className="studio-dlg-keep-line"
                  aria-label={[v.name, tag].filter(Boolean).join(" · ")}
                />
                <span className={cn("min-w-0 flex-1 truncate", pickable ? "text-foreground" : "text-muted-foreground")} title={v.name}>{v.name || "?"}</span>
                {note && <span className={cn("shrink-0 text-[11px]", note.warn ? "text-amber-200/80" : "text-muted-foreground")}>{note.text}</span>}
                <LanguageTag>{tag}</LanguageTag>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function useListJoin() {
  const { t } = useTranslation("editor");
  const separator = t("review.pendingEdit.reasonSeparator", { defaultValue: ", " });
  return (names: string[]) => names.join(separator);
}

/**
 * Under the submit buttons: the other languages that have changes too, sent
 * along unless unticked, a word on the ones that cannot go (in review, never
 * published), and the way to bring their translations up to date.
 */
export function GroupSubmitChoice({
  variants,
  currentId,
  together,
  onTogether,
  disabled,
  className,
  onUpdateTranslations,
  drafts,
}: {
  variants: GroupVariant[];
  currentId: string;
  together: boolean;
  onTogether: (next: boolean) => void;
  disabled?: boolean;
  className?: string;
  /** Offered when some language versions have not been translated from this card's latest text. */
  onUpdateTranslations?: () => void;
  /** The versions not live yet, offered to go out with this update (useDraftVersions). */
  drafts?: DraftVersions | null;
}) {
  const { t } = useTranslation("editor");
  const join = useListJoin();
  const labels = versionLabels(variants);
  const { others, submittable, inReview, notPublished } = groupOthers(variants, currentId);
  const behind = useTranslationsBehind(currentId, !!onUpdateTranslations && others.length > 0);
  const canUpdate = !!onUpdateTranslations && behind.length > 0;
  if (others.length === 0 || (!submittable.length && !inReview.length && !notPublished.length && !canUpdate && !drafts)) return null;
  const names = (list: GroupVariant[]) => join(list.map((v) => labels.get(v.worldId) ?? v.name));

  return (
    <div className={cn("space-y-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs leading-relaxed", className)}>
      {submittable.length > 0 && (
        <label className="flex cursor-pointer items-start gap-2.5">
          <Checkbox
            checked={together}
            onCheckedChange={(v) => onTogether(v === true)}
            disabled={disabled}
            // studio-dlg-keep-line: the Studio dialog skin would otherwise blank its box.
            className="mt-0.5 studio-dlg-keep-line"
            aria-label={t("submitGroup.together", { defaultValue: "Submit the other languages too" })}
          />
          <span className="min-w-0">
            <span className="block font-medium text-foreground">{t("submitGroup.together", { defaultValue: "Submit the other languages too" })}</span>
            <span className="block text-muted-foreground">{names(submittable)}</span>
          </span>
        </label>
      )}
      {inReview.length > 0 && (
        <p className="text-muted-foreground">{t("submitGroup.inReview", { defaultValue: "Already in review: {{list}}", list: names(inReview) })}</p>
      )}
      {drafts ? <DraftVersionsChoice drafts={drafts} disabled={disabled} className={cn(submittable.length > 0 && "pt-1")} /> : notPublished.length > 0 && (
        <p className="text-muted-foreground/70">{t("submitGroup.notPublished", { defaultValue: "Not published yet, so not submitted here: {{list}}", list: names(notPublished) })}</p>
      )}
      {canUpdate && (
        <button type="button" onClick={onUpdateTranslations} disabled={disabled}
          title={join(behind.map((l) => LANGUAGE_LABELS[l] ?? l))}
          className="studio-dlg-ghost inline-flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 font-medium text-foreground hover:bg-accent disabled:opacity-50">
          <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          {t("submitGroup.updateTranslations", { count: behind.length })}
        </button>
      )}
    </div>
  );
}

export type OtherNote = HeldNote & { failed?: boolean };

/** Ask the server for the notice in each language; a language it couldn't do comes back empty and marked. */
export async function translateNoticeFor(
  worldId: string,
  note: HeldNote,
  targets: GroupVariant[],
): Promise<Record<string, OtherNote>> {
  const languages = [...new Set(targets.map((v) => v.language).filter((l): l is string => !!l))];
  let byLanguage: Record<string, { title: string; content: string } | null> = {};
  if (languages.length > 0) {
    try {
      const res = await fetch(`${apiBase}/api/worlds/${encodeURIComponent(worldId)}/pending/translate-note`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: note.title.trim(), content: note.content.trim(), languages }),
      });
      const body = res.ok ? await res.json() as { data?: { notes?: typeof byLanguage } } : null;
      byLanguage = body?.data?.notes ?? {};
    } catch {
      byLanguage = {};
    }
  }
  return Object.fromEntries(targets.map((v) => {
    const done = v.language ? byLanguage[v.language] : null;
    return [v.worldId, done
      ? { title: done.title, content: done.content, isMajor: note.isMajor }
      : { title: "", content: "", isMajor: note.isMajor, failed: true }];
  }));
}

/**
 * The notice in the other languages, after translation: read, fix, or empty
 * a title to send that language without a notice.
 */
export function OtherLanguageNotices({
  variants,
  notes,
  onChange,
  onRetranslate,
  translating,
  disabled,
  canRetranslate = true,
}: {
  variants: GroupVariant[];
  notes: Record<string, OtherNote>;
  onChange: (worldId: string, next: OtherNote) => void;
  onRetranslate: () => void;
  translating: boolean;
  disabled?: boolean;
  /** Off while this update's own notice has no title. */
  canRetranslate?: boolean;
}) {
  const { t } = useTranslation("editor");
  const labels = versionLabels(variants);
  const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none";
  return (
    <section className="mt-5 border-t border-white/[0.06] pt-4">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{t("submitGroup.otherNotices", { defaultValue: "The notice in other languages" })}</h3>
        <button
          type="button"
          onClick={onRetranslate}
          disabled={disabled || translating || !canRetranslate}
          className="studio-dlg-ghost inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {translating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {t("submitGroup.retranslate", { defaultValue: "Translate again" })}
        </button>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        {translating || variants.some((v) => notes[v.worldId] && !notes[v.worldId]!.failed)
          ? t("submitGroup.otherNoticesHint", { defaultValue: "Translated for you. Check them, then submit. A language with an empty title gets no notice." })
          : t("submitGroup.otherNoticesHintNone", { defaultValue: "Couldn't translate it this time. Write each one yourself, or leave a title empty to send no notice." })}
      </p>
      <div className="space-y-3">
        {variants.map((v) => {
          const note = notes[v.worldId] ?? { title: "", content: "", isMajor: false };
          return (
            <div key={v.worldId} className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{labels.get(v.worldId) ?? v.name}</p>
              <input
                type="text"
                value={note.title}
                onChange={(e) => onChange(v.worldId, { ...note, title: e.target.value, failed: false })}
                aria-label={`${labels.get(v.worldId) ?? v.name} · ${t("submitUpdate.titleLabel", { defaultValue: "Title" })}`}
                maxLength={MAX_WORLD_UPDATE_TITLE}
                disabled={disabled || translating}
                className={cn(field, "font-medium")}
              />
              <textarea
                value={note.content}
                onChange={(e) => onChange(v.worldId, { ...note, content: e.target.value })}
                aria-label={`${labels.get(v.worldId) ?? v.name} · ${t("submitUpdate.contentLabel", { defaultValue: "Details (optional)" })}`}
                maxLength={MAX_WORLD_UPDATE_CONTENT}
                rows={2}
                disabled={disabled || translating}
                className={cn(field, "block resize-y leading-relaxed")}
              />
              {note.failed && !note.title.trim() && (
                <p className="text-xs text-amber-200/80">{t("submitGroup.translateFailed", { defaultValue: "Couldn't translate this one. Write a line yourself, or leave it empty to send no notice." })}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

const OUTCOME: Record<GroupSubmitOutcome, { icon: typeof Clock; tone: string; fallback: string }> = {
  submitted: { icon: Clock, tone: "text-blue-300", fallback: "Submitted for review" },
  live: { icon: CheckCircle2, tone: "text-emerald-300", fallback: "Live now" },
  in_review: { icon: Clock, tone: "text-muted-foreground", fallback: "Already in review" },
  no_changes: { icon: MinusCircle, tone: "text-muted-foreground", fallback: "No new changes" },
  not_published: { icon: MinusCircle, tone: "text-muted-foreground", fallback: "Not published yet, not submitted" },
  unpublished: { icon: EyeOff, tone: "text-foreground", fallback: "Taken down" },
  not_live: { icon: MinusCircle, tone: "text-muted-foreground", fallback: "Not live" },
  failed: { icon: AlertCircle, tone: "text-red-300", fallback: "Didn't go through. Try again." },
};

/** Checks POST /:id/status names; a failure with one of these says which. */
const ISSUE_CODES = new Set(["LANGUAGE_REQUIRED", "NAME_REQUIRED", "COVER_REQUIRED", "COVER_ART_REQUIRED", "GAME_PATH_NOT_ALLOWED", "REMIX_SOURCE_NOT_PUBLIC", "REMIX_NOT_ALLOWED"]);

/** What happened to each language after submitting them together. */
export function GroupSubmitResultList({ results, tags }: {
  results: GroupSubmitResult[];
  /** The group's language tags (useVersionTags): rows then read name, result, tag. */
  tags?: Map<string, string>;
}) {
  const { t } = useTranslation("editor");
  const issueLabel = useIssueLabel();
  const labels = versionLabels(results.map((r) => ({ worldId: r.worldId, language: r.language, variantLabel: r.variantLabel, name: r.name ?? "" })));
  return (
    <ul className="divide-y divide-white/[0.06]">
      {results.map((r) => {
        const o = OUTCOME[r.outcome] ?? OUTCOME.failed;
        const Icon = o.icon;
        return (
          <li key={r.worldId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className={cn("min-w-0 truncate text-foreground", tags && "flex-1")}>{(tags ? r.name : labels.get(r.worldId)) || r.name || "?"}</span>
            <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-xs", o.tone)}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {r.outcome === "failed" && r.code && ISSUE_CODES.has(r.code)
                ? issueLabel(r.code)
                : t(`submitGroup.outcome.${r.outcome}`, { defaultValue: o.fallback })}
            </span>
            {tags && <LanguageTag>{tags.get(r.worldId) ?? (r.language ? LANGUAGE_LABELS[r.language] ?? r.language : "")}</LanguageTag>}
          </li>
        );
      })}
    </ul>
  );
}

/** The results on their own, for a submit started from the review menu. */
export function GroupSubmitResultDialog({ results, onClose }: { results: GroupSubmitResult[]; onClose: () => void }) {
  const { t } = useTranslation("editor");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 modal-backdrop" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-group-result-title"
        className="studio-dlg relative w-full overflow-hidden rounded-t-2xl border border-border bg-card shadow-2xl animate-in fade-in zoom-in-95 duration-200 sm:mx-4 sm:max-w-sm sm:rounded-2xl"
      >
        <div className="px-5 pb-2 pt-4">
          <h2 id="submit-group-result-title" className="studio-dlg-title text-base font-semibold text-foreground">
            {t("submitGroup.resultsTitle", { defaultValue: "Submitted" })}
          </h2>
          <GroupSubmitResultList results={results} />
        </div>
        <footer className="flex justify-end border-t border-white/[0.06] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t("submitGroup.done", { defaultValue: "OK" })}
          </button>
        </footer>
      </div>
    </div>
  );
}
