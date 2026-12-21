/** Sample cards for the Map's preview page and its test. Made up for the purpose; no creator's card is copied here. */
import type { WorldDefinition } from "../../types/index.js";

const e = (id: string, name: string, content: string, more: Record<string, unknown> = {}) => ({
  id, name, content, role: "character", section: "system-presets", position: 0, alwaysSend: true, keywords: [], conditions: [], conditionLogic: "all", enabled: true, ...more,
});
const v = (id: string, name: string, type: string, defaultValue: unknown) => ({ id, name, type, defaultValue });
const rule = (id: string, name: string, variableId: string, value: number, trigger: Record<string, unknown>) => ({
  id, name, trigger, conditions: [], conditionLogic: "all", priority: 0, enabled: true, actions: [{ type: "modify-variable", variableId, operation: "add", value }],
});

/** A roleplay card: one AI answers, or (withAis) two more work beside it. */
export const tavern = (withAis: boolean) => ({
  id: "tavern", version: "21.0.0", name: "Mushroom Tavern", description: "A tavern run by a talking mushroom.", author: "Yumina", components: [], audioTracks: [], settings: {}, reactions: [],
  entries: [
    e("open", "Push Open the Door", "The door creaks. Warm light, the smell of mushroom ale, and a small red-capped figure behind the bar looks up.", { role: "greeting", alwaysSend: false }),
    e("yumina", "Yumina", "Yumina is a talking mushroom who runs the tavern. Cheerful, a little nosy, proud of her ale."),
    e("place", "The Mushroom Tavern", "A round room inside a giant mushroom stalk. Six tables, one fireplace, a trapdoor to the cellar."),
    e("cellar-lore", "The Cellar", "Barrels, cobwebs and something that scratches. Nobody has been down since autumn.", { alwaysSend: false, keywords: ["cellar", "barrel"] }),
    e("grey", "Greybeard", "An old regular who pays in riddles and remembers every debt.", { alwaysSend: false, keywords: ["Greybeard", "old man"] }),
    e("feel", "Yumina's Feelings", "When Affection is high, Yumina speaks softly and saves the best seat for the player.", { alwaysSend: false }),
    ...(withAis ? [e("fortune-who", "The Fortune Mushroom", "You are the Fortune Mushroom. You speak in riddles.", { worldbookId: "fortune" })] : []),
  ],
  variables: [v("affection", "Affection", "number", 0), v("coins", "Coins", "number", 20), v("tipsy", "Tipsiness", "number", 0), v("time", "Time", "string", "evening"),
    v("bag", "Bag", "json", []), v("rating", "Tavern Rating", "number", 3), v("lucky", "Lucky Number", "number", 0), v("moments", "Collected Moments", "json", [])],
  rules: [rule("warm", "Affection reaches 80", "moments", 1, { type: "variable-crossed", variableId: "affection", threshold: 80, direction: "up" }),
    rule("ale", "Buy a mushroom ale", "coins", -5, { type: "keyword", keywords: ["mushroom ale"] }),
    rule("polish", "Polish a glass", "rating", 1, { type: "keyword", keywords: ["polish"] }), rule("toast", "First toast", "tipsy", 1, { type: "keyword", keywords: ["cheers"] })],
  worldbooks: withAis ? [
    { id: "books", name: "Bookkeeper", activation: { mode: "always" }, host: "card", order: 1, station: { kind: "worker", trigger: { on: "turns", every: 5 }, task: "Keep the tavern's ledger: three lines on who came in, what they drank, and what they owe.", inputs: [{ kind: "transcript", from: "core", limit: 10 }, { kind: "variables", from: "core" }] } },
    { id: "fortune", name: "Fortune Mushroom", activation: { mode: "always" }, host: "card", order: 2, station: { kind: "worker", trigger: { on: "ui" }, task: "Tell the player's fortune.", output: [{ name: "fortune", type: "choice", options: ["Great luck", "Good luck", "Mind the cellar"], to: { kind: "say" } }, { name: "number", type: "number", min: 1, max: 9, to: { kind: "variable", variableId: "lucky" } }] } },
  ] : [],
}) as unknown as WorldDefinition;

