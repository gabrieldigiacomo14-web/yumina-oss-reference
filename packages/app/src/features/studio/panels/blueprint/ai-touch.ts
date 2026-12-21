/**
 * What one AI touches on the board: the shelves of lore it knows, the variables it reads or sets,
 * the memory it reads or is kept in.
 *
 * Nothing is worked out here about the card. Who reads and writes what is the engine's one
 * derivation (`cardMapOf`, the same picture the assistant's `read_map` describes); this file only
 * says which of the board's blocks and rows those boxes are, and writes the light for them.
 */
import { CARD_AI, CARD_LOREBOOK, aiColours, memoriesOf, type CardMapView, type MapAi, type PlaceAiRow, type WorldDefinition } from "@yumina/engine";

/** The board's blocks an AI can touch: a shelf of lore, the variables, the memory (Context). */
export type TouchKind = "lore" | "state" | "context";
export interface AiTouch {
  kind: TouchKind;
  /** Whose block: "" is the card's own, otherwise a scenario's id. */
  owner: string;
  knows: boolean;
  changes: boolean;
  /** Variables: the rows meant, each known, changed or both. A shelf of lore and the memory are touched whole. */
  rows?: { id: string; knows: boolean; changes: boolean }[];
}

/** The Map's AI for a row on the board: the card's own AI, a declared AI by its book, anything else by its key. */
export function mapAiOf(view: CardMapView, row: Pick<PlaceAiRow, "key" | "bookId">): MapAi | undefined {
  const id = row.key === "narrator" ? CARD_AI : row.bookId ?? row.key;
  return view.ais.find((ai) => ai.id === id) ?? view.ais.find((ai) => ai.id === row.key);
}

export function aiTouches(world: WorldDefinition, ai: MapAi): AiTouch[] {
  const variables = (world as unknown as { variables?: { id: string; worldbookId?: string }[] }).variables ?? [];
  const memories = memoriesOf(world);
  const found = new Map<string, AiTouch>();
  const mark = (kind: TouchKind, owner: string, what: "knows" | "changes"): AiTouch => {
    const key = `${kind}|${owner}`;
    const touch = found.get(key) ?? { kind, owner, knows: false, changes: false };
    touch[what] = true;
    found.set(key, touch);
    return touch;
  };
  const box = (id: string, what: "knows" | "changes", vars?: string[], lore?: string[]) => {
    // Lorebooks drawn together as one chip (SEVENTEEN's thirteen member files): each is lit where it stands.
    if (lore?.length) {
      for (const book of lore) mark("lore", book === CARD_LOREBOOK ? "" : book, what);
    } else if (id.startsWith("lore:")) {
      const book = id.slice(5);
      mark("lore", book === CARD_LOREBOOK ? "" : book, what);
    } else if (id.startsWith("val:")) {
      // A set of variables can stand in more than one place: each variable lives on the card or in one scenario.
      for (const varId of vars ?? []) {
        const variable = variables.find((x) => x.id === varId);
        if (!variable) continue;
        const touch = mark("state", variable.worldbookId ?? "", what);
        const rows = (touch.rows ??= []);
        const row = rows.find((r) => r.id === varId) ?? (rows[rows.push({ id: varId, knows: false, changes: false }) - 1]!);
        row[what] = true;
      }
    } else if (id.startsWith("mem:")) {
      const where = memories.find((m) => m.id === id.slice(4))?.where;
      if (where !== undefined) mark("context", where === "card" ? "" : where, what);
    }
  };
  for (const k of ai.knows) box(k.box, "knows", k.vars, k.lore);
  for (const o of ai.outs) if (o.box) box(o.box, "changes", o.vars);
  return [...found.values()];
}

/** One AI on a box it uses: its pill, in its own colour, and how it uses the box. */
export interface BoxUser {
  key: string;
  bookId?: string | null;
  name: string;
  colour: string;
  knows: boolean;
  changes: boolean;
  /** How much of it the AI knows, when it is not all of it ("3 of 8", "only what's always sent"). */
  amount?: string;
}

/** The board's key for a block an AI can use: its kind and whose it is. */
export const boxKey = (kind: string, owner: string | null | undefined) => `${kind}|${owner ?? ""}`;

/**
 * Who uses each box on the board, in the order the AIs stand in. The engine's picture says who reads
 * and writes what (`aiTouches` above); this only turns it round, from an AI's boxes to a box's AIs.
 */
export function boxUsers(world: WorldDefinition, view: CardMapView, rows: readonly Pick<PlaceAiRow, "key" | "bookId" | "name">[]): Map<string, BoxUser[]> {
  const colours = aiColours(view.ais);
  const users = new Map<string, BoxUser[]>();
  const seen = new Set<string>();
  for (const row of rows) {
    const ai = mapAiOf(view, row);
    if (!ai || seen.has(ai.id)) continue;
    seen.add(ai.id);
    for (const touch of aiTouches(world, ai)) {
      // The amount is said of one box: an AI that knows two lorebooks of a place says it of neither.
      const amounts = ai.knows.filter((k) => aiTouches(world, { ...ai, knows: [k], outs: [] }).some((one) => one.kind === touch.kind && one.owner === touch.owner));
      const amount = amounts.length === 1 ? amounts[0]!.amount : undefined;
      const key = boxKey(touch.kind, touch.owner);
      const list = users.get(key) ?? [];
      list.push({ key: row.key, bookId: row.bookId, name: row.name || ai.name, colour: colours.get(ai.id) ?? "#f9a8d4", knows: touch.knows, changes: touch.changes, ...(amount ? { amount } : {}) });
      users.set(key, list);
    }
  }
  return users;
}

