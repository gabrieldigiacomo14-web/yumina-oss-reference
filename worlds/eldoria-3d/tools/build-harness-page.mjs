// Bundles tools/harness-entry.tsx into <outDir>/harness.js and the three.js r180 kit (tools/harness-three-kit.ts, the
// stand-in for Yumina's built-in loadThree()) into <outDir>/three-kit.js, next to an index.html, the built world JSON,
// the character models and assets.json (asset id -> file, from assets/models/yumina-assets.json) for the mock fetchAsset.
//   node tools/build-harness-page.mjs <outDir> <path to the three@0.180.0 package directory>
import { build } from "../../../node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild/lib/main.js";
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const HERE = path.dirname(fileURLToPath(import.meta.url)); const ROOT = path.dirname(HERE); const REPO = path.resolve(ROOT, "../..");
const [outDir, threeDir] = process.argv.slice(2);
if (!outDir || !threeDir || !fs.existsSync(path.join(threeDir, "package.json"))) { console.error("usage: build-harness-page.mjs <outDir> <three@0.180.0 package dir>"); process.exit(2); }
const threeVersion = JSON.parse(fs.readFileSync(path.join(threeDir, "package.json"), "utf8")).version;
if (threeVersion !== "0.180.0") console.warn("warning: Yumina ships three 0.180.0; the harness was given " + threeVersion);
fs.mkdirSync(outDir, { recursive: true });
await build({ entryPoints: [path.join(HERE, "harness-three-kit.ts")], bundle: true, outfile: path.join(outDir, "three-kit.js"), format: "iife", alias: { three: path.resolve(threeDir) }, logLevel: "error" });
await build({ entryPoints: [path.join(HERE, "harness-entry.tsx")], bundle: true, outfile: path.join(outDir, "harness.js"), format: "iife", jsx: "automatic", alias: { "@": path.join(REPO, "packages/app/src") }, nodePaths: [path.join(REPO, "packages/app/node_modules")], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error" });
fs.copyFileSync(path.join(ROOT, "dist/eldoria-3d.json"), path.join(outDir, "eldoria-3d.json"));
fs.mkdirSync(path.join(outDir, "models"), { recursive: true }); for (const f of fs.readdirSync(path.join(ROOT, "assets/models")).filter((f) => f.endsWith(".glb"))) fs.copyFileSync(path.join(ROOT, "assets/models", f), path.join(outDir, "models", f));
const reg = path.join(ROOT, "assets/models/yumina-assets.json"); const assets = {};
if (fs.existsSync(reg)) for (const e of Object.values(JSON.parse(fs.readFileSync(reg, "utf8")))) assets[e.asset] = e.file;
fs.writeFileSync(path.join(outDir, "assets.json"), JSON.stringify(assets));
fs.writeFileSync(path.join(outDir, "index.html"), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;height:100%}</style><script src="three-kit.js"></script></head><body><div id="root"></div><script>window.__presetVars = JSON.parse(localStorage.getItem("preset") || "null") || {};</script><script src="harness.js"></script></body></html>`);
console.log("harness ready in", outDir, "(three " + threeVersion + ")");
