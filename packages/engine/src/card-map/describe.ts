/**
 * The Map in words: the picture the Studio draws of a card, written out for a reader that cannot
 * see it (the Studio assistant, an outside assistant over the MCP, a game developer's terminal).
 *
 * Nothing is worked out here. `cardMapOf` decides what is on the Map; this only writes it down, in
 * the app's own English (english.ts, copied from the app's locale), so the words a model reads are
 * the words a creator sees.
 */
import type { WorldDefinition } from "../types/index.js";
import { cardMapOf, usesBox, type CardMapView, type MapAi, type MapBox, type MapKind, type Translate } from "./card-map.js";
import { CARD_MAP_ENGLISH } from "./english.js";

/** The app's English for the canvas rows and the Map. A key it lacks comes back as `defaultValue`, or as itself. */
export const cardMapEnglish: Translate = (key, opts) => {
  const found = key.split(".").reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], CARD_MAP_ENGLISH);
  if (typeof found !== "string") return typeof opts?.defaultValue === "string" ? opts.defaultValue : key;
  return found.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(opts?.[name] ?? ""));
};

export interface DescribeCardMapOptions {
  /** One AI or one box, by name or id: only it and what it is linked to are written. */
  focus?: string;
  /** Another wording than the app's English. */
  t?: Translate;
}

