/**
 * Parts of a card only the creator's club gets (`worlds.club_locked`, set in the publish window and next to each part
 * in the Studio): situations with everything in them, openings, entries and folders, variables, behaviours, voices,
 * uploaded files and illustration LoRAs, each marked "rank X and up". X is one of the creator's club ranks, compared
 * by price the way a club world's rank is (lib/club-access.ts). What each kind withholds: @yumina/shared club-parts.ts.
 *
 * The stored schema always holds the real thing. For a viewer below a part's rank:
 *  - prompts, behaviours and the state are built from a copy without those parts (`withoutClubLocked`), never from
 *    the shared cache. A situation goes with its members (entries, variables, behaviours, the AIs placed in it):
 *    left behind, they would fall back to the card's Core and play anyway (engine lorebook/worldbook.ts). A
 *    variable held back keeps its value in the save (WorldDefinition.heldVariables);
 *  - every payload that sends the schema leaves them out (`blankClubLocked`); a single entry or folder is sent blank
 *    with the `sealed` mark and the rank's name, so the app draws its usual lock;
 *  - a copy made by anyone but the creator leaves every marked part out (`dropClubLocked`): the copy's owner would
 *    otherwise play it for free.
 * A story room is judged by the lowest standing among its players.
 *
 * Voices, files and LoRAs are references: every string that names one is taken out of what a viewer below the rank
 * gets (a file's address inside the interface code too), so the server neither speaks, draws nor hands out the
 * address. The files themselves stay where they are: anyone who already has an address can still open it.
 *
 * Who meets what is a "standing" (lib/club-parts.ts, hosted; the open-source edition has no clubs and opens
 * everything). This file is pure: no database, no clubs.
 */
import { computeActiveWorldbookIds, type GameState, type Worldbook } from "@yumina/engine";
import { CLUB_LOCK_KINDS, MAX_CLUB_LOCKED_PARTS, MAX_CLUB_LOCK_CHANGES, type CardClubView, type ClubLockChange, type ClubLockKind, type ClubLockedOpening, type ClubLockedParts, type ClubPartCounts } from "@yumina/shared";
import { SEALED_NAME, blankEntry } from "./sealed-entries.js";

/** What one viewer (or a room) may have: everything, or the ranks their membership reaches. */
export type ClubStanding =
  | { all: true }
  | {
    all: false;
    member: boolean;
    rankId: string | null;
    rankName: string | null;
    /** The price of the rank held, in cents; -1 for none. */
    held: number;
    /** The club's ranks by id, with their price. A rank not listed is met by nobody. */
    ranks: Record<string, { name: string; price: number }>;
  };

export const OPEN_TO_ALL: ClubStanding = Object.freeze({ all: true }) as ClubStanding;
/** The standing of a viewer whose standing could not be read: no rank met (fail closed). */
export const NO_STANDING: ClubStanding = Object.freeze({ all: false, member: false, rankId: null, rankName: null, held: -1, ranks: {} }) as ClubStanding;

type Part = Record<string, unknown> & { id: string };
type Schema = Record<string, unknown>;

const ids = (value: unknown, budget: { left: number }): Record<string, string> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [id, rank] of Object.entries(value as Record<string, unknown>)) {
    if (budget.left <= 0) break;
    if (!id || id.length > 500 || typeof rank !== "string" || !rank || rank.length > 200) continue;
    out[id] = rank;
    budget.left--;
  }
  return out;
};

/** The marks as stored, or null when there are none. The first version's shape (entries and folders) reads as is. */
export function parseClubLocked(value: unknown): ClubLockedParts | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const budget = { left: MAX_CLUB_LOCKED_PARTS };
  const set: ClubLockedParts = { entries: ids(raw.entries, budget), folders: ids(raw.folders, budget) };
  let any = Object.keys(set.entries).length + Object.keys(set.folders).length > 0;
  for (const kind of CLUB_LOCK_KINDS) {
    if (kind === "entries" || kind === "folders") continue;
    const map = ids(raw[kind], budget);
    if (Object.keys(map).length) { set[kind] = map; any = true; }
  }
  return any ? set : null;
}

