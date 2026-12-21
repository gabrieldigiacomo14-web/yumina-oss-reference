/**
 * Resource packs in a card, the pure part: putting a pack in, taking it out,
 * and moving an install to a newer version of its pack while keeping what the
 * card's author made of it. The editor runs these on its draft; the server
 * runs the same code to tell, without opening the editor, which of a person's
 * cards a pack update would change and whether it can go in untouched.
 */
import type { AudioTrack, BundleSettingField, EntryFolder, InstalledBundle, Rule, Variable, WorldDefinition, WorldEntry, YuminaBundle } from "../types/index.js";
import type { Reaction } from "../events/types.js";
import { compileUiDoc } from "../ui-doc/compile.js";
import { deriveSectionDefaultsForEntry } from "../entries/section-defaults.js";
import { customUIToRootFiles } from "../migration/migrate-v1-to-v2.js";
import { remapReactionReferences } from "../reactions/remap.js";
import { BUNDLE_NS_RE, COMPOSED_MARKER, USER_ROOT_PATH, generateComposedIndex, readComposedLayout } from "./composed-index.js";

const DEFAULT_ROOT_ENTRY_TSX = `export default function MyWorld() {\n  return <Chat />;\n}`;

/** How a resource pack goes into a card (see mergeBundleIntoWorld). */
export interface MergeBundleOptions {
  /** Install into this situation: the pack's entries, folders and behaviours
   *  that have no situation of their own belong to it. */
  worldbookId?: string;
  /** The pack's interface: composed beside the card's (default), replacing
   *  the card's screen, or not taken at all. */
  interface?: "compose" | "replace" | "skip";
  /** Pack asset id → this card's copy, from the server's asset import. */
  assetMap?: Record<string, string>;
  /** A same-name variable already in the card, per pack variable id: use the
   *  card's ("merge"), or add the pack's beside it under `name` ("keep").
   *  Absent: the pack's is added as "name (1)". A "merge" with `targetId`
   *  points the pack's variable at that one of the card's, whatever its name. */
  variableConflicts?: Record<string, VariableConflictChoice>;
  /** Updating an install in place: keep its id (and colour) so its frame,
   *  layout and settings stay where they were. */
  installId?: string;
  colorKey?: string;
}

export type VariableConflictChoice = { mode: "merge"; targetId?: string } | { mode: "keep"; name?: string };

const ASSET_REF_GLOBAL = /@asset:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
const bareAssetId = (id: string) => id.replace(/^@asset:/, "");

/** Every `@asset:<pack id>` the map knows, rewritten to this card's copy,
 *  anywhere in the pack (entries, variable defaults, interface files). */
