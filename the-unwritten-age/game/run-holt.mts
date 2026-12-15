// Sandbox check of the Holt (DEC-0062): from the north corner of the common the character walks the
// path through the interface, arrives in the wood, and the map drawn is the wood's.
// Run from game/: ../tools/node_modules/.bin/tsx run-holt.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { HOLLIN_GATE } from "./src/holt.ts";

const setup = () => {
  const w = newWorld(6);
  const p = player(w) as any;
  // Mid-morning of a summer day: the wolf keeps out of the way.
  w.core.now = 150 * 864000 + 9 * 36000;
  w.core.q = w.core.q.filter((e: any) => e[0] >= w.core.now);
  for (const k of ["region.day", "dawn", "regen"]) if (!w.core.q.some((e: any) => e[2] === k)) w.core.q.push([w.core.now + 600, w.core.seq++, k, "world"]);
  w.core.q.sort((a: any, b: any) => a[0] - b[0] || a[1] - b[1]);
  Object.assign(p, { x: HOLLIN_GATE[0], y: HOLLIN_GATE[1], pending: null, act: null, activity: null, path: [] });
  return changedVars(w, {});
};

const walk = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  out.offered = click("Walk up to the Holt");
  for (let i = 0; i < 160 && host.variables.uw_ents.player.map !== "the-holt"; i++) await wait(250);
  await wait(500);
  const pl = host.variables.uw_ents.player;
  out.arrived = pl.map === "the-holt" && pl.x === 5 && pl.y === 18;
  out.back = Array.from(document.querySelectorAll("button")).some((x) => (x.textContent || "").includes("Walk back to Hollin"));
  out.said = (document.body.textContent || "").includes("Old oaks and birch");
  return out;
};
const code = bundle("index.tsx", cardFiles());
const a = await runInSandbox(code, { call: walk.toString(), mount: true, variables: setup(), screenshot: "dist/p2-holt.png", viewport: { width: 390, height: 844 }, timeout: 60000 } as any);
console.log(JSON.stringify({ a }));
process.exit(a.error || !a.offered || !a.arrived || !a.back || !a.said ? 1 : 0);
