// Sandbox check of the fight panel: starts from a saved game at the moment the sow charges.
// Run from game/: ../tools/node_modules/.bin/tsx run-fight.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { createGame, newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const g = createGame();
const w = newWorld(3);
const p = player(w);
p.x = 24;
p.y = 14;
for (let i = 0; i < 2; i++) {
  g.engine.exec(w, { type: "go", actor: "player", x: 32, y: 14 });
  g.engine.advanceTo(w, w.core.now + 600);
}
if (p.pending !== "fight") throw new Error("setup did not reach the fight");
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const buttons = () => Array.from(document.querySelectorAll("button")).map((b) => b.textContent || "");
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "") === label);
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(500);
  const out: any = { panel: buttons().filter((t) => ["Guard", "Strike", "Back away"].includes(t)), otherActions: buttons().filter((t) => /Rest|Ember|Gather/.test(t)) };
  out.guard = click("Guard");
  await wait(900);
  out.afterGuard = buttons().filter((t) => ["Guard", "Strike", "Back away"].includes(t)).length;
  let n = 0;
  while (n++ < 8 && click("Back away")) await wait(700);
  await wait(600);
  const pl = host.variables.uw_ents.player;
  out.fightOver = !pl.fight;
  out.pending = pl.pending ?? null;
  out.wounds = pl.body.wounds.map((x: any) => x.severity);
  out.bleeding = pl.body.bleeding;
  out.bind = buttons().includes("Bind your wounds");
  out.lastLines = Array.from(document.querySelectorAll("div")).map((d) => d.textContent || "").filter((t) => /^\d\d:\d\d /.test(t)).slice(-4);
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-fight.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r, null, 1));
process.exit(r.error || r.panel.length !== 3 || !r.fightOver ? 1 : 0);
