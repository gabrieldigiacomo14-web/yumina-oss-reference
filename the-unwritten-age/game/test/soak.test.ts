import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, newWorld, player } from "../src/rules.ts";
import { DOMAINS } from "../src/store.ts";
import { hashState } from "../../uwe/src/hash.ts";

test("soak: sixty game days with nobody playing: no errors, bounded state, same result when split differently", () => {
  const run = (leaps: number[]) => {
    const g = createGame();
    const w = newWorld(77);
    const t0 = Date.now();
    let halts = 0;
    for (const days of leaps) {
      const end = w.core.now + days * 864000;
      while (w.core.now < end) {
        const r = g.engine.advanceTo(w, end, 2000000);
        if (r.halt) halts++;
        if (!r.halt && r.now >= end) break;
      }
    }
    return { w, ms: Date.now() - t0, halts };
  };
  const a = run([60]);
  const b = run([1, 9, 20, 30]);
  assert.equal(hashState(a.w), hashState(b.w), "one leap and four leaps reach the same world");
  const sizes: Record<string, number> = {};
  let total = 0;
  for (const d of DOMAINS) total += sizes[d] = JSON.stringify((a.w as any)[d]).length;
  console.log("sixty days:", a.ms, "ms; state bytes", JSON.stringify(sizes), "total", total);
  // About 52 KB with 25 people on a 36 × 39 map; the save budget is 5 MiB, the design target about 1 MB.
  assert.ok(total < 100000, "state stays small: " + total);
  assert.ok(Object.keys(a.w.core.attempts).length < 200, "attempt records are pruned");
  const p = player(a.w);
  assert.equal(p.nourish, 0, "nobody fed the character");
  assert.equal(p.pending, "dead", "three weeks without food end a life");
  const text = a.w.log.map((e: any) => (typeof e.d === "string" ? e.d : "")).join(" ");
  assert.ok(text.includes("You do not wake"));
  assert.ok(a.ms < 8000, "sixty days run in seconds, not minutes: " + a.ms);
});
