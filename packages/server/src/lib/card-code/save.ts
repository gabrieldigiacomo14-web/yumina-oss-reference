/**
 * What a save stores as a card's compiled interface.
 *
 * The editor no longer sends its compiled copy: on the biggest cards it was as
 * big as the source and halved what a save could hold (10 MiB). A save keeps
 * the compiled copy it already had when it was built from the files being
 * saved, puts a big one on the CDN (store.ts), and otherwise stores none and
 * has the server compile one right after (stamp.ts), the same compiler the
 * editor used. Until that lands (about a second) players compile live, as
 * they always could.
 *
 * Nothing a request sends goes to the CDN, and a request cannot name a CDN
 * file: only the server's own compiles go up (store.ts). An older editor
 * still sending its compiled copy (an open tab from before) has it kept in the
 * row when it matches the files, exactly as before; the server's compile
 * replaces it with a CDN copy at the next play (stamp.ts).
 */
import { COMPILED_FORMAT_VERSION, hashRootFiles, isCardCodeRef } from "@yumina/shared";
import { cardCodeExists, compiledHasCode } from "./store.js";

type Root = Record<string, unknown> & { entryFile?: unknown; files?: unknown; compiled?: unknown };
type Compiled = Record<string, unknown> & { code?: unknown; codeRef?: unknown; filesHash?: unknown; compilerVersion?: unknown };

function rootOf(schema: unknown): Root | null {
  const rc = (schema as { rootComponent?: unknown } | null | undefined)?.rootComponent;
  return rc && typeof rc === "object" && !Array.isArray(rc) ? (rc as Root) : null;
}

function sourceOf(rc: Root): { entryFile: string; files: Record<string, string> } | null {
  const files = rc.files;
  if (!files || typeof files !== "object" || Array.isArray(files)) return null;
  const values = Object.values(files as Record<string, unknown>);
  if (values.length === 0 || !values.every((v) => typeof v === "string")) return null;
  return { entryFile: typeof rc.entryFile === "string" && rc.entryFile ? rc.entryFile : "index.tsx", files: files as Record<string, string> };
}

export interface PreparedSave<S> {
  schema: S;
  /** No current compiled copy was kept: compile one once the save lands. */
  needsStamp: boolean;
}

/**
 * The schema to store, with the compiled copy that goes with its files (or
 * none). `stored` is the row's schema before this save, whose compiled copy is
 * reused when the files did not change.
 */
export async function prepareCompiledForSave<S>(schema: S, stored: unknown): Promise<PreparedSave<S>> {
  const rc = rootOf(schema);
  if (!rc) return { schema, needsStamp: false };
  const source = sourceOf(rc);
  if (!source) {
    // No interface code (or code this server does not read): nothing to compile.
    if (rc.compiled === undefined) return { schema, needsStamp: false };
    const { compiled: _none, ...rest } = rc;
    return { schema: { ...(schema as object), rootComponent: rest } as S, needsStamp: false };
  }
  const filesHash = hashRootFiles(source.entryFile, source.files);
  const current = (c: unknown): c is Compiled => {
    if (!c || typeof c !== "object" || Array.isArray(c)) return false;
    const v = c as Compiled;
    return v.filesHash === filesHash && v.compilerVersion === COMPILED_FORMAT_VERSION && compiledHasCode(v);
  };
  // What a request sent: its code may be kept in the row, as before, but a
  // CDN ref it carries is dropped (a ref is the server's word that the file
  // holds this card's compile). The stored copy's ref the server wrote itself.
  const sentRaw = rc.compiled;
  const sent = sentRaw && typeof sentRaw === "object" && !Array.isArray(sentRaw) && typeof (sentRaw as Compiled).code === "string"
    ? (({ codeRef: _forged, ...inline }) => inline)(sentRaw as Compiled) as Compiled
    : null;
  const before = rootOf(stored)?.compiled;
  let chosen: Compiled | null = current(sent) ? sent : current(before) ? before : null;
  // A stored ref names a file this storage must really have (it may have been
  // removed as unused while a held copy waited).
  if (chosen && typeof chosen.code !== "string" && isCardCodeRef(chosen.codeRef) && !(await cardCodeExists(chosen.codeRef))) chosen = null;

  const { compiled: _previous, ...rest } = rc;
  const nextRoot: Root = chosen ? { ...rest, compiled: chosen } : rest;
  return { schema: { ...(schema as object), rootComponent: nextRoot } as S, needsStamp: !chosen };
}
