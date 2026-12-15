// Deterministic 32-bit hashing and keyed draws. Integer-only: results are
// identical on every JavaScript engine (Math.imul and >>> are exact).

export function fnv1a(str: string, h: number = 0x811c9dc5): number {
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** murmur3 finalizer: spreads every input bit over the output. */
export function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** A draw key: the world seed plus the parts that identify one decision. */
export function keyHash(seed: number, ...parts: (string | number)[]): number {
  let h = mix((seed ^ 0x9e3779b9) >>> 0);
  for (const p of parts) {
    h = fnv1a(typeof p === "number" ? "#" + p : p, (h ^ 0x5bd1e995) >>> 0);
    h = mix(h);
  }
  return h;
}

/** Whole number in [0, n). Exact for n < 2^21 (h*n stays below 2^53). */
export function drawInt(h: number, n: number): number {
  return Math.floor((h * n) / 4294967296);
}

/** A further independent value from the same key. */
export function sub(h: number, i: number): number {
  return mix((h + Math.imul(i + 1, 0x9e3779b9)) >>> 0);
}

/** Stable JSON: object keys sorted, so equal states give equal text. */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(o[k])).join(",") + "}";
}

export function hashState(v: unknown): string {
  const s = stableStringify(v);
  const a = fnv1a(s);
  const b = mix(fnv1a(s, 0x1234567));
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
