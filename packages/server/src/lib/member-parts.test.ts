import assert from "node:assert/strict";
import { test } from "node:test";
import { GameStateManager, migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import {
  NO_STANDING, OPEN_TO_ALL, blankClubLocked, cardClubView, countMarked, dropClubLocked, everythingMarked, inClosedContent, lockedOpenings,
  cutRefs, lowestStanding, meetsRank, parseClubLocked, refTokens, scrubRefs, withheldFor, withoutClubLocked, type ClubStanding,
} from "./member-parts.js";

// Member-only parts (owner, 2026-12-15): entries and folders a creator keeps for their club's members, rank X and up.

const ranks = { lamp: { name: "Lamp", price: 299 }, tower: { name: "Tower", price: 499 }, keeper: { name: "Keeper", price: 999 } };
const standing = (held: number, rankId: string | null = null): ClubStanding => ({ all: false, member: held >= 0, rankId, rankName: rankId ? ranks[rankId as keyof typeof ranks].name : null, held, ranks });
const outsider = standing(-1);
const towerMember = standing(499, "tower");
const keeperMember = standing(999, "keeper");

const entry = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), role: "lore", content: `text of ${id}`, keywords: [id], conditions: [], position: 0, section: "system-presets", enabled: true, ...extra });
const schema = () => ({
  name: "Harbor",
  entries: [
    entry("open"),
    entry("secret", { tags: ["x"] }),
    entry("deep", { folderId: "vault" }),
    entry("hello", { role: "greeting", folderId: "vault" }),
    entry("hero", { role: "character", folderId: "vault" }),
  ],
  entryFolders: [{ id: "vault", name: "The vault", section: "system-presets", order: 0 }, { id: "plain", name: "Plain", section: "system-presets", order: 1 }],
});
const locked = parseClubLocked({ entries: { secret: "tower" }, folders: { vault: "keeper" } })!;

test("marks are read as stored and junk is left out", () => {
  assert.equal(parseClubLocked(null), null);
  assert.equal(parseClubLocked({ entries: {}, folders: {} }), null);
  assert.equal(parseClubLocked([]), null);
  assert.deepEqual(parseClubLocked({ entries: { a: "r", b: 3, "": "r" }, folders: "x" }), { entries: { a: "r" }, folders: {} });
});

test("a rank is met by its price or a dearer one; an unknown rank by nobody", () => {
  assert.equal(meetsRank(towerMember, "lamp"), true);
  assert.equal(meetsRank(towerMember, "tower"), true);
  assert.equal(meetsRank(towerMember, "keeper"), false);
  assert.equal(meetsRank(towerMember, "gone"), false);
  assert.equal(meetsRank(OPEN_TO_ALL, "anything"), true);
  assert.equal(meetsRank(NO_STANDING, "lamp"), false);
});

test("a folder's mark never reaches an opening inside it", () => {
  const w = withheldFor(schema(), locked, outsider);
  assert.deepEqual([...w.blanked.keys()].sort(), ["deep", "hero", "secret"]);
  assert.ok(!w.entries.has("hello") && !w.blanked.has("hello"));
});

test("prompt: a player below the rank gets a copy without those entries; the shared definition is untouched", () => {
  const def = schema();
  const before = JSON.stringify(def);
  const forOutsider = withoutClubLocked(def, locked, outsider);
  assert.deepEqual(forOutsider.entries.map((e) => e.id), ["open", "hello"]);
  assert.equal(JSON.stringify(def), before, "the cache's object is never changed");
  const forTower = withoutClubLocked(def, locked, towerMember);
  assert.deepEqual(forTower.entries.map((e) => e.id), ["open", "secret", "hello"]);
  assert.equal(withoutClubLocked(def, locked, keeperMember), def, "nothing left out: the same object");
  assert.equal(withoutClubLocked(def, locked, OPEN_TO_ALL), def, "the creator, an editor, an admin");
  assert.equal(withoutClubLocked(def, null, outsider), def, "a card with no marks");
  assert.deepEqual(withoutClubLocked(def, locked, NO_STANDING).entries.map((e) => e.id), ["open", "hello"], "a failed check keeps them out");
});

