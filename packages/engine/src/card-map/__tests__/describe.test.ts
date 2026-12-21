import { describe, expect, it } from "vitest";
import { migrateWorldDefinition } from "../../migration/migrate-v1-to-v2.js";
import type { WorldDefinition } from "../../types/index.js";
import { cardMapOf, GAME_BOX, readsOf, writesTo } from "../card-map.js";
import { cardMapEnglish, describeCardMap } from "../describe.js";
import { placeAis } from "../place-ais.js";
import { driving, scam, tavern, tavernCellar } from "./samples.js";

const card = (world: WorldDefinition) => migrateWorldDefinition(world as never) as WorldDefinition;

describe("the Map, worked out in the engine", () => {
  it("says the app's own English, with names filled in", () => {
    expect(cardMapEnglish("blueprint.cardMap.whoActs")).toBe("Who acts");
    expect(cardMapEnglish("blueprint.cardMap.gives.sets", { name: "Coins" })).toBe("sets Coins");
    expect(cardMapEnglish("blueprint.cardMap.nope", { defaultValue: "fallback" })).toBe("fallback");
    expect(cardMapEnglish("blueprint.cardMap.nope")).toBe("blueprint.cardMap.nope");
  });

  it("a roleplay card: one AI that reads the lorebook, the variables and the conversation", () => {
    const view = cardMapOf(card(tavern(false)), cardMapEnglish);
    expect(view.ais).toHaveLength(1);
    expect(readsOf(view.ais[0]!)).toEqual(["lore:card", "val:", "mem:conversation"]);
    expect(writesTo(view.ais[0]!)).toEqual(["val:", "mem:conversation"]);
    expect(placeAis(card(tavern(false)), undefined, cardMapEnglish).rows.map((row) => row.key)).toEqual(["narrator"]);
  });

  it("a game's card: the game first, no chat AI, each AI's call", () => {
    const view = cardMapOf(card(driving()), cardMapEnglish);
    expect(view.boxes[0]!.id).toBe(GAME_BOX);
    expect(view.ais.map((ai) => ai.name)).toEqual(["Mia"]);
    expect(view.ais[0]!.call).toBe('callAi("Mia")');
  });
});

describe("the Map in words", () => {
  it("writes a game's card as the Studio draws it", () => {
    const text = describeCardMap(card(driving()));
    expect(text).toContain('The canvas of "Teach Your Sister to Drive"');
    expect(text).toContain("GAME\n[game] The game");
    expect(text).toContain("speed, gear, what just happened, what the player said");
    expect(text).toContain("[lore:sister] Mia · 2 entries · used by: Mia\n  - Mia\n  - How she drives");
    expect(text).toContain('AI "Mia" (id sister) · when the game calls it · Text · the player\'s model');
    expect(text).toContain('  call: callAi("Mia")');
    expect(text).toContain("  gets: speed, gear, what just happened, what the player said (from The game)");
    expect(text).toContain("sets Nerves -> [val:]");
    expect(text).toContain("saved to Mia's history -> [mem:thread:sister]");
    expect(text).not.toContain("The conversation");
    expect(text).not.toContain("Replies to the player");
  });

  it("keeps several AIs apart: each its own lorebook and thread", () => {
    const text = describeCardMap(card(scam()));
    for (const name of ["Mrs. Wu", "Bank clerk", "Officer Lin", "Referee"]) expect(text).toContain(`AI "${name}"`);
    expect(text).toContain("[val:call] This call · 3 variables · used by: Mrs. Wu, Bank clerk, Referee");
    expect(text).toContain("Mrs. Wu's history");
    expect(text).toContain("Officer Lin's history");
  });

  it("says a box's label when it is unusual, and the rules", () => {
    const text = describeCardMap(card(tavernCellar()));
    expect(text).toContain("Cellar gear · Only during Cellar Expedition");
    expect(text).toMatch(/RULES \(4\): Affection reaches 80; Buy a mushroom ale; Polish a glass; \+ 1 more/);
  });

  it("focus on one AI: it and the boxes it is linked to", () => {
    const text = describeCardMap(card(scam()), { focus: "Officer Lin" });
    expect(text).toContain('Only "Officer Lin" and the boxes it is linked to.');
    expect(text).toContain("[lore:cop] Officer Lin");
    expect(text).not.toContain('AI "Mrs. Wu"');
    expect(text).not.toContain("[val:call]");
  });

  it("focus on one box: it and the AIs linked to it", () => {
    const text = describeCardMap(card(scam()), { focus: "val:career" });
    expect(text).toContain('Only "Your record" and the AIs linked to it.');
    expect(text).toContain('AI "Officer Lin"');
    expect(text).toContain('AI "Referee"');
    expect(text).not.toContain('AI "Mrs. Wu"');
  });

  it("a focus that names nothing says so and writes the whole Map", () => {
    const text = describeCardMap(card(driving()), { focus: "Nobody" });
    expect(text).toContain('Nothing on the canvas is named "Nobody"');
    expect(text).toContain('AI "Mia"');
  });
});

describe("an AI written in code that the creator named", () => {
  it("still says where its call is, so the call can be found", () => {
    const base = card(driving());
    const files = { "index.tsx": "export default function App() {\n  const api = useYumina();\n  const judge = () => api.ai.complete({ messages: [{ role: 'user', content: 'Score the answer from 0 to 10.' }] });\n  return null;\n}" };
    const world = { ...base, rootComponent: { id: "ui", name: "UI", entryFile: "index.tsx", updatedAt: "2026-12-19T00:00:00Z", files } } as unknown as WorldDefinition;
    const code = cardMapOf(world, cardMapEnglish).ais.find((a) => a.code)!;
    expect(code.codeAt).toBe("index.tsx:3");
    const named = { ...world, graphLayout: { version: 5, nodes: {}, aiNames: { [code.id]: "Night judge" } } } as WorldDefinition;
    expect(describeCardMap(named)).toMatch(/AI "Night judge" · .* at index\.tsx:3 · no settings on the card/);
    // Named after the function that asks it, it says where too, once.
    expect(describeCardMap(world).match(/index\.tsx:3/g)!.length).toBe(1);
  });
});
