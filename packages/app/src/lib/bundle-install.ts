import { COMPOSED_MARKER, USER_ROOT_PATH, type BundleSettingField } from "@yumina/engine";

// The merge helpers live in the engine so the server runs the same code.
export { remapBundleAssets, remapSettings, remapVariableIdsInCode } from "@yumina/engine";
export type { MergeBundleOptions, VariableConflictChoice } from "@yumina/engine";

// ── Settings values ─────────────────────────────────────────────────

const pathParts = (path: string | undefined) => (path ? path.split(".").filter(Boolean) : []);

/** The value a settings field shows: the variable's defaultValue, at `path`. */
export function readSettingValue(defaultValue: unknown, path?: string): unknown {
  let cur: unknown = defaultValue;
  for (const key of pathParts(path)) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

/** `defaultValue` with `value` written at `path`, copied rather than changed. */
export function writeSettingValue(defaultValue: unknown, path: string | undefined, value: unknown): unknown {
  const parts = pathParts(path);
  if (parts.length === 0) return value;
  const base = defaultValue !== null && typeof defaultValue === "object" && !Array.isArray(defaultValue)
    ? (defaultValue as Record<string, unknown>)
    : {};
  const [head, ...rest] = parts;
  return { ...base, [head!]: writeSettingValue(base[head!], rest.join("."), value) };
}

/** What uploading `fileName` (now asset `assetId`) to an asset field writes:
 *  a list of (path, value) pairs, applied in order. */
export function assetFieldWrites(
  field: BundleSettingField,
  fileName: string,
  assetId: string,
): Array<{ path: string | undefined; value: unknown }> {
  const ext = fileName.includes(".") ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase() : "";
  const rule = (field.extensionRules ?? []).find((r) => r.ext.replace(/^\./, "").toLowerCase() === ext);
  const ref = `@asset:${assetId}`;
  if (!rule) return [{ path: field.path, value: ref }];
  return [{ path: rule.path ?? field.path, value: ref }, ...(rule.also ?? []).map((a) => ({ path: a.path, value: a.value }))];
}

// ── Export ──────────────────────────────────────────────────────────

/**
 * The part of a card's interface that is the author's own, for exporting as
 * a pack. A card that has packs installed has a generated composer as its
 * index and other packs under `_bundles/<slug>/`: exported whole, those
 * nested as `_bundles/_bundles/...` once the new pack was installed somewhere
 * else. The author's root (`__user-root.tsx`) is the pack's entry, with their
 * other files; other packs' folders and the composer stay behind.
 */
export function authorOwnInterface<T extends { entryFile: string; files: Record<string, string> }>(
  root: T,
): { root: T; leftOut: string[] } {
  const index = root.files["index.tsx"];
  const composed = typeof index === "string" && index.startsWith(COMPOSED_MARKER);
  const packFolders = new Set<string>();
  for (const path of Object.keys(root.files)) {
    const m = /^_bundles\/([^/]+)\//.exec(path);
    if (m) packFolders.add(m[1]!);
  }
  if (!composed && packFolders.size === 0) return { root, leftOut: [] };
  const files: Record<string, string> = {};
  for (const [path, code] of Object.entries(root.files)) {
    if (path.startsWith("_bundles/")) continue;
    if (composed && path === "index.tsx") continue;
    files[path] = code;
  }
  const entryFile = composed && files[USER_ROOT_PATH] !== undefined ? USER_ROOT_PATH : root.entryFile;
  return { root: { ...root, entryFile, files }, leftOut: [...packFolders].sort() };
}
