// Sandbox check of the market stall panel: starts from a saved game standing next to the stall.
// Run from game/: ../tools/node_modules/.bin/tsx run-stall.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const w = newWorld(11);
const p = player(w);
p.x = 16;
p.y = 10;
w.core.now = 9 * 36000;
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = { open: click("Trade at the stall") };
  await wait(300);
  out.rows = Array.from(document.querySelectorAll("button")).map((b) => b.textContent).filter((t) => /^(Buy|Sell)/.test(t || ""));
  out.bought = click("Buy 3 cp");
  await wait(300);
  out.sellOffered = Array.from(document.querySelectorAll("button")).some((b) => /^Sell/.test(b.textContent || ""));
  out.purse = host.variables.uw_ents.player.coins;
  out.bread = host.variables.uw_ents.player.inv.bread;
  out.stock = host.variables.uw_regions["sallow-mid"].stock.bread;
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-stall.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r));
process.exit(r.error || !r.bought || r.bread !== 3 ? 1 : 0);