test("payload: locked entries go out blank with the rank's name, locked folders without their name", () => {
  const out = blankClubLocked(schema(), locked, towerMember, { worldId: "w1", creatorId: "ben" }, "play");
  const byId = Object.fromEntries(out.entries.map((e) => [e.id, e as Record<string, unknown>]));
  assert.equal(byId.secret!.content, "text of secret", "met: sent whole");
  assert.equal(byId.deep!.content, "");
  assert.deepEqual(byId.deep!.keywords, []);
  assert.equal(byId.deep!.name, "🔒");
  assert.deepEqual(byId.deep!.sealed, { by: "ben", from: "w1", club: { rankId: "keeper", rankName: "Keeper" } });
  assert.equal(byId.hero!.name, "HERO", "a character keeps its name in play (the chat finds its portrait by it)");
  assert.equal(byId.hero!.content, "");
  assert.equal(byId.hello!.content, "text of hello");
  assert.equal(out.entryFolders[0]!.name, "🔒");
  assert.deepEqual((out.entryFolders[0] as Record<string, unknown>).sealed, { by: "ben", from: "w1", club: { rankId: "keeper", rankName: "Keeper" } });
  assert.equal(out.entryFolders[1]!.name, "Plain");
  const edit = blankClubLocked(schema(), locked, outsider, { worldId: "w1", creatorId: "ben" }, "edit");
  assert.equal(edit.entries.find((e) => e.id === "hero")!.name, "🔒", "the download never names it");
  assert.equal(edit.entries.find((e) => e.id === "secret")!.content, "");
  assert.ok(!JSON.stringify(edit).includes("text of secret"));
  assert.ok(!JSON.stringify(edit).includes("text of deep"));
  const all = schema();
  assert.equal(blankClubLocked(all, locked, OPEN_TO_ALL, { worldId: "w1", creatorId: "ben" }, "edit"), all);
});

test("a kept entry's own mark stays, with the rank added", () => {
  const s = schema();
  (s.entries[1] as Record<string, unknown>).sealed = { by: "ann", from: "src" };
  const out = blankClubLocked(s, locked, outsider, { worldId: "w1", creatorId: "ben" }, "play");
  assert.deepEqual((out.entries[1] as Record<string, unknown>).sealed, { by: "ann", from: "src", club: { rankId: "tower", rankName: "Tower" } });
});

test("copy: every locked entry and folder is left out, the opening stays and leaves the folder", () => {
  const out = dropClubLocked(schema(), locked);
  assert.deepEqual(out.entries.map((e) => e.id), ["open", "hello"]);
  assert.equal((out.entries[1] as Record<string, unknown>).folderId, undefined);
  assert.deepEqual(out.entryFolders.map((f) => f.id), ["plain"]);
  assert.ok(!JSON.stringify(out).includes("text of secret"));
  const plain = schema();
  assert.equal(dropClubLocked(plain, null), plain);
});

test("a room is judged by its lowest player", () => {
  assert.equal(lowestStanding([]), OPEN_TO_ALL);
  assert.equal(lowestStanding([OPEN_TO_ALL, OPEN_TO_ALL]).all, true);
  assert.equal(lowestStanding([OPEN_TO_ALL, keeperMember, towerMember]), towerMember, "the creator at the table changes nothing");
  assert.equal(lowestStanding([keeperMember, outsider, towerMember]), outsider);
  assert.equal(lowestStanding([outsider, NO_STANDING]), NO_STANDING, "a player whose standing could not be read meets nothing");
  const room = lowestStanding([keeperMember, towerMember]);
  assert.deepEqual(withoutClubLocked(schema(), locked, room).entries.map((e) => e.id), ["open", "secret", "hello"]);
});

test("api.club: what the card may read", () => {
  assert.deepEqual(cardClubView(towerMember), { member: true, rankName: "Tower", all: false, meets: ["lamp", "tower"] });
  assert.deepEqual(cardClubView(outsider), { member: false, rankName: null, all: false, meets: [] });
  assert.deepEqual(cardClubView(OPEN_TO_ALL), { member: true, rankName: null, all: true, meets: [] });
  assert.deepEqual(cardClubView(NO_STANDING), { member: false, rankName: null, all: false, meets: [] });
});

