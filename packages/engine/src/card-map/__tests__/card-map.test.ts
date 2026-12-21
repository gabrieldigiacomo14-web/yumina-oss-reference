import { describe, expect, it } from "vitest";
import type { WorldDefinition } from "../../types/index.js";
import { interfaceSendsChat } from "../../graph/frontend-manifest.js";
import { AI_COLOURS, aiColours, cardMapOf, NEUTRAL_AI, type MapAi } from "../card-map.js";
import { cardMapEnglish } from "../describe.js";
import { hasScreenOfItsOwn, storyAiIsCalled } from "../place-ais.js";
import { driving, scam, tavern } from "./samples.js";

describe("whether a card has a chat AI at all", () => {
  const screen = (files: Record<string, string>, more: Record<string, unknown> = {}) =>
    ({ ...tavern(false), rootComponent: { files }, ...more }) as unknown as WorldDefinition;

  it("the word Chat in a game's dialogue is not the stock chat", () => {
    expect(interfaceSendsChat({ "levels.tsx": 'const lines = ["Chat, is this real~", "Say hi to chat, sweetie! Chat wants to know!"];' })).toBe(false);
    expect(storyAiIsCalled(screen({ "levels.tsx": 'const ring = "Chat, is this real~";' }))).toBe(false);
  });

  it("the stock chat used as a component, or a message sent from code, is", () => {
    expect(interfaceSendsChat({ "index.tsx": "return <Chat renderBubble={renderBubble} />;" })).toBe(true);
    expect(interfaceSendsChat({ "index.tsx": "const { Chat, StatusBar } = api.components;" })).toBe(true);
    expect(interfaceSendsChat({ "index.js": "return React.createElement(Chat, null);" })).toBe(true);
    expect(interfaceSendsChat({ "index.tsx": 'api.sendMessage("*My adventure begins.*");' })).toBe(true);
  });

  it("a card that plays as a game page has nowhere to type to it", () => {
    expect(storyAiIsCalled(screen({ "brain.tsx": "export const x = 1;" }, { game: { path: "/senate-hearing/" } }))).toBe(false);
    expect(storyAiIsCalled({ ...tavern(false), game: { path: "/krew" } } as unknown as WorldDefinition)).toBe(false);
  });

  // What the editor adds to every card it loads: a screen that is only the stock chat, and an opening with nothing in it.
  const STAND_IN = { "index.tsx": "export default function MyWorld() {\n  return <Chat />;\n}" };
  const blankOpening = { id: "open", name: "Opening message", content: "", role: "greeting", enabled: true };
  const inEditor = (card: WorldDefinition) =>
    ({ ...card, rootComponent: { files: STAND_IN }, entries: [...(card.entries ?? []), blankOpening] }) as unknown as WorldDefinition;

  it("the stand-in screen every loaded card is given is not a screen of the card's own", () => {
    expect(hasScreenOfItsOwn(STAND_IN)).toBe(false);
    expect(hasScreenOfItsOwn({})).toBe(false);
    expect(hasScreenOfItsOwn({ "index.tsx": "export default function App() { return <Chat renderBubble={Bubble} />; }" })).toBe(true);
    expect(hasScreenOfItsOwn({ ...STAND_IN, "brain.tsx": "export const x = 1;" })).toBe(true);
  });

  it("a game's card loaded in the editor still has no chat AI", () => {
    expect(storyAiIsCalled(driving())).toBe(false);
    expect(storyAiIsCalled(inEditor(driving()))).toBe(false);
    expect(storyAiIsCalled(inEditor(scam()))).toBe(false);
    expect(cardMapOf(inEditor(scam()), cardMapEnglish).ais.map((a) => a.name)).toEqual(["Mrs. Wu", "Bank clerk", "Officer Lin", "Referee"]);
  });

  it("a roleplay card with no screen of its own keeps its chat AI, in the editor too", () => {
    expect(storyAiIsCalled(tavern(false))).toBe(true);
    expect(storyAiIsCalled(inEditor(tavern(false)))).toBe(true);
    // AIs the screen calls beside the chat do not take the chat away: the card has an opening.
    expect(storyAiIsCalled(inEditor(tavern(true)))).toBe(true);
    // A card with nothing written yet is a chat card until it says otherwise.
    expect(storyAiIsCalled({ ...tavern(false), entries: [blankOpening], rootComponent: { files: STAND_IN } } as unknown as WorldDefinition)).toBe(true);
  });
});

describe("each AI its own colour", () => {
  const ais = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `ai-${i}` }) as MapAi);

  it("six colours, all different, the first four unchanged", () => {
    expect(new Set(AI_COLOURS).size).toBe(6);
    expect(AI_COLOURS.slice(0, 4)).toEqual(["#f9a8d4", "#fcd34d", "#67e8f9", "#fdba74"]);
    expect(AI_COLOURS).not.toContain(NEUTRAL_AI);
  });

  it("a card with up to six AIs: every AI its own; the seventh and on wear the neutral", () => {
    expect([...aiColours(ais(4)).values()]).toEqual(AI_COLOURS.slice(0, 4));
    expect(new Set(aiColours(ais(6)).values()).size).toBe(6);
    const seven = [...aiColours(ais(7)).values()];
    expect(seven.slice(0, 6)).toEqual([...AI_COLOURS]);
    expect(seven[6]).toBe(NEUTRAL_AI);
  });
});

