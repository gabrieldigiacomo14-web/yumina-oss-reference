// Sandbox check of theft at the stall: pocket a good under the keeper's eye, then answer them.
// Run from game/: ../tools/node_modules/.bin/tsx run-theft.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { keeperOf } from "./src/theft.ts";

const w = newWorld(11);
const p = player(w);
const k = keeperOf(w) as any;
if (!k) throw new Error("seed 11 has no stall keeper");
[p.x, p.y, k.x, k.y] = [15, 9, 17, 9];
p.coins = 40;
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
  out.watching = (document.body.textContent || "").includes("watching the crossroads");
  out.pocketed = click("Pocket one");
  await wait(400);
  out.caught = (document.body.textContent || "").includes("has caught you out");
  out.choices = Array.from(document.querySelectorAll("button")).map((b) => b.textContent).filter((t) => /^(Pay|Deny it|Fight)$/.test(t || ""));
  out.paid = click("Pay");
  await wait(400);
  const pl = host.variables.uw_ents.player;
  out.pending = pl.pending ?? null;
  out.purse = pl.coins;
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-theft.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r));
process.exit(r.error || !r.caught || r.choices.length !== 3 || r.pending !== null || !(r.purse < 40) ? 1 : 0);
