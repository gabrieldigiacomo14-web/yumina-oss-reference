import { and, eq, inArray } from "drizzle-orm";
import { detectLang } from "@yumina/shared";
import { db, type DrizzleDB } from "../db/index.js";
import { contentTranslations } from "../db/schema.js";
import { isSupportedLang, sourceTextHash, translateContent, type SupportedLang } from "./translate.js";

/**
 * Text that is translated when someone reads it, not when it is written: a profile's bio and its posts (主页动态),
 * a club's posts and chat lines, and a pack's comments and their replies.
 *
 * Community posts and card reviews are translated into every language the moment they are posted. These are not:
 * each is read by few people, mostly in the language it was written in, so translating every line six ways up front
 * would mostly pay for translations nobody opens, and the sweep would have to work through all the old ones too.
 * Instead the first reader in another language starts one, into their language only, in the background. The read
 * answers with what is stored, so the translation shows from their next look (a club chat's next poll brings it,
 * routes/club.ts).
 *
 * Only a translation of the text as it is now is served. A bio or a post edited since is shown as written until its
 * new translation lands. Callers hand in only what the reader may already see: a translation goes out on the same
 * read, and to the same people, as the words it translates.
 */
export type OnReadSource = "bio" | "profile_post" | "club_post" | "club_chat_line" | "bundle_review" | "bundle_review_reply";

/** ?ui=<the reader's UI language> (zh-Hant reads zh, converted on the page). Null: no translation wanted. */
export function readerLang(raw: string | undefined | null): SupportedLang | null {
  const base = (raw ?? "").toLowerCase().split("-")[0];
  return isSupportedLang(base) ? base : null;
}

export interface OnReadText {
  id: string;
  content: string;
  title?: string;
  /** Who wrote it: the translation's cost is logged against them, as on the write path. */
  authorId: string;
}

export interface OnReadResult {
  /** The language it is written in. */
  lang: SupportedLang;
  /** In the reader's language, when that is stored for the text as it is now. */
  title: string | null;
  content: string | null;
}

/** Started already by this process, and when: a page polled every few seconds starts each translation once. */
const started = new Map<string, number>();
/** After this a reader may start it again; translateOne's own backoff still decides whether it is tried. */
const START_AGAIN_MS = 10 * 60_000;

export async function translationsOnRead(
  type: OnReadSource,
  items: readonly OnReadText[],
  uiLang: SupportedLang | null,
  reader: DrizzleDB = db,
): Promise<Map<string, OnReadResult>> {
  const out = new Map<string, OnReadResult>();
  if (!uiLang) return out;
  const texts = items.filter((it) => it.content.trim() || it.title?.trim());
  for (const it of texts) out.set(it.id, { lang: detectLang(it.title ? `${it.title}\n${it.content}` : it.content), title: null, content: null });
  const foreign = texts.filter((it) => out.get(it.id)!.lang !== uiLang);
  if (foreign.length === 0) return out;

  const hashOf = new Map(foreign.map((it) => [it.id, sourceTextHash(it.content, it.title || undefined)]));
  const rows = await reader
    .select({ id: contentTranslations.sourceId, title: contentTranslations.translatedTitle, content: contentTranslations.translatedContent, hash: contentTranslations.sourceHash })
    .from(contentTranslations)
    .where(and(eq(contentTranslations.sourceType, type), eq(contentTranslations.targetLang, uiLang), inArray(contentTranslations.sourceId, [...hashOf.keys()])))
    .catch(() => [] as Array<{ id: string; title: string | null; content: string; hash: string | null }>);
  const done = new Set<string>();
  for (const row of rows) {
    if (row.hash !== hashOf.get(row.id)) continue;
    done.add(row.id);
    out.set(row.id, { ...out.get(row.id)!, title: row.title || null, content: row.content });
  }

  const now = Date.now();
  for (const it of foreign) {
    if (done.has(it.id)) continue;
    const key = `${type}:${it.id}:${uiLang}:${hashOf.get(it.id)}`;
    if (now - (started.get(key) ?? 0) < START_AGAIN_MS) continue;
    if (started.size >= 5000) started.clear();
    started.set(key, now);
    void translateContent(it.id, type, out.get(it.id)!.lang, it.content, it.authorId, it.title || undefined, [uiLang]).catch(() => {});
  }
  return out;
}