describe("what an AI knows and changes among the variables", () => {
  it("a variable the prompt never carries is not known, and one the engine never lets it write is not changed", () => {
    const base = tavern(false) as unknown as { variables: Record<string, unknown>[] };
    const card = { ...base, variables: base.variables.map((x) =>
      x.id === "rating" ? { ...x, formula: "coins / 10" }
        : x.id === "lucky" ? { ...x, internal: true }
          : x.id === "time" ? { ...x, aiAccess: "none" }
            : x.id === "tipsy" ? { ...x, aiAccess: "read" } : x) } as unknown as WorldDefinition;
    const ai = cardMapOf(card, cardMapEnglish).ais.find((a) => a.id === "core")!;
    const known = ai.knows.flatMap((k) => k.vars ?? []);
    const changed = ai.outs.flatMap((o) => o.vars ?? []);
    expect(known).not.toContain("lucky");
    expect(known).not.toContain("time");
    expect(known).toEqual(expect.arrayContaining(["rating", "tipsy", "affection"]));
    expect(changed).toEqual(expect.arrayContaining(["affection", "coins"]));
    for (const never of ["rating", "lucky", "time", "tipsy"]) expect(changed).not.toContain(never);
  });
});

describe("an AI woken by the turn that answers in fields", () => {
  it("knows the variables it sees and changes the ones its fields go to", () => {
    const base = tavern(false) as unknown as WorldDefinition;
    const judge = {
      id: "judge", name: "Clue judge", host: "card", order: 9, activation: { mode: "always" },
      station: {
        kind: "worker", trigger: { on: "after", from: "core" }, task: "Note new clues.",
        inputs: [{ from: "core", kind: "transcript", limit: 20 }],
        sees: { variables: ["coins"], history: 2 },
        output: [
          { name: "tip", type: "number", to: { kind: "variable", variableId: "coins", op: "add" } },
          { name: "mood", type: "text", to: { kind: "variable", variableId: "rating", op: "set" } },
        ],
      },
    };
    const card = { ...base, worldbooks: [...(base.worldbooks ?? []), judge] } as unknown as WorldDefinition;
    const ai = cardMapOf(card, cardMapEnglish).ais.find((a) => a.id === "judge")!;
    expect(ai.knows.flatMap((k) => k.vars ?? [])).toEqual(["coins"]);
    const changed = ai.outs.flatMap((o) => o.vars ?? []);
    expect(changed).toEqual(["coins", "rating"]);
    // Its notes stay: other AIs read them.
    expect(ai.outs[0]!.vars).toBeUndefined();
    // The list of what it may change narrows its fields, as the engine's mayChange does.
    const narrowed = { ...card, worldbooks: (card.worldbooks ?? []).map((b) => (b.id === "judge" ? { ...b, station: { ...b.station!, writes: { variables: ["coins"] } } } : b)) } as WorldDefinition;
    expect(cardMapOf(narrowed, cardMapEnglish).ais.find((a) => a.id === "judge")!.outs.flatMap((o) => o.vars ?? [])).toEqual(["coins"]);
  });

  it("one without fields still only writes notes", () => {
    const base = tavern(false) as unknown as WorldDefinition;
    const chronicler = { id: "chron", name: "Chronicler", host: "card", order: 9, activation: { mode: "always" }, station: { kind: "worker", trigger: { on: "turns", every: 5 }, task: "Sum up." } };
    const ai = cardMapOf({ ...base, worldbooks: [...(base.worldbooks ?? []), chronicler] } as unknown as WorldDefinition, cardMapEnglish).ais.find((a) => a.id === "chron")!;
    expect(ai.outs.flatMap((o) => o.vars ?? [])).toEqual([]);
    expect(ai.knows.flatMap((k) => k.vars ?? [])).toEqual([]);
  });
});

describe("an AI the creator named", () => {
  it("is called what the creator called it, on the board and in the map", () => {
    const card = tavern(false);
    const ais = cardMapOf(card, cardMapEnglish).ais;
    const code = ais.find((a) => a.code);
    const named = { ...card, graphLayout: { version: 5, nodes: {}, aiNames: { narrator: "Storyteller", ...(code ? { [code.id]: "Bartender's helper" } : {}) } } } as WorldDefinition;
    const after = cardMapOf(named, cardMapEnglish).ais;
    expect(after.find((a) => a.id === "core")!.name).toBe("Storyteller");
    if (code) expect(after.find((a) => a.id === code.id)!.name).toBe("Bartender's helper");
    // A situation's AI keeps the name its own settings give it.
    const own = ais.find((a) => a.id !== "core" && !a.code);
    if (own) expect(cardMapOf({ ...card, graphLayout: { version: 5, nodes: {}, aiNames: { [own.id]: "x" } } } as WorldDefinition, cardMapEnglish).ais.find((a) => a.id === own.id)!.name).toBe(own.name);
  });
});
