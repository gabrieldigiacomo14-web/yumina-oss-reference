/**
 * A card made on the create page is saved the moment the canvas opens: the
 * assistant, uploads and sharing all need its id. Left without a single edit,
 * it used to stay in the library as one more "Untitled World".
 *
 * This remembers the card made just now and whether anything was done to it,
 * so the Studio can take an untouched one back out as its creator leaves. It
 * goes the way any deleted card goes: 48 hours in Recently deleted.
 *
 * Every doubt keeps the card. The mark lives in memory, so after a reload
 * nothing is remembered; closing the tab asks nobody; and moving blocks around
 * is the only thing that does not count as touching it.
 */

let fresh: { worldId: string; touched: boolean } | null = null;

/** A card made just now on the create page, saved and about to open. */
export function watchNewCard(worldId: string): void {
  fresh = { worldId, touched: false };
}

/** Something was done to this card that an edit flag does not show: a message
 *  to the assistant, a save from somewhere else, a test session. */
export function touchNewCard(worldId: string | null | undefined): void {
  if (fresh && fresh.worldId === worldId) fresh.touched = true;
}

interface EditorSignals {
  serverWorldId: string | null;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  worldIsPublished: boolean;
}

/** Call on every change of the editor: an unsaved edit is gone from the flags
 *  once it is saved, so it is noted while it shows. */
export function noteNewCardEdits(s: Pick<EditorSignals, "serverWorldId" | "isDirty">): void {
  if (fresh && s.isDirty && s.serverWorldId === fresh.worldId) fresh.touched = true;
}

/**
 * Whether the card being left is the one made just now with nothing done to
 * it. Asked once: the mark is gone afterwards either way. Words on a sticky
 * note are a step Ctrl+Z takes back, so the undo history speaks for them.
 */
export function takeUntouchedNewCard(worldId: string, s: EditorSignals): boolean {
  const watched = fresh;
  if (!watched || watched.worldId !== worldId) return false;
  fresh = null;
  return !watched.touched && s.serverWorldId === worldId && !s.isDirty && !s.canUndo && !s.canRedo && !s.worldIsPublished;
}