/** A save's changes to the marks as sent, or null when what was sent is not a list of them. */
export function parseClubLockChanges(value: unknown): ClubLockChange[] | null {
  if (!Array.isArray(value) || value.length > MAX_CLUB_LOCK_CHANGES) return null;
  const out: ClubLockChange[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const { kind, id, rankId } = item as Record<string, unknown>;
    if (typeof kind !== "string" || !(CLUB_LOCK_KINDS as readonly string[]).includes(kind)) return null;
    if (typeof id !== "string" || !id || id.length > 500 || id === "__proto__") return null;
    if (typeof rankId !== "string" || rankId.length > 200) return null;
    out.push({ kind: kind as ClubLockKind, id, rankId });
  }
  return out;
}

export function meetsRank(standing: ClubStanding, rankId: string): boolean {
  if (standing.all) return true;
  const rank = standing.ranks[rankId];
  return !!rank && standing.held >= rank.price;
}

const listOf = (schema: unknown, key: string): Part[] => {
  const list = (schema as Schema | null)?.[key];
  return Array.isArray(list) ? (list as Part[]).filter((part) => !!part && typeof part === "object" && typeof part.id === "string") : [];
};

const isOpening = (entry: Part) => entry.role === "greeting";

/**
 * Everything one set of marks reaches on this schema, each part with the rank it waits for. `meets` says which ranks
 * the viewer has (a copy's maker: none). A part reached twice (an entry with its own mark inside a marked situation)
 * waits for the first rank the viewer misses, or for its own when they miss none.
 */
export interface Withheld {
  /** Situations and AIs, with those placed in them. */
  books: Map<string, string>;
  /** Entries left out whole: in a withheld situation, or an opening. */
  entries: Map<string, string>;
  /** Entries with a mark of their own (or their folder's), outside any withheld situation: sent blank. */
  blanked: Map<string, string>;
  folders: Map<string, string>;
  /** Folders of a withheld situation: left out. */
  foldersGone: Set<string>;
  variables: Map<string, string>;
  behaviors: Map<string, string>;
  voices: Map<string, string>;
  assets: Map<string, string>;
  loras: Map<string, string>;
  /** The openings among the entries, in card order. */
  openings: string[];
}

const nothingWithheld = (): Withheld => ({
  books: new Map(), entries: new Map(), blanked: new Map(), folders: new Map(), foldersGone: new Set(), variables: new Map(),
  behaviors: new Map(), voices: new Map(), assets: new Map(), loras: new Map(), openings: [],
});

export function withheldCount(w: Withheld): number {
  return w.books.size + w.entries.size + w.blanked.size + w.folders.size + w.variables.size + w.behaviors.size + w.voices.size + w.assets.size + w.loras.size;
}

/** The AIs of a stored card (`ais`, the saved shape) and their place, beside the loaded shape's `worldbooks[].host`. */
const placeOf = (schema: unknown): Array<{ id: string; place: string | null }> => [
  ...listOf(schema, "worldbooks").map((book) => ({ id: book.id, place: typeof book.host === "string" ? book.host : null })),
  ...listOf(schema, "ais").map((ai) => ({ id: ai.id, place: typeof ai.where === "string" ? ai.where : null })),
];

