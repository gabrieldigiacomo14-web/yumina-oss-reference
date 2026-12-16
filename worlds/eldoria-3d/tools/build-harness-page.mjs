// Bundles tools/harness-entry.tsx into <outDir>/harness.js and the three.js r180 kit (tools/harness-three-kit.ts, the
// stand-in for Yumina's built-in loadThree()) into <outDir>/three-kit.js, next to an index.html, the built world JSON,
// the manifest's files and assets.json (asset id -> file, from assets/manifest.json) for the mock fetchAsset, plus a small
// test picture (asset id "harness-test-png") for the asset-store scenarios.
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
const man = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/manifest.json"), "utf8")); const assets = {};
for (const e of Object.values(man.assets)) { if (!e.file || !e.asset) continue; const dst = path.join(outDir, e.file); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(ROOT, "assets", e.file), dst); assets[e.asset] = e.file; }
// a 4x4 picture, built by hand so the harness needs no image library (PNG: signature, IHDR, IDAT, IEND)
{ const zlib = await import("zlib"); const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(4, 0); ihdr.writeUInt32BE(4, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(4 * 13); for (let y = 0; y < 4; y++) { raw[y * 13] = 0; for (let x = 0; x < 4; x++) raw.set([180, 120, 60], y * 13 + 1 + x * 3); }
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  fs.mkdirSync(path.join(outDir, "test"), { recursive: true }); fs.writeFileSync(path.join(outDir, "test/test.png"), png); assets["harness-test-png"] = "test/test.png"; }
fs.writeFileSync(path.join(outDir, "assets.json"), JSON.stringify(assets));
fs.writeFileSync(path.join(outDir, "index.html"), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;height:100%}</style><script src="three-kit.js"></script></head><body><div id="root"></div><script>window.__presetVars = JSON.parse(localStorage.getItem("preset") || "null") || {};</script><script src="harness.js"></script></body></html>`);
console.log("harness ready in", outDir, "(three " + threeVersion + ")");
