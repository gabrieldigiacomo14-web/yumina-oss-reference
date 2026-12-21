import { create } from "zustand";
import { useChristmasDecorStore } from "@/lib/christmas-decor";
import { useCreditStore } from "@/stores/credits";

const API = import.meta.env?.VITE_API_URL || "";

export type PresentStatus = "opened" | "today" | "missed" | "later";
/** won: the mushies the wheel gave, once opened. */
/** double: this day's present pays twice what the wheel says (Dec 24 and 25). */
export interface Present { day: number; won: number | null; status: PresentStatus; opensAt: string; double?: boolean }

/** Christmas 2026: the present calendar (server: lib/christmas.ts). */
export interface ChristmasState {
  active: boolean;
  startsAt: string;
  endsAt: string;
  today: number | null;
  /** The wheel's slices, in order round the wheel. */
  wheel: number[];
  presents: Present[];
  guest?: true;
  played?: boolean;
  /** The next wheel: its slices, whether a low spin took the low ones off it, and whether it is for a missed present. */
  spin?: { day: number; slices: number[]; lucky: boolean; double: boolean; makeup: boolean } | null;
  /** Missed presents that can still be made up, one a day. */
  makeupsLeft?: number;
  /** Hung a wish on the Wishing Tree (its reward was paid). */
  wished?: boolean;
  /** What hanging a wish gives. */
  wishReward?: number;
}

/** Today's present is waiting and can be opened now. */
export function presentReady(state: ChristmasState | null): boolean {
  if (!state || state.guest || !state.played || state.today === null) return false;
  return state.presents[state.today]?.status === "today";
}

/** Today's present is open and a missed one can be opened now. */
export function makeupReady(state: ChristmasState | null): boolean {
  return !!state && !state.guest && !!state.played && !!state.spin?.makeup;
}

/** slice: where the wheel stops (the server picked it), on the wheel `slices`. */
export type OpenResult = { ok: true; day: number; slice: number; slices: number[]; amount: number } | { ok: false; code: string };

interface Store {
  state: ChristmasState | null;
  loadedFor: string | null;
  /** The last load failed and there is nothing to show yet (the page offers a retry). */
  failed: boolean;
  /** Which popup is showing: the intro, the calendar, the wheel, or none. */
  popup: "intro" | "calendar" | "wheel" | null;
  setPopup: (popup: "intro" | "calendar" | "wheel" | null) => void;
  /** Mark today's present opened once the wheel has stopped, so the calendar doesn't give the result away mid-spin. */
  settle: (day: number, amount: number) => void;
  load: (accountKey: string, force?: boolean) => Promise<void>;
  open: () => Promise<OpenResult>;
}

let generation = 0;

export const useChristmasStore = create<Store>((set, get) => ({
  state: null,
  loadedFor: null,
  popup: null,
  failed: false,
  setPopup: (popup) => {
    set({ popup });
    // Opening the calendar asks the server again, so a new day shows straight away.
    if (popup === "calendar") void get().load(get().loadedFor ?? "guest", true);
  },
  settle: (day, amount) => {
    // The day the server paid, not "today": a midnight reload can land during the 4 s spin.
    set((s) => (s.state ? { state: { ...s.state, presents: s.state.presents.map((p) => (p.day === day ? { ...p, status: "opened" as const, won: amount } : p)), spin: null } } : s));
    // The next wheel (a missed present to make up, and which slices it has) follows from this spin.
    void get().load(get().loadedFor ?? "guest", true);
    void useCreditStore.getState().fetchCredits(0);
  },
  load: async (accountKey, force = false) => {
    if (!force && get().loadedFor === accountKey && get().state) return;
    const mine = ++generation;
    try {
      const res = await fetch(`${API}/api/christmas`, { credentials: "include" });
      if (!res.ok) { if (mine === generation && !get().state) set({ failed: true }); return; }
      const body = await res.json() as { data: ChristmasState };
      if (mine !== generation) return;
      useChristmasDecorStore.getState().setWindow(body.data.startsAt, body.data.endsAt);
      set({ state: body.data, loadedFor: accountKey, failed: false });
    } catch {
      // Offline: no calendar; decorations fall back to the built-in dates.
      if (mine === generation && !get().state) set({ failed: true });
    }
  },
  open: async () => {
    generation++;
    const makeup = makeupReady(get().state);
    try {
      const res = await fetch(`${API}/api/christmas/open`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ makeup }),
      });
      const json = await res.json().catch(() => ({})) as { data?: { kind: string; day?: number; slice?: number; slices?: number[]; amount?: number }; code?: string };
      const kind = json.data?.kind;
      if (kind === "opened") {
        // The balance and the calendar update when the wheel stops (settle).
        const amount = json.data!.amount ?? 0, slice = json.data!.slice ?? 0;
        return { ok: true, day: json.data!.day ?? get().state?.today ?? 0, slice, slices: json.data!.slices ?? get().state?.wheel ?? [amount], amount };
      }
      if (kind === "already" || json.code === "PRESENT_NO_MAKEUP" || json.code === "CHRISTMAS_CLOSED" || res.status === 401) {
        void get().load(get().loadedFor ?? "guest", true);
        return { ok: false, code: "already" };
      }
      if (json.code === "PRESENT_PLAY_FIRST") set((s) => (s.state ? { state: { ...s.state, played: false } } : s));
      return { ok: false, code: json.code ?? "NETWORK" };
    } catch {
      return { ok: false, code: "NETWORK" };
    }
  },
}));
