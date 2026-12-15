// Bundles card files with Yumina's own compiler (read from this checkout, unchanged),
// so a local build behaves like the platform's. Not shipped with the game.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { assembleBundle } from "./.yc/compile.ts";

/** Collect source files under `dir` into a card file map, with `prefix` as the card folder. */
export function collect(dir: string, prefix: string, out: Record<string, string> = {}, filter: (name: string) => boolean = () => true): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) collect(p, prefix + name + "/", out, filter);
    else if (/\.(ts|tsx|js)$/.test(name) && !/\.test\.ts$/.test(name) && filter(name)) out[prefix + name] = readFileSync(p, "utf8");
  }
  return out;
}

export function bundle(entryFile: string, files: Record<string, string>): string {
  const r = assembleBundle({ entryFile, files });
  if (r.error || !r.code) throw new Error("Bundle failed: " + r.error + " " + JSON.stringify(r.fileErrors));
  return r.code;
}

export function cardBytes(files: Record<string, string>): number {
  return Object.values(files).reduce((n, s) => n + Buffer.byteLength(s), 0);
}
