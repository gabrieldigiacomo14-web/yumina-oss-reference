// Sandbox check of the declared AIs (DEC-0065), with a stand-in for api.callAi: the player's own words
// go to the judge and its checked fields go to the engine; at the end of a leap the Chronicler's line
// is kept in the journal. Without callAi the box for words is not shown (the earlier checks cover that).
// Run from game/: ../tools/node_modules/.bin/tsx run-voice.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";
import { BED } from "./src/night.ts";
import { region } from "./src/market.ts";
import { CHRONICLER, JUDGE } from "./src/voice.ts";

const ai = {
  [JUDGE]: { text: "", fields: { approach: "kindness", fit: 17, gist: "that you will not shame them" }, fallback: false },
  [CHRONICLER]: { text: "Seven days at Dorn's bellows. My hands are harder than they were.", fields: {}, fallback: false },
};
const intruder = () => {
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
const leap = () => {
  const w = newWorld(3);
  (region(w).com as any).bellowsSound = 30;
  Object.assign(player(w) as any, { x: 14, y: 6 });
  return changedVars(w, {});
};

const speak = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await wait(400);
  const out: any = {};
  const box = document.querySelector("input") as HTMLInputElement | null;
  out.box = !!box;
  if (box) {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    set.call(box, "Keep it. Feed the children. Come to me first next time.");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await wait(200);
  const b = Array.from(document.querySelectorAll("button")).find((x) => x.textContent === "Talk") as HTMLButtonElement;
  b?.click();
  await wait(600);
  out.called = host.aiCalls.map((c: any) => c.name);
  out.noNumbers = host.aiCalls.length > 0 && !/\d/.test(host.aiCalls[0].input.person);
  out.over = host.variables.uw_ents.player.pending !== "intruder";
  out.heard = (document.body.textContent || "").includes("hears: that you will not shame them");
  return out;
};
const live = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await wait(400);
  (Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes("… for a week")) as HTMLButtonElement)?.click();
  for (let i = 0; i < 240 && host.variables.uw_ents.player.routine !== null && host.variables.uw_ents.player.routine !== undefined; i++) await wait(250);
  for (let i = 0; i < 20 && !(host.variables.uw_ents.player.diary ?? []).length; i++) await wait(250);
  const out: any = {};
  out.called = host.aiCalls.map((c: any) => c.name);
  out.diary = (host.variables.uw_ents.player.diary ?? []).map((d: any) => d.text);
  out.shown = (document.body.textContent || "").includes("My hands are harder");
  return out;
};
const code = bundle("index.tsx", cardFiles());
const a = await runInSandbox(code, { call: speak.toString(), mount: true, variables: intruder(), ai, screenshot: "dist/p2-voice.png", viewport: { width: 390, height: 844 } } as any);
const b = await runInSandbox(code, { call: live.toString(), mount: true, variables: leap(), ai, viewport: { width: 390, height: 844 }, timeoutMs: 90000 } as any);
console.log(JSON.stringify({ a, b }));
process.exit(a.error || b.error || !a.box || a.called[0] !== JUDGE || !a.noNumbers || !a.over || !a.heard || !b.called.includes(CHRONICLER) || b.diary.length !== 1 || !b.shown ? 1 : 0);
