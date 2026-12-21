import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { driving, scam, tavern, tavernCellar } from "../../../../../engine/src/card-map/__tests__/samples";
import { aiColours, cardMapOf, GAME_BOX, NEUTRAL_AI, orderAis, readsOf, tagsOf, writesTo, type CardMapView, type MapAi } from "./card-map-model";

const LANGS = ["en", "zh", "zh-Hant", "ja", "ko", "es", "ru", "id"] as const;
const editor = (lang: string) => JSON.parse(readFileSync(new URL(`../../../locales/${lang}/editor.json`, import.meta.url), "utf8")) as Record<string, unknown>;
const en = editor("en");
/** English as the app would say it; a key the file lacks fails the test instead of printing itself. */
const t = (key: string, opts?: Record<string, unknown>) => {
  const found = key.split(".").reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], en);
  assert.equal(typeof found, "string", `missing editor string: ${key}`);
  return (found as string).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(opts?.[name] ?? ""));
};
const view = (world: WorldDefinition): CardMapView => cardMapOf(migrateWorldDefinition(world as never) as WorldDefinition, t);
const ai = (v: CardMapView, name: string): MapAi => { const found = v.ais.find((a) => a.name === name); assert.ok(found, `no AI named ${name}`); return found; };
const titles = (v: CardMapView, kind: string) => v.boxes.filter((b) => b.kind === kind).map((b) => b.title);

test("one AI: a lorebook, a box of variables, the conversation, and the AI that reads and writes them", () => {
  const v = view(tavern(false));
  assert.deepEqual(titles(v, "lore"), ["Mushroom Tavern"]);
  assert.deepEqual(titles(v, "val"), ["Variables"]);
  assert.deepEqual(titles(v, "mem"), ["The conversation"]);
  assert.equal(v.ais.length, 1);
  const story = v.ais[0]!;
  assert.deepEqual(story.into, { icon: "type", text: "The player's line" });
  assert.deepEqual(readsOf(story), ["lore:card", "val:", "mem:conversation"]);
  assert.deepEqual(writesTo(story), ["val:", "mem:conversation"]);
  assert.deepEqual(story.knows.map((k) => k.amount), [undefined, "8", undefined]);
  assert.deepEqual(story.outs.map((o) => o.text), ["A reply", "sets variables", "saved to The conversation"]);
  assert.deepEqual(v.rules, { names: ["Affection reaches 80", "Buy a mushroom ale", "Polish a glass"], more: 1 });
});

test("a box shows its first rows and counts the rest; an entry sent on a keyword says so; the opening is not lore", () => {
  const v = view(tavern(false));
  const lore = v.boxes.find((b) => b.id === "lore:card")!;
  assert.equal(lore.count, 5);
  assert.deepEqual(lore.rows.map((r) => [r.name, r.tag?.text, r.open]), [["Yumina", undefined, "entry:yumina"], ["The Mushroom Tavern", undefined, "entry:place"], ["The Cellar", "when mentioned", "entry:cellar-lore"]]);
  assert.equal(lore.more, 2);
  const vars = v.boxes.find((b) => b.id === "val:")!;
  assert.deepEqual(vars.rows.map((r) => r.open), ["var:affection", "var:coins", "var:tipsy", "var:time"]);
  assert.equal(vars.more, 4);
  assert.ok(v.boxes.every((b) => b.label === undefined), "nothing unusual, so no label anywhere");
});

test("three AIs: the one behind the scenes reads and writes notes; the one a button calls is handed nothing and sets its number", () => {
  const v = view(tavern(true));
  assert.deepEqual(v.ais.map((a) => a.name), ["AI", "Bookkeeper", "Fortune Mushroom"]);
  const keeper = ai(v, "Bookkeeper");
  assert.equal(keeper.bare, true);
  assert.deepEqual(readsOf(keeper), ["val:", "mem:conversation"]);
  assert.deepEqual(keeper.outs.map((o) => o.text), ["Notes", "saved to Bookkeeper's notes"]);
  assert.equal(keeper.open, "module:books");
  const fortune = ai(v, "Fortune Mushroom");
  assert.equal(fortune.when, "when the game calls it");
  assert.equal(fortune.bare, true);
  assert.deepEqual(fortune.knows.map((k) => [k.label, k.amount]), [["Mushroom Tavern", "only what's always sent"], ["Fortune Mushroom", undefined]]);
  assert.deepEqual(fortune.outs.map((o) => [o.text, o.box]), [["fortune", "game"], ["sets Lucky Number", "val:"]]);
});

