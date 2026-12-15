import { test } from "node:test";
import assert from "node:assert/strict";
import { runStability } from "../src/stability.ts";

// The headless stability targets of world-simulation.md §6, over two worlds and two hundred years,
// run through the game's own daily regional event (DEC-0056). The full twenty-world run is
// `stability.mts`; this is the part cheap enough to run every time.
test("two hundred years with nobody playing: the vale lasts, is governed, keeps its peoples and its knowledge", () => {
  for (const seed of [4, 30]) {
    const r = runStability(seed, 200);
    const pct = r.years.map((y) => Math.round((y.people * 100) / r.start.people));
    assert.ok(Math.min(...pct) >= 60 && Math.max(...pct) <= 160, `seed ${seed}: population stays within 60–160% of the start: ${Math.min(...pct)}–${Math.max(...pct)}%`);
    let gap = 0, worst = 0;
    for (const y of r.years) worst = Math.max(worst, (gap = y.reeve ? 0 : gap + 1));
    assert.ok(worst <= 10, `seed ${seed}: never more than ten years without a reeve: ${worst}`);
    const last = r.years[r.years.length - 1];
    for (const pe of Object.keys(r.start.byPeople)) assert.ok(last.byPeople[pe] > 0, `seed ${seed}: the ${pe} are still in the vale`);
    for (const y of r.years) for (const [k, n] of Object.entries(y.routes)) assert.ok(n > 0, `seed ${seed}, year ${y.year}: ${k} keeps a route`);
    for (let d = 0; d < r.years.length; d += 10) {
      const n = r.years.slice(d, d + 10).reduce((a, y) => a + y.chronicle, 0);
      assert.ok(n >= 3, `seed ${seed}: the chronicle records something every decade`);
    }
    for (const y of r.years) assert.ok(y.hungry < 300, `seed ${seed}, year ${y.year}: no year with most households hungry: ${y.hungry}‰`);
    assert.ok(r.bytes < 200000, `seed ${seed}: the world stays small after two centuries: ${r.bytes}`);
  }
});
