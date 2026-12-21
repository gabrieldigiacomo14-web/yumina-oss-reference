import { test } from "node:test";
import assert from "node:assert/strict";

const saved = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => { saved.set(k, v); },
  removeItem: (k: string) => { saved.delete(k); },
};

const { rememberedLibraryTab, useLibrarySearchStore } = await import("./library-search");

test("the Library opens on Games until a tab is picked by hand", () => {
  assert.equal(rememberedLibraryTab(), "games");
  assert.equal(useLibrarySearchStore.getState().activeTab, "games");
});

test("a clicked tab is where the Library opens next time, also after leaving a card", () => {
  useLibrarySearchStore.getState().chooseTab("projects");
  assert.equal(useLibrarySearchStore.getState().activeTab, "projects");
  assert.equal(rememberedLibraryTab(), "projects");
  useLibrarySearchStore.getState().setActiveTab("assets"); // a link that opens a tab is not a choice
  useLibrarySearchStore.getState().requestDefaultView();
  assert.equal(useLibrarySearchStore.getState().activeTab, "projects");
});

test("a stored value that is not a tab falls back to Games", () => {
  saved.set("yumina:library-tab", "nonsense");
  assert.equal(rememberedLibraryTab(), "games");
});