// ── The full plan (owner, 2026-12-16): situations with everything in them, openings, variables, behaviours, voices,
// files and LoRAs. ──

const VOICE = "0123456789abcdef0123456789abcdef";
const ASSET = "11111111-2222-3333-4444-555555555555";
const LORA = "99999999-8888-7777-6666-555555555555";
const routeCard = () => ({
  id: "w1", name: "Harbor", version: "1", description: "", author: "", components: [], audioTracks: [], customUI: [], rules: [],
  settings: { narratorVoice: VOICE, illustrationLora: { modelId: LORA, weight: 0.8 } },
  entries: [
    entry("open"),
    entry("route-lore", { worldbookId: "route" }),
    entry("hello", { role: "greeting", name: "Front door" }),
    entry("secret-door", { role: "greeting", name: "Secret door" }),
    entry("knight", { role: "character", voice: VOICE, imageLora: { modelId: LORA }, content: `A knight. ![](@asset:${ASSET})` }),
  ],
  entryFolders: [{ id: "route-folder", name: "Route notes", section: "system-presets", order: 0, worldbookId: "route" }],
  worldbooks: [
    { id: "route", name: "Moon route", order: 0, activation: { mode: "greeting", greetingIds: ["secret-door"] } },
    { id: "guide", name: "Guide", order: 1, host: "route", activation: { mode: "always" }, station: { kind: "narrator", name: "Guide" } },
  ],
  variables: [
    { id: "hp", name: "HP", type: "number", defaultValue: 10 },
    { id: "love", name: "Love", type: "number", defaultValue: 0 },
    { id: "moon", name: "Moon", type: "number", defaultValue: 0, worldbookId: "route" },
  ],
  reactions: [
    { id: "b-open", name: "Open", when: { eventType: "turn:end" }, conditions: [], conditionLogic: "all", then: [], priority: 0, enabled: true },
    { id: "b-love", name: "Love", when: { eventType: "turn:end" }, conditions: [], conditionLogic: "all", then: [], priority: 0, enabled: true },
    { id: "b-route", name: "Route", when: { eventType: "turn:end" }, conditions: [], conditionLogic: "all", then: [], priority: 0, enabled: true, worldbookId: "route" },
  ],
  backgrounds: [{ id: "bg", url: `https://cdn.example.com/worlds/w1/image/abcdef12-3456-7890-abcd-ef1234567890-moon.png` }],
  rootComponent: { id: "root", name: "root", entryFile: "index.tsx", files: { "index.tsx": `const bg = "https://cdn.example.com/worlds/w1/image/abcdef12-3456-7890-abcd-ef1234567890-moon.png"; const v = "${VOICE}";` }, updatedAt: "" },
});
const fullLock = parseClubLocked({
  entries: { "secret-door": "tower" }, folders: {},
  worldbooks: { route: "tower" }, variables: { love: "lamp" }, behaviors: { "b-love": "lamp" },
  voices: { [VOICE]: "keeper" }, assets: { [ASSET]: "keeper", "https://cdn.example.com/worlds/w1/image/abcdef12-3456-7890-abcd-ef1234567890-moon.png": "keeper" }, loras: { [LORA]: "keeper" },
})!;
const lampMember = standing(299, "lamp");

test("the first version's marks read as they were; the new kinds read alongside", () => {
  assert.deepEqual(parseClubLocked({ entries: { a: "r" }, folders: {} }), { entries: { a: "r" }, folders: {} });
  const parsed = parseClubLocked({ entries: {}, folders: {}, worldbooks: { route: "r" }, voices: { v: 3 } })!;
  assert.deepEqual(parsed, { entries: {}, folders: {}, worldbooks: { route: "r" } });
});

