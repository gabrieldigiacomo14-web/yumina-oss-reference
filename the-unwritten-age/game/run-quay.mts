// Sandbox check of the Sallowmouth quay (DEC-0057): a traveller on the quay trades at the market
// through the interface, then takes a barge home from the mooring and arrives at the Hollin landing.
// Run from game/: ../tools/node_modules/.bin/tsx run-quay.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { PORT_MAP } from "./src/port.ts";

const setup = (x: number, y: number) => {
  const w = newWorld(5);
  const p = player(w) as any;
  // Mid-morning of the fourth day, standing on the quay: the queued events of the first days are left behind.
  w.core.now = 3 * 864000 + 9 * 36000;
  w.core.q = w.core.q.filter((e: any) => e[0] >= w.core.now);
  for (const k of ["region.day", "dawn", "regen"]) if (!w.core.q.some((e: any) => e[2] === k)) w.core.q.push([w.core.now + 600, w.core.seq++, k, "world"]);
  w.core.q.sort((a: any, b: any) => a[0] - b[0] || a[1] - b[1]);
  Object.assign(p, { map: PORT_MAP, x, y, away: { to: "sallowmouth", since: 0 }, pending: null, act: null, activity: null, path: [], coins: 500 });
  return changedVars(w, {});
};

const market = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  out.offered = click("Trade at the quay market");
  await wait(300);
  out.panel = (document.body.textContent || "").includes("The quay market");
  const before = host.variables.uw_ents.player.coins;
  out.bought = click("Buy ");
  await wait(400);
  out.paid = before - host.variables.uw_ents.player.coins;
  return out;
};
const home = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  out.home = click("Take a barge home to Hollin");
  await wait(400);
  for (let i = 0; i < 120 && host.variables.uw_ents.player.away; i++) await wait(250);
  const pl = host.variables.uw_ents.player;
  out.homeAgain = !pl.away && pl.map === "hollin-east" && pl.x === 1 && pl.y === 8;
  return out;
};
const code = bundle("index.tsx", cardFiles());
const a = await runInSandbox(code, { call: market.toString(), mount: true, variables: setup(16, 13), screenshot: "dist/p2-quay.png", viewport: { width: 390, height: 844 } } as any);
const b = await runInSandbox(code, { call: home.toString(), mount: true, variables: setup(3, 4), viewport: { width: 390, height: 844 }, timeout: 60000 } as any);
console.log(JSON.stringify({ a, b }));
process.exit(a.error || b.error || !a.offered || !a.panel || !a.bought || !(a.paid > 0) || !b.home || !b.homeAgain ? 1 : 0);