/** What is withheld from a viewer who meets the ranks `meets` says. */
export function withheldBy(schema: unknown, locked: ClubLockedParts | null, meets: (rankId: string) => boolean): Withheld {
  const w = nothingWithheld();
  if (!locked || !schema || typeof schema !== "object") return w;
  const miss = (rank: string | undefined) => (rank && !meets(rank) ? rank : undefined);

  // Situations, then everything placed in a withheld one (an AI in a situation; an AI's own book by its id).
  const marks = locked.worldbooks ?? {};
  for (const id of new Set([...listOf(schema, "worldbooks").map((b) => b.id), ...listOf(schema, "ais").map((a) => a.id)])) {
    const rank = miss(marks[id]);
    if (rank) w.books.set(id, rank);
  }
  const places = placeOf(schema);
  for (let grew = true; grew;) {
    grew = false;
    for (const { id, place } of places) {
      if (place && !w.books.has(id) && w.books.has(place)) { w.books.set(id, w.books.get(place)!); grew = true; }
    }
  }
  const inBook = (part: Part) => (typeof part.worldbookId === "string" ? w.books.get(part.worldbookId) : undefined);

  for (const folder of listOf(schema, "entryFolders")) {
    if (inBook(folder)) { w.foldersGone.add(folder.id); continue; }
    const rank = miss(locked.folders[folder.id]);
    if (rank) w.folders.set(folder.id, rank);
  }
  for (const entry of listOf(schema, "entries")) {
    const book = inBook(entry);
    const own = miss(locked.entries[entry.id]);
    // an opening follows its own mark and its situation's, never a folder's
    const folder = !isOpening(entry) && typeof entry.folderId === "string" ? miss(locked.folders[entry.folderId]) : undefined;
    if (book || (isOpening(entry) && own)) {
      w.entries.set(entry.id, book ?? own!);
      if (isOpening(entry)) w.openings.push(entry.id);
    } else if (own || folder) {
      w.blanked.set(entry.id, own ?? folder!);
    }
  }
  for (const variable of listOf(schema, "variables")) {
    const rank = inBook(variable) ?? miss(locked.variables?.[variable.id]);
    if (rank) w.variables.set(variable.id, rank);
  }
  for (const behavior of [...listOf(schema, "reactions"), ...listOf(schema, "rules")]) {
    const rank = inBook(behavior) ?? miss(locked.behaviors?.[behavior.id]);
    if (rank) w.behaviors.set(behavior.id, rank);
  }
  for (const [kind, into] of [["voices", w.voices], ["assets", w.assets], ["loras", w.loras]] as const) {
    for (const [ref, rankId] of Object.entries(locked[kind] ?? {})) {
      const rank = miss(rankId);
      if (rank) into.set(ref, rank);
    }
  }
  return w;
}

/** What is withheld from this standing. */
export function withheldFor(schema: unknown, locked: ClubLockedParts | null, standing: ClubStanding): Withheld {
  if (!locked || standing.all) return nothingWithheld();
  return withheldBy(schema, locked, (rankId) => meetsRank(standing, rankId));
}

/** Everything the marks reach, whatever the viewer holds: what a copy leaves out, what the card page counts. */
export function everythingMarked(schema: unknown, locked: ClubLockedParts | null): Withheld {
  return withheldBy(schema, locked, () => false);
}

// ── References: voices, files, LoRAs ───────────────────────────────────────

/** The strings that name a withheld voice, file or LoRA. A file is named by its id and by its address. */
export interface RefTokens { exact: Set<string>; inside: string[]; loras: Set<string> }

