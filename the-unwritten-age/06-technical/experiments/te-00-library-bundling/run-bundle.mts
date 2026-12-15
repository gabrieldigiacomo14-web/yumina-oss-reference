import { readFileSync, writeFileSync } from "node:fs";
// yc/ = a copy of packages/shared/src/card-code/*.ts from yumina-oss-reference (AGPL-3.0; not committed here)
import { assembleBundle } from "./yc/compile.ts";
const libs = ["rot","xstate","yuka","noise","pixi"];
const files: Record<string,string> = {};
for (const l of libs) files[`lib/${l}.js`] = readFileSync(`libs/${l}.js`,"utf8");
files["index.tsx"] = `
import * as ROT from "./lib/rot";
import { createMachine, createActor } from "./lib/xstate";
import * as YUKA from "./lib/yuka";
import { createNoise2D } from "./lib/noise";
import * as PIXI from "./lib/pixi";
function probe() {
  ROT.RNG.setSeed(42); const a = ROT.RNG.getUniform();
  const m = createMachine({ id:"d", initial:"day", states:{ day:{ on:{ NEXT:"night"}}, night:{}}});
  const act = createActor(m).start(); act.send({type:"NEXT"});
  const v = new YUKA.Vector3(1,2,3).length();
  const n = createNoise2D(() => 0.5)(0.3,0.7);
  return { rot:a, xstate: act.getSnapshot().value, yuka:v, noise:n, pixi: typeof PIXI.Application };
}
(globalThis as any).__probe = probe;
(globalThis as any).__pixi = async () => {
  const app = new PIXI.Application(); await app.init({ width: 390, height: 844, preference: "webgl", background: "#203040" });
  document.body.appendChild(app.canvas);
  const g = new PIXI.Graphics().rect(0,0,16,16).fill(0xffcc66); const tex = app.renderer.generateTexture(g);
  for (let i=0;i<2000;i++){ const s=new PIXI.Sprite(tex); s.x=(i%50)*8; s.y=Math.floor(i/50)*20; app.stage.addChild(s); }
  const t0=performance.now(); let frames=0; await new Promise<void>(r=>{ app.ticker.add(()=>{ frames++; app.stage.children.forEach((c:any)=>c.rotation+=0.01); if(performance.now()-t0>2000){ r(); }}); });
  return { renderer: app.renderer.name, fps: Math.round(frames/((performance.now()-t0)/1000)), sprites: app.stage.children.length };
};
export default function App(){ return null; }
`;
const r = assembleBundle({ entryFile: "index.tsx", files });
console.log("error:", r.error, "fileErrors:", r.fileErrors ? Object.keys(r.fileErrors) : null, "bytes:", r.code?.length);
if (r.code) writeFileSync("assembled.js", r.code);
