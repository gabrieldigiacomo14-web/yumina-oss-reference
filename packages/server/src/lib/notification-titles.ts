import { and, eq, inArray, isNull, or } from "drizzle-orm";
import type { DrizzleDB } from "../db/index.js";
import { contentTranslations, worlds } from "../db/schema.js";
import { pickViewerVariantId, type VariantRow } from "./variant-pick.js";
import { normalizeHubLanguage, type HubLanguage } from "./world-language.js";
import { worldAudienceCondition } from "./world-publication-access.js";

/**
 * Notifications keep the thread title and card name as they were when the notification was written, in the
 * language they were written in. A reader using another language saw "Yumina replied to your comment in
 * “总奖池$150,000…”" although the thread has an English title, and "Eric favorited 转生异世界…" although
 * the card has an English version. This swaps in, at read time, the thread's stored translation and the name
 * of the card's version in the reader's language. Nothing stored changes; with nothing better the text stays
 * as written.
 */

/** The card fields needed to find its version in the reader's language. */
export interface NotificationWorldRow extends VariantRow {
  name: string;
  ageRating: string;
}

export interface NotificationTitleMaps {
  /** threadId → title in the reader's language. */
  threadTitles: ReadonlyMap<string, string>;
  /** worldId named in the payload → the name of its version in the reader's language. */
  worldNames: ReadonlyMap<string, string>;
}

type Payload = Record<string, unknown>;

/** The world a notification names by `worldName`. */
export function namedWorldId(payload: Payload): string | null {
  return typeof payload.worldId === "string" && payload.worldId ? payload.worldId : null;
}

export function namedThreadId(payload: Payload): string | null {
  return typeof payload.threadId === "string" && payload.threadId && typeof payload.threadTitle === "string"
    ? payload.threadId
    : null;
}

/** The payload with its quoted titles in the reader's language, where one is known. */
export function localizePayloadTitles(payload: Payload, maps: NotificationTitleMaps): Payload {
  const threadId = namedThreadId(payload);
  const threadTitle = threadId ? maps.threadTitles.get(threadId) : undefined;
  const worldId = namedWorldId(payload);
  const worldName = worldId ? maps.worldNames.get(worldId) : undefined;
  if (!threadTitle && !worldName) return payload;
  return {
    ...payload,
    ...(threadTitle ? { threadTitle } : {}),
    ...(worldName && typeof payload.worldName === "string" ? { worldName } : {}),
    ...(worldName && typeof payload.world_name === "string" ? { world_name: worldName } : {}),
  };
}

/**
 * For each named card not in the reader's language, the name of its version in that language. A card rated for
 * everyone is never named after an adult version.
 */
export function pickWorldNames(
  named: readonly NotificationWorldRow[],
  siblings: readonly NotificationWorldRow[],
  lang: HubLanguage,
): Map<string, string> {
  const out = new Map<string, string>();
  const byId = new Map(siblings.map((row) => [row.id, row]));
  for (const original of named) {
    if (!original.languageGroupId || normalizeHubLanguage(original.language) === lang) continue;
    const candidates = siblings.filter((row) =>
      row.languageGroupId === original.languageGroupId && (original.ageRating !== "all" || row.ageRating === "all"));
    const picked = pickViewerVariantId(original, candidates, lang);
    const name = picked === original.id ? null : byId.get(picked)?.name?.trim();
    if (name) out.set(original.id, name);
  }
  return out;
}

/**
 * Two queries at most, whatever the page size. Thread translations are public text and come from `pub` (the
 * replica); sibling cards come from `own`, since the reader's own unpublished versions count too.
 */
export async function loadNotificationTitleMaps(opts: {
  own: DrizzleDB;
  pub: DrizzleDB;
  viewerId: string;
  lang: string | null | undefined;
  payloads: readonly Payload[];
  /** The named cards, already read by the caller. */
  worldsById: ReadonlyMap<string, NotificationWorldRow>;
}): Promise<NotificationTitleMaps> {
  const empty: NotificationTitleMaps = { threadTitles: new Map(), worldNames: new Map() };
  const lang = normalizeHubLanguage(opts.lang);
  if (!lang) return empty;

  const threadIds = [...new Set(opts.payloads.flatMap((p) => namedThreadId(p) ?? []))];
  const named = [...new Set(opts.payloads.flatMap((p) => (typeof p.worldName === "string" || typeof p.world_name === "string") ? namedWorldId(p) ?? [] : []))]
    .flatMap((id) => opts.worldsById.get(id) ?? [])
    .filter((row) => row.languageGroupId && normalizeHubLanguage(row.language) !== lang);
  const groupIds = [...new Set(named.map((row) => row.languageGroupId!))];

  const [threadRows, siblingRows] = await Promise.all([
    threadIds.length
      ? opts.pub
          .select({ id: contentTranslations.sourceId, title: contentTranslations.translatedTitle })
          .from(contentTranslations)
          .where(and(
            eq(contentTranslations.sourceType, "thread"),
            eq(contentTranslations.targetLang, lang),
            inArray(contentTranslations.sourceId, threadIds),
          ))
          .catch(() => [] as Array<{ id: string; title: string | null }>)
      : Promise.resolve([] as Array<{ id: string; title: string | null }>),
    groupIds.length
      ? opts.own
          .select({
            id: worlds.id,
            name: worlds.name,
            language: worlds.language,
            languageGroupId: worlds.languageGroupId,
            isPrimaryVariant: worlds.isPrimaryVariant,
            createdAt: worlds.createdAt,
            ageRating: worlds.ageRating,
          })
          .from(worlds)
          .where(and(
            inArray(worlds.languageGroupId, groupIds),
            isNull(worlds.deletedAt),
            worldAudienceCondition(worlds.creatorId, opts.viewerId),
            or(
              eq(worlds.creatorId, opts.viewerId),
              and(eq(worlds.status, "published"), eq(worlds.isPublished, true), eq(worlds.visibility, "public")),
            ),
          ))
          .catch(() => [] as NotificationWorldRow[])
      : Promise.resolve([] as NotificationWorldRow[]),
  ]);

  const threadTitles = new Map<string, string>();
  for (const row of threadRows) {
    const title = row.title?.trim();
    if (title) threadTitles.set(row.id, title);
  }
  return { threadTitles, worldNames: pickWorldNames(named, siblingRows, lang) };
}