test("a scenario of its own: its lorebook, set and memory are labelled; its AI changes only the set it names", () => {
  const v = view(tavernCellar());
  const label = (id: string) => v.boxes.find((b) => b.id === id)?.label;
  // The lorebook is that scenario: its own box only says it is not always on, not its name twice.
  assert.equal(label("lore:cellar"), "Only when switched on");
  assert.equal(label("val:cellar-gear"), "Only during Cellar Expedition");
  assert.equal(label("mem:pool-cellar"), "Only during Cellar Expedition");
  assert.equal(label("lore:card"), undefined);
  assert.equal(label("val:tavern-stats"), undefined);
  assert.deepEqual(titles(v, "val"), ["Tavern stats", "Cellar gear", "Variables"]);
  assert.deepEqual(titles(v, "mem"), ["The conversation", "Cellar Expedition's memory", "Bookkeeper's notes", "Chronicler's notes"]);

  const rat = ai(v, "Rat King");
  assert.deepEqual(writesTo(rat), ["val:cellar-gear", "mem:pool-cellar"]);
  assert.deepEqual(rat.outs.map((o) => o.text), ["A reply", "sets Torches", "saved to Cellar Expedition's memory"]);
  // The card's own AI names nothing, so it may change every box an AI can write.
  assert.deepEqual(writesTo(v.ais[0]!).filter((b) => b.startsWith("val:")), ["val:tavern-stats", "val:cellar-gear", "val:"]);
  // The fortune AI was told which lorebook and which variable it sees, and which one it may change.
  const fortune = ai(v, "Fortune Mushroom");
  assert.deepEqual(fortune.knows.map((k) => [k.box, k.label]), [["lore:card", "Mushroom Tavern"], ["lore:fortune", "Fortune Mushroom"], ["val:tavern-stats", "Tipsiness"]]);
  assert.deepEqual(writesTo(fortune), ["game", "val:"]);
});

test("a memory the card names keeps that name; the rest are said by kind", () => {
  const world = { ...(tavernCellar() as unknown as Record<string, unknown>), memories: [{ id: "pool-cellar", name: "What the rats saw" }] } as unknown as WorldDefinition;
  assert.deepEqual(titles(view(world), "mem"), ["The conversation", "What the rats saw", "Bookkeeper's notes", "Chronicler's notes"]);
});

test("tags on a box: three at most with the picked AI always among them; each AI its own colour up to six", () => {
  const v = view(tavernCellar());
  assert.equal(v.ais.length, 5);
  assert.equal(new Set(aiColours(v.ais).values()).size, 5, "five AIs: five colours");
  assert.ok(![...aiColours(v.ais).values()].includes(NEUTRAL_AI), "none of five is the neutral");
  const eight = [...v.ais, ...v.ais.slice(0, 3).map((a, i) => ({ ...a, id: `extra-${i}` }))];
  const worn = [...aiColours(eight).values()];
  assert.equal(new Set(worn.slice(0, 6)).size, 6, "the first six of eight: six colours");
  assert.deepEqual(worn.slice(6), [NEUTRAL_AI, NEUTRAL_AI], "the seventh and eighth: the neutral");
  const few = view(tavern(true));
  assert.equal(new Set(aiColours(few.ais).values()).size, 3, "three AIs: three colours");

  const users = v.ais.filter((a) => readsOf(a).includes("val:tavern-stats") || writesTo(a).includes("val:tavern-stats"));
  assert.ok(users.length > 3);
  const plain = tagsOf(v, "val:tavern-stats");
  assert.equal(plain.shown.length, 3);
  assert.equal(plain.rest, users.length - 3);
  const last = users[users.length - 1]!;
  const withPick = tagsOf(v, "val:tavern-stats", last.id);
  assert.equal(withPick.shown.length, 3);
  assert.equal(withPick.shown[2], last);
  assert.equal(withPick.rest, users.length - 3);
});

