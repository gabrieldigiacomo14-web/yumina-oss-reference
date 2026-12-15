// TE-11, part 2 (browser): the same engine inside Yumina's sandbox policy.
import { hashState } from "./uwe/src/hash.ts";
import { advanceExactly } from "./uwe/src/engine.ts";
import { drawPos } from "./uwe/src/space.ts";
import { DAY, YEAR } from "./uwe/src/world.ts";
import { buildWorld, makeSim } from "./uwe/test/scenario.ts";

function referenceHash() {
  const sim = makeSim();
  const w = buildWorld(2024);
  sim.engine.exec(w, { type: "ignite", map: "m1", x: 20, y: 24 });
  sim.engine.exec(w, { type: "go", actor: "player", x: 40, y: 28 });
  advanceExactly(sim.engine, w, 3 * DAY);
  return hashState(w);
}

function leap(regions, years) {
  const sim = makeSim();
  const w = buildWorld(1, 0, regions);
  const t = performance.now();
  advanceExactly(sim.engine, w, years * YEAR);
  return { ms: Math.round(performance.now() - t), hash: hashState(w) };
}
(globalThis as any).__leap = leap;

async function live(seconds, speed) {
  const sim = makeSim();
  const w = buildWorld(77);
  const map = w.maps.m1 as any;
  const TILE = 8;
  const canvas = document.createElement("canvas");
  canvas.width = map.w * TILE;
  canvas.height = map.h * TILE;
  document.getElementById("root").appendChild(canvas);
  const g = canvas.getContext("2d");
  const colours = ["#2f5d32", "#444", "#27508a", "#7a6248", "#8a8068"];
  let clock = 0; // fractional game time shown on screen
  let last = performance.now();
  const start = last;
  const frameMs = [];
  const simMs = [];
  let maxJump = 0;
  let prev = null;
  let frames = 0;
  let nextGo = 0;
  await new Promise((done) => {
    function frame(now) {
      const dt = Math.min(100, now - last);
      last = now;
      clock += (dt / 1000) * speed * 10;
      const t0 = performance.now();
      if (now - start > nextGo) {
        nextGo += 1500;
        sim.engine.exec(w, { type: "go", actor: "player", x: 4 + ((frames * 13) % 40), y: 12 + ((frames * 7) % 9) });
      }
      sim.engine.advanceTo(w, Math.floor(clock));
      simMs.push(performance.now() - t0);
      for (let i = 0; i < map.tiles.length; i++) {
        g.fillStyle = map.env && map.env.st[i] === 1 ? "#e8792b" : colours[map.tiles[i]];
        g.fillRect((i % map.w) * TILE, Math.floor(i / map.w) * TILE, TILE, TILE);
      }
      for (const id in w.ents) {
        const a = w.ents[id] as any;
        const [x, y] = drawPos(a, clock);
        g.fillStyle = id === "player" ? "#fff" : "#e6c04a";
        g.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
        if (id === "player") {
          if (prev) maxJump = Math.max(maxJump, Math.abs(x - prev[0]), Math.abs(y - prev[1]));
          prev = [x, y];
        }
      }
      frameMs.push(dt);
      frames++;
      if (now - start < seconds * 1000) requestAnimationFrame(frame);
      else done(null);
    }
    requestAnimationFrame(frame);
  });
  const sorted = (a) => a.slice().sort((x, y) => x - y);
  const pct = (a, p) => +sorted(a)[Math.floor((a.length - 1) * p)].toFixed(2);
  // Pausing: no advance, no change.
  const before = hashState(w);
  await new Promise((r) => setTimeout(r, 300));
  const pausedSame = hashState(w) === before;
  return { frames, fps: Math.round(frames / seconds), frameMsP50: pct(frameMs, 0.5), frameMsP99: pct(frameMs, 0.99), simMsP50: pct(simMs, 0.5), simMsP99: pct(simMs, 0.99), simMsMax: pct(simMs, 1), maxPlayerJumpTilesPerFrame: +maxJump.toFixed(3), gameSeconds: Math.round(clock / 10), realMs: Math.round(performance.now() - start), sumDt: Math.round(frameMs.reduce((a, b) => a + b, 0)), events: w.core.done, pausedSame };
}

async function inWorker(regions, years) {
  const src = "const React={createElement(){return null}};(new Function('React','useYumina'," + JSON.stringify((globalThis as any).__code) + "))(React,()=>({}));postMessage(globalThis.__leap(" + regions + "," + years + "));";
  try {
    const wk = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
    return await new Promise((resolve) => {
      wk.onmessage = (e) => resolve(e.data);
      wk.onerror = (e) => resolve({ error: String(e.message) });
      setTimeout(() => resolve({ error: "timeout" }), 60000);
    });
  } catch (e) {
    return { error: String(e) };
  }
}

(globalThis as any).__te11 = async () => {
  const out: any = {};
  out.reference_hash = referenceHash();
  out.live_x12 = await live(5, 12);
  out.live_x30 = await live(3, 30);
  out.leap_12regions_100y_main = leap(12, 100);
  out.leap_12regions_100y_worker = await inWorker(12, 100);
  out.day_fast = (() => {
    const sim = makeSim();
    const w = buildWorld(5);
    const t = performance.now();
    advanceExactly(sim.engine, w, DAY);
    return { ms: Math.round(performance.now() - t), events: w.core.done };
  })();
  return out;
};

export default function App() {
  return null;
}
