import assert from "node:assert/strict";
import test from "node:test";
import "../lib/vite-env.test-helpers";

const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    get length() { return storage.size; },
    clear: () => storage.clear(),
    getItem: (key: string) => storage.get(key) ?? null,
    key: (index: number) => [...storage.keys()][index] ?? null,
    removeItem: (key: string) => { storage.delete(key); },
    setItem: (key: string, value: string) => { storage.set(key, value); },
  } satisfies Storage,
});

const { useLibraryStore, shiftListedTotals } = await import("./library");
type LibraryItem = ReturnType<typeof useLibraryStore.getState>["items"][number];

const card = (worldId: string, extra: Partial<LibraryItem> = {}): LibraryItem => ({
  libraryId: `lib-${worldId}`,
  worldId,
  worldName: worldId,
  worldDescription: "",
  worldThumbnailUrl: null,
  worldStatus: "published",
  worldTags: [],
  worldIsNsfw: false,
  worldDownloadCount: 0,
  worldMessageCount: 0,
  creatorId: "creator-1",
  creatorName: "Creator",
  creatorUsername: null,
  creatorImage: null,
  addedAt: "2026-12-01T00:00:00.000Z",
  lastPlayedAt: null,
  lastSeenUpdateAt: null,
  hasUpdate: false,
  ...extra,
});

function withFetch(ok: boolean, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ data: {} }), { status: ok ? 200 : 500 })) as typeof fetch;
  return run().finally(() => { globalThis.fetch = original; });
}

function seed() {
  useLibraryStore.setState({
    items: [card("safe"), card("adult", { worldIsNsfw: true }), card("hidden", { shelf: "hidden" })],
    listedTotals: { all: 120, safe: 100 },
    hasMore: true,
  });
}

test("the count moves by one card, and the safe count only for a card that is not adult", () => {
  assert.deepEqual(shiftListedTotals({ all: 10, safe: 8 }, card("a"), -1), { all: 9, safe: 7 });
  assert.deepEqual(shiftListedTotals({ all: 10, safe: 8 }, card("a", { worldIsNsfw: true }), -1), { all: 9, safe: 8 });
  assert.deepEqual(shiftListedTotals({ all: 10, safe: 8 }, card("a"), 1), { all: 11, safe: 9 });
  assert.equal(shiftListedTotals(null, card("a"), -1), null);
  assert.deepEqual(shiftListedTotals({ all: 10, safe: 8 }, undefined, -1), { all: 10, safe: 8 });
});

test("removing a card lowers the Games count of a library with more pages; a failure puts it back", async () => {
  seed();
  await withFetch(true, async () => { await useLibraryStore.getState().removeFromLibrary("safe"); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 119, safe: 99 });
  await withFetch(true, async () => { await useLibraryStore.getState().removeFromLibrary("adult"); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 118, safe: 99 });
  // a hidden card was never counted
  await withFetch(true, async () => { await useLibraryStore.getState().removeFromLibrary("hidden"); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 118, safe: 99 });

  seed();
  await withFetch(false, async () => { await useLibraryStore.getState().removeFromLibrary("safe"); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 120, safe: 100 });
  assert.equal(useLibraryStore.getState().items.length, 3);
});

test("hiding a card lowers the count, showing it again raises it, a failure puts it back", async () => {
  seed();
  await withFetch(true, async () => { assert.equal(await useLibraryStore.getState().setShelf("safe", "hidden"), true); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 119, safe: 99 });
  await withFetch(true, async () => { await useLibraryStore.getState().setShelf("hidden", null); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 120, safe: 100 });
  // hiding what is already hidden ("safe", above) changes nothing
  await withFetch(true, async () => { await useLibraryStore.getState().setShelf("safe", "hidden"); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 120, safe: 100 });

  seed();
  await withFetch(false, async () => { assert.equal(await useLibraryStore.getState().setShelf("adult", "hidden"), false); });
  assert.deepEqual(useLibraryStore.getState().listedTotals, { all: 120, safe: 100 });
  assert.equal(useLibraryStore.getState().items.find((i) => i.worldId === "adult")?.shelf ?? null, null);
});
