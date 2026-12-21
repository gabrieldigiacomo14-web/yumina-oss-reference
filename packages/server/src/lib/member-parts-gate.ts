/**
 * Where member-only parts (lib/member-parts.ts) meet the routes: the standing that decides them for a viewer or a
 * story room, and what is done with it (a prompt's definition, a payload's schema, `api.club`, the chat's notice).
 *
 * A world with no marks costs nothing here: no read happens. With marks, the viewer's standing is read on every call
 * (a few indexed reads); a story room adds one read for its players and one standing each; marked files add one read
 * for their addresses.
 */
import { sql } from "drizzle-orm";
import type { CardClubView, ClubLockedParts, SessionClubLocks } from "@yumina/shared";
import type { GameState } from "@yumina/engine";
import { db } from "../db/index.js";
import { clubPartsActive, clubStandingFor, testStandingFor, type OpenClub } from "./club-parts.js";
import {
  NO_STANDING, OPEN_TO_ALL, blankClubLocked, cardClubView, dropClubLocked, inClosedContent, lockedOpenings, lowestStanding,
  parseClubLocked, withheldFor, withoutClubLocked, type ClubStanding, type Withheld,
} from "./member-parts.js";

/** What these checks need of a world row. */
export interface ClubLockedWorld { id: string; creatorId: string | null; clubLocked?: unknown }

export interface ClubStandingOptions {
  /** The viewer is on the card's team (creator or editor): they get everything. */
  team?: boolean;
  /** The session a prompt is built for: when it has an open story room, its players' lowest standing decides. */
  sessionId?: string | null;
  /**
   * The tier the card's team is testing at (a Studio playtest: "none" or a rank id; null: everything). Left out, it is
   * read from the session (`play_sessions.club_play_as`). Only ever lowers what a viewer who gets everything sees.
   */
  playAs?: string | null;
  now?: Date;
}

/**
 * The tier a playtest session was started at, for its own player (sessions.ts sets it, for the card's team only).
 * Null when none was asked for, and when the column is not there yet (scripts/2026-12-16-club-locked-parts.sql): the
 * team then sees everything, as before.
 */
export async function sessionPlayAs(sessionId: string, viewerId: string | null | undefined): Promise<string | null> {
  if (!viewerId) return null;
  try {
    const result = await db.execute(sql`SELECT club_play_as FROM play_sessions WHERE id = ${sessionId} AND user_id = ${viewerId}`);
    const value = (result as unknown as { rows: Array<{ club_play_as: string | null }> }).rows[0]?.club_play_as;
    return typeof value === "string" && value ? value : null;
  } catch (error) {
    console.error("[club] member-only parts: playtest tier not read:", error);
    return null;
  }
}

/** A team viewer's standing as the tier they test at, or their own when they test none. */
async function asTested(own: ClubStanding, world: ClubLockedWorld, viewerId: string | null | undefined, options: ClubStandingOptions, now: Date): Promise<ClubStanding> {
  if (!own.all) return own;
  const playAs = options.playAs !== undefined ? options.playAs : options.sessionId ? await sessionPlayAs(options.sessionId, viewerId) : null;
  return playAs ? testStandingFor(world, playAs, { now }) : own;
}

/** The players seated in an open story room on this session (none when there is no room). */
async function roomPlayers(sessionId: string): Promise<string[]> {
  const result = await db.execute(sql`
    SELECT m.user_id FROM story_rooms r JOIN story_room_members m ON m.room_id = r.id
    WHERE r.session_id = ${sessionId} AND r.status = 'open' AND m.left_at IS NULL AND m.kicked_at IS NULL`);
  return (result as unknown as { rows: Array<{ user_id: string }> }).rows.map((row) => row.user_id);
}

/**
 * The standing that decides a world's member-only parts for this viewer, or for the room their session is in (its
 * lowest player's). Everything when the world has none or clubs are off; nothing met when the check fails.
 */
export async function clubStandingOf(world: ClubLockedWorld, viewerId: string | null | undefined, options: ClubStandingOptions = {}): Promise<ClubStanding> {
  if (!parseClubLocked(world.clubLocked)) return OPEN_TO_ALL;
  const now = options.now ?? new Date();
  if (!clubPartsActive(now)) return OPEN_TO_ALL;
  try {
    const others = options.sessionId ? (await roomPlayers(options.sessionId)).filter((id) => id !== viewerId) : [];
    const [own, ...rest] = await Promise.all([
      clubStandingFor(viewerId ?? null, world, { team: options.team, now }),
      ...others.map((id) => clubStandingFor(id, world, { now })),
    ]);
    return lowestStanding([await asTested(own!, world, viewerId, options, now), ...rest]);
  } catch (error) {
    console.error("[club] member-only parts: room standing failed, locked parts stay locked:", error);
    return NO_STANDING;
  }
}

/**
 * The addresses of marked files, by asset id (a card's own files and its creator's library), so every way the card
 * names one can be taken out. A mark that is already an address names itself.
 */
export async function assetUrlsFor(locked: ClubLockedParts | null): Promise<Record<string, string[]>> {
  const ids = Object.keys(locked?.assets ?? {}).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return {};
  const out: Record<string, string[]> = {};
  try {
    const list = sql.join(ids.map((id) => sql`${id}`), sql`, `);
    const result = await db.execute(sql`
      SELECT id, url FROM assets WHERE id IN (${list})
      UNION ALL SELECT id, url FROM user_assets WHERE id IN (${list})`);
    for (const row of (result as unknown as { rows: Array<{ id: string; url: string | null }> }).rows) {
      if (row.url) (out[row.id] ??= []).push(row.url);
    }
  } catch (error) {
    // the ids alone still go: `@asset:<id>` and every address with the id in it
    console.error("[club] member-only parts: file addresses not read:", error);
  }
  return out;
}

