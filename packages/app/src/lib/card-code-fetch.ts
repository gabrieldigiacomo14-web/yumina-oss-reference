/**
 * A card's compiled interface kept on the CDN (server lib/card-code/store.ts).
 *
 * A play response for a big card names its compiled code by sha256
 * (`compiled.codeRef`) instead of carrying it. Before anything reads the card,
 * the code is fetched from /cdn/card-code/<sha>.js and put back in
 * `compiled.code`, so the renderer, the room logic and everything else see the
 * card exactly as before. The file never changes, so the browser keeps it: a
 * second open of the same card downloads nothing.
 *
 * If the file cannot be had, the caller asks again without saying it fetches
 * code itself (CARD_CODE_SOURCE_HEADERS) and is sent the source to compile.
 */
import { COMPILED_FORMAT_VERSION, cardCodePath, needsCardCodeFetch } from "@yumina/shared";

const apiBase = import.meta.env?.VITE_API_URL || "";

/** The request headers of a browser that compiles the source itself. */
export const CARD_CODE_SOURCE_HEADERS: Readonly<Record<string, string>> = { "X-Card-Code": String(COMPILED_FORMAT_VERSION) };

const inFlight = new Map<string, Promise<string | null>>();

async function sha256Hex(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function fetchOnce(sha: string, reload: boolean): Promise<string | null> {
  try {
    const res = await fetch(`${apiBase}${cardCodePath(sha)}`, reload ? { cache: "reload" } : undefined);
    if (!res.ok) return null;
    const text = await res.text();
    const got = await sha256Hex(text);
    // A page without WebCrypto (plain http) cannot check; the name already came from the server.
    if (got !== null && got !== sha) return null;
    return text;
  } catch {
    return null;
  }
}

/** The code of one CDN file, fetched once per page however many ask. */
export function fetchCardCode(sha: string): Promise<string | null> {
  let p = inFlight.get(sha);
  if (!p) {
    p = fetchOnce(sha, false).then((text) => text ?? fetchOnce(sha, true));
    inFlight.set(sha, p);
    // A failure may be passing: the next open tries again.
    void p.then((text) => { if (text === null) inFlight.delete(sha); });
  }
  return p;
}

/**
 * Fills in `rootComponent.compiled.code` of a play response's schema when it
 * was sent as a CDN ref. True when there is nothing more to fetch; false when
 * the code could not be had (ask again with CARD_CODE_SOURCE_HEADERS).
 */
export async function hydrateCardCode(schema: unknown): Promise<boolean> {
  const rc = (schema as { rootComponent?: { compiled?: unknown } } | null | undefined)?.rootComponent;
  const compiled = rc?.compiled;
  if (!needsCardCodeFetch(compiled)) return true;
  const code = await fetchCardCode(compiled.codeRef.sha256);
  if (code === null) return false;
  (compiled as { code?: string }).code = code;
  return true;
}
