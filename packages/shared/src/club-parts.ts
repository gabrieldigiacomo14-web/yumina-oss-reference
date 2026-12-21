/**
 * Parts of a card only a club's members get. The creator marks a part "rank X and up"; X is one of their club's
 * ranks, compared by price the way club worlds are. Stored on the world row (`worlds.club_locked`), never inside the
 * schema, so a copy or an export never carries the marks.
 * Server: lib/member-parts.ts (what is locked and for whom) and lib/club-parts.ts (the viewer's standing).
 *
 * What each kind withholds from a viewer below its rank:
 *  - `worldbooks`: a situation (or an AI, which is a situation with a station) and everything in it: its entries,
 *    folders, variables, behaviours, and the AIs placed in it;
 *  - `entries`: one lorebook entry; an opening (a greeting entry) is left out of the session's openings;
 *  - `folders`: every entry in the folder (openings excepted);
 *  - `variables`: the whole variable, its value included (kept in the save, back once the rank is met);
 *  - `behaviors`: a behaviour (reaction) or a legacy rule: not run, not sent;
 *  - `voices`: a voice id (fish.audio reference): not spoken, not sent;
 *  - `assets`: an uploaded file, by asset id: every reference to it is left out of what is sent;
 *  - `loras`: an illustration LoRA, by model id: not used to draw.
 * Every map is "id -> rank id". The first two keys are the first version's and always present.
 */
export interface ClubLockedParts {
  entries: Record<string, string>;
  folders: Record<string, string>;
  worldbooks?: Record<string, string>;
  variables?: Record<string, string>;
  behaviors?: Record<string, string>;
  voices?: Record<string, string>;
  assets?: Record<string, string>;
  loras?: Record<string, string>;
}

/** Every kind of part a creator can keep for members, in the order the publish window lists them. */
export const CLUB_LOCK_KINDS = ["worldbooks", "entries", "folders", "variables", "behaviors", "voices", "assets", "loras"] as const;
export type ClubLockKind = (typeof CLUB_LOCK_KINDS)[number];

/** Most marks one card may carry: the same ceiling as the parts an author keeps. */
export const MAX_CLUB_LOCKED_PARTS = 2000;

/**
 * What the card's interface may read about the player and the creator's club (`api.club` in the sandbox). Sent by
 * the server with the session, read-only, never a variable. `all`: the viewer gets every part (the card's team, an
 * install without clubs), so every rank counts as met.
 */
export interface CardClubView {
  member: boolean;
  /** The rank the member holds, null for none. */
  rankName: string | null;
  all: boolean;
  /** Ranks of the club this viewer meets. */
  meets: string[];
}

/** An opening the viewer does not get, as the chat names it (its name only). */
export interface ClubLockedOpening {
  id: string;
  name: string;
  rankId: string;
  rankName: string | null;
}

/**
 * Sent with a session (`data.clubLocks`) when the card keeps parts for members and this viewer misses some.
 * `closed`: the save sits in member content the viewer no longer has (an ended membership, a room with a
 * non-member): the chat says so once. `openings`: the openings they do not get, so the chat can offer the club.
 */
export interface SessionClubLocks {
  creatorId: string;
  closed: boolean;
  openings: ClubLockedOpening[];
}

/** How many parts of each kind one rank opens, as a card page counts them. */
export interface ClubPartCounts {
  /** Situations that are a route or a system (no AI of their own). */
  routes: number;
  /** AIs (situations with a station). */
  ais: number;
  openings: number;
  /** Character entries. */
  characters: number;
  /** Every other entry. */
  entries: number;
  variables: number;
  behaviors: number;
  voices: number;
  assets: number;
  loras: number;
}