/** The definition to build a prompt from: the shared one when nothing is locked, else a copy without the withheld parts. */
export async function clubFilterDef<D>(def: D, world: ClubLockedWorld, viewerId: string | null | undefined, options: ClubStandingOptions = {}): Promise<D> {
  const locked = parseClubLocked(world.clubLocked);
  if (!locked) return def;
  const standing = await clubStandingOf(world, viewerId, options);
  if (standing.all) return def;
  return withoutClubLocked(def, locked, standing, await assetUrlsFor(locked));
}

/** The schema to send: withheld parts left out, entries and folders kept on their own blank, for a viewer below their rank. */
export async function clubBlankSchema<S>(schema: S, world: ClubLockedWorld, viewerId: string | null | undefined, view: "play" | "edit", options: ClubStandingOptions = {}): Promise<S> {
  const locked = parseClubLocked(world.clubLocked);
  if (!locked) return schema;
  const standing = await clubStandingOf(world, viewerId, { ...options, sessionId: null });
  if (standing.all) return schema;
  return blankClubLocked(schema, locked, standing, { worldId: world.id, creatorId: world.creatorId }, view, await assetUrlsFor(locked));
}

/** The schema a copy made by someone other than the creator starts with. */
export async function clubDropForCopy<S>(schema: S, world: { clubLocked?: unknown }): Promise<S> {
  const locked = parseClubLocked(world.clubLocked);
  if (!locked) return schema;
  return dropClubLocked(schema, locked, await assetUrlsFor(locked));
}

/** `api.club` for this viewer: read whether or not the card locks anything (a card may only show things to members). */
export async function cardClubFor(world: { id: string; creatorId: string | null }, viewerId: string | null | undefined, options: { team?: boolean; playAs?: string | null; now?: Date; club?: OpenClub | null } = {}): Promise<CardClubView> {
  const now = options.now ?? new Date();
  if (!clubPartsActive(now)) return cardClubView(OPEN_TO_ALL);
  const own = await clubStandingFor(viewerId ?? null, world, { team: options.team, now, club: options.club });
  // a playtest at a tier: the card's screen sees that tier too
  return cardClubView(own.all && options.playAs ? await testStandingFor(world, options.playAs, { now }) : own);
}

/** One viewer's view of a world's marks, read once for a request that needs several things from it. */
export interface ClubLockView {
  locked: ClubLockedParts | null;
  standing: ClubStanding;
  withheld: Withheld | null;
}

export async function clubLockView(world: ClubLockedWorld, schema: unknown, viewerId: string | null | undefined, options: ClubStandingOptions = {}): Promise<ClubLockView> {
  const locked = parseClubLocked(world.clubLocked);
  if (!locked) return { locked: null, standing: OPEN_TO_ALL, withheld: null };
  const standing = await clubStandingOf(world, viewerId, options);
  return { locked, standing, withheld: standing.all ? null : withheldFor(schema, locked, standing) };
}

/**
 * What the chat is told about the parts this viewer misses (`data.clubLocks`): the openings they do not get, and
 * whether their save stands in member content they no longer have. Null when they miss nothing.
 */
export function sessionClubLocks(view: ClubLockView, def: unknown, state: Partial<GameState> | null | undefined, creatorId: string | null): SessionClubLocks | null {
  if (!view.withheld || !creatorId) return null;
  const openings = lockedOpenings(def, view.withheld, view.standing);
  const closed = inClosedContent(def, state, view.withheld);
  if (!openings.length && !closed && view.withheld.books.size === 0) return null;
  return { creatorId, closed, openings };
}

/** The AI a card's screen called is one this viewer's rank does not reach: its id and rank, or null. */
export function lockedAiCalled(view: ClubLockView, def: unknown, called: string): { id: string; rankId: string; rankName: string | null } | null {
  if (!view.withheld || view.withheld.books.size === 0) return null;
  const wanted = called.trim().toLowerCase();
  const books = [
    ...(((def as { worldbooks?: unknown[] } | null)?.worldbooks ?? []) as Array<{ id?: unknown; name?: unknown; station?: { name?: unknown } }>),
    ...(((def as { ais?: unknown[] } | null)?.ais ?? []) as Array<{ id?: unknown; name?: unknown; station?: { name?: unknown } }>),
  ];
  for (const book of books) {
    if (typeof book.id !== "string" || !view.withheld.books.has(book.id)) continue;
    const names = [book.id, book.name, book.station?.name].filter((n): n is string => typeof n === "string").map((n) => n.trim().toLowerCase());
    if (!names.includes(wanted)) continue;
    const rankId = view.withheld.books.get(book.id)!;
    return { id: book.id, rankId, rankName: view.standing.all ? null : view.standing.ranks[rankId]?.name ?? null };
  }
  return null;
}

/** The voices this viewer (or their room) does not get on this card: never spoken for them (routes/tts.ts). */
export async function clubWithheldVoices(world: ClubLockedWorld, viewerId: string | null | undefined, options: ClubStandingOptions = {}): Promise<Set<string>> {
  const locked = parseClubLocked(world.clubLocked);
  if (!locked?.voices) return new Set();
  const standing = await clubStandingOf(world, viewerId, options);
  if (standing.all) return new Set();
  // a voice mark needs nothing from the schema
  return new Set(withheldFor({}, { entries: {}, folders: {}, voices: locked.voices }, standing).voices.keys());
}
