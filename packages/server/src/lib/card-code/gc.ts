/**
 * Removes card code files (store.ts) that no row points at any more.
 *
 * A save that changes a big interface makes a new file; the old one stays
 * while a version, a held edit or the card itself still names it, and after
 * that nothing ever reads it again. Once a week this sweep reads which files
 * worlds, world_versions and world_pending_edits name (on the replica, a page
 * at a time) and deletes the others, but only files written more than
 * KEEP_DAYS before the sweep began: a file just written whose row is not
 * saved yet, or that the replica has not caught up with, is never touched.
 * putCardCode writes a file again when it has not seen it within the hour, so
 * a file in use always looks recent or is named by a row.
 *
 * A row that does name a removed file still works: the player's browser falls
 * back to the source (app lib/card-code-fetch.ts), and the next save or play
 * read compiles it again.
 */
import { sql } from "drizzle-orm";
import { readPublic } from "../../db/index.js";
import { deleteObject, listObjectsBelow } from "../s3.js";
import { runExclusive } from "../leader.js";
import { externalEnabled } from "./store.js";

const KEEP_DAYS = 7;
const PAGE_ROWS = 50;
const PAUSE_MS = 100;
const TABLES = ["worlds", "world_versions", "world_pending_edits"] as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every card code sha256 any row names. */
export async function namedCardCode(db = readPublic()): Promise<Set<string>> {
  const named = new Set<string>();
  for (const table of TABLES) {
    let after = "";
    for (;;) {
      const page = await db.execute(sql`
        SELECT id::text AS id, schema->'rootComponent'->'compiled'->'codeRef'->>'sha256' AS sha
          FROM ${sql.identifier(table)}
         WHERE id::text > ${after}
         ORDER BY id::text
         LIMIT ${PAGE_ROWS}`);
      const rows = (page as unknown as { rows: { id: string; sha: string | null }[] }).rows;
      if (rows.length === 0) break;
      for (const row of rows) if (row.sha) named.add(row.sha);
      after = rows[rows.length - 1]!.id;
      await sleep(PAUSE_MS);
    }
  }
  return named;
}

export async function sweepCardCode(opts: { now?: number; dryRun?: boolean; db?: Parameters<typeof namedCardCode>[0] } = {}): Promise<{ kept: number; removed: number; removedBytes: number }> {
  const began = opts.now ?? Date.now();
  const named = await namedCardCode(opts.db);
  const cutoff = began - KEEP_DAYS * 24 * 60 * 60 * 1000;
  let kept = 0, removed = 0, removedBytes = 0;
  for await (const page of listObjectsBelow("card-code/")) {
    for (const object of page) {
      const sha = /^card-code\/([0-9a-f]{64})\.js$/.exec(object.key)?.[1];
      if (!sha || named.has(sha) || object.lastModified.getTime() >= cutoff) { kept++; continue; }
      if (!opts.dryRun) await deleteObject(object.key);
      removed++;
      removedBytes += object.bytes;
    }
  }
  return { kept, removed, removedBytes };
}

let interval: ReturnType<typeof setInterval> | null = null;
let kickoff: ReturnType<typeof setTimeout> | null = null;

function runOnce(): void {
  if (!externalEnabled()) return;
  // Checked daily; the six-day lease makes it run once a week fleet-wide.
  void runExclusive("card-code-gc", 6 * 24 * 60 * 60, async () => {
    const result = await sweepCardCode();
    console.info(`[card-code] sweep kept ${result.kept}, removed ${result.removed} (${(result.removedBytes / 1048576).toFixed(1)} MB)`);
  }).catch((err) => console.warn("[card-code] sweep failed:", (err as Error).message));
}

export function startCardCodeSweepInterval(): void {
  if (interval) return;
  kickoff = setTimeout(runOnce, 30 * 60 * 1000);
  interval = setInterval(runOnce, 24 * 60 * 60 * 1000);
}

export function stopCardCodeSweepInterval(): void {
  if (kickoff) { clearTimeout(kickoff); kickoff = null; }
  if (interval) { clearInterval(interval); interval = null; }
}
