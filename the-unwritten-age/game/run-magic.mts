// Sandbox check of composing a working: parts chosen, a place tapped, overdraw disclosed and taken.
// Run from game/: ../tools/node_modules/.bin/tsx run-magic.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const w = newWorld(11);
const p = player(w);
p.x = 12;
p.y = 11;
p.mana = 2;
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").trim() === label);
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  const canvas = document.querySelector("canvas") as HTMLCanvasElement;
  const tap = (fx: number, fy: number) => {
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, bubbles: true }));
  };
  const me = () => host.variables.uw_ents.player;
  const body = () => document.body.textContent || "";
  await wait(400);
  const out: any = { open: click("Compose a working") };
  await wait(200);
  out.field = click("spread wide");
  await wait(150);
  out.strong = click("strong");
  await wait(150);
  out.untaught = body().includes("Untaught");
  out.where = click("Choose where");
  await wait(150);
  tap(0.5, 0.58); // the tile just south of the character, who stands at the centre of the view
  await wait(250);
  out.disclosed = body().includes("more than you hold") && body().includes("for good");
  out.noPlainDo = !Array.from(document.querySelectorAll("button")).some((b) => b.textContent === "Do it");
  out.did = click("Overdraw and do it");
  await wait(5000);
  out.mana = me().mana;
  out.strain = me().strain;
  out.cap = me().manaCap;
  out.hud = Array.from(document.querySelectorAll("span")).map((s) => s.textContent).find((t) => (t || "").includes("Mana"));
  out.log = host.variables.uw_log.filter((e: any) => e.k === "say").slice(-3).map((e: any) => e.d);
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-magic.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r, null, 1));
process.exit(r.error || !r.open || !r.disclosed || !r.noPlainDo || !r.did || r.mana !== 0 || !(r.strain > 30) || r.cap !== 19 ? 1 : 0);
