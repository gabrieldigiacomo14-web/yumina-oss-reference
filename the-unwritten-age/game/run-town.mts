// Sandbox screenshot of East Lane at mid-morning with its people about, for a look at the larger map.
// Run from game/: ../tools/node_modules/.bin/tsx run-town.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { advanceExactly } from "../uwe/src/engine.ts";
import { cardFiles } from "./build.mts";
import { createGame, newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const g = createGame();
const w = newWorld(11);
const p = player(w);
p.items.push({ id: "tc", form: "cloak", mats: ["wool"], q: 2, cond: 100, max: 100 });
p.worn.push("tc");
advanceExactly(g.engine, w, 18 * 36000); // the first evening: people at the alehouse
p.x = 15;
p.y = 29;
const vars = changedVars(w, {});
const drive = async () => {
  await new Promise((r) => setTimeout(r, 600));
  return { people: (document.body.textContent || "").length > 0 };
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-town.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r));
process.exit(r.error ? 1 : 0);