test("a situation goes with everything in it: its lore, folders, variables, behaviours and the AIs placed in it", () => {
  const def = routeCard();
  const before = JSON.stringify(def);
  const out = withoutClubLocked(def, fullLock, lampMember) as ReturnType<typeof routeCard> & { heldVariables?: string[] };
  assert.equal(JSON.stringify(def), before, "the shared definition is never touched");
  assert.deepEqual(out.worldbooks.map((b) => b.id), [], "the route and the guide placed in it");
  assert.deepEqual(out.entries.map((e) => e.id), ["open", "hello", "knight"], "its lore and its opening");
  assert.deepEqual(out.variables.map((v) => v.id), ["hp", "love"], "lamp meets love; the route's own variable goes");
  assert.deepEqual(out.reactions.map((r) => r.id), ["b-open", "b-love"]);
  assert.deepEqual(out.heldVariables, ["moon"]);
  const outsiderDef = withoutClubLocked(def, fullLock, outsider) as typeof out;
  assert.deepEqual(outsiderDef.variables.map((v) => v.id), ["hp"]);
  assert.deepEqual(outsiderDef.reactions.map((r) => r.id), ["b-open"]);
  assert.deepEqual(outsiderDef.heldVariables!.sort(), ["love", "moon"]);
  assert.equal(withoutClubLocked(def, fullLock, keeperMember), def, "the top rank gets the card as it is");
});

test("the stored shape's AI list goes with its situation too", () => {
  const stored = { ...routeCard(), ais: [{ id: "guide", name: "Guide", where: "route" }, { id: "story", name: "Story", where: "card" }] };
  const out = blankClubLocked(stored, fullLock, outsider, { worldId: "w1", creatorId: "ben" }, "play");
  assert.deepEqual(out.ais.map((a) => a.id), ["story"]);
});

test("voices, files and LoRAs below the rank: every reference goes, in the schema and in the interface code", () => {
  const out = withoutClubLocked(routeCard(), fullLock, towerMember) as ReturnType<typeof routeCard>;
  const text = JSON.stringify(out);
  assert.ok(!text.includes(VOICE), "the voice is not sent");
  assert.ok(!text.includes(LORA), "the LoRA is not drawn with");
  assert.ok(!text.includes(ASSET), "the file is not named");
  assert.ok(!text.includes("ef1234567890-moon.png"), "nor its address, inside the code included");
  assert.equal(out.settings.narratorVoice, undefined);
  assert.equal(out.settings.illustrationLora, undefined);
  const knight = out.entries.find((e) => e.id === "knight")! as Record<string, unknown>;
  assert.equal(knight.voice, undefined);
  assert.equal(knight.imageLora, undefined);
  assert.equal(knight.content, "A knight. ![]()");
  assert.ok(out.rootComponent.files["index.tsx"].includes("const bg = \"\";") || out.rootComponent.files["index.tsx"].includes('const bg = "";'));
  assert.equal(out.backgrounds.length, 1);
  assert.equal((out.backgrounds[0] as Record<string, unknown>).url, undefined);
  const tokens = refTokens(everythingMarked(routeCard(), fullLock));
  assert.equal(scrubRefs("plain text", tokens), "plain text");
});

test("payload: a situation and its openings leave; a lone entry goes blank; the openings missed are named", () => {
  const out = blankClubLocked(routeCard(), fullLock, outsider, { worldId: "w1", creatorId: "ben" }, "play");
  assert.deepEqual(out.entries.map((e) => e.id), ["open", "hello", "knight"]);
  assert.deepEqual(out.entryFolders, []);
  assert.ok(!JSON.stringify(out).includes("text of route-lore"));
  const w = withheldFor(routeCard(), fullLock, outsider);
  assert.deepEqual(lockedOpenings(routeCard(), w, outsider), [{ id: "secret-door", name: "Secret door", rankId: "tower", rankName: "Tower" }]);
  assert.deepEqual(lockedOpenings(routeCard(), withheldFor(routeCard(), fullLock, towerMember), towerMember), []);
});