/** `assetUrls`: the addresses of the withheld files that have one (read by the caller; this file has no database). */
export function refTokens(w: Withheld, assetUrls: Record<string, string[]> = {}): RefTokens | null {
  if (w.voices.size + w.assets.size + w.loras.size === 0) return null;
  const exact = new Set<string>();
  const inside: string[] = [];
  for (const voice of w.voices.keys()) { exact.add(voice); if (voice.length >= 16) inside.push(voice); }
  for (const asset of w.assets.keys()) {
    exact.add(asset);
    exact.add(`@asset:${asset}`);
    if (asset.length >= 12) inside.push(asset);
    for (const url of assetUrls[asset] ?? []) {
      exact.add(url);
      // the address's last part is unique to the file (a fresh id and its name); the host in front of it varies
      const tail = url.split(/[/?#]/).filter(Boolean).pop();
      if (tail && tail.length >= 12) inside.push(tail);
    }
  }
  return { exact, inside: [...new Set(inside)], loras: new Set(w.loras.keys()) };
}

// What ends an address or id inside a text: spaces, quotes, brackets.
const REF_BREAKS = /([\s"'`()[\]<>{}]+)/;

/** The text with every run between breaks that holds one of the tokens cut out. One pass over the text (no regular
 *  expression that could backtrack): split on the breaks, drop the runs that name a token, join again. */
export function cutRefs(text: string, tokens: string[]): string {
  const parts = text.split(REF_BREAKS);
  let changed = false;
  // even places are runs, odd ones the breaks between them (the split keeps them)
  for (let i = 0; i < parts.length; i += 2) {
    const run = parts[i]!;
    if (run && tokens.some((token) => run.includes(token))) { parts[i] = ""; changed = true; }
  }
  return changed ? parts.join("") : text;
}

/**
 * The value with every reference to a withheld voice, file or LoRA taken out: a string that is one becomes nothing,
 * an address inside a longer text (an entry, the interface code) is cut out, a LoRA binding goes. A new object when
 * anything went, the same one otherwise.
 */
export function scrubRefs<T>(value: T, tokens: RefTokens | null): T {
  if (!tokens) return value;
  const inside = tokens.inside.length ? tokens.inside : null;
  const GONE = Symbol("gone");
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") {
      if (tokens.exact.has(node)) return GONE;
      // a plain search first: most strings (and the long interface code) name none of them
      if (inside && node.length >= 12 && tokens.inside.some((token) => node.includes(token))) return cutRefs(node, inside);
      return node;
    }
    if (Array.isArray(node)) {
      let changed = false;
      const out: unknown[] = [];
      for (const item of node) {
        const next = walk(item);
        if (next !== item) changed = true;
        if (next !== GONE) out.push(next);
      }
      return changed ? out : node;
    }
    if (node && typeof node === "object") {
      const record = node as Record<string, unknown>;
      // an illustration LoRA binding ({ modelId, weight, trigger }) goes whole
      if (typeof record.modelId === "string" && tokens.loras.has(record.modelId)) return GONE;
      let out: Record<string, unknown> | null = null;
      for (const [key, item] of Object.entries(record)) {
        const next = walk(item);
        if (next === item) continue;
        out ??= { ...record };
        if (next === GONE) delete out[key];
        else out[key] = next;
      }
      return out ?? node;
    }
    return node;
  };
  const result = walk(value);
  return (result === GONE ? undefined : result) as T;
}

// ── What each reader gets ─────────────────────────────────────────────────

/** The schema with the withheld parts gone. `blank`: entries and folders with a mark of their own go out blank
 *  (payloads); otherwise they are left out too (prompts, copies). */
function leaveOut<S>(schema: S, w: Withheld, tokens: RefTokens | null, blank: null | { mark: (rankId: string, existing?: unknown) => Record<string, unknown>; view: "play" | "edit" }): S {
  if (withheldCount(w) === 0 || !schema || typeof schema !== "object") return schema;
  const out: Schema = { ...(schema as Schema) };
  const drop = (key: string, gone: { has(id: string): boolean }) => {
    if (Array.isArray(out[key])) out[key] = (out[key] as Part[]).filter((part) => !(part && typeof part === "object" && gone.has(part.id)));
  };
  if (w.books.size) {
    drop("worldbooks", w.books);
    if (Array.isArray(out.ais)) out.ais = (out.ais as Part[]).filter((ai) => !(ai && (w.books.has(ai.id) || (typeof ai.where === "string" && w.books.has(ai.where)))));
  }
  if (w.entries.size || w.blanked.size) {
    out.entries = listOf(schema, "entries").flatMap((entry) => {
      if (w.entries.has(entry.id)) return [];
      const rank = w.blanked.get(entry.id);
      if (!rank) return [entry];
      return blank ? [blankEntry(entry, blank.mark(rank, entry.sealed) as never, blank.view)] : [];
    });
  }
  if (w.folders.size || w.foldersGone.size) {
    out.entryFolders = listOf(schema, "entryFolders").flatMap((folder) => {
      if (w.foldersGone.has(folder.id)) return [];
      const rank = w.folders.get(folder.id);
      if (!rank) return [folder];
      return blank ? [{ ...folder, name: SEALED_NAME, sealed: blank.mark(rank, folder.sealed) }] : [];
    });
    if (!blank) {
      // an opening left in a folder that is gone stays, out of the folder
      const gone = new Set([...w.folders.keys(), ...w.foldersGone]);
      out.entries = listOf(out, "entries").map((entry) => (typeof entry.folderId === "string" && gone.has(entry.folderId) ? (({ folderId: _gone, ...rest }) => rest)(entry) as Part : entry));
    }
  }
  if (w.variables.size) drop("variables", w.variables);
  if (w.behaviors.size) { drop("reactions", w.behaviors); drop("rules", w.behaviors); }
  return scrubRefs(out as S, tokens);
}

/**
 * The definition a prompt, a behaviour run or a state is built from for this standing: the withheld parts left out,
 * and the withheld variables named in `heldVariables` so the save keeps their values. A new object when anything is
 * left out (the argument is the shared cache's entry and is never touched); the same object otherwise.
 */
export function withoutClubLocked<D>(def: D, locked: ClubLockedParts | null, standing: ClubStanding, assetUrls: Record<string, string[]> = {}): D {
  if (!locked || standing.all || !def || typeof def !== "object") return def;
  const w = withheldFor(def, locked, standing);
  if (withheldCount(w) === 0) return def;
  const out = leaveOut(def, w, refTokens(w, assetUrls), null) as Schema;
  if (w.variables.size) out.heldVariables = [...new Set([...((def as Schema).heldVariables as string[] | undefined ?? []), ...w.variables.keys()])];
  return out as D;
}

/**
 * The schema to send a viewer of this standing: the withheld parts left out; an entry or folder kept on its own goes
 * blank the way a kept entry is (lib/sealed-entries.ts), its mark naming the rank. The same object when nothing is.
 */
export function blankClubLocked<S>(schema: S, locked: ClubLockedParts | null, standing: ClubStanding, owner: { worldId: string; creatorId: string | null }, view: "play" | "edit", assetUrls: Record<string, string[]> = {}): S {
  if (!locked || standing.all || !schema || typeof schema !== "object") return schema;
  const w = withheldFor(schema, locked, standing);
  if (withheldCount(w) === 0) return schema;
  const mark = (rankId: string, existing?: unknown) => ({
    ...(existing && typeof existing === "object" ? existing as object : {}),
    by: (existing as { by?: string } | undefined)?.by ?? owner.creatorId ?? "",
    from: (existing as { from?: string } | undefined)?.from ?? owner.worldId,
    club: { rankId, rankName: standing.all ? null : standing.ranks[rankId]?.name ?? null },
  });
  return leaveOut(schema, w, refTokens(w, assetUrls), { mark, view });
}

/** The schema a copy made by anyone but the creator starts with: every marked part left out. */
export function dropClubLocked<S>(schema: S, locked: ClubLockedParts | null, assetUrls: Record<string, string[]> = {}): S {
  if (!locked || !schema || typeof schema !== "object") return schema;
  const w = everythingMarked(schema, locked);
  return leaveOut(schema, w, refTokens(w, assetUrls), null);
}

/** A story room's standing: the lowest of its players' (owner, 2026-12-15). Unknown parts stay locked. */
export function lowestStanding(list: readonly ClubStanding[]): ClubStanding {
  let lowest: ClubStanding = OPEN_TO_ALL;
  for (const standing of list) {
    if (standing.all) continue;
    if (lowest.all) { lowest = standing; continue; }
    // the one that meets less; a standing that could not be read (no ranks known) meets nothing
    const known = (s: Extract<ClubStanding, { all: false }>) => Object.keys(s.ranks).length;
    if (standing.held < lowest.held || (standing.held === lowest.held && known(standing) < known(lowest))) lowest = standing;
  }
  return lowest;
}

/** What the card's interface reads as `api.club`. */
export function cardClubView(standing: ClubStanding): CardClubView {
  if (standing.all) return { member: true, rankName: null, all: true, meets: [] };
  return {
    member: standing.member,
    rankName: standing.rankName,
    all: false,
    meets: Object.keys(standing.ranks).filter((rankId) => meetsRank(standing, rankId)),
  };
}

// ── The chat's side ──────────────────────────────────────────────────────

/** The openings this standing does not get, by name, for the chat to offer the club with. */
export function lockedOpenings(schema: unknown, w: Withheld, standing: ClubStanding): ClubLockedOpening[] {
  if (!w.openings.length) return [];
  const byId = new Map(listOf(schema, "entries").map((entry) => [entry.id, entry]));
  return w.openings.flatMap((id) => {
    const entry = byId.get(id);
    if (!entry || entry.enabled === false) return [];
    const rankId = w.entries.get(id)!;
    return [{ id, name: typeof entry.name === "string" ? entry.name : "", rankId, rankName: standing.all ? null : standing.ranks[rankId]?.name ?? null }];
  });
}

/**
 * Whether a save stands in member content its viewer does not have: its opening is withheld, or a withheld situation
 * would be on for its state. Read against the full definition (`def`), with the state as stored.
 */
export function inClosedContent(def: unknown, state: Partial<GameState> | null | undefined, w: Withheld): boolean {
  if (!state || (w.books.size === 0 && w.openings.length === 0)) return false;
  if (typeof state.activeGreetingId === "string" && w.entries.has(state.activeGreetingId)) return true;
  if (!w.books.size) return false;
  const books = listOf(def, "worldbooks") as unknown as Worldbook[];
  if (!books.length) return false;
  try {
    const active = computeActiveWorldbookIds(books, { worldId: "", variables: {}, turnCount: 0, metadata: {}, ...state } as GameState);
    return [...active].some((id) => w.books.has(id));
  } catch {
    return false;
  }
}

// ── The card page's side ──────────────────────────────────────────────────

const zeroCounts = (): ClubPartCounts => ({ routes: 0, ais: 0, openings: 0, characters: 0, entries: 0, variables: 0, behaviors: 0, voices: 0, assets: 0, loras: 0 });

/**
 * Every marked part of the card, counted by the rank it waits for and by kind (an entry inside a marked situation
 * counts with the situation's rank: the situation is what a player gets or not). `rankOrder` picks, for a part
 * reached by two marks, the dearer one.
 */
export interface MarkedAtRank {
  counts: ClubPartCounts;
  /** The names a player knows them by: openings by title, routes (situations without an AI) by name, voices by the
   *  character who speaks with them. What has no such name is only counted. */
  openings: string[];
  routes: string[];
  voices: string[];
  /** Parts with none of those names and not inside a marked route (an AI on its own, an entry, a value the story
   *  keeps, a file): what the card page counts after the names. What is inside a route goes with the route. */
  others: number;
  total: number;
}

export function countMarked(schema: unknown, locked: ClubLockedParts | null): Map<string, MarkedAtRank> {
  const out = new Map<string, MarkedAtRank>();
  if (!locked) return out;
  const w = everythingMarked(schema, locked);
  const at = (rankId: string) => {
    let row = out.get(rankId);
    if (!row) { row = { counts: zeroCounts(), openings: [], routes: [], voices: [], others: 0, total: 0 }; out.set(rankId, row); }
    return row;
  };
  const add = (rankId: string, kind: keyof ClubPartCounts) => { const row = at(rankId); row.counts[kind]++; row.total++; };
  const named = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
  const books = new Map(listOf(schema, "worldbooks").map((book) => [book.id, book]));
  const aiIds = new Set(listOf(schema, "ais").map((ai) => ai.id));
  // inside a situation that is itself marked: said with it, not counted again
  const inMarked = (part: Part | undefined) => {
    const where = part?.worldbookId ?? part?.host ?? (part as { where?: unknown } | undefined)?.where;
    return typeof where === "string" && w.books.has(where);
  };
  const other = (rankId: string, part: Part | undefined) => { if (!inMarked(part)) at(rankId).others++; };
  const ais = new Map(listOf(schema, "ais").map((ai) => [ai.id, ai]));
  for (const [id, rank] of w.books) {
    const ai = aiIds.has(id) || !!books.get(id)?.station;
    add(rank, ai ? "ais" : "routes");
    const name = ai ? null : named(books.get(id)?.name);
    if (name) at(rank).routes.push(name);
    else other(rank, books.get(id) ?? ais.get(id));
  }
  const entries = new Map(listOf(schema, "entries").map((entry) => [entry.id, entry]));
  for (const [id, rank] of [...w.entries, ...w.blanked]) {
    const entry = entries.get(id);
    if (!entry) continue;
    if (isOpening(entry)) { add(rank, "openings"); const name = named(entry.name); if (name) at(rank).openings.push(name); else other(rank, entry); }
    else { add(rank, entry.role === "character" ? "characters" : "entries"); other(rank, entry); }
  }
  // a voice is known by the character who speaks with it
  const speakers = new Map<string, string>();
  for (const entry of entries.values()) {
    const name = named(entry.name);
    if (typeof entry.voice === "string" && entry.voice && name && !speakers.has(entry.voice)) speakers.set(entry.voice, name);
  }
  for (const [voice, rank] of w.voices) {
    add(rank, "voices");
    const name = speakers.get(voice);
    if (name && !at(rank).voices.includes(name)) at(rank).voices.push(name);
    else if (!name) at(rank).others++;
  }
  const byId = new Map([...listOf(schema, "variables"), ...listOf(schema, "reactions"), ...listOf(schema, "rules")].map((part) => [part.id, part]));
  for (const [kind, map] of [["variables", w.variables], ["behaviors", w.behaviors], ["assets", w.assets], ["loras", w.loras]] as const) {
    for (const [id, rank] of map) { add(rank, kind); other(rank, byId.get(id)); }
  }
  return out;
}