/** The same card with a scenario of its own (another AI answers there), variables in two named sets, and AIs that read and write across boxes. */
export const tavernCellar = () => {
  const base = tavern(true) as unknown as Record<string, unknown[]>;
  const inSet: Record<string, string> = { affection: "tavern-stats", coins: "tavern-stats", tipsy: "tavern-stats", rating: "tavern-stats" };
  return { ...base,
    entries: [...base.entries!, e("cellar-what", "What's in the Cellar", "Forty barrels, one lantern, and the Rat King's court.", { worldbookId: "cellar" }), e("rat", "The Rat King", "You are the Rat King. Proud, hungry, easily flattered.", { worldbookId: "cellar" })],
    variableSets: [{ id: "tavern-stats", name: "Tavern stats" }, { id: "cellar-gear", name: "Cellar gear" }],
    variables: [...(base.variables as { id: string }[]).map((x) => (inSet[x.id] ? { ...x, setId: inSet[x.id] } : x)), { ...v("torches", "Torches", "number", 3), worldbookId: "cellar", setId: "cellar-gear" }],
    worldbooks: [...(base.worldbooks as { id: string; station?: Record<string, unknown> }[]).map((b) => b.id === "fortune" ? { ...b, station: { ...b.station, sees: { lore: ["card"], variables: ["tipsy"] }, writes: { variables: ["lucky"] } } } : b),
      { id: "cellar", name: "Cellar Expedition", activation: { mode: "keywords", keywords: ["cellar", "wine cellar"], leaveKeywords: ["back to the tavern"] }, order: 5, station: { kind: "narrator", name: "Rat King", history: "own", writes: { variables: ["cellar-gear"] } } },
      { id: "chron", name: "Chronicler", activation: { mode: "always" }, host: "card", order: 6, station: { kind: "worker", trigger: { on: "module-closed", from: "cellar" }, task: "Write three lines on what happened in the cellar.", inputs: [{ kind: "transcript", from: "cellar", limit: 20 }] } },
    ] } as unknown as WorldDefinition;
};

const game = (id: string, name: string, description: string) => ({ id, version: "21.0.0", name, description, author: "Yumina", components: [], audioTracks: [], settings: {}, reactions: [], rules: [] });
const called = (id: string, name: string, order: number, station: Record<string, unknown>) => ({ id, name, activation: { mode: "always" }, host: "card", order, station: { kind: "worker", trigger: { on: "ui" }, say: "none", ...station } });

/** A game built outside Yumina with one character in it: the game owns the car, the card owns the sister. */
export const driving = () => ({
  ...game("driving", "Teach Your Sister to Drive", "A driving game. The passenger seat talks back."),
  entries: [
    e("mia", "Mia", "You are Mia, 17, learning to drive from your older sibling. Overconfident until something goes wrong.", { worldbookId: "sister" }),
    e("mia-habits", "How she drives", "Brakes late. Forgets the mirror. Talks more when nervous.", { worldbookId: "sister" }),
    e("road", "The road rules", "Speed limits, right of way, what counts as a fail on the test."),
  ],
  variables: [v("nerves", "Nerves", "number", 20), v("trust", "Trust in you", "number", 50)],
  worldbooks: [
    called("sister", "Mia", 1, {
      task: "React in one line to what just happened in the car and what your sibling said. Then decide what you do next.",
      takes: "speed, gear, what just happened, what the player said",
      sees: { ownThread: true, lore: ["card", "sister"], variables: ["nerves", "trust"] },
      writes: { variables: ["nerves", "trust"] },
      output: [{ name: "say", type: "text" }, { name: "nerves", type: "number", min: -20, max: 20, to: { kind: "variable", variableId: "nerves" } },
        { name: "trust", type: "number", min: -10, max: 10, to: { kind: "variable", variableId: "trust" } },
        { name: "does", type: "choice", options: ["brake", "speed up", "steer left", "steer right", "freeze"] }],
    }),
  ],
}) as unknown as WorldDefinition;

