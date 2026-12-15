// The Yumina adapter's storage half: the world is split into save domains, each
// stored in its own card variable, and only changed domains are sent (ADR-0003, TE-11).
import { stableStringify } from "../../uwe/src/hash.ts";
import type { World } from "../../uwe/src/world.ts";

export const DOMAINS = ["core", "ents", "maps", "contracts", "log"];
export const VAR_PREFIX = "uw_";
export const AI_VIEW_VAR = "uw_ai_view";

/** Rebuild a world from card variables, or null when no game has been saved. */
export function loadWorld(vars: Record<string, unknown> | undefined): World | null {
  const core = vars && (vars[VAR_PREFIX + "core"] as any);
  if (!core || typeof core !== "object" || typeof core.v !== "number" || !Array.isArray(core.q)) return null;
  const w: any = { regions: {} };
  for (const d of DOMAINS) {
    const v = (vars as any)[VAR_PREFIX + d];
    if (v === undefined || v === null) return null;
    w[d] = JSON.parse(JSON.stringify(v));
  }
  return w as World;
}

/** The variables that changed since the last call. `last` remembers what was sent. */
export function changedVars(w: World, last: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const d of DOMAINS) {
    const s = stableStringify(w[d]);
    if (last[d] !== s) {
      last[d] = s;
      out[VAR_PREFIX + d] = JSON.parse(s);
    }
  }
  return out;
}
