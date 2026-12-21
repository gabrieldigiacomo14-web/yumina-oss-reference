/**
 * 给 AI 的话 the player keeps for one chat (the pin on the note field,
 * sandbox/chat/player-note-draft.ts). The composer's iframe has an opaque
 * origin, so the host stores it, like the composer draft (composer-draft.ts).
 *
 * localStorage, not sessionStorage: keeping is a choice for that chat, so it is
 * still on when the player comes back to it tomorrow or in another tab.
 */

const KEY_PREFIX = "yumina:kept-note:";
const MAX_CHARS = 500;

function keyFor(sessionId: string): string {
  return `${KEY_PREFIX}${sessionId}`;
}

function clean(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim().slice(0, MAX_CHARS).trim();
  return text || null;
}

/** The note kept for this chat, or null. */
export function loadKeptNote(sessionId: string): string | null {
  if (!sessionId) return null;
  try {
    return clean(localStorage.getItem(keyFor(sessionId)));
  } catch {
    return null;
  }
}

/** Keep `note` for this chat; null (or empty) stops keeping one. */
export function saveKeptNote(sessionId: string, note: unknown): void {
  if (!sessionId) return;
  const text = clean(note);
  try {
    if (text) localStorage.setItem(keyFor(sessionId), text);
    else localStorage.removeItem(keyFor(sessionId));
  } catch {
    // Private mode or quota: kept until the page reloads.
  }
}
