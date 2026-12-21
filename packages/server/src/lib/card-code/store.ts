/**
 * A card's compiled interface code, kept on the CDN instead of in its row.
 *
 * The biggest cards carried 4-5 MB of compiled code in worlds.schema next to
 * the same amount of source. Every save sent it, every version copied it, and
 * every player downloaded it again on every open (the session response is
 * no-store). Now the compiled copy is a file named by the sha256 of its code
 * (`card-code/<sha>.js`, served at /cdn/card-code/<sha>.js as immutable), and
 * the row keeps `compiled.codeRef = { sha256, bytes }` instead of `code`.
 *
 * Content-addressed, so a file is never rewritten: identical code from two
 * cards or two versions is one file, a restored version finds its file still
 * there, and the browser and the edge keep it for a year.
 *
 * Only code the server compiled itself goes up (stamp.ts, after a save or a
 * play read): never a copy a browser sent, so what players run is always what
 * the card's source compiles to, and nobody can put bytes of their choosing on
 * the CDN. One file is at most MAX_CARD_CODE_BYTES; files no row points at are
 * removed (gc.ts).
 *
 * Only a plain stamp goes out: a kept interface's minified copy
 * (lib/sealed-entries.ts) stays in the row, so every reader it is sent to gets
 * its code exactly as before. Small interfaces (the default chat) stay inline
 * too: a second request costs more than their bytes.
 *
 * CARD_CODE_EXTERNAL=off writes nothing new to the CDN (rows keep their code
 * inline, as before); refs already written keep working.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cardCodeKey, isCardCodeRef, type CardCodeRef } from "@yumina/shared";
import { env, IS_LOCAL_EDITION } from "../env.js";
import { getObjectBufferLimited, headObject, isS3Configured, putObject } from "../s3.js";

/** Below this many characters of compiled code the copy stays in the row. */
export const EXTERNAL_MIN_CHARS = 64_000;
/** The biggest compiled copy put on the CDN. Saves are capped at 10 MiB of
 *  source; compiled code is about as big. A bigger one stays in the row. */
export const MAX_CARD_CODE_BYTES = 16 * 1024 * 1024;

/** The open-source edition keeps code in rows: one person on one machine
 *  gains nothing from a second file, and it runs no sweeper (gc.ts). */
export function externalEnabled(): boolean {
  return process.env.CARD_CODE_EXTERNAL !== "off" && !IS_LOCAL_EDITION && isS3Configured();
}

/** sha256 hex of the code's UTF-8 bytes. */
export function sha256Hex(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

/** Files this instance wrote or saw lately, so the same code is not uploaded
 *  twice in a row. Forgotten after an hour: gc.ts may remove a file nothing
 *  points at, and only ever one unreferenced for a day or more. */
const known = new Map<string, number>();
const MAX_KNOWN = 20_000;
const KNOWN_FOR_MS = 60 * 60 * 1000;
function remember(sha: string) {
  if (known.size >= MAX_KNOWN) known.clear();
  known.set(sha, Date.now());
}
function isKnown(sha: string): boolean {
  const at = known.get(sha);
  return at !== undefined && Date.now() - at < KNOWN_FOR_MS;
}

/** Puts server-compiled code on the CDN and says where. Written again (same
 *  bytes, same name) unless this instance wrote it within the hour, so a file
 *  in use always has a recent write time for the sweeper (gc.ts). */
export async function putCardCode(code: string): Promise<CardCodeRef> {
  const bytes = Buffer.from(code, "utf8");
  if (bytes.length > MAX_CARD_CODE_BYTES) throw new Error(`compiled code is ${bytes.length} bytes, over ${MAX_CARD_CODE_BYTES}`);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (!isKnown(sha256)) {
    await putObject(cardCodeKey(sha256), bytes, "text/javascript; charset=utf-8");
    remember(sha256);
  }
  return { sha256, bytes: bytes.length };
}

/** Whether the file a ref names is really there (a ref imported from another
 *  site, or copied by hand, may name a file this storage never had). */
export async function cardCodeExists(ref: CardCodeRef): Promise<boolean> {
  if (isKnown(ref.sha256)) return true;
  return headObject(cardCodeKey(ref.sha256)).then((h) => h.contentLength === ref.bytes, () => false);
}

/** The code a ref names, checked against its hash; null when it is missing. */
export async function readCardCode(ref: CardCodeRef): Promise<string | null> {
  try {
    const buf = await getObjectBufferLimited(cardCodeKey(ref.sha256), MAX_CARD_CODE_BYTES);
    if (createHash("sha256").update(buf).digest("hex") !== ref.sha256) return null;
    return buf.toString("utf8");
  } catch {
    return null;
  }
}

type CompiledLike = Record<string, unknown> & { code?: unknown; codeRef?: unknown; minified?: unknown; filesHash?: unknown };

/** The server's signature on a ref: this file is the compile of the source
 *  whose hash is filesHash. A ref without it (written by anything but the
 *  server's own compile, e.g. a forged save or an import) is not believed, so
 *  a card can never make players run a file that is not its own compile. */
function refSignature(sha256: string, filesHash: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`card-code:${sha256}:${filesHash}`).digest("hex").slice(0, 32);
}