/** A card table with a memory the game writes to: the game's code and the dealer add lines, the dealer and the house read them back. */
export const table = () => ({
  ...game("table", "Last Hand", "A card table. The dealer talks, the house watches."),
  entries: [
    e("house-rules", "House rules", "Five-card draw. The house takes a tenth of every pot. Nobody leaves mid-hand."),
    e("dealer-who", "The dealer", "You are the dealer. Dry, quick, never shows a favourite.", { worldbookId: "dealer" }),
  ],
  variables: [v("chips", "Chips", "number", 100), v("tell", "Tell", "number", 0)],
  memories: [{ id: "talk", kind: "transcript", name: "Table talk", note: "everything said at the table tonight" }],
  rootComponent: { files: { "index.tsx": "export default function Table({ api }) {\n  const say = (line) => api.addToMemory(\"talk\", { who: \"You\", text: line });\n  return null;\n}\n" } },
  worldbooks: [
    called("dealer", "The dealer", 1, { task: "Answer the player in one line and deal the next card.", takes: "what the player said, the cards on the table",
      sees: { lore: ["dealer"], variables: ["chips"], memories: [{ id: "talk", limit: 12 }] }, addsTo: ["talk"],
      output: [{ name: "say", type: "text" }] }),
    called("house", "The house", 2, { task: "Decide whether the player is bluffing.", takes: "the bet",
      sees: { lore: ["card"], variables: ["chips", "tell"], memories: [{ id: "talk", limit: 40 }] }, writes: { variables: ["tell"] },
      output: [{ name: "tell", type: "number", min: 0, max: 10, to: { kind: "variable", variableId: "tell" } }] }),
  ],
}) as unknown as WorldDefinition;

/** A game with several characters who must not know each other's calls, and a referee at the end. */
export const scam = () => ({
  ...game("scam", "Scam Simulator", "You run the call centre. Three people pick up."),
  entries: [
    e("tricks", "How scams work", "The common scripts: fake bank, fake police, fake grandchild. What makes each one fall apart."),
    e("gran", "Mrs. Wu", "You are Mrs. Wu, 71, kind and lonely. You trust a polite voice.", { worldbookId: "gran" }),
    e("clerk", "The bank clerk", "You are a bank clerk trained to spot a customer being coached on the phone.", { worldbookId: "clerk" }),
    e("cop", "Officer Lin", "You are Officer Lin from the fraud desk. You ask for details and listen for slips.", { worldbookId: "cop" }),
  ],
  variableSets: [{ id: "call", name: "This call" }, { id: "career", name: "Your record" }],
  variables: [{ ...v("belief", "Belief", "number", 30), setId: "call" }, { ...v("suspicion", "Suspicion", "number", 0), setId: "call" }, { ...v("money", "Money moved", "number", 0), setId: "call" },
    { ...v("heat", "Police heat", "number", 0), setId: "career" }, { ...v("total", "Total taken", "number", 0), setId: "career" }],
  worldbooks: [
    called("gran", "Mrs. Wu", 1, { task: "Answer the caller in one or two lines. Judge how much you believe them.", takes: "what the player said, which script they picked",
      sees: { ownThread: true, lore: ["gran"], variables: ["call"] }, writes: { variables: ["call"] },
      output: [{ name: "say", type: "text" }, { name: "belief", type: "number", min: -15, max: 15, to: { kind: "variable", variableId: "belief" } }] }),
    called("clerk", "Bank clerk", 2, { task: "The customer wants to wire money. Ask one question. Decide whether to block it.", takes: "the amount, what Mrs. Wu was told to say",
      sees: { ownThread: true, lore: ["clerk"], variables: ["call"] }, writes: { variables: ["call"] },
      output: [{ name: "say", type: "text" }, { name: "decision", type: "choice", options: ["let it through", "block it"] }, { name: "suspicion", type: "number", min: 0, max: 20, to: { kind: "variable", variableId: "suspicion" } }] }),
    called("cop", "Officer Lin", 3, { task: "You are calling the number back. Ask for details and decide if this is a scam ring.", takes: "what the player said",
      sees: { ownThread: true, lore: ["cop"], variables: ["career"] }, writes: { variables: ["heat"] },
      output: [{ name: "say", type: "text" }, { name: "heat", type: "number", min: 0, max: 25, to: { kind: "variable", variableId: "heat" } }] }),
    called("ref", "Referee", 4, { task: "The call is over. Say in two lines what gave the caller away or what worked.", takes: "how the call ended",
      sees: { lore: ["card"], variables: ["call", "career"] },
      output: [{ name: "verdict", type: "text" }] }),
  ],
}) as unknown as WorldDefinition;