test("what is picked is drawn first: the AI itself, or the AIs that use the picked box", () => {
  const v = view(tavernCellar());
  const rat = ai(v, "Rat King");
  assert.equal(orderAis(v, { ai: rat.id })[0], rat);
  assert.deepEqual(orderAis(v, { box: "val:cellar-gear" }).map((a) => a.name), ["AI", "Bookkeeper", "Rat King", "Fortune Mushroom", "Chronicler"]);
  assert.deepEqual(orderAis(v, {}), v.ais);
});

test("every language has the same Map strings", () => {
  const keysOf = (value: unknown, prefix = ""): string[] => Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => (typeof v === "string" ? [prefix + k] : keysOf(v, `${prefix}${k}.`)));
  const map = (lang: string) => (editor(lang).blueprint as Record<string, unknown>).cardMap;
  const touch = (lang: string) => (editor(lang).blueprint as Record<string, unknown>).aiTouch;
  const wanted = keysOf(map("en")).sort();
  for (const lang of LANGS) {
    assert.deepEqual(keysOf(map(lang)).sort(), wanted, lang);
    // The words the assistant's read_map prints as headings: each one a string, not a group of the same name.
    for (const label of ["lorebooks", "variables", "memory", "whoActs", "in", "knows", "out", "rules", "code", "nothingIn"]) {
      assert.equal(typeof (map(lang) as Record<string, unknown>)[label], "string", `${lang}: ${label}`);
    }
    // The one word a block's head wears while an AI's row is pointed at (panels/blueprint/ai-touch.ts).
    assert.deepEqual(keysOf(touch(lang)).sort(), ["both", "changes", "knows"], lang);
    const flat = JSON.stringify(map(lang)) + JSON.stringify(touch(lang));
    assert.ok(!flat.includes("—"), `${lang}: no em dash`);
  }
});

test("a game's card: the game comes first, hands each AI its input and gets the answer back; no chat AI and no conversation", () => {
  const v = view(driving());
  assert.equal(v.boxes[0]!.id, GAME_BOX);
  assert.deepEqual(v.boxes[0]!.rows.map((r) => r.name), ["speed", "gear", "what just happened", "what the player said"]);
  assert.deepEqual(v.ais.map((a) => a.name), ["Mia"]);
  assert.deepEqual(titles(v, "mem"), ["Mia's history"]);
  const mia = ai(v, "Mia");
  assert.equal(mia.call, 'callAi("Mia")');
  assert.equal(readsOf(mia)[0], GAME_BOX);
  assert.ok(writesTo(mia).includes(GAME_BOX));
});

test("several AIs a game calls: each keeps its own thread, and what the game hands over is listed once", () => {
  const v = view(scam());
  assert.deepEqual(v.ais.map((a) => a.name), ["Mrs. Wu", "Bank clerk", "Officer Lin", "Referee"]);
  assert.deepEqual(titles(v, "mem"), ["Mrs. Wu's history", "Bank clerk's history", "Officer Lin's history"]);
  const game = v.boxes[0]!;
  assert.equal(game.rows.length + game.more, 5);
  assert.ok(v.ais.every((a) => a.from === GAME_BOX));
});

test("a roleplay card has no game box", () => {
  assert.ok(!view(tavern(false)).boxes.some((b) => b.kind === "game"));
});

test("which lorebooks an AI can be given: its own is always known, the rest by name or by its kind's default", () => {
  const v = view(scam());
  assert.deepEqual(ai(v, "Mrs. Wu").lore, { own: "gran", known: [] });
  assert.deepEqual(ai(v, "Referee").lore, { own: "ref", known: ["card"] });
  assert.equal(v.ais.find((a) => a.name === "AI")?.lore, undefined);
  const big = view(tavern(false)).boxes.find((b) => b.lore === "card")!;
  assert.equal(big.rows.length + (big.rest?.length ?? 0), big.count);
});
