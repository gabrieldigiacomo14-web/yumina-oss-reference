// Sandbox check of the moot: the player on the green when it sits, speaking for the levy.
// Run from game/: ../tools/node_modules/.bin/tsx run-moot.mts   (local sandbox; not hosted Yumina)
import { advanceExactly } from "../uwe/src/engine.ts";
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { createGame, newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const g = createGame();
const w = newWorld(6);
const p = player(w);
advanceExactly(g.engine, w, 5 * 864000 + 11 * 36000);
[p.x, p.y] = [9, 14];
p.path = [];
const h = g.engine.advanceTo(w, 5 * 864000 + 13 * 36000).halt?.reason;
if (h !== "moot") throw new Error("the moot did not sit with the player there: " + h);
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = { panel: (document.body.textContent || "").includes("The moot on the green"), half: (document.body.textContent || "").includes("heard by half") };
  out.spoke = click("Speak for the levy");
  await wait(400);
  out.pending = host.variables.uw_ents.player.pending ?? null;
  out.chronicled = JSON.stringify(host.variables.uw_regions["sallow-mid"].com.moot.last);
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-moot.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r));
process.exit(r.error || !r.panel || !r.spoke || r.pending !== null || !r.chronicled ? 1 : 0);
