// Sandbox check of the quick start (DEC-0061): a brand-new game opens on the eight questions; three
// are answered by hand, then "Decide for me" finishes, and the clock is free to run.
// Run from game/: ../tools/node_modules/.bin/tsx run-origin.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";

const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const text = () => document.body.textContent || "";
  const clickAt = (i: number) => {
    const bs = Array.from(document.querySelectorAll("button")) as HTMLButtonElement[];
    const first = bs.findIndex((b) => !["Pause", "Sheet", "Journal"].some((x) => (b.textContent || "").includes(x)));
    bs[first + i]?.click();
  };
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").includes(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(500);
  const out: any = {};
  out.asked = text().includes("Before Hollin (1 of 8)");
  for (let i = 0; i < 3; i++) {
    clickAt(1);
    await wait(200);
  }
  out.third = text().includes("(4 of 8)");
  out.decided = click("Decide for me");
  await wait(600);
  const p = host.variables.uw_ents?.player;
  out.begun = !!p && p.pending == null;
  out.skills = p?.skills;
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: {}, screenshot: "dist/p2-origin.png", viewport: { width: 390, height: 844 } } as any);
console.log(JSON.stringify(r));
process.exit(r.error || !r.asked || !r.third || !r.decided || !r.begun ? 1 : 0);
