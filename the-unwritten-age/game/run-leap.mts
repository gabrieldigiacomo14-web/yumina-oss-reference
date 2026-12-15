// Sandbox check of the leap (DEC-0064): "Live plainly for a week" through the interface; the days
// run fast and the leap ends at its date with a summary, or stops for something that needs the player.
// Run from game/: ../tools/node_modules/.bin/tsx run-leap.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { region } from "./src/market.ts";

const setup = () => {
  const w = newWorld(3);
  const p = player(w) as any;
  (region(w).com as any).bellowsSound = 30; // the bellows were mended last month: no split seam this week
  Object.assign(p, { x: 14, y: 6 });
  return changedVars(w, {});
};

const live = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  const t0 = host.variables.uw_core.now;
  const started = performance.now();
  out.offered = click("… for a week");
  await wait(300);
  out.stopShown = Array.from(document.querySelectorAll("button")).some((x) => (x.textContent || "").includes("Living plainly until the week's end"));
  for (let i = 0; i < 240 && host.variables.uw_ents.player.routine; i++) await wait(250);
  await wait(400);
  const pl = host.variables.uw_ents.player;
  out.seconds = Math.round((performance.now() - started) / 100) / 10;
  out.days = Math.round(((host.variables.uw_core.now - t0) / 864000) * 10) / 10;
  out.ended = !pl.routine;
  out.summary = (document.body.textContent || "").includes("days pass");
  out.pending = pl.pending ?? null;
  return out;
};
const code = bundle("index.tsx", cardFiles());
const a = await runInSandbox(code, { call: live.toString(), mount: true, variables: setup(), screenshot: "dist/p2-leap.png", viewport: { width: 390, height: 844 }, timeout: 90000 } as any);
console.log(JSON.stringify({ a }));
process.exit(a.error || !a.offered || !a.stopShown || !a.ended || !(a.summary || a.pending) ? 1 : 0);