test("a save in member content its player no longer has is noticed", () => {
  const w = withheldFor(routeCard(), fullLock, outsider);
  assert.equal(inClosedContent(routeCard(), { activeGreetingId: "secret-door", variables: {} }, w), true, "on the member opening");
  assert.equal(inClosedContent(routeCard(), { activeGreetingId: "hello", variables: {} }, w), false);
  const conditional = { ...routeCard(), worldbooks: [{ id: "route", name: "Moon route", order: 0, activation: { mode: "conditions", conditions: [{ variableId: "hp", operator: "lt", value: 5 }], conditionLogic: "all" } }] };
  assert.equal(inClosedContent(conditional, { variables: { hp: 3 } }, withheldFor(conditional, fullLock, outsider)), true, "a route that would be on");
  assert.equal(inClosedContent(conditional, { variables: { hp: 9 } }, withheldFor(conditional, fullLock, outsider)), false);
});

test("an ended membership keeps the save: held values wait, and come back with the rank", () => {
  const full = migrateWorldDefinition(routeCard() as unknown as WorldDefinition);
  const stored = new GameStateManager(full, { worldId: "w1", variables: { hp: 4, love: 9, moon: 2 }, turnCount: 5, metadata: {} } as never).getSnapshot();
  const below = withoutClubLocked(full, fullLock, outsider);
  const played = new GameStateManager(below, stored).getSnapshot();
  assert.deepEqual(played.variables, { hp: 4 });
  const renewed = new GameStateManager(full, played).getSnapshot();
  assert.deepEqual(renewed.variables, { hp: 4, love: 9, moon: 2 });
});

test("copy: every marked part leaves, whoever copies", () => {
  const out = dropClubLocked(routeCard(), fullLock);
  assert.deepEqual(out.worldbooks, []);
  assert.deepEqual(out.entries.map((e) => e.id), ["open", "hello", "knight"]);
  assert.deepEqual(out.variables.map((v) => v.id), ["hp"]);
  assert.ok(!JSON.stringify(out).includes(VOICE));
});

test("the card page counts what each rank opens, by kind", () => {
  const counted = countMarked(routeCard(), fullLock);
  const tower = counted.get("tower")!;
  assert.equal(tower.counts.routes, 1);
  assert.equal(tower.counts.ais, 1);
  assert.equal(tower.counts.openings, 1, "the secret door, once (its own mark and its route's)");
  assert.deepEqual(tower.openings, ["Secret door"]);
  assert.equal(tower.counts.variables, 1);
  assert.equal(tower.counts.behaviors, 1);
  assert.equal(tower.counts.entries, 1);
  const lamp = counted.get("lamp")!;
  assert.equal(lamp.counts.variables, 1);
  assert.equal(lamp.counts.behaviors, 1);
  assert.equal(counted.get("keeper")!.counts.voices, 1);
  assert.equal(counted.get("keeper")!.counts.loras, 1);
  // the names a player knows: the route by its name (not the AI in it), the voice by the character who speaks with it
  assert.deepEqual(tower.routes, ["Moon route"]);
  assert.deepEqual(counted.get("keeper")!.voices, ["KNIGHT"]);
  // what is inside the route goes with it; the AI, its lore, value and behaviour are not counted again
  assert.equal(tower.others, 0);
  assert.equal(lamp.others, 2, "the lone variable and behaviour");
});

test("cutting references out of a long text takes one pass, however the text is shaped", () => {
  const partRef = "abcdef12-3456-7890-abcd-ef1234567890";
  // no breaks at all, and a near miss repeated: a backtracking pattern would take far longer on these
  const flat = "a".repeat(200_000);
  const nearMiss = "abcdef12-3456-".repeat(15_000);
  const started = performance.now();
  assert.equal(cutRefs(flat, [partRef]), flat);
  assert.equal(cutRefs(nearMiss, [partRef]), nearMiss);
  assert.equal(cutRefs(flat + partRef + flat, [partRef]), "");
  assert.ok(performance.now() - started < 1000, "cutRefs stays linear");
  // only the run that names the partRef goes; the breaks around it stay
  assert.equal(cutRefs(`<img src="https://cdn.x/${partRef}-moon.png" /> hi`, [partRef]), `<img src="" /> hi`);
  assert.equal(cutRefs(`![](@asset:${partRef}) and more`, [partRef]), "![]() and more");
});
