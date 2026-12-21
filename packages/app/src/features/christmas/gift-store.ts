import { create } from "zustand";
import { useCreditStore } from "@/stores/credits";

const API = import.meta.env?.VITE_API_URL || "";

/** What comes with one Yume pack over Christmas (server: lib/christmas-gifts.ts). opened: this account has had it. */
export interface PackGift { cents: number; yume: number; mushies: number; opened: boolean; /** when it was paid in */ openedAt?: string | null }
export interface GiftsState {
  active: boolean;
  endsAt: string | null;
  /** The present that is everyone's: mushies for pressing the presents, once. */
  free: { mushies: number; opened: boolean };
  /** One per Yume pack; none where there is no shop. */
  gifts: PackGift[];
}

/** The last day of the village, as its card and the shop say it. */
export const lastDay = (endsAt: string | null, language: string) =>
  endsAt ? new Intl.DateTimeFormat(language, { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(Date.parse(endsAt) - 1)) : "";

const two = (n: number) => String(n).padStart(2, "0");
/** What is left of it, as a shop's clock shows it: the days when there are any (days words them), then hours, minutes and seconds. */
export function timeLeft(ms: number, days: (d: number) => string) {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86_400);
  const rest = `${two(Math.floor((s % 86_400) / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return d > 0 ? `${days(d)} ${rest}` : rest;
}

/** How asking for the free present went. none: there was nothing to ask for (closed, had already, or being asked). */
export type Took = "opened" | "already" | "failed" | "none";

interface Store {
  gifts: GiftsState | null;
  /** The free present is being asked for. */
  taking: boolean;
  /** Its mushies, from the moment they are given until the village has shown them. */
  got: number | null;
  load: () => Promise<void>;
  /** Take the free present (the press on the presents does this). */
  openFree: () => Promise<Took>;
  /** The village has shown the mushies that were given. */
  settle: () => void;
}

let generation = 0;

export const useGiftStore = create<Store>((set, get) => ({
  gifts: null,
  taking: false,
  got: null,
  load: async () => {
    const mine = ++generation;
    try {
      const res = await fetch(`${API}/api/christmas/gifts`, { credentials: "include" });
      if (!res.ok) return;
      const next = (await res.json() as { data: GiftsState }).data;
      if (mine !== generation) return;
      const before = get().gifts;
      // a gift that was still wrapped a moment ago: its mushies have just been paid in, so the balance is read again
      if (before && next.gifts.some((g) => g.opened && before.gifts.some((b) => b.cents === g.cents && !b.opened))) void useCreditStore.getState().fetchCredits(0);
      set({ gifts: next });
    } catch { /* (the gifts are extra: the page is whole without them) */ }
  },
  openFree: async () => {
    const now = get();
    if (!now.gifts?.active || now.gifts.free.opened || now.taking) return "none";
    set({ taking: true });
    try {
      const res = await fetch(`${API}/api/christmas/gifts/open`, { method: "POST", credentials: "include" });
      const data = res.ok ? ((await res.json()) as { data?: { kind: "opened"; amount: number } | { kind: "already" } }).data : undefined;
      if (!data) { set({ taking: false }); return "failed"; }
      generation++; // (an answer to an earlier read would say it is still wrapped)
      const gifts = get().gifts;
      set({ taking: false, got: data.kind === "opened" ? data.amount : null, gifts: gifts && { ...gifts, free: { ...gifts.free, opened: true } } });
      if (data.kind === "opened") void useCreditStore.getState().fetchCredits(0);
      return data.kind;
    } catch { set({ taking: false }); return "failed"; }
  },
  settle: () => { if (get().got !== null) set({ got: null }); },
}));

/** The note of packs has just been closed (by a press that landed outside it). */
let shutAt = 0;
export const noteShut = () => { shutAt = performance.now(); };
/** That same press is not also one that opens it again. */
export const noteJustShut = () => performance.now() - shutAt < 400;

const PACK = "yumina:shop-pack";
/** The pack whose gift was pressed in the village: the shop, opened right after, starts with that one picked. */
export function askForPack(cents: number) { try { sessionStorage.setItem(PACK, `${cents}:${Date.now()}`); } catch { /* (the shop opens on its usual pack) */ } }
export function packAskedFor(): number | null {
  try {
    const [cents, at] = (sessionStorage.getItem(PACK) ?? "").split(":").map(Number);
    return cents && at && Date.now() - at < 20_000 ? cents : null;
  } catch { return null; }
}
