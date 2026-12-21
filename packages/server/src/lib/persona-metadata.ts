/** Single source of truth for how active-persona vs logged-in-account data
 *  gets written into a session's GameState.metadata. Every message/session
 *  endpoint calls this so the resolution rule stays consistent.
 *
 *  Resolution chain (persona > nickname > username > creator default > "Player"):
 *    - persona active  → persona.name + persona.avatarUrl + persona.*
 *    - no persona      → account.name (the nickname) + account.image
 *
 *  Why the nickname and not the username: usernames are stored lowercase and most
 *  were generated at signup, so stories called people "lavan" or "anna4821". The
 *  username only stands in when the nickname can't be used (storyPlayerName).
 *  A story already under way on a username keeps it.
 *
 *  The engine's {{user}} macro + sandbox `user` API both read these keys
 *  exclusively — they don't touch `currentUser` directly — so branching
 *  persona vs account happens here in ONE place instead of being duplicated
 *  across every render path. Previous bugs happened because one call site
 *  populated personaName but not the rest, then another site populated
 *  different subsets, producing inconsistent states across session creation
 *  vs message send vs regenerate. */

import type { GameStateManager } from "@yumina/engine";
import { storyPlayerName, type PersonaEntry } from "@yumina/shared";
import type { SessionPersona } from "./session-persona.js";

/** The committed write carries everything needed to update chat identity. */
export function personaIdentityReceipt(id: string, binding: { personaLocked: boolean; sessionPersona: SessionPersona }, account: AccountLike,
  /** The save's stored identity, so the receipt names the player as the next turn will. */
  saved?: { personaActive?: unknown; personaName?: unknown } | null) {
  const state = { metadata: { ...saved } as Record<string, unknown> };
  applyPersonaMetadataToState(state, binding.sessionPersona.persona, account);
  return { id, ...binding, state };
}

export interface ActivePersonaLike {
  name: string;
  avatarUrl?: string | null;
  appearance?: string | null;
  personality?: string | null;
  backstory?: string | null;
  entries?: PersonaEntry[];
}

export interface AccountLike {
  /** The user's @handle — stands in when the nickname can't be used as a name. */
  username?: string | null;
  /** The @handle with the capitals it was typed with. */
  displayUsername?: string | null;
  /** The nickname: what {{user}} says when no persona is selected. */
  name?: string | null;
  image?: string | null;
}

/** Write the full persona metadata block. `persona` null = no active persona,
 *  in which case {{user}} is the account's nickname (or username). */
export function applyPersonaMetadata(
  stateManager: Pick<GameStateManager, "setMetadata"> & Partial<Pick<GameStateManager, "getMetadata">>,
  persona: ActivePersonaLike | null | undefined,
  account: AccountLike,
): void {
  if (persona) {
    stateManager.setMetadata("personaActive", true);
    stateManager.setMetadata("personaName", persona.name);
    stateManager.setMetadata("personaImage", persona.avatarUrl ?? "");
    stateManager.setMetadata("personaAppearance", persona.appearance ?? "");
    stateManager.setMetadata("personaPersonality", persona.personality ?? "");
    stateManager.setMetadata("personaBackstory", persona.backstory ?? "");
    stateManager.setMetadata("personaEntries", persona.entries ?? []);
    return;
  }

  // No active persona — the account's nickname, else its username (else the engine
  // falls through to world.settings.playerName, then "Player").
  const previous = stateManager.getMetadata?.("personaActive") === true ? undefined : stateManager.getMetadata?.("personaName");
  const fallbackName = storyPlayerName(account, previous);
  stateManager.setMetadata("personaActive", false);
  stateManager.setMetadata("personaName", fallbackName ?? undefined);
  stateManager.setMetadata("personaImage", account.image ?? undefined);
  // Explicitly clear persisted fields from a formerly active persona. Persona
  // macros also gate on personaActive, so disabling personas cannot leak stale
  // details into later prompts while {{user}} still resolves to the account.
  stateManager.setMetadata("personaAppearance", "");
  stateManager.setMetadata("personaPersonality", "");
  stateManager.setMetadata("personaBackstory", "");
  stateManager.setMetadata("personaEntries", []);
}

/** Overlay only identity fields, leaving all gameplay state intact. */
export function applyPersonaMetadataToState(
  state: { metadata?: Record<string, unknown> },
  persona: ActivePersonaLike | null,
  account: AccountLike,
): void {
  const metadata = state.metadata ??= {};
  applyPersonaMetadata({ getMetadata: (key) => metadata[key], setMetadata: (key, value) => { metadata[key] = value; } }, persona, account);
}

/** Identity is prompt configuration, not evidence of events in this chat.
 * Greeting/rewind snapshots can contain a formerly selected persona. Remove
 * that block before summarization (and before truncation), without rewriting
 * stored snapshots or substituting live state into a lagged memory window. */
export function omitPersonaMetadata(state: unknown): unknown {
  if (!state || typeof state !== "object" || Array.isArray(state)) return state;
  const record = state as Record<string, unknown>;
  if (!record.metadata || typeof record.metadata !== "object" || Array.isArray(record.metadata)) return state;
  const metadata = { ...record.metadata } as Record<string, unknown>;
  for (const key of [
    "personaActive", "personaName", "personaImage", "personaAppearance",
    "personaPersonality", "personaBackstory", "personaEntries",
  ]) delete metadata[key];
  return { ...record, metadata };
}

/** Summary inputs additionally discard old transcript mirrors; edited raw
 * messages are authoritative. Stored snapshots and creator variables survive. */
export function omitSummaryMetadata(state: unknown): unknown {
  const clean = omitPersonaMetadata(state);
  if (!clean || typeof clean !== "object" || Array.isArray(clean)) return clean;
  const record = clean as Record<string, unknown>;
  if (!record.metadata || typeof record.metadata !== "object" || Array.isArray(record.metadata)) return clean;
  const metadata = { ...record.metadata } as Record<string, unknown>;
  for (const key of ["lastMessage", "lastCharMessage", "lastUserMessage", "lastUserMessageAt", "model"]) delete metadata[key];
  return { ...record, metadata };
}
