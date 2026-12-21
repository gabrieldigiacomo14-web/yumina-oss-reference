/**
 * What of a game state may reach a browser. The engine keeps the values of variables a player's club rank does not
 * reach in `metadata.heldValues` (lib/member-parts.ts, engine `heldVariables`): they wait in the save for a renewal,
 * and in a story room they can be the values a member's play gave them. A save is written with them; a reply never
 * carries them. Every JSON answer under /api passes `stripHeldValuesFromJson` (index.ts), and every stream event
 * that can carry a state goes through `clientSseData`.
 */
import type { MiddlewareHandler } from "hono";

const MARK = '"heldValues"';

/** The value with every `metadata.heldValues` taken out: a new object along the path where one went, the same
 *  value otherwise. */
export function withoutHeldValues<T>(value: T): T {
  const walk = (node: unknown, key: string | null): unknown => {
    if (Array.isArray(node)) {
      let out: unknown[] | null = null;
      node.forEach((item, index) => {
        const next = walk(item, null);
        if (next !== item) { out ??= node.slice(); out[index] = next; }
      });
      return out ?? node;
    }
    if (!node || typeof node !== "object") return node;
    const record = node as Record<string, unknown>;
    let out: Record<string, unknown> | null = null;
    if (key === "metadata" && "heldValues" in record) {
      out = { ...record };
      delete out.heldValues;
    }
    for (const [childKey, child] of Object.entries(out ?? record)) {
      const next = walk(child, childKey);
      if (next !== child) { out ??= { ...record }; out[childKey] = next; }
    }
    return out ?? node;
  };
  return walk(value, null) as T;
}

/** A stream event's data with held values taken out. Most events name none: they pass as they are. */
export function clientSseData(data: string): string {
  if (!data.includes(MARK)) return data;
  try {
    return JSON.stringify(withoutHeldValues(JSON.parse(data)));
  } catch {
    return data;
  }
}

/** A stream event (Hono's writeSSE message) with held values taken out of its data. */
export function clientSseMessage<T extends { data: unknown }>(message: T): T {
  if (typeof message.data !== "string") return message;
  const data = clientSseData(message.data);
  return data === message.data ? message : { ...message, data };
}

/** Takes held values out of a JSON answer. Only an answer that names them is read again and rebuilt. */
export const stripHeldValuesFromJson: MiddlewareHandler = async (c, next) => {
  await next();
  if (!c.res.headers.get("content-type")?.includes("application/json")) return;
  const text = await c.res.clone().text();
  if (!text.includes(MARK)) return;
  let body: string;
  try {
    body = JSON.stringify(withoutHeldValues(JSON.parse(text)));
  } catch {
    return;
  }
  const old = c.res;
  const headers = new Headers(old.headers);
  headers.delete("content-length");
  // cleared first: Hono copies the old answer's headers onto a new one, its content-length too
  c.res = undefined;
  c.res = new Response(body, { status: old.status, statusText: old.statusText, headers });
};
