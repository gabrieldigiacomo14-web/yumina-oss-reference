/**
 * The AIs as blocks of their own: the column that stands to the right of the card's tile.
 *
 * Each AI is one block: who it is and when it runs, then what comes in, what it knows and what goes
 * out, a line each. What those lines say is the engine's one picture of the card (`cardMapOf`); this
 * file only sizes them, so the board can lay the column out before anything is drawn (the column is
 * placed by hand, like the letterhead under it). Once it is drawn the board measures the column
 * itself and uses that; this is the first guess, close enough that nothing visibly moves.
 *
 * Pure: no React, no DOM.
 */
import type { MapAi, PlaceAiRow } from "@yumina/engine";

/** The column's width: the letterhead's, so the AIs and the cover under them are one margin. */
export const AI_BLOCK_W = 430;
/** Between the card's tile and the column: the room the lines need to turn in. */
export const AI_COL_GAP = 80;
/** The column's caption ("The AIs"). */
export const AI_CAP_H = 26;
/** A heading between kinds of AI, or a scenario's name. */
export const AI_GROUP_H = 26;
export const AI_BLOCK_GAP = 10;
export const AI_HEAD_H = 46;
/** A folded AI: one row saying who it is, when it runs and on which model. */
export const AI_FOLD_H = 38;
export const AI_CHIP_H = 24;
export const AI_CHIP_GAP = 6;
const PART_PAD = 6;
const SIDE = 12;
export const AI_LABEL_W = 50;

export interface AiChip { text: string; amount?: string; kind?: "lore" | "val" | "mem" | "game"; box?: string; icon?: string; muted?: boolean;
  /** A chip standing for several lorebooks known the same way: the ones it stands for, opened by a click. Its `box` lists theirs, comma-separated. */
  members?: AiChip[] }
export type AiPartId = "in" | "knows" | "out";
export interface AiPart { id: AiPartId; chips: AiChip[]; lines: number; height: number }
export interface AiBlockShape { height: number; parts: AiPart[] }

const wide = (text: string) => [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e7f ? 2 : 1), 0);
/** How wide a chip's words come out at its size (11.5px). Counted by letters until the board hands
 *  over a real measure (`setAiTextMeasure`): with no page to measure on, an estimate that errs wide
 *  wraps a line early, never late. */
let textWidth: (text: string) => number = (text) => wide(text) * 6.9;
/** The board measures words in its own font, so a line wraps in the layout exactly where it wraps on
 *  the screen. Returns true when the measure changed (the column must be laid out again). */
export function setAiTextMeasure(measure: ((text: string) => number) | null): void {
  textWidth = measure ?? ((text) => wide(text) * 6.9);
}
/** A chip: its padding, its dot or icon, its words, and the amount after them. */
const chipW = (chip: AiChip) => 22 + (chip.kind ? 12 : chip.icon ? 18 : 0) + textWidth(chip.text) + (chip.amount ? 6 + textWidth(chip.amount) : 0);

function part(id: AiPartId, chips: AiChip[], width: number): AiPart {
  const room = width - SIDE * 2 - AI_LABEL_W;
  let lines = 1, x = 0;
  for (const chip of chips) {
    const w = Math.min(room, chipW(chip));
    if (x > 0 && x + w > room) { lines++; x = 0; }
    x += w + AI_CHIP_GAP;
  }
  return { id, chips, lines, height: PART_PAD * 2 + lines * AI_CHIP_H + (lines - 1) * AI_CHIP_GAP };
}

export interface AiBlockWords { nothingIn: string; knowsNothing: string; knowsHanded: string;
  /** "22 lorebooks · only while on": the amount on a chip standing for many lorebooks. */
  foldAmount?: (n: number, how: string) => string;
  /** Its name when theirs share no words: "Lorebooks that switch on". */
  foldTitle?: string }

