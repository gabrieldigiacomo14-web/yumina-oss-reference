import { useEffect, useState } from "react";

const apiBase = import.meta.env?.VITE_API_URL || "";
const POLL_MS = 30_000;

/**
 * Whether a tab of this account is running the local model, for a device that
 * plays through it (a phone while the model runs on the computer, or a second
 * tab). Asked only while `active`; null until the first answer.
 */
export function useRemoteLocalOnline(active: boolean): boolean | null {
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    if (!active) {
      setOnline(null);
      return;
    }
    let stopped = false;
    const ask = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`${apiBase}/api/local-bridge/status`, { credentials: "include" });
        if (!res.ok) return;
        const body = (await res.json()) as { online?: unknown };
        if (!stopped) setOnline(body.online === true);
      } catch {
        // Offline for a moment: keep the last answer rather than flashing red.
      }
    };
    void ask();
    const timer = setInterval(() => void ask(), POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void ask(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active]);
  return online;
}
