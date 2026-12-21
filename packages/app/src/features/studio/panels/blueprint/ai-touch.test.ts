import assert from "node:assert/strict";
import test from "node:test";
import { cardMapEnglish, cardMapOf, migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { scam, tavern, tavernCellar } from "../../../../../../engine/src/card-map/__tests__/samples";
import { aiTouches, boxKey, boxUsers, mapAiOf, toggledLore, touchCss } from "./ai-touch";
import { AI_BLOCK_GAP, AI_CAP_H, AI_FOLD_H, AI_GROUP_H, AI_HEAD_H, aiBlockShape, aiColumnHeight, foldLore, type AiChip } from "./ai-blocks-layout";

const load = (world: WorldDefinition) => migrateWorldDefinition(world as never) as WorldDefinition;
const words = { knows: "knows", changes: "changes", both: "knows · changes" };
const by = (touches: ReturnType<typeof aiTouches>, kind: string, owner = "") => touches.find((t) => t.kind === kind && t.owner === owner);

test("the card's own AI knows the card's lore, and knows and changes its variables and its memory", () => {
  const world = load(tavern(false));
  const view = cardMapOf(world, cardMapEnglish);
  const ai = mapAiOf(view, { key: "narrator" })!;
  const touches = aiTouches(world, ai);
  assert.deepEqual(by(touches, "lore"), { kind: "lore", owner: "", knows: true, changes: false });
  assert.equal(by(touches, "context")?.knows && by(touches, "context")?.changes, true);
  const state = by(touches, "state")!;
  assert.equal(state.rows!.length, 8);
  assert.ok(state.rows!.every((r) => r.knows && r.changes));
});

test("an AI the game calls: only the variables it is given are lit, and only the one it sets carries the bar", () => {
  const world = load(scam());
  const view = cardMapOf(world, cardMapEnglish);
  const gran = mapAiOf(view, { key: "gran", bookId: "gran" })!;
  const touches = aiTouches(world, gran);
  // She is given her own lorebook by name, not the card's.
  assert.equal(by(touches, "lore"), undefined);
  const rows = by(touches, "state")!.rows!;
  assert.deepEqual(rows.map((r) => r.id).sort(), ["belief", "money", "suspicion"]);
  assert.deepEqual(rows.filter((r) => r.changes).map((r) => r.id), ["belief"]);
});

test("a scenario's AI lights that scenario's own blocks", () => {
  const world = load(tavernCellar());
  const view = cardMapOf(world, cardMapEnglish);
  const rat = mapAiOf(view, { key: "cellar", bookId: "cellar" })!;
  const touches = aiTouches(world, rat);
  assert.ok(by(touches, "lore", "cellar")?.knows);
  assert.ok(by(touches, "lore", "")?.knows);
  // Torches lives in the cellar; the tavern's stats live on the card.
  assert.deepEqual(by(touches, "state", "cellar")?.rows, [{ id: "torches", knows: true, changes: true }]);
  assert.ok(by(touches, "state", "")!.rows!.every((r) => r.knows && !r.changes));
});

test("the light names the board's own nodes and rows, and says one word on the head", () => {
  const world = load(scam());
  const gran = mapAiOf(cardMapOf(world, cardMapEnglish), { key: "gran", bookId: "gran" })!;
  const css = touchCss([{ id: "block:state", kind: "state" }, { id: "block:lore", kind: "lore" }, { id: "block:state:cellar", kind: "state", ownerId: "cellar" }], aiTouches(world, gran), words);
  assert.match(css, /data-id="block:state"\] \[data-block-head\]::after \{ content: "knows · changes"/);
  assert.match(css, /data-row-anchor="var:belief"\] \{ box-shadow: inset 2px 0 0 #f472b6/);
  assert.match(css, /data-row-anchor="var:money"\] \{ background-color/);
  assert.ok(!css.includes("block:lore"));
  assert.ok(!css.includes("block:state:cellar"));
  assert.equal(touchCss([], [], words), "");
});

test("an AI's block: a line each for in, knows and out, sized before it is drawn", () => {
  const world = load(tavern(true));
  const view = cardMapOf(world, cardMapEnglish);
  const words = { nothingIn: "nothing is passed in", knowsNothing: "nothing", knowsHanded: "only what it is handed" };
  const story = aiBlockShape(mapAiOf(view, { key: "narrator" }), {}, words);
  assert.deepEqual(story.parts.map((p) => p.id), ["in", "knows", "out"]);
  assert.deepEqual(story.parts[0]!.chips.map((c) => c.text), ["The player's line"]);
  assert.ok(story.parts[1]!.chips.every((c) => c.kind && c.box), "what it knows names a box of the board");
  // A called AI handed nothing still says so; one that knows nothing says "nothing".
  const fortune = aiBlockShape(mapAiOf(view, { key: "fortune", bookId: "fortune" }), {}, words);
  assert.equal(fortune.parts[0]!.chips[0]!.text, "nothing is passed in");
  // The height is the head, each line with its hairline, and the block's edge: what the board lays the column out with.
  assert.equal(story.height, AI_HEAD_H + story.parts.reduce((h, p) => h + p.height + 1, 0) + 2);
  // An AI the card says nothing about, or one not answering here, is its head alone.
  assert.deepEqual(aiBlockShape(undefined, {}, words), { height: AI_HEAD_H + 2, parts: [] });
  // Folded (a card with several AIs, this one not picked): one row, whatever the AI says.
  assert.deepEqual(aiBlockShape(mapAiOf(view, { key: "narrator" }), {}, words, undefined, true), { height: AI_FOLD_H + 2, parts: [] });
  assert.equal(aiBlockShape(mapAiOf(view, { key: "narrator" }), { away: true }, words).parts.length, 0);
  // More chips than one line holds wrap, and the block grows by whole lines.
  const cellar = load(tavernCellar());
  const rat = aiBlockShape(mapAiOf(cardMapOf(cellar, cardMapEnglish), { key: "cellar", bookId: "cellar" }), {}, words);
  assert.ok(rat.parts.find((p) => p.id === "knows")!.lines >= 2);
  assert.equal(aiColumnHeight([100, 50], 1), AI_CAP_H + AI_GROUP_H + 100 + 50 + 2 * AI_BLOCK_GAP);
});

test("an AI picked: the shelves it does not use step back, and only shelves", () => {
  const world = load(scam());
  const view = cardMapOf(world, cardMapEnglish);
  const wu = mapAiOf(view, { key: "gran", bookId: "gran" })!;
  const blocks = [
    { id: "lore-card", kind: "lore" }, { id: "lore-gran", kind: "lore", ownerId: "gran" },
    { id: "state", kind: "state" }, { id: "opening", kind: "opening" }, { id: "behavior", kind: "behavior" },
  ];
  const words = { knows: "knows", changes: "changes", both: "knows · changes" };
  const css = touchCss(blocks, aiTouches(world, wu), words, { quietRest: true });
  assert.match(css, /data-id="lore-card"\] \{ opacity: 0\.5/);
  assert.doesNotMatch(css, /data-id="lore-gran"\] \{ opacity/);
  assert.doesNotMatch(css, /data-id="state"\] \{ opacity/);
  assert.doesNotMatch(css, /data-id="(opening|behavior)"\] \{ opacity/);
  assert.doesNotMatch(touchCss(blocks, aiTouches(world, wu), words), /opacity: 0\.5/);
});

test("ticking a lorebook for an AI: the whole new list, with what it had kept", () => {
  const world = load(scam());
  const ref = mapAiOf(cardMapOf(world, cardMapEnglish), { key: "ref", bookId: "ref" })!;
  assert.deepEqual(ref.lore, { own: "ref", known: ["card"] });
  assert.deepEqual(toggledLore(ref.lore!.known, "gran", true), ["card", "gran"]);
  assert.deepEqual(toggledLore(["card", "gran"], "card", false), ["gran"]);
  assert.deepEqual(toggledLore(["card"], "card", true), ["card"]);
});

test("a box says who uses it: each AI once, in its own colour, and how", () => {
  const world = load(scam());
  const view = cardMapOf(world, cardMapEnglish);
  const rows = [{ key: "gran", bookId: "gran", name: "Mrs. Wu" }, { key: "clerk", bookId: "clerk", name: "Bank clerk" }, { key: "cop", bookId: "cop", name: "Officer Lin" }, { key: "ref", bookId: "ref", name: "Referee" }, { key: "gran", bookId: "gran", name: "Mrs. Wu" }];
  const users = boxUsers(world, view, rows);
  const state = users.get(boxKey("state", ""))!;
  assert.deepEqual(state.map((u) => u.name), ["Mrs. Wu", "Bank clerk", "Officer Lin", "Referee"]);
  assert.equal(new Set(state.map((u) => u.colour)).size, 4);
  assert.equal(state[0]!.changes, true);
  assert.equal(state[3]!.changes, false);
  // Only the referee is given the card's own lorebook, and only what is always sent.
  const lore = users.get(boxKey("lore", null))!;
  assert.deepEqual(lore.map((u) => u.name), ["Referee"]);
  assert.equal(lore[0]!.amount, "only what's always sent");
});

test("the light takes the AI's own colour, and leaves the word to its pill", () => {
  const world = load(tavern(false));
  const view = cardMapOf(world, cardMapEnglish);
  const css = touchCss([{ id: "b1", kind: "lore", ownerId: null }], aiTouches(world, mapAiOf(view, { key: "narrator" })!), words, { colour: "#67e8f9", pills: true });
  assert.match(css, /rgba\(103, 232, 249/);
  assert.doesNotMatch(css, /::after/);
});

test("many lorebooks known the same way stand as one chip, named by the words they share", () => {
  const book = (n: number): AiChip => ({ text: `NARUTO — Book ${String(n).padStart(2, "0")} — Arc ${n}`, kind: "lore", box: `lore:b${n}`, amount: "only while on" });
  const always: AiChip = { text: "Oncin: Naruto Simulator", kind: "lore", box: "lore:card" };
  const words = { nothingIn: "", knowsNothing: "", knowsHanded: "", foldAmount: (n: number, how: string) => `${n} lorebooks · ${how}`, foldTitle: "Lorebooks that switch on" };
  const books = Array.from({ length: 22 }, (_, i) => book(i));
  const chips = foldLore([always, ...books, { text: "Variables", kind: "val", box: "val:" }], words);
  assert.deepEqual(chips.map((c) => c.text), ["Oncin: Naruto Simulator", "NARUTO — Book", "Variables"]);
  assert.equal(chips[1]!.amount, "22 lorebooks · only while on");
  assert.equal(chips[1]!.box!.split(",").length, 22);
  assert.equal(chips[1]!.members!.length, 22);
  // Four stay as they are; names that share nothing take the general name.
  assert.equal(foldLore(books.slice(0, 4), words).length, 4);
  const mixed = foldLore([...books.slice(0, 4), { text: "ONCIN — Creation Flow", kind: "lore", box: "lore:c", amount: "only while on" }], words);
  assert.deepEqual(mixed.map((c) => c.text), ["Lorebooks that switch on"]);
});
