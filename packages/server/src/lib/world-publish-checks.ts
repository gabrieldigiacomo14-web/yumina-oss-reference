/**
 * What stops a card version from entering review: the checks POST /:id/status
 * runs on every version it submits, one version at a time. The publish dialog
 * reads the same answer for the card's other languages before offering them.
 */
import { eq, sql } from "drizzle-orm";
import { foreignGamePath, getDiscoverCoverArtIssues, hasPublishableCover, isDefaultWorldName } from "@yumina/shared";
import { db } from "../db/index.js";
import { worlds } from "../db/schema.js";
import { REMIX_PUBLISH_MESSAGES, remixPublishBlock } from "./remix-publish.js";

export interface PublishCheckRow {
  id: string;
  name: string;
  language: string | null;
  thumbnailUrl: string | null;
  sourceWorldId: string | null;
  landscapeCoverUrl?: string | null;
  coverCrop?: unknown;
  landscapeCoverCrop?: unknown;
}

export interface PublishBlock {
  status: 400 | 403;
  body: {
    error: string;
    code: string;
    artworkFailures?: Array<{ worldId: string; name: string; language: string | null; missing: string[] }>;
  };
}

/** Statuses a creator may send to review from. */
export const SUBMITTABLE_STATUSES = new Set(["draft", "unpublished", "rejected"]);

/**
 * The first reason this version can't enter review, in the order the single
 * submit has always checked them; null when it can. `discoverEnabled`: whether
 * the creator publishes under the portrait-and-landscape artwork rule.
 */
export async function publishBlock(row: PublishCheckRow, creatorId: string, discoverEnabled: boolean): Promise<PublishBlock | null> {
  // Discover filters by language; a card without one would leak into every list.
  if (!row.language || row.language.trim() === "") {
    return { status: 400, body: {
      error: "World is missing a language. Set the primary language in the editor before submitting for review.",
      code: "LANGUAGE_REQUIRED",
    } };
  }

  // A copy of someone else's card goes out as a remix, credited to the
  // original on its page, while that original is on Discover and still lets
  // others edit (lib/remix-publish.ts).
  if (row.sourceWorldId) {
    const [source] = await db
      .select({ creatorId: worlds.creatorId, status: worlds.status, isPublished: worlds.isPublished, allowEdit: worlds.allowEdit })
      .from(worlds)
      .where(eq(worlds.id, row.sourceWorldId))
      .limit(1);
    const blocked = remixPublishBlock(source ?? null, creatorId);
    if (blocked) return { status: 403, body: { error: REMIX_PUBLISH_MESSAGES[blocked], code: blocked } };
  }

  // A card's game page opens in a first-party frame with the player's
  // session. Review reads the story, not this field, so a card naming any
  // page but one of ours is stopped here, before it can reach review at all.
  const [gameRow] = await db
    .select({ path: sql<string | null>`${worlds.schema}->'game'->>'path'` })
    .from(worlds)
    .where(eq(worlds.id, row.id))
    .limit(1);
  if (foreignGamePath({ game: { path: gameRow?.path } })) {
    return { status: 400, body: {
      error: "This card's game page is not one the platform provides, so it cannot be published. Remove the game page setting, or upload the game as a web game instead.",
      code: "GAME_PATH_NOT_ALLOWED",
    } };
  }

  // The default placeholder name ("未命名" / "Untitled", numbered or not) can't go live.
  if (isDefaultWorldName(row.name)) {
    return { status: 400, body: {
      error: "Give your card a name before publishing — the default name can't be used. Rename it in the editor, then submit again.",
      code: "NAME_REQUIRED",
    } };
  }

  // Every card entering review must carry a cover (rule since 2026-09-05).
  if (!hasPublishableCover(row.thumbnailUrl)) {
    return { status: 400, body: {
      error: "Add a cover image before publishing — every published card needs one. Upload it in the editor's Overview section, then submit again.",
      code: "COVER_REQUIRED",
      artworkFailures: [{ worldId: row.id, name: row.name, language: row.language, missing: ["portraitImage"] }],
    } };
  }

  if (discoverEnabled) {
    const missing = getDiscoverCoverArtIssues(row);
    if (missing.length > 0) {
      return { status: 400, body: {
        error: "Set up portrait (2:3) and landscape (16:9) artwork in Overview and confirm both crops before publishing.",
        code: "COVER_ART_REQUIRED",
        artworkFailures: [{ worldId: row.id, name: row.name, language: row.language, missing }],
      } };
    }
  }

  return null;
}
