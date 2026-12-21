import { create } from "zustand";

/**
 * Christmas dress-up: the intro the first time you open the site in season,
 * and the light snow inside it. Switchable off in Settings. The present
 * calendar itself (top-bar gift) is the event, so it stays.
 *
 * The window defaults to the event's days (Mon Dec 21 00:00 to Mon Dec 28
 * 00:00, US Eastern). The hosted event endpoint reports the server's window,
 * so a testing deploy that moves the event moves this too.
 */
const DEFAULT_WINDOW = { startsAt: Date.parse("2026-12-21T05:00:00Z"), endsAt: Date.parse("2026-12-28T05:00:00Z") };
const OFF_KEY = "yumina:christmas-decor-off";

function readOff(): boolean {
  try { return localStorage.getItem(OFF_KEY) === "1"; } catch { return false; }
}

interface ChristmasDecorState {
  window: { startsAt: number; endsAt: number };
  off: boolean;
  setWindow: (startsAt: string, endsAt: string) => void;
  setOff: (off: boolean) => void;
}

export const useChristmasDecorStore = create<ChristmasDecorState>((set) => ({
  window: DEFAULT_WINDOW,
  off: typeof window === "undefined" ? false : readOff(),
  setWindow: (startsAt, endsAt) => {
    const s = Date.parse(startsAt);
    const e = Date.parse(endsAt);
    if (Number.isFinite(s) && Number.isFinite(e)) set({ window: { startsAt: s, endsAt: e } });
  },
  setOff: (off) => {
    try { if (off) localStorage.setItem(OFF_KEY, "1"); else localStorage.removeItem(OFF_KEY); } catch { /* private mode */ }
    set({ off });
  },
}));

/** Whether the Christmas season is on, regardless of the viewer's toggle. */
export function useChristmasSeason(): boolean {
  const w = useChristmasDecorStore((s) => s.window);
  const now = Date.now();
  return now >= w.startsAt && now < w.endsAt;
}

/** Whether to draw the decorations: in season and not switched off in Settings. */
export function useChristmasDecor(): boolean {
  const season = useChristmasSeason();
  const off = useChristmasDecorStore((s) => s.off);
  return season && !off;
}
