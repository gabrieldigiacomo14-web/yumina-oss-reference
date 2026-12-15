// Sandbox check of passage by barge: at the landing on a day the Weir barges are in, the player takes
// passage; landed in Ansel's Weir, buys something in its market and comes home to the landing.
// Run from game/: ../tools/node_modules/.bin/tsx run-port.mts   (local sandbox; not hosted Yumina)
import { advanceExactly } from "../uwe/src/engine.ts";
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { createGame, newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { trade } from "./src/trade.ts";

const g = createGame();
const w = newWorld(5);
const p = player(w) as any;
let day = 0;
for (let d = 1; d < 20 && !day; d++) {
  advanceExactly(g.engine, w, d * 864000 + 9 * 36000);
  p.pending = null;
  if (trade(w).fleets.some((f) => f.far === "ansels-weir" && f.lastIn === d)) day = d;
}
if (!day) throw new Error("no Weir barge in twenty days");
[p.x, p.y, p.path, p.act, p.activity] = [1, 8, [], null, null];
p.coins = 300;
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  out.offered = click("Take passage with the Weir barges");
  // Let the journey run: the interface advances the clock fast while the player is busy aboard.
  for (let i = 0; i < 120 && host.variables.uw_ents.player.pending !== "port"; i++) await wait(250);
  out.inPort = host.variables.uw_ents.player.pending === "port";
  out.panel = (document.body.textContent || "").includes("Ansel's Weir");
  const before = host.variables.uw_ents.player.coins;
  out.bought = click("Buy ");
  await wait(400);
  out.paid = before - host.variables.uw_ents.player.coins;
  out.home = click("Take a barge home to Hollin");
  await wait(400);
  for (let i = 0; i < 120 && host.variables.uw_ents.player.away; i++) await wait(250);
  const pl = host.variables.uw_ents.player;
  out.homeAgain = !pl.away && pl.x === 1 && pl.y === 8;
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p2-port.png", viewport: { width: 390, height: 844 }, timeout: 60000 } as any);
console.log(JSON.stringify(r));
process.exit(r.error || !r.offered || !r.inPort || !r.panel || !r.bought || !(r.paid > 0) || !r.home || !r.homeAgain ? 1 : 0);
