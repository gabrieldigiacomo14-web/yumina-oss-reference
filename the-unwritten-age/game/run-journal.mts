// Sandbox check of the journal: what the character knows, by stage and by how it was learned.
// Run from game/: ../tools/node_modules/.bin/tsx run-journal.mts   (local sandbox; not hosted Yumina)
import { bundle } from "../tools/bundle.mts";
import { runInSandbox } from "../tools/sandbox.mts";
import { cardFiles } from "./build.mts";
import { newWorld, player } from "./src/rules.ts";
import { changedVars } from "./src/store.ts";

const w = newWorld(11);
const p = player(w);
const mira = w.ents.mira as any;
p.x = mira.x + 1;
p.y = mira.y;
const vars = changedVars(w, {});
const drive = async (host: any) => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = (label: string) => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => (x.textContent || "").startsWith(label));
    if (b) (b as HTMLButtonElement).click();
    return !!b;
  };
  await wait(400);
  const out: any = { open: click("Journal") };
  await wait(300);
  out.titles = Array.from(document.querySelectorAll("b")).map((b) => b.textContent);
  out.text = (document.body.textContent || "").includes("Bog iron: tough, takes a fair edge, rusts.");
  out.closed = click("Close journal");
  await wait(200);
  return out;
};
const r = await runInSandbox(bundle("index.tsx", cardFiles()), { call: drive.toString(), mount: true, variables: vars, screenshot: "dist/p1-journal.png", viewport: { width: 390, height: 844 } });
console.log(JSON.stringify(r));
process.exit(r.error || !r.open || !r.text || !(r.titles || []).includes("bog iron") ? 1 : 0);
