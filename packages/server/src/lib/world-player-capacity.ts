import { inArray, sql } from "drizzle-orm";
import { worldPlayerCapacity, type PlayerCapacity } from "@yumina/shared";
import type { DrizzleDB } from "../db/index.js";
import { worlds } from "../db/schema.js";

/** Read only the listed worlds, after ranking, deduplication and pagination. */
export async function loadPlayerCapacities(rd: DrizzleDB, ids: string[]): Promise<Map<string, PlayerCapacity | null>> {
  if (!ids.length) return new Map();
  const rows = await rd.select({
    id: worlds.id, gamePath: worlds.gamePath, tags: worlds.tags,
    settings: sql<unknown>`${worlds.schema} #> '{settings,multiplayer}'`,
  }).from(worlds).where(inArray(worlds.id, ids));
  return new Map(rows.map(row => [row.id, worldPlayerCapacity(row.settings, row.gamePath, row.tags)]));
}