/** True when a stored compiled copy's CDN ref was written by this server for its filesHash. */
export function refTrusted(compiled: unknown): boolean {
  if (!compiled || typeof compiled !== "object") return false;
  const c = compiled as CompiledLike;
  if (!isCardCodeRef(c.codeRef) || typeof c.filesHash !== "string") return false;
  const sig = (c.codeRef as { sig?: unknown }).sig;
  if (typeof sig !== "string" || sig.length !== 32) return false;
  const want = refSignature(c.codeRef.sha256, c.filesHash);
  return timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}

/** The schema without a compiled copy whose only code is a ref this server did
 *  not sign (a forged save, another site's import): a browser must never be
 *  pointed at a file that is not this card's own compile. */
export function dropUntrustedRef<S>(schema: S): S {
  const rc = (schema as { rootComponent?: Record<string, unknown> } | null | undefined)?.rootComponent;
  const compiled = rc?.compiled as CompiledLike | undefined;
  if (!rc || !compiled || typeof compiled !== "object" || !("codeRef" in compiled)) return schema;
  if (refTrusted(compiled)) return schema;
  const { codeRef: _untrusted, ...rest } = compiled;
  const nextRoot = typeof rest.code === "string" ? { ...rc, compiled: rest } : (({ compiled: _gone, ...r }) => r)(rc);
  return { ...(schema as object), rootComponent: nextRoot } as S;
}

/** True when a stored compiled copy has its code: inline, or on the CDN under a ref this server signed. */
export function compiledHasCode(compiled: unknown): boolean {
  if (!compiled || typeof compiled !== "object") return false;
  const c = compiled as CompiledLike;
  return typeof c.code === "string" || refTrusted(c);
}

/** Whether this compiled copy should move to the CDN. */
export function shouldExternalize(compiled: unknown): compiled is CompiledLike & { code: string } {
  if (!compiled || typeof compiled !== "object" || Array.isArray(compiled)) return false;
  const c = compiled as CompiledLike;
  // A kept interface's minified copy stays in the row (see the top of this file).
  return typeof c.code === "string" && c.code.length >= EXTERNAL_MIN_CHARS && c.minified !== true;
}

/**
 * A compiled copy THE SERVER JUST BUILT, with its code on the CDN; or the copy
 * unchanged when it should stay inline, external storage is off, it is too
 * big, or the upload fails (it is then stored inline, as before). Never call
 * this with code that came from a request.
 */
export async function externalizeServerCompiled<T>(compiled: T): Promise<T> {
  if (!externalEnabled() || !shouldExternalize(compiled)) return compiled;
  const filesHash = (compiled as CompiledLike).filesHash;
  if (typeof filesHash !== "string") return compiled;
  try {
    const { code, ...rest } = compiled as CompiledLike & { code: string };
    const ref = await putCardCode(code);
    return { ...rest, codeRef: { ...ref, sig: refSignature(ref.sha256, filesHash) } } as T;
  } catch (err) {
    console.warn("[card-code] could not put compiled code on the CDN; kept inline:", err instanceof Error ? err.message : err);
    return compiled;
  }
}
