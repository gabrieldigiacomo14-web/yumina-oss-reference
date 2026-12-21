---
name: tsx-social
description: Use when a card's own interface keeps data for or across players: a leaderboard or high-score board (排行榜, fastest times, streaks; api.leaderboard), a gallery where players share what they make in the card (tanks, levels, decks, builds; api.works), an X-style social simulator with posts, DMs and channels (api.social), or a player's own image gallery saved with the run (api.media).
---

# Skill: Player data in a card's own interface

Everything here is on `useYumina()` in a card's TSX (tsx skill). Leaderboards and works answer a guest `{ ok: false, reason: "sign-in" }`: keep the game playable and show a short sign-in hint, not an error.

## Leaderboards (`api.leaderboard`)

The card names a board, submits scores and reads slices; the platform keeps each signed-in player's best per board and ranks them. Every language version of the card shares the boards. Use it for any game with a score, a time or a streak, and show the board where the run ends and on the title screen.

```tsx
const r = await api.leaderboard.submit("High score", score, { details: { ship: "falcon" } });
if (r.ok) setResult({ best: r.best, rank: r.rank, total: r.total, improved: r.improved });
const board = await api.leaderboard.get("High score", { range: "top", limit: 10 });   // or "around" / "friends"
if (board.ok) setRows(board.entries);          // [{ rank, playerId, name, image, score, details, me }]; board.me = { rank, score, playerId } | null
// board.canModerate: the viewer is the card's creator or an editor. Then:
await api.leaderboard.remove("High score", row.playerId);   // delete one row (a cheated score)
await api.leaderboard.reset("High score");                  // empty the board
await api.leaderboard.submit("Fastest run", seconds, { order: "asc" });               // lower is better; the first score sets the order
```

There is no platform widget: draw the board in the card's own palette, type and mood (a neon arcade table, a parchment roll of honour, a chalkboard), never a plain grey table. A good board has:
- the result where the run ends: this score, "new record" when `improved`, and `#rank / total`;
- tabs for `top` / `around` / `friends`, the player's row highlighted (`me`), and a line from `board.me` when the player is off the page;
- accents for the top three, avatars from `image` (initial-letter fallback), and `details` as a small note beside the score (character, level, taps per second);
- loading, empty ("be the first") and guest states (reading also needs sign-in).

Tell players apart by `playerId` (stable per player on this card, never an account id; the same id as their seat at the card's rules tables), not by name. Offer remove/reset controls only when `board.canModerate`. Before the card is published its boards are separate test boards for its creator, editors and testers.

Submit once per finished run, never per frame or per point. Board names 1–40 characters, at most 20 boards per card, 30 submits a minute per player, `details` ≤ 500 characters of JSON, `limit` ≤ 50 (default 10). Scores are computed by the card, so never tie rewards to rank. The Studio canvas preview returns a sample board for checking the layout; real rows appear in play.

## Player creations (`api.works`)

A card's own gallery of what players make inside it: a tank, a level, a deck, a build. The player makes it in the card's editor and shares it; others browse, like, use and remix it. The card names a `kind` and decides what a work is; the platform keeps the works, likes, makers and removal. Every language version shares the gallery; an unpublished card keeps a separate test gallery.

```tsx
const saved = await api.works.save("tank", { name: "Flanker", data: { code }, meta: { color: "#e44", model: "Claude" } });   // new; pass saved.work.id as 3rd arg to update your own
const page = await api.works.list("tank", { sort: "top", limit: 24 });   // or "new"; { mine: true } for the player's own; offset for the next page
if (page.ok) setWorks(page.works);   // [{ id, name, meta, author: { name, image }, likes, liked, mine, createdAt }], page.more, page.canModerate
const one = await api.works.get("tank", id);   // one.work.data: the work itself (data is not in lists)
await api.works.like("tank", id, true);        // { liked, likes }
await api.works.remove("tank", id);            // its maker, or the card's creator/editors (canModerate)
await api.works.report("tank", id, "spam");    // reports from a few people hide it until the card's team decides
```

Limits: `data` any JSON up to 64 KB, `meta` up to 1,000 characters of JSON (put what the list shows there: a colour, a short description, a thumbnail URL), names 1 to 60 characters, 30 works per person per kind, 10 saves a minute, `limit` ≤ 50. Draw the gallery in the card's own style, with sort tabs (top / new / mine), like buttons, the maker's name, and remove for `mine` or `canModerate`.

Show and use other players' data (numbers, layouts, text) freely, but if a work carries code (a bot's brain, a script), never run it on the card's page with `new Function` or `eval`: it would run as the player and could use `api` in their name. Run it in a Worker made from a Blob (no `api`, no page) and talk to it with messages: send the state it needs, take back its answer, and time it out if it hangs.

## Persistent social simulators (`api.social`)

For an X-style simulator with public posts, DMs and channels (single-player fiction, no real accounts or multiplayer). Do not route public posts and every DM through the same `api.messages` array, or treat React state / browser storage as a cloud save. It needs a play session the player owns.

