/** Shared contract for storing a rootComponent's pre-compiled JS on the world,
 *  so play-time can skip the in-browser Sucrase/bundler compile.
 *
 *  Deliberately dependency-free (no Sucrase / bundler import) so world-renderer
 *  can import it cheaply to VALIDATE a stored blob and only pull the heavy
 *  compiler on the fallback path. The editor imports it at save-time to STAMP
 *  the blob. */

/** Format version of stored pre-compiled JS. Bump whenever the compiler output
 *  or the sandbox runtime's expectations of it change, so a world carrying an
 *  older `compiled` blob falls back to a fresh compile instead of shipping
 *  incompatible code to the sandbox. */
export const COMPILED_FORMAT_VERSION = 1;

/** Bump when the server's minifier (server lib/card-code/minify.ts) changes
 *  what it outputs in a way an older copy must not keep going out. */
export const MINIFIER_VERSION = 3;

export interface CompiledRoot {
  /** Bundled/transformed JS produced from { entryFile, files }. */
  code: string;
  /** Hash of the source it was produced from — must match the live files. */
  filesHash: string;
  /** COMPILED_FORMAT_VERSION at stamp time. */
  compilerVersion: number;
  /** Set by the server on a player's copy: it checked `filesHash` against the
   *  source and sent `files: {}`. Never stored. */
  sourceOmitted?: boolean;
  /** The code was minified on the server: an interface its author keeps from
   *  others (server lib/card-code/stamp.ts compileKeptNow). Runs the same. */
  minified?: boolean;
  /** Which minifier made a `minified` copy (MINIFIER_VERSION). A copy from an
   *  older one is rebuilt before it goes out: version 1 broke cards whose
   *  entry file imports something as React, version 2 renamed functions a
   *  card compares by name (12/12). */
  minifier?: number;
  /** Compiled from the source after the gallery adaptation the browser would
   *  make (gallery-adapt.ts); `filesHash` is still the stored source's. */
  galleryAdapted?: boolean;
  /** Where the code is kept when it is not in the row: a file on the CDN named
   *  by the sha256 of the code (cardCodePath). A stored copy with a ref has no
   *  `code`; the browser fetches it (once: the file never changes) and fills
   *  `code` in before anything reads it (app lib/card-code-fetch.ts). */
  codeRef?: CardCodeRef;
}

/** A compiled copy kept on the CDN instead of in the card's row. */
export interface CardCodeRef {
  /** Hex sha256 of the code's UTF-8 bytes: the file's name and its check. */
  sha256: string;
  /** Its size in bytes, for the numbers (and a sanity check). */
  bytes: number;
  /** The server's signature binding this file to the card's filesHash; a ref
   *  without a valid one is ignored (server lib/card-code/store.ts). */
  sig?: string;
}

export function isCardCodeRef(value: unknown): value is CardCodeRef {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return typeof v.sha256 === "string" && /^[0-9a-f]{64}$/.test(v.sha256) && typeof v.bytes === "number" && Number.isSafeInteger(v.bytes) && v.bytes >= 0;
}

/** Storage key of a compiled copy kept on the CDN. */
export function cardCodeKey(sha256: string): string {
  return `card-code/${sha256}.js`;
}

/** Public, immutable address of that file (served by the server's /cdn route). */
export function cardCodePath(sha256: string): string {
  return `/cdn/card-code/${sha256}.js`;
}

/** A compiled copy whose code is still to be fetched from the CDN. */
export function needsCardCodeFetch(compiled: unknown): compiled is CompiledRoot & { codeRef: CardCodeRef } {
  if (!compiled || typeof compiled !== "object") return false;
  const c = compiled as { code?: unknown; codeRef?: unknown };
  return typeof c.code !== "string" && isCardCodeRef(c.codeRef);
}

/** Request header saying the browser fetches a CDN-kept compiled copy itself. */
export const CARD_CODE_REF_HEADER_NAME = "X-Card-Code-Ref";

/** Request header naming the compiled format this browser runs. The server
 *  leaves a card's source out of a play response only for a browser that
 *  sends it with the server's own COMPILED_FORMAT_VERSION. */
export const CARD_CODE_REQUEST_HEADERS: Readonly<Record<string, string>> = {
  "X-Card-Code": String(COMPILED_FORMAT_VERSION),
  // This browser fetches a compiled copy kept on the CDN (codeRef) itself.
  // A browser without it is sent the code in the response, or the source.
  [CARD_CODE_REF_HEADER_NAME]: "1",
};

/** Stable, fast (non-crypto) hash of a rootComponent's source. Used only to
 *  detect whether a stored `compiled` blob still matches the live files — NOT
 *  for security. djb2 over a canonical JSON of { entryFile, sorted files },
 *  with a length suffix to cut collision risk. */
export function hashRootFiles(entryFile: string, files: Record<string, string>): string {
  const sortedKeys = Object.keys(files).sort();
  const canonical = JSON.stringify({ entryFile, files: sortedKeys.map((k) => [k, files[k]]) });
  let h = 5381;
  for (let i = 0; i < canonical.length; i++) {
    h = (((h << 5) + h) ^ canonical.charCodeAt(i)) >>> 0;
  }
  return h.toString(36) + ":" + canonical.length.toString(36);
}

/** True when the compiled code can be run for this root: checked here against
 *  the source, or, when the server left the source out, checked there. */
export function isCompiledUsable(
  compiled: CompiledRoot | undefined,
  entryFile: string,
  files: Record<string, string>,
): compiled is CompiledRoot {
  if (compiled?.sourceOmitted && Object.keys(files).length === 0) {
    return typeof compiled.code === "string" && compiled.compilerVersion === COMPILED_FORMAT_VERSION;
  }
  return isCompiledValid(compiled, entryFile, files);
}

/** True when a stored compiled blob can be trusted for the given live source. */
export function isCompiledValid(
  compiled: CompiledRoot | undefined,
  entryFile: string,
  files: Record<string, string>,
): compiled is CompiledRoot {
  return (
    !!compiled &&
    typeof compiled.code === "string" &&
    compiled.compilerVersion === COMPILED_FORMAT_VERSION &&
    compiled.filesHash === hashRootFiles(entryFile, files)
  );
}
