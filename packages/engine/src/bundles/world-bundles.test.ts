import { describe, expect, it } from "vitest";
import type { WorldDefinition, YuminaBundle } from "../types/index.js";
import {
  claimPackInWorld,
  closestPackVersion,
  isPackClaimable,
  matchPackInWorld,
  mergeBundleIntoWorld,
  planPackUpdate,
  updateBundleInWorld,
} from "./world-bundles.js";

// The merge helpers moved here from the app so the server lists a pack's
// cards with the same code the editor updates them with.

function world(): WorldDefinition {
  return {
    id: "w",
    version: "21.0.0",
    name: "Card",
    description: "",
    author: "",
    entries: [],
    variables: [],
    rules: [],
    components: [],
    audioTracks: [],
    customUI: [],
    customTags: [],
    entryFolders: [],
    loreUiBindings: [],
    worldbooks: [],
    rootComponent: { id: "root", name: "Root", files: { "index.tsx": "export default function MyWorld() {\n  return <Chat />;\n}" }, entry: "index.tsx" },
    settings: { maxTokens: 1000, maxContext: 10000, temperature: 1, topP: 1, frequencyPenalty: 0, presencePenalty: 0, playerName: "User", lorebookScanDepth: 2, lorebookRecursionDepth: 0 },
  } as unknown as WorldDefinition;
}

function v1(): YuminaBundle {
  return {
    bundleVersion: "3.0.0", name: "Shop", description: "", tags: [], createdAt: "2026-12-01T00:00:00.000Z", version: 1,
    entries: [
      { id: "rules", name: "Shop rules", content: "Prices are fixed.", role: "system", keywords: [], enabled: true, position: 0 } as never,
      { id: "keeper", name: "Shopkeeper", content: "Old and kind.", role: "character", keywords: [], enabled: true, position: 1 } as never,
    ],
    variables: [
      { id: "gold", name: "Gold", type: "number", defaultValue: 10 } as never,
      { id: "bag", name: "Bag", type: "json", defaultValue: [] } as never,
    ],
    rules: [],
    reactions: [],
    audioTracks: [],
    rootComponent: { id: "shop", name: "Shop", files: { "index.tsx": "export default function Shop() { return <div>v1</div>; }" }, entry: "index.tsx" },
  } as unknown as YuminaBundle;
}

function v2(): YuminaBundle {
  const b = v1();
  b.version = 2;
  b.entries = [{ ...b.entries[0]!, content: "Prices are fixed. No haggling." }, b.entries[1]!];
  b.variables = [{ ...b.variables[0]!, defaultValue: 20 }, b.variables[1]!];
  return b;
}

const installed = () => {
  const w = mergeBundleIntoWorld(world(), v1(), "pack", { colorKey: "c0" });
  return { world: w, installId: w.installedBundles!.at(-1)!.installId };
};

describe("mergeBundleIntoWorld (engine)", () => {
  it("installs the pack's lore, variables and interface under one install", () => {
    const { world: w } = installed();
    const record = w.installedBundles![0]!;
    expect(record.sourceBundleId).toBe("pack");
    expect(record.version).toBe(1);
    expect(record.colorKey).toBe("c0");
    expect(record.entryIds).toHaveLength(2);
    expect(record.variableIds).toHaveLength(2);
    expect(Object.keys(w.rootComponent!.files).some((p) => p.startsWith(`_bundles/${record.slug}/`))).toBe(true);
  });

  it("updates in place to a newer version", () => {
    const { world: w, installId } = installed();
    const { world: next, report } = updateBundleInWorld(w, installId, v2(), v1());
    expect(report.edits).toHaveLength(0);
    expect(next.installedBundles![0]!.version).toBe(2);
    expect(next.entries.find((e) => e.name === "Shop rules")!.content).toContain("No haggling");
    expect(next.variables.find((v) => v.name === "Gold")!.defaultValue).toBe(20);
  });
});

