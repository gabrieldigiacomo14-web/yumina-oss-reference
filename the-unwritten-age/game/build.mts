// Builds the importable Yumina card for prototype P0.
// Run from game/: ../tools/node_modules/.bin/tsx build.mts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { bundle, cardBytes, collect } from "../tools/bundle.mts";
import { AI_WORLDBOOKS } from "./src/ai-cards.ts";

/** Card file layout: index.tsx and the game files at the root, the engine under uwe/. */
export function cardFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  collect("../uwe/src", "uwe/", files, (n) => n !== "index.ts");
  const game = collect("src", "", {}, (n) => n !== "stability.ts" && n !== "ai-cards.ts"); // the headless run is a development tool; the AIs live on the card
  for (const [name, src] of Object.entries(game)) files[name] = src.replaceAll('"../../uwe/src/', '"./uwe/');
  return files;
}

const json = (id: string, name: string, def: unknown, ai: string, description: string) => ({ id, name, type: "json", defaultValue: def, aiAccess: ai, description });

export function buildCard() {
  const files = cardFiles();
  bundle("index.tsx", files); // fails loudly if the platform's compiler would reject it
  return {
    id: "7d0b6c1e-5a3f-4c1b-9a59-0e6f2a7c1p00".replace("p", "0"),
    version: "21.0.0",
    name: "The Unwritten Age — P0 Technical Sandbox",
    description: "Prototype P0 of The Unwritten Age: one morning at the edge of Hollin. Walk, work a shift, gather tinder, kindle fire with the Ember Hand, and bind a bargain or a trial at the Leaning Stone. Fully playable without AI narration.",
    author: "The Unwritten Age",
    language: "en",
    entries: [
      {
        id: "narrator-contract",
        name: "Narrator contract",
        role: "custom",
        apiRole: "system",
        section: "system-presets",
        position: 0,
        enabled: true,
        alwaysSend: true,
        keywords: [],
        content:
          "You are the narrator of The Unwritten Age. The game engine decides everything that happens: time, movement, skill results, mana, money, items, injuries and agreements. You never decide or change any of these and you never output variable changes. When asked, describe only what the engine reports in the variable uw_ai_view and in the player's message, in two to four plain, concrete sentences, serious in tone, without inventing outcomes, rewards, items, people or facts about the world.",
      },
      {
        id: "greeting",
        name: "Opening",
        role: "greeting",
        section: "system-presets",
        position: 1,
        enabled: true,
        alwaysSend: false,
        keywords: [],
        content: "Dawn over Hollin. Mist stands on the Greyfen. The game is played on the map above; this text channel is optional narration.",
      },
    ],
    variables: [
      json("uw_core", "Engine: clock and queue", {}, "none", "Engine state. Written only by the interface."),
      json("uw_ents", "Engine: people and things", {}, "none", "Engine state. Written only by the interface."),
      json("uw_maps", "Engine: local maps", {}, "none", "Engine state. Written only by the interface."),
      json("uw_regions", "Engine: regions and markets", {}, "none", "Engine state. Written only by the interface."),
      json("uw_contracts", "Engine: exchanges and contracts", {}, "none", "Engine state. Written only by the interface."),
      json("uw_log", "Engine: recent events", [], "none", "Engine state. Written only by the interface."),
      { id: "uw_ai_view", name: "What the narrator may know", type: "string", defaultValue: "", aiAccess: "read", description: "A short summary of the current situation, written by the engine." },
    ],
    rules: [],
    reactions: [],
    worldbooks: AI_WORLDBOOKS,
    replyRules: [],
    rootComponent: { id: "7d0b6c1e-5a3f-4c1b-9a59-0e6f2a7c1001", name: "The Unwritten Age P0", entryFile: "index.tsx", files, updatedAt: "2026-12-15T00:00:00Z" },
    components: [],
    loreUiBindings: [],
    backgrounds: [],
    sceneImages: [],
    audioTracks: [],
    conditionalBGM: [],
    customUI: [],
    entryFolders: [],
    customTags: [],
    customTagColors: {},
    editorMode: "advanced",
    settings: { maxTokens: 1200, maxContext: 60000, temperature: 0.8, playerName: "User", lorebookScanDepth: 2, lorebookRecursionDepth: 0 },
  };
}

if (process.argv[1] && process.argv[1].endsWith("build.mts")) {
  const card = buildCard();
  // Card code must not hold double braces: the platform reads them as macros.
  for (const [name, src] of Object.entries(card.rootComponent.files)) {
    const text = typeof src === "string" ? src : JSON.stringify(src);
    if (text.includes("{" + "{") || text.includes("}" + "}")) throw new Error(`${name} holds a double brace; move the object out of the JSX`);
  }
  mkdirSync("dist", { recursive: true });
  const text = JSON.stringify(card, null, 1);
  writeFileSync("dist/the-unwritten-age-p0.card.json", text);
  mkdirSync("../07-production/hosted-tests", { recursive: true });
  writeFileSync("../07-production/hosted-tests/the-unwritten-age-p0.card.json", text); // the copy the director imports
  const files = card.rootComponent.files;
  console.log(`card written: dist/the-unwritten-age-p0.card.json  ${Math.round(text.length / 1024)} KB (limit 10 MiB)`);
  console.log(`interface files: ${Object.keys(files).length}, source ${Math.round(cardBytes(files) / 1024)} KB`);
}