export function remapBundleAssets(bundle: YuminaBundle, map: Record<string, string> | undefined): YuminaBundle {
  if (!map || Object.keys(map).length === 0) return bundle;
  const lookup = new Map(Object.entries(map).map(([from, to]) => [bareAssetId(from).toLowerCase(), bareAssetId(to)]));
  const text = JSON.stringify(bundle).replace(ASSET_REF_GLOBAL, (whole, id: string) => {
    const to = lookup.get(id.toLowerCase());
    return to ? `@asset:${to}` : whole;
  });
  return JSON.parse(text) as YuminaBundle;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A pack's interface reads its variables by id. When the card keeps a
 *  variable under another id (merged into the card's own, or added beside a
 *  same-name one) the pack's own files are pointed at the id it now has:
 *  `variables.<id>`, and the id as a whole string literal. */
export function remapVariableIdsInCode(code: string, map: ReadonlyMap<string, string>): string {
  let out = code;
  for (const [from, to] of map) {
    if (from === to || from.length < 2) continue;
    const id = escapeRe(from);
    out = out
      .replace(new RegExp(`(["'\`])${id}\\1`, "g"), (_m, q: string) => `${q}${to}${q}`)
      .replace(new RegExp(`\\bvariables(\\?)?\\.${id}(?![\\w$])`, "g"), (_m, optional?: string) =>
        /^[A-Za-z_$][\w$]*$/.test(to)
          ? `variables${optional ? "?" : ""}.${to}`
          : `variables${optional ? "?." : ""}[${JSON.stringify(to)}]`);
  }
  return out;
}

/** The pack's settings, pointed at the variables as installed in this card. */
export function remapSettings(
  settings: readonly BundleSettingField[] | undefined,
  remapVar: (id: string) => string,
): BundleSettingField[] | undefined {
  if (!settings?.length) return undefined;
  return settings.map((field) => ({ ...field, variableId: remapVar(field.variableId) }));
}


/** Compile the document without replacing the entry that mounts installed UI
 * bundles. A card decomposed after installing bundles already has that composer
 * inside its preserved base; keep it there to avoid mounting each bundle twice. */
export function compileEditorUiDoc(
  doc: NonNullable<WorldDefinition["uiDoc"]>,
  previous: WorldDefinition["rootComponent"],
): NonNullable<WorldDefinition["rootComponent"]> {
  const built = compileUiDoc(doc);
  const files = { ...(previous?.files ?? {}), ...built.files };
  const folders = Object.keys(files).flatMap((name) => {
    const match = name.match(BUNDLE_NS_RE);
    return match ? [match[1]!] : [];
  }).sort();
  const baseFile = doc.base?.file;
  const baseComposes = baseFile && previous?.files[baseFile]?.startsWith(COMPOSED_MARKER);
  if (baseComposes) {
    files[baseFile] = generateComposedIndex(folders, readComposedLayout(previous?.files[baseFile]));
  } else if (
    previous?.files["index.tsx"]?.startsWith(COMPOSED_MARKER) ||
    (folders.length > 0 && previous?.files[USER_ROOT_PATH] !== undefined)
  ) {
    // Also repairs cards previously saved with an overwritten composer: their
    // bundle files and user entry survived, but index.tsx stopped mounting them.
    files[USER_ROOT_PATH] = built.files[built.entryFile]!;
    files["index.tsx"] = generateComposedIndex(folders, readComposedLayout(previous?.files["index.tsx"]));
  }
  const unchanged = previous?.entryFile === built.entryFile &&
    Object.keys(previous.files).length === Object.keys(files).length &&
    Object.entries(files).every(([name, code]) => previous.files[name] === code);
  if (unchanged) return previous;
  const { compiled: _compiled, ...rest } = previous ?? {};
  return {
    ...rest,
    id: previous?.id || crypto.randomUUID(),
    name: previous?.name || "Interface",
    entryFile: built.entryFile,
    files,
    updatedAt: new Date().toISOString(),
    generatedFrom: "uiDoc",
  };
}

// ── Bundle change detection ────────────────────────────────────────
// To warn before deleting a bundle the user has since edited, we hash a
// normalized projection of the bundle's content at import time and compare it
// against the same projection of the world's *current* content on delete.
// Volatile fields (ids, positions, priorities) are excluded so reordering or
// id-remapping isn't mistaken for an edit; collections are sorted by id so
// ordering doesn't matter.

/** Deterministic JSON with recursively sorted object keys. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

/** djb2 string hash → short base36 string. */
export function hashString(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Content-only projection of a bundle's items (ids/positions/priorities dropped). */
export function projectBundleContent(input: {
  entries: WorldEntry[];
  variables: Variable[];
  rules: Rule[];
  reactions?: Reaction[];
  audioTracks: AudioTrack[];
  files: Record<string, string>;
}): string {
  // Mirror normalizeEntryRoles (runs on every load) so an unedited bundle
  // hashes the same before and after a save/reload cycle.
  const normRole = (r: WorldEntry["role"]) =>
    r === "personality" ? "character" : r === "lore" ? "system" : r;
  const entries = [...input.entries].sort(byId).map((e) => ({
    name: e.name, content: e.content, role: normRole(e.role), apiRole: e.apiRole ?? null,
    section: e.section, depth: e.depth ?? null,
    enabled: typeof e.enabled === "boolean" ? e.enabled : true,
    keywords: Array.isArray(e.keywords) ? e.keywords : [],
    secondaryKeywords: e.secondaryKeywords ?? [],
    conditions: e.conditions ?? [], tags: e.tags ?? [],
  }));
  const variables = [...input.variables].sort(byId).map((v) => ({
    name: v.name, type: v.type, defaultValue: v.defaultValue,
    min: v.min ?? null, max: v.max ?? null,
    behaviorRules: v.behaviorRules ?? v.updateHints ?? "",
  }));
  const rules = [...input.rules].sort(byId).map((r) => ({
    name: r.name, trigger: r.trigger, conditions: r.conditions,
    conditionLogic: r.conditionLogic, actions: r.actions,
  }));
  const audioTracks = [...input.audioTracks].sort(byId).map((t) => ({
    name: t.name, type: t.type, url: t.url,
  }));
  const files = Object.keys(input.files).sort().map((k) => [k, input.files[k]]);
  // `reactions` joins the projection only when the bundle actually has some.
  // originalHash is persisted per install; adding an unconditional key would
  // change every stored hash and flag every already-installed bundle as
  // user-modified.
  const reactions = [...(input.reactions ?? [])].sort(byId).map((r) => ({
    name: r.name, when: r.when, conditions: r.conditions,
    conditionLogic: r.conditionLogic, then: r.then,
  }));
  return stableStringify({
    entries, variables, rules,
    ...(reactions.length > 0 ? { reactions } : {}),
    audioTracks, files,
  });
}

/** Extract a bundle's `_bundles/{slug}/` files keyed by their path *within* the
 *  folder, so the hash is stable regardless of the slug (which can be suffixed). */
export function bundleFilesFor(slug: string | undefined, allFiles: Record<string, string>): Record<string, string> {
  if (!slug) return {};
  const prefix = `_bundles/${slug}/`;
  const out: Record<string, string> = {};
  for (const [path, code] of Object.entries(allFiles)) {
    if (path.startsWith(prefix)) out[path.slice(prefix.length)] = code;
  }
  return out;
}

/** Merge a bundle into a world: the pure half of `importBundle`. Everything
 *  the bundle brings gets fresh ids, references are remapped, its interface is
 *  composed under `_bundles/{slug}/`, and an install record is appended. Used
 *  by the editor store and by previews that build a world without touching it.
 *
 *  Options (all optional, see MergeBundleOptions): install into a situation,
 *  replace or skip the card's screen, rewrite the pack's asset references to
 *  the card's copies, and settle same-name variables one by one. */
export function mergeBundleIntoWorld(
  world: WorldDefinition,
  incoming: YuminaBundle,
  sourceBundleId?: string,
  options: MergeBundleOptions = {},
): WorldDefinition {
  const s = { worldDraft: world };
  const bundle = remapBundleAssets(incoming, options.assetMap);
  const intoBook = options.worldbookId && (world.worldbooks ?? []).some((b) => b.id === options.worldbookId)
    ? options.worldbookId
    : undefined;
  const interfaceMode = options.interface ?? "compose";
  const installId = options.installId ?? crypto.randomUUID();
  const colorKey = options.colorKey ?? `bundle-${s.worldDraft.installedBundles?.length ?? 0}`;
  const existingVarIds = new Set(s.worldDraft.variables.map((v) => v.id));
  const existingVarNames = new Map(
    s.worldDraft.variables.map((v) => [v.name.toLowerCase(), v.id])
  );

  // Build variable ID remap: old bundle var ID → new ID in this world
  const varIdMap = new Map<string, string>();
  const newVars: Variable[] = [];
  const takenName = (name: string) =>
    existingVarNames.has(name.toLowerCase()) || newVars.some((v) => v.name.toLowerCase() === name.toLowerCase());

  for (const bv of bundle.variables) {
    const linked = options.variableConflicts?.[bv.id];
    if (existingVarIds.has(bv.id)) {
      // Same ID already exists → skip, map to itself
      varIdMap.set(bv.id, bv.id);
    } else if (linked?.mode === "merge" && linked.targetId && existingVarIds.has(linked.targetId)) {
      // Pointed at one of the card's own (a different name): one variable.
      varIdMap.set(bv.id, linked.targetId);
    } else if (existingVarNames.has(bv.name.toLowerCase())) {
      const choice = options.variableConflicts?.[bv.id];
      if (choice?.mode === "merge") {
        // One variable: the card's. Everything of the pack's that read or
        // wrote its own now points at it.
        varIdMap.set(bv.id, existingVarNames.get(bv.name.toLowerCase())!);
        continue;
      }
      // Both kept: the pack's under a name of its own.
      const newId = `var_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const wanted = choice?.mode === "keep" ? choice.name?.trim() : undefined;
      let newName = wanted && !takenName(wanted) ? wanted : bv.name;
      let suffix = 1;
      while (takenName(newName)) {
        newName = `${wanted || bv.name} (${suffix++})`;
      }
      varIdMap.set(bv.id, newId);
      newVars.push({ ...bv, id: newId, name: newName });
    } else {
      // No conflict → keep as-is
      varIdMap.set(bv.id, bv.id);
      newVars.push(bv);
    }
  }

  // Remap variableId references in a condition/effect
  const remapVarId = (id: string) => varIdMap.get(id) ?? id;
  const cardSetIds = new Set((s.worldDraft.variableSets ?? []).map((set) => set.id));
  const newVariableSets = (bundle.variableSets ?? []).filter((set, i, all) => !cardSetIds.has(set.id) && all.findIndex((other) => other.id === set.id) === i);

  // New worldbooks — fresh ids; remap each activation condition's variableId
  // through the same var remap so conditional activation survives import.
  const worldbookIdMap = new Map<string, string>();
  const newWorldbooks = (bundle.worldbooks ?? []).map((wb) => {
    const newId = crypto.randomUUID();
    worldbookIdMap.set(wb.id, newId);
    const activation =
      wb.activation.mode === "conditions"
        ? {
            ...wb.activation,
            conditions: wb.activation.conditions.map((c) => ({
              ...c,
              variableId: remapVarId(c.variableId),
            })),
          }
        : wb.activation;
    return { ...wb, id: newId, activation, sourceBundleId: installId };
  });
  // Entry membership: remap to the new worldbook id, or fall back to the
  // situation the pack is going into (Core when none) if the bundle didn't
  // include that worldbook.
  const remapWorldbookId = (id: string | undefined): string | undefined =>
    id && worldbookIdMap.has(id) ? worldbookIdMap.get(id) : intoBook;
  // Variables stay the card's (a situation-scoped variable would hide the
  // pack's state from the rest of the card), but one scoped to a situation
  // the pack brought follows that situation's new id.
  for (let i = 0; i < newVars.length; i++) {
    const v = newVars[i]!;
    if (v.worldbookId) newVars[i] = { ...v, worldbookId: worldbookIdMap.get(v.worldbookId) };
  }

  // New entries — always new UUIDs, build remap for toggle-entry actions.
  // Place imported entries at the TOP of the lorebook (below the current
  // minimum position) so freshly-imported, color-coded bundle content is
  // immediately visible rather than buried at the bottom. Order within the
  // bundle is preserved; positions sort first within each section.
  const minPosition = s.worldDraft.entries.reduce((min, e) => Math.min(min, e.position ?? 0), 0);
  const entryIdMap = new Map<string, string>();
  const newEntries = bundle.entries.map((e, i) => {
    const newId = crypto.randomUUID();
    entryIdMap.set(e.id, newId);
    return { ...e, id: newId, position: minPosition - bundle.entries.length + i };
  });

  // New rules — new UUIDs, build remap for toggle-rule actions
  const ruleIdMap = new Map<string, string>();
  for (const r of bundle.rules) {
    ruleIdMap.set(r.id, crypto.randomUUID());
  }
  const remapEntryId = (id: string) => entryIdMap.get(id) ?? id;
  const remapRuleId = (id: string) => ruleIdMap.get(id) ?? id;

  const newRules = bundle.rules.map((r, i) => ({
    ...r,
    id: ruleIdMap.get(r.id)!,
    priority: s.worldDraft.rules.length + i,
    conditions: r.conditions.map((c) => ({
      ...c,
      variableId: remapVarId(c.variableId),
    })),
    actions: (r.actions ?? []).map((a) => {
      if (a.type === "modify-variable") {
        return { ...a, variableId: remapVarId(a.variableId) };
      }
      if (a.type === "toggle-entry") {
        return { ...a, entryId: remapEntryId((a as unknown as { entryId: string }).entryId) };
      }
      if (a.type === "toggle-rule") {
        return { ...a, ruleId: remapRuleId((a as unknown as { ruleId: string }).ruleId) };
      }
      return a;
    }),
  }));

  // New reactions (behaviors) — new UUIDs, then rewrite every id-bearing
  // reference they hold (watched variable, conditions, effect targets and
  // operands) so they keep working against this world's ids.
  const reactionIdMap = new Map<string, string>();
  for (const r of bundle.reactions ?? []) {
    reactionIdMap.set(r.id, crypto.randomUUID());
  }
  const newReactions: Reaction[] = (bundle.reactions ?? []).map((r, i) => {
    const remapped = remapReactionReferences(r, {
      variableId: remapVarId,
      entryId: remapEntryId,
      reactionId: (id) => reactionIdMap.get(id) ?? id,
      worldbookId: (id) => worldbookIdMap.get(id) ?? id,
    });
    // Its own scope follows the situation it was in, or the one the pack is
    // going into; an unscoped one goes with the pack.
    const worldbookId = remapped.worldbookId ? worldbookIdMap.get(remapped.worldbookId) ?? intoBook : intoBook;
    const { worldbookId: _scope, ...rest } = remapped;
    return {
      ...rest,
      ...(worldbookId ? { worldbookId } : {}),
      id: reactionIdMap.get(r.id)!,
      priority: (s.worldDraft.reactions?.length ?? 0) + i,
    } as Reaction;
  });

  // Merge custom tags (deduplicate)
  const existingCustomTags = new Set(s.worldDraft.customTags ?? []);
  const newCustomTags = (bundle.customTags ?? []).filter((t) => !existingCustomTags.has(t));

  // Merge entry folders with new IDs and remapped book ownership. Legacy
  // bundles may contain one shared folder referenced by several books; split
  // it here just like the v20→v21 world migration does.
  const bundleFolderKey = (folderId: string, worldbookId?: string) =>
    `${folderId}\u0000${worldbookId ?? "\u0000core"}`;
  const folderIdMap = new Map<string, string>();
  const newFolders: EntryFolder[] = [];
  for (const folder of bundle.entryFolders ?? []) {
    const inferredScopes = new Set(
      bundle.entries
        .filter((entry) => entry.folderId === folder.id)
        .map((entry) => entry.worldbookId),
    );
    const scopes = folder.worldbookId
      ? [folder.worldbookId]
      : inferredScopes.size > 0
        ? [...inferredScopes]
        : [undefined];
    for (const sourceWorldbookId of scopes) {
      const newId = crypto.randomUUID();
      folderIdMap.set(bundleFolderKey(folder.id, sourceWorldbookId), newId);
      newFolders.push({
        ...folder,
        id: newId,
        worldbookId: remapWorldbookId(sourceWorldbookId),
      });
    }
  }

  // Remap folderId on entries + sync position/alwaysSend from section.
  // Entry conditions get the same variableId remap as rules/worldbooks —
  // without it, a name-conflict var rename leaves conditions pointing at
  // an id that doesn't exist in this world.
  const remappedEntries = newEntries.map((e) => {
    const base = {
      ...e,
      folderId: e.folderId ? folderIdMap.get(bundleFolderKey(e.folderId, e.worldbookId)) : undefined,
      // An opening is the card's: it never goes into a situation.
      worldbookId: e.role === "greeting" && !(e.worldbookId && worldbookIdMap.has(e.worldbookId))
        ? undefined
        : remapWorldbookId(e.worldbookId),
      bundleInstallId: installId,
      conditions: (e.conditions ?? []).map((c) => ({
        ...c,
        variableId: remapVarId(c.variableId),
      })),
      // A link between two of the pack's entries follows their new ids.
      ...(Array.isArray(e.links) && e.links.length > 0 ? { links: e.links.map((l) => ({ ...l, to: remapEntryId(l.to) })) } : {}),
    };
    // Don't override greeting entries
    if (base.role === "greeting") return base;
    // Sync derived fields from section — the ForEntry variant keeps
    // alwaysSend=false on variable-bound entries (clobbering it was the
    // "imported bundle ignores its conditions / always sends" bug).
    if (base.section) {
      const defaults = deriveSectionDefaultsForEntry(base, base.section);
      return { ...base, ...defaults };
    }
    return base;
  });

  // Normalize the bundle's visual layer into a single rootComponent shape.
  // Post-v3 bundles carry `rootComponent` directly. Pre-v3 shapes shipped
  // customUI[] and/or messageRenderer/customComponents[] — we synthesize a
  // rootComponent from those using the same v19→v20 converter the world
  // migrator uses, so every import path converges on a single model.
  let bundleRoot = interfaceMode === "skip" ? null : bundle.rootComponent ?? null;
  if (!bundleRoot && interfaceMode !== "skip") {
    const legacyCustomUI = [
      ...((bundle.customUI ?? []) as Array<{ id?: string; name?: string; surface: "message" | "app"; tsxCode?: string; language?: "tsx" | "html" | "markdown"; visible?: boolean; order?: number }>),
      ...(bundle.messageRenderer
        ? [{
            surface: "message" as const,
            tsxCode: bundle.messageRenderer.tsxCode,
            visible: true,
          }]
        : []),
      ...((bundle.customComponents ?? []).map((c, i) => ({
        surface: "app" as const,
        tsxCode: c.tsxCode,
        visible: c.visible ?? true,
        order: c.order ?? i,
      }))),
    ];
    if (legacyCustomUI.length > 0) {
      const files = customUIToRootFiles(legacyCustomUI);
      bundleRoot = {
        id: `${s.worldDraft.id}:root`,
        name: "Root",
        entryFile: "index.tsx",
        files,
        updatedAt: new Date().toISOString(),
      };
    }
  }
  if (bundleRoot && Object.keys(bundleRoot.files ?? {}).length === 0) bundleRoot = null;

  // Ids the card keeps under another name than the pack's: its interface
  // reads them by id, so its own files follow.
  const changedVarIds = new Map([...varIdMap].filter(([from, to]) => from !== to));

  // Always-compose merge that preserves the runtime invariant
  // `entryFile === "index.tsx"`. The user's own root code lives in
  // __user-root.tsx; bundles live under _bundles/{slug}/; index.tsx is an
  // auto-generated composer that mounts user-root + each bundle. This
  // means importing a bundle NEVER erases the user's content — their
  // previous index.tsx is migrated into __user-root.tsx on the first
  // import and left untouched on subsequent imports. Replacing the screen
  // only changes what the composer mounts: the author's root stays a file.
  let mergedRoot = s.worldDraft.rootComponent;
  let bundleSlug: string | undefined;
  let previousRoot: InstalledBundle["previousRoot"];
  if (bundleRoot) {
    const worldRoot = s.worldDraft.rootComponent ?? {
      id: `${s.worldDraft.id}:root`,
      name: "Root",
      entryFile: "index.tsx",
      files: { "index.tsx": DEFAULT_ROOT_ENTRY_TSX },
      updatedAt: new Date().toISOString(),
    };

    const currentIndex = worldRoot.files["index.tsx"] ?? DEFAULT_ROOT_ENTRY_TSX;
    const alreadyComposed = currentIndex.startsWith(COMPOSED_MARKER);
    const layout = alreadyComposed ? readComposedLayout(currentIndex) : {};

    const files: Record<string, string> = { ...worldRoot.files };

    // Ensure __user-root.tsx holds the user's own main UI. On first import
    // we migrate the current index.tsx content there. On later imports the
    // user's file is already in place — don't touch it.
    if (!alreadyComposed && files[USER_ROOT_PATH] === undefined) {
      files[USER_ROOT_PATH] = currentIndex;
    }

    // Pick a namespace slug for this bundle (bundle.name → kebab-slug,
    // fallback "bundle", suffix on collision).
    const baseSlug =
      (bundle.name || "bundle")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 32) || "bundle";
    const takenFolders = new Set<string>();
    for (const fname of Object.keys(files)) {
      const m = fname.match(/^_bundles\/([^/]+)\//);
      if (m) takenFolders.add(m[1]!);
    }
    let folder = baseSlug;
    let suffix = 2;
    while (takenFolders.has(folder)) {
      folder = `${baseSlug}-${suffix++}`;
    }
    bundleSlug = folder;

    // Copy bundle files into `_bundles/{folder}/`. Normalize the bundle's
    // own entry to index.tsx inside its folder so the composed index can
    // always import `./_bundles/{folder}/index`.
    const bundleEntry = bundleRoot.entryFile ?? "index.tsx";
    for (const [filename, code] of Object.entries(bundleRoot.files ?? {})) {
      const destName =
        filename === bundleEntry
          ? "index.tsx"
          : filename === "index.tsx"
          ? "__aux-index.tsx"
          : filename;
      files[`_bundles/${folder}/${destName}`] = changedVarIds.size > 0 ? remapVariableIdsInCode(code, changedVarIds) : code;
    }

    // Authoritative bundle-folder list (includes any previous imports).
    const folderSet = new Set<string>();
    for (const fname of Object.keys(files)) {
      const m = fname.match(BUNDLE_NS_RE);
      if (m) folderSet.add(m[1]!);
    }
    const folderList = [...folderSet].sort();

    // Replace: this pack's screen is mounted in place of whatever was the
    // screen, which is parked (kept, unmounted) until it comes back.
    const nextLayout = interfaceMode === "replace"
      ? {
          screen: folder,
          parked: [...(layout.parked ?? []), ...(layout.screen ? [layout.screen] : [])],
        }
      : layout;
    if (interfaceMode === "replace") previousRoot = layout.screen ? { screen: layout.screen } : {};

    // Regenerate the composed index.tsx. entryFile stays "index.tsx".
    files["index.tsx"] = generateComposedIndex(folderList, nextLayout);

    mergedRoot = {
      ...worldRoot,
      entryFile: "index.tsx",
      files,
      updatedAt: new Date().toISOString(),
    };
    if (s.worldDraft.uiDoc) mergedRoot = compileEditorUiDoc(s.worldDraft.uiDoc, mergedRoot);
  }

  const newAudioTracks = (bundle.audioTracks ?? []).map((t) => ({
    ...t,
    id: crypto.randomUUID(),
  }));

  // Record this import so the editor can color-code its content and offer
  // clean removal via Manage Bundles. originalHash lets us detect later edits.
  const settings = remapSettings(bundle.settings, remapVarId);
  const assetMap = options.assetMap && Object.keys(options.assetMap).length > 0 ? options.assetMap : undefined;
  const record: InstalledBundle = {
    installId,
    sourceBundleId,
    name: bundle.name || "Bundle",
    slug: bundleSlug,
    colorKey,
    importedAt: new Date().toISOString(),
    originalHash: hashString(
      projectBundleContent({
        entries: remappedEntries,
        variables: newVars,
        rules: newRules,
        reactions: newReactions,
        audioTracks: newAudioTracks,
        files: bundleFilesFor(bundleSlug, mergedRoot?.files ?? {}),
      }),
    ),
    entryIds: remappedEntries.map((e) => e.id),
    variableIds: newVars.map((v) => v.id),
    ruleIds: newRules.map((r) => r.id),
    reactionIds: newReactions.map((r) => r.id),
    audioTrackIds: newAudioTracks.map((t) => t.id),
    folderIds: newFolders.map((f) => f.id),
    worldbookIds: newWorldbooks.map((w) => w.id),
    ...(typeof bundle.version === "number" ? { version: bundle.version } : {}),
    ...(settings ? { settings } : {}),
    ...(assetMap ? { assetMap } : {}),
    ...(previousRoot ? { previousRoot } : {}),
    ...(intoBook ? { worldbookId: intoBook } : {}),
    sourceIds: Object.fromEntries([
      ...[...entryIdMap].map(([packId, id]) => [id, packId] as const),
      ...[...reactionIdMap].map(([packId, id]) => [id, packId] as const),
      ...[...ruleIdMap].map(([packId, id]) => [id, packId] as const),
      ...[...varIdMap].filter(([, id]) => newVars.some((v) => v.id === id)).map(([packId, id]) => [id, packId] as const),
    ]),
  };

  const draft: WorldDefinition = {
    ...s.worldDraft,
    entries: [...s.worldDraft.entries, ...remappedEntries],
    variables: [...s.worldDraft.variables, ...newVars],
    // The pack's named variable sets come with it. One the card already has by that id is the card's and stays.
    ...(newVariableSets.length ? { variableSets: [...(s.worldDraft.variableSets ?? []), ...newVariableSets] } : {}),
    rules: [...s.worldDraft.rules, ...newRules],
    // Stay undefined when neither side has behaviors, so importing a
    // reaction-free bundle doesn't flip a legacy world onto the modern
    // array (which would make the Behaviors editor stop compiling `rules`).
    reactions:
      newReactions.length > 0 || s.worldDraft.reactions
        ? [...(s.worldDraft.reactions ?? []), ...newReactions]
        : undefined,
    rootComponent: mergedRoot,
    customUI: s.worldDraft.customUI ?? [],
    audioTracks: [...(s.worldDraft.audioTracks ?? []), ...newAudioTracks],
    customTags: [...(s.worldDraft.customTags ?? []), ...newCustomTags],
    entryFolders: [...(s.worldDraft.entryFolders ?? []), ...newFolders],
    worldbooks: [...(s.worldDraft.worldbooks ?? []), ...newWorldbooks],
    installedBundles: [...(s.worldDraft.installedBundles ?? []), record],
  };
  return draft;
}

/** The card's composed index regenerated after its pack folders changed,
 *  keeping the screen it mounts. A pack that was the screen and is gone
 *  hands the screen back to the one it replaced (or to the author's root). */
export function recomposeIndex(
  files: Record<string, string>,
  previousIndex: string | undefined,
  removed?: { slug?: string; previousRoot?: InstalledBundle["previousRoot"] },
): string {
  const folderSet = new Set<string>();
  for (const fname of Object.keys(files)) {
    const m = fname.match(BUNDLE_NS_RE);
    if (m) folderSet.add(m[1]!);
  }
  const layout = readComposedLayout(previousIndex);
  let screen = layout.screen;
  let parked = (layout.parked ?? []).filter((f) => f !== removed?.slug);
  if (removed?.slug && screen === removed.slug) {
    screen = removed.previousRoot?.screen && folderSet.has(removed.previousRoot.screen) ? removed.previousRoot.screen : undefined;
    parked = parked.filter((f) => f !== screen);
  }
  return generateComposedIndex([...folderSet].sort(), { ...(screen ? { screen } : {}), ...(parked.length ? { parked } : {}) });
}

/** Take an installed pack out of a world: the pure half of
 *  `removeInstalledBundle` (and the first half of an update). The screen it
 *  replaced, if any, is put back. */
export function removeBundleFromWorld(world: WorldDefinition, installId: string): WorldDefinition {
  const record = (world.installedBundles ?? []).find((b) => b.installId === installId);
  if (!record) return world;

  const entryIds = new Set(record.entryIds);
  const variableIds = new Set(record.variableIds);
  const ruleIds = new Set(record.ruleIds);
  const reactionIds = new Set(record.reactionIds ?? []);
  const audioIds = new Set(record.audioTrackIds);
  const folderIds = new Set(record.folderIds);
  const worldbookIds = new Set(record.worldbookIds ?? []);

  // Drop the bundle's UI files (if any) and regenerate the composed index.
  let rootComponent = world.rootComponent;
  if (record.slug && rootComponent) {
    const prefix = `_bundles/${record.slug}/`;
    const files: Record<string, string> = {};
    for (const [path, code] of Object.entries(rootComponent.files)) {
      if (!path.startsWith(prefix)) files[path] = code;
    }
    files["index.tsx"] = recomposeIndex(files, rootComponent.files["index.tsx"], record);
    rootComponent = { ...rootComponent, files, updatedAt: new Date().toISOString() };
    if (world.uiDoc) rootComponent = compileEditorUiDoc(world.uiDoc, rootComponent);
  }

  return {
    ...world,
    entries: world.entries.filter((e) => e.bundleInstallId !== installId && !entryIds.has(e.id)),
    variables: world.variables.filter((v) => !variableIds.has(v.id)),
    rules: world.rules.filter((r) => !ruleIds.has(r.id)),
    reactions: world.reactions?.filter((r) => !reactionIds.has(r.id)),
    audioTracks: (world.audioTracks ?? []).filter((t) => !audioIds.has(t.id)),
    entryFolders: (world.entryFolders ?? []).filter((f) => !folderIds.has(f.id)),
    worldbooks: (world.worldbooks ?? []).filter((w) => !worldbookIds.has(w.id)),
    rootComponent,
    installedBundles: (world.installedBundles ?? []).filter((b) => b.installId !== installId),
  };
}

/** One of the installer's own changes to a pack's object, found by an update. */
export interface BundleUpdateEdit {
  /** The object's id in the pack (stable across versions). */
  packId: string;
  kind: "entry" | "variable" | "behavior";
  name: string;
  /** The new version changed this object too, so keeping the installer's
   *  edit means not getting the author's change to it. */
  alsoChangedUpstream: boolean;
  /** The new version no longer has this object. */
  removedUpstream: boolean;
}

export interface BundleUpdateReport {
  edits: BundleUpdateEdit[];
  /** The installer edited the pack's interface files; the new version's
   *  interface replaces them (code is not merged). */
  interfaceEdited: boolean;
  /** The new version's interface files differ from the old version's (or,
   *  without it, from the card's copy). */
  interfaceChanged: boolean;
  added: string[];
  changed: string[];
  removed: string[];
}

const stripIds = (value: unknown) => JSON.stringify(value, (key, v) => (key === "id" || key === "priority" || key === "position" || key === "bundleInstallId" || key === "folderId" || key === "worldbookId" ? undefined : v));
/** Roles the card's loader rewrites (migrate-v1-to-v2): a pack written with
 *  the old names still compares equal to the card's copy of it. */
const currentRole = (role: string) => (role === "lore" ? "system" : role === "personality" ? "character" : role);
const entryShape = (e: WorldEntry) => stripIds({ name: e.name, content: e.content, role: currentRole(e.role), enabled: e.enabled !== false, keywords: e.keywords ?? [], secondaryKeywords: e.secondaryKeywords ?? [], conditions: e.conditions ?? [], section: e.section, depth: e.depth ?? null, tags: e.tags ?? [] });
const variableShape = (v: Variable) => stripIds({ name: v.name, type: v.type, defaultValue: v.defaultValue, min: v.min ?? null, max: v.max ?? null, description: v.description ?? "", behaviorRules: v.behaviorRules ?? v.updateHints ?? "" });
const reactionShape = (r: Reaction) => stripIds({ name: r.name, enabled: r.enabled !== false, when: r.when, conditions: r.conditions, conditionLogic: r.conditionLogic, then: r.then });

/** A pack's interface files keyed as they sit in the card's `_bundles/{slug}/`
 *  folder (the entry file becomes index.tsx). */
function packInterfaceFiles(bundle: YuminaBundle): Record<string, string> {
  const entry = bundle.rootComponent?.entryFile ?? "index.tsx";
  const out: Record<string, string> = {};
  for (const [name, code] of Object.entries(bundle.rootComponent?.files ?? {})) {
    out[name === entry ? "index.tsx" : name === "index.tsx" ? "__aux-index.tsx" : name] = code;
  }
  return out;
}

const sameFiles = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([name, code]) => b[name] === code);

/**
 * Move an installed pack to a newer version of itself, keeping what the
 * installer made of it.
 *
 * The old install comes out and the new version goes in under the same
 * install id, colour, situation and screen choice. Then, object by object,
 * whatever the installer had edited away from the version they installed is
 * put back over the new version's copy, unless they chose the author's
 * (`takeUpstream`). Values written by the pack's settings form are always
 * kept. An edited object the new version dropped stays in the card as the
 * installer's own. Without the old version (`previous` null) nothing can be
 * told apart, so only the settings values carry over, and what changed is
 * read against the card's copy. `sourceBundleId` links the install to the
 * pack it is updated from (an install from a file had none).
 */
export function updateBundleInWorld(
  world: WorldDefinition,
  installId: string,
  next: YuminaBundle,
  previous: YuminaBundle | null,
  options: { assetMap?: Record<string, string>; takeUpstream?: ReadonlySet<string>; dryRun?: boolean; sourceBundleId?: string } = {},
): { world: WorldDefinition; report: BundleUpdateReport } {
  const record = (world.installedBundles ?? []).find((b) => b.installId === installId);
  const report: BundleUpdateReport = { edits: [], interfaceEdited: false, interfaceChanged: false, added: [], changed: [], removed: [] };
  if (!record) return { world, report };

  // What the author changed between the two versions, by pack id.
  const byId = <T extends { id: string }>(list: readonly T[] | undefined) => new Map((list ?? []).map((x) => [x.id, x]));
  const prevEntries = byId(previous?.entries), nextEntries = byId(next.entries);
  const prevVars = byId(previous?.variables), nextVars = byId(next.variables);
  const prevReactions = byId(previous?.reactions), nextReactions = byId(next.reactions);
  const sourceIds = record.sourceIds ?? {};
  const diff = <T extends { id: string; name?: string }>(a: Map<string, T>, b: Map<string, T>, shape: (x: T) => string) => {
    for (const [id, item] of b) {
      const old = a.get(id);
      if (!old) report.added.push(item.name ?? id);
      else if (shape(old) !== shape(item)) report.changed.push(item.name ?? id);
    }
    for (const [id, item] of a) if (!b.has(id)) report.removed.push(item.name ?? id);
  };
  const installedFiles = bundleFilesFor(record.slug, world.rootComponent?.files ?? {});
  if (previous) {
    diff(prevEntries, nextEntries, entryShape);
    diff(prevVars, nextVars, variableShape);
    diff(prevReactions, nextReactions, reactionShape);
    report.interfaceChanged = !sameFiles(packInterfaceFiles(previous), packInterfaceFiles(next));
  } else {
    // No old version: the card's copy, by the pack id each object came from,
    // against the new version (its asset references pointed at the card's copies).
    const incoming = remapBundleAssets(next, record.assetMap);
    const installedByPackId = <T extends { id: string }>(ids: readonly string[], pool: readonly T[]) => {
      const out = new Map<string, T>();
      for (const id of ids) {
        const item = pool.find((x) => x.id === id);
        if (item) out.set(sourceIds[id] ?? id, item);
      }
      return out;
    };
    diff(installedByPackId(record.entryIds, world.entries), byId(incoming.entries), entryShape);
    diff(installedByPackId(record.variableIds, world.variables), byId(incoming.variables), variableShape);
    diff(installedByPackId(record.reactionIds ?? [], world.reactions ?? []), byId(incoming.reactions), reactionShape);
    report.interfaceChanged = !!(record.slug || incoming.rootComponent) && !sameFiles(installedFiles, packInterfaceFiles(incoming));
  }

  // What the installer changed, by pack id (only knowable with `previous`).
  const packIdOf = (installedId: string, name: string | undefined, pool: Map<string, { id: string; name?: string }>) =>
    sourceIds[installedId] ?? [...pool.values()].find((x) => x.name === name)?.id;
  const keptEntries = new Map<string, WorldEntry>();
  const keptVariables = new Map<string, Variable>();
  const keptReactions = new Map<string, Reaction>();
  if (previous) {
    for (const id of record.entryIds) {
      const mine = world.entries.find((e) => e.id === id);
      if (!mine) continue;
      const packId = packIdOf(id, mine.name, prevEntries);
      const original = packId ? prevEntries.get(packId) : undefined;
      if (!packId || !original || entryShape(mine) === entryShape(original)) continue;
      const upstream = nextEntries.get(packId);
      report.edits.push({ packId, kind: "entry", name: mine.name, alsoChangedUpstream: !!upstream && entryShape(upstream) !== entryShape(original), removedUpstream: !upstream });
      keptEntries.set(packId, mine);
    }
    for (const id of record.variableIds) {
      const mine = world.variables.find((v) => v.id === id);
      if (!mine) continue;
      const packId = packIdOf(id, mine.name, prevVars);
      const original = packId ? prevVars.get(packId) : undefined;
      if (!packId || !original || variableShape(mine) === variableShape(original)) continue;
      const upstream = nextVars.get(packId);
      report.edits.push({ packId, kind: "variable", name: mine.name, alsoChangedUpstream: !!upstream && variableShape(upstream) !== variableShape(original), removedUpstream: !upstream });
      keptVariables.set(packId, mine);
    }
    for (const id of record.reactionIds ?? []) {
      const mine = (world.reactions ?? []).find((r) => r.id === id);
      if (!mine) continue;
      const packId = packIdOf(id, mine.name, prevReactions);
      const original = packId ? prevReactions.get(packId) : undefined;
      if (!packId || !original || reactionShape(mine) === reactionShape(original)) continue;
      const upstream = nextReactions.get(packId);
      report.edits.push({ packId, kind: "behavior", name: mine.name, alsoChangedUpstream: !!upstream && reactionShape(upstream) !== reactionShape(original), removedUpstream: !upstream });
      keptReactions.set(packId, mine);
    }
    if (record.slug && previous.rootComponent) {
      report.interfaceEdited = !sameFiles(installedFiles, packInterfaceFiles(previous));
    }
  }
  if (options.dryRun) return { world, report };

  // Settings values live in variable defaults: carry them whatever the author did.
  const settingValues = new Map<string, unknown>();
  for (const field of record.settings ?? []) {
    const v = world.variables.find((x) => x.id === field.variableId);
    const packId = v ? packIdOf(v.id, v.name, prevVars.size ? prevVars : nextVars) : undefined;
    if (v && packId) settingValues.set(packId, v.defaultValue);
  }

  const take = options.takeUpstream ?? new Set<string>();
  let out = removeBundleFromWorld(world, installId);
  out = mergeBundleIntoWorld(out, next, options.sourceBundleId ?? record.sourceBundleId, {
    installId,
    colorKey: record.colorKey,
    ...(record.worldbookId ? { worldbookId: record.worldbookId } : {}),
    interface: record.previousRoot ? "replace" : record.slug ? "compose" : "skip",
    ...(options.assetMap ? { assetMap: options.assetMap } : {}),
  });
  const fresh = (out.installedBundles ?? []).find((b) => b.installId === installId);
  if (!fresh) return { world: out, report };
  const installedIdOf = (packId: string) => Object.entries(fresh.sourceIds ?? {}).find(([, p]) => p === packId)?.[0];

  // Put the installer's edits back over the new version's copies.
  const entries = [...out.entries];
  for (const [packId, mine] of keptEntries) {
    if (take.has(packId)) continue;
    const id = installedIdOf(packId);
    const at = id ? entries.findIndex((e) => e.id === id) : -1;
    if (at >= 0) entries[at] = { ...mine, id: entries[at]!.id, bundleInstallId: installId };
    else entries.push({ ...mine, bundleInstallId: undefined });
  }
  const variables = out.variables.map((v) => {
    const packId = fresh.sourceIds?.[v.id];
    if (!packId) return v;
    const mine = keptVariables.get(packId);
    if (mine && !take.has(packId)) return { ...mine, id: v.id };
    if (settingValues.has(packId)) return { ...v, defaultValue: settingValues.get(packId) as Variable["defaultValue"] };
    return v;
  });
  for (const [packId, mine] of keptVariables) {
    if (!take.has(packId) && !installedIdOf(packId) && !variables.some((v) => v.id === mine.id)) variables.push(mine);
  }
  let reactions = out.reactions ? [...out.reactions] : out.reactions;
  for (const [packId, mine] of keptReactions) {
    if (take.has(packId)) continue;
    const id = installedIdOf(packId);
    reactions = reactions ?? [];
    const at = id ? reactions.findIndex((r) => r.id === id) : -1;
    if (at >= 0) reactions[at] = { ...mine, id: reactions[at]!.id };
    else reactions.push(mine);
  }
  return { world: { ...out, entries, variables, reactions }, report };
}
// ── A pack across someone's cards ───────────────────────────────────

/** Stored pack content (bundles.content, a version's content) read as a
 *  pack, or null when it isn't one. */
export function asYuminaBundle(content: unknown): YuminaBundle | null {
  const c = content as Partial<YuminaBundle> | null | undefined;
  if (!c || !Array.isArray(c.entries) || !Array.isArray(c.variables)) return null;
  return {
    bundleVersion: c.bundleVersion ?? "3.0.0",
    name: c.name ?? "",
    description: c.description ?? "",
    tags: c.tags ?? [],
    createdAt: c.createdAt ?? new Date(0).toISOString(),
    ...c,
    entries: c.entries,
    variables: c.variables,
    rules: c.rules ?? [],
    audioTracks: c.audioTracks ?? [],
  } as YuminaBundle;
}

/**
 * Where one install stands against the pack's newest version:
 * - "current": it already has it.
 * - "ready": nothing in the card was changed away from the version it has,
 *   so the new version can go in as it is.
 * - "edited": the card's author changed some of the pack's lore, variables,
 *   behaviours or interface; someone has to choose what to keep.
 * - "unknown": the version it has is no longer kept, so its edits can't be
 *   told apart from the pack's; someone has to look.
 */
export type PackInstallState = "current" | "ready" | "edited" | "unknown";

export interface PackInstallPlan {
  installId: string;
  version: number;
  state: PackInstallState;
  /** The card's own changes to the pack's objects (lore, variables, behaviours). */
  edits: number;
  /** The card's copy of the pack's interface was changed (an update replaces it). */
  interfaceEdited: boolean;
  added: number;
  changed: number;
  removed: number;
}

/**
 * What moving each of a card's installs of a pack to `next` (version
 * `nextVersion`) would do, without doing it. `previousOf` gives the pack as it
 * was at a version the card sits on, or null when that version isn't kept.
 */
export function planPackUpdate(
  world: WorldDefinition,
  bundleId: string,
  next: YuminaBundle,
  nextVersion: number,
  previousOf: (version: number) => YuminaBundle | null,
): PackInstallPlan[] {
  const plans: PackInstallPlan[] = [];
  for (const record of world.installedBundles ?? []) {
    if (record.sourceBundleId !== bundleId) continue;
    const version = record.version ?? 1;
    if (version >= nextVersion) {
      plans.push({ installId: record.installId, version, state: "current", edits: 0, interfaceEdited: false, added: 0, changed: 0, removed: 0 });
      continue;
    }
    const previous = previousOf(version);
    const { report } = updateBundleInWorld(world, record.installId, next, previous, { dryRun: true });
    const state: PackInstallState = !previous ? "unknown" : report.edits.length > 0 || report.interfaceEdited ? "edited" : "ready";
    plans.push({
      installId: record.installId,
      version,
      state,
      edits: report.edits.length,
      interfaceEdited: report.interfaceEdited,
      added: report.added.length,
      changed: report.changed.length + (report.interfaceChanged ? 1 : 0),
      removed: report.removed.length,
    });
  }
  return plans;
}

/** How much of a pack a card already holds as its own content (copied in
 *  before packs were installed, or from a card that had it). */
export interface PackClaimMatch {
  /** Pack objects the card has under the same name, by kind. */
  entries: number;
  variables: number;
  behaviors: number;
  /** Of those, how many are word for word the pack's. */
  same: number;
  /** The pack objects found, by name, and whether each is word for word the pack's. */
  found: Array<{ kind: "entry" | "variable" | "behavior"; name: string; same: boolean }>;
  /** All the pack's lore, variables and behaviours. */
  total: number;
  /** The card has a pack folder holding this pack's interface files. */
  interfaceFolder: string | null;
}

const lower = (s: string | undefined) => (s ?? "").trim().toLowerCase();

/** The card's objects that no install has taken yet. */
function unclaimed(world: WorldDefinition) {
  const taken = new Set<string>();
  for (const b of world.installedBundles ?? []) {
    for (const id of [...b.entryIds, ...b.variableIds, ...b.ruleIds, ...(b.reactionIds ?? []), ...b.audioTrackIds]) taken.add(id);
  }
  return {
    entries: world.entries.filter((e) => !taken.has(e.id) && !e.bundleInstallId),
    variables: world.variables.filter((v) => !taken.has(v.id)),
    reactions: (world.reactions ?? []).filter((r) => !taken.has(r.id)),
    rules: world.rules.filter((r) => !taken.has(r.id)),
    audioTracks: (world.audioTracks ?? []).filter((t) => !taken.has(t.id)),
  };
}

/** The pack folder in the card whose files are this pack's interface: most of
 *  the pack's file names are there. Folders other installs own don't count. */
function matchingPackFolder(world: WorldDefinition, bundle: YuminaBundle): string | null {
  const want = Object.keys(packInterfaceFiles(bundle));
  if (want.length === 0) return null;
  const owned = new Set((world.installedBundles ?? []).map((b) => b.slug).filter(Boolean));
  const folders = new Map<string, Set<string>>();
  for (const path of Object.keys(world.rootComponent?.files ?? {})) {
    const m = /^_bundles\/([^/]+)\/(.+)$/.exec(path);
    if (!m || owned.has(m[1]!)) continue;
    if (!folders.has(m[1]!)) folders.set(m[1]!, new Set());
    folders.get(m[1]!)!.add(m[2]!);
  }
  let best: { folder: string; hits: number } | null = null;
  for (const [folder, names] of folders) {
    const hits = want.filter((n) => names.has(n)).length;
    if (hits * 2 >= want.length && (!best || hits > best.hits)) best = { folder, hits };
  }
  return best?.folder ?? null;
}

/** How much of `bundle` the card already holds as content no install owns. */
export function matchPackInWorld(world: WorldDefinition, bundle: YuminaBundle): PackClaimMatch {
  const free = unclaimed(world);
  let same = 0;
  const found: PackClaimMatch["found"] = [];
  const count = <P extends { name?: string }, W extends { name?: string }>(kind: PackClaimMatch["found"][number]["kind"], pack: readonly P[], card: readonly W[], shape: (x: P | W) => string) => {
    const byName = new Map(card.map((x) => [lower(x.name), x]));
    let n = 0;
    for (const item of pack) {
      const mine = byName.get(lower(item.name));
      if (!mine || !lower(item.name)) continue;
      n++;
      const identical = shape(mine) === shape(item);
      if (identical) same++;
      found.push({ kind, name: item.name ?? "", same: identical });
    }
    return n;
  };
  const entries = count("entry", bundle.entries, free.entries, (x) => entryShape(x as WorldEntry));
  const variables = count("variable", bundle.variables, free.variables, (x) => variableShape(x as Variable));
  const behaviors = count("behavior", bundle.reactions ?? [], free.reactions, (x) => reactionShape(x as Reaction));
  return {
    entries,
    variables,
    behaviors,
    same,
    found,
    total: bundle.entries.length + bundle.variables.length + (bundle.reactions?.length ?? 0),
    interfaceFolder: matchingPackFolder(world, bundle),
  };
}

/** Enough of the pack is in the card to call it the pack: most of its
 *  objects by name (at least two), or its interface folder. */
export function isPackClaimable(match: PackClaimMatch): boolean {
  const found = match.entries + match.variables + match.behaviors;
  return (found >= 2 && found * 5 >= match.total * 3) || (!!match.interfaceFolder && found * 2 >= match.total);
}

/**
 * Link content the card already holds to the pack it came from, so the pack's
 * later versions can reach it: an install record that owns the card's
 * same-named lore, variables, behaviours, rules and sounds, and the pack's
 * interface folder when the card has one. Nothing in the card changes but
 * which pack owns what. `version` is the pack version the content is taken to
 * be (the one it matches best), so the next update can tell the card's own
 * edits apart.
 */
export function claimPackInWorld(
  world: WorldDefinition,
  bundle: YuminaBundle,
  opts: { bundleId: string; version: number; colorKey: string; installId?: string },
): WorldDefinition {
  const installId = opts.installId ?? crypto.randomUUID();
  const free = unclaimed(world);
  const sourceIds: Record<string, string> = {};
  const pick = <P extends { id: string; name?: string }, W extends { id: string; name?: string }>(pack: readonly P[], card: readonly W[]) => {
    const byName = new Map<string, W>();
    for (const x of card) if (!byName.has(lower(x.name))) byName.set(lower(x.name), x);
    const ids: string[] = [];
    for (const item of pack) {
      const mine = byName.get(lower(item.name));
      if (!mine || ids.includes(mine.id)) continue;
      ids.push(mine.id);
      sourceIds[mine.id] = item.id;
    }
    return ids;
  };
  const entryIds = pick(bundle.entries, free.entries);
  const variableIds = pick(bundle.variables, free.variables);
  const reactionIds = pick(bundle.reactions ?? [], free.reactions);
  const ruleIds = pick(bundle.rules ?? [], free.rules);
  const audioTrackIds = pick(bundle.audioTracks ?? [], free.audioTracks);
  const slug = matchingPackFolder(world, bundle) ?? undefined;
  const varOf = new Map(Object.entries(sourceIds).map(([cardId, packId]) => [packId, cardId] as const));
  const settings = remapSettings(bundle.settings, (packId) => varOf.get(packId) ?? packId);
  const claimedEntryIds = new Set(entryIds);
  const entries = world.entries.map((e) => (claimedEntryIds.has(e.id) ? { ...e, bundleInstallId: installId } : e));
  const pickFrom = <T extends { id: string }>(ids: readonly string[], pool: readonly T[]) => ids.map((id) => pool.find((x) => x.id === id)).filter((x): x is T => !!x);
  const record: InstalledBundle = {
    installId,
    sourceBundleId: opts.bundleId,
    name: bundle.name || "Bundle",
    ...(slug ? { slug } : {}),
    colorKey: opts.colorKey,
    importedAt: new Date().toISOString(),
    originalHash: hashString(projectBundleContent({
      entries: pickFrom(entryIds, entries),
      variables: pickFrom(variableIds, world.variables),
      rules: pickFrom(ruleIds, world.rules),
      reactions: pickFrom(reactionIds, world.reactions ?? []),
      audioTracks: pickFrom(audioTrackIds, world.audioTracks ?? []),
      files: bundleFilesFor(slug, world.rootComponent?.files ?? {}),
    })),
    entryIds,
    variableIds,
    ruleIds,
    reactionIds,
    audioTrackIds,
    folderIds: [],
    worldbookIds: [],
    version: opts.version,
    ...(settings ? { settings } : {}),
    sourceIds,
  };
  return { ...world, entries, installedBundles: [...(world.installedBundles ?? []), record] };
}

/** Which of the pack's kept versions the card's content is closest to:
 *  the one with the most objects word for word the same (newest on a tie). */
export function closestPackVersion(world: WorldDefinition, versions: ReadonlyArray<{ version: number; bundle: YuminaBundle }>): number | null {
  let best: { version: number; same: number } | null = null;
  for (const v of versions) {
    const same = matchPackInWorld(world, v.bundle).same;
    if (!best || same > best.same || (same === best.same && v.version > best.version)) best = { version: v.version, same };
  }
  return best?.version ?? null;
}
