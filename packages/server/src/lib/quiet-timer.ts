/**
 * Runs `fn` for a key once nothing has asked for it for `waitMs`: every new
 * request for the same key starts the wait again. A player deleting or editing
 * old messages one after another (Aisu, 2026-12-16: 28 changes in 7 minutes,
 * 38 memory rebuilds, 189 mushies) gets one rebuild after the last change, not
 * one per change. In-process: a restart drops the wait, which only leaves the
 * memory marked stale until the next turn repairs it.
 */
const waiting = new Map<string, ReturnType<typeof setTimeout>>();

export function runWhenQuiet(key: string, waitMs: number, fn: () => Promise<void> | void): void {
  const before = waiting.get(key);
  if (before) clearTimeout(before);
  const timer = setTimeout(() => {
    if (waiting.get(key) === timer) waiting.delete(key);
    void Promise.resolve().then(fn).catch((err) => console.error(`[quiet-timer] ${key}:`, err));
  }, waitMs);
  timer.unref?.();
  waiting.set(key, timer);
}

/** Whether a run is still waiting for the key (tests, diagnostics). */
export function isWaitingQuiet(key: string): boolean {
  return waiting.has(key);
}
