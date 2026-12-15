// TE-11, part 1 (Node): cost, invariance and save traffic of the event-scheduled clock.
// Run: node bench.ts
import { hashState, stableStringify } from "../../../uwe/src/hash.ts";
import { advanceExactly, replay } from "../../../uwe/src/engine.ts";
import { DAY, HOUR, YEAR } from "../../../uwe/src/world.ts";
import type { World } from "../../../uwe/src/world.ts";
import { buildWorld, makeSim, playLive } from "../../../uwe/test/scenario.ts";

const ms = (f: () => void) => {
  const t = performance.now();
  f();
  return performance.now() - t;
};
const out: Record<string, unknown> = {};

// 1. Local live play: one game hour, 20 and 100 NPCs.
for (const n of [20, 100]) {
  const sim = makeSim();
  const w = buildWorld(1, n, 12);
  const t = ms(() => advanceExactly(sim.engine, w, HOUR));
  out[`local_1h_${n}npc`] = { ms: +t.toFixed(1), events: w.core.done, usPerEvent: +((t * 1000) / w.core.done).toFixed(2), msPerRealSecondAt12x: +((t / 3600) * 12).toFixed(3) };
}

// 2. A large fire while 20 NPCs walk.
{
  const sim = makeSim();
  const w = buildWorld(1, 20, 0);
  for (let i = 0; i < 6; i++) sim.engine.exec(w, { type: "ignite", map: "m1", x: 6 + i * 7, y: 24 });
  let peak = 0;
  const t = ms(() => {
    for (let s = 0; s < 720; s++) {
      advanceExactly(sim.engine, w, (s + 1) * 50);
      peak = Math.max(peak, (w.maps.m1 as any).active.length);
    }
  });
  out.fire_1h = { ms: +t.toFixed(1), peakActiveCells: peak, events: w.core.done };
}

// 3. Leaps: regional and global tiers only.
for (const [regions, years] of [[12, 1], [12, 100], [60, 100]] as const) {
  const sim = makeSim();
  const w = buildWorld(1, 0, regions);
  const t = ms(() => advanceExactly(sim.engine, w, years * YEAR));
  out[`leap_${regions}regions_${years}y`] = { ms: +t.toFixed(1), events: w.core.done };
}

// 4. Invariance and replay (also covered by the unit tests).
{
  const sim = makeSim();
  const a = buildWorld(3);
  const script = playLive(sim, a, 5, 2 * HOUR);
  const b = buildWorld(3);
  replay(makeSim().engine, b, script, a.core.now);
  out.replay = { commands: script.length, equal: hashState(a) === hashState(b), hash: hashState(a) };
}

// 5. Save traffic for ten real minutes of live play at x12 (= 2 game hours).
{
  const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v));
  const domains = (w: World) => Object.keys(w);
  for (const interval of [1, 4, 10]) {
    const sim = makeSim();
    const w = buildWorld(3);
    sim.engine.exec(w, { type: "ignite", map: "m1", x: 20, y: 24 });
    const last: Record<string, string> = {};
    let whole = 0;
    let patched = 0;
    let saves = 0;
    let largest = 0;
    const perDomain: Record<string, number> = {};
    for (let real = interval; real <= 600; real += interval) {
      advanceExactly(sim.engine, w, real * 120); // x12: 120 ticks per real second
      if (real % 30 === 0) sim.engine.exec(w, { type: "go", actor: "player", x: 3 + ((real * 7) % 40), y: 3 + ((real * 3) % 26) });
      saves++;
      whole += bytes(w);
      let req = 0;
      for (const d of domains(w)) {
        const s = stableStringify(w[d]);
        if (last[d] !== s) {
          last[d] = s;
          req += Buffer.byteLength(s);
          perDomain[d] = (perDomain[d] ?? 0) + 1;
        }
      }
      patched += req;
      largest = Math.max(largest, req);
    }
    out[`save_every_${interval}s`] = { saves, wholeStateKB: Math.round(whole / 1024), changedDomainsKB: Math.round(patched / 1024), largestRequestKB: +(largest / 1024).toFixed(1), domainWrites: perDomain, stateKB: +(bytes(w) / 1024).toFixed(1) };
  }
}

// 6. State size by domain after one game day.
{
  const sim = makeSim();
  const w = buildWorld(3);
  advanceExactly(sim.engine, w, DAY);
  const sizes: Record<string, number> = {};
  for (const d of Object.keys(w)) sizes[d] = Buffer.byteLength(JSON.stringify(w[d]));
  out.sizes_after_1_day_bytes = sizes;
}

// 7. The reference hash the browser run must reproduce.
{
  const sim = makeSim();
  const w = buildWorld(2024);
  sim.engine.exec(w, { type: "ignite", map: "m1", x: 20, y: 24 });
  sim.engine.exec(w, { type: "go", actor: "player", x: 40, y: 28 });
  advanceExactly(sim.engine, w, 3 * DAY);
  out.reference_hash = hashState(w);
}

console.log(JSON.stringify(out, null, 1));
