import { estimateTokens, hasEntryLinks, isAlwaysSendEntry, isLinkGatedEntry, UNPLACED_WORLDBOOK_ID } from "@yumina/engine";

/**
 * What a card sends the story AI on every turn, whatever the player types:
 * the cost a player pays before any chat history or keyword lore. Discover's
 * Light filter reads it (worlds.turn_tokens), and the Studio tool
 * analyze_token_cost reports it, so both count the same thing.
 *
 * Counted, as the prompt builder sends them (collectEntries, buildPinnedNote,
 * buildBehaviorRulesSection, buildVariableSummary):
 * - every-turn lorebook entries: switched on, marked always-send, not gated by
 *   variable conditions, a "depends" link or an interface slot, not an opening
 *   (openings seed the first message only). Character, persona, system and
 *   example entries are all entries, so they count here when every-turn.
 * - entries on the card itself (no situation), in a situation that is always on
 *   (activation "always" or "manual"), or in an unknown situation (the engine
 *   fails open). Entries in a situation that switches on by opening, condition
 *   or keyword count as the heaviest such situation: a turn spent in it sends
 *   that much more. Entries of a worker AI or not yet placed never reach the
 *   story AI.
 * - the author's pinned note.
 * - variable behavior rules and the "current game state" line of each variable
 *   the AI can read, at its default value (none when variablesToAi is not "all").
 *
 * Not counted: keyword-triggered entries, disabled entries, openings, the
 * platform's own instructions (the same for every card), chat history.
 *
 * Uses the same estimator as worlds.total_tokens (estimateWorldCopyTokens) and
 * reads the stored schema without trusting its shape.
 */
export interface WorldTurnTokenBreakdown {
  /** Every-turn entries on the card or in always-on situations. */
  coreEntryTokens: number;
  /** Every-turn entries of the heaviest situation that switches on and off. */
  situationEntryTokens: number;
  pinnedNoteTokens: number;
  behaviorRulesTokens: number;
  /** "Current game state" lines at default values. */
  stateTokens: number;
  /** Sum of the above. */
  turnTokens: number;
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v != null && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** A variable value rendered roughly as the game-state line shows it. */
function renderValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}

export function worldTurnTokenBreakdown(schema: unknown): WorldTurnTokenBreakdown {
  const world = isRec(schema) ? schema : {};
  const entries = Array.isArray(world.entries) ? world.entries.filter(isRec) : [];
  const worldbooks = Array.isArray(world.worldbooks) ? world.worldbooks.filter(isRec) : [];
  const settings = isRec(world.settings) ? world.settings : {};

  // Where an entry's situation stands: "core" (always on), "skip" (never the
  // story AI's), or the situation id (counted with the heaviest such one).
  const bookPlace = new Map<string, "core" | "skip" | string>();
  for (const wb of worldbooks) {
    const id = text(wb.id);
    if (!id) continue;
    const station = isRec(wb.station) ? wb.station : null;
    const mode = isRec(wb.activation) ? text(wb.activation.mode) : "";
    if (wb.enabled === false || station?.kind === "worker") bookPlace.set(id, "skip");
    else if (wb.host === undefined && (mode === "always" || mode === "manual" || !["conditions", "keywords", "greeting"].includes(mode))) bookPlace.set(id, "core");
    else bookPlace.set(id, id);
  }

  const uiBound = new Set<string>();
  if (Array.isArray(world.loreUiBindings)) {
    for (const b of world.loreUiBindings) if (isRec(b) && typeof b.entryId === "string") uiBound.add(b.entryId);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const linked = hasEntryLinks(entries as any) ? new Set(entries.map((e) => text(e.id))) : null;

  let coreEntryTokens = 0;
  const bySituation = new Map<string, number>();
  for (const e of entries) {
    if (e.enabled === false || e.role === "greeting") continue;
    if (!isAlwaysSendEntry({
      alwaysSend: e.alwaysSend === true,
      variableBound: e.variableBound === true,
      conditions: Array.isArray(e.conditions) ? e.conditions : [],
    })) continue;
    const id = text(e.id);
    if (uiBound.has(id)) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (linked && isLinkGatedEntry(e as any, linked)) continue;
    const bookId = text(e.worldbookId);
    if (bookId === UNPLACED_WORLDBOOK_ID) continue;
    const place = bookId ? (bookPlace.get(bookId) ?? "core") : "core";
    if (place === "skip") continue;
    const tokens = estimateTokens(text(e.content));
    if (place === "core") coreEntryTokens += tokens;
    else bySituation.set(place, (bySituation.get(place) ?? 0) + tokens);
  }
  const situationEntryTokens = Math.max(0, ...bySituation.values());

  const pinned = isRec(settings.pinnedNote) ? text(settings.pinnedNote.content) : "";
  const pinnedNoteTokens = pinned.trim() ? estimateTokens(pinned) : 0;

  let behaviorRulesTokens = 0;
  const stateLines: string[] = [];
  const showsState = (settings.variablesToAi ?? "all") === "all";
  for (const v of Array.isArray(world.variables) ? world.variables : []) {
    if (!isRec(v) || v.enabled === false || v.internal === true || v.aiAccess === "none") continue;
    behaviorRulesTokens += estimateTokens(text(v.behaviorRules) || text(v.updateHints));
    if (showsState && text(v.id)) stateLines.push(`${text(v.id)}: ${renderValue(v.defaultValue)}`);
  }
  const stateTokens = stateLines.length ? estimateTokens(stateLines.join("\n")) : 0;

  return {
    coreEntryTokens,
    situationEntryTokens,
    pinnedNoteTokens,
    behaviorRulesTokens,
    stateTokens,
    turnTokens: coreEntryTokens + situationEntryTokens + pinnedNoteTokens + behaviorRulesTokens + stateTokens,
  };
}

/**
 * worlds.turn_tokens for a stored schema. 0 means unknown (no readable
 * entries), so such a card is never Light. A readable card that truly sends
 * nothing every turn (all its lore keyword-triggered) is stored as 1.
 */
export function estimateWorldTurnTokens(schema: unknown): number {
  try {
    if (!isRec(schema) || !Array.isArray(schema.entries) || schema.entries.length === 0) return 0;
    return Math.max(1, worldTurnTokenBreakdown(schema).turnTokens);
  } catch {
    return 0;
  }
}
