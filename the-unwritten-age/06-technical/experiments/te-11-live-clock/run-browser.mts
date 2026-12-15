// Run: ../../../tools/node_modules/.bin/tsx run-browser.mts
import { readFileSync } from "node:fs";
import { bundle, cardBytes, collect } from "../../../tools/bundle.mts";
import { runInSandbox } from "../../../tools/sandbox.mts";

const files: Record<string, string> = {};
collect("../../../uwe/src", "uwe/src/", files, (n) => n !== "index.ts");
files["uwe/test/scenario.ts"] = readFileSync("../../../uwe/test/scenario.ts", "utf8");
files["index.tsx"] = readFileSync("browser-entry.tsx", "utf8");
let T = Date.now();
const code = bundle("index.tsx", files);
console.log("bundle ms", Date.now() - T);
T = Date.now();
console.log("source bytes:", cardBytes(files), "assembled bytes:", code.length);
const result = await runInSandbox(code, { call: "__te11", screenshot: "te11.png", viewport: { width: 390, height: 844 } });
console.log("browser ms", Date.now() - T);
console.log(JSON.stringify(result, null, 1));
process.exit(0);
