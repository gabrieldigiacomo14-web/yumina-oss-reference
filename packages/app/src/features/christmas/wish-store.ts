import { create } from "zustand";
import { useCreditStore } from "@/stores/credits";
import { useChristmasStore } from "./christmas-store";

const API = import.meta.env?.VITE_API_URL || "";

export const ORNAMENTS = ["red", "gold", "blue", "bell", "star", "heart", "mitten", "mushroom"] as const;
export type Ornament = (typeof ORNAMENTS)[number];
/** The ornament's picture; one this page doesn't know is drawn as the red bauble. */
export const ornamentImage = (id: string) => `/christmas/wishes/${(ORNAMENTS as readonly string[]).includes(id) ? id : "red"}.webp`;

export interface TreeWish { id: string; text: string; ornament: string; /** null: hung without a name. */ name: string | null; /** The writer's picture; a wish without a name has none. */ image?: string | null; /** The wish in the reader's language: only for one written in another, once it has been translated (server: lib/wish-translate.ts). */ tr?: string }
/** care: the reading of this wish found words of hurting oneself; the page offers someone to talk to. Nothing else of the reading is told. */
export type MyWish = TreeWish & { showName: boolean; care?: boolean };
/** The Christmas tree's wishes (server: lib/wish-tree.ts). */
export interface WishTreeState {
  active: boolean;
  reward: number;
  max: number;
  total: number;
  wishes: TreeWish[];
  next: number | null;
  guest?: true;
  mine?: MyWish | null;
  admin?: true;
}

/** A wish that passes the plain checks (not empty, no link) always hangs: it is read afterwards (server: lib/wish-tree.ts). */
export type HangResult = { ok: true; amount: number } | { ok: false; code: string };

/** Wishes asked for at a time: about two screens of ornaments. */
const PAGE = 60;
/** One shuffle of the tree for this visit: scrolling keeps its order, and nobody's wish is first for everyone. */
const seed = Math.random().toString(36).slice(2, 10);
/** Whether this reader has the tree read to them in their own language. Kept on the device. */
const TRANSLATED_KEY = "yumina:xmas26-wishes-translated";
const remembered = () => { try { return localStorage.getItem(TRANSLATED_KEY) === "1"; } catch { return false; } };

interface Store {
  tree: WishTreeState | null;
  /** Other people's wishes so far, down the tree. */
  wishes: TreeWish[];
  /** Where the next stretch starts; null: the foot of the tree is reached. */
  next: number | null;
  failed: boolean;
  loading: boolean;
  /** Wishes in another language are shown in the reader's (those that have a translation); off, every wish is as it was written. */
  translated: boolean;
  setTranslated: (on: boolean) => void;
  load: (locale: string) => Promise<void>;
  more: (locale: string) => Promise<void>;
  hang: (input: { text: string; ornament: string; showName: boolean; locale: string }) => Promise<HangResult>;
  /** Report a wish ("report"), or take it down as an admin ("hide"). It leaves this reader's tree at once. */
  remove: (id: string, how: "report" | "hide") => Promise<boolean>;
}

let generation = 0;
const page = async (locale: string, from: number) => {
  const res = await fetch(`${API}/api/christmas/wishes?locale=${encodeURIComponent(locale)}&seed=${seed}&from=${from}&limit=${PAGE}`, { credentials: "include" });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json() as { data: WishTreeState }).data;
};

export const useWishStore = create<Store>((set, get) => ({
  tree: null,
  wishes: [],
  next: 0,
  failed: false,
  loading: false,
  translated: remembered(),
  setTranslated: (on) => {
    try { localStorage.setItem(TRANSLATED_KEY, on ? "1" : "0"); } catch { /* nowhere to keep it: it lasts for this visit */ }
    set({ translated: on });
  },
  load: async (locale) => {
    const mine = ++generation;
    try {
      const data = await page(locale, 0);
      if (mine !== generation) return;
      // (coming back to the page keeps the stretch of tree already read)
      const had = get().wishes, first = new Set(data.wishes.map((w) => w.id));
      const keep = had.length > data.wishes.length && had.slice(0, data.wishes.length).every((w) => first.has(w.id));
      set({ tree: data, failed: false, wishes: keep ? had : data.wishes, next: keep ? get().next : data.next ?? null });
    } catch {
      if (mine === generation && !get().tree) set({ failed: true });
    }
  },
  more: async (locale) => {
    const { next, loading, tree } = get();
    if (next === null || loading || !tree) return;
    const mine = generation;
    set({ loading: true });
    try {
      const data = await page(locale, next);
      if (mine !== generation) return;
      const seen = new Set(get().wishes.map((w) => w.id));
      set({ wishes: [...get().wishes, ...data.wishes.filter((w) => !seen.has(w.id))], next: data.next ?? null });
    } catch {
      /* the end of the list asks again when it is scrolled to */
    } finally {
      set({ loading: false });
    }
  },
  hang: async (input) => {
    try {
      const res = await fetch(`${API}/api/christmas/wishes`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      const json = await res.json().catch(() => ({})) as { data?: { amount: number }; code?: string };
      if (!res.ok || !json.data) return { ok: false, code: json.code ?? (res.status === 403 ? "MUTED" : "NETWORK") };
      await get().load(input.locale);
      if (json.data.amount > 0) {
        void useCreditStore.getState().fetchCredits(0);
        const christmas = useChristmasStore.getState();
        void christmas.load(christmas.loadedFor ?? "guest", true);
      }
      return { ok: true, amount: json.data.amount };
    } catch {
      return { ok: false, code: "NETWORK" };
    }
  },
  remove: async (id, how) => {
    try {
      const res = await fetch(`${API}/api/christmas/wishes/${encodeURIComponent(id)}/${how}`, { method: "POST", credentials: "include" });
      if (!res.ok) return false;
      set((s) => ({ wishes: s.wishes.filter((w) => w.id !== id) }));
      return true;
    } catch {
      return false;
    }
  },
}));