export interface TouchWords { knows: string; changes: string; both: string }

const attr = (value: string) => value.replace(/["\\]/g, "\\$&");
const cssText = (value: string) => `"${value.replace(/["\\]/g, "\\$&").replace(/\n/g, " ")}"`;

const PINK = "244, 114, 182";
/** "#f9a8d4" as "249, 168, 212", for a colour with its own alpha. */
const rgbOf = (hex: string | undefined) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? "");
  return m ? `${parseInt(m[1]!, 16)}, ${parseInt(m[2]!, 16)}, ${parseInt(m[3]!, 16)}` : PINK;
};

/**
 * The light for what an AI touches, as CSS over the board's own nodes (the board already lights a
 * hovered row's dots this way). The AI's pink, from within, the way its own open row is lit; one
 * word on the block's head says whether it knows it, changes it, or both. A block of variables is
 * lit row by row: the ones it only reads are tinted, the ones it sets carry the bar. Nothing is dimmed.
 */
export function touchCss(blocks: readonly { id: string; kind: string; ownerId?: string | null }[], touches: readonly AiTouch[], words: TouchWords, opts: { quietRest?: boolean; foldedTile?: (owner: string) => string | null; /** The AI's own colour (its pill's); pink without one. */ colour?: string; /** The block's head already says how, on the AI's pill: no second word. */ pills?: boolean } = {}): string {
  const rules: string[] = [];
  const rgb = rgbOf(opts.colour);
  const KNOWN = `background-color: rgba(${rgb}, 0.05);`;
  const CHANGED = `box-shadow: inset 2px 0 0 ${opts.colour ? `rgb(${rgb})` : "#f472b6"}; background-color: rgba(${rgb}, 0.09);`;
  // An AI picked (its settings open), as the owner drew it: what it does not use steps back a little.
  // Only the shelves an AI could use (lore, variables, memory), never the opening, the screen or the
  // behaviours, and gently: the board stays readable, which is what the older "no greying" rule was for.
  // Not for an AI that touches none of them (a call the code makes itself): that would step the whole card back.
  if (opts.quietRest && touches.length > 0) {
    for (const block of blocks) {
      if (block.kind !== "lore" && block.kind !== "state" && block.kind !== "context") continue;
      if (touches.some((touch) => touch.kind === block.kind && touch.owner === (block.ownerId ?? ""))) continue;
      rules.push(`.studio-canvas .react-flow__node[data-id="${attr(block.id)}"] { opacity: 0.5; transition: opacity 150ms; }`);
    }
  }
  for (const touch of touches) {
    const word = touch.knows && touch.changes ? words.both : touch.changes ? words.changes : words.knows;
    // A scenario folded to its tile has no shelves drawn: the tile itself is lit, with the same word.
    const tile = touch.owner ? opts.foldedTile?.(touch.owner) : null;
    if (tile) {
      const node = `.studio-canvas .react-flow__node[data-id="${attr(tile)}"]`;
      rules.push(`${node} [data-block-head]::after { content: ${cssText(word)}; margin-left: auto; flex: none; padding: 0 6px; border-radius: 4px; background: rgba(${rgb}, 0.15); color: ${opts.colour ?? "#f9a8d4"}; font-size: 10.5px; font-weight: 600; line-height: 18px; white-space: nowrap; }`);
      rules.push(`${node} > * { box-shadow: inset 2px 0 0 rgba(${rgb}, 0.55), 0 0 0 1px rgba(${rgb}, 0.35); ${KNOWN} }`);
      continue;
    }
    for (const block of blocks) {
      if (block.kind !== touch.kind || (block.ownerId ?? "") !== touch.owner) continue;
      const node = `.studio-canvas .react-flow__node[data-id="${attr(block.id)}"]`;
      if (!opts.pills) rules.push(`${node} [data-block-head]::after { content: ${cssText(word)}; margin-left: auto; flex: none; padding: 0 6px; border-radius: 4px; background: rgba(${rgb}, 0.15); color: ${opts.colour ?? "#f9a8d4"}; font-size: 10.5px; font-weight: 600; line-height: 18px; white-space: nowrap; }`);
      if (touch.rows) {
        for (const row of touch.rows) rules.push(`${node} [data-row-anchor="${attr(`var:${row.id}`)}"] { ${row.changes ? CHANGED : KNOWN} }`);
      } else {
        rules.push(`${node} > * { ${touch.changes ? CHANGED : `box-shadow: inset 2px 0 0 rgba(${rgb}, 0.55); ${KNOWN}`} }`);
      }
    }
  }
  return rules.join("\n");
}

/** The whole new `sees.lore` after one lorebook is ticked or unticked in an AI's editor. */
export function toggledLore(known: readonly string[], lore: string, on: boolean): string[] {
  return on ? (known.includes(lore) ? [...known] : [...known, lore]) : known.filter((id) => id !== lore);
}
