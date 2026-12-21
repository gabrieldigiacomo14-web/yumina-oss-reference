import type { CSSProperties } from "react";

/** A fixed "random" number in [0, 1) for flake i, so flakes look scattered but never jump between renders. */
export function scatter(i: number, salt = 0): number {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Per-flake CSS variables (--x, --size, --op, --dur, --delay, --drift).
 * Worked out here because CSS calc() has no modulo, so it can't vary them itself.
 */
export function flakeStyle(i: number, o: { minSize: number; maxSize: number; minOp: number; maxOp: number; minDur: number; maxDur: number; drift?: number }): CSSProperties {
  const dur = o.minDur + scatter(i, 3) * (o.maxDur - o.minDur);
  const vars: Record<string, string> = {
    "--x": `${(scatter(i, 1) * 100).toFixed(2)}%`,
    "--size": `${(o.minSize + scatter(i, 2) * (o.maxSize - o.minSize)).toFixed(1)}px`,
    "--op": (o.minOp + scatter(i, 4) * (o.maxOp - o.minOp)).toFixed(2),
    "--dur": `${dur.toFixed(1)}s`,
    // A negative delay starts each flake part-way down, so the screen is already snowing on load.
    "--delay": `${(-scatter(i, 5) * dur).toFixed(1)}s`,
    "--drift": `${((scatter(i, 6) - 0.5) * 2 * (o.drift ?? 30)).toFixed(0)}px`,
  };
  return vars as CSSProperties;
}