const SECTION: Record<MapKind, string> = { game: "game", lore: "lorebooks", val: "variables", mem: "memory" };
const same = (a: string | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

/** Entries named per lorebook: enough to see what a book is about without paying for every name in a
 *  card of thousands (one Star Wars card has 8,232). The names are shared out among the lorebooks (ten
 *  volumes of a hundred came to 18k tokens at 60 each), never fewer than LORE_FLOOR a book. A box the
 *  reader focused on is listed further. */
const LORE_LISTED = 60;
const LORE_BUDGET = 300;
const LORE_FLOOR = 15;
const LORE_LISTED_FOCUSED = 400;

function boxLines(box: MapBox, users: MapAi[], limit = LORE_LISTED): string[] {
  const head = [`[${box.id}] ${box.title}`];
  if (box.label) head.push(box.label);
  if (box.sub) head.push(box.sub);
  if (box.count !== undefined) head.push(`${box.count} ${box.kind === "lore" ? (box.count === 1 ? "entry" : "entries") : box.count === 1 ? "variable" : "variables"}`);
  const who = users.map((ai) => ai.name).join(", ");
  head.push(box.kind === "game" ? `calls: ${who}` : users.length ? `used by: ${who}` : "used by nobody");
  // A lorebook is listed up to its limit, then counted: the reader can find any entry by name with grep_world.
  const all = [...box.rows, ...(box.rest ?? [])].map((row) => (row.tag ? `${row.name} (${row.tag.text})` : row.name));
  const rows = box.kind === "lore" ? all.slice(0, limit) : all;
  const unlisted = all.length - rows.length + (!box.rest && box.more > 0 ? box.more : 0);
  const more = unlisted > 0 ? [box.kind === "lore" && all.length > rows.length ? `+ ${unlisted} more (find one with grep_world)` : `+ ${unlisted} more`] : [];
  if (!rows.length) return [head.join(" · ")];
  // Variables and what a game hands over are short names: one line. Lore entries get a line each.
  return box.kind === "lore"
    ? [head.join(" · "), ...[...rows, ...more].map((row) => `  - ${row}`)]
    : [head.join(" · "), `  ${[...rows, ...more].join(", ")}`];
}

function aiLines(ai: MapAi, view: CardMapView, t: Translate): string[] {
  const title = (id: string) => view.boxes.find((b) => b.id === id)?.title ?? id;
  if (ai.code) {
    // What the code itself says about the call, when it says anything: its first instruction, what it sends, the answer's shape.
    const said = [ai.when && `  activates: ${ai.when}`, ai.into && `  gets: ${ai.into.text}`, ai.outs.length && `  does: ${ai.outs.map((o) => o.text).join("; ")}`].filter((x): x is string => !!x);
    // A name the creator gave it on the canvas hides where the call is; say it, so the call can be found.
    const at = ai.codeAt && !ai.name.includes(ai.codeAt) ? ` at ${ai.codeAt}` : "";
    return [`AI "${ai.name}" · ${t("blueprint.cardMap.code")}${at} · no settings on the card`, ...said];
  }
  const head = [`AI "${ai.name}" (id ${ai.id})`, ai.when, ai.model.text].filter(Boolean).join(" · ");
  const lines = [head];
  if (ai.call) lines.push(`  call: ${ai.call}`);
  lines.push(`  gets: ${ai.into ? ai.into.text : t("blueprint.cardMap.nothingIn")}${ai.from ? ` (from ${title(ai.from)})` : ""}`);
  if (ai.knows.length) lines.push(`  knows: ${ai.knows.map((k) => (k.amount ? `${k.label} (${k.amount})` : k.label) + ` [${k.box}]`).join("; ")}`);
  if (ai.outs.length) lines.push(`  does: ${ai.outs.map((o) => (o.box ? `${o.text} -> [${o.box}]` : o.text)).join("; ")}`);
  return lines;
}

/**
 * A card's Map as text: one block per box (the game, lorebooks, sets of variables, memory), one per
 * AI (when it activates, its model, what it gets, what it knows, what it does), then the rules.
 * Box ids in square brackets are the links: an AI's `knows` and `does` name the boxes they touch.
 * The same four words the canvas puts on an AI's block.
 */
export function describeCardMap(world: WorldDefinition, options: DescribeCardMapOptions = {}): string {
  const t = options.t ?? cardMapEnglish;
  const view = cardMapOf(world, t);
  const name = (world as { name?: string }).name?.trim();
  const out: string[] = [name ? `The canvas of "${name}"` : "The canvas of this card"];

  let boxes = view.boxes;
  let ais = view.ais;
  let rules = view.rules;
  const focus = options.focus?.trim();
  if (focus) {
    const ai = view.ais.find((a) => same(a.id, focus) || same(a.name, focus));
    const box = ai ? undefined : view.boxes.find((b) => same(b.id, focus) || same(b.title, focus));
    if (ai) {
      ais = [ai];
      boxes = view.boxes.filter((b) => usesBox(ai, b.id));
      rules = null;
      out.push(`Only "${ai.name}" and the boxes it is linked to.`);
    } else if (box) {
      boxes = [box];
      ais = view.ais.filter((a) => usesBox(a, box.id));
      rules = null;
      out.push(`Only "${box.title}" and the AIs linked to it.`);
    } else {
      out.push(`Nothing on the canvas is named "${focus}". The whole canvas follows.`);
    }
  }
  out.push("Left of the canvas: what the card holds. Right, in the AI column: who acts. [ids] are the links between them.");

  const kinds: MapKind[] = ["game", "lore", "val", "mem"];
  for (const kind of kinds) {
    const own = boxes.filter((b) => b.kind === kind);
    if (!own.length) continue;
    out.push("", SECTION[kind].toUpperCase());
    const each = boxes.length === 1 ? LORE_LISTED_FOCUSED : Math.max(LORE_FLOOR, Math.min(LORE_LISTED, Math.floor(LORE_BUDGET / own.length)));
    for (const box of own) out.push(...boxLines(box, view.ais.filter((ai) => usesBox(ai, box.id)), each));
  }
  out.push("", t("blueprint.cardMap.whoActs").toUpperCase());
  if (!ais.length) out.push("no AI");
  for (const ai of ais) out.push(...aiLines(ai, view, t));
  if (rules) {
    const total = rules.names.length + rules.more;
    out.push("", `${t("blueprint.cardMap.rules").toUpperCase()} (${total}): ${[...rules.names, ...(rules.more ? [`+ ${rules.more} more`] : [])].join("; ")}`);
  }
  return out.join("\n");
}