/** From this many lorebooks known the same way (each scenario's book, "only while on"), the block names them once. */
export const FOLD_LORE_AT = 5;
/** The words a set of names starts with, cut at a word's end ("NARUTO — Book 00 …", "NARUTO — Book 01 …" → "NARUTO — Book"). */
function sharedLead(names: string[]): string | undefined {
  let lead = names[0] ?? "";
  for (const name of names) { let i = 0; while (i < lead.length && i < name.length && lead[i] === name[i]) i++; lead = lead.slice(0, i); }
  if (names.every((n) => n.length > lead.length && /[\s—–\-·:：|/]/.test(n[lead.length]!))) lead = lead.trimEnd();
  else lead = lead.replace(/[^\s—–\-·:：|/]*$/, "");
  lead = lead.replace(/[\s—–\-·:：|/]+$/, "").trim();
  return [...lead].length >= 3 ? lead : undefined;
}
/** Many lorebooks an AI knows the same way become one chip where the first of them stood; the rest keep their places. */
export function foldLore(chips: AiChip[], words: AiBlockWords): AiChip[] {
  const byHow = new Map<string, AiChip[]>();
  for (const chip of chips) if (chip.kind === "lore" && chip.amount && chip.box && !chip.members) byHow.set(chip.amount, [...(byHow.get(chip.amount) ?? []), chip]);
  const gone = new Set<AiChip>();
  const fold = new Map<AiChip, AiChip>();
  for (const [how, list] of byHow) {
    if (list.length < FOLD_LORE_AT) continue;
    for (const chip of list) gone.add(chip);
    fold.set(list[0]!, {
      text: sharedLead(list.map((c) => c.text)) ?? words.foldTitle ?? list[0]!.text,
      kind: "lore",
      amount: words.foldAmount ? words.foldAmount(list.length, how) : `${list.length} · ${how}`,
      box: list.map((c) => c.box).join(","),
      members: list,
    });
  }
  return chips.flatMap((chip) => fold.has(chip) ? [fold.get(chip)!] : gone.has(chip) ? [] : [chip]);
}

/**
 * One AI's block: its head, and a line each for in, knows and out. Folded, it is one row: the
 * column of a card with several AIs is a list to read down, and the one picked opens.
 *
 * An AI the card says nothing about (no picture of it, or one that is not answering here) is its
 * head alone. A call written in the card's code shows what the code says of it: what it is handed,
 * the entries it picks by tag (else only what it is handed), and its answer.
 */
export function aiBlockShape(ai: MapAi | undefined, row: Pick<PlaceAiRow, "away" | "off">, words: AiBlockWords, width = AI_BLOCK_W, folded = false): AiBlockShape {
  if (folded) return { height: AI_FOLD_H + 2, parts: [] };
  if (!ai || row.away || row.off) return { height: AI_HEAD_H + 2, parts: [] };
  const parts: AiPart[] = [];
  const outs: AiChip[] = ai.outs.map((o) => ({ text: o.text, ...(o.kind ? { kind: o.kind } : {}), ...(o.box ? { box: o.box } : {}), ...(o.icon ? { icon: o.icon } : {}) }));
  const knows = (empty: string) => part("knows", ai.knows.length
    ? foldLore(ai.knows.map((k) => ({ text: k.label, kind: k.kind, box: k.box, ...(k.amount ? { amount: k.amount } : {}) })), words)
    : [{ text: empty, muted: true }], width);
  if (ai.code) {
    parts.push(part("in", [ai.into ? { text: ai.into.text, icon: ai.into.icon } : { text: words.nothingIn, muted: true }], width));
    parts.push(knows(words.knowsHanded));
    if (outs.length) parts.push(part("out", outs, width));
  } else {
    parts.push(part("in", [ai.into ? { text: ai.into.text, icon: ai.into.icon } : { text: words.nothingIn, muted: true }], width));
    parts.push(knows(words.knowsNothing));
    if (outs.length) parts.push(part("out", outs, width));
  }
  // + 1 a part for the hairline above it, + 2 for the block's own edge.
  return { height: AI_HEAD_H + parts.reduce((h, p) => h + p.height + 1, 0) + 2, parts };
}

/** The whole column's height: its caption, every block with the gap under it, and a line for each heading. */
export function aiColumnHeight(blocks: readonly number[], headings: number): number {
  return AI_CAP_H + headings * AI_GROUP_H + blocks.reduce((h, b) => h + b + AI_BLOCK_GAP, 0);
}