Configure it in a JSON variable with **id** `social-config`, `aiAccess: "none"`, and `defaultValue: { profiles: [{ id, name, handle, avatar, loreEntryId }], replyCounts: { publicPost: 10, privateMessage: "all", channel: "all", timeline: 3 } }`: 1–50 members with unique ids, each with an existing lore entry id and an `@asset:` avatar. Each count is a positive integer or `"all"` (all selected or conversation members), capped by the members who can reply; omitted, post/DM/channel counts are 6 and timeline 3, and a reply (`parentId`) gets one answer, from the post's author when that is a character. The configuration is read from the variable's default value, not from session variables; new actions use the current one, queued jobs keep their members.

- `await api.social.get()` → `{ state, profiles, replyCounts }`. Show the count before sending: more members take longer and cost more model use.
- `await api.social.action({ id: crypto.randomUUID(), type, ...payload })` → `{ state }` once saved. Reuse the same action id on retry.
- Actions: `setup(members)`, `post(text, parentId?)` (≤280 characters), `like(postId, value)`, `repost(postId, value)`, `follow(profileId, value)`, `conversation(name, members, channel)`, `members(conversationId, members)`, `message(conversationId, text)` (≤2000 characters), `read`, `refresh`.
- Posts have `authorId`, `parentId`, `likes`, `reposts` and `createdAt`. Conversations have `members`, `channel` and their own `messages`. Notifications reference a post or conversation; render the real events.
- A post, message or refresh queues a job in `state.jobs`. Run it with `await api.social.generate({ jobId, attempt: crypto.randomUUID(), model: api.selectedModel })`, which returns `{ state }` after at most six members; show `(job.completedCount ?? 0) / job.members.length`. If the job comes back `queued` with more progress, call again with the **same** attempt once that request settles, until done (polling `get()` also resumes queued jobs). Never overlap requests for one job or loop on unchanged state. After a dropped connection, retry with the **same** attempt. An error, or a job running for over four minutes, is retried only when the player asks, with a new attempt (a new model charge). `{ ...request, cancel: true }` cancels. Finished batches stay saved after an error or cancel, and a retry generates only the remaining members. Show errors with stop / continue-remaining controls.
- Generation is billed as model use and sees only the target conversation plus the permitted character lore; the engine validates the replies and saves them. Never run model output as code.

Within one `state.epoch`, keep only the highest `state.revision` when parallel responses arrive. A `get()` after a restart or restore may bring a new epoch: clear view and job refs then, and drop late responses from the old epoch. Key drafts by session and conversation, let the player type during generation, and clear a draft only after its action is saved. Honour `api.readOnly`, guard IME composition, and keep local drafts apart from saved records.

Before calling a social UI done, test post → timeline/profile → member reply → notification → separate DM → channel, then reload and switch sessions. Check that likes persist and private text never shows in public. Passing schema/TSX validation does not prove any of this.

## A player's own image gallery (`api.media`)

Images the player uploads (a portrait, a scrapbook) go to the private `api.media` service, never as `FileReader` data URLs in `api.storage` or in game variables. It keeps bytes and metadata apart from the AI's variables, scoped to the save, and a live save's images are the owner's alone (being the card's creator grants nothing). Creator assets stay `@asset:`: never put a private player image in the creator's asset library, and never store an expiring signed URL as an image's identity. Persist only `entryId` / `mediaId` in `api.sessionStorage`.

```tsx
// url and thumbnailUrl are display URLs that expire after five minutes: list() again to refresh them.
const page = await api.media.list(0);
// page.items: { id, entryId, filename, metadata, version, sizeBytes, url, thumbnailUrl, deleted }
// page.hasMore: request the next offset. Re-fetch after writes or on reopen.
// Replays can list() (even with an empty api.sessionId) but not write.
if (!api.readOnly && page.uploadsEnabled) {
  const saved = await api.media.pick({ metadata: { title: "Character portrait" } });
  // The file chooser, a checked private upload, then the link to this save. null = cancelled;
  // only a non-null result means saved.
}
// From your own file input: api.media.upload(file, { entryId, uploadId, metadata: { title } });
// reuse uploadId when retrying the SAME upload after a network failure.
// Unlink one image from this save: api.media.remove(item.entryId, item.version).
// Permanent deletion is in Library > Assets > Save images.
```

On a rejected upload show an error and keep the selected File for retry. When uploads are off (`uploadsEnabled` false) or the account is full, never fake a cloud save. Static JPEG, PNG and WebP only, 16 MiB and 40 megapixels at most; the stored image is at most 2048 px plus a thumbnail, and it replaces the uploaded original. Images that exist only in one browser's local storage must be uploaded from that browser, so never delete local originals before both the upload and the session save are confirmed.

**Shared playthroughs and checkpoints.** `api.sessionStorage` JSON and media references travel together in checkpoints, same-account branches and shared playthroughs; restoring a checkpoint restores both. A shared playthrough is read-only with its JSON and media frozen; `api.media.list()` returns its set, so honour `api.readOnly`. The sharer and the card's creator can always open it; others pass the usual visibility and moderation checks, and an unlisted share opens for anyone with the link. Never put secrets in data that can enter a share.
