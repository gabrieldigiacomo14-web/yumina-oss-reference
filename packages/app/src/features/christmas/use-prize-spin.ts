import { useCallback, useEffect, useRef, useState } from "react";
import { makeupReady, useChristmasStore } from "./christmas-store";

/** How long the wheel turns (prize-wheel.css eases it). */
export const SPIN_MS = 4200;

/** The daily spin: asks the server, turns the wheel to the slice it picked, and pays when it stops. */
export function usePrizeSpin({ onBlocked, onFailed }: { onBlocked: (code: string) => void; onFailed: () => void }) {
  const state = useChristmasStore((s) => s.state);
  const open = useChristmasStore((s) => s.open);
  const settle = useChristmasStore((s) => s.settle);
  const [phase, setPhase] = useState<"ready" | "asking" | "spinning" | "done">("ready");
  const [turn, setTurn] = useState(0);
  const [won, setWon] = useState<number | null>(null);
  // the wheel as it was when the spin began: the next one can have other slices
  const [kept, setKept] = useState<{ slices: number[]; lucky: boolean; double: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const next = state?.spin ?? null;

  const start = useCallback(async () => {
    if (phase === "asking" || phase === "spinning") return;
    setPhase("asking");
    setKept({ slices: next?.slices ?? state?.wheel ?? [], lucky: !!next?.lucky, double: !!next?.double });
    const r = await open();
    if (!live.current) { if (r.ok) settle(r.day, r.amount); return; }
    if (!r.ok) {
      setPhase("ready"); setKept(null);
      if (r.code === "already" || r.code === "PRESENT_PLAY_FIRST") onBlocked(r.code); else onFailed();
      return;
    }
    // Slice i is centred i * step degrees clockwise from the pointer: turn until that centre is on top, after five full turns.
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const step = 360 / r.slices.length;
    setKept((k) => ({ lucky: !!k?.lucky, double: !!k?.double, slices: r.slices }));
    setTurn((before) => {
      const base = reduced ? 0 : Math.ceil(before / 360) * 360 + 360 * 5;
      return base + (360 - r.slice * step) + (Math.random() - 0.5) * step * 0.6;
    });
    setPhase("spinning");
    window.clearTimeout(timer.current);
    // (it pays even if you walk away from the wheel while it turns)
    timer.current = window.setTimeout(() => {
      settle(r.day, r.amount);
      if (!live.current) return;
      setWon(r.amount); setPhase("done");
    }, reduced ? 50 : SPIN_MS);
  }, [phase, next, state, open, settle, onBlocked, onFailed]);
  /** Ready for another one (a missed present to make up). */
  const again = () => { setPhase("ready"); setKept(null); setWon(null); };
  const shown = kept ?? { slices: next?.slices ?? state?.wheel ?? [], lucky: !!next?.lucky, double: !!next?.double };
  return { phase, turn, won, start, again, ...shown, makeup: makeupReady(state), busy: phase === "asking" || phase === "spinning" };
}
