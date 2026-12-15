// Sandbox check of gear and the forge panel: starts from a saved game standing at Dorn's forge.
// Run from game/: ../tools/node_modules/.bin/tsx run-forge.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const w = newWorld(11);
const p = player(w);
p.x = 14;
p.y = 4;
p.coins = 60;
(w.ents.dorn as any).rel.fam = 10;
w.core.now = 9 * 36000;
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").trim() === label || (x.textContent || "").startsWith(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  const me = () => host.variables.uw_ents.player;
  await wait(400);
  const out: any = { sheet: click("Sheet") };
  await wait(300);
  out.gear = Array.from(document.querySelectorAll("span")).map((s) => s.textContent).filter((t) => /hedge-knife|shirt|hose|shoes/.test(t || ""));
  out.putAway = click("Put away");
  await wait(300);
  out.handAfter = me().wield;
  out.back = click("Take in hand");
  await wait(300);
  click("Close sheet");
  await wait(200);
  out.open = click("Make or mend");
  await wait(300);
  out.pick = click("knife");
  await wait(300);
  out.plans = Array.from(document.querySelectorAll("span")).map((s) => s.textContent).filter((t) => /^(quick|careful|masterwork):/.test(t || ""));
  // The second "Begin" is the careful plan.
  const begins = Array.from(document.querySelectorAll("button")).filter((b) => b.textContent === "Begin");
  out.begins = begins.length;
  if (begins[1]) (begins[1] as HTMLButtonElement).click();
  await wait(300);
  out.coinsAfter = me().coins;
  out.activity = me().activity && me().activity.kind;
  // An hour of game time passes quickly while working.
  for (let i = 0; i < 200 && me().activity; i++) await wait(250);
  out.done = !me().activity;
  out.items = me().items.map((i: any) => i.form + ":" + i.q);
  out.metal = me().metal || 0;
  out.log = host.variables.uw_log.filter((e: any) => e.k === "say").slice(-3).map((e: any) => e.d);
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-forge.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r, null, 1));
const madeOrRuined = r.items && (r.items.some((x: string) => x.startsWith("knife:")) || r.metal > 0);
process.exit(r.error || !r.sheet || r.handAfter !== null || r.begins !== 3 || r.activity !== "make" || !r.done || !madeOrRuined ? 1 : 0);
