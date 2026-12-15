// Sandbox check of the conversation panel. Run from game/: ../tools/node_modules/.bin/tsx run-talk.mts
// (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { createGame, newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const g = createGame();
const w = newWorld(8);
g.engine.advanceTo(w, w.core.now + 10);
const p = player(w) as any;
const mira = w.ents.mira as any;
// Mira stays where she is for the check: her schedule is cleared.
mira.path = [];
p.x = mira.x - 1;
p.y = mira.y;
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const buttons = () => Array.from(document.querySelectorAll("button")).map((b) => b.textContent || "");
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "") === label);
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(300);
  click("⏸ Pause") || click("Pause");
  const canvas = document.querySelector("canvas") as HTMLCanvasElement;
  const r = canvas.getBoundingClientRect();
  const pl = host.variables.uw_ents.player, m = host.variables.uw_ents.mira;
  // The view is 15 x 13 tiles centred on the player when away from the edges.
  const fx = 0.5 + (m.x - pl.x) / 15, fy = 0.5 + (m.y - pl.y) / 13;
  canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, bubbles: true }));
  await wait(300);
  const out: any = { panel: buttons().filter((t) => /^Ask|^Give|^Leave/.test(t)) };
  out.asked = click("Ask: The fen");
  await wait(1200);
  const ents = host.variables.uw_ents;
  out.sowWarned = ents.sow.warned === true;
  out.journal = (ents.player.journal || []).length;
  out.fam = ents.mira.rel.fam;
  out.gave = click("Give a small loaf");
  await wait(900);
  out.aff = host.variables.uw_ents.mira.rel.aff;
  out.bread = host.variables.uw_ents.player.inv.bread;
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-talk.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r));
process.exit(r.error || !r.asked || !r.sowWarned || !r.gave ? 1 : 0);
