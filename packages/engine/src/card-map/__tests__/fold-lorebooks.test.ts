import { describe, expect, it } from "vitest";
import type { WorldDefinition } from "../../types/index.js";
import { cardMapOf, loreBoxId } from "../card-map.js";
import { tavern, tavernCellar } from "./samples.js";

const t = (key: string, opts?: Record<string, unknown>) => (opts ? `${key} ${JSON.stringify(opts)}` : key);

/** The tavern with a file per regular, each switched on when the regular is named. */
const regulars = (names: string[]) => {
  const base = tavern(false) as unknown as { entries: Record<string, unknown>[]; worldbooks: unknown[] };
  return {
    ...base,
    entries: [...base.entries, ...names.map((n) => ({ id: `who-${n}`, name: n, content: `${n} drinks here.`, role: "character", section: "system-presets", position: 0, alwaysSend: true, keywords: [], conditions: [], conditionLogic: "all", enabled: true, worldbookId: `file-${n}` }))],
    worldbooks: names.map((n, i) => ({ id: `file-${n}`, name: `${n} Regular File`, activation: { mode: "keywords", keywords: [n] }, order: i + 1 })),
  } as unknown as WorldDefinition;
};

describe("lorebooks that look alike", () => {
  it("draws a file per regular as one box, and the AI knows them once", () => {
    const view = cardMapOf(regulars(["Greybeard", "Moss", "Pip", "Thorn"]), t);
    const lore = view.boxes.filter((b) => b.kind === "lore");
    const group = lore.find((b) => b.members);
    expect(group?.title).toBe("Regular File");
    expect(group?.rows.map((r) => r.name)).toEqual(["Greybeard", "Moss", "Pip", "Thorn"]);
    expect(group?.members?.map((m) => m.lore)).toEqual(["file-Greybeard", "file-Moss", "file-Pip", "file-Thorn"]);
    expect(lore.some((b) => b.id === loreBoxId("file-Moss"))).toBe(false);
    const knows = view.ais[0]!.knows.filter((k) => k.kind === "lore");
    expect(knows.filter((k) => k.box === group!.id)).toHaveLength(1);
    expect(knows.some((k) => k.box.startsWith("lore:file-"))).toBe(false);
  });

  it("keeps three of them as boxes of their own", () => {
    const view = cardMapOf(regulars(["Greybeard", "Moss", "Pip"]), t);
    expect(view.boxes.some((b) => b.members)).toBe(false);
    expect(view.boxes.filter((b) => b.id.startsWith("lore:file-"))).toHaveLength(3);
  });

  it("never folds the lorebook an AI lives in", () => {
    const view = cardMapOf(tavernCellar(), t);
    expect(view.boxes.some((b) => b.members)).toBe(false);
    expect(view.boxes.some((b) => b.id === loreBoxId("cellar"))).toBe(true);
  });
});
