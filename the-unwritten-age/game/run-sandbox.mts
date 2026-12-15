// Plays the built card in the local sandbox (Chromium + Yumina's CSP; NOT hosted Yumina)
// and saves a screenshot. Run from game/: ../tools/node_modules/.bin/tsx run-sandbox.mts
import { mkdirSync } from "node:fs";
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";

const code = bundle("index.tsx", cardFiles());
mkdirSync("dist", { recursive: true });

// Runs inside the iframe. Drives the interface the way a player would.
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (!b) return false;
    (b as HTMLButtonElement).click();
    return true;
  };
  const canvas = document.querySelector("canvas") as HTMLCanvasElement;
  const tap = (fx: number, fy: number) => {
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, bubbles: true }));
  };
  const log = () => Array.from(document.querySelectorAll("div")).map((d) => d.textContent || "").filter((t) => /^\d\d:\d\d /.test(t));
  const out: any = { steps: [] };
  await wait(500);
  out.hud0 = (document.querySelector("span") || {}).textContent;
  tap(0.9, 0.1); // walk north-east
  await wait(2500);
  out.steps.push(["ember", click("Ember Hand")]);
  await wait(100);
  tap(0.5, 0.42); // a tile next to the player (the view is centred on the player when away from edges)
  await wait(1500);
  out.steps.push(["rest", click("Rest")]);
  await wait(1500);
  out.steps.push(["stop", click("Stop resting")]);
  // Put the character beside the stall by a direct "go" tap is slow; instead check the stall panel via its button once near.
  out.steps.push(["sheet", click("Sheet")]);
  await wait(400);
  out.log = log().slice(-8);
  out.hud1 = (document.querySelector("span") || {}).textContent;
  out.saves = host.saves.length;
  out.saveBytes = host.saves.reduce((n: number, s: any) => n + s.bytes, 0);
  out.largestSave = Math.max(0, ...host.saves.map((s: any) => s.bytes));
  out.savedKeys = Array.from(new Set(host.saves.flatMap((s: any) => s.keys)));
  out.core = host.variables.uw_core ? { now: host.variables.uw_core.now, done: host.variables.uw_core.done } : null;
  out.variables = host.variables;
  return out;
};

const first = await runInSandbox(code, { call: drive.toString(), mount: true, screenshot: "dist/p0.png", viewport: { width: 390, height: 844 } });
if (first.error) {
  console.log(first.error);
  process.exit(1);
}
const vars = first.variables;
delete first.variables;
console.log(JSON.stringify(first, null, 1));

// Second run: start from the saved variables, as after closing and reopening the game.
const resume = async (host: any) => {
  await new Promise((r) => setTimeout(r, 600));
  return { hud: (document.querySelector("span") || {}).textContent, lines: Array.from(document.querySelectorAll("div")).map((d) => d.textContent || "").filter((t) => /^\d\d:\d\d /.test(t)).length };
};
const second = await runInSandbox(code, { call: resume.toString(), mount: true, variables: vars, viewport: { width: 390, height: 844 } });
console.log("resumed:", JSON.stringify(second));
process.exit(0);
