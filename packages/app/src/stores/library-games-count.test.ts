import assert from "node:assert/strict";
import test from "node:test";
// The store graph reads Vite's import.meta.env while it loads (see lib/vite-env.test-helpers).
import "@/lib/vite-env.test-helpers";
const { libraryGamesCount } = await import("./library");

test("Games counts the whole library while later pages are still on the server", () => {
  const listedTotals = { all: 383, safe: 371 };
  assert.equal(libraryGamesCount(50, { unfiltered: true, hasMore: true, showNsfw: true, listedTotals }), 383);
  assert.equal(libraryGamesCount(50, { unfiltered: true, hasMore: true, showNsfw: false, listedTotals }), 371);
  // everything loaded: what is shown is the count
  assert.equal(libraryGamesCount(380, { unfiltered: true, hasMore: false, showNsfw: true, listedTotals }), 380);
  // a filter or a search counts what it shows
  assert.equal(libraryGamesCount(7, { unfiltered: false, hasMore: true, showNsfw: true, listedTotals }), 7);
  // an older server without the totals: the page's length, as before
  assert.equal(libraryGamesCount(50, { unfiltered: true, hasMore: true, showNsfw: true, listedTotals: null }), 50);
});
