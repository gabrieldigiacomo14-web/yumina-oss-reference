/** The name a story calls the player when no persona is selected: their nickname as they typed it,
 *  or their @username when the nickname can't be used as a name. */

export interface StoryAccountNames {
  name?: string | null;
  username?: string | null;
  displayUsername?: string | null;
}

/** Nicknames that are a stand-in, not a name. A story must never call the player "User". */
const PLACEHOLDER_NAMES = new Set(["user", "player", "unknown", "null", "undefined"]);

function usableNickname(name: string | null | undefined): string | null {
  const clean = (name ?? "").replace(/\s+/g, " ").trim();
  // An email address as a nickname would be read out in the story.
  if (!clean || PLACEHOLDER_NAMES.has(clean.toLowerCase()) || /\S@\S+\.\S/.test(clean)) return null;
  return clean;
}

/** `previous` is the account name this story has used so far. A story already under way on a username that
 *  is a different word from the nickname keeps it, so the hero is not renamed halfway; one that differs
 *  only in capitals ("lavan" / "Lavan") takes the nickname's spelling. */
export function storyPlayerName(account: StoryAccountNames, previous?: unknown): string | null {
  const nickname = usableNickname(account.name);
  const handle = account.displayUsername?.toLowerCase() === account.username?.toLowerCase()
    ? account.displayUsername || account.username
    : account.username || account.displayUsername;
  if (!nickname) return handle || null;
  if (account.username && previous === account.username && nickname.toLowerCase() !== account.username.toLowerCase()) {
    return account.username;
  }
  return nickname;
}
