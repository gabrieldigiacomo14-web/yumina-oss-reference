/**
 * 给 AI 的话 the player has open in the composer, shared by every way a turn
 * leaves the sandbox.
 *
 * The field lives in the composer, but a turn can start from many places: the
 * send button, a choice chip, a choice button in a reply, a card's own
 * interface (api.sendMessage), voice auto-send, continue, regenerate / a new
 * swipe, re-answering an edited line. Each of those used to go out without the
 * note while the field still showed it, so the player believed the AI had it.
 * Now the sandbox API takes the open note on every one of them (sandbox-context
 * buildAPI), so whichever path sends the turn, the note rides along once and the
 * field closes, the same lifecycle the send button always had: one turn, then
 * gone; put back if that turn fails.
 *
 * A regenerate with no open note sends none, and the server re-reads the note
 * stored with the turn (server lib/player-note.ts), so a swipe follows the same
 * direction. With a note open, that note replaces it.
 *
 * Kept (the pin on the field, Soleria on Discord: "a toggle to have the note
 * for AI constantly on"): the note stays open after a send and goes with every
 * turn, by every path above, until the player removes it or un-keeps it. The
 * host stores it per chat (src/lib/kept-note.ts) and puts it back after a
 * reload; this module reports each change the player makes to it
 * (setKeptNoteReporter) and never reports the silent close when the composer
 * goes away, so leaving the chat does not forget it.
 */
import { useEffect, useSyncExternalStore } from "react";

export const MAX_PLAYER_NOTE_CHARS = 500;

/** null = the field is closed. */
let draft: string | null = null;
/** The open note stays for every turn. */
let kept = false;
/** Taken by the last send; put back if that send fails. */
let inFlight: string | null = null;
/** Composers showing the field. */
let fields = 0;
const listeners = new Set<() => void>();
const emit = () => { for (const fn of listeners) fn(); };
/** Tells the host what to keep for this chat: the note, or null for nothing. */
let reportKept: (note: string | null) => void = () => {};
/** What the host keeps for this chat, so a composer that comes back shows it. */
let stored: string | null = null;
const keep = (note: string | null) => {
  stored = note;
  reportKept(note);
};

export function setKeptNoteReporter(fn: (note: string | null) => void): void {
  reportKept = fn;
}

export function getNoteDraft(): string | null {
  return draft;
}

export function isNoteKept(): boolean {
  return kept;
}

export function setNoteDraft(next: string | null | ((current: string | null) => string | null)): void {
  const value = typeof next === "function" ? next(draft) : next;
  if (value === draft) return;
  draft = value;
  if (kept) {
    // Removing a kept note ends keeping it; typing in it keeps the new words.
    if (value === null) kept = false;
    keep(kept ? cleanNote(value) ?? null : null);
  }
  emit();
}

/** The pin on the field. Keeping opens the field if it was closed. */
export function setNoteKept(on: boolean): void {
  if (on === kept) return;
  kept = on;
  if (on && draft === null) draft = "";
  keep(on ? cleanNote(draft) ?? null : null);
  emit();
}

/** The host's stored note for this chat (null: none). Not reported back. */
export function restoreKeptNote(note: string | null): void {
  stored = (note === null ? undefined : cleanNote(note)) ?? null;
  // No composer showing: the next one to open picks it up (useNoteDraft).
  if (fields === 0) return;
  if (!stored) {
    if (!kept) return;
    kept = false;
    draft = null;
  } else {
    if (kept && draft === stored) return;
    kept = true;
    draft = stored;
  }
  emit();
}

export function subscribeNoteDraft(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * The composer's field: [text or null when closed, setter]. The note closes
 * when the last composer showing it goes away, as it did when it was the
 * composer's own state.
 */
export function useNoteDraft(): [string | null, typeof setNoteDraft] {
  const value = useSyncExternalStore(subscribeNoteDraft, getNoteDraft, getNoteDraft);
  useEffect(() => {
    // A kept note is back whenever a composer is.
    if (++fields === 1 && stored && draft === null) {
      draft = stored;
      kept = true;
      emit();
    }
    return () => {
      if (--fields > 0) return;
      // Closed without telling the host: a kept note stays stored for this chat.
      if (draft === null && !kept) return;
      draft = null;
      kept = false;
      emit();
    };
  }, []);
  return [value, setNoteDraft];
}

export function useNoteKept(): boolean {
  return useSyncExternalStore(subscribeNoteDraft, isNoteKept, isNoteKept);
}

/** A note as the server will take it, or undefined. */
export function cleanNote(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const text = raw.trim().slice(0, MAX_PLAYER_NOTE_CHARS).trim();
  return text || undefined;
}

/**
 * The note a turn goes out with: the player's open note (taken: the field
 * closes, and it is kept until the send settles; a kept note stays open),
 * joined with any note the caller passed itself (a card's `options.note`).
 * `take: false` when the send will not go through anyway (streaming,
 * read-only, a story room), so the open note stays where it is.
 */
export function takeTurnNote(explicit?: unknown, take = true): string | undefined {
  const own = cleanNote(explicit);
  if (!take) return own;
  const open = cleanNote(draft);
  // A kept note is still in the field if the send fails: nothing to put back.
  inFlight = kept ? null : open ?? null;
  // An empty field the player only just opened stays open.
  if (open && !kept) {
    draft = null;
    emit();
  }
  if (!open) return own;
  if (!own || own === open) return open;
  return cleanNote(`${open}\n\n${own}`);
}

/** The send that took the note failed: reopen the field with it, never over a note typed since. */
export function restoreTurnNote(): void {
  if (inFlight === null) return;
  const note = inFlight;
  inFlight = null;
  if (draft === null || !draft.trim()) {
    draft = note;
    emit();
  }
}

/** The send went through: forget what it took. */
export function settleTurnNote(): void {
  inFlight = null;
}

/** Tests only. */
export function __resetNoteDraft(): void {
  draft = null;
  kept = false;
  inFlight = null;
  fields = 0;
  listeners.clear();
  reportKept = () => {};
  stored = null;
}

/**
 * What saving an edit to `messageId` asks the AI for (world-renderer runs it,
 * the sandbox reads it to know whether the edit sends a turn): a rewritten
 * player line owes a new answer; editing an AI reply never re-rolls anything.
 */
export function editReplyAction(
  messages: ReadonlyArray<{ id?: unknown; role?: unknown }> | null | undefined,
  messageId: string,
): { kind: "regenerate"; replyId: string } | { kind: "continue" } | null {
  const list = messages ?? [];
  const last = list[list.length - 1];
  const secondToLast = list[list.length - 2];
  if (last?.role === "assistant" && typeof last.id === "string" && secondToLast?.id === messageId && secondToLast.role === "user") {
    return { kind: "regenerate", replyId: last.id };
  }
  if (last?.id === messageId && last.role === "user") return { kind: "continue" };
  return null;
}
