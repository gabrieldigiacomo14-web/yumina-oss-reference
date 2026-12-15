// Sandbox check of the thief in the night (DEC-0063): woken to someone in the room, the character
// answers through the interface, and the night ends one way or another.
// Run from game/: ../tools/node_modules/.bin/tsx run-night.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { BED } from "./src/night.ts";

const setup = () => {
  const w = newWorld(8);
  const p = player(w) as any;
  w.core.now = 20 * 864000 + 3 * 36000;
  w.core.q = w.core.q.filter((e: any) => e[0] >= w.core.now);
  for (const k of ["region.day", "dawn", "regen"]) if (!w.core.q.some((e: any) => e[2] === k)) w.core.q.push([w.core.now + 600, w.core.seq++, k, "world"]);
  w.core.q.sort((a: any, b: any) => a[0] - b[0] || a[1] - b[1]);
  const n = Object.values(w.ents).find((e: any) => e.kind === "npc" && e.hh && !e.dead) as any;
  Object.assign(n, { held: true, intruding: true, x: BED[0] - 1, y: BED[1], path: [] });
  Object.assign(p, { x: BED[0], y: BED[1], coins: 60, pending: "intruder", intruder: { id: n.id, coins: 40, bread: 0 }, act: null, activity: null, path: [] });
  return changedVars(w, {});
};

const answer = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = {};
  out.panel = (document.body.textContent || "").includes("in your room in the night");
  out.offered = ["Talk", "Take hold of them", "Let them go", "Shout"].every((l) => Array.from(document.querySelectorAll("button")).some((x) => (x.textContent || "") === l));
  out.clicked = click("Let them go");
  await wait(500);
  const pl = host.variables.uw_ents.player;
  out.over = pl.pending !== "intruder" && !pl.intruder;
  out.said = (document.body.textContent || "").includes("the latch clicks");
  return out;
};
const code = bundle("index.tsx", cardFiles());
const a = await runInSandbox(code, { call: answer.toString(), mount: true, variables: setup(), screenshot: "dist/p2-night.png", viewport: { width: 390, height: 844 } } as any);
console.log(JSON.stringify({ a }));
process.exit(a.error || !a.panel || !a.offered || !a.clicked || !a.over || !a.said ? 1 : 0);