describe("planPackUpdate", () => {
  const previous = (v: number) => (v === 1 ? v1() : null);

  it("calls an untouched install ready, and one already on the newest current", () => {
    const { world: w } = installed();
    expect(planPackUpdate(w, "pack", v2(), 2, previous).map((p) => p.state)).toEqual(["ready"]);
    expect(planPackUpdate(w, "pack", v1(), 1, previous).map((p) => p.state)).toEqual(["current"]);
  });

  it("holds back an install whose lore the card changed", () => {
    const { world: w, installId } = installed();
    const record = w.installedBundles![0]!;
    const edited = { ...w, entries: w.entries.map((e) => (record.entryIds.includes(e.id) && e.name === "Shopkeeper" ? { ...e, content: "Young and rude." } : e)) };
    const [plan] = planPackUpdate(edited, "pack", v2(), 2, previous);
    expect(plan!.installId).toBe(installId);
    expect(plan!.state).toBe("edited");
    expect(plan!.edits).toBe(1);
  });

  it("holds back an install whose interface code the card changed", () => {
    const { world: w } = installed();
    const slug = w.installedBundles![0]!.slug!;
    const files = { ...w.rootComponent!.files, [`_bundles/${slug}/index.tsx`]: "export default function Shop() { return <div>mine</div>; }" };
    const edited = { ...w, rootComponent: { ...w.rootComponent!, files } };
    const [plan] = planPackUpdate(edited, "pack", v2(), 2, previous);
    expect(plan!.state).toBe("edited");
    expect(plan!.interfaceEdited).toBe(true);
  });

  it("asks for a look when the version the card sits on is no longer kept", () => {
    const { world: w } = installed();
    expect(planPackUpdate(w, "pack", v2(), 2, () => null)[0]!.state).toBe("unknown");
  });

  it("reads a pack's old role names as the card's loader rewrites them", () => {
    const old = v1();
    old.entries = [{ ...old.entries[0]!, role: "lore" } as never, old.entries[1]!];
    const w = mergeBundleIntoWorld(world(), old, "pack", { colorKey: "c0" });
    const loaded = { ...w, entries: w.entries.map((e) => (e.role === ("lore" as never) ? { ...e, role: "system" as never } : e)) };
    expect(planPackUpdate(loaded, "pack", v2(), 2, (v) => (v === 1 ? old : null))[0]!.state).toBe("ready");
  });

  it("ignores other packs' installs", () => {
    const { world: w } = installed();
    expect(planPackUpdate(w, "other", v2(), 2, previous)).toEqual([]);
  });
});

describe("claiming a pack a card already holds", () => {
  /** A card that copied the pack's content by hand: same names, no install. */
  const copied = () => {
    const w = world();
    const pack = v1();
    return {
      ...w,
      entries: [
        { ...pack.entries[0]!, id: "e1" },
        { ...pack.entries[1]!, id: "e2", content: "Changed by the card." },
        { id: "e3", name: "My own lore", content: "x", role: "lore", keywords: [], enabled: true, position: 2 } as never,
      ],
      variables: pack.variables.map((v, i) => ({ ...v, id: `v${i}` })),
    } as WorldDefinition;
  };

  it("finds the pack's objects by name and says which are word for word", () => {
    const match = matchPackInWorld(copied(), v1());
    expect(match.entries).toBe(2);
    expect(match.variables).toBe(2);
    expect(match.same).toBe(3);
    expect(match.total).toBe(4);
    expect(match.found.find((f) => f.name === "Shopkeeper")!.same).toBe(false);
    expect(isPackClaimable(match)).toBe(true);
  });

  it("does not call a card with one shared name the pack", () => {
    const w = { ...world(), entries: [{ ...v1().entries[0]!, id: "e1" }] } as WorldDefinition;
    expect(isPackClaimable(matchPackInWorld(w, v1()))).toBe(false);
  });

  it("links the content without changing it, and the next update treats the card's edits as its own", () => {
    const before = copied();
    const claimed = claimPackInWorld(before, v1(), { bundleId: "pack", version: 1, colorKey: "c1", installId: "claim" });
    const record = claimed.installedBundles![0]!;
    expect(record.sourceBundleId).toBe("pack");
    expect(record.version).toBe(1);
    expect(record.entryIds.sort()).toEqual(["e1", "e2"]);
    expect(record.variableIds.sort()).toEqual(["v0", "v1"]);
    expect(record.sourceIds).toMatchObject({ e1: "rules", e2: "keeper", v0: "gold", v1: "bag" });
    expect(record.slug).toBeUndefined();
    expect(claimed.entries.map((e) => e.content)).toEqual(before.entries.map((e) => e.content));
    expect(claimed.entries.find((e) => e.id === "e3")!.bundleInstallId).toBeUndefined();

    const [plan] = planPackUpdate(claimed, "pack", v2(), 2, (v) => (v === 1 ? v1() : null));
    expect(plan!.state).toBe("edited");
    const { world: updated } = updateBundleInWorld(claimed, "claim", v2(), v1());
    expect(updated.entries.find((e) => e.name === "Shop rules")!.content).toContain("No haggling");
    expect(updated.entries.find((e) => e.name === "Shopkeeper")!.content).toBe("Changed by the card.");
    expect(updated.entries.find((e) => e.name === "My own lore")).toBeTruthy();
  });

  it("is never offered for content another install already owns", () => {
    const { world: w } = installed();
    expect(matchPackInWorld(w, v1()).entries).toBe(0);
  });

  it("picks the kept version the card's content is closest to", () => {
    const w = copied();
    expect(closestPackVersion(w, [{ version: 1, bundle: v1() }, { version: 2, bundle: v2() }])).toBe(1);
  });
});