/** A card's member-only parts as its page shows them: what waits at each rank, and whether the viewer has it. */
export interface ClubPartsSummary {
  clubId: string;
  club: string;
  creatorId: string;
  parts: Array<{
    rankId: string;
    rankName: string;
    price: number;
    tone: number;
    /** Everything at this rank, every kind together. */
    count: number;
    counts: ClubPartCounts;
    /** The names of the openings this rank opens (for the opening picker and the card page). */
    openings: string[];
    /** The routes it opens (situations without an AI of their own), by name. */
    routes: string[];
    /** The characters whose own voice it opens, by name. */
    voices: string[];
    /** Parts with no such name, outside a route it opens (an AI, lore, a value the story keeps): only counted. */
    others: number;
    open: boolean;
  }>;
}

/** One part's mark, changed: `rankId` is the rank it is kept for from now on, "" when it is for everyone again. */
export interface ClubLockChange {
  kind: ClubLockKind;
  id: string;
  rankId: string;
}

/** Most changes one save may carry: every mark taken off and as many put on. */
export const MAX_CLUB_LOCK_CHANGES = MAX_CLUB_LOCKED_PARTS * 2;

/** The number of marks in a set, every kind together. */
export function clubLockedCount(parts: ClubLockedParts | null | undefined): number {
  if (!parts) return 0;
  let n = 0;
  for (const kind of CLUB_LOCK_KINDS) n += Object.keys(parts[kind] ?? {}).length;
  return n;
}

/** The rank a part is marked with, or "" when it is open to everyone. */
export function clubLockOf(parts: ClubLockedParts | null | undefined, kind: ClubLockKind, id: string): string {
  return parts?.[kind]?.[id] ?? "";
}

/** The same set with one part's mark changed ("" opens it to everyone). Returns null when nothing is marked any more. */
export function withClubLock(parts: ClubLockedParts | null | undefined, kind: ClubLockKind, id: string, rankId: string): ClubLockedParts | null {
  const next: ClubLockedParts = { entries: { ...(parts?.entries ?? {}) }, folders: { ...(parts?.folders ?? {}) } };
  for (const other of CLUB_LOCK_KINDS) if (other !== "entries" && other !== "folders" && parts?.[other]) next[other] = { ...parts[other] };
  const map = { ...(next[kind] ?? {}) };
  if (rankId) map[id] = rankId;
  else delete map[id];
  next[kind] = map;
  for (const other of CLUB_LOCK_KINDS) if (other !== "entries" && other !== "folders" && next[other] && Object.keys(next[other]!).length === 0) delete next[other];
  return clubLockedCount(next) ? next : null;
}

/** What changed between two sets: one change for each part whose mark differs, and nothing for the rest. */
export function clubLockChanges(before: ClubLockedParts | null | undefined, after: ClubLockedParts | null | undefined): ClubLockChange[] {
  const out: ClubLockChange[] = [];
  for (const kind of CLUB_LOCK_KINDS) {
    const was = before?.[kind] ?? {};
    const now = after?.[kind] ?? {};
    for (const [id, rankId] of Object.entries(now)) if (rankId && was[id] !== rankId) out.push({ kind, id, rankId });
    for (const id of Object.keys(was)) if (!now[id]) out.push({ kind, id, rankId: "" });
  }
  return out;
}

/** The same set with some marks changed, in order; every other mark stays. Null when nothing is marked any more. */
export function withClubLockChanges(parts: ClubLockedParts | null | undefined, changes: readonly ClubLockChange[]): ClubLockedParts | null {
  const next: ClubLockedParts = { entries: { ...(parts?.entries ?? {}) }, folders: { ...(parts?.folders ?? {}) } };
  for (const kind of CLUB_LOCK_KINDS) if (kind !== "entries" && kind !== "folders" && parts?.[kind]) next[kind] = { ...parts[kind] };
  for (const change of changes) {
    const map = (next[change.kind] ??= {});
    if (change.rankId) map[change.id] = change.rankId;
    else delete map[change.id];
  }
  for (const kind of CLUB_LOCK_KINDS) if (kind !== "entries" && kind !== "folders" && next[kind] && Object.keys(next[kind]!).length === 0) delete next[kind];
  return clubLockedCount(next) ? next : null;
}
