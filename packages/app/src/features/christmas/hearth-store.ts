import { create } from "zustand";
import { useCreditStore } from "@/stores/credits";
import { useUserProfileStore } from "@/stores/user-profile";

const API = import.meta.env?.VITE_API_URL || "";

export const INGREDIENTS = ["flour", "sugar", "butter", "egg", "milk", "cocoa", "ginger", "cranberry"] as const;
export type Ingredient = (typeof INGREDIENTS)[number];
export type RecipeId = "cocoa" | "gingerbread" | "cookies" | "eggnog" | "yule" | "tart";
/** Pages a hidden ingredient can be on (server: FIND_SPOTS in lib/golden-hearth.ts). */
export type FindSpot = "discover" | "library" | "community" | "profile";

/** A goal of your own: treats you baked. Paid as soon as you reach it. */
export interface OwnGoal { need: number; reward: number; claimed: boolean }
export interface GlowGoal { goal: number; need: number; reward: number; reached: boolean; claimed: boolean; claimable: boolean }

/** Christmas 2026, The Golden Hearth (server: lib/golden-hearth.ts). */
export interface HearthState {
  active: boolean;
  phase: "before" | "open" | "after";
  glowOpen: boolean;
  startsAt: string;
  endsAt: string;
  glowOpenUntil: string;
  siteTreats: number;
  goals: GlowGoal[];
  ownGoals: OwnGoal[];
  recipes: { id: RecipeId; needs: Partial<Record<Ingredient, number>> }[];
  treatReward: number;
  book: { reward: number; claimed?: boolean };
  dailyCap: number;
  /** Ingredients hidden on pages around the site each day. */
  findsPerDay: number;
  guest?: true;
  pantry?: Record<Ingredient, number>;
  baked?: Record<RecipeId, number>;
  /** Today: ingredients from play, minutes played, minutes to the next one (null: all in), sacks found. */
  today?: { gathered: number; minutes: number; nextIn: number | null; found: number };
  /** Today's hidden ingredients still waiting: which page, and which place on it. */
  finds?: { spot: FindSpot; slot: number }[];
  nextDayAt?: string | null;
  earned?: number;
}

export function canBake(state: HearthState | null, recipe: RecipeId): boolean {
  const r = state?.recipes.find((x) => x.id === recipe);
  if (!state?.active || !state.pantry || !r) return false;
  return Object.entries(r.needs).every(([k, n]) => (state.pantry![k as Ingredient] ?? 0) >= (n ?? 0));
}

/** count: treats baked; amount: what they paid; bonus: the recipe book; goal: own goals this bake reached. */
export type BakeResult = { ok: true; count: number; amount: number; bonus: number; goal: number } | { ok: false; code: string };
export type GlowResult = { ok: true; amount: number } | { ok: false; code: string };
export type FindResult = { ok: true; ingredient: Ingredient; foundToday: number; findsPerDay: number } | { ok: false; code: string };

interface Store {
  state: HearthState | null;
  loadedFor: string | null;
  /** The last load failed and there is nothing to show yet. */
  failed: boolean;
  /** What is being sent right now (one at a time), so a double click can't send twice. */
  busy: string | null;
  load: (accountKey: string, force?: boolean) => Promise<void>;
  /** One treat, or "all": everything the pantry allows. */
  bake: (recipe: RecipeId | "all") => Promise<BakeResult>;
  claimGlow: (index: number) => Promise<GlowResult>;
  /** Pick up today's hidden ingredient on this page. */
  pickUp: (spot: FindSpot) => Promise<FindResult>;
}

let generation = 0;

/** Whose hearth the page shows: the same key the page passes to load(). */
const currentAccount = () => useUserProfileStore.getState().profile?.id ?? "guest";

/** After a bake or collect: show what the server now holds, but never wait more than 8 s for it. */
async function refreshAfter(get: () => Store): Promise<void> {
  // The account signed in now, not loadedFor: that is null while a switch of accounts is loading.
  await Promise.race([get().load(currentAccount(), true), new Promise((done) => setTimeout(done, 8_000))]);
}

async function post(path: string, body: unknown): Promise<{ data?: Record<string, unknown>; code?: string }> {
  const res = await fetch(`${API}/api/christmas/hearth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // A request that never answers must not leave every button greyed out.
    signal: AbortSignal.timeout(15_000),
  });
  return await res.json().catch(() => ({})) as { data?: Record<string, unknown>; code?: string };
}

export const useHearthStore = create<Store>((set, get) => ({
  state: null,
  loadedFor: null,
  failed: false,
  busy: null,
  load: async (accountKey, force = false) => {
    if (!force && get().loadedFor === accountKey && get().state) return;
    const mine = ++generation;
    // Another account signed in: don't show the last person's pantry while this one loads.
    if (get().loadedFor !== null && get().loadedFor !== accountKey) set({ state: null, loadedFor: null });
    set({ failed: false });
    try {
      const res = await fetch(`${API}/api/christmas/hearth`, { credentials: "include", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`hearth ${res.status}`);
      const body = await res.json() as { data: HearthState };
      if (mine !== generation) return;
      set({ state: body.data, loadedFor: accountKey });
    } catch {
      // Offline or a server error: keep what is shown; with nothing shown yet, offer to try again.
      if (mine === generation && !get().state) set({ failed: true });
    }
  },
  bake: async (recipe) => {
    if (get().busy) return { ok: false, code: "BUSY" };
    set({ busy: `bake:${recipe}` });
    try {
      const json = await post("bake", recipe === "all" ? { all: true } : { recipe });
      if (json.data?.kind === "baked") {
        return { ok: true, count: Number(json.data.count ?? 1), amount: Number(json.data.amount ?? 0), bonus: Number(json.data.bonus ?? 0), goal: Number(json.data.goal ?? 0) };
      }
      return { ok: false, code: json.code ?? "NETWORK" };
    } catch {
      return { ok: false, code: "NETWORK" };
    } finally {
      // Whatever happened, show what the server now holds.
      await refreshAfter(get);
      void useCreditStore.getState().fetchCredits(0);
      set({ busy: null });
    }
  },
  pickUp: async (spot) => {
    if (get().busy) return { ok: false, code: "BUSY" };
    set({ busy: `find:${spot}` });
    try {
      const json = await post("find", { spot });
      if (json.data?.kind === "found") {
        return { ok: true, ingredient: json.data.ingredient as Ingredient, foundToday: Number(json.data.foundToday ?? 1), findsPerDay: Number(json.data.findsPerDay ?? 3) };
      }
      return { ok: false, code: json.code ?? "NETWORK" };
    } catch {
      return { ok: false, code: "NETWORK" };
    } finally {
      // The popup opens now; the pantry catches up in the background.
      set({ busy: null });
      void refreshAfter(get);
    }
  },
  claimGlow: async (index) => {
    if (get().busy) return { ok: false, code: "BUSY" };
    set({ busy: `glow:${index}` });
    try {
      const json = await post("glow", { index });
      if (json.data?.kind === "claimed") return { ok: true, amount: Number(json.data.amount ?? 0) };
      if (json.data?.kind === "already") return { ok: false, code: "already" };
      return { ok: false, code: json.code ?? "NETWORK" };
    } catch {
      return { ok: false, code: "NETWORK" };
    } finally {
      await refreshAfter(get);
      void useCreditStore.getState().fetchCredits(0);
      set({ busy: null });
    }
  },
}));
